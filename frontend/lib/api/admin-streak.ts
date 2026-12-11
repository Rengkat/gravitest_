import { apiClient } from "./client";

// Admin control of the daily-streak rules (backend: admin/streak-rules).
export interface StreakRules {
  enabled: boolean;
  dayThreshold: number;
  examPoints: number;
  gamePoints: number;
  mediaPoints: number;
  mediaMinSeconds: number;
  readingPoints: number;
  readingMinSeconds: number;
  perSourceCap: number;
}

export async function getStreakRules(): Promise<StreakRules> {
  const { data } = await apiClient.get("/admin/streak-rules");
  return data;
}

export async function updateStreakRules(patch: Partial<StreakRules>): Promise<StreakRules> {
  const { data } = await apiClient.patch("/admin/streak-rules", patch);
  return data;
}

export async function resetStreakRules(): Promise<StreakRules> {
  const { data } = await apiClient.delete("/admin/streak-rules");
  return data;
}
