import type { ReactNode } from "react";

export const INPUT =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30 disabled:bg-gray-50 disabled:text-gray-500";
export const LABEL = "mb-1.5 block text-[12px] font-semibold text-green-900";
export const CARD = "rounded-2xl border bg-white p-5 sm:p-6";
export const CARD_STYLE = { borderColor: "rgba(30,80,50,0.08)" };

const STATUS: Record<string, { label: string; cls: string }> = {
  // Translucent tint + mid-tone text reads the same on light and dark surfaces.
  draft: { label: "Draft", cls: "bg-gray-500/15 text-gray-500" },
  scheduled: { label: "Scheduled", cls: "bg-sky-500/15 text-sky-500" },
  live: { label: "Live", cls: "bg-red-500/15 text-red-500" },
  finalizing: { label: "Finalizing", cls: "bg-amber-500/15 text-amber-600" },
  completed: { label: "Completed", cls: "bg-green-500/15 text-green-600" },
  cancelled: { label: "Cancelled", cls: "bg-gray-500/20 text-gray-500" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "bg-gray-500/15 text-gray-500" };
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${s.cls}`}>{s.label}</span>;
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className={LABEL}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11.5px] text-text-muted">{hint}</p>}
    </div>
  );
}
