"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Circle, Copy, Flag, Loader2, Rocket, Trash2, XCircle } from "lucide-react";
import {
  cancelChallenge,
  cloneChallenge,
  deleteChallenge,
  finalizeChallenge,
  getAdminChallenge,
  publishChallenge,
} from "@/lib/api/challengesAdmin";
import { extractErrorMessage } from "@/lib/api/client";
import { readiness } from "@/lib/challenges/adminForm";
import ChallengeFormPanel from "@/Components/admin/challenges/ChallengeFormPanel";
import QuestionsPanel from "@/Components/admin/challenges/QuestionsPanel";
import ParticipantsPanel from "@/Components/admin/challenges/ParticipantsPanel";
import AnalyticsPanel from "@/Components/admin/challenges/AnalyticsPanel";
import { CARD, CARD_STYLE, StatusBadge } from "@/Components/admin/challenges/ui";

type Tab = "details" | "questions" | "participants" | "results";

export default function AdminChallengePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("details");
  const [error, setError] = useState<string | null>(null);

  const { data: c, isLoading, isError } = useQuery({ queryKey: ["admin", "challenge", id], queryFn: () => getAdminChallenge(id), refetchInterval: (q) => (q.state.data?.status === "live" ? 20_000 : false) });
  const reload = () => {
    setError(null);
    void qc.invalidateQueries({ queryKey: ["admin", "challenge", id] });
    void qc.invalidateQueries({ queryKey: ["admin", "challenges"] });
  };
  const fail = (e: unknown) => setError(extractErrorMessage(e));

  const publish = useMutation({ mutationFn: () => publishChallenge(id), onSuccess: reload, onError: fail });
  const cancel = useMutation({ mutationFn: (reason?: string) => cancelChallenge(id, reason), onSuccess: reload, onError: fail });
  const finalize = useMutation({ mutationFn: () => finalizeChallenge(id), onSuccess: () => { reload(); setTab("results"); }, onError: fail });
  const clone = useMutation({ mutationFn: () => cloneChallenge(id), onSuccess: (copy) => router.push(`/admin/challenges/${copy.id}`), onError: fail });
  const remove = useMutation({ mutationFn: () => deleteChallenge(id), onSuccess: () => router.replace("/admin/challenges"), onError: fail });

  if (isLoading) return <p className="py-20 text-center text-[13px] text-text-muted">Loading…</p>;
  if (isError || !c) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center">
        <p className="mb-4 text-sm text-gray-700">Challenge not found.</p>
        <Link href="/admin/challenges" className="text-sm font-semibold text-green-800 underline">Back to challenges</Link>
      </div>
    );
  }

  const isDraft = c.status === "draft";
  const ready = readiness(c);
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "details", label: "Details", show: true },
    { id: "questions", label: `Questions (${c.questionCount})`, show: true },
    { id: "participants", label: `Participants (${c.participantCount})`, show: !isDraft },
    { id: "results", label: "Results", show: !isDraft && c.status !== "cancelled" },
  ];
  const busy = publish.isPending || cancel.isPending || finalize.isPending || clone.isPending || remove.isPending;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/admin/challenges" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-text-muted hover:text-green-900">
        <ArrowLeft size={14} aria-hidden="true" /> All challenges
      </Link>

      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-2xl text-green-900">{c.title}</h1>
            <StatusBadge status={c.status} />
          </div>
          {c.cancelReason && <p className="mt-1 text-[12.5px] text-text-muted">Cancelled: {c.cancelReason}</p>}
          {c.nextOccurrenceId && <p className="mt-1 text-[12.5px]"><Link href={`/admin/challenges/${c.nextOccurrenceId}`} className="font-semibold text-green-800 underline">Next edition (draft) →</Link></p>}
          {c.previousOccurrenceId && <p className="mt-1 text-[12.5px]"><Link href={`/admin/challenges/${c.previousOccurrenceId}`} className="text-green-800 underline">← Previous edition</Link></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => clone.mutate()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-[12.5px] text-green-900 hover:bg-cream"><Copy size={13} aria-hidden="true" /> Duplicate</button>
          {isDraft && <button type="button" onClick={() => { if (window.confirm("Delete this draft? This can't be undone.")) remove.mutate(); }} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 bg-white px-3.5 py-2 text-[12.5px] text-red-600 hover:bg-red-50"><Trash2 size={13} aria-hidden="true" /> Delete</button>}
          {(c.status === "scheduled" || c.status === "live") && (
            <button type="button" onClick={() => { const reason = window.prompt("Why is it being cancelled? (students who joined will see this)"); if (reason !== null) cancel.mutate(reason || undefined); }} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 bg-white px-3.5 py-2 text-[12.5px] text-red-600 hover:bg-red-50"><XCircle size={13} aria-hidden="true" /> Cancel</button>
          )}
          {c.status === "live" && (
            <button type="button" onClick={() => { if (window.confirm("End now? Everyone still taking it is submitted immediately and winners are announced.")) finalize.mutate(); }} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-amber-600"><Flag size={13} aria-hidden="true" /> End now</button>
          )}
          {isDraft && (
            <button type="button" onClick={() => publish.mutate()} disabled={busy || !ready.ready} title={ready.ready ? "" : "Complete the checklist first"} className="inline-flex items-center gap-1.5 rounded-xl bg-green-800 px-5 py-2 text-[13px] font-semibold text-white hover:bg-green-700 disabled:opacity-50">
              {publish.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Rocket size={14} aria-hidden="true" />} Publish
            </button>
          )}
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-600">{error}</div>}

      {isDraft && (
        <section className={CARD} style={CARD_STYLE} aria-label="Publish checklist">
          <h2 className="mb-2 text-[14px] font-semibold text-green-900">Before you publish</h2>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {ready.items.map((i) => (
              <li key={i.label} className={`flex items-center gap-2 text-[13px] ${i.done ? "text-green-800" : "text-text-muted"}`}>
                {i.done ? <CheckCircle2 size={15} className="text-green-700" aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />} {i.label}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-text-muted">Publishing freezes the questions, schedules the challenge, and notifies students.</p>
        </section>
      )}

      <div role="tablist" aria-label="Challenge sections" className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-semibold ${tab === t.id ? "bg-white text-green-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "details" && <ChallengeFormPanel key={`${c.id}-${c.status}`} initial={c} onSaved={reload} />}
        {tab === "questions" && <QuestionsPanel challenge={c} onChanged={reload} />}
        {tab === "participants" && !isDraft && <ParticipantsPanel challengeId={id} />}
        {tab === "results" && !isDraft && <AnalyticsPanel challengeId={id} />}
      </div>
    </div>
  );
}
