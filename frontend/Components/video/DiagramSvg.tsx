"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BOARD_H, BOARD_W, type DiagramItem } from "@/lib/video/lesson";

/**
 * Draws a figure (a construction, a bearing diagram, a circle theorem...) from plain data, as SVG. Used by the
 * Sabi Video whiteboard (where each new item draws itself in while it is being explained) and by AI explanations
 * and model answers (a static figure inside the text). Nothing here ever interprets text as markup.
 */

const CHALK = "#f4f1e8";
const rad = (deg: number) => (deg * Math.PI) / 180;
// Board y points up, the screen's points down.
const px = (x: number) => x;
const py = (y: number) => BOARD_H - y;

/** SVG path for an arc about (cx, cy), drawn anticlockwise (as seen on screen) from `from` to `to` degrees. */
function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  let sweep = (to - from) % 360;
  if (sweep < 0) sweep += 360;
  const full = Math.abs(to - from) >= 360 || sweep === 0;
  const at = (deg: number) => `${px(cx + r * Math.cos(rad(deg))).toFixed(2)} ${py(cy + r * Math.sin(rad(deg))).toFixed(2)}`;
  if (full) {
    // Two half arcs: a single SVG arc cannot start and end at the same point.
    return `M ${at(0)} A ${r} ${r} 0 1 0 ${at(180)} A ${r} ${r} 0 1 0 ${at(360)}`;
  }
  return `M ${at(from)} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${at(from + sweep)}`;
}

export function DiagramShape({ item, fresh, delay, animate }: { item: DiagramItem; fresh: boolean; delay: number; animate: boolean }) {
  const reduce = useReducedMotion();
  const draw = fresh && animate && !reduce;
  const stroke = (color: string, dashed = false, width = 0.7) => ({
    stroke: color,
    strokeWidth: width,
    fill: "none" as const,
    strokeLinecap: "round" as const,
    strokeDasharray: dashed ? "2 1.6" : undefined,
  });
  const drawIn = draw
    ? { initial: { pathLength: 0, opacity: 0.4 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.9, delay, ease: "easeInOut" as const } }
    : {};
  const pop = draw ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.4, delay: delay + 0.5 } } : {};

  switch (item.kind) {
    case "line":
      return <motion.line x1={px(item.x1)} y1={py(item.y1)} x2={px(item.x2)} y2={py(item.y2)} {...stroke(item.dashed ? "#bfe3c8" : CHALK, item.dashed)} {...drawIn} />;
    case "arc":
      return <motion.path d={arcPath(item.cx, item.cy, item.r, item.from, item.to)} {...stroke("#fde68a", false, 0.6)} {...drawIn} />;
    case "angle": {
      const mid = (item.from + item.to) / 2;
      return (
        <motion.g {...pop}>
          <path d={arcPath(item.x, item.y, 5, item.from, item.to)} {...stroke("#86efac", false, 0.6)} />
          {item.label && (
            <text x={px(item.x + 9.5 * Math.cos(rad(mid)))} y={py(item.y + 9.5 * Math.sin(rad(mid)))} fill="#86efac" fontSize="3.2" textAnchor="middle" dominantBaseline="middle">
              {item.label}
            </text>
          )}
        </motion.g>
      );
    }
    case "point":
      return (
        <motion.g {...pop}>
          <circle cx={px(item.x)} cy={py(item.y)} r={0.9} fill={CHALK} />
          <text x={px(item.x) + 1.6} y={py(item.y) - 1.8} fill={CHALK} fontSize="4" fontWeight="600" fontStyle="italic">
            {item.name}
          </text>
        </motion.g>
      );
    case "label":
      return (
        <motion.text x={px(item.x)} y={py(item.y)} fill="#fde68a" fontSize="3.4" textAnchor="middle" dominantBaseline="middle" {...pop}>
          {item.text}
        </motion.text>
      );
  }
}

/** A finished figure on a dark chalkboard panel, for use inside explanations. */
export function DiagramFigure({ items }: { items: DiagramItem[] }) {
  return (
    <figure className="my-3 w-full max-w-[560px] overflow-hidden rounded-xl border-4 border-[#7a5230] bg-[#1b3322] p-1" data-testid="diagram-figure">
      <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} className="w-full" role="img" aria-label="Diagram">
        {items.map((item, i) => (
          <DiagramShape key={i} item={item} fresh={false} delay={0} animate={false} />
        ))}
      </svg>
    </figure>
  );
}
