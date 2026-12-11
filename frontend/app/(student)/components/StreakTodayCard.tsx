"use client";

import { Flame, Check } from "lucide-react";
import { useMyStreak } from "@/lib/hooks/useStreak";

const mins = (s: number) => Math.max(1, Math.round(s / 60));

// Today's streak progress: a CBT is a full day; games, videos and reading are
// lighter and add up. Numbers come from the admin-configured rules.
export default function StreakTodayCard() {
  const { data } = useMyStreak();
  if (!data?.today) return null;
  const { points, threshold, rules } = data.today;
  const done = data.todayComplete || points >= threshold;
  const pct = Math.min(100, Math.round((points / Math.max(1, threshold)) * 100));

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame size={18} className={done ? "text-orange-500" : "text-gray-400"} />
          <h3 className="text-[14px] font-bold text-gray-900">Today&apos;s streak</h3>
        </div>
        {done ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-green-700">
            <Check size={14} /> Kept
          </span>
        ) : (
          <span className="text-[12px] text-gray-500">{data.currentStreak}-day streak</span>
        )}
      </div>
      <div
        className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}>
        <div
          className={`h-full rounded-full ${done ? "bg-green-600" : "bg-orange-400"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {!done && (
        <p className="mt-3 text-[12px] text-gray-600 leading-relaxed">
          Take a CBT to keep your streak, or combine lighter activities: finish a game
          {rules.gamePoints > 0 ? ` (+${rules.gamePoints})` : ""}, watch a library video for{" "}
          {mins(rules.mediaMinSeconds)}+ min
          {rules.mediaPoints > 0 ? ` (+${rules.mediaPoints})` : ""}, or read a document for{" "}
          {mins(rules.readingMinSeconds)}+ min
          {rules.readingPoints > 0 ? ` (+${rules.readingPoints})` : ""}. You have {points}/
          {threshold}.
        </p>
      )}
    </div>
  );
}
