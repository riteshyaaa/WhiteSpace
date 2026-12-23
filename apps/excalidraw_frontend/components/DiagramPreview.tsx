"use client";

import { useRef, useState } from "react";
import { Move, RotateCcw } from "lucide-react";

const examples = [
  { name: "Untitled Diagram", labels: ["Idea", "Create", "Share"] },
  { name: "System design", labels: ["Client", "API", "Store"] },
];
const initial = [{ x: 128, y: 119 }, { x: 377, y: 165 }, { x: 630, y: 112 }];
const colors = ["#2563eb", "#15803d", "#c2410c"];

export function DiagramPreview() {
  const [example, setExample] = useState(0);
  const [nodes, setNodes] = useState(initial);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  function move(index: number, x: number, y: number) {
    const position = { x: Math.max(78, Math.min(682, x)), y: Math.max(58, Math.min(222, y)) };
    setNodes(current => current.map((node, i) => i === index ? position : node));
  }

  return (
    <div id="preview" className="mx-auto mt-12 max-w-4xl scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_18px_55px_-24px_#47618d55] sm:p-3">
      <div className="flex items-center justify-between gap-1 pb-2 text-xs font-medium sm:text-sm">
        <div className="flex gap-1">
          {examples.map(({ name }, i) => (
            <button key={name} aria-pressed={i === example} onClick={() => {
              if (i !== example) { setExample(i); setNodes(initial); }
            }} className="rounded-lg px-2 py-2 text-slate-500 hover:bg-slate-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 sm:px-4">
              {name}
            </button>
          ))}
        </div>
        <button aria-label="Reset diagram" title="Reset diagram" onClick={() => setNodes(initial)}
          className="group rounded-lg p-2 text-slate-600 hover:bg-slate-100">
          <RotateCcw size={17} className="transition-transform group-hover:-rotate-45" />
        </button>
      </div>
      <div className="paper-grid rounded-xl border border-slate-200 bg-slate-50/60">
        <svg viewBox="0 0 760 280" className="block w-full select-none" aria-label="Interactive diagram">
          {nodes.slice(1).map((b, i) => {
            const a = nodes[i];
            const angle = Math.atan2(b.y - a.y, b.x - a.x);
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            if (length < 170) return null;
            const end = length - 81;
            return <g key={i} transform={`translate(${a.x} ${a.y}) rotate(${angle * 180 / Math.PI})`}
              fill="none" stroke="#64748b" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <path d={`M 76 0 C ${end / 2} -28 ${end - 38} 24 ${end} 0 l -16 -1 m 16 1 l -7 15`} />
            </g>;
          })}
          {nodes.map(({ x, y }, i) => (
            <g key={i} transform={`translate(${x} ${y})`} tabIndex={0} role="group"
              aria-label={examples[example].labels[i] + ". Move with arrow keys."}
              className="demo-node touch-none cursor-grab active:cursor-grabbing"
              style={{ color: colors[i] }}
              onKeyDown={event => {
                const key = event.key;
                if (!key.startsWith("Arrow")) return;
                event.preventDefault();
                move(i, x + (key === "ArrowLeft" ? -10 : key === "ArrowRight" ? 10 : 0),
                  y + (key === "ArrowUp" ? -10 : key === "ArrowDown" ? 10 : 0));
              }}
              onPointerDown={event => {
                if (!event.isPrimary) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                const p = localPoint(event);
                drag.current = { id: event.pointerId, dx: p.x - x, dy: p.y - y };
              }}
              onPointerMove={event => {
                if (drag.current?.id !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const p = localPoint(event);
                move(i, p.x - drag.current.dx, p.y - drag.current.dy);
              }}
              onLostPointerCapture={() => { drag.current = null; }}>
              <g fill="white" stroke="currentColor" strokeWidth="4">
                {i === 1 ? <ellipse rx="68" ry="48" /> :
                  example === 1 && i === 2 ?
                    <path d="M-60 -32 a60 14 0 0 1 120 0 V32 a60 14 0 0 1 -120 0 Z M-60 -32 a60 14 0 0 0 120 0" /> :
                    <rect x="-66" y="-40" width="132" height="80" rx="12" transform={i ? "rotate(3)" : "rotate(-3)"} />}
              </g>
              <text textAnchor="middle" y="9" fill="currentColor" fontSize="27" fontWeight="600">{examples[example].labels[i]}</text>
            </g>
          ))}
        </svg>
        <p className="flex items-center justify-center gap-2 pb-4 text-xs text-slate-600"><Move size={14} /> Drag a shape or use the arrow keys</p>
      </div>
    </div>
  );
}

function localPoint(event: React.PointerEvent<SVGGElement>) {
  const matrix = event.currentTarget.ownerSVGElement!.getScreenCTM()!;
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}
