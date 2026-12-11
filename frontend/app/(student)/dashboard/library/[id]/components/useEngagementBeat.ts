"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sendEngagementBeat } from "@/lib/api/students";

const TICK_MS = 1000;
const SEND_EVERY_S = 30;

// Counts real watch/read time towards the daily streak. Time only accrues
// while `active` is true AND the tab is visible; it is sent to the server in
// ~30s batches (the server re-validates against the wall clock and caps each
// batch, so this is a convenience, not a trust boundary).
export function useEngagementBeat(source: "media" | "reading", contentId: string, active: boolean) {
  const qc = useQueryClient();
  const pending = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!active || !contentId) return;

    const flush = async (min: number) => {
      if (inFlight.current || pending.current < min) return;
      const seconds = Math.min(60, Math.floor(pending.current));
      pending.current -= seconds;
      inFlight.current = true;
      try {
        const r = await sendEngagementBeat({ source, refId: contentId, seconds });
        if (r?.counted) qc.invalidateQueries({ queryKey: ["streak"] });
      } catch {
        /* best effort: a missed beat just means slightly less credit */
      } finally {
        inFlight.current = false;
      }
    };

    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      pending.current += TICK_MS / 1000;
      if (pending.current >= SEND_EVERY_S) void flush(SEND_EVERY_S);
    }, TICK_MS);

    return () => {
      clearInterval(id);
      void flush(10); // pause / leave: send what is worth sending
    };
  }, [active, contentId, source, qc]);
}
