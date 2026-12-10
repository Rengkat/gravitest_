"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import * as koi from "@/lib/api/admin-koi";
import { extractErrorMessage } from "@/lib/api/client";
import { Label, Toggle, inputCls } from "./Primitives";

// ── Field specs: each content type is described once and rendered by one editor ──
type Field =
  | { key: string; label: string; type: "text" | "number"; help?: string }
  | { key: string; label: string; type: "textarea"; help?: string }
  | { key: string; label: string; type: "checkbox" }
  | { key: string; label: string; type: "select"; options: { value: string; label: string }[] }
  | { key: string; label: string; type: "options"; count: number }
  | { key: string; label: string; type: "tags"; options: string[]; help?: string }
  | { key: string; label: string; type: "variants"; help?: string };

type Row = Record<string, unknown> & { id: string; isActive: boolean };

interface TabSpec {
  kind: koi.ContentKind;
  title: string;
  blurb: string;
  fields: Field[];
  rowTitle: (r: Row) => string;
  rowSub: (r: Row) => string;
  /** Build the request body from the form values (a place to derive fields, e.g. a case's name from its region). */
  toBody?: (values: Record<string, unknown>, ctx: Ctx) => Record<string, unknown>;
  blank: Record<string, unknown>;
}

interface Ctx {
  regions: koi.KoiRegion[];
}

const CLUE_LABELS: Record<koi.ClueField, string> = { clueCulture: "Culture", clueFood: "Food", clueLandmark: "Landmark", clueLanguage: "Language", clueMineral: "Mineral" };
const MAX_VARIANTS = 8;
const variantCount = (r: Record<string, unknown>) =>
  Object.values((r.clueVariants as Record<string, string[]> | undefined) ?? {}).reduce((n, l) => n + (l?.length ?? 0), 0);

const ZONES = ["nw", "ne", "nc", "sw", "se", "ss"].map((z) => ({ value: z, label: z.toUpperCase() }));

function specs(ctx: Ctx, editingId: string | null): TabSpec[] {
  const free = ctx.regions.filter((r) => !r.caseId || r.caseId === editingId);
  return [
    {
      kind: "cases",
      title: "Locations",
      blurb: "Each location is a state on the map with its clues. A game deals states from the active ones.",
      fields: [
        { key: "regionKey", label: "Map region", type: "select", options: [{ value: "", label: "Choose a region…" }, ...free.map((r) => ({ value: r.key, label: r.name }))] },
        { key: "capital", label: "Capital", type: "text" },
        { key: "zone", label: "Zone", type: "select", options: ZONES },
        { key: "slogan", label: "Slogan", type: "text" },
        { key: "minerals", label: "Minerals", type: "text" },
        { key: "notable", label: "Notable for", type: "text" },
        { key: "clueCulture", label: "Culture clue", type: "textarea", help: "<strong> and <em> are allowed; other markup is shown as text." },
        { key: "clueFood", label: "Food clue", type: "textarea" },
        { key: "clueLandmark", label: "Landmark clue", type: "textarea" },
        { key: "clueLanguage", label: "Language clue", type: "textarea" },
        { key: "clueMineral", label: "Mineral clue", type: "textarea" },
        { key: "extraHint", label: "Extra hint", type: "textarea" },
        { key: "clueVariants", label: "Alternative clue wordings", type: "variants", help: "Optional. Each game shows the main clue or one of these, so returning players don't always read the same sentence. Same facts, different words." },
        { key: "wrongAnswers", label: "Decoy states (shown as wrong options)", type: "tags", options: ctx.regions.map((r) => r.name), help: "Pick plausible neighbours. The game tops up with random states if there are too few." },
        { key: "isActive", label: "Active", type: "checkbox" },
      ],
      rowTitle: (r) => String(r.name),
      rowSub: (r) => `${String(r.capital)} · ${String(r.zone).toUpperCase()}${r.regionKey ? "" : " · NOT LINKED TO THE MAP"}${variantCount(r) ? ` · ${variantCount(r)} alt clue${variantCount(r) === 1 ? "" : "s"}` : ""}`,
      toBody: (v, c) => {
        const region = c.regions.find((x) => x.key === v.regionKey);
        return { ...v, name: region?.name ?? v.name, wrongAnswers: v.wrongAnswers ?? [] };
      },
      blank: { regionKey: "", capital: "", zone: "sw", slogan: "", minerals: "", notable: "", clueCulture: "", clueFood: "", clueLandmark: "", clueLanguage: "", clueMineral: "", extraHint: "", clueVariants: {}, wrongAnswers: [], isActive: true },
    },
    {
      kind: "interrogations",
      title: "Interrogations",
      blurb: "Witness questions offered every few states. A correct answer earns a free hint.",
      fields: [
        { key: "question", label: "Question", type: "textarea" },
        { key: "options", label: "Answer options", type: "options", count: 4 },
        { key: "correctIndex", label: "Correct option", type: "select", options: [0, 1, 2, 3].map((i) => ({ value: String(i), label: `Option ${"ABCD"[i]}` })) },
        { key: "witnessName", label: "Witness name", type: "text" },
        { key: "witnessRole", label: "Witness role", type: "text" },
        { key: "witnessSvg", label: "Witness avatar (SVG, optional)", type: "textarea", help: "A plain <svg> only: no scripts or external links." },
        { key: "isActive", label: "Active", type: "checkbox" },
      ],
      rowTitle: (r) => String(r.question),
      rowSub: (r) => `${String(r.witnessName)} · ${String(r.witnessRole)}`,
      blank: { question: "", options: ["", "", "", ""], correctIndex: 0, witnessName: "", witnessRole: "", witnessSvg: "", isActive: true },
    },
    {
      kind: "artifacts",
      title: "Artifacts",
      blurb: "Recovered one per correct answer, in this order.",
      fields: [
        { key: "name", label: "Name", type: "text" },
        { key: "sortOrder", label: "Order", type: "number" },
        { key: "iconSvg", label: "Icon (SVG, optional)", type: "textarea", help: "A plain <svg> only." },
        { key: "isActive", label: "Active", type: "checkbox" },
      ],
      rowTitle: (r) => String(r.name),
      rowSub: (r) => `Order ${String(r.sortOrder)}`,
      blank: { name: "", sortOrder: 0, iconSvg: "", isActive: true },
    },
    {
      kind: "witnesses",
      title: "Witnesses",
      blurb: "Who “reports” each clue; the game cycles through them by state.",
      fields: [
        { key: "label", label: "Label (e.g. “A nervous market woman”)", type: "text" },
        { key: "sortOrder", label: "Order", type: "number" },
        { key: "avatarSvg", label: "Avatar (SVG, optional)", type: "textarea", help: "A plain <svg> only." },
        { key: "isActive", label: "Active", type: "checkbox" },
      ],
      rowTitle: (r) => String(r.label),
      rowSub: (r) => `Order ${String(r.sortOrder)}`,
      blank: { label: "", sortOrder: 0, avatarSvg: "", isActive: true },
    },
  ];
}

