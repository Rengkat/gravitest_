"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, Brain, Gamepad2, Loader2, MapPin, Puzzle, RefreshCw, Search, Settings, Trophy, Users, AlertTriangle } from "lucide-react";
import * as adminGames from "@/lib/api/admin-games";
import { extractErrorMessage } from "@/lib/api/client";
import { MiniStatCard } from "./components/Primitives";
import { ScholarSettingsPanel } from "./components/ScholarSettingsPanel";
import { ScholarAnalyticsPanel, ScholarQuestionsPanel } from "./components/ScholarPanels";
import { KoiSettingsPanel } from "./components/KoiSettingsPanel";
import { KoiAnalyticsPanel, KoiContentPanel } from "./components/KoiContentPanel";

type View = "overview" | "content" | "settings" | "analytics";

// Everything on this page comes from the database via /admin/games/overview: names, descriptions,
// status, plays, scores, content counts and the 7-day activity bars. (It used to be sample data.)
const CATEGORY_STYLE: Record<string, { accent: string; soft: string; chip: string }> = {
  Trivia: { accent: "#f59e0b", soft: "#fef3c7", chip: "bg-amber-100 text-amber-700" },
  Puzzle: { accent: "#8b5cf6", soft: "#ede9fe", chip: "bg-violet-100 text-violet-700" },
  Adventure: { accent: "#10b981", soft: "#d1fae5", chip: "bg-emerald-100 text-emerald-700" },
};
const FALLBACK_STYLE = { accent: "#6b7280", soft: "#f3f4f6", chip: "bg-gray-100 text-gray-600" };
const ICONS: Record<string, React.ComponentType<{ size?: number }>> = { scholar: Trophy, "word-connect": Puzzle, karmen: MapPin };

