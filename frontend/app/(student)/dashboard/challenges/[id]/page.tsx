"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, Clock, HelpCircle, Loader2, Lock, ShieldCheck, Target, Users } from "lucide-react";
import PrizeLadder from "@/Components/challenges/PrizeLadder";
import LeaderboardList from "@/Components/challenges/LeaderboardList";
import Podium from "@/Components/challenges/Podium";
import ClaimContactForm from "@/Components/challenges/ClaimContactForm";
import { challengeFailure, joinChallenge } from "@/lib/api/challenges";
import { challengeKeys, useChallenge, useLeaderboard, useServerClock } from "@/lib/hooks/useChallenges";
import { examLabel } from "@/lib/constants/exam-types";
import { CADENCE_LABEL, displayState, formatCountdown, joinBlockMessage, themeStyle } from "@/lib/challenges/helpers";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <Icon size={16} className="mb-1.5 text-gray-500" aria-hidden="true" />
      <p className="text-[16px] font-bold text-gray-900">{value}</p>
      <p className="text-[12px] text-gray-500">{label}</p>
    </div>
  );
}

export default function ChallengeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: c, isLoading, isError } = useChallenge(id);
  const { nowMs } = useServerClock(c?.serverNow);
  const state = c ? displayState(c, nowMs) : "upcoming";
  const showBoard = !!c && (state === "live" || state === "closing" || state === "completed");
  const board = useLeaderboard(id, showBoard, state === "live");

  const join = useMutation({
    mutationFn: () => joinChallenge(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: challengeKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: ["challenges", "list"] });
    },
  });
  const joinError = join.error ? challengeFailure(join.error) : null;

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-4"><div className="h-48 animate-pulse rounded-2xl bg-gray-100" /><div className="h-32 animate-pulse rounded-2xl bg-gray-100" /></div>;
  if (isError || !c) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center">
        <p className="mb-4 text-sm text-gray-700">This challenge couldn&apos;t be found.</p>
        <Link href="/dashboard/challenges" className="text-sm font-semibold text-green-800 underline">Back to challenges</Link>
      </div>
    );
  }

  const t = themeStyle(c.theme);
  const entry = c.myEntry;
  const countdown =
    state === "live" && c.endsAt ? { label: "Closes in", ms: Date.parse(c.endsAt) - nowMs } : state === "upcoming" && c.startsAt ? { label: "Starts in", ms: Date.parse(c.startsAt) - nowMs } : null;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/dashboard/challenges" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gray-600 hover:text-gray-900">
        <ArrowLeft size={14} aria-hidden="true" /> All challenges
      </Link>

      <header className={`overflow-hidden rounded-2xl bg-gradient-to-br ${t.gradient} p-6 text-white shadow-md sm:p-8`}>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {c.examType && <span className="rounded-full bg-white/20 px-2.5 py-1">{examLabel(c.examType)}</span>}
          <span className="rounded-full bg-white/15 px-2.5 py-1">{CADENCE_LABEL[c.cadence] ?? "Challenge"}</span>
          {c.subject && <span className="rounded-full bg-white/15 px-2.5 py-1">{c.subject.replace(/_/g, " ")}</span>}
          {state === "live" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
            </span>
          )}
          {c.status === "cancelled" && <span className="rounded-full bg-black/40 px-2.5 py-1">CANCELLED</span>}
        </div>
        <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">{c.title}</h1>
        <p className="mt-1 text-[13px] text-white/80">{when(c.startsAt)} → {when(c.endsAt)}</p>
        {countdown && (
          <p className="mt-4 text-[13px] font-semibold uppercase tracking-wide text-white/80">
            {countdown.label} <span className="ml-1 text-2xl font-extrabold tabular-nums text-white" data-testid="detail-countdown">{formatCountdown(countdown.ms)}</span>
          </p>
        )}
      </header>

      {/* What can I do right now? */}
      <section aria-label="Your status" className="rounded-2xl border border-gray-200 bg-white p-5">
        {c.status === "cancelled" ? (
          <p className="text-[14px] text-gray-700">This challenge was cancelled.</p>
        ) : entry?.status === "disqualified" ? (
          <p className="text-[14px] text-red-700">You were disqualified from this challenge. Contact support if you think this is a mistake.</p>
        ) : entry?.status === "submitted" ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-gray-800">
              You finished with <strong>{entry.score} points</strong>
              {entry.rank ? <> — you placed <strong>#{entry.rank}</strong></> : null}.
            </p>
            <Link href={`/dashboard/challenges/${id}/result`} className="rounded-lg bg-green-800 px-5 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">
              {state === "completed" ? "See result & review" : "See my score"}
            </Link>
          </div>
        ) : state === "live" && entry?.status === "in_progress" ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-gray-800">Your attempt is in progress — your timer is running.</p>
            <Link href={`/dashboard/challenges/${id}/play`} className="rounded-lg bg-amber-500 px-5 py-2.5 text-[13px] font-bold text-white hover:bg-amber-600">Continue attempt</Link>
          </div>
        ) : state === "live" && (entry || c.canJoin.ok) ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-gray-800">It&apos;s open. You&apos;ll get <strong>{c.durationMinutes} minutes</strong> from the moment you press Start.</p>
            <Link href={`/dashboard/challenges/${id}/play`} className="rounded-lg bg-green-800 px-6 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">
              {entry ? "Start now" : "Join & start"}
            </Link>
          </div>
        ) : state === "upcoming" && entry ? (
          <p className="text-[14px] text-green-800">✓ You&apos;re registered. We&apos;ll remind you before it starts.</p>
        ) : state === "upcoming" && c.canJoin.ok ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-gray-800">Reserve your spot now — we&apos;ll remind you when it starts.</p>
            <button
              type="button"
              onClick={() => join.mutate()}
              disabled={join.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-6 py-2.5 text-[13px] font-bold text-white hover:bg-green-700 disabled:opacity-60">
              {join.isPending && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} Join challenge
            </button>
          </div>
        ) : state === "completed" ? (
          <p className="text-[14px] text-gray-700">This challenge has finished. Results are below.</p>
        ) : state === "closing" ? (
          <p className="text-[14px] text-gray-700">The challenge has closed — results are being worked out.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-[14px] text-gray-700">
              <Lock size={15} aria-hidden="true" /> {joinBlockMessage(c.canJoin.reason, c.canJoin.minTier)}
            </p>
            {c.canJoin.reason === "tier" && (
              <Link href="/dashboard/billing" className="rounded-lg bg-green-800 px-5 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">See plans</Link>
            )}
          </div>
        )}
        {joinError && (
          <p role="alert" className="mt-3 text-[13px] text-red-600">
            {joinError.message}{" "}
            {joinError.code === "tier_required" && <Link href="/dashboard/billing" className="font-semibold underline">See plans</Link>}
          </p>
        )}
      </section>

      {entry?.prizeRank && state === "completed" && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
          <p className="mb-1 text-[15px] font-bold text-amber-900">🏆 You won a prize!</p>
          <p className="mb-3 text-[13px] text-amber-800">Leave a phone or WhatsApp number so we can get your prize to you.</p>
          <ClaimContactForm challengeId={id} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact icon={HelpCircle} label="Questions" value={String(c.questionCount)} />
        <Fact icon={Clock} label="Your time" value={`${c.durationMinutes} min`} />
        <Fact icon={Users} label={c.maxParticipants ? `Joined (max ${c.maxParticipants})` : "Joined"} value={String(c.participantCount)} />
        <Fact icon={Target} label="Max score" value={String(c.rules.maxScore)} />
      </div>

      <PrizeLadder prizes={c.prizes} note={c.prizeNote} highlightRank={entry?.prizeRank} />

      <section className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-gray-900"><CalendarClock size={16} aria-hidden="true" /> The rules</h3>
          {c.description && <p className="mb-3 whitespace-pre-line text-[13.5px] leading-relaxed text-gray-700">{c.description}</p>}
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-gray-700">
            <li>{c.rules.pointsPerCorrect} point{c.rules.pointsPerCorrect === 1 ? "" : "s"} per correct answer.</li>
            <li>{c.rules.penaltyPerWrong > 0 ? `${c.rules.penaltyPerWrong} point${c.rules.penaltyPerWrong === 1 ? "" : "s"} off for each wrong answer (skipping is free).` : "No marks lost for wrong answers."}</li>
            <li>Ties are broken by who finished faster.</li>
            <li>{c.rules.leaderboardVisibility === "live" ? "The leaderboard updates live." : "The leaderboard is revealed when the challenge closes."}</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-gray-900"><ShieldCheck size={16} aria-hidden="true" /> Fair play</h3>
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-gray-700">
            <li>One attempt per student. Your timer starts when you press Start and can&apos;t be paused.</li>
            <li>Every student sees the questions and options in a different order.</li>
            <li>Correct answers are shown only after the challenge closes.</li>
            <li>Leaving the screen is recorded and reviewed before any prize is paid.</li>
          </ul>
        </div>
      </section>

      {showBoard && (
        <>
          {state === "completed" && board.data && !board.data.hidden && <Podium entries={board.data.entries} />}
          <LeaderboardList data={board.data} />
        </>
      )}
    </div>
  );
}
