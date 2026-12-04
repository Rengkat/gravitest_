"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, AlertTriangle, Play } from "lucide-react";
import * as gamesApi from "@/lib/api/games";
import { extractErrorMessage } from "@/lib/api/client";
import { KoiSummaryRow } from "../_components/KoiSummaryRow";

const BASE = "/dashboard/games/madam-koi-koi";
const PAGE_SIZE = 10;

export default function KoiHistoryPage() {
  const [title, setTitle] = useState("Madam Koi Koi");
  const [stats, setStats] = useState<gamesApi.KoiStats | null>(null);
  const [items, setItems] = useState<gamesApi.KoiGameSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gamesApi.getKoiConfig().then((c) => !cancelled && setTitle(c.title)).catch(() => {});
    gamesApi.getMyKoiStats().then((s) => !cancelled && setStats(s)).catch(() => {});
    gamesApi
      .getMyKoiHistory({ page: 1, limit: PAGE_SIZE })
      .then((r) => !cancelled && (setItems(r.items), setTotalPages(r.totalPages)))
      .catch((e) => !cancelled && setError(extractErrorMessage(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const r = await gamesApi.getMyKoiHistory({ page: next, limit: PAGE_SIZE });
      setItems((cur) => [...cur, ...r.items.filter((n) => !cur.some((c) => c.id === n.id))]);
      setPage(next);
      setTotalPages(r.totalPages);
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <Link href={BASE} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-green-800 mb-6 no-underline">
        <ArrowLeft size={15} /> Back to {title}
      </Link>
      <h1 className="font-serif text-3xl text-green-900 mb-5">My Cases</h1>

      {stats && stats.gamesPlayed > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: "Best score", value: stats.highScore.toLocaleString("en-NG") },
            { label: "Investigations", value: stats.gamesPlayed },
            { label: "Solved", value: stats.gamesWon },
          ].map((s) => (
            <div key={s.label} className="p-4 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
              <p className="text-lg font-bold text-green-900">{s.value}</p>
              <p className="text-[11px] text-gray-400">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-gray-400 text-[13px] py-10 justify-center">
          <Loader2 size={16} className="animate-spin" /> Loading your cases…
        </div>
      ) : error && items.length === 0 ? (
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2">
          <AlertTriangle size={16} /> {error}
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <p className="text-[14px] text-gray-500 mb-4">You haven&apos;t finished an investigation yet.</p>
          <Link href={`${BASE}/play`} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gold text-green-900 font-bold text-[13px] no-underline">
            <Play size={14} /> Start your first case
          </Link>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-white border space-y-2" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          {items.map((g) => (
            <KoiSummaryRow key={g.id} game={g} />
          ))}
          {error && <p className="text-[12px] text-red-600 px-1">{error}</p>}
          {page < totalPages && (
            <button onClick={loadMore} disabled={loadingMore} className="w-full mt-2 py-2.5 rounded-xl text-[13px] font-semibold text-green-700 hover:bg-gray-50 disabled:opacity-50">
              {loadingMore ? "Loading…" : "Show more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
