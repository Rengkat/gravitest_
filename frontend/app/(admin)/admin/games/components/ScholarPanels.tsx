"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, X } from "lucide-react";
import * as adminApi from "@/lib/api/admin-scholar";
import { extractErrorMessage } from "@/lib/api/client";

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">{title}</h2>
          <p className="text-[12px] text-text-muted">Who Wants to Be a Scholar?</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  );
}

function Loading() {
  return (
    <div className="p-10 flex items-center justify-center gap-2 text-gray-400 text-[13px]">
      <Loader2 size={16} className="animate-spin" /> Loading…
    </div>
  );
}

function ErrorBox({ text }: { text: string }) {
  return (
    <div className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2">
      <AlertTriangle size={16} /> {text}
    </div>
  );
}

// This game has no question set of its own: it draws from the main question
// bank, so this view shows what the bank can currently supply.
export function ScholarQuestionsPanel({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<adminApi.ScholarSubjectAvailability[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.getScholarSubjectAvailability().then(setRows).catch((e) => setError(extractErrorMessage(e)));
  }, []);

  return (
    <Shell title="Questions & Subjects" onClose={onClose}>
      {error ? (
        <ErrorBox text={error} />
      ) : !rows ? (
        <Loading />
      ) : (
        <div className="p-6">
          <p className="text-[13px] text-gray-600 mb-4">
            The game uses the main question bank: active multiple-choice questions that have an answer key and at least two options.
            Add or edit questions in{" "}
            <Link href="/admin/questions" className="text-green-700 font-semibold">
              Questions
            </Link>
            ; change which subjects are offered in this game&apos;s Settings.
          </p>
          {rows.length === 0 ? (
            <p className="text-[13px] text-gray-400">No playable multiple-choice questions yet.</p>
          ) : (
            <div className="rounded-xl border border-gray-100 overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-gray-50 text-[11px] text-text-muted text-left">
                    <th className="px-3 py-2 font-semibold">Subject</th>
                    <th className="px-3 py-2 font-semibold text-right">Easy</th>
                    <th className="px-3 py-2 font-semibold text-right">Medium</th>
                    <th className="px-3 py-2 font-semibold text-right">Hard</th>
                    <th className="px-3 py-2 font-semibold text-right">Total</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map((r) => (
                    <tr key={r.subject}>
                      <td className="px-3 py-2 capitalize text-green-900">{r.subject.replace(/_/g, " ")}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.easy}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.medium}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.hard}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{r.total}</td>
                      <td className="px-3 py-2">
                        {!r.enabled ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Switched off</span>
                        ) : r.playable ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-green-50 text-green-700">Live</span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                            {r.total < r.needed ? `Needs ${r.needed - r.total} more` : "Needs a better difficulty mix"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Shell>
  );
}

export function ScholarAnalyticsPanel({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<adminApi.ScholarAdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.getScholarOverview().then(setData).catch((e) => setError(extractErrorMessage(e)));
  }, []);

  const cards = data
    ? [
        { label: "Games finished", value: data.games.toLocaleString() },
        { label: "Players", value: data.players.toLocaleString() },
        { label: "Jackpots won", value: data.jackpots.toLocaleString() },
        { label: "Average prize", value: "\u20A6" + data.avgPrize.toLocaleString("en-NG") },
        { label: "Average correct", value: data.avgCorrect },
      ]
    : [];

  return (
    <Shell title="Analytics" onClose={onClose}>
      {error ? (
        <ErrorBox text={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <div className="p-6">
          <p className="text-[12px] text-text-muted mb-4">Finished games over the last {data.windowDays} days.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {cards.map((c) => (
              <div key={c.label} className="p-4 rounded-2xl border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                <p className="text-xl font-bold text-green-900">{c.value}</p>
                <p className="text-[11px] text-gray-400">{c.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Shell>
  );
}
