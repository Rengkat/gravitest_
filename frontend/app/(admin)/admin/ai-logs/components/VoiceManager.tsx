"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Pencil, Play, Plus, RefreshCw, Star, Trash2, X, XCircle } from "lucide-react";
import * as aiAdminApi from "@/lib/api/ai-admin";
import type { ElevenLabsVoice, VoiceDraft, VoicePreset, VoiceProvider, VoiceStatus } from "@/lib/api/ai-admin";
import { extractErrorMessage } from "@/lib/api/client";
import { EXAM_GROUPS, examLabel } from "@/lib/constants/exam-types";

const PROVIDER_LABEL: Record<VoiceProvider, string> = { openai: "OpenAI", elevenlabs: "ElevenLabs" };
// Same teaching-friendly ranges the server enforces (SPEED_RANGE).
const SPEED_RANGE: Record<VoiceProvider, [number, number]> = { openai: [0.5, 1.5], elevenlabs: [0.7, 1.2] };
const DEFAULT_MODEL: Record<VoiceProvider, string> = { openai: "gpt-4o-mini-tts", elevenlabs: "eleven_flash_v2_5" };
const SAMPLE = "Hello! I'm Sabi. Let's work through this one step at a time, and you'll see it's easier than it looks.";

const INPUT =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/30";
const LABEL = "mb-1.5 block text-[12px] font-semibold text-green-900";

/** Plays a server-synthesised sample. One at a time; clicking another stops the first. */
function usePreview() {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (key: string, draft: VoiceDraft) => {
      stop();
      setError(null);
      setBusyKey(key);
      try {
        const blob = await aiAdminApi.previewVoice({ ...draft, text: SAMPLE });
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = stop;
        await audio.play();
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setBusyKey(null);
      }
    },
    [stop],
  );

  return { busyKey, error, play };
}

