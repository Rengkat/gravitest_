"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, Play, RotateCcw, Shield, Trophy } from "lucide-react";
import type { HeistClass } from "@/lib/api/games";
import { useActiveHeist, useHeistConfig, useHeistStats } from "@/lib/hooks/useHeist";

const BASE = "/dashboard/games/algebra-heist";
const DIFF_COLOR: Record<string, string> = { Easy: "#2ecc71", Medium: "#f5c842", Hard: "#f39c12", Expert: "#e74c3c" };

// Everything here comes from the admin's settings (title, rooms, timers, rules) and the equation
// bank (which classes can be played); the player's own stats come from their account.
export default function AlgebraHeistLanding() {
  const router = useRouter();
  const { data: config, isError } = useHeistConfig();
  const { data: stats } = useHeistStats();
  const { data: active } = useActiveHeist();

  const paused = config && config.status !== "active" && config.status !== "beta";
  const rules = config
    ? [
        `A monster is chasing Biodun through ${config.roomCount} rooms. Each room has ${config.doorsPerRoom} doors, and every door is an equation.`,
        "Drag the algebra tiles into the step slots in the right order, or just tap a tile. A correct tile locks in instantly.",
        `You can slip once. Drop ${config.rules.maxWrongTiles} wrong tiles on the same door and the monster grabs Biodun. Each slip also costs ${config.rules.wrongTilePenaltySec}s.`,
        `Beat the door clock (${config.rules.roomTimes[0]}s in the first room, shorter as you climb). If it runs out ${config.rules.maxTimeouts} times, you're caught.`,
        `Stuck? ${config.rules.maxHints} hints per game reveal the next tile for ${config.rules.hintPenaltySec}s. Win by clearing all ${config.roomCount} rooms.`,
      ]
    : [];

  const start = (c: HeistClass) => router.push(`${BASE}/play?class=${c}&r=${Date.now()}`);

  return (
    <div className="hx-root">
      <div className="hx-page">
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div style={{ display: "inline-flex", gap: 8, alignItems: "center", padding: "6px 14px", borderRadius: 99, background: "rgba(245,200,66,.1)", border: "1px solid rgba(245,200,66,.3)", color: "var(--gold)", fontSize: 12, fontWeight: 800, marginBottom: 14 }}>
            <Shield size={13} /> Maths game{config?.status === "beta" ? " · Beta" : ""}
          </div>
          <div className="hx-display" style={{ fontSize: "3rem", lineHeight: 1 }} aria-hidden>🏴‍☠️</div>
          <h1 className="hx-display hx-gradient-text" style={{ fontSize: "clamp(2rem, 7vw, 3rem)", marginTop: 6 }}>{config?.title ?? "Algebra Heist"}</h1>
          <p style={{ color: "#8aa4c0", marginTop: 6, fontWeight: 700 }}>{config?.tagline}</p>
          {config?.player.firstName && <p style={{ color: "#566d90", fontSize: ".8rem", marginTop: 4 }}>Ready, {config.player.firstName}?</p>}
        </div>

        {isError && <div className="hx-panel" style={{ textAlign: "center", color: "#ffb4a8" }}>Couldn&apos;t load the game. Please refresh.</div>}
        {paused && (
          <div className="hx-panel" style={{ textAlign: "center", marginBottom: 16 }}>
            <p style={{ fontWeight: 800 }}>The heist is taking a short break.</p>
            <p style={{ color: "#8aa4c0", fontSize: ".85rem", marginTop: 4 }}>Please check back soon.</p>
          </div>
        )}

        {active && !paused && (
          <div className="hx-panel" style={{ marginBottom: 16, borderColor: "rgba(245,200,66,.5)", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <p className="hx-display" style={{ fontSize: "1.15rem", color: "var(--gold)" }}>Your heist is still running</p>
              <p style={{ color: "#8aa4c0", fontSize: ".8rem", marginTop: 2 }}>
                {active.classLevel} · Room {active.room} of {active.totalRooms} · {active.score} pts. The door clock keeps ticking, so jump back in.
              </p>
            </div>
            <Link href={`${BASE}/play`} className="hx-btn gold"><RotateCcw size={15} /> Resume</Link>
          </div>
        )}

        {config && !config.ready && !paused && (
          <div className="hx-panel" style={{ marginBottom: 16, textAlign: "center" }}>
            <p style={{ fontWeight: 800 }}>New equations are being added.</p>
            <p style={{ color: "#8aa4c0", fontSize: ".85rem", marginTop: 4 }}>{config.notReadyReason ?? "Check back soon."}</p>
          </div>
        )}

        <div className="hx-panel" style={{ marginBottom: 16 }}>
          <h2 className="hx-display" style={{ color: "var(--gold)", fontSize: "1.1rem", marginBottom: 12 }}>📖 How to play</h2>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
            {rules.map((r, i) => (
              <li key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--orange)", color: "#fff", fontWeight: 900, fontSize: ".75rem", display: "grid", placeItems: "center", flexShrink: 0, marginTop: 1 }}>{i + 1}</span>
                <span style={{ color: "#c4d4e8", fontSize: ".85rem", lineHeight: 1.55 }}>{r}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="hx-panel" style={{ marginBottom: 16 }}>
          <h2 className="hx-display" style={{ color: "var(--gold)", fontSize: "1.1rem", marginBottom: 4 }}>📚 Choose your class</h2>
          <p style={{ color: "#8aa4c0", fontSize: ".8rem", marginBottom: 12 }}>{active ? "Starting a new heist ends the one in progress." : "Pick the level that fits you. You can change it any time."}</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
            {(config?.classes ?? []).map((c) => (
              <button key={c.key} className="hx-classcard" disabled={!c.playable || !!paused} onClick={() => start(c.key)}>
                <div className="hx-display" style={{ fontSize: "1.5rem", color: "var(--gold)" }}>{c.label}</div>
                <div style={{ fontSize: ".78rem", color: "#c4d4e8", marginTop: 2, fontWeight: 700 }}>{c.description}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: ".68rem", fontWeight: 800 }}>
                  <span style={{ color: DIFF_COLOR[c.difficulty] }}>{c.difficulty}</span>
                  <span style={{ color: "#566d90" }}>{c.playable ? `${c.equations} equations` : "Coming soon"}</span>
                </div>
              </button>
            ))}
            {!config && !isError && Array.from({ length: 6 }, (_, i) => <div key={i} className="hx-classcard" style={{ height: 96, opacity: .4 }} />)}
          </div>
        </div>

        {stats && stats.gamesPlayed > 0 && (
          <div className="hx-panel" style={{ marginBottom: 16 }}>
            <h2 className="hx-display" style={{ color: "var(--gold)", fontSize: "1.1rem", marginBottom: 10 }}>Your record</h2>
            <div className="hx-stats" style={{ margin: 0, gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))" }}>
              <div className="hx-stat"><b>{stats.bestScore}</b><span>Best score</span></div>
              <div className="hx-stat"><b>{stats.gamesPlayed}</b><span>Played</span></div>
              <div className="hx-stat"><b>{stats.gamesWon}</b><span>Escaped</span></div>
              <div className="hx-stat"><b>{stats.bestStreak}</b><span>Best streak</span></div>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {config?.leaderboardEnabled !== false && <Link href={`${BASE}/leaderboard`} className="hx-btn ghost"><Trophy size={15} /> Leaderboard</Link>}
          <Link href={`${BASE}/history`} className="hx-btn ghost"><History size={15} /> My heists</Link>
          <Link href="/dashboard/games" className="hx-btn ghost"><Play size={15} /> All games</Link>
        </div>
      </div>
    </div>
  );
}