export default function AdminGamesPage() {
  const [games, setGames] = useState<adminGames.AdminGameCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<{ slug: string; view: View } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setGames(await adminGames.getAdminGamesOverview());
    } catch (e) {
      setError(extractErrorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      (games ?? []).filter(
        (g) =>
          (!search || `${g.name} ${g.description}`.toLowerCase().includes(search.toLowerCase())) &&
          (!category || g.category === category) &&
          (!status || g.status === status),
      ),
    [games, search, category, status],
  );
  const categories = useMemo(() => [...new Set((games ?? []).map((g) => g.category))], [games]);

  const totals = useMemo(() => {
    const g = games ?? [];
    return {
      games: g.length,
      live: g.filter((x) => x.status === "active").length,
      plays: g.reduce((n, x) => n + x.stats.plays, 0),
      content: g.reduce((n, x) => n + x.stats.content, 0),
    };
  }, [games]);

  const close = () => {
    setOpen(null);
    void load(); // settings/content changes show up in the cards straight away
  };
  const selected = open ? games?.find((g) => g.slug === open.slug) : null;

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-8 flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-3xl text-green-900 mb-2">Game Management</h1>
          <p className="text-text-muted">Real numbers from your players, and the controls that shape each game.</p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-[13px] font-medium text-text-muted">
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {selected && open && open.view !== "overview" ? (
        <>
          <button onClick={close} className="text-[13px] font-semibold text-green-700 mb-4">
            ← Back to all games
          </button>
          {selected.slug === "scholar" && (
            <>
              {open.view === "settings" && <ScholarSettingsPanel onClose={close} />}
              {open.view === "analytics" && <ScholarAnalyticsPanel onClose={close} />}
              {open.view === "content" && <ScholarQuestionsPanel onClose={close} />}
            </>
          )}
          {selected.slug === "karmen" && (
            <>
              {open.view === "settings" && <KoiSettingsPanel onClose={close} />}
              {open.view === "analytics" && <KoiAnalyticsPanel onClose={close} />}
              {open.view === "content" && <KoiContentPanel onClose={close} />}
            </>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <MiniStatCard icon={Gamepad2} label="Games" value={totals.games} color="#2e8b57" />
            <MiniStatCard icon={Activity} label="Live now" value={totals.live} color="#10b981" />
            <MiniStatCard icon={Users} label="Games played" value={totals.plays.toLocaleString()} color="#3b82f6" />
            <MiniStatCard icon={Brain} label="Items in content banks" value={totals.content.toLocaleString()} color="#8b5cf6" />
          </div>

          <div className="bg-white rounded-2xl border p-4 mb-6" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
            <div className="flex flex-col md:flex-row gap-3">
              <div className="flex-1 relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  placeholder="Search games…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 rounded-xl border border-gray-200 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30"
                />
              </div>
              <select title="category" value={category} onChange={(e) => setCategory(e.target.value)} className="px-4 py-3 rounded-xl border border-gray-200 text-[14px]">
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select title="status" value={status} onChange={(e) => setStatus(e.target.value)} className="px-4 py-3 rounded-xl border border-gray-200 text-[14px]">
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="maintenance">Paused</option>
              </select>
            </div>
          </div>

          {error ? (
            <div className="p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2">
              <AlertTriangle size={16} /> {error}
            </div>
          ) : !games ? (
            <div className="py-16 flex items-center justify-center gap-2 text-gray-400 text-[13px]">
              <Loader2 size={16} className="animate-spin" /> Loading games…
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-gray-400">No games match.</p>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map((g) => (
                <GameOverviewCard key={g.slug} game={g} onOpen={(view) => setOpen({ slug: g.slug, view })} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ActionButton({ view, label, icon: I, enabled, onOpen }: { view: View; label: string; icon: React.ComponentType<{ size?: number }>; enabled: boolean; onOpen: (v: View) => void }) {
  return (
    <button
      disabled={!enabled}
      title={enabled ? undefined : "Not manageable from here yet"}
      onClick={() => onOpen(view)}
      className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[12px] font-semibold border transition-all ${
        enabled ? (view === "analytics" ? "bg-green-800 text-white border-green-800 hover:bg-green-700" : "border-gray-200 text-gray-700 hover:bg-gray-50") : "border-gray-100 text-gray-300 cursor-not-allowed"
      }`}>
      <I size={14} /> {label}
    </button>
  );
}

function GameOverviewCard({ game: g, onOpen }: { game: adminGames.AdminGameCard; onOpen: (v: View) => void }) {
  const style = CATEGORY_STYLE[g.category] ?? FALLBACK_STYLE;
  const Icon = ICONS[g.slug] ?? Gamepad2;
  const max = Math.max(1, ...g.activity);
  const stats = [
    { label: "Plays", value: g.stats.plays.toLocaleString() },
    { label: "Avg score", value: g.stats.avgScore.toLocaleString() },
    { label: g.contentLabel, value: g.stats.content.toLocaleString() },
    { label: "Win rate", value: `${g.stats.winRate}%` },
  ];
  return (
    <div className="bg-white rounded-3xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div style={{ height: 5, background: style.accent }} />
      <div className="p-5">
        <div className="flex items-start gap-3 mb-4">
          <span className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: style.soft, color: style.accent }}>
            <Icon size={22} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-serif text-[16px] leading-tight text-green-900">{g.name}</h3>
            <p className="text-[12px] text-gray-500 line-clamp-2 mt-0.5">{g.description}</p>
          </div>
          <div className="flex flex-col gap-1 items-end shrink-0">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${style.chip}`}>{g.category}</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${g.status === "active" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              {g.status === "active" ? "Active" : "Paused"}
            </span>
          </div>
        </div>

        {!g.ready && g.status === "active" && (
          <p className="mb-3 text-[11px] px-3 py-2 rounded-lg bg-amber-50 text-amber-800">Not ready to play: not enough {g.contentLabel.toLowerCase()} yet.</p>
        )}

        <div className="grid grid-cols-4 gap-2 py-3 border-y border-gray-100 text-center">
          {stats.map((s) => (
            <div key={s.label}>
              <p className="text-[15px] font-bold text-green-900">{s.value}</p>
              <p className="text-[10px] uppercase tracking-wide text-gray-400">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="flex items-end gap-1.5 h-12 my-4" title="Games finished per day, last 7 days">
          {g.activity.map((n, i) => (
            <div
              key={i}
              className="flex-1 rounded-md"
              style={{ height: `${Math.max(12, (n / max) * 100)}%`, background: style.accent, opacity: i === g.activity.length - 1 ? 1 : 0.35 }}
              title={`${n} game${n === 1 ? "" : "s"}`}
            />
          ))}
        </div>

        <div className="flex gap-2">
          <ActionButton view="content" label={g.contentLabel} icon={Brain} enabled={g.panels.content} onOpen={onOpen} />
          <ActionButton view="settings" label="Settings" icon={Settings} enabled={g.panels.settings} onOpen={onOpen} />
          <ActionButton view="analytics" label="Stats" icon={BarChart3} enabled={g.panels.analytics} onOpen={onOpen} />
        </div>
      </div>
    </div>
  );
}
