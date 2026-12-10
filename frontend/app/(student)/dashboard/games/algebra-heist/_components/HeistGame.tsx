"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Lightbulb, LogOut, Trophy, Volume2, VolumeX } from "lucide-react";
import type { HeistClass, HeistEndSummary } from "@/lib/api/games";
import { useHeistConfig } from "@/lib/hooks/useHeist";
import { useHeistGame } from "../_lib/useHeistGame";
import { useHeistSound } from "../_lib/useHeistSound";
import { HeistScene, type HeistEnding } from "./HeistScene";

const BASE = "/dashboard/games/algebra-heist";
const CLASSES: HeistClass[] = ["JSS1", "JSS2", "JSS3", "SSS1", "SSS2", "SSS3"];
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtDur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

function endCopy(e: HeistEndSummary) {
  if (e.status === "won") return { emoji: "🏆", title: "Biodun escaped!", msg: "You cleared every room before the monster caught up." };
  if (e.endReason === "caught_wrong_tiles") return { emoji: "💀", title: "Caught!", msg: "Two wrong tiles on one door. The monster grabbed Biodun." };
  if (e.endReason === "caught_timeouts") return { emoji: "⏳", title: "Caught!", msg: "The clock ran out too many times. The monster got there first." };
  return { emoji: "🚶", title: "You walked away", msg: "Your progress up to here still counts." };
}

/** Remounts the game when "Play again" changes the `r` param, so a fresh game boots cleanly. */
export function HeistGame() {
  const params = useSearchParams();
  return <HeistGameInner key={`${params.get("class") ?? ""}-${params.get("r") ?? ""}`} />;
}

