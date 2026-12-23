import type { BoardShape } from "@repo/common/type";
import { shapeBounds } from "./geometry";

type Point = { x: number; y: number };
type Handle = Point & { name: string; cursor: string };

export function handles(shape: BoardShape, ctx: CanvasRenderingContext2D): Handle[] {
  if (shape.type === "line" || shape.type === "arrow") {
    return [
      { name: "start", x: shape.x1, y: shape.y1, cursor: "crosshair" },
      { name: "end", x: shape.x2, y: shape.y2, cursor: "crosshair" },
    ];
  }
  const { x, y, width, height } = shapeBounds(shape, ctx);
  return [
    { name: "nw", x, y, cursor: "nwse-resize" },
    { name: "ne", x: x + width, y, cursor: "nesw-resize" },
    { name: "sw", x, y: y + height, cursor: "nesw-resize" },
    { name: "se", x: x + width, y: y + height, cursor: "nwse-resize" },
  ];
}

export function beginResize(shape: BoardShape, ctx: CanvasRenderingContext2D, handle: Handle, start: Point) {
  const bounds = shapeBounds(shape, ctx);
  const west = handle.name.includes("w");
  const north = handle.name.includes("n");
  const anchorX = bounds.x + (west ? bounds.width : 0);
  const anchorY = bounds.y + (north ? bounds.height : 0);

  function preview(point: Point): BoardShape {
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    if (!dx && !dy) return shape;
    if (shape.type === "line" || shape.type === "arrow") {
      return handle.name === "start"
        ? { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy }
        : { ...shape, x2: shape.x2 + dx, y2: shape.y2 + dy };
    }
    const width = Math.max(2, bounds.width + (west ? -dx : dx));
    const height = Math.max(2, bounds.height + (north ? -dy : dy));
    const x = west ? anchorX - width : anchorX;
    const y = north ? anchorY - height : anchorY;
    if (shape.type === "text") {
      const scale = Math.hypot(width, height) / Math.hypot(bounds.width, bounds.height);
      const fontSize = Math.min(256, Math.max(8, shape.fontSize * scale));
      const size = shapeBounds({ ...shape, fontSize }, ctx);
      return { ...shape, fontSize, x: anchorX - (west ? size.width : 0),
        y: anchorY - (north ? size.height : 0) + fontSize };
    }
    if (shape.type === "freehand") {
      return { ...shape, points: shape.points.map(p => ({
        x: bounds.width ? x + (p.x - bounds.x) * width / bounds.width : p.x,
        y: bounds.height ? y + (p.y - bounds.y) * height / bounds.height : p.y,
      })) };
    }
    return { ...shape, x, y, width, height };
  }
  return { shape, preview, cursor: handle.cursor };
}