function StatusChip({ ok, label }: { ok: boolean; label: string }) {
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ${
        ok ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"
      }`}>
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}

interface FormProps {
  status: VoiceStatus;
  initial?: VoicePreset;
  onSaved: (p: VoicePreset) => void;
  onCancel: () => void;
  preview: ReturnType<typeof usePreview>;
}

function VoiceForm({ status, initial, onSaved, onCancel, preview }: FormProps) {
  const editing = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [provider, setProvider] = useState<VoiceProvider>(initial?.provider ?? (status.providers.elevenlabs ? "elevenlabs" : "openai"));
  const [voiceId, setVoiceId] = useState(initial?.voiceId ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [speed, setSpeed] = useState(initial?.speed ?? 1);
  const [examType, setExamType] = useState(initial?.examType ?? "");
  const [makeDefault, setMakeDefault] = useState(false);
  const [elVoices, setElVoices] = useState<ElevenLabsVoice[] | null>(null);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [minSpeed, maxSpeed] = SPEED_RANGE[provider];
  const effectiveSpeed = Math.min(maxSpeed, Math.max(minSpeed, speed));

  const changeProvider = (p: VoiceProvider) => {
    setProvider(p);
    setVoiceId("");
    setModel("");
    setElVoices(null);
  };

  const loadElevenLabs = async () => {
    setLoadingVoices(true);
    setError(null);
    try {
      setElVoices(await aiAdminApi.listElevenLabsVoices());
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingVoices(false);
    }
  };

  const draft: VoiceDraft = { provider, voiceId: voiceId.trim(), model: model.trim() || undefined, speed: effectiveSpeed };
  const canSubmit = name.trim().length > 0 && voiceId.trim().length > 0 && !saving;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = editing
        ? await aiAdminApi.updateVoicePreset(initial!.id, { ...draft, name: name.trim() })
        : await aiAdminApi.createVoicePreset({
            ...draft,
            name: name.trim(),
            ...(examType ? { examType } : {}),
            ...(makeDefault ? { makeDefault: true } : {}),
          });
      onSaved(saved);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-green-200 bg-green-50/30 p-5" data-testid="voice-form">
      <div className="flex items-center justify-between">
        <h4 className="text-[15px] font-semibold text-green-900">{editing ? "Edit voice" : "Add a voice"}</h4>
        <button type="button" onClick={onCancel} aria-label="Close form" className="rounded-lg p-1.5 text-gray-500 hover:bg-white">
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[13px] text-red-600">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="voice-name" className={LABEL}>Name (only you see this)</label>
          <input id="voice-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Teacher Ada" maxLength={60} className={INPUT} />
        </div>
        <div>
          <label htmlFor="voice-provider" className={LABEL}>Provider</label>
          <select id="voice-provider" value={provider} onChange={(e) => changeProvider(e.target.value as VoiceProvider)} className={INPUT}>
            {(Object.keys(PROVIDER_LABEL) as VoiceProvider[]).map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABEL[p]}
                {status.providers[p] ? "" : " (no API key set)"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Voice */}
      {provider === "openai" ? (
        <div>
          <label htmlFor="voice-openai" className={LABEL}>Voice</label>
          <select id="voice-openai" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={INPUT}>
            <option value="">Choose a voice…</option>
            {status.openaiVoices.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="voice-eleven" className={LABEL}>Voice from your ElevenLabs account</label>
              <select
                id="voice-eleven"
                value={elVoices?.some((v) => v.voiceId === voiceId) ? voiceId : ""}
                onChange={(e) => {
                  const v = elVoices?.find((x) => x.voiceId === e.target.value);
                  if (!v) return;
                  setVoiceId(v.voiceId);
                  if (!name.trim()) setName(v.name);
                }}
                disabled={!elVoices}
                className={INPUT}>
                <option value="">{elVoices ? "Choose a voice…" : "Load your voices first →"}</option>
                {elVoices?.map((v) => (
                  <option key={v.voiceId} value={v.voiceId}>
                    {v.name}
                    {v.category && v.category !== "premade" ? ` — ${v.category}` : ""}
                    {v.accent ? ` · ${v.accent}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={loadElevenLabs}
              disabled={!status.providers.elevenlabs || loadingVoices}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[13px] text-green-900 hover:bg-cream disabled:opacity-50">
              {loadingVoices ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              Load my voices
            </button>
          </div>
          <div>
            <label htmlFor="voice-id" className={LABEL}>…or paste a voice ID (works for cloned and custom voices)</label>
            <input id="voice-id" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} placeholder="e.g. JBFqnCBsd6RMkjVDRZzb" className={`${INPUT} font-mono`} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="voice-model" className={LABEL}>Model (optional)</label>
          <input id="voice-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder={DEFAULT_MODEL[provider]} className={`${INPUT} font-mono`} />
        </div>
        <div>
          <label htmlFor="voice-speed" className={LABEL}>
            Speaking pace: <span className="tabular-nums">{effectiveSpeed.toFixed(2)}×</span>
          </label>
          <input
            id="voice-speed"
            type="range"
            min={minSpeed}
            max={maxSpeed}
            step={0.05}
            value={effectiveSpeed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="w-full accent-green-700"
          />
        </div>
      </div>

      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="voice-exam" className={LABEL}>Use this voice for</label>
            <select id="voice-exam" value={examType} onChange={(e) => setExamType(e.target.value)} className={INPUT}>
              <option value="">All exams</option>
              {EXAM_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label} only</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-green-900">
            <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="accent-green-700" />
            Make it the default for that scope
          </label>
        </div>
      )}

      {preview.error && <p role="alert" className="text-[12.5px] text-red-600">{preview.error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => preview.play("draft", draft)}
          disabled={!draft.voiceId || preview.busyKey === "draft"}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-[13px] text-green-900 hover:bg-cream disabled:opacity-50">
          {preview.busyKey === "draft" ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          Hear it
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!canSubmit}
          className="inline-flex items-center gap-2 rounded-xl bg-green-800 px-5 py-2 text-[13px] font-semibold text-white hover:bg-green-700 disabled:opacity-50">
          {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          {editing ? "Save changes" : "Add voice"}
        </button>
      </div>
    </div>
  );
}

