import type { PrizeTier } from "@/lib/api/challenges";
import { MEDALS, formatNaira, ordinal } from "@/lib/challenges/helpers";

const RING: Record<number, string> = {
  1: "border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50",
  2: "border-slate-300 bg-gradient-to-r from-slate-50 to-gray-50",
  3: "border-orange-300 bg-gradient-to-r from-orange-50 to-amber-50",
};

export default function PrizeLadder({ prizes, note, highlightRank }: { prizes: PrizeTier[]; note?: string | null; highlightRank?: number | null }) {
  if (!prizes.length) return null;
  return (
    <section aria-label="Prizes" className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="mb-3 text-[15px] font-bold text-gray-900">Prizes</h3>
      <ol className="space-y-2">
        {prizes.map((p) => (
          <li
            key={p.rank}
            aria-current={highlightRank === p.rank ? "true" : undefined}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${RING[p.rank] ?? "border-gray-200 bg-gray-50"} ${highlightRank === p.rank ? "ring-2 ring-green-600" : ""}`}>
            <span className="w-8 text-center text-2xl" aria-hidden="true">{MEDALS[p.rank] ?? `#${p.rank}`}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-gray-900">
                <span className="sr-only">{ordinal(p.rank)} place: </span>
                {p.title}
              </p>
              {p.description && <p className="text-[12.5px] text-gray-600">{p.description}</p>}
            </div>
            {p.amountNaira ? <span className="text-[13px] font-bold text-gray-800">{formatNaira(p.amountNaira)}</span> : null}
          </li>
        ))}
      </ol>
      {note && <p className="mt-3 whitespace-pre-line text-[12.5px] leading-relaxed text-gray-600">{note}</p>}
    </section>
  );
}
