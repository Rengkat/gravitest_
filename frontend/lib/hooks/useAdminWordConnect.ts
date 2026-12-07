"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createWcPuzzle,
  deleteWcPuzzle,
  getAdminGamesOverview,
  getWcAnalytics,
  getWcCoverage,
  getWcSettings,
  listWcPuzzles,
  updateWcPuzzle,
  updateWcSettings,
  type WcPuzzleInput,
  type WcPuzzleQuery,
  type WcSettings,
} from "@/lib/api/admin-games";

export const adminGameKeys = {
  overview: ["admin", "games", "overview"] as const,
  puzzles: (q: WcPuzzleQuery) => ["admin", "games", "wc", "puzzles", q] as const,
  coverage: ["admin", "games", "wc", "coverage"] as const,
  analytics: (days: number) => ["admin", "games", "wc", "analytics", days] as const,
  settings: ["admin", "games", "wc", "settings"] as const,
};

export function useAdminGamesOverview() {
  return useQuery({
    queryKey: adminGameKeys.overview,
    queryFn: getAdminGamesOverview,
    staleTime: 30 * 1000,
  });
}

export function useWcPuzzles(q: WcPuzzleQuery) {
  return useQuery({
    queryKey: adminGameKeys.puzzles(q),
    queryFn: () => listWcPuzzles(q),
    placeholderData: keepPreviousData,
  });
}

export function useWcCoverage() {
  return useQuery({ queryKey: adminGameKeys.coverage, queryFn: getWcCoverage });
}

export function useWcAnalytics(days: number) {
  return useQuery({
    queryKey: adminGameKeys.analytics(days),
    queryFn: () => getWcAnalytics(days),
  });
}

export function useWcSettings() {
  return useQuery({ queryKey: adminGameKeys.settings, queryFn: getWcSettings });
}

function useInvalidateAdminGames() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["admin", "games"] });
    // players see new content / status straight away
    void qc.invalidateQueries({ queryKey: ["word-connect"] });
  };
}

export function useSaveWcPuzzle() {
  const invalidate = useInvalidateAdminGames();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: WcPuzzleInput }) =>
      id ? updateWcPuzzle(id, body) : createWcPuzzle(body),
    onSuccess: invalidate,
  });
}

export function useToggleWcPuzzle() {
  const invalidate = useInvalidateAdminGames();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateWcPuzzle(id, { isActive }),
    onSuccess: invalidate,
  });
}

export function useDeleteWcPuzzle() {
  const invalidate = useInvalidateAdminGames();
  return useMutation({ mutationFn: (id: string) => deleteWcPuzzle(id), onSuccess: invalidate });
}

export function useSaveWcSettings() {
  const invalidate = useInvalidateAdminGames();
  return useMutation({
    mutationFn: (body: Partial<WcSettings>) => updateWcSettings(body),
    onSuccess: invalidate,
  });
}
