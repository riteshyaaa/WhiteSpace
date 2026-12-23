"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Circle, Database, Diamond, Minus, MousePointer2, Pencil, Plus, Redo2, RectangleHorizontalIcon, Trash2, Type, Undo2 } from "lucide-react";
import Link from "next/link";
import type { RoomRole } from "@repo/common/type";
import InitializeCanvas from "@/draw";
import { useTool, type Tool } from "@/context/ToolContext";
import { IconButton } from "./IconButton";

const hints: Record<Tool, string> = {
  select: "Drag a corner to resize. Shift-click to select more.",
  rect: "Drag diagonally to draw a rectangle.",
  circle: "Drag to draw a circle. Resize it with Select to make an ellipse.",
  database: "Drag to place a database.",
  diamond: "Drag to draw a decision point.",
  line: "Drag between components. Lines bend around obstacles.",
  arrow: "Drag to the target. Arrows bend automatically.",
  freehand: "Press and drag to sketch.",
  text: "Click to type. Enter saves, Shift+Enter adds a line.",
};

export default function Canvas({
  roomId,
  socket,
  role,
}: {
  roomId: string;
  socket: WebSocket;
  role: RoomRole;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const { selectedTool, setSelectedTool, selectedToolRef, selectedColor, setSelectedColor, selectedColorRef } = useTool();
  useEffect(() => {
    canvasRef.current?.dispatchEvent(new Event("toolchange"));
  }, [selectedTool]);

  const canEdit = role === "OWNER" || role === "EDITOR";

  useEffect(() => {
    const updateSize = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const handleZoom = (event: Event) => {
      const nextZoom = (event as CustomEvent<number>).detail;
      if (typeof nextZoom === "number") setZoom(nextZoom);
    };
    window.addEventListener("whitespace:zoom-changed", handleZoom);
    return () => window.removeEventListener("whitespace:zoom-changed", handleZoom);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;
    const handleShapeLoadError = () => {
      setCanvasError("Saved shapes could not be loaded. Realtime drawing is still available; refresh to try again.");
    };
    window.addEventListener("whitespace:canvas-load-error", handleShapeLoadError);

    void InitializeCanvas(canvas, roomId, socket, selectedToolRef, selectedColorRef, canEdit).then(
      (disposeCanvas) => {
        if (disposed) {
          disposeCanvas();
          return;
        }
        cleanup = disposeCanvas;
      },
    ).catch((error: unknown) => {
      console.error("Could not initialize board", error);
      setCanvasError("Could not load this board. Refresh to try again.");
    });

    return () => {
      disposed = true;
      window.removeEventListener("whitespace:canvas-load-error", handleShapeLoadError);
      cleanup?.();
    };
  }, [roomId, socket, selectedToolRef, canEdit, size.width, size.height]);

  return (
    <div className="h-screen overflow-hidden bg-black">
      <canvas ref={canvasRef} width={size.width} height={size.height} className="touch-none" aria-label="Collaborative whiteboard" />

      <Link href={"/rooms?from=" + roomId} className="fixed right-3 bottom-20 md:bottom-auto md:top-3 rounded-xl bg-white/95 px-4 py-3 text-sm font-medium text-neutral-700 shadow-lg transition hover:bg-white">
        Rooms
      </Link>

      <div className="fixed left-1/2 top-3 z-10 w-max max-w-[calc(100vw-1rem)] md:max-w-[calc(100vw-12rem)] -translate-x-1/2 rounded-2xl border border-neutral-300/80 bg-neutral-200/95 p-1.5 shadow-lg backdrop-blur">
        <div className="flex flex-wrap items-center justify-center gap-0.5">
          <IconButton icon={<MousePointer2 size={19} />} label="Select, move and resize" activated={selectedTool === "select"} onClick={() => setSelectedTool("select")} disabled={!canEdit} />
          <IconButton
            icon={<RectangleHorizontalIcon size={20} />}
            label="Rectangle tool"
            activated={selectedTool === "rect"}
            onClick={() => setSelectedTool("rect")}
            disabled={!canEdit}
          />
          <IconButton
            icon={<Circle size={20} />}
            label="Circle tool"
            activated={selectedTool === "circle"}
            onClick={() => setSelectedTool("circle")}
            disabled={!canEdit}
          />
          <IconButton icon={<Diamond size={19} />} label="Diamond tool" activated={selectedTool === "diamond"} onClick={() => setSelectedTool("diamond")} disabled={!canEdit} />
          <IconButton icon={<Database size={19} />} label="Database tool" activated={selectedTool === "database"} onClick={() => setSelectedTool("database")} disabled={!canEdit} />
          <IconButton icon={<Minus size={19} />} label="Auto-routing line tool" activated={selectedTool === "line"} onClick={() => setSelectedTool("line")} disabled={!canEdit} />
          <IconButton icon={<ArrowRight size={19} />} label="Auto-routing arrow tool" activated={selectedTool === "arrow"} onClick={() => setSelectedTool("arrow")} disabled={!canEdit} />
          <IconButton icon={<Pencil size={19} />} label="Freehand tool" activated={selectedTool === "freehand"} onClick={() => setSelectedTool("freehand")} disabled={!canEdit} />
          <IconButton icon={<Type size={19} />} label="Text tool" activated={selectedTool === "text"} onClick={() => setSelectedTool("text")} disabled={!canEdit} />
          <span className="mx-1 h-7 w-px bg-black/10" />
          <label title="Stroke color" className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-black/10">
            <input type="color" aria-label="Stroke color" value={selectedColor} disabled={!canEdit} onChange={(event) => setSelectedColor(event.target.value)} className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0 disabled:cursor-not-allowed" />
          </label>
          <span className="mx-1 h-7 w-px bg-black/10" />
          <IconButton icon={<Undo2 size={19} />} label="Undo (Ctrl+Z)" onClick={() => window.dispatchEvent(new Event("whitespace:undo"))} disabled={!canEdit} />
          <IconButton icon={<Redo2 size={19} />} label="Redo (Ctrl+Shift+Z)" onClick={() => window.dispatchEvent(new Event("whitespace:redo"))} disabled={!canEdit} />
          <IconButton icon={<Trash2 size={18} />} label="Delete selected shape" onClick={() => window.dispatchEvent(new Event("whitespace:delete"))} disabled={!canEdit} />
        </div>
      </div>
      <div className="fixed bottom-4 right-4 flex items-center gap-1 rounded-xl bg-white/95 p-1.5 shadow-lg" aria-label="Canvas zoom controls">
        <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => window.dispatchEvent(new Event("whitespace:zoom-out"))} className="grid h-9 w-9 place-items-center rounded-lg text-neutral-700 transition hover:bg-neutral-100">
          <Minus size={18} />
        </button>
        <button type="button" title="Reset zoom" aria-label={`Reset zoom, currently ${Math.round(zoom * 100)} percent`} onClick={() => window.dispatchEvent(new Event("whitespace:zoom-reset"))} className="min-w-14 rounded-lg px-2 py-2 text-xs font-medium tabular-nums text-neutral-700 transition hover:bg-neutral-100">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => window.dispatchEvent(new Event("whitespace:zoom-in"))} className="grid h-9 w-9 place-items-center rounded-lg text-neutral-700 transition hover:bg-neutral-100">
          <Plus size={18} />
        </button>
      </div>
      <p className="pointer-events-none fixed bottom-5 left-4 hidden sm:block max-w-[calc(100vw-12rem)] rounded-lg bg-neutral-900 px-3 py-2 text-xs text-neutral-300 shadow-sm">
        {canEdit ? hints[selectedTool] : "View only. Pinch or scroll to explore."}
      </p>
      {canvasError && <p role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-xl bg-red-600 px-4 py-3 text-sm text-white shadow-lg">{canvasError}</p>}
    </div>
  );
}
