"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { createChallenge, updateChallenge, type AdminChallenge, type AdminChallengeDetail } from "@/lib/api/challengesAdmin";
import { extractErrorMessage } from "@/lib/api/client";
import { EXAM_GROUPS } from "@/lib/constants/exam-types";
import { buildPayload, formFromChallenge, isLocked, type ChallengeForm } from "@/lib/challenges/adminForm";
import { themeStyle } from "@/lib/challenges/helpers";
import { CARD, CARD_STYLE, Field, INPUT } from "./ui";

const THEMES = ["emerald", "gold", "violet", "rose", "sky"] as const;
const TIERS = ["basic", "standard", "premium", "enterprise"];

export default function ChallengeFormPanel({ initial, onSaved }: { initial?: AdminChallengeDetail | null; onSaved: (c: AdminChallenge) => void }) {
  const [baseline, setBaseline] = useState<ChallengeForm>(() => formFromChallenge(initial));
  const [form, setForm] = useState<ChallengeForm>(baseline);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const status = initial?.status;
  const locked = (f: string) => isLocked(status, f);
  const set = <K extends keyof ChallengeForm>(k: K, v: ChallengeForm[K]) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, [k]: v }));
  };

  const setPrize = (i: number, patch: Partial<ChallengeForm["prizes"][number]>) => set("prizes", form.prizes.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = buildPayload(form, initial ? baseline : undefined);
      const result = initial ? await updateChallenge(initial.id, payload) : await createChallenge(payload);
      setBaseline(form);
      setSaved(true);
      onSaved(result);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const startsInTenMinutes = () => {
    const d = new Date(Date.now() + 10 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const local = (x: Date) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
    const end = new Date(d.getTime() + 24 * 3600_000);
    setSaved(false);
    setForm((p) => ({ ...p, startsAt: local(d), endsAt: local(end) }));
  };

  return (
    <div className="space-y-5">
      {status && status !== "draft" && (
        <p role="note" className="rounded-xl border border-l-4 border-amber-500/40 border-l-amber-500 bg-cream px-4 py-3 text-[12.5px] leading-relaxed text-green-900">
          This challenge is {status}. Anything that affects fairness (questions, timing, scoring) is locked; greyed-out fields can&apos;t be changed.
        </p>
      )}
      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-600">{error}</div>}

      <section className={CARD} style={CARD_STYLE}>
        <h3 className="mb-4 font-serif text-lg text-green-900">The basics</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="ch-title" className="sm:col-span-2">
            <input id="ch-title" value={form.title} onChange={(e) => set("title", e.target.value)} disabled={locked("title")} maxLength={120} placeholder="e.g. NECO Mathematics Monthly Challenge" className={INPUT} />
          </Field>
          <Field label="Rules & description" htmlFor="ch-desc" className="sm:col-span-2" hint="Shown on the challenge page. Line breaks are kept.">
            <textarea id="ch-desc" value={form.description} onChange={(e) => set("description", e.target.value)} disabled={locked("description")} rows={4} maxLength={4000} className={INPUT} />
          </Field>
          <Field label="Exam" htmlFor="ch-exam" hint="Used for the label and to tell the right students.">
            <select id="ch-exam" value={form.examType} onChange={(e) => set("examType", e.target.value)} disabled={locked("examType")} className={INPUT}>
              <option value="">Any exam</option>
              {EXAM_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Subject (label)" htmlFor="ch-subject">
            <input id="ch-subject" value={form.subject} onChange={(e) => set("subject", e.target.value)} disabled={locked("subject")} placeholder="e.g. Mathematics" className={INPUT} />
          </Field>
          <Field label="How often" htmlFor="ch-cadence">
            <select id="ch-cadence" value={form.cadence} onChange={(e) => set("cadence", e.target.value as ChallengeForm["cadence"])} disabled={locked("cadence")} className={INPUT}>
              <option value="one_off">One-off</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Special event</option>
            </select>
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-[12px] font-semibold text-green-900">Card colour</legend>
            <div className="flex gap-2">
              {THEMES.map((t) => (
                <label key={t} className="cursor-pointer">
                  <input type="radio" name="theme" value={t} checked={form.theme === t} onChange={() => set("theme", t)} disabled={locked("theme")} className="peer sr-only" />
                  <span className={`block h-8 w-8 rounded-full bg-gradient-to-br ${themeStyle(t).gradient} ring-offset-2 peer-checked:ring-2 peer-checked:ring-green-700 peer-focus-visible:ring-2`} title={t} />
                  <span className="sr-only">{t}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className={CARD} style={CARD_STYLE}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-lg text-green-900">When</h3>
          {!locked("startsAt") && (
            <button type="button" onClick={startsInTenMinutes} className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12px] text-green-900 hover:bg-cream">Start in 10 minutes · run 24h</button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Registration opens" htmlFor="ch-reg" hint="Blank = as soon as you publish.">
            <input id="ch-reg" type="datetime-local" value={form.registrationOpensAt} onChange={(e) => set("registrationOpensAt", e.target.value)} disabled={locked("registrationOpensAt")} className={INPUT} />
          </Field>
          <Field label="Time per student (minutes)" htmlFor="ch-duration" hint="Each student's own timer, started when THEY press Start.">
            <input id="ch-duration" type="number" min={1} max={240} value={form.durationMinutes} onChange={(e) => set("durationMinutes", Number(e.target.value))} disabled={locked("durationMinutes")} className={INPUT} />
          </Field>
          <Field label="Opens (students can start)" htmlFor="ch-start">
            <input id="ch-start" type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} disabled={locked("startsAt")} className={INPUT} />
          </Field>
          <Field label="Closes" htmlFor="ch-end" hint="Can be extended later, even while live.">
            <input id="ch-end" type="datetime-local" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} disabled={locked("endsAt")} className={INPUT} />
          </Field>
        </div>
      </section>

      <section className={CARD} style={CARD_STYLE}>
        <h3 className="mb-4 font-serif text-lg text-green-900">Who can join</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tell" htmlFor="ch-audience" hint="Who gets the announcement notification.">
            <select id="ch-audience" value={form.audience} onChange={(e) => set("audience", e.target.value as ChallengeForm["audience"])} disabled={locked("audience")} className={INPUT}>
              <option value="targeted">Students preparing for this exam</option>
              <option value="all">Every student</option>
            </select>
          </Field>
          <Field label="Minimum plan" htmlFor="ch-tier" hint="Blank = free for everyone.">
            <select id="ch-tier" value={form.minTier} onChange={(e) => set("minTier", e.target.value)} disabled={locked("minTier")} className={INPUT}>
              <option value="">Everyone</option>
              {TIERS.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)} and above</option>)}
            </select>
          </Field>
          <Field label="Max participants" htmlFor="ch-max" hint="Blank = unlimited.">
            <input id="ch-max" type="number" min={2} value={form.maxParticipants} onChange={(e) => set("maxParticipants", e.target.value)} disabled={locked("maxParticipants")} className={INPUT} />
          </Field>
        </div>
      </section>

      <section className={CARD} style={CARD_STYLE}>
        <h3 className="mb-4 font-serif text-lg text-green-900">Scoring & fairness</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Points per correct answer" htmlFor="ch-points">
            <input id="ch-points" type="number" min={0.01} step={0.25} value={form.pointsPerCorrect} onChange={(e) => set("pointsPerCorrect", Number(e.target.value))} disabled={locked("pointsPerCorrect")} className={INPUT} />
          </Field>
          <Field label="Points lost per wrong answer" htmlFor="ch-penalty" hint="0 = no negative marking. Skipping never costs points.">
            <input id="ch-penalty" type="number" min={0} step={0.25} value={form.penaltyPerWrong} onChange={(e) => set("penaltyPerWrong", Number(e.target.value))} disabled={locked("penaltyPerWrong")} className={INPUT} />
          </Field>
          <Field label="Leaderboard" htmlFor="ch-lb">
            <select id="ch-lb" value={form.leaderboardVisibility} onChange={(e) => set("leaderboardVisibility", e.target.value as ChallengeForm["leaderboardVisibility"])} disabled={locked("leaderboardVisibility")} className={INPUT}>
              <option value="live">Live while it runs</option>
              <option value="after_close">Hidden until it closes</option>
            </select>
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-6 text-[13px] text-green-900">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.shuffleQuestions} onChange={(e) => set("shuffleQuestions", e.target.checked)} disabled={locked("shuffleQuestions")} className="accent-green-700" /> Shuffle question order per student</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.shuffleOptions} onChange={(e) => set("shuffleOptions", e.target.checked)} disabled={locked("shuffleOptions")} className="accent-green-700" /> Shuffle answer options per student</label>
        </div>
      </section>

      <section className={CARD} style={CARD_STYLE}>
        <h3 className="mb-1 font-serif text-lg text-green-900">Prizes</h3>
        <p className="mb-4 text-[12px] text-text-muted">1st, 2nd, 3rd… in order. Winners are found automatically when the challenge closes.</p>
        <div className="space-y-3">
          {form.prizes.map((p, i) => (
            <div key={i} className="grid items-end gap-3 rounded-xl border border-gray-100 p-3 sm:grid-cols-[3rem_1fr_9rem_1fr_auto]">
              <span className="pb-2 text-center text-lg" aria-hidden="true">{["🥇", "🥈", "🥉"][i] ?? `#${i + 1}`}</span>
              <Field label={`Prize for place ${i + 1}`} htmlFor={`prize-title-${i}`}>
                <input id={`prize-title-${i}`} value={p.title} onChange={(e) => setPrize(i, { title: e.target.value })} disabled={locked("prizes")} placeholder="e.g. ₦50,000 cash" className={INPUT} />
              </Field>
              <Field label="Cash value (₦)" htmlFor={`prize-amount-${i}`}>
                <input id={`prize-amount-${i}`} type="number" min={0} value={p.amountNaira} onChange={(e) => setPrize(i, { amountNaira: e.target.value })} disabled={locked("prizes")} placeholder="optional" className={INPUT} />
              </Field>
              <Field label="Details" htmlFor={`prize-desc-${i}`}>
                <input id={`prize-desc-${i}`} value={p.description} onChange={(e) => setPrize(i, { description: e.target.value })} disabled={locked("prizes")} placeholder="optional" className={INPUT} />
              </Field>
              <button type="button" aria-label={`Remove prize ${i + 1}`} onClick={() => set("prizes", form.prizes.filter((_, j) => j !== i))} disabled={locked("prizes") || form.prizes.length === 1} className="mb-0.5 rounded-lg border border-gray-200 p-2.5 text-red-600 hover:bg-red-50 disabled:opacity-40">
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => set("prizes", [...form.prizes, { title: "", amountNaira: "", description: "" }])} disabled={locked("prizes") || form.prizes.length >= 10} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-[12.5px] text-green-900 hover:bg-cream disabled:opacity-40">
          <Plus size={13} aria-hidden="true" /> Add another place
        </button>
        <Field label="Prize note (how & when winners are paid)" htmlFor="ch-prizenote" className="mt-4">
          <textarea id="ch-prizenote" value={form.prizeNote} onChange={(e) => set("prizeNote", e.target.value)} disabled={locked("prizeNote")} rows={2} maxLength={1000} placeholder="e.g. Winners are contacted within 3 days and paid within 7 days." className={INPUT} />
        </Field>
      </section>

      <section className={CARD} style={CARD_STYLE}>
        <h3 className="mb-1 font-serif text-lg text-green-900">Repeat automatically</h3>
        <p className="mb-4 text-[12px] text-text-muted">When this challenge finishes, Gravitest drafts the next edition for you. It is never published without your review.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Repeat" htmlFor="ch-recurrence">
            <select id="ch-recurrence" value={form.recurrence} onChange={(e) => set("recurrence", e.target.value as ChallengeForm["recurrence"])} disabled={locked("recurrence")} className={INPUT}>
              <option value="none">Don&apos;t repeat</option>
              <option value="weekly">Every week</option>
              <option value="monthly">Every month</option>
              <option value="yearly">Every year</option>
            </select>
          </Field>
          {form.recurrence !== "none" && (
            <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-green-900 sm:col-span-2">
              <input type="checkbox" checked={form.autoPickOn} onChange={(e) => set("autoPickOn", e.target.checked)} disabled={locked("autoPick")} className="accent-green-700" /> Pick the next edition&apos;s questions automatically
            </label>
          )}
        </div>
        {form.recurrence !== "none" && form.autoPickOn && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="How many questions" htmlFor="ap-count">
              <input id="ap-count" type="number" min={1} max={100} value={form.autoPickCount} onChange={(e) => set("autoPickCount", Number(e.target.value))} className={INPUT} />
            </Field>
            <Field label="Subjects (codes, comma-separated)" htmlFor="ap-subjects" hint="e.g. mathematics, english_language">
              <input id="ap-subjects" value={form.autoPickSubjects} onChange={(e) => set("autoPickSubjects", e.target.value)} className={INPUT} />
            </Field>
            <Field label="Difficulties (optional)" htmlFor="ap-diff" hint="easy, medium, hard">
              <input id="ap-diff" value={form.autoPickDifficulties} onChange={(e) => set("autoPickDifficulties", e.target.value)} className={INPUT} />
            </Field>
          </div>
        )}
      </section>

      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving || form.title.trim().length < 3} className="inline-flex items-center gap-2 rounded-xl bg-green-800 px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-green-700 disabled:opacity-50">
          {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />} {initial ? "Save changes" : "Create draft"}
        </button>
        {saved && <span role="status" className="text-[13px] text-green-700">Saved ✓</span>}
      </div>
    </div>
  );
}