function HeistGameInner() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("class");
  const startClass = raw && (CLASSES as string[]).includes(raw) ? (raw as HeistClass) : null;

  const { data: config } = useHeistConfig();
  const { sound, enabled, unlocked, toggle } = useHeistSound(config?.soundDefaultOn ?? true);
  const g = useHeistGame(config, startClass);
  const { view, phase } = g;

  const [leaving, setLeaving] = useState(false);
  const [badSlot, setBadSlot] = useState<{ slot: number; id: number } | null>(null);
  const [drag, setDrag] = useState<{ tile: string; x: number; y: number; moved: boolean; over: number | null } | null>(null);
  const dragRef = useRef<{ tile: string; sx: number; sy: number; moved: boolean } | null>(null);

  // No class chosen and nothing to resume: back to the landing page.
  useEffect(() => {
    if (phase === "menu" && !g.error) router.replace(BASE);
  }, [phase, g.error, router]);

  useEffect(() => {
    if (g.fx?.kind !== "wrong" || g.fx.slot === undefined) return;
    setBadSlot({ slot: g.fx.slot, id: g.fx.id });
    const t = window.setTimeout(() => setBadSlot(null), 450);
    return () => window.clearTimeout(t);
  }, [g.fx]);

  // Keep the viewport still while a tile is dragged on touch screens.
  useEffect(() => {
    if (!drag?.moved) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, [drag?.moved]);

  const slotAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest("[data-slot]") as HTMLElement | null;
    return el ? Number(el.dataset.slot) : null;
  };

  const place = g.place;
  const firstEmpty = useCallback(() => (view ? view.slots.findIndex((s, i) => s == null && g.pending?.slot !== i) : -1), [view, g.pending]);

  const onTileDown = (e: React.PointerEvent, tile: string) => {
    if (g.busy || phase !== "playing" || e.button > 0) return;
    e.preventDefault();
    sound.unlock();
    sound.pickup();
    dragRef.current = { tile, sx: e.clientX, sy: e.clientY, moved: false };
    setDrag({ tile, x: e.clientX, y: e.clientY, moved: false, over: null });

    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.moved && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) > 8) d.moved = true;
      setDrag({ tile: d.tile, x: ev.clientX, y: ev.clientY, moved: d.moved, over: d.moved ? slotAt(ev.clientX, ev.clientY) : null });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d || ev.type === "pointercancel") return;
      if (d.moved) {
        const s = slotAt(ev.clientX, ev.clientY);
        if (s !== null) place(s, d.tile);
      } else {
        const s = firstEmpty();
        if (s >= 0) place(s, d.tile); // a plain tap fills the next step
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onTileKey = (e: React.KeyboardEvent, tile: string) => {
    if ((e.key === "Enter" || e.key === " ") && !g.busy) {
      e.preventDefault();
      const s = firstEmpty();
      if (s >= 0) place(s, tile);
    }
  };

  // ── non-playing states ──────────────────────────────────────
  if (phase === "boot" || (phase === "menu" && !g.error)) {
    return (
      <div className="hx-root" style={{ display: "grid", placeItems: "center" }}>
        <div style={{ textAlign: "center", color: "#8aa4c0" }}>
          <div className="hx-display" style={{ fontSize: "2.4rem" }}>🏴‍☠️</div>
          <p style={{ marginTop: 8, fontWeight: 800 }}>Cracking the vault…</p>
        </div>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="hx-root" style={{ display: "grid", placeItems: "center", padding: 16 }}>
        <div className="hx-card">
          <span className="hx-bigemoji">🚧</span>
          <h2 className="hx-display" style={{ fontSize: "1.5rem", marginBottom: 8 }}>Can&apos;t start the heist</h2>
          <p style={{ color: "#8aa4c0", fontSize: ".85rem", marginBottom: 18 }}>{g.error}</p>
          <Link href={BASE} className="hx-btn gold">← Back</Link>
        </div>
      </div>
    );
  }

  const ending: HeistEnding =
    phase === "ended" ? (g.end?.status === "won" ? "escaped" : g.end?.endReason.startsWith("caught") ? "caught" : null) : g.fx?.kind === "caught" ? "caught" : null;
  const low = g.secondsLeft <= 10;
  const playing = phase === "playing";
  const canPick = playing && view.canSwitchDoor && !g.busy;
  const nextSlot = firstEmpty();

  return (
    <div className="hx-root">
      <div className="hx-shell">
        {/* HUD */}
        <div className="hx-hud">
          <button className="hx-iconbtn" onClick={() => setLeaving(true)} aria-label="Leave the heist"><ArrowLeft size={14} /></button>
          <span className="hx-chip gold">📚 {view.classLevel}</span>
          <span className="hx-chip fire" title="Doors in a row with no mistakes">🔥 {view.streak}</span>
          <span className="hx-chip star">⭐ {view.score}</span>
          <button className="hx-iconbtn" onClick={toggle} aria-label={enabled ? "Mute sound" : "Turn sound on"} title={unlocked || !enabled ? undefined : "Tap anywhere to enable sound"}>
            {enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <div className={`hx-timer ${low ? "low" : ""}`} role="timer" aria-live="off">{mmss(g.secondsLeft)}</div>
        </div>
        <div className="hx-roombar">
          <div className="hx-roomtitle">{view.roomEmoji} Room {view.room} of {view.totalRooms} · {view.roomName}</div>
          <div className="hx-pips" aria-label={`${view.doors.filter((d) => d.state === "solved").length} of ${view.doors.length} doors open`}>
            {view.doors.map((d) => <i key={d.index} className={`hx-pip ${d.state === "solved" ? "done" : d.state === "active" ? "cur" : ""}`} />)}
          </div>
        </div>

        <HeistScene view={view} secondsLeft={g.secondsLeft} fx={g.fx} ending={ending} running={playing} />

        {/* Doors */}
        <div className="hx-doors">
          {view.doors.map((d) => {
            const pick = canPick && d.state === "open";
            return (
              <button
                key={d.index}
                className={`hx-door ${d.state} ${pick ? "pick" : ""} ${g.fx?.kind === "wrong" && d.state === "active" ? "bump" : ""}`}
                disabled={!pick}
                onClick={() => g.switchDoor(d.index)}
                aria-label={`Door ${d.index + 1}, ${d.state === "solved" ? "open" : d.state === "active" ? "current" : "locked"}`}
              >
                <span className="hx-frame">
                  <span className="hx-behind">{d.state === "solved" ? "✨" : ""}</span>
                  <span className={`hx-leaf ${d.state === "solved" ? "open" : ""}`}>
                    <span className="hx-face" />
                    <span className="hx-knob" />
                  </span>
                </span>
                <span className="hx-doorlabel">{d.state === "solved" ? "✓ open" : d.state === "active" ? "this one" : pick ? "switch" : `door ${d.index + 1}`}</span>
              </button>
            );
          })}
        </div>

        {/* Puzzle */}
        <div className="hx-puzzle">
          <div className="hx-eq" key={`${view.room}-${view.currentDoor}-${view.equation}`} aria-label={`Equation ${view.equation}`}>{view.equation}</div>

          <div>
            <div className="hx-label">Steps, in order · {view.wrongTries}/{view.maxWrongTiles - 1} slips</div>
            <div className="hx-slots">
              {Array.from({ length: view.stepCount }, (_, i) => {
                const filled = view.slots[i];
                const isPending = g.pending?.slot === i;
                const cls = filled ? "filled" : isPending ? "pending" : badSlot?.slot === i ? "bad" : drag?.over === i ? "over" : "";
                return (
                  <div key={`${i}-${badSlot?.slot === i ? badSlot.id : 0}`} data-slot={i} className={`hx-slot ${cls}`}>
                    <span className="n">{i + 1}</span>
                    <span>{filled ?? (isPending ? g.pending!.tile : i === nextSlot ? "Drop or tap a tile here" : "…")}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="hx-label">Tiles</div>
            <div className="hx-bank">
              {g.bank.length === 0 && <span className="hx-empty">All tiles used</span>}
              {g.bank.map((t, i) => (
                <button
                  key={`${t}-${i}`}
                  className={`hx-tile ${drag?.moved && drag.tile === t ? "ghost" : ""} ${g.hintTile === t ? "hint" : ""}`}
                  onPointerDown={(e) => onTileDown(e, t)}
                  onKeyDown={(e) => onTileKey(e, t)}
                  disabled={!playing || g.busy}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="hx-actions">
            <button className="hx-btn blue" onClick={g.hint} disabled={!playing || g.busy || view.hintsLeft <= 0}>
              <Lightbulb size={15} /> Hint ({view.hintsLeft})
            </button>
            <button className="hx-btn ghost" onClick={() => setLeaving(true)}><LogOut size={15} /> Leave</button>
          </div>
          <p style={{ textAlign: "center", fontSize: ".7rem", color: "#566d90", fontWeight: 700 }}>
            Each correct tile locks in at once. {view.maxWrongTiles > 1 ? `Drop ${view.maxWrongTiles} wrong tiles on a door and you're caught.` : "One wrong tile and you're caught."}
            {view.canSwitchDoor && view.doors.some((d) => d.state === "open") ? " You can still pick a different door." : ""}
          </p>
        </div>
      </div>

      {/* floating tile while dragging */}
      {drag?.moved && <div className="hx-tile float" style={{ left: drag.x, top: drag.y }}>{drag.tile}</div>}

      {g.roomBanner && (
        <div className="hx-banner" role="status">
          <div className="hx-display" style={{ fontWeight: 600 }}>Room {g.roomBanner.room} cleared! +{g.roomBanner.bonus}</div>
          {g.roomBanner.next && <div style={{ fontSize: ".72rem", color: "#bbf7d0", fontWeight: 700 }}>Next: {g.roomBanner.emoji} {g.roomBanner.next}. The monster speeds up.</div>}
        </div>
      )}
      {g.error && playing && <div className="hx-toast" role="alert" onClick={g.clearError}>{g.error}</div>}

      {leaving && playing && (
        <div className="hx-overlay" onClick={() => setLeaving(false)}>
          <div className="hx-card" onClick={(e) => e.stopPropagation()}>
            <span className="hx-bigemoji">🏃</span>
            <h2 className="hx-display" style={{ fontSize: "1.5rem", marginBottom: 6 }}>Leave the heist?</h2>
            <p style={{ color: "#8aa4c0", fontSize: ".82rem", marginBottom: 18 }}>
              Ending now keeps the points and XP you&apos;ve earned. The door clock keeps running if you just close the page.
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              <button className="hx-btn gold" onClick={() => setLeaving(false)}>Keep playing</button>
              <button className="hx-btn ghost" onClick={() => { setLeaving(false); void g.quit(); }} disabled={g.busy}>End game</button>
            </div>
          </div>
        </div>
      )}

      {phase === "ended" && g.end && <EndOverlay end={g.end} onAgain={() => router.replace(`${BASE}/play?class=${g.end!.classLevel}&r=${Date.now()}`)} leaderboardOn={config?.leaderboardEnabled !== false} />}
    </div>
  );
}

function EndOverlay({ end, onAgain, leaderboardOn }: { end: HeistEndSummary; onAgain: () => void; leaderboardOn: boolean }) {
  const c = endCopy(end);
  return (
    <div className="hx-overlay" role="dialog" aria-modal="true" aria-label={c.title}>
      <div className="hx-card">
        <span className="hx-bigemoji">{c.emoji}</span>
        <h2 className="hx-display hx-gradient-text" style={{ fontSize: "1.9rem" }}>{c.title}</h2>
        <p style={{ color: "#8aa4c0", fontSize: ".82rem", marginTop: 6 }}>{c.msg}</p>
        {end.newBest && <p style={{ marginTop: 10, color: "#f5c842", fontWeight: 800, fontSize: ".82rem" }}>🎉 New personal best!</p>}
        <div className="hx-stats">
          <div className="hx-stat"><b>{end.score}</b><span>Score</span></div>
          <div className="hx-stat"><b>+{end.xpEarned}</b><span>XP</span></div>
          <div className="hx-stat"><b>{end.roomsCleared}</b><span>Rooms</span></div>
          <div className="hx-stat"><b>{end.doorsSolved}</b><span>Doors</span></div>
          <div className="hx-stat"><b>{end.bestStreak}</b><span>Best streak</span></div>
          <div className="hx-stat"><b>{fmtDur(end.durationSec)}</b><span>Time</span></div>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <button className="hx-btn gold big" onClick={onAgain}>Play again ({end.classLevel})</button>
          <Link href={BASE} className="hx-btn ghost">Change class</Link>
          {leaderboardOn && <Link href={`${BASE}/leaderboard`} className="hx-btn ghost"><Trophy size={15} /> Leaderboard</Link>}
        </div>
      </div>
    </div>
  );
}
