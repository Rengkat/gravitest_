"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Search } from "lucide-react";
import { disqualifyEntry, listParticipants, setPrizeStatus, type Participant } from "@/lib/api/challengesAdmin";
import { extractErrorMessage } from "@/lib/api/client";
import { formatDurationSec, ordinal } from "@/lib/challenges/helpers";
import { CARD, CARD_STYLE, INPUT } from "./ui";

const STATUS_STYLE: Record<string, string> = {
  joined: "bg-gray-500/15 text-gray-500",
  in_progress: "bg-amber-500/15 text-amber-600",
  submitted: "bg-green-500/15 text-green-600",
  disqualified: "bg-red-500/15 text-red-500",
};

function Row({ p, challengeId, onChanged, onError }: { p: Participant; challengeId: string; onChanged: () => void; onError: (m: string) => void }) {
  const [note, setNote] = useState(p.prizeNote ?? "");
  const prize = useMutation({
    mutationFn: (status: "pending" | "paid" | "forfeited") => setPrizeStatus(challengeId, p.entryId, status, note),
    onSuccess: onChanged,
    onError: (e) => onError(extractErrorMessage(e)),
  });
  const dq = useMutation({
    mutationFn: (reason: string) => disqualifyEntry(challengeId, p.entryId, reason),
    onSuccess: onChanged,
    onError: (e) => onError(extractErrorMessage(e)),
  });

  const askDisqualify = () => {
    const reason = window.prompt(`Why is ${p.name} being disqualified? (the student will see this)`);
    if (reason && reason.trim().length >= 3) dq.mutate(reason.trim());
  };

  return (
    <li className="rounded-xl border border-gray-100 p-4" data-testid="participant-row">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-9 text-center text-[15px] font-bold text-green-900">{p.rank ? `#${p.rank}` : "—"}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-green-900">{p.name}</p>
          <p className="truncate text-[11.5px] text-text-muted">{[p.email, p.phone].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATUS_STYLE[p.status] ?? STATUS_STYLE.joined}`}>{p.status.replace("_", " ")}</span>
        <span className="w-16 text-right text-[15px] font-bold tabular-nums text-green-900">{p.status === "submitted" ? p.score : "—"}</span>
        <span className="w-16 text-right text-[12px] tabular-nums text-text-muted">{formatDurationSec(p.timeTakenSec)}</span>
        {p.focusLost > 0 && (
          <span title="Times the student left the attempt screen" className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.focusLost >= 5 ? "bg-red-500/15 text-red-500" : "bg-amber-500/15 text-amber-600"}`}>
            <AlertTriangle size={11} aria-hidden="true" /> left {p.focusLost}×
          </span>
        )}
        {p.status !== "disqualified" && p.status !== "joined" && (
          <button type="button" onClick={askDisqualify} disabled={dq.isPending} className="rounded-lg border border-red-100 px-3 py-1.5 text-[12px] text-red-600 hover:bg-red-50">Disqualify</button>
        )}
      </div>

      {p.status === "submitted" && (
        <p className="mt-1.5 pl-12 text-[11.5px] text-text-muted">{p.correct} right · {p.wrong} wrong · {p.unanswered} skipped</p>
      )}
      {p.disqualifyReason && <p className="mt-1.5 pl-12 text-[12px] text-red-600">Disqualified: {p.disqualifyReason}</p>}

      {p.prizeRank && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 pl-4">
          <span className="text-[12.5px] font-bold text-amber-600">🏆 {ordinal(p.prizeRank)} prize</span>
          <span className="text-[12px] text-green-900">Contact: {p.claimContact ?? <em className="opacity-70">not provided yet</em>}</span>
          <input aria-label={`Payout note for ${p.name}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Payout note (e.g. bank transfer ref)" className="min-w-[180px] flex-1 rounded-lg border border-amber-500/30 bg-white px-2.5 py-1.5 text-[12.5px]" />
          <select aria-label={`Prize status for ${p.name}`} value={p.prizeStatus === "none" ? "pending" : p.prizeStatus} onChange={(e) => prize.mutate(e.target.value as "pending" | "paid" | "forfeited")} disabled={prize.isPending} className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[12.5px]">
            <option value="pending">Pending payout</option>
            <option value="paid">Paid</option>
            <option value="forfeited">Forfeited</option>
          </select>
        </div>
      )}
    </li>
  );
}

export default function ParticipantsPanel({ challengeId }: { challengeId: string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "challenge-participants", challengeId, search, page],
    queryFn: () => listParticipants(challengeId, { search: search || undefined, page, limit: 25 }),
    placeholderData: (p) => p,
  });
  const changed = () => {
    setError(null);
    void qc.invalidateQueries({ queryKey: ["admin", "challenge-participants", challengeId] });
    void qc.invalidateQueries({ queryKey: ["admin", "challenge", challengeId] });
  };

  return (
    <section className={CARD} style={CARD_STYLE} aria-label="Participants">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-serif text-lg text-green-900">Participants {data ? `(${data.total})` : ""}</h3>
        <label className="relative">
          <span className="sr-only">Search participants</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Name or email" className={`${INPUT} w-60 pl-9`} />
        </label>
      </div>
      {error && <div role="alert" className="mb-3 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-[13px] text-red-600">{error}</div>}
      {isLoading ? (
        <p className="py-10 text-center text-[13px] text-text-muted">Loading…</p>
      ) : data && data.items.length > 0 ? (
        <ul className="space-y-2.5">
          {data.items.map((p) => <Row key={p.entryId} p={p} challengeId={challengeId} onChanged={changed} onError={setError} />)}
        </ul>
      ) : (
        <p className="rounded-xl bg-cream px-4 py-10 text-center text-[13px] text-text-muted">Nobody has joined yet.</p>
      )}
      {data && data.total > data.limit && (
        <div className="mt-4 flex items-center justify-center gap-3 text-[12.5px] text-text-muted">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Previous</button>
          <span>Page {page} of {Math.ceil(data.total / data.limit)}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page * data.limit >= data.total} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Next</button>
        </div>
      )}
    </section>
  );
}
