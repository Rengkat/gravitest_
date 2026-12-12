"use client";

import { createContext, useContext } from "react";
import { TimeRange } from "@/types/performance";
import type { StudentPerformance } from "@/lib/api/students";

// One shared fetch for the whole Performance section: the layout loads /students/me/performance once for the
// chosen time range, exam and subject, and every tab reads it from here. The backend builds all of it from
// the sessions in that window, so the Overview, Subjects, Exams, Topics and Insights tabs always agree.
export const TIME_RANGE_TO_DAYS: Record<TimeRange, number> = {
  week: 7,
  month: 30,
  "3months": 90,
  year: 365,
  all: 3650,
};

export const TIME_RANGE_LABEL: Record<TimeRange, string> = {
  week: "the last 7 days",
  month: "the last 30 days",
  "3months": "the last 3 months",
  year: "the last year",
  all: "all time",
};

interface PerformanceFilterState {
  timeRange: TimeRange;
  days: number;
  // Backend values ("jamb", "ican", "chemistry"...) or "all"
  exam: string;
  subject: string;
  data: StudentPerformance | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export const PerformanceFilterContext = createContext<PerformanceFilterState>({
  timeRange: "month",
  days: 30,
  exam: "all",
  subject: "all",
  data: null,
  loading: true,
  error: null,
  reload: () => {},
});

export function usePerformanceFilter() {
  return useContext(PerformanceFilterContext);
}
