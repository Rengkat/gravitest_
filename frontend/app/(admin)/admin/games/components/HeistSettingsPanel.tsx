"use client";

import { useState } from "react";
import { RotateCcw, Save, X } from "lucide-react";
import type { HeistSettings } from "@/lib/api/admin-heist";
import { useResetHeistSettings, useSaveHeistSettings, useHeistSettings } from "@/lib/hooks/useAdminHeist";
import { extractErrorMessage } from "@/lib/api/client";
import { Label, SectionTitle, Toggle, inputCls } from "./Primitives";

const STATUSES: Array<{ value: HeistSettings["status"]; label: string; hint: string }> = [
  { value: "active", label: "Active", hint: "Open to everyone" },
  { value: "beta", label: "Beta", hint: "Open, flagged as new" },
  { value: "maintenance", label: "Maintenance", hint: "Players see a break notice" },
  { value: "disabled", label: "Disabled", hint: "Hidden from play" },
];

type NumKey =
  | "roomCount" | "doorsPerRoom" | "extraSecondsPerStep" | "maxWrongTiles" | "maxTimeouts"
  | "wrongTilePenaltySec" | "maxHints" | "hintPenaltySec" | "extraDecoys" | "xpScoreDivisor" | "minXp";

const RULES: Array<{ key: NumKey; label: string; help: string; min: number; max: number }> = [
  { key: "roomCount", label: "Rooms per game", help: "3 to 8. A game is rooms × doors equations.", min: 3, max: 8 },
  { key: "doorsPerRoom", label: "Doors per room", help: "3 to 8", min: 3, max: 8 },
  { key: "maxWrongTiles", label: "Wrong tiles before caught", help: "On one door. 2 means one free slip.", min: 1, max: 5 },
  { key: "maxTimeouts", label: "Timeouts before caught", help: "Door clocks that may run out per game", min: 1, max: 5 },
  { key: "wrongTilePenaltySec", label: "Wrong-tile penalty (s)", help: "Taken off the door clock", min: 0, max: 20 },
  { key: "extraSecondsPerStep", label: "Extra seconds per step", help: "Added for each step after the first", min: 0, max: 30 },
  { key: "maxHints", label: "Hints per game", help: "0 turns hints off", min: 0, max: 10 },
  { key: "hintPenaltySec", label: "Hint cost (s)", help: "Taken off the door clock", min: 0, max: 30 },
  { key: "extraDecoys", label: "Borrowed decoy tiles", help: "Correct steps from other doors mixed in as decoys", min: 0, max: 4 },
];

const SCORING: Array<{ key: keyof HeistSettings["scoring"]; label: string; help: string; min: number; max: number }> = [
  { key: "doorBase", label: "Points per door", help: "Base score for opening a door", min: 0, max: 1000 },
  { key: "timeBonusDivisor", label: "Seconds per bonus point", help: "Time left ÷ this = speed bonus", min: 1, max: 100 },
  { key: "streakBonus", label: "Streak bonus", help: "Per clean door in a row", min: 0, max: 1000 },
  { key: "roomClearBonus", label: "Room-clear bonus", help: "Added when a room is cleared", min: 0, max: 5000 },
];

const clamp = (v: string, min: number, max: number) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

