"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGamesSummary,
  getMyGamesOverview,
  getMyWordConnectStats,
  getWordConnectConfig,
  getWordConnectMonthlyLeaderboard,
  getWordConnectSubjects,
} from "@/lib/api/games";

export const gameKeys = {
  wcConfig: ["word-connect", "config"] as const,
  wcSubjects: ["word-connect", "subjects"] as const,
  wcStats: ["word-connect", "stats"] as const,
  wcLeaderboard: (page: number) => ["word-connect", "leaderboard", page] as const,
  overview: ["games", "overview", "me"] as const,
  summary: ["games", "summary"] as const,
};

export function useWordConnectConfig() {
  return useQuery({
    queryKey: gameKeys.wcConfig,
    queryFn: getWordConnectConfig,
    staleTime: 60 * 1000,
  });
}

export function useWordConnectSubjects() {
  return useQuery({
    queryKey: gameKeys.wcSubjects,
    queryFn: getWordConnectSubjects,
    staleTime: 30 * 1000,
  });
}

export function useWordConnectStats() {
  return useQuery({
    queryKey: gameKeys.wcStats,
    queryFn: getMyWordConnectStats,
    staleTime: 30 * 1000,
  });
}

export function useWordConnectLeaderboard(page: number) {
  return useQuery({
    queryKey: gameKeys.wcLeaderboard(page),
    queryFn: () => getWordConnectMonthlyLeaderboard({ page, limit: 20 }),
    placeholderData: (prev) => prev,
  });
}

export function useMyGamesOverview() {
  return useQuery({
    queryKey: gameKeys.overview,
    queryFn: getMyGamesOverview,
    staleTime: 30 * 1000,
  });
}

export function useGamesSummary() {
  return useQuery({
    queryKey: gameKeys.summary,
    queryFn: getGamesSummary,
    staleTime: 5 * 60 * 1000,
  });
}

/** Refresh everything a finished / abandoned game can change. */
export function useRefreshGameData() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["word-connect"] });
    void qc.invalidateQueries({ queryKey: ["games"] });
  };
}
