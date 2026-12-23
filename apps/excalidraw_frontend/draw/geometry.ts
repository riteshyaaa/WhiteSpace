import { componentBoxes, routeConnector, type Route } from "./connectors";
import type { BoardShape } from "@repo/common/type";

export function translateShape(shape: BoardShape, dx: number, dy: number): BoardShape {
  if (shape.type === "freehand") {
    return { ...shape, points: shape.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
  }
  if (shape.type === "line" || shape.type === "arrow") {
    return { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy };
  }
  return { ...shape, x: shape.x + dx, y: shape.y + dy };
}

function distanceToSegment(x: number, y: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(x - x1, y - y1);
  const projection = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / lengthSquared));
  return Math.hypot(x - (x1 + projection * dx), y - (y1 + projection * dy));
}

export function hitTestAll(
  shapes: BoardShape[],
  x: number,
  y: number,
  ctx: CanvasRenderingContext2D,
): string[] {
  const hits: string[] = [];
  const boxes = componentBoxes(shapes);
  for (const shape of [...shapes].reverse()) {
    if (shape.type === "rect" || shape.type === "ellipse" || shape.type === "diamond") {
      if (x >= shape.x - 5 && x <= shape.x + shape.width + 5 && y >= shape.y - 5 && y <= shape.y + shape.height + 5) hits.push(shape.id);
    } else if (shape.type === "line" || shape.type === "arrow") {
      const path = routeConnector(shape, boxes);
      const tolerance = Math.max(9, shape.style.strokeWidth + 5);
      if (path.some((p, i) => i > 0 && distanceToSegment(x, y, path[i-1].x, path[i-1].y, p.x, p.y) <= tolerance)) {
        hits.push(shape.id);
      }
    } else if (shape.type === "text") {
      ctx.font = `${shape.fontSize}px sans-serif`;
      const lines = shape.text.split("\n");
      const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
      const height = shape.fontSize * 1.2 * lines.length;
      if (x >= shape.x && x <= shape.x + width && y >= shape.y - shape.fontSize && y <= shape.y - shape.fontSize + height) hits.push(shape.id);
    } else if (shape.points.some((point) => Math.hypot(point.x - x, point.y - y) < 9)) {
      hits.push(shape.id);
    }
  }
  return hits;
}

export function boundsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y;
}

export function shapeBounds(shape: BoardShape, ctx: CanvasRenderingContext2D, route?: Route) {
  if (shape.type === "rect" || shape.type === "ellipse" || shape.type === "diamond") {
    return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  }
  if (shape.type === "text") {
    ctx.font = `${shape.fontSize}px sans-serif`;
    const lines = shape.text.split("\n");
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
    return { x: shape.x, y: shape.y - shape.fontSize, width, height: shape.fontSize * 1.2 * lines.length };
  }
  if (shape.type === "line" || shape.type === "arrow") {
    if (route) return pointBounds(route);
    const x = Math.min(shape.x1, shape.x2);
    const y = Math.min(shape.y1, shape.y2);
    return { x, y, width: Math.abs(shape.x2 - shape.x1), height: Math.abs(shape.y2 - shape.y1) };
  }
  return pointBounds(shape.points);
}

function pointBounds(points: Route) {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}
