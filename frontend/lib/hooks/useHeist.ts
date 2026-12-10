"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getActiveHeistSession,
  getHeistConfig,
  getHeistMonthlyLeaderboard,
  getMyHeistHistory,
  getMyHeistStats,
} from "@/lib/api/games";

export const heistKeys = {
  config: ["heist", "config"] as const,
  active: ["heist", "active"] as const,
  stats: ["heist", "stats"] as const,
  history: (page: number) => ["heist", "history", page] as const,
  leaderboard: (page: number) => ["heist", "leaderboard", page] as const,
};

export function useHeistConfig() {
  return useQuery({ queryKey: heistKeys.config, queryFn: getHeistConfig, staleTime: 30 * 1000 });
}

/** The unfinished game to resume, or null. Always refetched on mount: it changes every move. */
export function useActiveHeist() {
  return useQuery({
    queryKey: heistKeys.active,
    queryFn: getActiveHeistSession,
    staleTime: 0,
    gcTime: 0,
  });
}

export function useHeistStats() {
  return useQuery({ queryKey: heistKeys.stats, queryFn: getMyHeistStats, staleTime: 30 * 1000 });
}

export function useHeistHistory(page: number) {
  return useQuery({
    queryKey: heistKeys.history(page),
    queryFn: () => getMyHeistHistory({ page, limit: 10 }),
    placeholderData: (prev) => prev,
  });
}

export function useHeistLeaderboard(page: number) {
  return useQuery({
    queryKey: heistKeys.leaderboard(page),
    queryFn: () => getHeistMonthlyLeaderboard({ page, limit: 50 }),
    placeholderData: (prev) => prev,
  });
}

/** Call when a game ends so the hub, dashboard overview and Heist pages all refetch. */
export function useRefreshHeistData() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["heist"] });
    void qc.invalidateQueries({ queryKey: ["games"] });
  };
}
