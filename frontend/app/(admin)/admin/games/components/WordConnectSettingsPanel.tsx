"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import type { WcSettings } from "@/lib/api/admin-games";
import { useSaveWcSettings, useWcSettings } from "@/lib/hooks/useAdminWordConnect";
import { Toggle, Label, inputCls, SectionTitle } from "./Primitives";

const STATUSES: Array<{ value: WcSettings["status"]; label: string; hint: string }> = [
  { value: "active", label: "Active", hint: "Open to everyone" },
  { value: "beta", label: "Beta", hint: "Open, flagged as new" },
  { value: "maintenance", label: "Maintenance", hint: "Players see a maintenance notice" },
  { value: "disabled", label: "Disabled", hint: "Hidden from play" },
];

interface NumField {
  key: "livesPerLevel" | "baseReward" | "perfectBonus" | "levelsPerGame" | "tileCount" | "minDecoys";
  label: string;
  help: string;
  min: number;
  max: number;
}

const FIELDS: NumField[] = [
  { key: "livesPerLevel", label: "Hearts per level", help: "Wrong words allowed before a level ends (1–5)", min: 1, max: 5 },
  { key: "levelsPerGame", label: "Levels per game", help: "Puzzles in one run, easy → hard (1–30)", min: 1, max: 30 },
  { key: "baseReward", label: "Reward per word (₦)", help: "Cash for each correct word", min: 0, max: 100000 },
  { key: "perfectBonus", label: "Full-hearts bonus (₦)", help: "Extra when a word is solved with every heart left", min: 0, max: 100000 },
  { key: "tileCount", label: "Letter circles shown", help: "Answer letters + decoys (10–20)", min: 10, max: 20 },
  { key: "minDecoys", label: "Minimum decoy letters", help: "Wrong letters always mixed in (2–10)", min: 2, max: 10 },
];

export function WordConnectSettingsPanel({ onClose }: { onClose: () => void }) {
  const { data, isLoading, isError, refetch } = useWcSettings();
  const save = useSaveWcSettings();
  // The form is the server value with the admin's unsaved edits laid on top.
  const [draft, setDraft] = useState<Partial<WcSettings>>({});
  const [saved, setSaved] = useState(false);

  const form: WcSettings | null = data ? { ...data, ...draft } : null;
  const dirty = !!form && !!data && JSON.stringify(form) !== JSON.stringify(data);
  const patch = (p: Partial<WcSettings>) => {
    setDraft((d) => ({ ...d, ...p }));
    setSaved(false);
  };

  const submit = () => {
    if (!form) return;
    save.mutate(form, {
      onSuccess: () => {
        setDraft({});
        setSaved(true);
      },
    });
  };

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Game Settings</h2>
          <p className="text-[12px] text-text-muted">
            Word Connect — changes apply to new games straight away
          </p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <X size={18} />
        </button>
      </div>

      {isLoading || !form ? (
        <p className="p-6 text-[13px] text-text-muted">{isError ? "Couldn’t load settings." : "Loading…"}</p>
      ) : (
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {isError && (
            <button className="text-[12px] underline" onClick={() => void refetch()}>
              Retry
            </button>
          )}
          <div>
            <SectionTitle>Game status</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => patch({ status: s.value })}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    form.status === s.value
                      ? "border-green-500 bg-green-50"
                      : "border-gray-200 hover:border-green-300"
                  }`}>
                  <div className="text-[13px] font-semibold text-green-900">{s.label}</div>
                  <div className="text-[11px] text-text-muted">{s.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle>Rules &amp; rewards</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <Label>{f.label}</Label>
                  <input
                    type="number"
                    min={f.min}
                    max={f.max}
                    value={form[f.key]}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      patch({ [f.key]: Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, n)) : f.min });
                    }}
                    className={inputCls}
                  />
                  <p className="text-[11px] text-text-muted mt-1">{f.help}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-text-muted bg-gray-50 rounded-xl p-3">
              Preview: a perfect word earns ₦{(form.baseReward + form.perfectBonus).toLocaleString()}; a
              word solved after losing a heart earns ₦{form.baseReward.toLocaleString()}. A full run of{" "}
              {form.levelsPerGame} levels with {form.livesPerLevel} hearts each.
            </p>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-green-900">Monthly leaderboard</div>
              <div className="text-[11px] text-text-muted">Show the leaderboard to players</div>
            </div>
            <Toggle
              checked={form.leaderboardEnabled}
              onChange={() => patch({ leaderboardEnabled: !form.leaderboardEnabled })}
            />
          </div>

          <p className="text-[11px] text-text-muted">
            Games already in progress keep the rules they started with.
          </p>
        </div>
      )}

      <div
        className="flex items-center justify-end gap-3 px-6 py-4 border-t"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        {save.isError && <span className="text-[12px] text-red-600">Couldn’t save — please try again.</span>}
        {saved && !dirty && <span className="text-[12px] text-green-700">Saved ✓</span>}
        <button
          onClick={submit}
          disabled={!dirty || save.isPending}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold disabled:opacity-40">
          <Save size={14} /> {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}

