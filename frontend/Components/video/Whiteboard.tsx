"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import MathSpan, { renderTex } from "@/Components/content/MathSpan";
import { BOARD_H, BOARD_W, type BoardLine, type Emphasis } from "@/lib/video/lesson";
import { DiagramShape } from "./DiagramSvg";

interface WhiteboardProps {
  lines: BoardLine[];
  /** Index of the step being narrated now — only its line is "live" (full brightness, animates in). */
  currentId: number;
  /** True while the lesson is playing naturally; seeking/pausing shows lines instantly, without writing them out. */
  animate: boolean;
  /** Playback speed, so the writing keeps pace with the voice. */
  rate: number;
}

const LINE_STYLE: Record<Emphasis, string> = {
  normal: "text-[1.35rem] leading-snug text-[#f4f1e8] sm:text-[1.6rem]",
  heading: "text-[1.5rem] font-semibold leading-snug text-[#fde68a] underline decoration-[#fde68a]/50 underline-offset-8 sm:text-[1.8rem]",
  note: "text-[1.05rem] italic leading-snug text-[#bfe3c8] sm:text-[1.2rem]",
  result: "rounded-lg border-2 border-[#facc15] bg-[#facc15]/10 px-4 py-2 text-[1.5rem] font-semibold text-[#fde68a] sm:text-[1.8rem]",
};

/** Plain-text version of a LaTeX line, for when it cannot be typeset: \text{..} keeps its words, commands go. */
function plainFromLatex(latex: string): string {
  return latex
    .replace(/\\text(?:color)?\{[^}]*\}\{([^}]*)\}/g, "$1")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\(?:displaystyle|circ)/g, (m) => (m.endsWith("circ") ? "°" : ""))
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}^_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** A maths line. A line KaTeX cannot typeset is shown as readable text, never as red source code on the board. */
function BoardMath({ latex }: { latex: string }) {
  const tex = `\\displaystyle ${latex}`;
  if (renderTex(tex, false).includes("katex-error")) return <span>{plainFromLatex(latex)}</span>;
  return <MathSpan tex={tex} />;
}

/**
 * The chalkboard. Each step's line "writes itself" with a left-to-right wipe; earlier lines stay put
 * (slightly dimmed) so the student sees the working build up, exactly as on a real board.
 * The board is decorative: its content is carried by the narration, captions and transcript, so it is
 * hidden from assistive technology rather than read out a second time.
 */
export default function Whiteboard({ lines, currentId, animate, rate }: WhiteboardProps) {
  const reduce = useReducedMotion();
  const endRef = useRef<HTMLDivElement>(null);
  const writeMs = Math.max(250, 700 / rate);

  useEffect(() => {
    // Optional call: not every environment (older browsers, jsdom) implements scrollIntoView.
    endRef.current?.scrollIntoView?.({ block: "nearest", behavior: reduce || !animate ? "auto" : "smooth" });
  }, [lines.length, currentId, animate, reduce]);

  return (
    <div aria-hidden="true" data-testid="whiteboard" className="flex h-full w-full flex-col gap-3 overflow-y-auto px-5 py-5 sm:gap-4 sm:px-8 sm:py-7">
      {lines.map((line) => {
        if (line.type === "diagram") {
          const live = line.lastId === currentId;
          return (
            <div key={line.id} data-testid="board-diagram" data-live={live} className="w-full max-w-[680px] self-center">
              <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} className="w-full overflow-hidden rounded-lg" role="presentation">
                {line.items.map((item, i) => (
                  <DiagramShape key={i} item={item} fresh={live && i >= line.newFrom} delay={(i - line.newFrom) * 0.35} animate={animate} />
                ))}
              </svg>
            </div>
          );
        }
        const live = line.id === currentId;
        const style = LINE_STYLE[line.emphasis];
        return (
          <motion.div
            key={line.id}
            data-testid="board-line"
            data-live={live}
            initial={animate && !reduce && live ? { clipPath: "inset(0 100% 0 0)", opacity: 0.3 } : false}
            animate={{ clipPath: "inset(0 0% 0 0)", opacity: live ? 1 : 0.8 }}
            transition={{ duration: writeMs / 1000, ease: "easeOut" }}
            className={`w-fit max-w-full ${style}`}>
            {line.type === "write" ? (
              // \displaystyle keeps fractions and sums full-size on the board, as a teacher would write them.
              <BoardMath latex={line.latex} />
            ) : (
              <span>{line.text}</span>
            )}
          </motion.div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