export function VoiceManager() {
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [voices, setVoices] = useState<VoicePreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<"closed" | "new" | VoicePreset>("closed");
  const preview = usePreview();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, v] = await Promise.all([aiAdminApi.getVoiceStatus(), aiAdminApi.listVoicePresets()]);
      setStatus(s);
      setVoices(v);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Server-side changes (e.g. a new default clears the old one) are easiest to trust by reloading.
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading && !status) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 size={28} className="animate-spin text-green-700" aria-label="Loading voices" />
      </div>
    );
  }

  const anyProvider = !!status && (status.providers.openai || status.providers.elevenlabs);
  const ready = anyProvider && !!status?.storagePublic;
  const scopes = [...new Set(voices.map((v) => v.examType ?? ""))].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)));

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-600">{error}</div>}

      {status && (
        <div className="space-y-3 rounded-2xl border bg-white p-5" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <div className="flex flex-wrap gap-2">
            <StatusChip ok={status.providers.openai} label={status.providers.openai ? "OpenAI key set" : "OpenAI key missing"} />
            <StatusChip ok={status.providers.elevenlabs} label={status.providers.elevenlabs ? "ElevenLabs key set" : "ElevenLabs key missing"} />
            <StatusChip ok={status.storagePublic} label={status.storagePublic ? "Audio storage ready" : "Audio storage not public"} />
          </div>
          {!ready && (
            <p className="text-[12.5px] leading-relaxed text-amber-800">
              {!anyProvider && "Add OPENAI_API_KEY and/or ELEVENLABS_API_KEY to the server environment. "}
              {!status.storagePublic && "Narration is stored in your R2 bucket and played from its public URL, so R2_PUBLIC_BASE_URL must be set. "}
              Until then, lessons are narrated by each student&apos;s own browser voice — they still work.
            </p>
          )}
          {ready && (
            <p className="text-[12.5px] leading-relaxed text-text-muted">
              Each lesson is narrated once per voice, stored, and reused for every student. Changing a voice or its pace re-narrates lessons the next time they are opened.
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl border bg-white p-5 sm:p-6" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg text-green-900">Narration voices</h3>
            <p className="mt-1 text-[12px] text-text-muted">
              Pick who teaches. A voice for one exam overrides the general voice for that exam only.
            </p>
          </div>
          {form === "closed" && status && (
            <button
              type="button"
              onClick={() => setForm("new")}
              className="inline-flex items-center gap-2 rounded-xl bg-green-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-green-700">
              <Plus size={14} aria-hidden="true" /> Add voice
            </button>
          )}
        </div>

        {form !== "closed" && status && (
          <div className="mb-5">
            <VoiceForm
              status={status}
              initial={form === "new" ? undefined : form}
              preview={preview}
              onCancel={() => setForm("closed")}
              onSaved={() => {
                setForm("closed");
                void load();
              }}
            />
          </div>
        )}

        {voices.length === 0 ? (
          <p className="rounded-xl bg-cream px-4 py-6 text-center text-[13px] text-text-muted">
            No voices yet. Lessons use each student&apos;s browser voice until you add one.
          </p>
        ) : (
          <div className="space-y-5">
            {scopes.map((scope) => (
              <section key={scope || "all"} aria-label={`${examLabel(scope || null)} voices`}>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted">{examLabel(scope || null)}</h4>
                <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
                  {voices.filter((v) => (v.examType ?? "") === scope).map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="voice-row">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-semibold text-green-900">{v.name}</span>
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">{PROVIDER_LABEL[v.provider] ?? v.provider}</span>
                          {v.isDefault && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                              <Star size={10} aria-hidden="true" /> Default
                            </span>
                          )}
                          {!v.isActive && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">Off</span>}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11.5px] text-text-muted">
                          {v.voiceId} · {v.model ?? "default model"} · {Number(v.speed).toFixed(2)}×
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Hear ${v.name}`}
                          onClick={() => preview.play(v.id, { provider: v.provider, voiceId: v.voiceId, model: v.model ?? undefined, speed: Number(v.speed) })}
                          className="rounded-lg border border-gray-200 p-2 text-green-900 hover:bg-cream">
                          {preview.busyKey === v.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                        </button>
                        {!v.isDefault && v.isActive && (
                          <button type="button" onClick={() => act(() => aiAdminApi.setDefaultVoicePreset(v.id))} className="rounded-lg border border-gray-200 px-3 py-2 text-[12px] text-green-900 hover:bg-cream">
                            Make default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => act(() => aiAdminApi.updateVoicePreset(v.id, { isActive: !v.isActive }))}
                          className="rounded-lg border border-gray-200 px-3 py-2 text-[12px] text-green-900 hover:bg-cream">
                          {v.isActive ? "Turn off" : "Turn on"}
                        </button>
                        <button type="button" aria-label={`Edit ${v.name}`} onClick={() => setForm(v)} className="rounded-lg border border-gray-200 p-2 text-green-900 hover:bg-cream">
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${v.name}`}
                          onClick={() => {
                            if (window.confirm(`Delete “${v.name}”? Lessons will fall back to the next default, or the browser voice.`)) void act(() => aiAdminApi.deleteVoicePreset(v.id));
                          }}
                          className="rounded-lg border border-red-100 p-2 text-red-600 hover:bg-red-50">
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {preview.error && form === "closed" && <p role="alert" className="mt-3 text-[12.5px] text-red-600">{preview.error}</p>}
      </div>
    </div>
  );
}
