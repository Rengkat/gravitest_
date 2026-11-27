"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Trophy } from "lucide-react";
import { listAdminChallenges } from "@/lib/api/challengesAdmin";
import { StatusBadge, INPUT, CARD_STYLE } from "@/Components/admin/challenges/ui";
import { examLabel } from "@/lib/constants/exam-types";
import { CADENCE_LABEL, formatNaira, prizePool } from "@/lib/challenges/helpers";

const FILTERS = [
  { id: "", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "scheduled", label: "Scheduled" },
  { id: "live", label: "Live" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Not scheduled");

export default function AdminChallengesPage() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "challenges", status, q, page],
    queryFn: () => listAdminChallenges({ status: status || undefined, q: q || undefined, page, limit: 20 }),
    placeholderData: (p) => p,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-sm">
          <Trophy size={20} className="text-white" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-2xl text-green-900">Challenges</h1>
          <p className="-mt-0.5 text-[13px] text-text-muted">Monthly, yearly or one-off competitions with prizes</p>
        </div>
        <Link href="/admin/challenges/new" className="inline-flex items-center gap-2 rounded-xl bg-green-800 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-green-700">
          <Plus size={15} aria-hidden="true" /> New challenge
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Filter by status" className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} role="tab" type="button" aria-selected={status === f.id} onClick={() => { setStatus(f.id); setPage(1); }} className={`shrink-0 rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold ${status === f.id ? "bg-white text-green-900 shadow-sm" : "text-gray-600"}`}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative ml-auto">
          <span className="sr-only">Search challenges</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by title" className={`${INPUT} w-60 pl-9`} />
        </label>
      </div>

      {isLoading ? (
        <p className="py-16 text-center text-[13px] text-text-muted">Loading…</p>
      ) : isError ? (
        <div role="alert" className="rounded-xl border border-red-100 bg-red-50 p-6 text-center text-sm text-red-700">
          Couldn&apos;t load challenges. <button type="button" onClick={() => refetch()} className="font-semibold underline">Try again</button>
        </div>
      ) : data && data.items.length > 0 ? (
        <ul className="space-y-3">
          {data.items.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/challenges/${c.id}`} data-testid="admin-challenge-row" className="flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-5 transition hover:shadow-md" style={CARD_STYLE}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-[15px] font-semibold text-green-900">{c.title}</h2>
                    <StatusBadge status={c.status} />
                    {c.examType && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">{examLabel(c.examType)}</span>}
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">{CADENCE_LABEL[c.cadence] ?? c.cadence}</span>
                    {c.recurrence !== "none" && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] text-sky-700">repeats {c.recurrence}</span>}
                  </div>
                  <p className="mt-1 text-[12px] text-text-muted">{when(c.startsAt)} → {when(c.endsAt)}</p>
                </div>
                <dl className="flex gap-6 text-center text-[12px] text-text-muted">
                  <div><dd className="text-[15px] font-bold text-green-900">{c.questionCount}</dd><dt>questions</dt></div>
                  <div><dd className="text-[15px] font-bold text-green-900">{c.participantCount}</dd><dt>joined</dt></div>
                  <div><dd className="text-[15px] font-bold text-green-900">{prizePool(c.prizes) ? formatNaira(prizePool(c.prizes)) : "—"}</dd><dt>prize pool</dt></div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
          <Trophy size={26} className="mx-auto mb-3 text-gray-300" aria-hidden="true" />
          <p className="mb-4 text-[14px] text-text-muted">{status || q ? "No challenges match." : "No challenges yet. Create your first one!"}</p>
          {!status && !q && <Link href="/admin/challenges/new" className="rounded-xl bg-green-800 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-green-700">Create a challenge</Link>}
        </div>
      )}

      {data && data.total > data.limit && (
        <div className="flex items-center justify-center gap-3 text-[12.5px] text-text-muted">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Previous</button>
          <span>Page {page} of {Math.ceil(data.total / data.limit)}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page * data.limit >= data.total} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
}
