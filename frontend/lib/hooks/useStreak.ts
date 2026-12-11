"use client";

import { useQuery } from "@tanstack/react-query";
import { getMyStreak, type StreakInfo } from "@/lib/api/students";

export function useMyStreak() {
  // Explicit generic so `data` is StreakInfo | undefined even if the API helper's type is widened elsewhere.
  return useQuery<StreakInfo>({
    queryKey: ["streak"],
    queryFn: async () => (await getMyStreak()) as StreakInfo,
    staleTime: 30_000,
  });
}
