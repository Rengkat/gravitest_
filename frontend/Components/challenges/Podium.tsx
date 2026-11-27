import type { LeaderboardRow } from "@/lib/api/challenges";
import { MEDALS } from "@/lib/challenges/helpers";

const HEIGHT: Record<number, string> = { 1: "h-28", 2: "h-20", 3: "h-14" };
const TONE: Record<number, string> = { 1: "from-amber-300 to-yellow-400", 2: "from-slate-200 to-slate-300", 3: "from-orange-300 to-amber-400" };

/** The top three, 2nd – 1st – 3rd, like a real podium. */
export default function Podium({ entries }: { entries: LeaderboardRow[] }) {
  const top = [2, 1, 3].map((r) => entries.find((e) => e.rank === r)).filter(Boolean) as LeaderboardRow[];
  if (top.length === 0) return null;
  return (
    <div role="group" aria-label="Podium" className="flex items-end justify-center gap-3 pt-4">
      {top.map((e) => (
        <div key={e.rank} className="flex w-24 flex-col items-center text-center sm:w-28">
          <span className="text-3xl" aria-hidden="true">{MEDALS[e.rank]}</span>
          <span className="mt-1 w-full truncate text-[13px] font-semibold text-gray-900">{e.name}</span>
          <span className="text-[12px] tabular-nums text-gray-500">{e.score} pts</span>
          <div className={`mt-2 flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b ${TONE[e.rank]} ${HEIGHT[e.rank]}`}>
            <span className="mt-2 text-xl font-black text-white/90">{e.rank}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
