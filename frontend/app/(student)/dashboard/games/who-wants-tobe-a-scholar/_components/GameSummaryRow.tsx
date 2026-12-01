import Link from "next/link";
import { Crown, Flag, Hourglass, XCircle, ChevronRight } from "lucide-react";
import type { ScholarGameSummary } from "@/lib/api/games";
import { endReasonCopy, fmtDate, fmtNaira } from "../_lib/format";
import { subjectDisplayName } from "../_lib/icons";

const TONE = {
  win: { wrap: "bg-green-50 text-green-700", chip: "bg-green-50 text-green-700 border-green-200" },
  ok: { wrap: "bg-amber-50 text-amber-700", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  lose: { wrap: "bg-gray-100 text-gray-500", chip: "bg-gray-50 text-gray-600 border-gray-200" },
} as const;

function ReasonIcon({ reason, status }: { reason: string | null; status: string }) {
  const size = 16;
  if (reason === "jackpot" || status === "won") return <Crown size={size} />;
  if (reason === "walked_away" || status === "quit") return <Flag size={size} />;
  if (reason === "timeout") return <Hourglass size={size} />;
  return <XCircle size={size} />;
}

/** One finished game: what you played, how it ended, what you took home. */
export function GameSummaryRow({ game, compact = false }: { game: ScholarGameSummary; compact?: boolean }) {
  const reason = endReasonCopy(game.endReason, game.status);
  const tone = TONE[reason.tone];
  return (
    <Link
      href={`/dashboard/games/who-wants-tobe-a-scholar/history/${game.id}`}
      className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-all no-underline">
      <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tone.wrap}`}>
        <ReasonIcon reason={game.endReason} status={game.status} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-green-900 truncate">
          {subjectDisplayName(game.subject)}
          <span className="font-normal text-gray-400"> · {fmtDate(game.playedAt)}</span>
        </p>
        <p className="text-[11px] text-gray-500 truncate">
          <span className={`inline-block px-1.5 py-px rounded border mr-1.5 ${tone.chip}`}>{reason.label}</span>
          {game.correctCount}/{game.questionsTotal} correct
          {!compact && game.lifelinesUsed.length > 0 ? ` · ${game.lifelinesUsed.length} lifeline${game.lifelinesUsed.length === 1 ? "" : "s"}` : ""}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[13px] font-bold text-gray-800">{fmtNaira(game.prizeWon)}</p>
        <p className="text-[11px] text-gray-400">+{game.xpEarned} XP</p>
      </div>
      <ChevronRight size={14} className="text-gray-300 shrink-0" />
    </Link>
  );
}
