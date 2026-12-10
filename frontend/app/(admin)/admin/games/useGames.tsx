"use client";

import { useState, useMemo, useCallback } from "react";
import type { Game, GameSlug, GameFilters, ViewMode } from "./types";
import { GAME_CATALOG } from "./constants";
import { useAdminGamesOverview } from "@/lib/hooks/useAdminWordConnect";

// Server game ids → the slugs the admin UI uses.
const SLUG_BY_ID: Record<string, GameSlug> = {
  "who-wants-to-be-scholar": "scholar",
  "where-is-madam-karmen": "madam-karmen",
  "word-connect": "word-connect",
  "algebra-heist": "algebra-heist",
};

export function useGames() {
  const overview = useAdminGamesOverview();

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
      if (!row) return base;
      return {
        ...base,
        status: row.status,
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
  }, [overview.data]);

  const selectedGame = useMemo(
    () => games.find((g) => g.slug === selectedSlug) ?? null,
    [games, selectedSlug],
  );

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (filters.search && !g.name.toLowerCase().includes(filters.search.toLowerCase())) return false;
      if (filters.category && g.category !== filters.category) return false;
      if (filters.status && g.status !== filters.status) return false;
      return true;
    });
  }, [games, filters]);

  const stats = useMemo(() => {
    const played = games.filter((g) => g.totalPlays > 0);
    const totalPlayed = played.reduce((s, g) => s + g.totalPlays, 0);
    return {
      totalGames: games.length,
      activeGames: games.filter((g) => g.status === "active" || g.status === "beta").length,
      totalPlays: games.reduce((s, g) => s + g.totalPlays, 0),
      totalQuestions: games.reduce((s, g) => s + g.questionsCount, 0),
      avgCompletion: totalPlayed
        ? Math.round(played.reduce((s, g) => s + g.completionRate * g.totalPlays, 0) / totalPlayed)
        : 0,
    };
  }, [games]);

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
    openGame,
    closeGame,
  };
}
