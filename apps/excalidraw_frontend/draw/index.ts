import { createRouter, componentBoxes, crosses, routeConnector } from "./connectors";
import { beginResize, handles } from "./resize";
﻿import { BoardShapeSchema, type BoardShape } from "@repo/common/type";
import { getToken } from "@/lib/auth";
import type { MutableRefObject } from "react";
import type { Tool } from "@/context/ToolContext";
import { fetchShapes } from "./shape-api";
import { boundsIntersect, hitTestAll, shapeBounds, translateShape } from "./geometry";
import { drawPreview, drawScene, drawSelectionMarquee, type Camera, type RemoteCursor } from "./render";

type HistoryEntry = { before?: BoardShape[]; after?: BoardShape[] };

export default async function InitializeCanvas(
  canvas: HTMLCanvasElement,
  roomId: string,
  socket: WebSocket,
  selectedToolRef: MutableRefObject<Tool>,
  selectedColorRef: MutableRefObject<string>,
  canEdit: boolean,
): Promise<() => void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const shapes = new Map<string, BoardShape>();
  const cursors = new Map<string, RemoteCursor>();
  const undoStack: HistoryEntry[] = [];
  const redoStack: HistoryEntry[] = [];
  const selectedIds = new Set<string>();
  let resizing: ReturnType<typeof beginResize> | null = null;
  let resizePreview: BoardShape | null = null;
  const findHandle = (point: { x: number; y: number }, touch: boolean) => {
    if (!canEdit || selectedIds.size !== 1) return;
    const shape = shapes.get([...selectedIds][0]);
    if (!shape) return;
    const distance = (p: { x: number; y: number }) => Math.hypot(p.x - point.x, p.y - point.y);
    const handle = handles(shape, ctx).sort((a, b) => distance(a) - distance(b))[0];
    if (handle && distance(handle) * camera.zoom <= (touch ? 14 : 8)) return { shape, handle };
  };
  const cancelResize = () => {
    resizing = null;
    resizePreview = null;
    canvas.style.cursor = "";
  };
  let moving: { before: BoardShape[]; x: number; y: number } | null = null;
  let selecting: { x: number; y: number; initialIds: string[] } | null = null;
  let lastHit: { x: number; y: number; ids: string[]; index: number } | null = null;
  let drawing = false;
  let points: Array<{ x: number; y: number }> = [];
  let cursorSentAt = 0;
  let disposed = false;
  const camera: Camera = { x: 0, y: 0, zoom: 1 };
  const pointers = new Map<number, { x: number; y: number; pointerType: string }>();
  let gesture: { distance: number; center: { x: number; y: number } } | null = null;
  let gestureActive = false;
  let panning: { x: number; y: number } | null = null;
  let textEditor: HTMLTextAreaElement | null = null;
  let textEditorPosition: { x: number; y: number } | null = null;

  const updateTextEditorPosition = () => {
    if (!textEditor || !textEditorPosition) return;
    const rect = canvas.getBoundingClientRect();
    textEditor.style.left = `${rect.left + camera.x + textEditorPosition.x * camera.zoom}px`;
    textEditor.style.top = `${rect.top + camera.y + (textEditorPosition.y - 24) * camera.zoom}px`;
    textEditor.style.fontSize = `${24 * camera.zoom}px`;
    textEditor.style.lineHeight = `${1.2 * 24 * camera.zoom}px`;
    textEditor.style.minWidth = `${Math.max(80, 180 * camera.zoom)}px`;
    textEditor.style.minHeight = `${Math.max(28, 32 * camera.zoom)}px`;
    textEditor.style.height = "auto";
    textEditor.style.height = `${Math.max(textEditor.scrollHeight, Number.parseFloat(textEditor.style.minHeight))}px`;
  };

  const announceZoom = () => window.dispatchEvent(new CustomEvent("whitespace:zoom-changed", { detail: camera.zoom }));
  const zoomAt = (screenX: number, screenY: number, factor: number) => {
    const worldX = (screenX - camera.x) / camera.zoom;
    const worldY = (screenY - camera.y) / camera.zoom;
    camera.zoom = Math.min(4, Math.max(0.1, camera.zoom * factor));
    camera.x = screenX - worldX * camera.zoom;
    camera.y = screenY - worldY * camera.zoom;
    updateTextEditorPosition();
    announceZoom();
    redraw();
  };

  const routerFor = createRouter();
  const redraw = (preview?: { tool: Tool; x: number; y: number }, selectionRect?: { x: number; y: number; width: number; height: number }) => {
    const scene = [...shapes.values()];
    if (resizePreview) {
      const index = scene.findIndex(shape => shape.id === resizePreview?.id);
      if (index >= 0) scene[index] = resizePreview;
    }
    const routeFor = routerFor(scene);
    drawScene(canvas, ctx, scene, selectedIds, [...cursors.values()], camera, canEdit && selectedToolRef.current === "select", routeFor);
    if (selectionRect) {
      ctx.save();
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.zoom, camera.zoom);
      drawSelectionMarquee(ctx, selectionRect.x, selectionRect.y, selectionRect.width, selectionRect.height);
      ctx.restore();
    }
    if (preview) {
      ctx.save();
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.zoom, camera.zoom);
      drawPreview(ctx, preview.tool, points, preview.x, preview.y, selectedColorRef.current, routeFor);
      ctx.restore();
    }
  };
  const send = (message: object) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  const setShape = (shape: BoardShape) => {
    if (resizing?.shape.id === shape.id && shape.version !== resizing.shape.version) cancelResize();
    shapes.set(shape.id, shape);
    redraw();
  };
  const createShape = (shape: BoardShape) => {
    shapes.set(shape.id, shape);
    undoStack.push({ after: [shape] });
    redoStack.length = 0;
    selectedIds.clear();
    selectedIds.add(shape.id);
    send({ type: "shape_create", roomId: Number(roomId), shape });
    redraw();
  };
  const deleteSelected = () => {
    if (!canEdit || selectedIds.size === 0) return;
    const before = [...selectedIds].flatMap((id) => {
      const shape = shapes.get(id);
      return shape ? [shape] : [];
    });
    if (before.length === 0) return;
    for (const shape of before) {
      shapes.delete(shape.id);
      send({ type: "shape_delete", roomId: Number(roomId), shapeId: shape.id, version: shape.version });
    }
    undoStack.push({ before });
    redoStack.length = 0;
    selectedIds.clear();
    redraw();
  };
  const finishTextEditor = (commit: boolean) => {
    const editor = textEditor;
    const position = textEditorPosition;
    if (!editor || !position) return;
    const text = editor.value;
    textEditor = null;
    textEditorPosition = null;
    editor.remove();
    if (commit && text.trim().length > 0) {
      createShape({
        id: crypto.randomUUID(), version: 1, type: "text", x: position.x, y: position.y,
        text, fontSize: 24,
        style: { stroke: selectedColorRef.current, fill: null, strokeWidth: 1 },
      });
    }
  };
  const beginTextEditor = (x: number, y: number) => {
    finishTextEditor(true);
    const editor = document.createElement("textarea");
    editor.setAttribute("aria-label", "Text on whiteboard");
    editor.setAttribute("maxlength", "10000");
    editor.className = "fixed resize-none overflow-hidden outline-none";
    editor.spellcheck = true;
    editor.style.boxSizing = "border-box";
    editor.style.position = "fixed";
    editor.style.zIndex = "1000";
    editor.style.padding = "3px 6px";
    editor.style.fontFamily = "Arial, sans-serif";
    editor.style.color = selectedColorRef.current;
    editor.style.caretColor = selectedColorRef.current;
    editor.style.backgroundColor = "rgba(18, 18, 18, 0.92)";
    editor.style.border = "1px solid rgba(255, 255, 255, 0.65)";
    editor.style.borderRadius = "4px";
    editor.style.boxShadow = "0 2px 10px rgba(0, 0, 0, 0.25)";
    editor.style.whiteSpace = "pre-wrap";
    editor.style.overflowWrap = "anywhere";
    editor.placeholder = "Type here… (Enter to finish)";
    textEditor = editor;
    textEditorPosition = { x, y: y + 24 };
    editor.addEventListener("input", updateTextEditorPosition);
    editor.addEventListener("blur", () => finishTextEditor(true));
    editor.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finishTextEditor(false);
      } else if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        finishTextEditor(true);
      }
    });
    document.body.append(editor);
    updateTextEditorPosition();
    // Focus after the canvas pointer event finishes; focusing during pointerdown
    // can be overridden by the browser's default focus handling for the click.
    window.requestAnimationFrame(() => {
      if (textEditor !== editor || !editor.isConnected) return;
      editor.focus({ preventScroll: true });
    });
  };
  const applyHistory = (entry: HistoryEntry, undo: boolean) => {
    const shapeToRemove = undo ? entry.after : entry.before;
    const shapeToRestore = undo ? entry.before : entry.after;
    if (shapeToRemove && shapeToRestore) {
      for (const shape of shapeToRestore) {
        const current = shapes.get(shape.id);
        if (current) {
          const restored = { ...shape, version: current.version } as BoardShape;
          shapes.set(restored.id, restored);
          send({ type: "shape_update", roomId: Number(roomId), shape: restored });
        } else {
          const restored = { ...shape, version: 1 } as BoardShape;
          shapes.set(restored.id, restored);
          send({ type: "shape_create", roomId: Number(roomId), shape: restored });
        }
      }
    } else if (shapeToRemove) {
      for (const shape of shapeToRemove) {
        const current = shapes.get(shape.id) ?? shape;
        shapes.delete(shape.id);
        send({ type: "shape_delete", roomId: Number(roomId), shapeId: shape.id, version: current.version });
      }
    } else if (shapeToRestore) {
      for (const shape of shapeToRestore) {
        const restored = { ...shape, version: 1 } as BoardShape;
        shapes.set(restored.id, restored);
        send({ type: "shape_create", roomId: Number(roomId), shape: restored });
      }
    }
    selectedIds.clear();
    for (const shape of shapeToRestore ?? []) selectedIds.add(shape.id);
    redraw();
  };
  const undo = () => {
    if (!canEdit) return;
    const entry = undoStack.pop();
    if (!entry) return;
    applyHistory(entry, true);
    redoStack.push(entry);
  };
  const redo = () => {
    if (!canEdit) return;
    const entry = redoStack.pop();
    if (!entry) return;
    applyHistory(entry, false);
    undoStack.push(entry);
  };

  const handleSocketMessage = (event: MessageEvent) => {
    try {
      const message = JSON.parse(String(event.data));
      if (String(message.roomId) !== roomId) return;
      if (message.type === "shape_created" || message.type === "shape_updated") {
        const parsed = BoardShapeSchema.safeParse(message.shape);
        if (parsed.success) setShape(parsed.data);
      } else if (message.type === "shape_conflict") {
        const parsed = BoardShapeSchema.safeParse(message.shape);
        if (parsed.success) setShape(parsed.data);
      } else if (message.type === "shape_deleted" && typeof message.shapeId === "string") {
        if (resizing?.shape.id === message.shapeId) cancelResize();
        shapes.delete(message.shapeId);
        selectedIds.delete(message.shapeId);
        redraw();
      } else if (message.type === "cursor_moved" && typeof message.userId === "string") {
        if (typeof message.x !== "number" || typeof message.y !== "number") return;
        cursors.set(message.userId, {
          userId: message.userId,
          displayName: typeof message.displayName === "string" ? message.displayName : "Member",
          x: message.x,
          y: message.y,
          updatedAt: Date.now(),
        });
        redraw();
      } else if (message.type === "cursor_left" && typeof message.userId === "string") {
        cursors.delete(message.userId);
        redraw();
      }
    } catch {
      // Ignore unrelated or malformed realtime events.
    }
  };

  socket.addEventListener("message", handleSocketMessage);
  redraw();
  void fetchShapes(roomId, getToken()).then((history) => {
    if (disposed) return;
    for (const shape of history) if (!shapes.has(shape.id)) shapes.set(shape.id, shape);
    redraw();
  }).catch((error: unknown) => {
    if (disposed) return;
    console.error("Could not load board shapes", error);
    window.dispatchEvent(new Event("whitespace:canvas-load-error"));
  });

  const screenPoint = (event: PointerEvent | WheelEvent) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const point = (event: PointerEvent) => {
    const screen = screenPoint(event);
    return { x: (screen.x - camera.x) / camera.zoom, y: (screen.y - camera.y) / camera.zoom };
  };
  const midpoint = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const touchPointers = () => [...pointers.values()].filter((pointer) => pointer.pointerType === "touch");
  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") {
      pointers.set(event.pointerId, { ...screenPoint(event), pointerType: event.pointerType });
      const touches = touchPointers();
      if (touches.length >= 2) {
        // A second finger switches the interaction from drawing to moving the camera.
        drawing = false;
        points = [];
        moving = null;
        selecting = null;
        cancelResize();
        gestureActive = true;
        gesture = { distance: distance(touches[0], touches[1]), center: midpoint(touches[0], touches[1]) };
        canvas.setPointerCapture(event.pointerId);
        redraw();
        return;
      }
    }
    if (event.button === 1) {
      panning = screenPoint(event);
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (!canEdit || socket.readyState !== WebSocket.OPEN) return;
    const cursor = point(event);
    const tool = selectedToolRef.current;
    // Keep the click that opens the text editor out of pointer capture so the
    // newly focused textarea receives normal pointer and keyboard input.
    if (tool !== "text") canvas.setPointerCapture(event.pointerId);
    if (tool === "select") {
      const hit = !event.shiftKey && findHandle(cursor, event.pointerType === "touch");
      if (hit) {
        resizing = beginResize(hit.shape, ctx, hit.handle, cursor);
        canvas.style.cursor = hit.handle.cursor;
        return;
      }
      const hits = hitTestAll([...shapes.values()], cursor.x, cursor.y, ctx);
      if (hits.length > 0) {
        const sameStack = lastHit
          && Math.hypot(cursor.x - lastHit.x, cursor.y - lastHit.y) <= 8 / camera.zoom
          && hits.length === lastHit.ids.length
          && hits.every((id, index) => id === lastHit?.ids[index]);
        const index = sameStack ? (lastHit!.index + 1) % hits.length : 0;
        lastHit = { x: cursor.x, y: cursor.y, ids: hits, index };
        const hitId = hits[index];
        if (event.shiftKey) {
          if (selectedIds.has(hitId)) selectedIds.delete(hitId);
          else selectedIds.add(hitId);
          moving = null;
          selecting = null;
          redraw();
          return;
        }
        if (!selectedIds.has(hitId) || selectedIds.size === 0) {
          selectedIds.clear();
          selectedIds.add(hitId);
        }
        const before = [...selectedIds].flatMap((id) => {
          const shape = shapes.get(id);
          return shape ? [structuredClone(shape)] : [];
        });
        moving = before.length > 0 ? { before, x: cursor.x, y: cursor.y } : null;
        selecting = null;
      } else {
        lastHit = null;
        moving = null;
        selecting = { x: cursor.x, y: cursor.y, initialIds: event.shiftKey ? [...selectedIds] : [] };
        if (!event.shiftKey) selectedIds.clear();
      }
      redraw();
      return;
    }
    if (tool === "text") {
      beginTextEditor(cursor.x, cursor.y);
      return;
    }
    drawing = true;
    points = [cursor];
  };
  const handlePointerMove = (event: PointerEvent) => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { ...screenPoint(event), pointerType: event.pointerType });
    const touches = touchPointers();
    if (gestureActive && touches.length >= 2 && gesture) {
      const nextCenter = midpoint(touches[0], touches[1]);
      const nextDistance = distance(touches[0], touches[1]);
      const worldX = (gesture.center.x - camera.x) / camera.zoom;
      const worldY = (gesture.center.y - camera.y) / camera.zoom;
      camera.zoom = Math.min(4, Math.max(0.1, camera.zoom * (nextDistance / Math.max(gesture.distance, 1))));
      camera.x = nextCenter.x - worldX * camera.zoom;
      camera.y = nextCenter.y - worldY * camera.zoom;
      updateTextEditorPosition();
      gesture = { distance: nextDistance, center: nextCenter };
      announceZoom();
      redraw();
      return;
    }
    if (panning) {
      const screen = screenPoint(event);
      camera.x += screen.x - panning.x;
      camera.y += screen.y - panning.y;
      panning = screen;
      updateTextEditorPosition();
      redraw();
      return;
    }
    const cursor = point(event);
    if (socket.readyState === WebSocket.OPEN && Date.now() - cursorSentAt > 33) {
      cursorSentAt = Date.now();
      send({ type: "cursor", roomId: Number(roomId), x: cursor.x, y: cursor.y });
    }
    if (resizing) {
      resizePreview = resizing.preview(cursor);
      redraw();
      return;
    }
    canvas.style.cursor = selectedToolRef.current === "select" && !moving && !selecting
      ? findHandle(cursor, event.pointerType === "touch")?.handle.cursor ?? "" : "";
    if (moving && selectedIds.size > 0) {
      for (const before of moving.before) {
        const moved = translateShape(before, cursor.x - moving.x, cursor.y - moving.y);
        shapes.set(moved.id, moved);
      }
      redraw();
    } else if (selecting) {
      const rect = {
        x: Math.min(selecting.x, cursor.x),
        y: Math.min(selecting.y, cursor.y),
        width: Math.abs(cursor.x - selecting.x),
        height: Math.abs(cursor.y - selecting.y),
      };
      redraw(undefined, rect);
    } else if (drawing) {
      if (selectedToolRef.current === "freehand") points.push(cursor);
      redraw({ tool: selectedToolRef.current, x: cursor.x, y: cursor.y });
    }
  };
  const handlePointerUp = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (gestureActive) {
      if (touchPointers().length < 2) gesture = null;
      if (pointers.size === 0) gestureActive = false;
      return;
    }
    if (panning) {
      panning = null;
      return;
    }
    if (resizing) {
      const before = resizing.shape;
      const result = BoardShapeSchema.safeParse(resizing.preview(point(event)));
      cancelResize();
      if (result.success && socket.readyState === WebSocket.OPEN && shapes.get(before.id)?.version === before.version
        && JSON.stringify(result.data) !== JSON.stringify(before)) {
        const after = result.data;
        shapes.set(after.id, after);
        undoStack.push({ before: [before], after: [after] });
        redoStack.length = 0;
        send({ type: "shape_update", roomId: Number(roomId), shape: after });
      }
      redraw();
      return;
    }
    if (selecting) {
      const end = point(event);
      const rect = {
        x: Math.min(selecting.x, end.x),
        y: Math.min(selecting.y, end.y),
        width: Math.abs(end.x - selecting.x),
        height: Math.abs(end.y - selecting.y),
      };
      selectedIds.clear();
      for (const id of selecting.initialIds) selectedIds.add(id);
      const boxes = componentBoxes([...shapes.values()]);
      for (const shape of shapes.values()) {
        const intersects = shape.type === "line" || shape.type === "arrow"
          ? crosses(routeConnector(shape, boxes), rect, shape.style.strokeWidth / 2)
          : boundsIntersect(shapeBounds(shape, ctx), rect);
        if (intersects) selectedIds.add(shape.id);
      }
      selecting = null;
      redraw();
      return;
    }
    if (moving && selectedIds.size > 0) {
      const before = moving.before;
      const after = before.flatMap((shape) => {
        const current = shapes.get(shape.id);
        return current ? [current] : [];
      });
      moving = null;
      if (after.length > 0 && JSON.stringify(before) !== JSON.stringify(after)) {
        undoStack.push({ before, after });
        redoStack.length = 0;
        for (const shape of after) send({ type: "shape_update", roomId: Number(roomId), shape });
      }
      redraw();
      return;
    }
    if (!drawing) return;
    drawing = false;
    const end = point(event);
    const tool = selectedToolRef.current;
    const start = points[0];
    if (!start) return;
    let shape: BoardShape | null = null;
    const style = { stroke: selectedColorRef.current, fill: null, strokeWidth: 2 };
    if ((tool === "line" || tool === "arrow") && Math.hypot(end.x - start.x, end.y - start.y) >= 2) {
      shape = {
        id: crypto.randomUUID(), version: 1, type: tool,
        x1: start.x, y1: start.y, x2: end.x, y2: end.y, style,
      };
    } else if (tool === "freehand" && points.length > 1) {
      shape = { id: crypto.randomUUID(), version: 1, type: "freehand", points: [...points], style };
    } else {
      const width = Math.abs(end.x - start.x);
      const height = Math.abs(end.y - start.y);
      if (width >= 2 && height >= 2 && (tool === "rect" || tool === "database")) {
        shape = { id: crypto.randomUUID(), version: 1, type: "rect", variant: tool === "database" ? "database" : undefined, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width, height, style };
      } else if (width >= 2 && height >= 2 && tool === "diamond") {
        shape = { id: crypto.randomUUID(), version: 1, type: "diamond", x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width, height, style };
      } else if (width >= 2 && height >= 2 && tool === "circle") {
        const diameter = Math.max(width, height);
        const centerX = (start.x + end.x) / 2;
        const centerY = (start.y + end.y) / 2;
        shape = { id: crypto.randomUUID(), version: 1, type: "ellipse", x: centerX - diameter / 2, y: centerY - diameter / 2, width: diameter, height: diameter, style };
      }
    }
    drawing = false;
    points = [];
    if (shape) createShape(shape); else redraw();
  };
  const handlePointerCancel = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) {
      cancelResize();
      gesture = null;
      gestureActive = false;
      panning = null;
      drawing = false;
      moving = null;
      selecting = null;
      points = [];
      redraw();
    }
  };
  const handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    const screen = screenPoint(event);
    if (event.ctrlKey || event.metaKey) {
      zoomAt(screen.x, screen.y, Math.exp(-event.deltaY * 0.002));
    } else {
      camera.x -= event.deltaX;
      camera.y -= event.deltaY;
      redraw();
    }
  };
  const handleZoomIn = () => zoomAt(canvas.width / 2, canvas.height / 2, 1.2);
  const handleZoomOut = () => zoomAt(canvas.width / 2, canvas.height / 2, 1 / 1.2);
  const handleZoomReset = () => {
    camera.x = 0;
    camera.y = 0;
    camera.zoom = 1;
    updateTextEditorPosition();
    announceZoom();
    redraw();
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (resizing) {
      if (event.key === "Escape") {
        cancelResize();
        redraw();
      }
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo(); else undo();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      deleteSelected();
    }
  };
  const handleToolChange = () => {
    cancelResize();
    redraw();
  };
  const handleUndo = () => undo();
  const handleRedo = () => redo();
  const handleDelete = () => deleteSelected();

  canvas.addEventListener("toolchange", handleToolChange);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerCancel);
  canvas.addEventListener("wheel", handleWheel, { passive: false });
  canvas.addEventListener("contextmenu", preventContextMenu);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("whitespace:undo", handleUndo);
  window.addEventListener("whitespace:redo", handleRedo);
  window.addEventListener("whitespace:delete", handleDelete);
  window.addEventListener("whitespace:zoom-in", handleZoomIn);
  window.addEventListener("whitespace:zoom-out", handleZoomOut);
  window.addEventListener("whitespace:zoom-reset", handleZoomReset);
  const clearIdleCursors = window.setInterval(() => {
    const expiry = Date.now() - 5000;
    let changed = false;
    for (const [userId, cursor] of cursors) {
      if (cursor.updatedAt < expiry) {
        cursors.delete(userId);
        changed = true;
      }
    }
    if (changed) redraw();
  }, 1000);

  return () => {
    disposed = true;
    finishTextEditor(true);
    socket.removeEventListener("message", handleSocketMessage);
    canvas.removeEventListener("toolchange", handleToolChange);
    canvas.removeEventListener("pointerdown", handlePointerDown);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerup", handlePointerUp);
    canvas.removeEventListener("pointercancel", handlePointerCancel);
    canvas.removeEventListener("wheel", handleWheel);
    canvas.removeEventListener("contextmenu", preventContextMenu);
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("whitespace:undo", handleUndo);
    window.removeEventListener("whitespace:redo", handleRedo);
    window.removeEventListener("whitespace:delete", handleDelete);
    window.removeEventListener("whitespace:zoom-in", handleZoomIn);
    window.removeEventListener("whitespace:zoom-out", handleZoomOut);
    window.removeEventListener("whitespace:zoom-reset", handleZoomReset);
    window.clearInterval(clearIdleCursors);
  };
}

function preventContextMenu(event: MouseEvent) {
  event.preventDefault();
}
