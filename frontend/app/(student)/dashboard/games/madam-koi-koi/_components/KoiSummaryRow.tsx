import Link from "next/link";
import { Crown, Flag, XCircle, ChevronRight } from "lucide-react";
import type { KoiGameSummary } from "@/lib/api/games";

const BASE = "/dashboard/games/madam-koi-koi";

export function koiReason(reason: string | null, status: string): { label: string; tone: "win" | "ok" | "lose" } {
  switch (reason) {
    case "arrested":
      return { label: "Case closed", tone: "win" };
    case "walked_away":
      return { label: "Walked away", tone: "ok" };
    case "out_of_leads":
      return { label: "Out of leads", tone: "lose" };
    case "chase_failed":
      return { label: "She escaped", tone: "lose" };
    case "abandoned":
      return { label: "Left unfinished", tone: "lose" };
    default:
      return status === "won" ? { label: "Case closed", tone: "win" } : status === "quit" ? { label: "Walked away", tone: "ok" } : { label: "Case gone cold", tone: "lose" };
  }
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
export const fmtDuration = (sec: number) => {
  const m = Math.floor(sec / 60);
  return m ? `${m}m ${String(sec % 60).padStart(2, "0")}s` : `${sec}s`;
};

const TONE = {
  win: { wrap: "bg-green-50 text-green-700", chip: "bg-green-50 text-green-700 border-green-200" },
  ok: { wrap: "bg-amber-50 text-amber-700", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  lose: { wrap: "bg-gray-100 text-gray-500", chip: "bg-gray-50 text-gray-600 border-gray-200" },
} as const;

/** One finished investigation: how it ended and what you took from it. */
export function KoiSummaryRow({ game, compact = false }: { game: KoiGameSummary; compact?: boolean }) {
  const reason = koiReason(game.endReason, game.status);
  const tone = TONE[reason.tone];
  const Icon = reason.tone === "win" ? Crown : reason.tone === "ok" ? Flag : XCircle;
  return (
    <Link href={`${BASE}/history/${game.id}`} className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-all no-underline">
      <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tone.wrap}`}>
        <Icon size={16} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-green-900 truncate">
          {game.statesCracked}/{game.statesTotal} states
          <span className="font-normal text-gray-400"> · {fmtDate(game.playedAt)}</span>
        </p>
        <p className="text-[11px] text-gray-500 truncate">
          <span className={`inline-block px-1.5 py-px rounded border mr-1.5 ${tone.chip}`}>{reason.label}</span>
          {game.leadsLeft} lead{game.leadsLeft === 1 ? "" : "s"} left
          {!compact && game.achievements.length ? ` · ${game.achievements.length} badge${game.achievements.length === 1 ? "" : "s"}` : ""}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[13px] font-bold text-gray-800">{game.score.toLocaleString("en-NG")} pts</p>
        <p className="text-[11px] text-gray-400">+{game.xpEarned} XP</p>
      </div>
      <ChevronRight size={14} className="text-gray-300 shrink-0" />
    </Link>
  );
}
