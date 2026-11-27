"use client";

import { useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import ChallengeCard from "@/Components/challenges/ChallengeCard";
import HallOfFame from "@/Components/challenges/HallOfFame";
import { useChallengeList, useServerClock } from "@/lib/hooks/useChallenges";
import type { ChallengeTab } from "@/lib/api/challenges";

const TABS: { id: ChallengeTab; label: string; empty: string }[] = [
  { id: "live", label: "Live now", empty: "No challenge is running right now. Check Upcoming — and keep an eye on your notifications." },
  { id: "upcoming", label: "Upcoming", empty: "Nothing scheduled yet. New challenges are announced here and in your notifications." },
  { id: "completed", label: "Results", empty: "No finished challenges yet." },
  { id: "mine", label: "My challenges", empty: "You haven't joined a challenge yet. Pick one from Live now or Upcoming!" },
];

export default function ChallengesPage() {
  const [tab, setTab] = useState<ChallengeTab>("live");
  const { data, isLoading, isError, refetch, isFetching } = useChallengeList(tab);
  const { nowMs } = useServerClock(data?.serverNow);
  const current = TABS.find((t) => t.id === tab)!;
  // Challenges meant for the student's exam come first.
  const items = [...(data?.items ?? [])].sort((a, b) => Number(b.recommended) - Number(a.recommended));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-sm">
          <Trophy size={22} className="text-white" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-2xl text-green-900">Challenges</h1>
          <p className="text-[13px] text-gray-600">Compete against students nationwide. Same questions, same clock, real prizes.</p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Refresh challenges"
          className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </header>

      <HallOfFame />

      <div role="tablist" aria-label="Challenge views" className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 ${
              tab === t.id ? "bg-white text-green-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-busy={isLoading}>
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading challenges">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-gray-100" />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-xl border border-red-100 bg-red-50 p-6 text-center">
            <p className="mb-3 text-sm text-red-700">We couldn&apos;t load challenges. Check your connection and try again.</p>
            <button type="button" onClick={() => refetch()} className="rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700">
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-xl bg-gray-50 px-6 py-12 text-center text-[14px] text-gray-600">{current.empty}</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((c) => (
              <ChallengeCard key={c.id} card={c} nowMs={nowMs} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
