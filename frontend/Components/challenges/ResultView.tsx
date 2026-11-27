"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Clock, Hourglass, XCircle } from "lucide-react";
import MathText from "@/Components/content/MathText";
import QuestionImage from "@/Components/content/QuestionImage";
import type { ChallengeResult, ReviewQuestion } from "@/lib/api/challenges";
import { useChallengeResult, useLeaderboard, useServerClock } from "@/lib/hooks/useChallenges";
import { MEDALS, formatCountdown, formatDurationSec, formatNaira, ordinal, themeStyle } from "@/lib/challenges/helpers";
import LeaderboardList from "./LeaderboardList";
import Podium from "./Podium";
import ClaimContactForm from "./ClaimContactForm";

const LETTERS = "ABCDEFGH";

function ScoreRing({ score, max }: { score: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((score / max) * 100)) : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-36 w-36" role="img" aria-label={`Score ${score} out of ${max}, ${pct} percent`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="10" />
        <motion.circle
          cx="60" cy="60" r={r} fill="none" stroke="white" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * pct) / 100 }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-3xl font-extrabold tabular-nums">{score}</span>
        <span className="text-[11px] opacity-80">of {max}</span>
      </div>
    </div>
  );
}

const CONFETTI = ["🎉", "✨", "🏆", "🥇", "🎊", "⭐"];

/** A short burst for podium finishers; skipped for anyone who prefers reduced motion. */
function Confetti() {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 5000);
    return () => clearTimeout(t);
  }, []);
  const pieces = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ id: i, left: (i * 37) % 100, delay: (i % 7) * 0.15, emoji: CONFETTI[i % CONFETTI.length], dur: 2.6 + (i % 5) * 0.4 })), []);
  if (reduce || !show) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {pieces.map((p) => (
        <motion.span key={p.id} className="absolute text-2xl" style={{ left: `${p.left}%`, top: -30 }} initial={{ y: -30, opacity: 1, rotate: 0 }} animate={{ y: "105vh", opacity: [1, 1, 0], rotate: 360 }} transition={{ duration: p.dur, delay: p.delay, ease: "easeIn" }}>
          {p.emoji}
        </motion.span>
      ))}
    </div>
  );
}

