"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Loader2, ArrowUp, ArrowDown, Minus } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { StudentPerformance, TrendGranularity } from "@/lib/api/students";
import { usePerformanceFilter, TIME_RANGE_LABEL } from "../context/PerformanceFilterContext";

/** Loads nothing itself: shows the shared performance data, or a spinner / error while it isn't there. */
export function PerfGate({ children }: { children: (data: StudentPerformance) => ReactNode }) {
  const { data, loading, error, reload } = usePerformanceFilter();
  if (!data && loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={28} className="animate-spin text-blue-600" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
        <AlertTriangle size={28} className="mx-auto mb-3 text-red-400" />
        <p className="text-gray-600 mb-4">Couldn&apos;t load your performance data{error ? ` (${error})` : ""}.</p>
        <button
          onClick={reload}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
          Try again
        </button>
      </div>
    );
  }
  // Keep the old numbers on screen (dimmed) while a new filter loads, instead of flashing a spinner
  return <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>{children(data)}</div>;
}

export function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-8 text-center text-gray-500 text-sm">{children}</div>
  );
}

/** "No data" message that says what filter produced it. */
export function useEmptyHint(): string {
  const { timeRange, exam, subject } = usePerformanceFilter();
  const filtered = exam !== "all" || subject !== "all";
  return filtered
    ? `No sessions match these filters in ${TIME_RANGE_LABEL[timeRange]}. Try a longer time range or clear the exam / subject filter.`
    : `No completed sessions in ${TIME_RANGE_LABEL[timeRange]} yet. Finish a practice session to see this here.`;
}

/** Change vs the previous period, in percentage points. Renders nothing when there is nothing to compare. */
export function Delta({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return null;
  const tone =
    value > 0 ? "text-green-700 bg-green-100" : value < 0 ? "text-red-700 bg-red-100" : "text-gray-600 bg-gray-100";
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : Minus;
  return (
    <span
      title="Change vs the previous period of the same length"
      className={`inline-flex items-center gap-0.5 text-xs font-semibold px-2 py-0.5 rounded-full ${tone} ${className}`}>
      <Icon size={11} />
      {value === 0 ? "no change" : `${Math.abs(value)} pts`}
    </span>
  );
}

export function scoreBarColor(score: number): string {
  if (score >= 80) return "bg-green-500";
  if (score >= 60) return "bg-yellow-500";
  if (score >= 40) return "bg-orange-500";
  return "bg-red-500";
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="w-full bg-gray-200 rounded-full h-2">
      <div
        className={`${scoreBarColor(score)} h-2 rounded-full transition-all duration-700`}
        style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
      />
    </div>
  );
}

export function formatBucket(bucket: string, granularity: TrendGranularity): string {
  try {
    const d = parseISO(bucket);
    if (granularity === "month") return format(d, "MMM yyyy");
    if (granularity === "week") return `Wk ${format(d, "d MMM")}`;
    return format(d, "d MMM");
  } catch {
    return bucket;
  }
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function modeLabel(mode: string | null | undefined): string {
  return mode === "mock" ? "Mock exam" : "Practice";
}

export function formatLabel(format: string): string {
  switch (format) {
    case "MCQ":
      return "Objective (MCQ)";
    case "THEORY":
      return "Theory";
    case "PRACTICAL":
      return "Practical";
    case "ALL":
      return "Mixed";
    default:
      return format;
  }
}

export function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
      {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}
