"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, XCircle, Hourglass, Loader2, AlertTriangle, Clock, Repeat } from "lucide-react";
import * as gamesApi from "@/lib/api/games";
import { extractErrorMessage } from "@/lib/api/client";
import MathText from "@/Components/content/MathText";
import { endReasonCopy, fmtDate, fmtDuration, fmtNaira } from "../../_lib/format";
import { subjectDisplayName } from "../../_lib/icons";
import { LIFELINE_META } from "../../_lib/rules";

const BASE = "/dashboard/games/who-wants-tobe-a-scholar";

function lifelineName(id: string): string {
  return LIFELINE_META[id as keyof typeof LIFELINE_META]?.name ?? id;
}

export default function ScholarGameDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [game, setGame] = useState<gamesApi.ScholarGameDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    gamesApi
      .getMyScholarGameDetail(id)
      .then((g) => !cancelled && setGame(g))
      .catch((e) => !cancelled && setError(extractErrorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const reason = game ? endReasonCopy(game.endReason, game.status) : null;

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <Link href={`${BASE}/history`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-green-800 mb-6 no-underline">
        <ArrowLeft size={15} /> All my games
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
          <h1 className="font-serif text-3xl text-green-900 mb-1">{subjectDisplayName(game.subject)}</h1>
          <p className="text-[13px] text-gray-500 mb-5">
            {fmtDate(game.playedAt)} · {reason.label}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: "Prize won", value: fmtNaira(game.prizeWon) },
              { label: "Correct", value: `${game.correctCount}/${game.questionsTotal}` },
              { label: "XP earned", value: `+${game.xpEarned}` },
              { label: "Time", value: fmtDuration(game.durationSec) },
            ].map((s) => (
              <div key={s.label} className="p-4 rounded-2xl bg-white border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                <p className="text-lg font-bold text-green-900">{s.value}</p>
                <p className="text-[11px] text-gray-400">{s.label}</p>
              </div>
            ))}
          </div>

          {game.lifelinesUsed.length > 0 && (
            <p className="text-[12px] text-gray-500 mb-5 flex items-center gap-1.5 flex-wrap">
              Lifelines used:
              {game.lifelinesUsed.map((l) => (
                <span key={l} className="px-2 py-0.5 rounded-full bg-gold/10 border border-gold/30 text-gold-dark font-semibold">
                  {lifelineName(l)}
                </span>
              ))}
            </p>
          )}

          <h2 className="font-serif text-xl text-green-900 mb-3">Question by question</h2>
          {game.answers.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white border text-[13px] text-gray-500" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
              The question-by-question breakdown wasn&apos;t recorded for this game (it was played before summaries existed).
              Your result above is accurate.
            </div>
          ) : (
            <div className="space-y-3">
              {game.answers.map((a) => (
                <div key={a.index} className="p-4 rounded-2xl bg-white border" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                  <div className="flex items-center gap-2 mb-2">
                    {a.isCorrect ? (
                      <CheckCircle2 size={16} className="text-green-600" />
                    ) : a.timedOut ? (
                      <Hourglass size={16} className="text-amber-600" />
                    ) : (
                      <XCircle size={16} className="text-red-500" />
                    )}
                    <span className="text-[12px] font-bold text-green-900">Question {a.index + 1}</span>
                    <span className="text-[11px] text-gray-400 flex items-center gap-1">
                      <Clock size={11} /> {a.timeTakenSec}s
                    </span>
                    {a.skipped && (
                      <span className="text-[11px] text-gray-500 flex items-center gap-1">
                        <Repeat size={11} /> swapped
                      </span>
                    )}
                    <span className="ml-auto text-[12px] font-mono text-gray-500">{fmtNaira(a.prizeAfter)}</span>
                  </div>
                  <MathText as="p" text={a.questionText} className="block text-[14px] text-gray-800 mb-3" />
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {a.options.map((o) => {
                      const isCorrect = o.label === a.correctLabel;
                      const isPicked = o.label === a.selectedLabel;
                      return (
                        <div
                          key={o.label}
                          className={`text-[13px] px-3 py-2 rounded-lg border flex gap-2 ${
                            isCorrect
                              ? "bg-green-50 border-green-300 text-green-900"
                              : isPicked
                                ? "bg-red-50 border-red-300 text-red-800"
                                : "border-gray-100 text-gray-600"
                          }`}>
                          <span className="font-bold">{o.label}</span>
                          <MathText text={o.text} />
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-gray-400 mt-2">
                    {a.timedOut
                      ? "You ran out of time."
                      : a.isCorrect
                        ? `You answered ${a.selectedLabel}, correct.`
                        : `You answered ${a.selectedLabel}; the answer was ${a.correctLabel ?? "unavailable"}.`}
                    {a.lifelines.length > 0 ? ` Lifelines: ${a.lifelines.map(lifelineName).join(", ")}.` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
