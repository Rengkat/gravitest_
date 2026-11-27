"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getChallenge,
  getChallengeLeaderboard,
  getChallengeResult,
  getHallOfFame,
  listChallenges,
  type ChallengeTab,
} from "@/lib/api/challenges";
import { clockOffset } from "@/lib/challenges/helpers";

export const challengeKeys = {
  list: (tab: ChallengeTab) => ["challenges", "list", tab] as const,
  detail: (id: string) => ["challenges", "detail", id] as const,
  leaderboard: (id: string) => ["challenges", "leaderboard", id] as const,
  result: (id: string) => ["challenges", "result", id] as const,
  hall: ["challenges", "hall"] as const,
};

export function useChallengeList(tab: ChallengeTab) {
  return useQuery({
    queryKey: challengeKeys.list(tab),
    queryFn: () => listChallenges(tab),
    staleTime: 15_000,
    // Live challenges change fast (new joiners, closing); keep the hub fresh without a manual refresh.
    refetchInterval: tab === "live" || tab === "upcoming" ? 30_000 : false,
  });
}

export function useChallenge(id: string) {
  return useQuery({
    queryKey: challengeKeys.detail(id),
    queryFn: () => getChallenge(id),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data && ["scheduled", "live", "finalizing"].includes(q.state.data.status) ? 20_000 : false),
  });
}

export function useLeaderboard(id: string, enabled: boolean, live: boolean) {
  return useQuery({
    queryKey: challengeKeys.leaderboard(id),
    queryFn: () => getChallengeLeaderboard(id, 50),
    enabled: enabled && !!id,
    refetchInterval: live ? 15_000 : false,
  });
}

export function useChallengeResult(id: string, enabled = true) {
  return useQuery({
    queryKey: challengeKeys.result(id),
    queryFn: () => getChallengeResult(id),
    enabled: enabled && !!id,
    refetchInterval: (q) => (q.state.data && q.state.data.challenge.status !== "completed" && q.state.data.challenge.status !== "cancelled" ? 20_000 : false),
  });
}

export function useHallOfFame() {
  return useQuery({ queryKey: challengeKeys.hall, queryFn: getHallOfFame, staleTime: 5 * 60_000 });
}

/**
 * A ticking clock corrected to the SERVER's time. Pass the `serverNow` from the latest response; `nowMs` is
 * then the true current time no matter how wrong the device clock is.
 */
export function useServerClock(serverNowIso: string | undefined, tickMs = 1000) {
  const [offset, setOffset] = useState(0);
  const [device, setDevice] = useState(() => Date.now());

  useEffect(() => {
    if (serverNowIso) setOffset(clockOffset(serverNowIso));
  }, [serverNowIso]);

  useEffect(() => {
    const t = setInterval(() => setDevice(Date.now()), tickMs);
    return () => clearInterval(t);
  }, [tickMs]);

  return { offset, nowMs: device + offset };
}
