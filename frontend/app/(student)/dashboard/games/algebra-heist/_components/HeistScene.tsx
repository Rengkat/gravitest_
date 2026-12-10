"use client";

import { useMemo } from "react";
import type { HeistView } from "@/lib/api/games";
import type { HeistFx } from "../_lib/useHeistGame";

export type HeistEnding = "caught" | "escaped" | null;

interface Props {
  view: HeistView;
  secondsLeft: number;
  fx: HeistFx | null;
  ending: HeistEnding;
  running: boolean;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function Biodun() {
  return (
    <svg viewBox="0 0 34 52" width="38" height="58" fill="none" aria-hidden>
      <ellipse cx="17" cy="49" rx="11" ry="3" fill="rgba(0,0,0,.35)" />
      <g className="hx-limb-b"><rect x="12" y="41" width="6" height="9" rx="3" fill="#1d4ed8" /><rect x="10" y="48" width="9" height="4" rx="2" fill="#111" /></g>
      <g className="hx-limb-a"><rect x="19" y="41" width="6" height="9" rx="3" fill="#1d4ed8" /><rect x="20" y="48" width="9" height="4" rx="2" fill="#111" /></g>
      <rect x="11" y="27" width="15" height="17" rx="4" fill="#2563eb" />
      <rect x="23" y="27" width="4" height="13" rx="2" fill="#f59e0b" opacity=".85" />
      <g className="hx-limb-a"><rect x="3" y="29" width="9" height="5" rx="2.5" fill="#d4a265" /></g>
      <g className="hx-limb-b"><rect x="22" y="29" width="9" height="5" rx="2.5" fill="#d4a265" /></g>
      <rect x="13" y="21" width="8" height="8" rx="2" fill="#d4a265" />
      <circle cx="17" cy="13" r="10" fill="#d4a265" />
      <ellipse cx="17" cy="4" rx="9" ry="5" fill="#1a0a00" />
      <rect x="7" y="3" width="19" height="6" rx="3" fill="#1a0a00" />
      <circle cx="13" cy="12" r="2" fill="#fff" /><circle cx="21" cy="12" r="2" fill="#fff" />
      <circle cx="13.7" cy="12.7" r="1.2" fill="#111" /><circle cx="21.7" cy="12.7" r="1.2" fill="#111" />
      <path d="M13 17 Q17 20 21 17" stroke="#111" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Monster() {
  return (
    <svg viewBox="0 0 42 56" width="52" height="68" fill="none" aria-hidden>
      <ellipse cx="21" cy="54" rx="15" ry="3" fill="rgba(0,0,0,.4)" />
      <g className="hx-limb-a"><rect x="12" y="43" width="8" height="10" rx="3" fill="#6b0000" /><rect x="10" y="51" width="11" height="4" rx="2" fill="#3a0000" /></g>
      <g className="hx-limb-b"><rect x="22" y="43" width="8" height="10" rx="3" fill="#6b0000" /><rect x="22" y="51" width="11" height="4" rx="2" fill="#3a0000" /></g>
      <rect x="9" y="25" width="24" height="20" rx="6" fill="#8b0000" />
      <g className="hx-limb-b"><rect x="3" y="28" width="9" height="6" rx="3" fill="#8b0000" /></g>
      <g className="hx-limb-a"><rect x="30" y="28" width="9" height="6" rx="3" fill="#8b0000" /></g>
      <ellipse cx="21" cy="15" rx="15" ry="13" fill="#a00000" />
      <ellipse cx="21" cy="5" rx="13" ry="7" fill="#6b0000" />
      <polygon points="9,7 5,0 13,5" fill="#4a0000" /><polygon points="33,7 37,0 29,5" fill="#4a0000" />
      <ellipse cx="15" cy="17" rx="4" ry="4" fill="#fff" /><ellipse cx="27" cy="17" rx="4" ry="4" fill="#fff" />
      <ellipse cx="16" cy="18" rx="2.5" ry="2.5" fill="#ff0" /><ellipse cx="28" cy="18" rx="2.5" ry="2.5" fill="#ff0" />
      <ellipse cx="16.8" cy="18.8" rx="1.3" ry="1.3" fill="#000" /><ellipse cx="28.8" cy="18.8" rx="1.3" ry="1.3" fill="#000" />
      <path d="M13 25 Q21 31 29 25" stroke="#ff4444" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <rect x="16" y="25" width="3" height="3" rx="1" fill="#fff" /><rect x="23" y="25" width="3" height="3" rx="1" fill="#fff" />
    </svg>
  );
}

function speechFor(view: HeistView, fx: HeistFx | null, ending: HeistEnding, danger: number): string {
  if (ending === "escaped") return "We made it out! 🎉";
  if (ending === "caught") return "Aaaah!";
  if (fx?.kind === "wrong") return "Not that one! 😬";
  if (fx?.kind === "timeout") return "Too slow!!";
  if (fx?.kind === "door" || fx?.kind === "room") return "Yes! Door's open! 🔓";
  if (danger > 0.75) return "It's right behind me!!";
  if (danger > 0.45) return "I can hear it breathing…";
  if (view.streak >= 3) return `${view.streak} in a row! 🔥`;
  return "Help me get out of here!";
}

export function HeistScene({ view, secondsLeft, fx, ending, running }: Props) {
  const solved = view.doors.filter((d) => d.state === "solved").length;
  const total = Math.max(1, view.doors.length);
  const creep = (1 - secondsLeft / Math.max(1, view.timeLimitSec)) * 0.3;
  const danger = clamp(view.danger + creep, 0, 0.97);

  const bioX = ending === "escaped" ? 82 : 22 + 44 * (solved / total);
  const monX = ending === "caught" ? bioX - 9 : Math.max(-6, bioX - 8 - (1 - danger) * (bioX + 2));
  const flash = fx?.kind === "wrong" || fx?.kind === "timeout" || fx?.kind === "caught" ? "red" : fx?.kind === "door" || fx?.kind === "room" ? "gold" : null;

  const sparks = useMemo(() => {
    if (!fx || !(fx.kind === "door" || fx.kind === "room" || fx.kind === "correct")) return [];
    const n = fx.kind === "correct" ? 6 : 16;
    return Array.from({ length: n }, (_, i) => {
      const a = ((i * 360) / n + fx.id * 37) * (Math.PI / 180);
      const d = 40 + ((i * 29 + fx.id * 11) % 50);
      return { i, dx: Math.cos(a) * d, dy: Math.sin(a) * d - 14, hue: i % 2 ? "#f5c842" : "#2ecc71" };
    });
  }, [fx]);

  return (
    <div
      className={`hx-scene ${running && !ending ? "hx-running" : ""} ${ending === "caught" ? "hx-lunge" : ""} ${ending === "escaped" ? "hx-won" : ""} ${fx?.kind === "wrong" ? "hx-shake" : ""}`}
      data-room={((view.room - 1) % 8) + 1}
      key={fx?.kind === "wrong" ? `s${fx.id}` : "scene"}
      role="img"
      aria-label={`${view.roomName}. The monster is ${danger > 0.6 ? "very close" : "chasing"}.`}
    >
      <div className="hx-sky" />
      <div className="hx-layer hx-far" />
      <div className="hx-layer hx-mid" />
      <div className="hx-layer hx-lamps" />
      <div className="hx-layer hx-floor" />
      <div className="hx-ceil" />
      <div className="hx-vignette" />
      {flash && <div key={fx!.id} className={`hx-flash ${flash}`} />}

      <div className="hx-distance" title="How close the monster is"><i style={{ width: `${Math.round(danger * 100)}%` }} /></div>
      <div className="hx-speech" key={speechFor(view, fx, ending, danger)}>{speechFor(view, fx, ending, danger)}</div>
      <div className="hx-exit" aria-hidden>🚪</div>

      <div className="hx-actor hx-mon" style={{ left: `${monX}%` }}>
        <div className="hx-mon-inner"><div className={ending === "escaped" ? "" : "hx-bob"}><Monster /></div></div>
      </div>
      <div className={`hx-actor hx-bio ${ending === "caught" ? "hx-fleeing" : ""}`} style={{ left: `${bioX}%` }}>
        <div className="hx-bio-inner"><div className={ending === "caught" ? "" : "hx-bob"}><Biodun /></div></div>
      </div>

      {sparks.map((s) => (
        <span key={`${fx!.id}-${s.i}`} className="hx-spark" style={{ left: `${bioX + 3}%`, top: "58%", background: s.hue, "--dx": `${s.dx}px`, "--dy": `${s.dy}px` } as React.CSSProperties} />
      ))}
      {fx?.text && (fx.kind === "door" || fx.kind === "room" || fx.kind === "wrong" || fx.kind === "hint" || fx.kind === "timeout" || fx.kind === "caught") && (
        <div key={`p${fx.id}`} className={`hx-pop ${fx.kind === "door" || fx.kind === "room" ? "" : "bad"}`}>{fx.text}</div>
      )}
    </div>
  );
}
