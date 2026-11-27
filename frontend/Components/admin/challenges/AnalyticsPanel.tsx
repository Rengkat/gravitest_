"use client";

import { useQuery } from "@tanstack/react-query";
import { getAnalytics } from "@/lib/api/challengesAdmin";
import { formatDurationSec } from "@/lib/challenges/helpers";
import { CARD, CARD_STYLE } from "./ui";

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 text-center">
      <p className="text-2xl font-extrabold tabular-nums text-green-900">{value}</p>
      <p className="text-[12px] text-text-muted">{label}</p>
    </div>
  );
}

export default function AnalyticsPanel({ challengeId }: { challengeId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "challenge-analytics", challengeId], queryFn: () => getAnalytics(challengeId) });
  if (isLoading || !data) return <p className="py-10 text-center text-[13px] text-text-muted">Loading results…</p>;
  const peak = Math.max(1, ...data.scoreDistribution.map((b) => b.count));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Joined" value={data.participants} />
        <Kpi label="Finished" value={`${data.submitted} (${data.completionRate}%)`} />
        <Kpi label={`Average score (of ${data.maxScore})`} value={data.averageScore} />
        <Kpi label="Average time" value={formatDurationSec(data.averageTimeSec)} />
      </div>

      <section className={CARD} style={CARD_STYLE} aria-label="Score distribution">
        <h3 className="mb-4 font-serif text-lg text-green-900">How students scored</h3>
        <div className="flex h-40 items-end gap-2">
          {data.scoreDistribution.map((b) => (
            <div key={b.from} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[11px] tabular-nums text-text-muted">{b.count}</span>
              <div className="w-full rounded-t-md bg-gradient-to-t from-green-700 to-green-400" style={{ height: `${(b.count / peak) * 100}%`, minHeight: b.count ? 4 : 0 }} role="img" aria-label={`${b.from}–${b.to}% of the maximum: ${b.count} students`} />
              <span className="text-[10.5px] text-text-muted">{b.from}%</span>
            </div>
          ))}
        </div>
      </section>

      <section className={CARD} style={CARD_STYLE} aria-label="Hardest questions">
        <h3 className="mb-1 font-serif text-lg text-green-900">Hardest questions first</h3>
        <p className="mb-4 text-[12px] text-text-muted">Low &quot;got it right&quot; with one wrong option picked a lot is a sign of a tricky or faulty question.</p>
        <ul className="space-y-2.5">
          {data.questions.map((q) => (
            <li key={q.id} className="rounded-xl border border-gray-100 p-3">
              <p className="mb-1.5 line-clamp-2 text-[13px] text-green-900"><span className="mr-1.5 font-bold">Q{q.position}</span>{q.questionText}</p>
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-600" style={{ width: `${q.correctPct}%` }} /></div>
                <span className="w-24 text-right text-[12px] tabular-nums text-green-900">{q.correctPct}% correct</span>
              </div>
              <p className="mt-1 text-[11.5px] text-text-muted">
                Right answer {q.correctLabel} · picks: {Object.entries(q.optionPicks).sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}:${n}`).join("  ") || "none"} · {q.answeredPct}% answered
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
