import type { ReactNode } from "react";

export const INPUT =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30 disabled:bg-gray-50 disabled:text-gray-500";
export const LABEL = "mb-1.5 block text-[12px] font-semibold text-green-900";
export const CARD = "rounded-2xl border bg-white p-5 sm:p-6";
export const CARD_STYLE = { borderColor: "rgba(30,80,50,0.08)" };

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700" },
  scheduled: { label: "Scheduled", cls: "bg-sky-100 text-sky-800" },
  live: { label: "Live", cls: "bg-red-100 text-red-700" },
  finalizing: { label: "Finalizing", cls: "bg-amber-100 text-amber-800" },
  completed: { label: "Completed", cls: "bg-green-100 text-green-800" },
  cancelled: { label: "Cancelled", cls: "bg-gray-200 text-gray-600" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "bg-gray-100 text-gray-700" };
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
