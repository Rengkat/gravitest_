"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Counts up/down to `value` (prize banner, result screen). Jumps straight there for reduced-motion users. */
export function AnimatedNumber({
  value,
  format = (n) => String(n),
  duration = 0.8,
  from,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  /** Start from this instead of the previous value (e.g. 0 for a result reveal). */
  from?: number;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(from ?? value);
  const current = useRef(from ?? value); // what is on screen right now

  useEffect(() => {
    if (reduce || current.current === value) {
      current.current = value;
      setShown(value);
      return;
    }
    const controls = animate(current.current, value, {
      duration,
      ease: "easeOut",
      onUpdate: (v) => {
        current.current = v;
        setShown(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, duration, reduce]);

  return <>{format(shown)}</>;
}
