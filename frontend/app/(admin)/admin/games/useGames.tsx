"use client";

import { useState, useMemo, useCallback } from "react";
import type {
  Game,
  GameSettings,
  GameSlug,
  GameStatus,
  GameFilters,
  ViewMode,
} from "./types";
import { GAME_CATALOG } from "./constants";
import { useAdminGamesOverview } from "@/lib/hooks/useAdminWordConnect";

// Server game ids → the slugs the admin UI uses.
const SLUG_BY_ID: Record<string, GameSlug> = {
  "who-wants-to-be-scholar": "scholar",
  "where-is-madam-karmen": "madam-karmen",
  "word-connect": "word-connect",
  "nigerian-trail": "nigerian-trail",
  "zombie-logic": "zombie-logic",
  "algebra-heist": "algebra-heist",
};

export function useGames() {
  const overview = useAdminGamesOverview();

  // Edits for games whose settings aren't stored on the server yet. Word
  // Connect never goes through here — it saves to the API from its own panel.
  const [localSettings, setLocalSettings] = useState<Partial<Record<GameSlug, GameSettings>>>({});
  const [localStatus, setLocalStatus] = useState<Partial<Record<GameSlug, GameStatus>>>({});

  const [filters, setFilters] = useState<GameFilters>({ category: "", status: "", search: "" });
  const [selectedSlug, setSelectedSlug] = useState<GameSlug | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("overview");

  // ─── LIVE GAMES (catalogue identity + server numbers) ────────────────
  const games = useMemo<Game[]>(() => {
    const rows = new Map(
      (overview.data ?? []).flatMap((r) => {
        const slug = SLUG_BY_ID[r.id];
        return slug ? ([[slug, r]] as const) : [];
      }),
    );
    return GAME_CATALOG.map((base) => {
      const row = rows.get(base.slug);
      const settings = localSettings[base.slug] ?? base.settings;
      if (!row) {
        return { ...base, settings, status: localStatus[base.slug] ?? base.status };
      }
      return {
        ...base,
        settings,
        status: row.tracked ? row.status : (localStatus[base.slug] ?? row.status),
        tracked: row.tracked,
        totalPlays: row.totalPlays,
        avgScore: row.avgScore,
        avgTime: row.avgSessionSeconds,
        questionsCount: row.contentCount ?? 0,
        completionRate: row.completionRate,
        weeklyTrend: row.weeklyPlays,
        lastUpdated: row.lastPlayedAt ? row.lastPlayedAt.slice(0, 10) : "—",
      };
    });
  }, [overview.data, localSettings, localStatus]);

  const selectedGame = useMemo(
    () => games.find((g) => g.slug === selectedSlug) ?? null,
    [games, selectedSlug],
  );

  // ─── FILTERED GAMES ──────────────────────────────────────
  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (filters.search && !g.name.toLowerCase().includes(filters.search.toLowerCase()))
        return false;
      if (filters.category && g.category !== filters.category) return false;
      if (filters.status && g.status !== filters.status) return false;
      return true;
    });
  }, [games, filters]);

  // ─── AGGREGATE STATS (only games that actually report to the server) ──
  const stats = useMemo(() => {
    const tracked = games.filter((g) => g.tracked);
    const played = tracked.filter((g) => g.totalPlays > 0);
    const weighted = (pick: (g: Game) => number) =>
      played.length
        ? Math.round(
            played.reduce((s, g) => s + pick(g) * g.totalPlays, 0) /
              played.reduce((s, g) => s + g.totalPlays, 0),
          )
        : 0;
    return {
      totalGames: games.length,
      activeGames: games.filter((g) => g.status === "active").length,
      totalPlays: games.reduce((s, g) => s + g.totalPlays, 0),
      totalQuestions: games.reduce((s, g) => s + g.questionsCount, 0),
      avgCompletion: weighted((g) => g.completionRate),
      trackedGames: tracked.length,
    };
  }, [games]);

  // ─── HANDLERS ────────────────────────────────────────────
  const saveSettings = useCallback((gameId: string, settings: GameSettings) => {
    const slug = GAME_CATALOG.find((g) => g.id === gameId)?.slug;
    if (slug) setLocalSettings((prev) => ({ ...prev, [slug]: settings }));
  }, []);

  const updateGameStatus = useCallback((gameId: string, status: GameStatus) => {
    const slug = GAME_CATALOG.find((g) => g.id === gameId)?.slug;
    if (slug) setLocalStatus((prev) => ({ ...prev, [slug]: status }));
  }, []);

  const openGame = useCallback((game: Game, mode: ViewMode = "overview") => {
    setSelectedSlug(game.slug);
    setViewMode(mode);
  }, []);

  const closeGame = useCallback(() => {
    setSelectedSlug(null);
    setViewMode("overview");
  }, []);

  return {
    games,
    filteredGames,
    filters,
    setFilters,
    stats,
    isLoading: overview.isLoading,
    isError: overview.isError,
    refetch: () => void overview.refetch(),
    selectedGame,
    viewMode,
    setViewMode,
    saveSettings,
    updateGameStatus,
    openGame,
    closeGame,
  };
}
