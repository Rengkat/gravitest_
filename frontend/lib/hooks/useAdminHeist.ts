"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bulkCreateHeistEquations,
  createHeistEquation,
  deleteHeistEquation,
  getHeistAnalytics,
  getHeistReadiness,
  getHeistSettings,
  listHeistEquations,
  resetHeistSettings,
  updateHeistEquation,
  updateHeistSettings,
  type HeistEquationInput,
  type HeistEquationQuery,
  type HeistSettings,
} from "@/lib/api/admin-heist";

export const heistKeys = {
  equations: (q: HeistEquationQuery) => ["admin", "games", "heist", "equations", q] as const,
  readiness: ["admin", "games", "heist", "readiness"] as const,
  analytics: (days: number) => ["admin", "games", "heist", "analytics", days] as const,
  settings: ["admin", "games", "heist", "settings"] as const,
};

export function useHeistEquations(q: HeistEquationQuery) {
  return useQuery({
    queryKey: heistKeys.equations(q),
    queryFn: () => listHeistEquations(q),
    placeholderData: keepPreviousData,
  });
}

export function useHeistReadiness() {
  return useQuery({ queryKey: heistKeys.readiness, queryFn: getHeistReadiness });
}

export function useHeistAnalytics(days: number) {
  return useQuery({ queryKey: heistKeys.analytics(days), queryFn: () => getHeistAnalytics(days) });
}

export function useHeistSettings() {
  return useQuery({ queryKey: heistKeys.settings, queryFn: getHeistSettings });
}

function useInvalidateHeist() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["admin", "games"] });
    // players see new content / status straight away
    void qc.invalidateQueries({ queryKey: ["heist"] });
    void qc.invalidateQueries({ queryKey: ["games"] });
  };
}

export function useSaveHeistEquation() {
  const invalidate = useInvalidateHeist();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: HeistEquationInput }) =>
      id ? updateHeistEquation(id, body) : createHeistEquation(body),
    onSuccess: invalidate,
  });
}

export function useToggleHeistEquation() {
  const invalidate = useInvalidateHeist();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updateHeistEquation(id, { isActive }),
    onSuccess: invalidate,
  });
}

export function useDeleteHeistEquation() {
  const invalidate = useInvalidateHeist();
  return useMutation({ mutationFn: (id: string) => deleteHeistEquation(id), onSuccess: invalidate });
}

export function useBulkHeistEquations() {
  const invalidate = useInvalidateHeist();
  return useMutation({
    mutationFn: (rows: Parameters<typeof bulkCreateHeistEquations>[0]) => bulkCreateHeistEquations(rows),
    onSuccess: invalidate,
  });
}

export function useSaveHeistSettings() {
  const invalidate = useInvalidateHeist();
  return useMutation({
    mutationFn: (body: Partial<HeistSettings>) => updateHeistSettings(body),
    onSuccess: invalidate,
  });
}

export function useResetHeistSettings() {
  const invalidate = useInvalidateHeist();
  return useMutation({ mutationFn: () => resetHeistSettings(), onSuccess: invalidate });
}
