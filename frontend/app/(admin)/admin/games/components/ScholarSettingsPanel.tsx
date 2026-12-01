"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, Save, Wand2, X } from "lucide-react";
import * as adminApi from "@/lib/api/admin-scholar";
import { extractErrorMessage } from "@/lib/api/client";
import { defaultMilestones, generateLadder, ladderProblems } from "@/lib/games/scholarLadder";
import { Label, SectionTitle, Toggle, inputCls } from "./Primitives";

type Settings = adminApi.AdminScholarSettings;

const LIFELINES: { id: keyof Settings["lifelines"]; name: string; blurb: string }[] = [
  { id: "ll50", name: "50:50", blurb: "Removes two wrong answers" },
  { id: "phone", name: "Phone a Friend", blurb: "A friend gives their best guess" },
  { id: "crowd", name: "Ask the Audience", blurb: "A poll weighted towards the right answer" },
  { id: "skip", name: "Skip", blurb: "Swaps the question for another at the same prize" },
];

const fmt = (n: number) => "\u20A6" + n.toLocaleString("en-NG");

export function ScholarSettingsPanel({ onClose }: { onClose: () => void }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [s, setS] = useState<Settings | null>(null);
  const [availability, setAvailability] = useState<adminApi.ScholarSubjectAvailability[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function load() {
    setLoadError(null);
    try {
      const [settings, subjects] = await Promise.all([
        adminApi.getScholarSettings(),
        adminApi.getScholarSubjectAvailability().catch(() => []),
      ]);
      setSaved(settings);
      setS(settings);
      setAvailability(subjects);
    } catch (e) {
      setLoadError(extractErrorMessage(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const dirty = useMemo(() => !!s && !!saved && JSON.stringify(s) !== JSON.stringify(saved), [s, saved]);
  const problems = useMemo(
    () => (s ? ladderProblems(s.prizeLadder, s.milestoneIndexes, s.questionsPerGame) : []),
    [s],
  );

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

  const upd = (patch: Partial<Settings>) => {
    setNotice(null);
    setS((cur) => (cur ? { ...cur, ...patch } : cur));
  };

  // Changing the number of questions rebuilds the ladder and milestones (they must match in length).
  function setQuestionCount(raw: string) {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    if (!s) return;
    if (n < 5 || n > 30) {
      upd({ questionsPerGame: n });
      return;
    }
    const top = s.prizeLadder[s.prizeLadder.length - 1] || 1_000_000;
    upd({ questionsPerGame: n, prizeLadder: generateLadder(n, top), milestoneIndexes: defaultMilestones(n) });
  }

  function setPrize(i: number, raw: string) {
    if (!s) return;
    const v = Math.max(0, Math.floor(Number(raw.replace(/[^0-9]/g, "")) || 0));
    const next = [...s.prizeLadder];
    next[i] = v;
    upd({ prizeLadder: next });
  }

  function toggleMilestone(i: number) {
    if (!s) return;
    const has = s.milestoneIndexes.includes(i);
    upd({ milestoneIndexes: (has ? s.milestoneIndexes.filter((m) => m !== i) : [...s.milestoneIndexes, i]).sort((a, b) => a - b) });
  }

  const enabledSet = s.enabledSubjects ? new Set(s.enabledSubjects) : null;
  function toggleSubject(subject: string) {
    if (!s) return;
    const all = availability.map((a) => a.subject);
    const current = new Set(s.enabledSubjects ?? all);
    if (current.has(subject)) current.delete(subject);
    else current.add(subject);
    if (current.size === 0) return; // at least one subject must stay on
    upd({ enabledSubjects: current.size === all.length ? null : [...current] });
  }

  async function save() {
    if (!s || problems.length) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await adminApi.updateScholarSettings(s);
      setSaved(result);
      setS(result);
      adminApi.getScholarSubjectAvailability().then(setAvailability).catch(() => {});
      setNotice({ kind: "ok", text: "Saved. New games use these rules; games already in progress keep the rules they started with." });
    } catch (e) {
      setNotice({ kind: "err", text: extractErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!window.confirm("Reset every Scholar setting to its default?")) return;
    setSaving(true);
    try {
      const result = await adminApi.resetScholarSettings();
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
        {/* Status */}
        <div>
          <SectionTitle>Game status</SectionTitle>
          <div className="flex gap-2 flex-wrap">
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
                className="px-4 py-2 rounded-xl text-[12px] font-semibold border-2 transition-all"
                style={s.status === value ? { background: color, color: "#fff", borderColor: color } : { background: "#f9fafb", color: "#6b7280", borderColor: "transparent" }}>
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-text-muted mt-2">Paused: students see a &quot;taking a short break&quot; message and can&apos;t start new games.</p>
        </div>

        {/* Round */}
        <div>
          <SectionTitle>Round</SectionTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>Questions per game (5 to 30)</Label>
              <input type="number" min={5} max={30} className={inputCls} value={s.questionsPerGame || ""} onChange={(e) => setQuestionCount(e.target.value)} />
              <p className="text-[11px] text-text-muted mt-1">Changing this rebuilds the prize ladder below, which you can then edit.</p>
            </div>
            <div>
              <Label>Seconds per question (0 = no timer)</Label>
              <input
                type="number"
                min={0}
                max={300}
                className={inputCls}
                value={Number.isFinite(s.timePerQuestionSec) ? s.timePerQuestionSec : ""}
                onChange={(e) => upd({ timePerQuestionSec: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              />
              <p className="text-[11px] text-text-muted mt-1">Otherwise 10 to 300. The server enforces it, not just the screen.</p>
            </div>
          </div>
          <div className="flex items-center justify-between mt-4 p-3 rounded-xl bg-gray-50">
            <div>
              <p className="text-[13px] font-semibold text-green-900">Rising difficulty</p>
              <p className="text-[11px] text-text-muted">First third easy, middle third medium, last third hard (uses each question&apos;s difficulty).</p>
            </div>
            <Toggle checked={s.difficultyProgression} onChange={() => upd({ difficultyProgression: !s.difficultyProgression })} />
          </div>
        </div>

        {/* Ladder */}
        <div>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <SectionTitle>Prize ladder &amp; milestones</SectionTitle>
            <button
              type="button"
              onClick={() => {
                const top = s.prizeLadder[s.prizeLadder.length - 1] || 1_000_000;
                upd({ prizeLadder: generateLadder(s.questionsPerGame, top) });
              }}
              className="flex items-center gap-1.5 text-[12px] font-semibold text-green-700 hover:text-green-800">
              <Wand2 size={13} /> Auto-fill up to {fmt(s.prizeLadder[s.prizeLadder.length - 1] || 0)}
            </button>
          </div>
          <div className="rounded-xl border border-gray-100 overflow-hidden">
            <div className="grid grid-cols-[48px_1fr_90px] text-[11px] font-semibold text-text-muted bg-gray-50 px-3 py-2">
              <span>Q</span>
              <span>Prize (₦)</span>
              <span className="text-center">Milestone</span>
            </div>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-gray-50">
              {[...s.prizeLadder.keys()].reverse().map((i) => {
                const milestone = s.milestoneIndexes.includes(i);
                const bad = i > 0 && s.prizeLadder[i] <= s.prizeLadder[i - 1];
                return (
                  <div key={i} className={`grid grid-cols-[48px_1fr_90px] items-center px-3 py-1.5 ${milestone ? "bg-amber-50/60" : ""}`}>
                    <span className="text-[12px] font-mono text-gray-500">{i + 1}</span>
                    <input
                      inputMode="numeric"
                      aria-label={`Prize for question ${i + 1}`}
                      className={`${inputCls} !py-1.5 ${bad ? "!border-red-300" : ""}`}
                      value={s.prizeLadder[i] ? s.prizeLadder[i].toLocaleString("en-NG") : ""}
                      onChange={(e) => setPrize(i, e.target.value)}
                    />
                    <div className="flex justify-center">
                      <input
                        type="checkbox"
                        aria-label={`Question ${i + 1} is a milestone`}
                        checked={milestone}
                        onChange={() => toggleMilestone(i)}
                        className="w-4 h-4 accent-amber-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {problems.length > 0 && (
            <ul className="mt-2 text-[12px] text-red-600 space-y-0.5">
              {problems.map((p) => (
                <li key={p}>• {p}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-text-muted mt-2">
            A wrong answer or a timeout drops the player to the last milestone they passed.
          </p>
        </div>

        {/* Walk away */}
        <div>
          <SectionTitle>When a player walks away</SectionTitle>
          <div className="grid sm:grid-cols-2 gap-3">
            {(
              [
                ["guaranteed", "Last milestone", "They take the prize locked in by the last milestone they passed (the prototype's behaviour)."],
                ["current", "Current winnings", "They keep everything they have won so far."],
              ] as const
            ).map(([value, title, text]) => (
              <button
                key={value}
                type="button"
                onClick={() => upd({ walkAwayPays: value })}
                className={`text-left p-3 rounded-xl border-2 transition-all ${s.walkAwayPays === value ? "border-green-500 bg-green-50" : "border-gray-100 hover:bg-gray-50"}`}>
                <p className="text-[13px] font-semibold text-green-900">{title}</p>
                <p className="text-[11px] text-text-muted">{text}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Lifelines */}
        <div>
          <SectionTitle>Lifelines</SectionTitle>
          <div className="space-y-2">
            {LIFELINES.map((l) => (
              <div key={l.id} className="flex items-center justify-between p-3 rounded-xl bg-gray-50">
                <div>
                  <p className="text-[13px] font-semibold text-green-900">{l.name}</p>
                  <p className="text-[11px] text-text-muted">{l.blurb}</p>
                </div>
                <Toggle checked={s.lifelines[l.id]} onChange={() => upd({ lifelines: { ...s.lifelines, [l.id]: !s.lifelines[l.id] } })} />
              </div>
            ))}
          </div>
          {s.lifelines.skip && (
            <p className="text-[11px] text-text-muted mt-2">Skip needs one spare question per subject, so subjects need {s.questionsPerGame + 1} playable questions.</p>
          )}
        </div>

        {/* Subjects */}
        <div>
          <SectionTitle>Subjects</SectionTitle>
          <p className="text-[11px] text-text-muted mb-3">
            Straight from the question bank: a subject appears to students only once it has enough playable multiple-choice questions
            (with an answer key and at least two options).
          </p>
          {availability.length === 0 ? (
            <p className="text-[12px] text-gray-400">No multiple-choice questions found yet.</p>
          ) : (
            <div className="rounded-xl border border-gray-100 divide-y divide-gray-50">
              {availability.map((a) => {
                const on = !enabledSet || enabledSet.has(a.subject);
                const short = Math.max(0, a.needed - a.total);
                return (
                  <label key={a.subject} className="flex items-center gap-3 px-3 py-2 cursor-pointer">
                    <input type="checkbox" checked={on} onChange={() => toggleSubject(a.subject)} className="w-4 h-4 accent-green-600" />
                    <span className="text-[13px] text-green-900 capitalize flex-1">{a.subject.replace(/_/g, " ")}</span>
                    <span className="text-[11px] text-gray-400 hidden sm:inline">
                      {a.easy}e · {a.medium}m · {a.hard}h
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        a.playable ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
                      }`}>
                      {a.playable ? `${a.total} ready` : short > 0 ? `needs ${short} more` : "needs a better mix"}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-text-muted mt-2">Counts reflect the saved settings, so save first to see the effect of changes above.</p>
        </div>

        {/* Other */}
        <div>
          <SectionTitle>Other</SectionTitle>
          <div className="space-y-2">
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50">
              <div>
                <p className="text-[13px] font-semibold text-green-900">Monthly leaderboard</p>
                <p className="text-[11px] text-text-muted">When off, the leaderboard is hidden from students.</p>
              </div>
              <Toggle checked={s.leaderboardEnabled} onChange={() => upd({ leaderboardEnabled: !s.leaderboardEnabled })} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50">
              <div>
                <p className="text-[13px] font-semibold text-green-900">Sound on by default</p>
                <p className="text-[11px] text-text-muted">Players can still mute it themselves.</p>
              </div>
              <Toggle checked={s.soundDefaultOn} onChange={() => upd({ soundDefaultOn: !s.soundDefaultOn })} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <div>
              <Label>XP: naira per 1 XP</Label>
              <input type="number" min={1} className={inputCls} value={s.xpPrizeDivisor || ""} onChange={(e) => upd({ xpPrizeDivisor: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
            </div>
            <div>
              <Label>Minimum XP per finished game</Label>
              <input type="number" min={0} className={inputCls} value={Number.isFinite(s.minXp) ? s.minXp : ""} onChange={(e) => upd({ minXp: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
            </div>
          </div>
        </div>
      </div>

      {/* Save bar */}
      <div className="flex items-center gap-3 px-6 py-4 border-t flex-wrap" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <button
          type="button"
          onClick={reset}
          disabled={saving}
          className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-500 hover:text-gray-700 disabled:opacity-50">
          <RotateCcw size={13} /> Reset to defaults
        </button>
        <div className="flex-1 min-w-[120px] text-[12px]">
          {notice && (
            <span className={`flex items-center gap-1.5 ${notice.kind === "ok" ? "text-green-700" : "text-red-600"}`}>
              {notice.kind === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />} {notice.text}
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
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving || problems.length > 0}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed">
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
          <p className="text-[12px] text-text-muted">Who Wants to Be a Scholar?</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  );
}
