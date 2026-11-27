"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Loader2, Plus, Search, Shuffle, Trash2 } from "lucide-react";
import {
  addChallengeQuestions,
  autoPickQuestions,
  removeChallengeQuestion,
  reorderChallengeQuestions,
  searchQuestionBank,
  type AdminChallengeDetail,
} from "@/lib/api/challengesAdmin";
import { extractErrorMessage } from "@/lib/api/client";
import { CARD, CARD_STYLE, INPUT } from "./ui";

export default function QuestionsPanel({ challenge, onChanged }: { challenge: AdminChallengeDetail; onChanged: () => void }) {
  const editable = challenge.status === "draft";
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ q: "", subject: "", difficulty: "", year: "" });
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pickCount, setPickCount] = useState(10);
  const [preview, setPreview] = useState<{ found: number; requested: number } | null>(null);

  const bank = useQuery({
    queryKey: ["admin", "challenge-bank", challenge.id, challenge.examType, filters, page],
    queryFn: () =>
      searchQuestionBank({
        q: filters.q || undefined,
        examType: challenge.examType || undefined,
        subject: filters.subject || undefined,
        difficulty: filters.difficulty || undefined,
        year: filters.year ? Number(filters.year) : undefined,
        challengeId: challenge.id,
        page,
        limit: 10,
      }),
    enabled: editable,
    placeholderData: (prev) => prev,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "challenge-bank", challenge.id] });
    onChanged();
  };
  const fail = (err: unknown) => setError(extractErrorMessage(err));

  const add = useMutation({
    mutationFn: () => addChallengeQuestions(challenge.id, [...picked]),
    onSuccess: () => {
      setPicked(new Set());
      setError(null);
      refresh();
    },
    onError: fail,
  });
  const remove = useMutation({ mutationFn: (id: string) => removeChallengeQuestion(challenge.id, id), onSuccess: refresh, onError: fail });
  const move = useMutation({
    mutationFn: (ids: string[]) => reorderChallengeQuestions(challenge.id, ids),
    onSuccess: refresh,
    onError: fail,
  });
  const auto = useMutation({
    mutationFn: (apply: boolean) =>
      autoPickQuestions(challenge.id, { examType: challenge.examType || undefined, subjects: filters.subject ? [filters.subject] : undefined, difficulties: filters.difficulty ? [filters.difficulty] : undefined, count: pickCount }, apply),
    onSuccess: (res) => {
      setError(null);
      if (res.applied) {
        setPreview(null);
        refresh();
      } else setPreview({ found: res.found, requested: res.requested });
    },
    onError: fail,
  });

  const shift = (i: number, dir: -1 | 1) => {
    const ids = challenge.questions.map((q) => q.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    move.mutate(ids);
  };

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-600 lg:col-span-2">{error}</div>}

      <section className={CARD} style={CARD_STYLE} aria-label="Questions in this challenge">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-serif text-lg text-green-900">In this challenge</h3>
          <span className="text-[12px] text-text-muted">{challenge.questions.length} questions · max {challenge.maxScore} pts</span>
        </div>
        {challenge.questions.length === 0 ? (
          <p className="rounded-xl bg-cream px-4 py-8 text-center text-[13px] text-text-muted">No questions yet. {editable ? "Pick some from the bank →" : ""}</p>
        ) : (
          <ol className="space-y-2">
            {challenge.questions.map((q, i) => (
              <li key={q.id} data-testid="challenge-question" className="flex items-start gap-2 rounded-xl border border-gray-100 p-3">
                <span className="mt-0.5 w-6 shrink-0 text-center text-[12px] font-bold text-gray-500">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[13px] text-green-900">{q.questionText}</p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    {q.subject.replace(/_/g, " ")}{q.year ? ` · ${q.year}` : ""} · {q.difficulty} · answer {q.correctLabel}{q.hasImage ? " · has image" : ""}
                  </p>
                </div>
                {editable && (
                  <div className="flex shrink-0 gap-1">
                    <button type="button" aria-label={`Move question ${i + 1} up`} onClick={() => shift(i, -1)} disabled={i === 0 || move.isPending} className="rounded border border-gray-200 p-1.5 text-gray-600 hover:bg-cream disabled:opacity-30"><ArrowUp size={13} aria-hidden="true" /></button>
                    <button type="button" aria-label={`Move question ${i + 1} down`} onClick={() => shift(i, 1)} disabled={i === challenge.questions.length - 1 || move.isPending} className="rounded border border-gray-200 p-1.5 text-gray-600 hover:bg-cream disabled:opacity-30"><ArrowDown size={13} aria-hidden="true" /></button>
                    <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => remove.mutate(q.id)} disabled={remove.isPending} className="rounded border border-red-100 p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={13} aria-hidden="true" /></button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
        {!editable && <p className="mt-3 text-[12px] text-text-muted">Questions are locked once a challenge is published, so everyone gets the same ones.</p>}
      </section>

      {editable && (
        <section className={CARD} style={CARD_STYLE} aria-label="Question bank">
          <h3 className="mb-1 font-serif text-lg text-green-900">Question bank</h3>
          <p className="mb-3 text-[12px] text-text-muted">
            Only multiple-choice questions with a recorded answer appear — they&apos;re the ones that can be marked automatically
            {challenge.examType ? ` · filtered to ${challenge.examType.toUpperCase()}` : ""}.
          </p>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <label className="relative col-span-2">
              <span className="sr-only">Search questions</span>
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input value={filters.q} onChange={(e) => { setFilters({ ...filters, q: e.target.value }); setPage(1); }} placeholder="Search question text…" className={`${INPUT} pl-9`} />
            </label>
            <input aria-label="Subject code" value={filters.subject} onChange={(e) => { setFilters({ ...filters, subject: e.target.value }); setPage(1); }} placeholder="Subject (e.g. mathematics)" className={INPUT} />
            <select aria-label="Difficulty" value={filters.difficulty} onChange={(e) => { setFilters({ ...filters, difficulty: e.target.value }); setPage(1); }} className={INPUT}>
              <option value="">Any difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <ul className="max-h-[22rem] space-y-1.5 overflow-y-auto" aria-busy={bank.isFetching}>
            {bank.isLoading && <li className="py-8 text-center"><Loader2 size={20} className="mx-auto animate-spin text-green-700" aria-label="Loading questions" /></li>}
            {bank.data?.items.length === 0 && <li className="rounded-xl bg-cream px-4 py-6 text-center text-[13px] text-text-muted">No matching questions.</li>}
            {bank.data?.items.map((b) => (
              <li key={b.id}>
                <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${b.inChallenge ? "border-gray-100 bg-gray-50 opacity-60" : picked.has(b.id) ? "border-green-300 bg-green-50" : "border-gray-100 hover:bg-cream"}`}>
                  <input type="checkbox" checked={picked.has(b.id)} disabled={b.inChallenge} onChange={() => toggle(b.id)} className="mt-1 accent-green-700" aria-label={`Select: ${b.questionText.slice(0, 60)}`} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[13px] text-green-900">{b.questionText}</span>
                    <span className="mt-0.5 block text-[11px] text-text-muted">{b.subject.replace(/_/g, " ")} · {b.year} · {b.difficulty}{b.topic ? ` · ${b.topic}` : ""}{b.inChallenge ? " · already added" : ""}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12px] text-text-muted">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded border border-gray-200 px-2.5 py-1 disabled:opacity-40">Prev</button>
              <span>Page {page} · {bank.data?.total ?? 0} found</span>
              <button type="button" onClick={() => setPage((p) => p + 1)} disabled={!bank.data || page * 10 >= bank.data.total} className="rounded border border-gray-200 px-2.5 py-1 disabled:opacity-40">Next</button>
            </div>
            <button type="button" onClick={() => add.mutate()} disabled={picked.size === 0 || add.isPending} className="inline-flex items-center gap-1.5 rounded-xl bg-green-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-green-700 disabled:opacity-50">
              {add.isPending ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />} Add {picked.size || ""} selected
            </button>
          </div>

          <div className="mt-5 rounded-xl border border-dashed border-gray-200 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-green-900"><Shuffle size={14} aria-hidden="true" /> Pick at random</p>
            <p className="mb-3 text-[12px] text-text-muted">Draws questions that match the filters above and aren&apos;t already in the challenge.</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-[12px] text-green-900">How many <input type="number" min={1} max={100} value={pickCount} onChange={(e) => setPickCount(Number(e.target.value))} className="ml-1 w-20 rounded-lg border border-gray-200 px-2 py-1.5 text-[13px]" /></label>
              <button type="button" onClick={() => auto.mutate(false)} disabled={auto.isPending} className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] text-green-900 hover:bg-cream">Preview</button>
              <button type="button" onClick={() => auto.mutate(true)} disabled={auto.isPending} className="rounded-lg bg-green-800 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-green-700">Add them</button>
            </div>
            {preview && <p role="status" className="mt-2 text-[12.5px] text-green-900">Found {preview.found} of {preview.requested} requested.</p>}
          </div>
        </section>
      )}
    </div>
  );
}
