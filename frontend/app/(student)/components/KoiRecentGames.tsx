"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as gamesApi from "@/lib/api/games";
import { KoiSummaryRow } from "../dashboard/games/madam-koi-koi/_components/KoiSummaryRow";

// The overview's per-game summary for Where is Madam Koi Koi?: your latest
// investigations, each opening a state-by-state breakdown.
export default function KoiRecentGames({ limit = 1 }: { limit?: number }) {
  const [games, setGames] = useState<gamesApi.KoiGameSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [title, setTitle] = useState("Madam Koi Koi");

  useEffect(() => {
    let cancelled = false;
    gamesApi
      .getMyKoiHistory({ limit })
      .then((r) => !cancelled && (setGames(r.items), setTotal(r.total)))
      .catch(() => !cancelled && setGames([]));
    gamesApi
      .getKoiConfig()
      .then((c) => !cancelled && setTitle(c.title))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [limit]);

  if (!games || games.length === 0) return null;
  return (
    <div className="mt-5 pt-4 border-t border-gray-100">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[12px] font-bold tracking-wide uppercase text-gray-500">
          Recent: {title}
        </h3>
        {total > games.length && (
          <Link
            href="/dashboard/games/madam-koi-koi/history"
            className="text-[12px] font-semibold text-green-600 hover:text-green-700">
            All {total} →
          </Link>
        )}
      </div>
      <div className="space-y-2">
        {games.map((g) => (
          <KoiSummaryRow key={g.id} game={g} compact />
        ))}
      </div>
    </div>
  );
}
