"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as gamesApi from "@/lib/api/games";
import { GameSummaryRow } from "../dashboard/games/who-wants-tobe-a-scholar/_components/GameSummaryRow";

// The overview's per-game summary for Who Wants to Be a Scholar: your latest
// games, each opening a question-by-question breakdown.
export default function ScholarRecentGames({ limit = 1 }: { limit?: number }) {
  const [games, setGames] = useState<gamesApi.ScholarGameSummary[] | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    gamesApi
      .getMyScholarHistory({ limit })
      .then((r) => {
        if (cancelled) return;
        setGames(r.items);
        setTotal(r.total);
      })
      .catch(() => !cancelled && setGames([]));
    return () => {
      cancelled = true;
    };
  }, [limit]);

  if (!games || games.length === 0) return null;

  return (
    <div className="mt-5 pt-4 border-t border-gray-100">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[12px] font-bold tracking-wide uppercase text-gray-500">
          Recent Scholar games
        </h3>
        {total > games.length && (
          <Link
            href="/dashboard/games/who-wants-tobe-a-scholar/history"
            className="text-[12px] font-semibold text-green-600 hover:text-green-700">
            All {total} →
          </Link>
        )}
      </div>
      <div className="space-y-2">
        {games.map((g) => (
          <GameSummaryRow key={g.id} game={g} compact />
        ))}
      </div>
    </div>
  );
}
