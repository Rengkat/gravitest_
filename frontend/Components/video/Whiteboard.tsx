"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import MathSpan from "@/Components/content/MathSpan";
import type { BoardLine, Emphasis } from "@/lib/video/lesson";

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
              <MathSpan tex={`\\displaystyle ${line.latex}`} />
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
