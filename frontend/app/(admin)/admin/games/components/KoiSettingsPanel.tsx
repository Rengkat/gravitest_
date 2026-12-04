"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import * as koi from "@/lib/api/admin-koi";
import { extractErrorMessage } from "@/lib/api/client";
import { Label, SectionTitle, Toggle, inputCls } from "./Primitives";

type S = koi.KoiAdminSettings;

const RULE_LABEL: Record<koi.AchievementRule["type"], string> = {
  secondsLeftAtLeast: "Answered with at least N seconds left",
  secondsLeftAtMost: "Answered with N seconds or fewer left",
  streakAtLeast: "Streak of at least N correct",
  gameWon: "Won the game",
};

// Module-level on purpose: components declared inside the panel would be re-created on every
// keystroke, remounting the inputs and dropping focus after each character.
function Num({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: string) => void; hint?: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <input type="number" min={0} className={inputCls} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className="text-[11px] text-text-muted mt-1">{hint}</p>}
    </div>
  );
}

function Row({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50">
      <div>
        <p className="text-[13px] font-semibold text-green-900">{title}</p>
        <p className="text-[11px] text-text-muted">{hint}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

export function KoiSettingsPanel({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<S | null>(null);
  const [s, setS] = useState<S | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function load() {
    setLoadError(null);
    try {
      const v = await koi.getKoiSettings();
      setSaved(v);
      setS(v);
    } catch (e) {
      setLoadError(extractErrorMessage(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const dirty = useMemo(() => !!s && !!saved && JSON.stringify(s) !== JSON.stringify(saved), [s, saved]);

  if (loadError) {
    return (
      <Shell onClose={onClose}>
        <div className="p-6">
          <div className="p-4 rounded-xl bg-red-50 text-red-700 text-[13px] flex items-center gap-2 mb-3">
            <AlertTriangle size={16} /> {loadError}
          </div>
          <button onClick={() => void load()} className="px-4 py-2 rounded-xl border text-[13px] font-semibold">
            Try again
          </button>
        </div>
      </Shell>
    );
  }
  if (!s || !saved) {
    return (
      <Shell onClose={onClose}>
        <div className="p-10 flex items-center justify-center gap-2 text-gray-400 text-[13px]">
          <Loader2 size={16} className="animate-spin" /> Loading settings…
        </div>
      </Shell>
    );
  }

  const upd = (patch: Partial<S>) => {
    setNotice(null);
    setS((cur) => (cur ? { ...cur, ...patch } : cur));
  };
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const setPoints = (k: keyof S["points"], v: string) => upd({ points: { ...s.points, [k]: num(v) } });
  const setChase = (patch: Partial<S["finalChase"]>) => upd({ finalChase: { ...s.finalChase, ...patch } });

  function setAchievement(i: number, patch: Partial<koi.AchievementDef>) {
    const next = s!.achievements.map((a, idx) => (idx === i ? { ...a, ...patch } : a));
    upd({ achievements: next });
  }
  function setAchievementRule(i: number, type: koi.AchievementRule["type"]) {
    const prev = s!.achievements[i].rule;
    const value = "value" in prev ? prev.value : 5;
    setAchievement(i, { rule: type === "gameWon" ? { type } : ({ type, value } as koi.AchievementRule) });
  }

  async function save() {
    if (!s) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await koi.updateKoiSettings(s);
      setSaved(result);
      setS(result);
      setNotice({ kind: "ok", text: "Saved. New games use these rules; games already in progress keep the rules they started with." });
    } catch (e) {
      setNotice({ kind: "err", text: extractErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!window.confirm("Reset every setting for this game to its default?")) return;
    setSaving(true);
    try {
      const result = await koi.resetKoiSettings();
      setSaved(result);
      setS(result);
      setNotice({ kind: "ok", text: "Settings reset to defaults." });
    } catch (e) {
      setNotice({ kind: "err", text: extractErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell onClose={onClose}>
      <div className="p-6 space-y-7 max-h-[70vh] overflow-y-auto">
        <div>
          <SectionTitle>Game status</SectionTitle>
          <div className="flex gap-2">
            {(
              [
                ["active", "Live", "#10b981"],
                ["maintenance", "Paused", "#f59e0b"],
              ] as const
            ).map(([value, label, color]) => (
              <button
                key={value}
                type="button"
                onClick={() => upd({ status: value })}
                className="px-4 py-2 rounded-xl text-[12px] font-semibold border-2"
                style={s.status === value ? { background: color, color: "#fff", borderColor: color } : { background: "#f9fafb", color: "#6b7280", borderColor: "transparent" }}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <SectionTitle>Name &amp; story</SectionTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>Game title</Label>
              <input className={inputCls} value={s.title} onChange={(e) => upd({ title: e.target.value })} />
            </div>
            <div>
              <Label>Character name</Label>
              <input className={inputCls} value={s.characterName} onChange={(e) => upd({ characterName: e.target.value })} />
            </div>
            <div>
              <Label>Badge text</Label>
              <input className={inputCls} value={s.badge} onChange={(e) => upd({ badge: e.target.value })} />
            </div>
            <div>
              <Label>Subtitle</Label>
              <input className={inputCls} value={s.subtitle} onChange={(e) => upd({ subtitle: e.target.value })} />
            </div>
          </div>
          <div className="mt-4">
            <Label>Tagline</Label>
            <textarea className={`${inputCls} min-h-[70px]`} value={s.tagline} onChange={(e) => upd({ tagline: e.target.value })} />
          </div>
        </div>

        <div>
          <SectionTitle>Round</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Num label="States per game (3 to 20)" value={s.gameLength} onChange={(v) => upd({ gameLength: num(v) })} hint="Includes the final chase when it is on." />
            <Num label="Seconds per clue" value={s.timerSeconds} onChange={(v) => upd({ timerSeconds: num(v) })} hint="10 to 120. Enforced by the server." />
            <Num label="Options per question" value={s.choicesPerQuestion} onChange={(v) => upd({ choicesPerQuestion: num(v) })} hint="3 to 6." />
            <Num label="Leads (lives)" value={s.startLeads} onChange={(v) => upd({ startLeads: num(v) })} />
            <Num label="Hints per game" value={s.startHints} onChange={(v) => upd({ startHints: num(v) })} />
            <Num label="Interrogation every N states" value={s.interrogationEvery} onChange={(v) => upd({ interrogationEvery: num(v) })} hint="0 turns interrogations off." />
            <Num label="Hints earned per interrogation" value={s.interrogationHintReward} onChange={(v) => upd({ interrogationHintReward: num(v) })} />
          </div>
        </div>

        <div>
          <SectionTitle>Scoring</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Num label="Correct answer" value={s.points.correctBase} onChange={(v) => setPoints("correctBase", v)} />
            <Num label="Bonus per second left" value={s.points.timeBonusPerSecond} onChange={(v) => setPoints("timeBonusPerSecond", v)} />
            <Num label="Streak every N correct" value={s.points.streakEvery} onChange={(v) => setPoints("streakEvery", v)} />
            <Num label="Streak bonus" value={s.points.streakBonus} onChange={(v) => setPoints("streakBonus", v)} />
            <Num label="Wrong answer penalty" value={s.points.wrongPenalty} onChange={(v) => setPoints("wrongPenalty", v)} />
            <Num label="Timeout penalty" value={s.points.timeoutPenalty} onChange={(v) => setPoints("timeoutPenalty", v)} />
            <Num label="Skip penalty" value={s.points.skipPenalty} onChange={(v) => setPoints("skipPenalty", v)} />
            <Num label="Points per 1 XP" value={s.xpScoreDivisor} onChange={(v) => upd({ xpScoreDivisor: num(v) })} />
            <Num label="Minimum XP per game" value={s.minXp} onChange={(v) => upd({ minXp: num(v) })} />
          </div>
        </div>

        <div>
          <SectionTitle>Final chase</SectionTitle>
          <Row title="Final chase" hint="The last state is a burst of rapid-fire clues against one clock." checked={s.finalChase.enabled} onChange={() => setChase({ enabled: !s.finalChase.enabled })} />
          {s.finalChase.enabled && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <Num label="Clues (1 to 5)" value={s.finalChase.clues} onChange={(v) => setChase({ clues: num(v) })} />
              <Num label="Seconds for the chase" value={s.finalChase.seconds} onChange={(v) => setChase({ seconds: num(v) })} />
              <Num label="Points per correct clue" value={s.finalChase.pointsPerCorrect} onChange={(v) => setChase({ pointsPerCorrect: num(v) })} hint="0 matches the prototype." />
              <Num label="Pass mark if time runs out" value={s.finalChase.passOnTimeout} onChange={(v) => setChase({ passOnTimeout: num(v) })} />
            </div>
          )}
        </div>

        <div>
          <SectionTitle>Clue wording</SectionTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            {koi.CLUE_FIELDS.map((f) => (
              <div key={f}>
                <Label>{f.replace("clue", "")} label</Label>
                <input className={inputCls} value={s.clueLabels[f]} onChange={(e) => upd({ clueLabels: { ...s.clueLabels, [f]: e.target.value } })} />
              </div>
            ))}
          </div>
          <div className="grid gap-4 mt-4">
            <div>
              <Label>Round clue template</Label>
              <input className={inputCls} value={s.clueTemplates.round} onChange={(e) => upd({ clueTemplates: { ...s.clueTemplates, round: e.target.value } })} />
            </div>
            <div>
              <Label>Final chase clue template</Label>
              <input className={inputCls} value={s.clueTemplates.final} onChange={(e) => upd({ clueTemplates: { ...s.clueTemplates, final: e.target.value } })} />
              <p className="text-[11px] text-text-muted mt-1">Use {"{character}"} for the name and {"{clue}"} where the clue goes.</p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <SectionTitle>Achievements</SectionTitle>
            <button
              type="button"
              onClick={() =>
                upd({
                  achievements: [
                    ...s.achievements,
                    { key: `badge-${s.achievements.length + 1}`, name: "New badge", description: "Describe how to earn it", rule: { type: "streakAtLeast", value: 3 } },
                  ],
                })
              }
              className="flex items-center gap-1.5 text-[12px] font-semibold text-green-700">
              <Plus size={13} /> Add achievement
            </button>
          </div>
          <div className="space-y-3">
            {s.achievements.map((a, i) => (
              <div key={i} className="p-3 rounded-xl border border-gray-100 space-y-2">
                <div className="grid sm:grid-cols-3 gap-2">
                  <input aria-label="Key" className={inputCls} value={a.key} onChange={(e) => setAchievement(i, { key: e.target.value.toLowerCase() })} />
                  <input aria-label="Name" className={inputCls} value={a.name} onChange={(e) => setAchievement(i, { name: e.target.value })} />
                  <div className="flex gap-2">
                    <select
                      aria-label="Rule"
                      className={inputCls}
                      value={a.rule.type}
                      onChange={(e) => setAchievementRule(i, e.target.value as koi.AchievementRule["type"])}>
                      {(Object.keys(RULE_LABEL) as koi.AchievementRule["type"][]).map((t) => (
                        <option key={t} value={t}>
                          {RULE_LABEL[t]}
                        </option>
                      ))}
                    </select>
                    {"value" in a.rule && (
                      <input
                        aria-label="Threshold"
                        type="number"
                        min={0}
                        className={`${inputCls} w-20`}
                        value={a.rule.value}
                        onChange={(e) => setAchievement(i, { rule: { ...a.rule, value: num(e.target.value) } as koi.AchievementRule })}
                      />
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input aria-label="Description" className={inputCls} value={a.description} onChange={(e) => setAchievement(i, { description: e.target.value })} />
                  <button
                    type="button"
                    title="Remove"
                    onClick={() => upd({ achievements: s.achievements.filter((_, idx) => idx !== i) })}
                    className="p-2 rounded-lg text-red-500 hover:bg-red-50">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <SectionTitle>Pacing &amp; map</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Num label="Map intro shows for (ms)" value={s.mapIntroMs} onChange={(v) => upd({ mapIntroMs: num(v) })} hint="Before the clue clock starts." />
            <Num label="Answer reveal shows for (ms)" value={s.revealMs} onChange={(v) => upd({ revealMs: num(v) })} hint="Players can also tap to continue." />
          </div>
          <div className="grid sm:grid-cols-3 gap-4 mt-4">
            {Object.keys(s.map.zoneNames).map((z) => (
              <div key={z}>
                <Label>Zone {z.toUpperCase()} name</Label>
                <input className={inputCls} value={s.map.zoneNames[z]} onChange={(e) => upd({ map: { ...s.map, zoneNames: { ...s.map.zoneNames, [z]: e.target.value } } })} />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <SectionTitle>Other</SectionTitle>
          <Row title="Monthly leaderboard" hint="When off, the leaderboard is hidden from students." checked={s.leaderboardEnabled} onChange={() => upd({ leaderboardEnabled: !s.leaderboardEnabled })} />
          <Row title="Sound on by default" hint="Players can still mute it themselves." checked={s.soundDefaultOn} onChange={() => upd({ soundDefaultOn: !s.soundDefaultOn })} />
        </div>
      </div>

      <div className="flex items-center gap-3 px-6 py-4 border-t flex-wrap" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <button type="button" onClick={reset} disabled={saving} className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-500 hover:text-gray-700 disabled:opacity-50">
          <RotateCcw size={13} /> Reset to defaults
        </button>
        <div className="flex-1 min-w-[120px] text-[12px]">
          {notice && (
            <span className={`flex items-start gap-1.5 ${notice.kind === "ok" ? "text-green-700" : "text-red-600"}`}>
              {notice.kind === "ok" ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />} {notice.text}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setS(saved);
            setNotice(null);
          }}
          disabled={!dirty || saving}
          className="px-4 py-2.5 rounded-xl border text-[13px] font-semibold disabled:opacity-40">
          Discard
        </button>
        <button type="button" onClick={save} disabled={!dirty || saving} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save changes
        </button>
      </div>
    </Shell>
  );
}

function Shell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Game Settings</h2>
          <p className="text-[12px] text-text-muted">Where is Madam Koi Koi?</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  );
}
