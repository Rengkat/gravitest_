"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, Hourglass, SkipForward, Loader2, AlertTriangle, Zap } from "lucide-react";
import * as gamesApi from "@/lib/api/games";
import { extractErrorMessage } from "@/lib/api/client";
import { fmtDate, fmtDuration, koiReason } from "../../_components/KoiSummaryRow";

const BASE = "/dashboard/games/madam-koi-koi";

export default function KoiGameDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [game, setGame] = useState<gamesApi.KoiGameDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gamesApi
      .getMyKoiGameDetail(id)
      .then((g) => !cancelled && setGame(g))
      .catch((e) => !cancelled && setError(extractErrorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const reason = game ? koiReason(game.endReason, game.status) : null;

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <Link href={`${BASE}/history`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-green-800 mb-6 no-underline">
        <ArrowLeft size={15} /> All my cases
      </Link>
      {error ? (
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2">
          <AlertTriangle size={16} /> {error}
        </div>
      ) : !game || !reason ? (
        <div className="flex items-center gap-2 text-gray-400 text-[13px] py-10 justify-center">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : (
        <>
          <h1 className="font-serif text-3xl text-green-900 mb-1">{reason.label}</h1>
          <p className="text-[13px] text-gray-500 mb-5">{fmtDate(game.playedAt)}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: "Score", value: game.score.toLocaleString("en-NG") },
              { label: "States tracked", value: `${game.statesCracked}/${game.statesTotal}` },
              { label: "XP earned", value: `+${game.xpEarned}` },
              { label: "Time", value: fmtDuration(game.durationSec) },
            ].map((s) => (
              <div key={s.label} className="p-4 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                <p className="text-lg font-bold text-green-900">{s.value}</p>
                <p className="text-[11px] text-gray-400">{s.label}</p>
              </div>
            ))}
          </div>
          {game.achievements.length > 0 && (
            <p className="text-[12px] text-gray-500 mb-5 flex items-center gap-1.5 flex-wrap">
              Badges:
              {game.achievements.map((a) => (
                <span key={a} className="px-2 py-0.5 rounded-full bg-gold/10 border border-gold/30 text-gold-dark font-semibold">
                  {a}
                </span>
              ))}
            </p>
          )}

          <h2 className="font-serif text-xl text-green-900 mb-3">State by state</h2>
          {game.answers.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white border text-[13px] text-gray-500" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
              No state-by-state breakdown was recorded for this game.
            </div>
          ) : (
            <div className="space-y-2">
              {game.answers.map((a, i) => (
                <div key={i} className="p-3 rounded-xl bg-white border flex items-start gap-3" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                  <span className="mt-0.5">
                    {a.skipped ? <SkipForward size={16} className="text-gray-400" /> : a.isCorrect ? <CheckCircle2 size={16} className="text-green-600" /> : a.timedOut ? <Hourglass size={16} className="text-amber-600" /> : <XCircle size={16} className="text-red-500" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-green-900">
                      {a.stateName}
                      {a.capital ? <span className="font-normal text-gray-400"> · {a.capital}</span> : null}
                      {a.phase === "final" && (
                        <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600">
                          <Zap size={10} /> FINAL CHASE
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {a.clueLabel} ·{" "}
                      {a.skipped ? "Skipped" : a.timedOut ? "Ran out of time" : a.isCorrect ? `Correct (${a.secondsLeft}s left)` : `You answered ${a.chosenName ?? "—"}`}
                    </p>
                  </div>
                  <span className={`text-[12px] font-mono ${a.points < 0 ? "text-red-500" : "text-gray-600"}`}>
                    {a.points > 0 ? "+" : ""}
                    {a.points}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
