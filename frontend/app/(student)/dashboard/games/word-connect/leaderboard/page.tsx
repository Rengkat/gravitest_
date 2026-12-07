"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Crown, Medal, Trophy } from "lucide-react";
import type { WordConnectLeaderboardEntry } from "@/lib/api/games";
import { useWordConnectConfig, useWordConnectLeaderboard } from "@/lib/hooks/useWordConnect";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <Crown size={18} className="text-gold-dark" aria-label="1st" />;
  if (rank === 2) return <Medal size={18} className="text-gray-400" aria-label="2nd" />;
  if (rank === 3) return <Medal size={18} className="text-amber-700" aria-label="3rd" />;
  return <span className="text-[13px] font-semibold text-text-muted">{rank}</span>;
}

function Row({ e }: { e: WordConnectLeaderboardEntry }) {
  return (
    <li
      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
        e.isCurrentUser ? "border-gold bg-gold-light" : "border-cream-border bg-white"
      }`}
    >
      <span className="grid w-7 place-items-center">
        <RankBadge rank={e.rank} />
      </span>
      {e.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
      ) : (
        <span className="grid h-9 w-9 place-items-center rounded-full bg-cream-dark text-[13px] font-bold text-text-main">
          {(e.name || "?").charAt(0).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-text-main">
          {e.name || "Anonymous"} {e.isCurrentUser && <span className="text-text-muted">(you)</span>}
        </p>
        <p className="text-[11px] text-text-muted">
          {e.wordsSolved.toLocaleString()} words · {e.gamesPlayed} game{e.gamesPlayed === 1 ? "" : "s"}
          {e.incentiveEligible && (
            <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
              Prize eligible
            </span>
          )}
        </p>
      </div>
      <p className="shrink-0 text-[14px] font-bold text-text-main">{naira(e.bestScore)}</p>
    </li>
  );
}

export default function WordConnectLeaderboardPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch, isFetching } = useWordConnectLeaderboard(page);
  const config = useWordConnectConfig();

  const resets = data ? new Date(data.periodResetsAt) : null;
  const mineOnPage = data?.entries.some((e) => e.isCurrentUser) ?? false;

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-10">
      <Link
        href="/dashboard/games/word-connect"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-text-muted no-underline hover:text-text-main"
      >
        <ArrowLeft size={14} /> Word Connect
      </Link>

      <header>
        <h1 className="flex items-center gap-2 font-serif text-3xl text-text-main">
          <Trophy className="text-gold-dark" /> Monthly leaderboard
        </h1>
        <p className="mt-1 text-[13px] text-text-muted">
          Ranked by your best single game this month.
          {resets && ` Resets ${resets.toLocaleDateString("en-NG", { day: "numeric", month: "long" })}.`}
        </p>
        <p className="text-[12px] text-text-light">
          Free for everyone. Students with an active paid plan are eligible for the monthly prize.
        </p>
      </header>

      {config.data && !config.data.leaderboardEnabled && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
          The leaderboard is paused right now.
        </p>
      )}

      {config.data && !config.data.leaderboardEnabled ? null : isLoading ? (
        <p className="text-[13px] text-text-muted">Loading…</p>
      ) : isError || !data ? (
        <p className="text-[13px] text-red-600">
          Couldn’t load the leaderboard.{" "}
          <button className="font-semibold underline" onClick={() => void refetch()}>
            Retry
          </button>
        </p>
      ) : data.entries.length === 0 ? (
        <div className="rounded-2xl border border-cream-border bg-white p-8 text-center">
          <p className="font-serif text-xl text-text-main">No scores yet this month</p>
          <p className="mt-1 text-[13px] text-text-muted">Be the first on the board.</p>
          <Link
            href="/dashboard/games/word-connect/play"
            className="mt-4 inline-block rounded-xl bg-gold px-5 py-2.5 text-[13px] font-bold text-dark no-underline"
          >
            Play now
          </Link>
        </div>
      ) : (
        <>
          {data.currentUserEntry && !mineOnPage && (
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-text-light">
                Your position
              </p>
              <ul>
                <Row e={data.currentUserEntry} />
              </ul>
            </div>
          )}
          <ul className={`space-y-2 ${isFetching ? "opacity-70" : ""}`}>
            {data.entries.map((e) => (
              <Row key={e.userId} e={e} />
            ))}
          </ul>

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-white px-3 py-1.5 text-[13px] font-semibold disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <span className="text-[12px] text-text-muted">
                Page {data.page} of {data.totalPages} · {data.total} players
              </span>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-white px-3 py-1.5 text-[13px] font-semibold disabled:opacity-40"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
