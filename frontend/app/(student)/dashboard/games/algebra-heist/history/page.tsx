"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Loader2, Play } from "lucide-react";
import { useHeistHistory, useHeistStats } from "@/lib/hooks/useHeist";
import type { HeistGameSummary } from "@/lib/api/games";

const BASE = "/dashboard/games/algebra-heist";
const STATUS: Record<HeistGameSummary["status"], { label: string; cls: string }> = {
  won: { label: "Escaped", cls: "bg-green-50 text-green-700 border-green-200" },
  lost: { label: "Caught", cls: "bg-red-50 text-red-700 border-red-200" },
  quit: { label: "Walked away", cls: "bg-gray-50 text-gray-600 border-gray-200" },
};
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

export default function HeistHistoryPage() {
  const [page, setPage] = useState(1);
  const { data: stats } = useHeistStats();
  const { data, isLoading, isError } = useHeistHistory(page);
  const items = data?.items ?? [];

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <Link href={BASE} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-green-800 mb-6 no-underline">
        <ArrowLeft size={15} /> Back to Algebra Heist
      </Link>
      <h1 className="font-serif text-3xl text-green-900 mb-5">My Heists</h1>

      {stats && stats.gamesPlayed > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: "Best score", value: stats.bestScore.toLocaleString("en-NG") },
            { label: "Heists played", value: stats.gamesPlayed },
            { label: "Escaped", value: stats.gamesWon },
          ].map((s) => (
            <div key={s.label} className="p-4 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
              <p className="text-lg font-bold text-green-900">{s.value}</p>
              <p className="text-[11px] text-gray-400">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 text-gray-400 text-[13px] py-10 justify-center"><Loader2 size={16} className="animate-spin" /> Loading your heists…</div>
      ) : isError ? (
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2"><AlertTriangle size={16} /> Couldn&apos;t load your heists.</div>
      ) : items.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <p className="text-[14px] text-gray-500 mb-4">You haven&apos;t finished a heist yet.</p>
          <Link href={BASE} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gold text-green-900 font-bold text-[13px] no-underline"><Play size={14} /> Start your first heist</Link>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-white border space-y-2" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          {items.map((g) => {
            const st = STATUS[g.status];
            return (
              <div key={g.id} className="flex items-center gap-3 px-3 py-3 rounded-xl border border-gray-100">
                <div className="w-12 h-12 rounded-xl bg-green-50 text-green-800 font-bold text-[13px] flex items-center justify-center shrink-0">{g.classLevel}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-800">
                    {g.score.toLocaleString("en-NG")} pts
                    <span className={`ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full border align-middle ${st.cls}`}>{st.label}</span>
                  </p>
                  <p className="text-xs text-gray-400">
                    {g.roomsCleared} room{g.roomsCleared === 1 ? "" : "s"} · {g.doorsSolved} doors · streak {g.bestStreak} · {dur(g.durationSec)} · {new Date(g.playedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                  </p>
                </div>
                <span className="text-[12px] font-bold text-green-700 shrink-0">+{g.xpEarned} XP</span>
              </div>
            );
          })}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2 text-[13px]">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 disabled:opacity-40">Previous</button>
              <span className="text-gray-400">Page {page} of {data.totalPages}</span>
              <button disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 disabled:opacity-40">Next</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