function Review({ items }: { items: ReviewQuestion[] }) {
  const [onlyWrong, setOnlyWrong] = useState(false);
  const shown = onlyWrong ? items.filter((q) => !q.isCorrect) : items;
  return (
    <section aria-label="Answer review" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold text-gray-900">Review your answers</h2>
        <label className="inline-flex items-center gap-2 text-[13px] text-gray-700">
          <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} className="accent-green-700" /> Only the ones I missed
        </label>
      </div>
      {shown.length === 0 && <p className="rounded-xl bg-green-50 p-5 text-center text-[14px] text-green-900">Nothing missed — flawless! 🎯</p>}
      {shown.map((q) => (
        <article key={q.id} className="rounded-2xl border border-gray-200 bg-white p-5" data-testid="review-item">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold">
            <span className="text-gray-500">Q{q.index}</span>
            {q.isCorrect ? <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 size={14} aria-hidden="true" /> Correct</span> : q.pickedKey ? <span className="inline-flex items-center gap-1 text-red-600"><XCircle size={14} aria-hidden="true" /> Wrong</span> : <span className="text-gray-500">Skipped</span>}
            {q.topic && <span className="ml-auto rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">{q.topic}</span>}
          </div>
          {q.passageText && <MathText text={q.passageText} className="mb-2 block max-h-40 overflow-y-auto rounded-lg bg-gray-50 p-3 !text-[13px] !text-gray-700" />}
          {q.imageUrl && <div className="mb-2"><QuestionImage src={q.imageUrl} alt={`Diagram for question ${q.index}`} size="compact" /></div>}
          <MathText text={q.questionText} className="mb-3 block !text-[15px] !font-medium !text-gray-900" />
          <ul className="space-y-1.5">
            {q.options.map((o, i) => {
              const correct = o.key === q.correctKey;
              const picked = o.key === q.pickedKey;
              return (
                <li key={o.key} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-[14px] ${correct ? "border-green-300 bg-green-50" : picked ? "border-red-300 bg-red-50" : "border-gray-200"}`}>
                  <span className="mt-0.5 w-5 shrink-0 font-bold text-gray-600">{LETTERS[i]}</span>
                  <span className="min-w-0 flex-1"><MathText text={o.text} className="block !text-[14px]" /></span>
                  {correct && <span className="shrink-0 text-[11px] font-bold text-green-700">Correct answer</span>}
                  {picked && !correct && <span className="shrink-0 text-[11px] font-bold text-red-600">Your answer</span>}
                </li>
              );
            })}
          </ul>
          {q.explanation && (
            <div className="mt-3 rounded-lg bg-sky-50 p-3 text-[13px] text-sky-900">
              <strong className="mb-1 block text-[12px] uppercase tracking-wide">Why</strong>
              <MathText text={q.explanation} className="block !text-[13px] !text-sky-900" />
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
      <p className={`text-2xl font-extrabold tabular-nums ${tone ?? "text-gray-900"}`}>{value}</p>
      <p className="text-[12px] text-gray-500">{label}</p>
    </div>
  );
}

export default function ResultView({ id }: { id: string }) {
  const { data: r, isLoading, isError } = useChallengeResult(id);
  const completed = r?.challenge.status === "completed";
  const board = useLeaderboard(id, !!r, !completed);
  const { nowMs } = useServerClock(undefined);

  if (isLoading) return <div className="mx-auto max-w-3xl space-y-4"><div className="h-60 animate-pulse rounded-2xl bg-gray-100" /><div className="h-24 animate-pulse rounded-2xl bg-gray-100" /></div>;
  if (isError || !r) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center">
        <p className="mb-4 text-sm text-gray-700">We couldn&apos;t find your result for this challenge.</p>
        <Link href={`/dashboard/challenges/${id}`} className="text-sm font-semibold text-green-800 underline">Back to the challenge</Link>
      </div>
    );
  }

  const t = themeStyle(r.challenge.theme);
  const podium = completed && r.rank !== null && r.rank <= 3;
  const ended = r.challenge.endsAt ? Date.parse(r.challenge.endsAt) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {podium && <Confetti />}
      <Link href={`/dashboard/challenges/${id}`} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gray-600 hover:text-gray-900">
        <ArrowLeft size={14} aria-hidden="true" /> {r.challenge.title}
      </Link>

      {r.status === "disqualified" ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <p className="text-[15px] font-bold text-red-800">You were disqualified</p>
          {r.disqualifyReason && <p className="mt-1 text-[13px] text-red-700">{r.disqualifyReason}</p>}
        </div>
      ) : r.status !== "submitted" ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <Hourglass size={26} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
          <p className="mb-4 text-[14px] text-gray-700">You haven&apos;t submitted an attempt yet.</p>
          <Link href={`/dashboard/challenges/${id}/play`} className="rounded-lg bg-green-800 px-6 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">Go to my attempt</Link>
        </div>
      ) : (
        <>
          <section className={`rounded-2xl bg-gradient-to-br ${t.gradient} p-6 text-white shadow-md sm:p-8`} aria-label="Your result">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
              <ScoreRing score={r.score ?? 0} max={r.maxScore} />
              <div className="text-center sm:text-left">
                {r.rank ? (
                  <>
                    <p className="text-[13px] font-semibold uppercase tracking-wide text-white/80">{r.isFinalRank ? "Final position" : "Current position"}</p>
                    <p className="text-4xl font-black">{MEDALS[r.rank] ?? ""} {ordinal(r.rank)} <span className="text-lg font-semibold text-white/80">of {r.totalSubmitted}</span></p>
                    {r.topPercent !== null && <p className="mt-1 text-[14px] text-white/90">Top {r.topPercent}% of everyone who finished</p>}
                  </>
                ) : (
                  <p className="text-xl font-bold">Your standing is revealed when the challenge closes.</p>
                )}
                {!completed && (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[12px] font-semibold">
                    <Clock size={12} aria-hidden="true" />
                    {ended && ended > nowMs ? `Results final in ${formatCountdown(ended - nowMs)}` : "Final results coming soon"}
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Correct" value={r.correct} tone="text-green-700" />
            <Stat label="Wrong" value={r.wrong} tone="text-red-600" />
            <Stat label="Skipped" value={r.unanswered} tone="text-gray-500" />
            <Stat label="Time" value={formatDurationSec(r.timeTakenSec)} />
          </div>

          {r.prize && (
            <section className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 p-6" aria-label="Your prize">
              <p className="text-[13px] font-bold uppercase tracking-wide text-amber-700">🏆 You won</p>
              <p className="mt-1 text-xl font-extrabold text-amber-950">{r.prize.title}{r.prize.amountNaira ? ` · ${formatNaira(r.prize.amountNaira)}` : ""}</p>
              <p className="mt-1 text-[13px] text-amber-900">
                {r.prizeStatus === "paid" ? "✅ Your prize has been paid. Congratulations!" : r.prizeStatus === "forfeited" ? "This prize is no longer available." : "We'll get in touch to pay out your prize. Add your contact so we can reach you."}
              </p>
              {r.prizeStatus !== "paid" && r.prizeStatus !== "forfeited" && <div className="mt-3"><ClaimContactForm challengeId={id} initial={r.claimContact} /></div>}
            </section>
          )}
        </>
      )}

      {completed && board.data && !board.data.hidden && <Podium entries={board.data.entries} />}
      <LeaderboardList data={board.data} />

      {r.reviewAvailable && r.review ? (
        <Review items={r.review} />
      ) : r.status === "submitted" ? (
        <p className="rounded-xl bg-gray-50 px-5 py-4 text-center text-[13px] text-gray-600">
          Correct answers and explanations unlock for everyone when the challenge closes — so no one can pass them to a friend who hasn&apos;t started yet.
        </p>
      ) : null}
    </div>
  );
}
