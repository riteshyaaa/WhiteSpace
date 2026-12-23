import type { BoardShape } from "@repo/common/type";

type Point = { x: number; y: number };
type Box = Point & { width: number; height: number };
type Connector = Pick<Extract<BoardShape, { type: "line" | "arrow" }>, "x1" | "y1" | "x2" | "y2">;
export type Route = Point[];

// Clip a segment to each axis of the box. An empty interval means no hit.
export function intersects(a: Point, b: Point, box: Box, pad = 0) {
  let low = 0, high = 1;
  for (const axis of ["x", "y"] as const) {
    const delta = b[axis] - a[axis];
    const min = box[axis] - pad - a[axis];
    const max = min + (axis === "x" ? box.width : box.height) + 2 * pad;
    if (!delta) {
      if (min > 0 || max < 0) return false;
      continue;
    }
    low = Math.max(low, (delta > 0 ? min : max) / delta);
    high = Math.min(high, (delta > 0 ? max : min) / delta);
    if (low > high) return false;
  }
  return true;
}

export function crosses(path: Route, box: Box, pad = 0) {
  return path.some((p, i) => i > 0 && intersects(path[i - 1], p, box, pad));
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
});

// Sample rounded elbows once so painting and pointer selection share a path.
function rounded(points: Point[]): Route {
  const path = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], prev = points[i - 1], next = points[i + 1];
    const incoming = distance(p, prev), outgoing = distance(p, next);
    const radius = Math.min(36, incoming / 2, outgoing / 2);
    if (!radius) continue;
    const a = mix(p, prev, radius / incoming), b = mix(p, next, radius / outgoing);
    for (let step = 0; step <= 12; step++) {
      const t = step / 12;
      path.push(mix(mix(a, p, t), mix(p, b, t), t));
    }
  }
  path.push(points[points.length - 1]);
  return path;
}

export function routeConnector({ x1, y1, x2, y2 }: Connector, boxes: Box[]): Route {
  const a = { x: x1, y: y1 }, b = { x: x2, y: y2 };
  const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
  const direct = [a, b];
  if (Math.max(dx, dy) < 24) return direct;
  let source = false, target = false;
  const obstacles = boxes.filter(box => {
    const start = intersects(a, a, box, 10), end = intersects(b, b, box, 10);
    if (start && !end) source = true;
    if (end && !start) target = true;
    return !start && !end;
  });
  const blocked = obstacles.filter(box => intersects(a, b, box, 6));
  const viaX = (x: number) => rounded([a, { x, y: y1 }, { x, y: y2 }, b]);
  const viaY = (y: number) => rounded([a, { x: x1, y }, { x: x2, y }, b]);
  const clear = (path: Route) => !obstacles.some(box => crosses(path, box, 6));
  if (Math.min(dx, dy) >= 16 && (blocked.length || (source && target))) {
    const horizontal = viaX((x1 + x2) / 2), vertical = viaY((y1 + y2) / 2);
    for (const path of dx >= dy ? [horizontal, vertical] : [vertical, horizontal]) {
      if (clear(path)) return path;
    }
  }
  if (!blocked.length) return direct;

  // Expand the detour if another component occupies the first available lane.
  const candidates: Route[] = [];
  for (const side of ["top", "bottom", "left", "right"] as const) {
    const vertical = side === "left" || side === "right";
    if ((vertical ? dy : dx) < 16) continue;
    const positive = side === "bottom" || side === "right";
    let hits = blocked;
    let lane = positive ? -Infinity : Infinity;
    for (let pass = 0; pass < 3; pass++) {
      for (const box of hits) {
        const low = vertical ? box.x : box.y;
        const high = low + (vertical ? box.width : box.height);
        lane = positive ? Math.max(lane, high + 22) : Math.min(lane, low - 22);
      }
      const path = vertical ? viaX(lane) : viaY(lane);
      hits = obstacles.filter(box => crosses(path, box, 6));
      if (!hits.length) {
        candidates.push(path);
        break;
      }
    }
  }
  const length = (path: Route) => path.reduce((sum, p, i) => i ? sum + distance(path[i - 1], p) : 0, 0);
  return candidates.sort((p, q) => length(p) - length(q))[0] ?? direct;
}

type Component = Extract<BoardShape, { type: "rect" | "ellipse" | "diamond" }>;

export function componentBoxes(shapes: BoardShape[]): Component[] {
  return shapes.filter((shape): shape is Component =>
    shape.type === "rect" || shape.type === "ellipse" || shape.type === "diamond");
}

// Canvas edits replace shape objects. Reuse routes until a component changes.
export function createRouter() {
  let boxes: Component[] = [];
  let routes = new WeakMap<Connector, Route>();
  return (scene: BoardShape[]) => {
    const next = componentBoxes(scene);
    if (next.length !== boxes.length || next.some((box, i) => boxes[i] !== box)) {
      boxes = next;
      routes = new WeakMap();
    }
    return (connector: Connector) => {
      const cached = routes.get(connector);
      if (cached) return cached;
      const path = routeConnector(connector, boxes);
      routes.set(connector, path);
      return path;
    };
  };
}

export type Router = ReturnType<ReturnType<typeof createRouter>>;
