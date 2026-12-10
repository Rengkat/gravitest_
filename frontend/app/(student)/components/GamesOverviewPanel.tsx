"use client";

import Link from "next/link";
import { Crown, DoorOpen, Gamepad2, Search, Type, type LucideIcon } from "lucide-react";
import KoiRecentGames from "./KoiRecentGames";
import { useMyGamesOverview, useWordConnectStats } from "@/lib/hooks/useWordConnect";
import ScholarRecentGames from "./ScholarRecentGames";

// Cross-game progress summary for the dashboard overview. Every number is
// read from the server (one call for all games; Word Connect adds a richer
// second line from its own stats). Adding a game = one entry here plus the
// matching source in the backend GamesStatsService.
interface GameMeta {
  id: string;
  href: string;
  icon: LucideIcon;
  accent: string;
  unit: string;
}

const GAMES: GameMeta[] = [
  {
    id: "who-wants-to-be-scholar",
    href: "/dashboard/games/who-wants-tobe-a-scholar",
    icon: Crown,
    accent: "text-gold",
    unit: "₦",
  },
  {
    id: "where-is-madam-karmen",
    href: "/dashboard/games/madam-koi-koi",
    icon: Search,
    accent: "text-amber-500",
    unit: "",
  },
  {
    id: "word-connect",
    href: "/dashboard/games/word-connect",
    icon: Type,
    accent: "text-sky-500",
    unit: "₦",
  },
  {
    id: "algebra-heist",
    href: "/dashboard/games/algebra-heist",
    icon: DoorOpen,
    accent: "text-lime-500",
    unit: "",
  },
];

export default function GamesOverviewPanel() {
  const overview = useMyGamesOverview();
  const wc = useWordConnectStats();

  const byId = new Map((overview.data ?? []).map((g) => [g.id, g]));
  const totalPlayed = (overview.data ?? []).reduce((sum, g) => sum + g.gamesPlayed, 0);

  return (
    <div className="p-6 rounded-2xl bg-white border border-cream-border">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-serif text-xl text-green-900 flex items-center gap-2">
          <Gamepad2 size={18} className="text-purple-600" />
          Game Progress
        </h2>
        <Link
          href="/dashboard/games"
          className="text-[12px] font-semibold text-green-600 hover:text-green-700">
          View All →
        </Link>
      </div>

      {overview.isLoading ? (
        <p className="text-[13px] text-gray-400">Loading…</p>
      ) : overview.isError ? (
        <p className="text-[13px] text-gray-500">
          Couldn&apos;t load your game stats.{" "}
          <button className="font-semibold text-green-700" onClick={() => void overview.refetch()}>
            Retry
          </button>
        </p>
      ) : totalPlayed === 0 ? (
        <p className="text-[13px] text-gray-500">
          You haven&apos;t played any games yet —{" "}
          <Link href="/dashboard/games" className="text-green-700 font-semibold">
            pick one and start earning XP
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-3">
          {GAMES.map((g) => {
            const s = byId.get(g.id);
            if (!s) return null;
            const Icon = g.icon;
            const isWc = g.id === "word-connect";
            return (
              <Link
                key={g.id}
                href={g.href}
                className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-all no-underline">
                <Icon size={18} className={g.accent} />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-green-900 truncate">{s.name}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {s.gamesPlayed} game{s.gamesPlayed === 1 ? "" : "s"} played
                    {isWc && wc.data && wc.data.wordsSolved > 0
                      ? ` · ${wc.data.wordsSolved.toLocaleString()} words solved`
                      : ""}
                    {isWc && wc.data?.bestSubject
                      ? ` · best at ${wc.data.bestSubject.icon} ${wc.data.bestSubject.subjectName}`
                      : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[13px] font-bold text-gray-800">
                    {g.unit}
                    {s.bestScore.toLocaleString("en-NG")}
                  </p>
                  <p className="text-[11px] text-gray-400">best</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* {!overview.isLoading && (byId.get("who-wants-to-be-scholar")?.gamesPlayed ?? 0) > 0 && (
        <ScholarRecentGames />
      )}
      {!overview.isLoading && (byId.get("where-is-madam-karmen")?.gamesPlayed ?? 0) > 0 && (
        <KoiRecentGames />
      )} */}
    </div>
  );
}
