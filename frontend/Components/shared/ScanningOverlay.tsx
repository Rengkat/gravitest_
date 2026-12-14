import { ScanLine } from "lucide-react";

/**
 * Shown over a student's answer (typed text, photo, whiteboard, graph, construction) while the AI scores it:
 * a soft band of light sweeps down and back up over the work, like a scanner reading it, until the result is
 * ready. It replaces a plain spinner. The overlay also blocks edits so the scored version can't change mid-scan.
 *
 * Motion is switched off for people who prefer reduced motion (a gentle static glow remains), and the
 * "scanning" state is announced to screen readers.
 */
export default function ScanningOverlay({ label = "Scanning your answer…" }: { label?: string }) {
  return (
    <div
      className="scan-overlay absolute inset-0 z-10 overflow-hidden rounded-xl"
      role="status"
      aria-live="polite"
      data-testid="scanning-overlay">
      <span className="scan-band" aria-hidden="true" />
      <span className="absolute inset-x-0 bottom-3 flex justify-center">
        <span className="flex items-center gap-1.5 rounded-full bg-green-950/85 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur">
          <ScanLine size={13} aria-hidden="true" />
          {label}
        </span>
      </span>
    </div>
  );
}
