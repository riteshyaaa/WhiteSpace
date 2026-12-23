import { type Router, type Route } from "./connectors";
import { handles } from "./resize";
import type { BoardShape } from "@repo/common/type";
import type { Tool } from "@/context/ToolContext";
import { shapeBounds } from "./geometry";

export type RemoteCursor = { userId: string; displayName: string; x: number; y: number; updatedAt: number };
export type Camera = { x: number; y: number; zoom: number };

export function drawScene(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  shapes: BoardShape[],
  selectedIds: ReadonlySet<string>,
  cursors: RemoteCursor[],
  camera: Camera,
  showHandles: boolean,
  routeFor: Router,
) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.zoom, camera.zoom);
  for (const shape of shapes) {
    const route = shape.type === "line" || shape.type === "arrow" ? routeFor(shape) : undefined;
    drawShape(ctx, shape, route);
    if (selectedIds.has(shape.id)) {
      const bounds = shapeBounds(shape, ctx, route);
      ctx.save();
      ctx.strokeStyle = "#78a9ff";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(bounds.x - 5, bounds.y - 5, bounds.width + 10, bounds.height + 10);
      ctx.restore();
    }
  }
  if (showHandles && selectedIds.size === 1) {
    const selected = shapes.find(shape => selectedIds.has(shape.id));
    if (selected) {
      ctx.save();
      ctx.lineWidth = 1.5 / camera.zoom;
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#4578ee";
      for (const handle of handles(selected, ctx)) {
        ctx.beginPath();
        ctx.arc(handle.x, handle.y, 5 / camera.zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  for (const cursor of cursors) {
    ctx.font = "12px sans-serif";
    const label = cursor.displayName.slice(0, 32);
    const labelWidth = ctx.measureText(label).width + 12;
    ctx.fillStyle = "#8b5cf6";
    ctx.fillRect(cursor.x + 7, cursor.y + 7, labelWidth, 22);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cursor.x + 13, cursor.y + 22);
    ctx.fillStyle = "#8b5cf6";
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSelectionMarquee(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  ctx.save();
  ctx.fillStyle = "rgba(120, 169, 255, 0.14)";
  ctx.strokeStyle = "#78a9ff";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
  ctx.restore();
}

export function drawPreview(
  ctx: CanvasRenderingContext2D,
  tool: Tool,
  points: Array<{ x: number; y: number }>,
  x: number,
  y: number,
  color: string,
  routeFor: Router,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  if (tool === "freehand") {
    if (points.length < 1) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  } else if (tool === "database" && points[0]) {
    drawDatabase(ctx, Math.min(points[0].x, x), Math.min(points[0].y, y), Math.abs(x - points[0].x), Math.abs(y - points[0].y));
  } else if (tool === "rect" && points[0]) {
    ctx.strokeRect(Math.min(points[0].x, x), Math.min(points[0].y, y), Math.abs(x - points[0].x), Math.abs(y - points[0].y));
  } else if (tool === "circle" && points[0]) {
    const diameter = Math.max(Math.abs(x - points[0].x), Math.abs(y - points[0].y));
    ctx.beginPath();
    ctx.ellipse((points[0].x + x) / 2, (points[0].y + y) / 2, diameter / 2, diameter / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tool === "diamond" && points[0]) {
    traceDiamond(ctx, Math.min(points[0].x, x), Math.min(points[0].y, y), Math.abs(x - points[0].x), Math.abs(y - points[0].y));
    ctx.stroke();
  } else if ((tool === "line" || tool === "arrow") && points[0]) {
    const route = routeFor({ x1: points[0].x, y1: points[0].y, x2: x, y2: y });
    drawConnector(ctx, route, tool === "arrow");
  }
}

function drawDatabase(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = false) {
  const rx = w / 2;
  const ry = Math.min(h / 6, w / 5);
  ctx.beginPath();
  ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, 2 * Math.PI);
  ctx.ellipse(x + rx, y + h - ry, rx, ry, 0, 0, Math.PI);
  ctx.closePath();
  if (fill) ctx.fill();
  ctx.stroke();
  for (const center of [y + ry, y + h / 2]) {
    ctx.beginPath();
    ctx.ellipse(x + rx, center, rx, ry, 0, 0, Math.PI);
    ctx.stroke();
  }
}

function traceDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width, y + height / 2);
  ctx.lineTo(x + width / 2, y + height);
  ctx.lineTo(x, y + height / 2);
  ctx.closePath();
}

function drawConnector(ctx: CanvasRenderingContext2D, route: Route, arrow: boolean) {
  ctx.beginPath();
  ctx.moveTo(route[0].x, route[0].y);
  for (let i = 1; i < route.length; i++) ctx.lineTo(route[i].x, route[i].y);
  ctx.stroke();
  if (!arrow) return;

  const { x: x2, y: y2 } = route[route.length - 1];
  const tail = route[route.length - 2];
  const angle = Math.atan2(y2 - tail.y, x2 - tail.x);
  const headLength = 12;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLength * Math.cos(angle - Math.PI / 6), y2 - headLength * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLength * Math.cos(angle + Math.PI / 6), y2 - headLength * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fill();
}

function drawShape(ctx: CanvasRenderingContext2D, shape: BoardShape, route?: Route) {
  ctx.strokeStyle = shape.style.stroke;
  ctx.fillStyle = shape.style.fill ?? "transparent";
  ctx.lineWidth = shape.style.strokeWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (shape.type === "rect" && shape.variant === "database") {
    drawDatabase(ctx, shape.x, shape.y, shape.width, shape.height, !!shape.style.fill);
  } else if (shape.type === "rect") {
    if (shape.style.fill) ctx.fillRect(shape.x, shape.y, shape.width, shape.height);
    ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
  } else if (shape.type === "ellipse") {
    ctx.beginPath();
    ctx.ellipse(shape.x + shape.width / 2, shape.y + shape.height / 2, shape.width / 2, shape.height / 2, 0, 0, Math.PI * 2);
    if (shape.style.fill) ctx.fill();
    ctx.stroke();
  } else if (shape.type === "diamond") {
    traceDiamond(ctx, shape.x, shape.y, shape.width, shape.height);
    if (shape.style.fill) ctx.fill();
    ctx.stroke();
  } else if (shape.type === "line" || shape.type === "arrow") {
    if (route) drawConnector(ctx, route, shape.type === "arrow");
  } else if (shape.type === "freehand") {
    ctx.beginPath();
    shape.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
    ctx.stroke();
  } else {
    ctx.font = `${shape.fontSize}px sans-serif`;
    ctx.fillStyle = shape.style.stroke;
    const lineHeight = shape.fontSize * 1.2;
    shape.text.split("\n").forEach((line, index) => ctx.fillText(line, shape.x, shape.y + index * lineHeight));
  }
}
