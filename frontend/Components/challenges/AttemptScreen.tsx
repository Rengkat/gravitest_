"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Clock, Flag, Loader2, ShieldCheck, WifiOff } from "lucide-react";
import MathText from "@/Components/content/MathText";
import QuestionImage from "@/Components/content/QuestionImage";
import {
  challengeFailure,
  reportFocusLoss,
  saveChallengeAnswer,
  startChallenge,
  submitChallenge,
  type Attempt,
  type ChallengeFailure,
} from "@/lib/api/challenges";
import { AnswerSaver, type SaveStatus } from "@/lib/challenges/answerSaver";
import { clockOffset, formatClock, remainingMs } from "@/lib/challenges/helpers";
import { useChallenge } from "@/lib/hooks/useChallenges";
import { useModalFocus } from "./useModalFocus";

type Phase = "gate" | "starting" | "running" | "submitting" | "submitFailed" | "blocked";

const LETTERS = "ABCDEFGH";
const FATAL_CODES = new Set(["time_up", "attempt_not_active"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function SubmitDialog({ answered, total, flagged, remaining, onCancel, onConfirm }: { answered: number; total: number; flagged: number; remaining: string; onCancel: () => void; onConfirm: () => void }) {
  const titleId = useId();
  const { panelRef, onKeyDown } = useModalFocus(onCancel);
  const unanswered = total - answered;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl outline-none">
        <h2 id={titleId} className="text-lg font-bold text-gray-900">Submit your answers?</h2>
        <ul className="mt-3 space-y-1.5 text-[14px] text-gray-700">
          <li><strong>{answered}</strong> of {total} answered</li>
          {unanswered > 0 && <li className="text-amber-700"><strong>{unanswered}</strong> unanswered — they&apos;ll score zero.</li>}
          {flagged > 0 && <li><strong>{flagged}</strong> flagged for review</li>}
          <li>Time left: <strong className="tabular-nums">{remaining}</strong></li>
        </ul>
        <p className="mt-3 text-[12.5px] text-gray-500">You can&apos;t change your answers after submitting.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2 text-[13px] font-semibold text-gray-800 hover:bg-gray-50">Keep working</button>
          <button type="button" onClick={onConfirm} className="rounded-lg bg-green-800 px-5 py-2 text-[13px] font-bold text-white hover:bg-green-700">Submit now</button>
        </div>
      </div>
    </div>
  );
}

export default function AttemptScreen({ id }: { id: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: detail, isLoading: loadingDetail } = useChallenge(id);

  const [phase, setPhase] = useState<Phase>("gate");
  const [error, setError] = useState<ChallengeFailure | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [confirming, setConfirming] = useState(false);
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  const [announce, setAnnounce] = useState("");

  const offset = useRef(0);
  const saver = useRef<AnswerSaver | null>(null);
  const finishing = useRef(false);
  const startedOnce = useRef(false);
  const blurs = useRef(0);
  const lastBlurAt = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const announced = useRef<Set<number>>(new Set());

  const remaining = attempt ? remainingMs(attempt.deadlineAt, offset.current, deviceNow) : 0;

  /* ── starting (or resuming) ─────────────────────────────────────────── */
  const begin = useCallback(async () => {
    setPhase("starting");
    setError(null);
    try {
      const a = await startChallenge(id);
      offset.current = clockOffset(a.serverNow);
      saver.current?.dispose();
      saver.current = new AnswerSaver({
        send: (q, k) => saveChallengeAnswer(id, q, k),
        isFatal: (err) => FATAL_CODES.has(challengeFailure(err).code ?? ""),
        onStatus: (s) => setSaveStatus(s),
        onFatal: () => void finishRef.current(),
      });
      setAttempt(a);
      setAnswers(a.answers ?? {});
      setPhase("running");
    } catch (err) {
      const f = challengeFailure(err);
      if (f.code === "already_submitted") {
        router.replace(`/dashboard/challenges/${id}/result`);
        return;
      }
      setError(f);
      setPhase("blocked");
    }
  }, [id, router]);

  // Resuming an attempt that is already running needs no extra tap; a fresh start waits for the student to be ready.
  useEffect(() => {
    if (!detail || startedOnce.current) return;
    if (detail.myEntry?.status === "submitted" || detail.myEntry?.status === "disqualified") {
      router.replace(`/dashboard/challenges/${id}/result`);
    } else if (detail.myEntry?.status === "in_progress") {
      startedOnce.current = true;
      void begin();
    }
  }, [detail, begin, id, router]);

  /* ── finishing ──────────────────────────────────────────────────────── */
  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setConfirming(false);
    setPhase("submitting");
    await saver.current?.flush(8000); // everything is on the server before we grade it
    for (let tryNo = 1; tryNo <= 4; tryNo++) {
      try {
        await submitChallenge(id);
        void qc.invalidateQueries({ queryKey: ["challenges"] });
        router.replace(`/dashboard/challenges/${id}/result`);
        return;
      } catch (err) {
        const f = challengeFailure(err);
        if (f.code === "already_submitted") {
          router.replace(`/dashboard/challenges/${id}/result`);
          return;
        }
        if (!f.retryable || tryNo === 4) {
          setError(f);
          setPhase("submitFailed");
          return;
        }
        await sleep(1500 * tryNo);
      }
    }
  }, [id, qc, router]);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const retrySubmit = () => {
    finishing.current = false;
    setError(null);
    void finish();
  };

  /* ── the clock ──────────────────────────────────────────────────────── */
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setDeviceNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "running" && attempt && remaining <= 0) void finish();
  }, [phase, attempt, remaining, finish]);

  // Spoken heads-up at 5 minutes and 1 minute left (the ticking clock itself is silent to screen readers).
  useEffect(() => {
    if (phase !== "running") return;
    for (const mins of [5, 1]) {
      if (remaining <= mins * 60_000 && remaining > 0 && !announced.current.has(mins)) {
        announced.current.add(mins);
        setAnnounce(`${mins} minute${mins === 1 ? "" : "s"} left.`);
      }
    }
  }, [phase, remaining]);

  /* ── leaving the screen, closing the tab ────────────────────────────── */
  useEffect(() => {
    if (phase !== "running") return;
    const onHide = () => {
      if (document.visibilityState !== "hidden" && document.hasFocus()) return;
      const t = Date.now();
      if (t - lastBlurAt.current < 1000) return; // blur + visibilitychange fire together; count once
      lastBlurAt.current = t;
      blurs.current += 1;
      reportFocusLoss(id, blurs.current).catch(() => {});
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", onHide);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", onHide);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [phase, id]);

  useEffect(() => () => saver.current?.dispose(), []);
  useEffect(() => {
    if (phase === "running") rootRef.current?.focus();
  }, [phase]);

  /* ── answering ──────────────────────────────────────────────────────── */
  const questions = attempt?.questions ?? [];
  const q = questions[index];
  const answeredCount = useMemo(() => questions.filter((x) => answers[x.id]).length, [questions, answers]);

  const choose = useCallback((questionId: string, key: string | null) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (key === null) delete next[questionId];
      else next[questionId] = key;
      return next;
    });
    saver.current?.set(questionId, key);
  }, []);

  const toggleFlag = (questionId: string) =>
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!q || confirming || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const letterIndex = LETTERS.toLowerCase().indexOf(k);
    const numberIndex = /^[1-8]$/.test(k) ? Number(k) - 1 : -1;
    const optIndex = letterIndex >= 0 ? letterIndex : numberIndex;
    if (optIndex >= 0 && optIndex < q.options.length && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      choose(q.id, q.options[optIndex].key);
    } else if (k === "arrowright" || k === "n") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, questions.length - 1));
    } else if (k === "arrowleft" || k === "p") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (k === "f") {
      toggleFlag(q.id);
    }
  };

  /* ── screens ────────────────────────────────────────────────────────── */
  if (phase === "blocked") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <AlertTriangle size={26} className="mx-auto mb-3 text-amber-600" aria-hidden="true" />
        <p role="alert" className="mb-5 text-[14px] text-gray-800">{error?.message ?? "We couldn't start the challenge."}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {error?.retryable && <button type="button" onClick={() => void begin()} className="rounded-lg bg-green-800 px-5 py-2 text-[13px] font-bold text-white hover:bg-green-700">Try again</button>}
          {error?.code === "tier_required" && <Link href="/dashboard/billing" className="rounded-lg bg-green-800 px-5 py-2 text-[13px] font-bold text-white">See plans</Link>}
          <Link href={`/dashboard/challenges/${id}`} className="rounded-lg border border-gray-300 px-5 py-2 text-[13px] font-semibold text-gray-800 hover:bg-gray-50">Back to challenge</Link>
        </div>
      </div>
    );
  }

  if (phase === "gate" || phase === "starting") {
    if (loadingDetail || !detail) return <div className="mx-auto max-w-lg"><div className="h-64 animate-pulse rounded-2xl bg-gray-100" /></div>;
    const resuming = detail.myEntry?.status === "in_progress";
    return (
      <div className="mx-auto max-w-lg space-y-5 rounded-2xl border border-gray-200 bg-white p-7 text-center shadow-sm">
        <h1 className="text-xl font-extrabold text-gray-900">{detail.title}</h1>
        <p className="text-[14px] text-gray-600">{resuming ? "Resuming your attempt…" : "Ready when you are."}</p>
        <ul className="mx-auto grid max-w-xs grid-cols-3 gap-3 text-[12px] text-gray-600">
          <li><strong className="block text-xl text-gray-900">{detail.questionCount}</strong>questions</li>
          <li><strong className="block text-xl text-gray-900">{detail.durationMinutes}</strong>minutes</li>
          <li><strong className="block text-xl text-gray-900">{detail.rules.maxScore}</strong>max points</li>
        </ul>
        <ul className="mx-auto max-w-sm list-disc space-y-1 pl-5 text-left text-[13px] text-gray-700">
          <li>The timer starts the moment you press Start and can&apos;t be paused.</li>
          <li>Your answers save automatically as you go.</li>
          <li>Leaving this screen is recorded.</li>
          <li>You can&apos;t retry once you submit.</li>
        </ul>
        {!resuming && (
          <button
            type="button"
            onClick={() => {
              startedOnce.current = true;
              void begin();
            }}
            disabled={phase === "starting"}
            className="inline-flex items-center gap-2 rounded-xl bg-green-800 px-8 py-3 text-[15px] font-bold text-white hover:bg-green-700 disabled:opacity-60">
            {phase === "starting" && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} Start now
          </button>
        )}
        <div><Link href={`/dashboard/challenges/${id}`} className="text-[13px] text-gray-500 underline">Not yet — go back</Link></div>
      </div>
    );
  }

  if (phase === "submitting" || phase === "submitFailed") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
        {phase === "submitting" ? (
          <div role="status">
            <Loader2 size={28} className="mx-auto mb-3 animate-spin text-green-700" aria-hidden="true" />
            <p className="text-[15px] font-semibold text-gray-900">Saving and submitting your answers…</p>
            <p className="mt-1 text-[13px] text-gray-500">Please don&apos;t close this page.</p>
          </div>
        ) : (
          <div role="alert">
            <WifiOff size={26} className="mx-auto mb-3 text-red-600" aria-hidden="true" />
            <p className="mb-1 text-[14px] font-semibold text-gray-900">We couldn&apos;t submit yet.</p>
            <p className="mb-4 text-[13px] text-gray-600">{error?.message} Your answers are saved — they&apos;ll also be submitted automatically if the time runs out.</p>
            <button type="button" onClick={retrySubmit} className="rounded-lg bg-green-800 px-6 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">Try submitting again</button>
          </div>
        )}
      </div>
    );
  }

  /* running */
  if (!attempt || !q) return null;
  const low = remaining <= 5 * 60_000;
  const critical = remaining <= 60_000;

  return (
    <div ref={rootRef} tabIndex={-1} onKeyDown={onKeyDown} className="fixed inset-0 z-[80] flex flex-col bg-gray-50 outline-none" data-testid="attempt-screen">
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>

      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-bold text-gray-900">{attempt.title}</h1>
          <p className="text-[12px] text-gray-500">Question {index + 1} of {questions.length} · {answeredCount} answered</p>
        </div>
        <span
          data-testid="attempt-timer"
          role="timer"
          aria-label={`Time left: ${formatClock(remaining)}`}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[15px] font-extrabold tabular-nums ${
            critical ? "animate-pulse bg-red-600 text-white" : low ? "bg-amber-100 text-amber-900" : "bg-green-50 text-green-900"
          }`}>
          <Clock size={15} aria-hidden="true" /> {formatClock(remaining)}
        </span>
        <span aria-live="off" className={`hidden items-center gap-1 text-[12px] sm:inline-flex ${saveStatus === "retrying" ? "font-semibold text-amber-700" : "text-gray-500"}`}>
          {saveStatus === "retrying" ? <><WifiOff size={13} aria-hidden="true" /> Offline — will retry</> : saveStatus === "saving" ? <><Loader2 size={13} className="animate-spin" aria-hidden="true" /> Saving…</> : <><Check size={13} aria-hidden="true" /> Saved</>}
        </span>
        <button type="button" onClick={() => setConfirming(true)} className="rounded-lg bg-green-800 px-4 py-2 text-[13px] font-bold text-white hover:bg-green-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700">
          Submit
        </button>
      </header>

      {saveStatus === "retrying" && (
        <p role="status" className="bg-amber-50 px-4 py-2 text-center text-[12.5px] font-medium text-amber-900 sm:hidden">
          You&apos;re offline. Keep answering — we&apos;ll save everything when you reconnect.
        </p>
      )}

      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-gray-200 px-3 py-1 text-[11.5px] font-semibold capitalize text-gray-700">{q.subject.replace(/_/g, " ")}</span>
              <button
                type="button"
                onClick={() => toggleFlag(q.id)}
                aria-pressed={flagged.has(q.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${flagged.has(q.id) ? "border-amber-400 bg-amber-50 text-amber-800" : "border-gray-300 text-gray-600 hover:bg-white"}`}>
                <Flag size={13} aria-hidden="true" /> {flagged.has(q.id) ? "Flagged" : "Flag for review"}
              </button>
            </div>

            {q.passageText && (
              <details open className="rounded-xl border border-gray-200 bg-white p-4">
                <summary className="cursor-pointer text-[12.5px] font-semibold text-gray-700">Passage</summary>
                <MathText text={q.passageText} className="mt-2 block max-h-56 overflow-y-auto !text-[14px] !leading-relaxed !text-gray-800" />
              </details>
            )}
            {q.imageUrl && <QuestionImage src={q.imageUrl} alt={`Diagram for question ${index + 1}`} />}
            <MathText text={q.questionText} className="block !text-[17px] !font-medium !leading-relaxed !text-gray-900" />

            <div role="radiogroup" aria-label={`Answer options for question ${index + 1}`} className="space-y-2.5">
              {q.options.map((o, i) => {
                const selected = answers[q.id] === o.key;
                return (
                  <button
                    key={o.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => choose(q.id, o.key)}
                    className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 ${
                      selected ? "border-green-700 bg-green-50" : "border-gray-200 bg-white hover:border-gray-300"
                    }`}>
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${selected ? "bg-green-700 text-white" : "bg-gray-100 text-gray-700"}`}>
                      {LETTERS[i]}
                    </span>
                    <span className="min-w-0 flex-1 space-y-2">
                      {o.text && <MathText text={o.text} className="block !text-[15px] !leading-snug !text-gray-900" />}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {o.imageUrl && <img src={o.imageUrl} alt={`Option ${LETTERS[i]}`} className="max-h-40 rounded-lg" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {answers[q.id] && (
              <button type="button" onClick={() => choose(q.id, null)} className="text-[12.5px] text-gray-500 underline hover:text-gray-800">Clear my answer</button>
            )}

            <div className="flex items-center justify-between pt-2">
              <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-[13px] font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-40">
                <ChevronLeft size={15} aria-hidden="true" /> Previous
              </button>
              {index < questions.length - 1 ? (
                <button type="button" onClick={() => setIndex((i) => i + 1)} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-5 py-2.5 text-[13px] font-bold text-white hover:bg-gray-800">
                  Next <ChevronRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} className="rounded-lg bg-green-800 px-5 py-2.5 text-[13px] font-bold text-white hover:bg-green-700">Review & submit</button>
              )}
            </div>
            <p className="hidden items-center gap-1.5 pt-1 text-[11.5px] text-gray-400 sm:flex"><ShieldCheck size={12} aria-hidden="true" /> Keys: A–D choose · ← → move · F flag</p>
          </div>
        </main>

        <aside aria-label="Question navigator" className="border-t border-gray-200 bg-white p-4 lg:w-72 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <p className="mb-2 text-[12px] font-semibold text-gray-700">Questions</p>
          <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10 lg:grid-cols-5">
            {questions.map((x, i) => {
              const done = !!answers[x.id];
              const flag = flagged.has(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Question ${i + 1}${done ? ", answered" : ", not answered"}${flag ? ", flagged" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                  className={`relative h-9 rounded-lg text-[12.5px] font-bold transition ${
                    i === index ? "bg-gray-900 text-white" : done ? "bg-green-100 text-green-900 hover:bg-green-200" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}>
                  {i + 1}
                  {flag && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500" />}
                </button>
              );
            })}
          </div>
          <dl className="mt-3 flex gap-4 text-[11.5px] text-gray-500">
            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-green-200" />Answered</span>
            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-gray-200" />Open</span>
            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />Flagged</span>
          </dl>
        </aside>
      </div>

      {confirming && (
        <SubmitDialog answered={answeredCount} total={questions.length} flagged={flagged.size} remaining={formatClock(remaining)} onCancel={() => setConfirming(false)} onConfirm={() => void finish()} />
      )}
    </div>
  );
}
