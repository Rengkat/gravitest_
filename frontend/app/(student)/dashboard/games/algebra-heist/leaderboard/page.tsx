"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Calendar, DoorOpen, Loader2, Sparkles } from "lucide-react";
import { useHeistConfig, useHeistLeaderboard } from "@/lib/hooks/useHeist";
import type { HeistLeaderboardEntry } from "@/lib/api/games";

const BASE = "/dashboard/games/algebra-heist";
const RANK_BADGE = ["🥇", "🥈", "🥉"];

export default function HeistLeaderboardPage() {
  const [page, setPage] = useState(1);
  const { data: config } = useHeistConfig();
  const { data: result, isLoading, isError } = useHeistLeaderboard(page);
  const title = config?.title ?? "Biodun's Algebra Heist";

  const resetsInDays = result?.periodResetsAt
    ? Math.max(1, Math.ceil((new Date(result.periodResetsAt).getTime() - Date.now()) / 86_400_000))
    : null;
  const me = result?.entries.find((e) => e.isCurrentUser) ?? null;
  const top = result?.entries.filter((e) => e.rank <= 3) ?? [];
  const rest = result?.entries.filter((e) => e.rank > 3) ?? [];

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <Link href={BASE} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-green-800 mb-6 no-underline">
        <ArrowLeft size={15} /> Back to {title}
      </Link>

      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[12px] font-semibold text-amber-700 mb-3">
            <DoorOpen size={13} /> {title}
          </div>
          <h1 className="font-serif text-3xl text-green-900 mb-1.5">This Month&apos;s Top Escape Artists</h1>
          <p className="text-[14px] text-gray-500 max-w-xl">
            Ranked by your single best heist this month. One clean run beats a dozen average ones. Free to play for everyone; subscribers are eligible to win the monthly prize.
          </p>
        </div>
        {resetsInDays !== null && (
          <span className="shrink-0 text-[12px] text-gray-400 flex items-center gap-1 mt-1">
            <Calendar size={12} /> Resets in {resetsInDays}d
          </span>
        )}
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24"><Loader2 size={26} className="animate-spin text-green-700" /></div>
      )}

      {!isLoading && (isError || !result) && (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
          <AlertTriangle size={26} className="mx-auto mb-3 text-red-400" />
          <p className="text-[13px] text-gray-500">Couldn&apos;t load the leaderboard.</p>
        </div>
      )}

      {result && (
        <>
          {result.entries.length === 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
              <DoorOpen size={28} className="mx-auto mb-3 text-gray-300" />
              <p className="text-[14px] text-gray-500">Nobody has escaped yet this month. Be the first on the board!</p>
            </div>
          )}

          {top.length > 0 && page === 1 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-6 mb-6">
              <div className="flex items-end justify-center gap-4 flex-wrap">
                {[top[1], top[0], top[2]].map((e) => {
                  if (!e) return null;
                  const h = e.rank === 1 ? "h-24" : e.rank === 2 ? "h-16" : "h-10";
                  const col = e.rank === 1 ? "bg-gold" : e.rank === 2 ? "bg-gray-200" : "bg-orange-300";
                  const ring = e.rank === 1 ? "bg-yellow-50 text-yellow-700 border-yellow-400" : e.rank === 2 ? "bg-gray-100 text-gray-500 border-gray-300" : "bg-orange-50 text-orange-700 border-orange-300";
                  return (
                    <div key={e.userId} className="flex flex-col items-center">
                      <div className="text-3xl mb-1">{RANK_BADGE[e.rank - 1]}</div>
                      <div className={`w-20 h-20 rounded-full flex items-center justify-center font-bold text-xl border-4 ${ring}`}>{e.name?.[0]?.toUpperCase() ?? "?"}</div>
                      <p className="text-[13px] font-bold text-green-900 mt-2 max-w-[110px] truncate text-center">{e.name || "Player"}</p>
                      <p className="text-[12px] text-gray-500">{e.bestScore.toLocaleString("en-NG")} pts</p>
                      {e.incentiveEligible && <span className="mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">Eligible</span>}
                      <div className={`w-24 ${h} ${col} rounded-t-lg mt-2 flex items-center justify-center font-bold text-white text-lg`}>{e.rank === 1 ? "1st" : e.rank === 2 ? "2nd" : "3rd"}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(page === 1 ? rest : result.entries).length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-6">
              <h3 className="text-[14px] font-semibold text-gray-800 mb-4">Rankings</h3>
              <div className="space-y-2">
                {(page === 1 ? rest : result.entries).map((e) => <Row key={e.userId} entry={e} />)}
              </div>
            </div>
          )}

          {result.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-5 text-[13px]">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 disabled:opacity-40">Previous</button>
              <span className="text-gray-400">Page {page} of {result.totalPages}</span>
              <button disabled={page >= result.totalPages} onClick={() => setPage((p) => p + 1)} className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 disabled:opacity-40">Next</button>
            </div>
          )}

          {me && !me.incentiveEligible && (
            <div className="mt-6 bg-gradient-to-br from-green-800 to-green-900 rounded-2xl p-6 text-center text-white">
              <Sparkles size={22} className="mx-auto mb-2 text-gold" />
              <p className="text-[14px] font-semibold mb-1">You&apos;re on the board, but not yet eligible to win</p>
              <p className="text-white/70 text-[13px] mb-4">Upgrade to a paid plan to be eligible for this month&apos;s prize.</p>
              <Link href="/pricing" className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold text-green-900 rounded-xl font-bold text-[13px] no-underline">View Plans</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Row({ entry }: { entry: HeistLeaderboardEntry }) {
  return (
    <div className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${entry.isCurrentUser ? "bg-blue-50 border-2 border-blue-300 shadow-sm" : "hover:bg-gray-50 border border-transparent"}`}>
      <div className="w-8 text-center"><span className="text-sm font-bold text-gray-500">#{entry.rank}</span></div>
      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm ${entry.isCurrentUser ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-600"}`}>{entry.name?.[0]?.toUpperCase() ?? "?"}</div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold truncate ${entry.isCurrentUser ? "text-blue-700" : "text-gray-800"}`}>
          {entry.name || "Player"}
          {entry.isCurrentUser && <span className="ml-2 text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-medium">You</span>}
          {entry.incentiveEligible && <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 align-middle">Eligible</span>}
        </p>
        <p className="text-xs text-gray-400">{entry.gamesPlayed} heist{entry.gamesPlayed === 1 ? "" : "s"} played</p>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-sm font-bold ${entry.isCurrentUser ? "text-blue-700" : "text-gray-800"}`}>{entry.bestScore.toLocaleString("en-NG")}</p>
        <p className="text-[11px] text-gray-400">pts</p>
      </div>
    </div>
  );
}
