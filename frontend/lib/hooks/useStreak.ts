"use client";

import { useQuery } from "@tanstack/react-query";
import { getMyStreak } from "@/lib/api/students";

export function useMyStreak() {
  return useQuery({ queryKey: ["streak"], queryFn: getMyStreak, staleTime: 30_000 });
}