export function KoiContentPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<koi.ContentKind>("cases");
  const [regions, setRegions] = useState<koi.KoiRegion[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; values: Record<string, unknown> } | null>(null);
  const [busy, setBusy] = useState(false);

  const ctx: Ctx = { regions };
  const spec = specs(ctx, editing?.id ?? null).find((s) => s.kind === tab)!;

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const [list, regs] = await Promise.all([koi.listContent<Row>(tab), koi.getKoiRegions()]);
      setRows(list);
      setRegions(regs);
    } catch (e) {
      setError(extractErrorMessage(e));
    }
  }, [tab]);
  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(r: Row | null) {
    setNotice(null);
    setError(null);
    if (!r) return setEditing({ id: null, values: { ...spec.blank } });
    const values: Record<string, unknown> = {};
    for (const f of spec.fields) {
      const v = r[f.key];
      values[f.key] = f.type === "select" && typeof v === "number" ? String(v) : (v ?? (f.type === "tags" ? [] : f.type === "checkbox" ? false : f.type === "variants" ? {} : ""));
    }
    setEditing({ id: r.id, values });
  }

  async function save() {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      let body = spec.toBody ? spec.toBody(editing.values, ctx) : { ...editing.values };
      // Selects hold strings; numeric fields go to the API as numbers. Empty optional text becomes null.
      body = Object.fromEntries(
        Object.entries(body).map(([k, v]) => {
          if (k === "correctIndex" || k === "sortOrder") return [k, Number(v)];
          if ((k === "witnessSvg" || k === "iconSvg" || k === "avatarSvg") && !String(v ?? "").trim()) return [k, null];
          return [k, v];
        }),
      );
      if (editing.id) await koi.updateContent(tab, editing.id, body);
      else await koi.createContent(tab, body);
      setEditing(null);
      setNotice("Saved.");
      await load();
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(r: Row) {
    try {
      await koi.updateContent(tab, r.id, { isActive: !r.isActive });
      await load();
    } catch (e) {
      setError(extractErrorMessage(e));
    }
  }

  async function remove(r: Row) {
    if (!window.confirm(`Delete "${spec.rowTitle(r)}"? This cannot be undone.`)) return;
    try {
      await koi.deleteContent(tab, r.id);
      setNotice("Deleted.");
      await load();
    } catch (e) {
      setError(extractErrorMessage(e));
    }
  }

  const set = (key: string, value: unknown) => setEditing((cur) => (cur ? { ...cur, values: { ...cur.values, [key]: value } } : cur));

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Game Content</h2>
          <p className="text-[12px] text-text-muted">Where is Madam Koi Koi?</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100">
          <X size={18} />
        </button>
      </div>

      <div className="flex gap-1 px-6 pt-4 border-b flex-wrap" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        {(["cases", "interrogations", "artifacts", "witnesses"] as const).map((k) => {
          const t = specs(ctx, null).find((s) => s.kind === k)!;
          return (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                setEditing(null);
                setNotice(null);
              }}
              className={`px-4 py-2 text-[13px] font-semibold rounded-t-lg border-b-2 ${tab === k ? "border-green-600 text-green-800" : "border-transparent text-gray-400 hover:text-gray-600"}`}>
              {t.title}
            </button>
          );
        })}
      </div>

      <div className="p-6">
        <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
          <p className="text-[13px] text-gray-600 max-w-xl">{spec.blurb}</p>
          <button onClick={() => startEdit(null)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-800 text-white text-[13px] font-semibold hover:bg-green-700">
            <Plus size={14} /> Add
          </button>
        </div>

        {notice && (
          <p className="text-[12px] text-green-700 flex items-center gap-1.5 mb-3">
            <CheckCircle2 size={14} /> {notice}
          </p>
        )}
        {error && (
          <p className="text-[12px] text-red-600 flex items-start gap-1.5 mb-3">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}

        {editing && (
          <div className="mb-5 p-4 rounded-xl border border-green-200 bg-green-50/40 space-y-3">
            <p className="text-[13px] font-semibold text-green-900">{editing.id ? "Edit" : "Add"} {spec.title.toLowerCase().replace(/s$/, "")}</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {spec.fields.map((f) => {
                const v = editing.values[f.key];
                const wide = f.type === "textarea" || f.type === "tags" || f.type === "options" || f.type === "variants";
                return (
                  <div key={f.key} className={wide ? "sm:col-span-2" : ""}>
                    {f.type !== "checkbox" && <Label>{f.label}</Label>}
                    {f.type === "text" && <input className={inputCls} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />}
                    {f.type === "number" && <input type="number" className={inputCls} value={String(v ?? 0)} onChange={(e) => set(f.key, e.target.value)} />}
                    {f.type === "textarea" && <textarea className={`${inputCls} min-h-[64px] font-[inherit]`} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />}
                    {f.type === "select" && (
                      <select className={inputCls} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)}>
                        {f.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {f.type === "checkbox" && (
                      <div className="flex items-center gap-3 pt-1">
                        <Toggle checked={!!v} onChange={() => set(f.key, !v)} />
                        <span className="text-[13px] text-green-900 font-semibold">{f.label}</span>
                      </div>
                    )}
                    {f.type === "options" && (
                      <div className="grid sm:grid-cols-2 gap-2">
                        {Array.from({ length: f.count }, (_, i) => (
                          <input
                            key={i}
                            aria-label={`Option ${"ABCD"[i]}`}
                            placeholder={`Option ${"ABCD"[i]}`}
                            className={inputCls}
                            value={String((v as string[])?.[i] ?? "")}
                            onChange={(e) => {
                              const next = [...((v as string[]) ?? Array(f.count).fill(""))];
                              next[i] = e.target.value;
                              set(f.key, next);
                            }}
                          />
                        ))}
                      </div>
                    )}
                    {f.type === "tags" && (
                      <div className="max-h-40 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 p-2 rounded-lg border border-gray-200 bg-white">
                        {f.options.map((name) => {
                          const list = (v as string[]) ?? [];
                          return (
                            <label key={name} className="flex items-center gap-1.5 text-[12px] text-gray-700 cursor-pointer">
                              <input
                                type="checkbox"
                                className="accent-green-600"
                                checked={list.includes(name)}
                                onChange={() => set(f.key, list.includes(name) ? list.filter((x) => x !== name) : [...list, name])}
                              />
                              {name}
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {f.type === "variants" && (
                      <div className="space-y-2">
                        {koi.CLUE_FIELDS.map((cf) => {
                          const all = (v as Record<string, string[]> | undefined) ?? {};
                          const list = all[cf] ?? [];
                          const setList = (next: string[]) => set(f.key, { ...all, [cf]: next });
                          return (
                            <details key={cf} className="rounded-lg border border-gray-200 bg-white" open={list.length > 0}>
                              <summary className="cursor-pointer select-none px-3 py-2 text-[12px] font-semibold text-green-900 flex items-center justify-between">
                                {CLUE_LABELS[cf]} clue
                                <span className="text-[11px] font-normal text-text-muted">{list.length ? `${list.length} alternative${list.length === 1 ? "" : "s"}` : "none yet"}</span>
                              </summary>
                              <div className="px-3 pb-3 space-y-2">
                                {list.map((t, i) => (
                                  <div key={i} className="flex gap-2 items-start">
                                    <textarea className={`${inputCls} min-h-[56px] font-[inherit]`} maxLength={500} value={t} placeholder="Another way to say this clue…" onChange={(e) => setList(list.map((x, j) => (j === i ? e.target.value : x)))} />
                                    <button type="button" title="Remove" onClick={() => setList(list.filter((_, j) => j !== i))} className="p-1.5 rounded-lg hover:bg-red-50 text-text-muted hover:text-red-600"><Trash2 size={13} /></button>
                                  </div>
                                ))}
                                {list.length < MAX_VARIANTS && (
                                  <button type="button" onClick={() => setList([...list, ""])} className="text-[11px] font-semibold text-green-700 flex items-center gap-1"><Plus size={11} /> Add alternative</button>
                                )}
                              </div>
                            </details>
                          );
                        })}
                      </div>
                    )}
                    {"help" in f && f.help && <p className="text-[11px] text-text-muted mt-1">{f.help}</p>}
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditing(null)} disabled={busy} className="px-4 py-2 rounded-xl border text-[13px] font-semibold">
                Cancel
              </button>
              <button onClick={save} disabled={busy} className="flex items-center gap-2 px-5 py-2 rounded-xl bg-green-800 text-white text-[13px] font-semibold disabled:opacity-50">
                {busy && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            </div>
          </div>
        )}

        {!rows ? (
          <div className="py-8 flex items-center justify-center gap-2 text-gray-400 text-[13px]">
            <Loader2 size={16} className="animate-spin" /> Loading…
          </div>
        ) : rows.length === 0 ? (
          <p className="text-[13px] text-gray-400 py-6 text-center">Nothing here yet.</p>
        ) : (
          <div className="rounded-xl border border-gray-100 divide-y divide-gray-50">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <p className={`text-[13px] font-semibold truncate ${r.isActive ? "text-green-900" : "text-gray-400 line-through"}`}>{spec.rowTitle(r)}</p>
                  <p className="text-[11px] text-gray-500 truncate">{spec.rowSub(r)}</p>
                </div>
                <Toggle checked={r.isActive} onChange={() => void toggleActive(r)} />
                <button title="Edit" onClick={() => startEdit(r)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                  <Pencil size={14} />
                </button>
                <button title="Delete" onClick={() => void remove(r)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function KoiAnalyticsPanel({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<koi.KoiAdminStats | null>(null);
  const [ready, setReady] = useState<koi.KoiReadiness | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([koi.getKoiAdminStats(), koi.getKoiReadiness()])
      .then(([s, r]) => {
        setStats(s);
        setReady(r);
      })
      .catch((e) => setError(extractErrorMessage(e)));
  }, []);

  const cards = stats
    ? [
        { label: "Games finished", value: stats.plays.toLocaleString() },
        { label: "Players", value: stats.players.toLocaleString() },
        { label: "Average score", value: stats.avgScore.toLocaleString() },
        { label: "Win rate", value: `${stats.winRate}%` },
      ]
    : [];

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Analytics &amp; Readiness</h2>
          <p className="text-[12px] text-text-muted">Where is Madam Koi Koi?</p>
        </div>
        <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100">
          <X size={18} />
        </button>
      </div>
      {error ? (
        <p className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-[13px]">{error}</p>
      ) : !stats || !ready ? (
        <div className="p-10 flex items-center justify-center gap-2 text-gray-400 text-[13px]">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : (
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {cards.map((c) => (
              <div key={c.label} className="p-4 rounded-2xl border text-center" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                <p className="text-xl font-bold text-green-900">{c.value}</p>
                <p className="text-[11px] text-gray-400">{c.label}</p>
              </div>
            ))}
          </div>
          <div className={`p-4 rounded-xl text-[13px] ${ready.ready ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
            {ready.ready ? "Ready to play: a full game can be dealt." : (ready.reason ?? "Not ready.")}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[
              ["Playable locations", ready.playableCases],
              ["Map regions", ready.regions],
              ["Interrogations", ready.interrogations],
              ["Witnesses", ready.witnesses],
              ["Artifacts", ready.artifacts],
            ].map(([label, n]) => (
              <div key={String(label)} className="p-3 rounded-xl bg-gray-50">
                <p className="text-lg font-bold text-green-900">{n}</p>
                <p className="text-[11px] text-gray-500">{label}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