export function HeistSettingsPanel({ onClose }: { onClose: () => void }) {
  const { data, isLoading, isError, refetch } = useHeistSettings();
  const save = useSaveHeistSettings();
  const reset = useResetHeistSettings();
  const [draft, setDraft] = useState<Partial<HeistSettings>>({});
  const [saved, setSaved] = useState(false);

  const form: HeistSettings | null = data ? { ...data, ...draft } : null;
  const dirty = !!form && !!data && JSON.stringify(form) !== JSON.stringify(data);
  const patch = (p: Partial<HeistSettings>) => {
    setDraft((d) => ({ ...d, ...p }));
    setSaved(false);
  };

  const submit = () => {
    if (!form) return;
    save.mutate(form, { onSuccess: () => (setDraft({}), setSaved(true)) });
  };
  const doReset = () => {
    if (!window.confirm("Reset every Algebra Heist setting to its default?")) return;
    reset.mutate(undefined, { onSuccess: () => (setDraft({}), setSaved(true)) });
  };

  const setRoom = (i: number, p: Partial<{ name: string; emoji: string }>) =>
    patch({ rooms: form!.rooms.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const setRoomTime = (i: number, v: number) => patch({ roomTimes: form!.roomTimes.map((t, j) => (j === i ? v : t)) });

  const err = save.isError ? extractErrorMessage(save.error) : reset.isError ? extractErrorMessage(reset.error) : null;

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Game Settings</h2>
          <p className="text-[12px] text-text-muted">Biodun&apos;s Algebra Heist. New games use the changes straight away.</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors"><X size={18} /></button>
      </div>

      {isLoading || !form ? (
        <p className="p-6 text-[13px] text-text-muted">
          {isError ? <>Couldn’t load settings. <button className="underline" onClick={() => void refetch()}>Retry</button></> : "Loading…"}
        </p>
      ) : (
        <div className="p-6 space-y-7 max-h-[70vh] overflow-y-auto">
          <div>
            <SectionTitle>Game status</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <button key={s.value} type="button" onClick={() => patch({ status: s.value })}
                  className={`text-left p-3 rounded-xl border transition-all ${form.status === s.value ? "border-green-500 bg-green-50" : "border-gray-200 hover:border-green-300"}`}>
                  <div className="text-[13px] font-semibold text-green-900">{s.label}</div>
                  <div className="text-[11px] text-text-muted">{s.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle>Wording</SectionTitle>
            <div className="grid gap-4">
              <div><Label>Title</Label><input className={inputCls} maxLength={60} value={form.title} onChange={(e) => patch({ title: e.target.value })} /></div>
              <div><Label>Tagline</Label><input className={inputCls} maxLength={120} value={form.tagline} onChange={(e) => patch({ tagline: e.target.value })} /></div>
            </div>
          </div>

          <div>
            <SectionTitle>Rules</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {RULES.map((f) => (
                <div key={f.key}>
                  <Label>{f.label}</Label>
                  <input type="number" min={f.min} max={f.max} className={inputCls} value={form[f.key]}
                    onChange={(e) => patch({ [f.key]: clamp(e.target.value, f.min, f.max) } as Partial<HeistSettings>)} />
                  <p className="text-[11px] text-text-muted mt-1">{f.help}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-text-muted bg-gray-50 rounded-xl p-3">
              A full game is {form.roomCount * form.doorsPerRoom} doors. A class needs at least that many active equations to be playable.
            </p>
          </div>

          <div>
            <SectionTitle>Rooms &amp; door clocks</SectionTitle>
            <div className="space-y-2">
              {Array.from({ length: form.roomCount }, (_, i) => (
                <div key={i} className="grid grid-cols-[2rem_4rem_1fr_6rem] gap-2 items-center">
                  <span className="text-[12px] font-bold text-text-muted">#{i + 1}</span>
                  <input aria-label={`Room ${i + 1} emoji`} className={inputCls} maxLength={4} value={form.rooms[i]?.emoji ?? ""} onChange={(e) => setRoom(i, { emoji: e.target.value })} />
                  <input aria-label={`Room ${i + 1} name`} className={inputCls} maxLength={40} value={form.rooms[i]?.name ?? ""} onChange={(e) => setRoom(i, { name: e.target.value })} />
                  <div className="relative">
                    <input aria-label={`Room ${i + 1} seconds per door`} type="number" min={15} max={300} className={inputCls} value={form.roomTimes[i] ?? 40}
                      onChange={(e) => setRoomTime(i, clamp(e.target.value, 15, 300))} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-text-muted pointer-events-none">sec</span>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-text-muted mt-2">Seconds per door (for a one-step equation). Make later rooms shorter for a growing chase.</p>
          </div>

          <div>
            <SectionTitle>Scoring &amp; XP</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SCORING.map((f) => (
                <div key={f.key}>
                  <Label>{f.label}</Label>
                  <input type="number" min={f.min} max={f.max} className={inputCls} value={form.scoring[f.key]}
                    onChange={(e) => patch({ scoring: { ...form.scoring, [f.key]: clamp(e.target.value, f.min, f.max) } })} />
                  <p className="text-[11px] text-text-muted mt-1">{f.help}</p>
                </div>
              ))}
              <div>
                <Label>Score per XP point</Label>
                <input type="number" min={1} max={1000} className={inputCls} value={form.xpScoreDivisor} onChange={(e) => patch({ xpScoreDivisor: clamp(e.target.value, 1, 1000) })} />
                <p className="text-[11px] text-text-muted mt-1">XP = score ÷ this</p>
              </div>
              <div>
                <Label>Minimum XP</Label>
                <input type="number" min={0} max={500} className={inputCls} value={form.minXp} onChange={(e) => patch({ minXp: clamp(e.target.value, 0, 500) })} />
                <p className="text-[11px] text-text-muted mt-1">For any game where a door was opened</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {([
              ["leaderboardEnabled", "Monthly leaderboard", "Show the leaderboard to players"],
              ["soundDefaultOn", "Sound on by default", "Players can still mute it themselves"],
            ] as const).map(([k, t, d]) => (
              <div key={k} className="flex items-center justify-between">
                <div><div className="text-[13px] font-semibold text-green-900">{t}</div><div className="text-[11px] text-text-muted">{d}</div></div>
                <Toggle checked={form[k]} onChange={() => patch({ [k]: !form[k] } as Partial<HeistSettings>)} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-text-muted">Games already in progress keep the rules they started with.</p>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 px-6 py-4 border-t" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <button onClick={doReset} disabled={reset.isPending || isLoading} className="flex items-center gap-1.5 text-[12px] font-semibold text-text-muted hover:text-red-600 disabled:opacity-40">
          <RotateCcw size={13} /> Reset to defaults
        </button>
        <div className="flex items-center gap-3">
          {err && <span className="text-[12px] text-red-600 max-w-[260px] truncate" title={err}>{err}</span>}
          {saved && !dirty && !err && <span className="text-[12px] text-green-700">Saved ✓</span>}
          <button onClick={submit} disabled={!dirty || save.isPending} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold disabled:opacity-40">
            <Save size={14} /> {save.isPending ? "Saving…" : "Save settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
