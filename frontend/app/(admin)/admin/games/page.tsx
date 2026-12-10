"use client";

import { useState } from "react";
import { Gamepad2, Search, RefreshCw, Users, Brain, Activity } from "lucide-react";
import { useGames } from "./useGames";
import { GameCard } from "./components/GameCard";
import { ScholarSettingsPanel } from "./components/ScholarSettingsPanel";
import { ScholarAnalyticsPanel, ScholarQuestionsPanel } from "./components/ScholarPanels";
import { WordConnectSettingsPanel } from "./components/WordConnectSettingsPanel";
import { WordConnectAnalyticsPanel } from "./components/WordConnectAnalyticsPanel";
import { WordConnectPuzzlesPanel } from "./components/WordConnectPuzzlesPanel";
import { KoiSettingsPanel } from "./components/KoiSettingsPanel";
import { KoiAnalyticsPanel, KoiContentPanel } from "./components/KoiContentPanel";
import { HeistSettingsPanel } from "./components/HeistSettingsPanel";
import { HeistContentPanel } from "./components/HeistContentPanel";
import { HeistAnalyticsPanel } from "./components/HeistAnalyticsPanel";
import { MiniStatCard } from "./components/Primitives";
import { CATEGORY_CONFIG, STATUS_CONFIG } from "./constants";
import type { GameCategory, GameStatus, ViewMode } from "./types";

export default function AdminGamesPage() {
  const {
    filteredGames,
    filters,
    setFilters,
    stats,
    isLoading,
    isError,
    refetch,
    selectedGame,
    viewMode,
    setViewMode,
    openGame,
    closeGame,
  } = useGames();

  const showDetail = !!selectedGame && viewMode !== "overview";
  const isWordConnect = selectedGame?.slug === "word-connect";

  return (
    <div className="max-w-7xl mx-auto">
      {/* ─── PAGE HEADER ─── */}
      <div className="mb-8">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="font-serif text-3xl text-green-900 mb-2">Game Management</h1>
            <p className="text-text-muted">
              Manage the four student games: content banks, rules and live stats.
            </p>
          </div>
        </div>
      </div>

      {/* ─── SUMMARY STATS ─── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        <MiniStatCard
          icon={Gamepad2}
          label="Total Games"
          value={stats.totalGames}
          color="#2e8b57"
        />
        <MiniStatCard
          icon={Activity}
          label="Active Games"
          value={stats.activeGames}
          color="#10b981"
        />
        <MiniStatCard
          icon={Users}
          label="Total Plays"
          value={stats.totalPlays.toLocaleString()}
          color="#3b82f6"
        />
        <MiniStatCard
          icon={Brain}
          label="Content Items"
          value={stats.totalQuestions.toLocaleString()}
          color="#8b5cf6"
        />
        <MiniStatCard
          icon={Activity}
          label="Avg Completion"
          value={`${stats.avgCompletion}%`}
          color="#ef4444"
        />
      </div>

      {/* ─── FILTERS ─── */}
      <div
        className="bg-white rounded-2xl border p-4 mb-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="text"
              placeholder="Search games…"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              className="w-full pl-12 pr-4 py-3 rounded-xl border border-gray-200 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30"
            />
          </div>
          <select
            title="category"
            value={filters.category}
            onChange={(e) =>
              setFilters({ ...filters, category: e.target.value as GameCategory | "" })
            }
            className="px-4 py-3 rounded-xl border border-gray-200 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30">
            <option value="">All Categories</option>
            {(Object.keys(CATEGORY_CONFIG) as GameCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_CONFIG[c].label}
              </option>
            ))}
          </select>
          <select
            title="status"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value as GameStatus | "" })}
            className="px-4 py-3 rounded-xl border border-gray-200 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30">
            <option value="">All Statuses</option>
            {(Object.keys(STATUS_CONFIG) as GameStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_CONFIG[s].label}
              </option>
            ))}
          </select>
          <button
            onClick={() => setFilters({ search: "", category: "", status: "" })}
            className="flex items-center gap-2 px-4 py-3 rounded-xl border border-gray-200 hover:bg-gray-50 transition text-[14px] font-medium text-text-muted">
            <RefreshCw size={16} /> Reset
          </button>
        </div>
      </div>

      {isError && (
        <div className="mb-6 flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          Couldn’t load live game stats — the numbers below may be incomplete.
          <button className="font-semibold underline" onClick={refetch}>
            Retry
          </button>
        </div>
      )}
      {isLoading && <div className="mb-6 text-[13px] text-text-muted">Loading live stats…</div>}

      {/* ─── MAIN LAYOUT ─── */}
      <div className={`${showDetail ? "grid grid-cols-1 lg:grid-cols-5 gap-6" : ""}`}>
        {/* Game grid */}
        <div className={showDetail ? "lg:col-span-2" : ""}>
          {filteredGames.length === 0 ? (
            <div className="text-center py-16 text-text-muted text-[14px]">
              No games match your filters.
            </div>
          ) : (
            <div
              className={`grid gap-4 ${showDetail ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"}`}>
              {filteredGames.map((game) => (
                <GameCard key={game.id} game={game} onOpen={openGame} />
              ))}
            </div>
          )}
        </div>

        {/* Detail panel */}
        {showDetail && selectedGame && (
          <div className="lg:col-span-3">
            {/* Every game is backed by the real API: settings, content bank and live stats. */}
            {selectedGame.slug === "scholar" ? (
              <>
                {viewMode === "settings" && <ScholarSettingsPanel onClose={closeGame} />}
                {viewMode === "analytics" && <ScholarAnalyticsPanel onClose={closeGame} />}
                {viewMode === "questions" && <ScholarQuestionsPanel onClose={closeGame} />}
              </>
            ) : selectedGame.slug === "madam-karmen" ? (
              <>
                {viewMode === "settings" && <KoiSettingsPanel onClose={closeGame} />}
                {viewMode === "analytics" && <KoiAnalyticsPanel onClose={closeGame} />}
                {viewMode === "questions" && <KoiContentPanel onClose={closeGame} />}
              </>
            ) : isWordConnect ? (
              <>
                {viewMode === "settings" && <WordConnectSettingsPanel onClose={closeGame} />}
                {viewMode === "analytics" && <WordConnectAnalyticsPanel onClose={closeGame} />}
                {viewMode === "questions" && <WordConnectPuzzlesPanel onClose={closeGame} />}
              </>
            ) : (
              <>
                {viewMode === "settings" && <HeistSettingsPanel onClose={closeGame} />}
                {viewMode === "analytics" && <HeistAnalyticsPanel onClose={closeGame} />}
                {viewMode === "questions" && <HeistContentPanel onClose={closeGame} />}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
