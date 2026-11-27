"use client";

import Link from "next/link";
import { CheckCircle2, Clock, HelpCircle, Lock, Sparkles, Trophy, Users } from "lucide-react";
import type { ChallengeCard as Card } from "@/lib/api/challenges";
import { examLabel } from "@/lib/constants/exam-types";
import { CADENCE_LABEL, displayState, formatCountdown, formatNaira, ordinal, themeStyle } from "@/lib/challenges/helpers";

function cta(card: Card, state: ReturnType<typeof displayState>): string {
  const e = card.myEntry;
  if (state === "cancelled") return "Cancelled";
  if (e?.status === "in_progress") return "Continue attempt";
  if (e?.status === "submitted") return state === "completed" ? (e.rank ? `You placed ${ordinal(e.rank)}` : "See my result") : "View my score";
  if (e?.status === "disqualified") return "View details";
  if (e?.status === "joined") return state === "live" ? "Start now" : "You're in ✓";
  if (state === "completed") return "See results";
  if (state === "closing") return "View";
  return state === "live" ? "Join now" : "Reserve my spot";
}

export default function ChallengeCard({ card, nowMs }: { card: Card; nowMs: number }) {
  const t = themeStyle(card.theme);
  const state = displayState(card, nowMs);
  const full = card.maxParticipants !== null && card.participantCount >= card.maxParticipants;
  const countdown =
    state === "live" && card.endsAt
      ? `Ends in ${formatCountdown(Date.parse(card.endsAt) - nowMs)}`
      : state === "upcoming" && card.startsAt
        ? `Starts in ${formatCountdown(Date.parse(card.startsAt) - nowMs)}`
        : state === "closing"
          ? "Working out results…"
          : null;

  return (
    <Link
      href={`/dashboard/challenges/${card.id}`}
      data-testid="challenge-card"
      className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700">
      <div className={`relative bg-gradient-to-br ${t.gradient} px-5 pb-6 pt-4 text-white`}>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {card.examType && <span className="rounded-full bg-white/20 px-2.5 py-1 backdrop-blur">{examLabel(card.examType)}</span>}
          <span className="rounded-full bg-white/15 px-2.5 py-1">{CADENCE_LABEL[card.cadence] ?? "Challenge"}</span>
          {state === "live" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
            </span>
          )}
          {card.recommended && state !== "completed" && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-gray-900">
              <Sparkles size={11} aria-hidden="true" /> For you
            </span>
          )}
        </div>
        <h3 className="mt-3 line-clamp-2 text-lg font-bold leading-snug">{card.title}</h3>
        {card.subject && <p className="mt-0.5 text-[13px] text-white/80">{card.subject.replace(/_/g, " ")}</p>}
        {card.prizePoolNaira > 0 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold">
            <Trophy size={15} aria-hidden="true" /> {formatNaira(card.prizePoolNaira)} in prizes
          </p>
        ) : card.prizes[0] ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold">
            <Trophy size={15} aria-hidden="true" /> {card.prizes[0].title}
          </p>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="grid grid-cols-3 gap-2 text-center text-[12px] text-gray-600">
          <span className="inline-flex flex-col items-center gap-1"><HelpCircle size={15} aria-hidden="true" />{card.questionCount} questions</span>
          <span className="inline-flex flex-col items-center gap-1"><Clock size={15} aria-hidden="true" />{card.durationMinutes} min</span>
          <span className="inline-flex flex-col items-center gap-1"><Users size={15} aria-hidden="true" />{card.participantCount}{card.maxParticipants ? `/${card.maxParticipants}` : ""} joined</span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className={`text-[12.5px] font-semibold ${t.ink}`}>{countdown}</span>
          <span className="flex items-center gap-1.5">
            {card.minTier && card.minTier !== "free" && !card.myEntry && <Lock size={13} className="text-gray-500" aria-label={`${card.minTier} plan`} />}
            {full && !card.myEntry && <span className="text-[11px] font-semibold text-red-600">Full</span>}
            {card.myEntry && <CheckCircle2 size={14} className="text-green-700" aria-hidden="true" />}
            <span className={`rounded-lg px-3 py-1.5 text-[12.5px] font-bold ${t.soft} ${t.ink} group-hover:brightness-95`}>{cta(card, state)}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
