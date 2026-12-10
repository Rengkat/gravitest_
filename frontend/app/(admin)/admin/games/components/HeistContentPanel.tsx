"use client";

import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import {
  HEIST_CLASSES,
  checkHeistEquation,
  type HeistClass,
  type HeistEquation,
  type HeistEquationInput,
} from "@/lib/api/admin-heist";
import {
  useBulkHeistEquations,
  useDeleteHeistEquation,
  useHeistEquations,
  useHeistReadiness,
  useHeistSettings,
  useSaveHeistEquation,
  useToggleHeistEquation,
} from "@/lib/hooks/useAdminHeist";
import { extractErrorMessage } from "@/lib/api/client";
import { Label, Toggle, inputCls } from "./Primitives";

const PAGE = 15;

export function HeistContentPanel({ onClose }: { onClose: () => void }) {
  const [classLevel, setClassLevel] = useState<HeistClass | "">("");
  const [room, setRoom] = useState<number | "">("");
  const [active, setActive] = useState<"" | "true" | "false">("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<HeistEquation | "new" | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const { data: settings } = useHeistSettings();
  const { data: readiness } = useHeistReadiness();
  const { data, isLoading, isError, refetch, isFetching } = useHeistEquations({
    classLevel: classLevel || undefined,
    room: room || undefined,
    isActive: active === "" ? undefined : active === "true",
    search: search.trim() || undefined,
    page,
    limit: PAGE,
  });
  const toggle = useToggleHeistEquation();
  const del = useDeleteHeistEquation();
  const roomCount = settings?.roomCount ?? 5;
  const need = settings ? settings.roomCount * settings.doorsPerRoom : 25;

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const remove = (e: HeistEquation) => {
    const retire = !!e.seedKey || e.timesServed > 0;
    const msg = retire
      ? `"${e.equation}" has shipped with the game or been dealt to players, so it will be retired (hidden from games) instead of deleted. Continue?`
      : `Delete "${e.equation}"? This can't be undone.`;
    if (window.confirm(msg)) del.mutate(e.id);
  };

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b gap-3" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Equations</h2>
          <p className="text-[12px] text-text-muted">Each equation is one door. Players get a fresh random set every game.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setBulkOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-[12px] font-semibold text-text-muted hover:border-green-400 hover:text-green-800"><Upload size={13} /> Bulk import</button>
          <button onClick={() => setEditing("new")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-800 text-white text-[12px] font-semibold hover:bg-green-700"><Plus size={14} /> Add equation</button>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
      </div>

      <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
        {/* readiness */}
        <div>
          <p className="text-[12px] text-text-muted mb-2">A class is playable once it has {need} active equations ({settings?.doorsPerRoom ?? 5} per room is ideal).</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(readiness?.classes ?? []).map((c) => (
              <button key={c.key} onClick={() => reset(setClassLevel)(classLevel === c.key ? "" : c.key)}
                className={`text-left p-3 rounded-xl border transition-all ${classLevel === c.key ? "border-green-500 bg-green-50" : "border-gray-200 hover:border-green-300"}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-green-900">{c.key}</span>
                  {c.playable ? <CheckCircle2 size={14} className="text-green-600" /> : <AlertTriangle size={14} className="text-amber-500" />}
                </div>
                <div className="text-[11px] text-text-muted">{c.active} active · {HEIST_CLASSES.find((x) => x.key === c.key)?.description}</div>
                <div className="flex gap-1 mt-1.5">
                  {c.perRoom.map((n, i) => (
                    <span key={i} title={`Room ${i + 1}: ${n} equations`} className={`flex-1 text-center text-[9px] font-bold rounded ${n >= (settings?.doorsPerRoom ?? 5) ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{n}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
          {readiness && !readiness.ready && readiness.reason && <p className="mt-2 text-[12px] text-amber-700 bg-amber-50 rounded-xl px-3 py-2">{readiness.reason}</p>}
        </div>

        {/* filters */}
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} !w-auto flex-1 min-w-[160px]`} placeholder="Search equations…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
          <select title="room" className={`${inputCls} !w-auto`} value={room} onChange={(e) => reset(setRoom)(e.target.value ? Number(e.target.value) : "")}>
            <option value="">All rooms</option>
            {Array.from({ length: Math.max(roomCount, 1) }, (_, i) => <option key={i} value={i + 1}>Room {i + 1}</option>)}
          </select>
          <select title="status" className={`${inputCls} !w-auto`} value={active} onChange={(e) => reset(setActive)(e.target.value as "" | "true" | "false")}>
            <option value="">Active + retired</option><option value="true">Active</option><option value="false">Retired</option>
          </select>
        </div>

        {/* list */}
        {isLoading ? (
          <p className="text-[13px] text-text-muted">Loading…</p>
        ) : isError || !data ? (
          <p className="text-[13px] text-red-600">Couldn’t load equations. <button className="underline" onClick={() => void refetch()}>Retry</button></p>
        ) : data.items.length === 0 ? (
          <p className="text-[13px] text-text-muted bg-gray-50 rounded-xl p-4">No equations match. Add one, or clear the filters.</p>
        ) : (
          <div className={`overflow-x-auto rounded-xl border border-gray-100 ${isFetching ? "opacity-70" : ""}`}>
            <table className="w-full text-[12px]">
              <thead className="text-left text-text-muted bg-gray-50"><tr>
                <th className="p-3 font-semibold">Equation</th><th className="p-3 font-semibold">Class</th><th className="p-3 font-semibold text-center">Room</th><th className="p-3 font-semibold text-center">Steps</th><th className="p-3 font-semibold text-right">Solved</th><th className="p-3 font-semibold text-center">Live</th><th className="p-3" />
              </tr></thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.id} className={`border-t border-gray-100 ${e.isActive ? "" : "opacity-55"}`}>
                    <td className="p-3 font-mono font-semibold text-green-900">{e.equation}{e.seedKey && <span className="ml-2 text-[9px] font-sans font-semibold text-text-muted bg-gray-100 rounded px-1.5 py-0.5">built-in</span>}</td>
                    <td className="p-3">{e.classLevel}</td>
                    <td className="p-3 text-center">{e.room}</td>
                    <td className="p-3 text-center">{e.steps.length}</td>
                    <td className="p-3 text-right text-text-muted">{e.timesServed ? `${Math.round((e.timesSolved / e.timesServed) * 100)}% of ${e.timesServed}` : "—"}</td>
                    <td className="p-3 text-center"><Toggle checked={e.isActive} onChange={() => toggle.mutate({ id: e.id, isActive: !e.isActive })} /></td>
                    <td className="p-3 whitespace-nowrap text-right">
                      <button title="Edit" onClick={() => setEditing(e)} className="p-1.5 rounded-lg hover:bg-gray-100 text-text-muted"><Pencil size={14} /></button>
                      <button title="Delete or retire" onClick={() => remove(e)} className="p-1.5 rounded-lg hover:bg-red-50 text-text-muted hover:text-red-600"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(toggle.isError || del.isError) && <p className="text-[12px] text-red-600">{extractErrorMessage(toggle.error ?? del.error)}</p>}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 text-[12px]">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40">Previous</button>
            <span className="text-text-muted">Page {page} of {data.totalPages} · {data.total} equations</span>
            <button disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg border border-gray-200 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>

      {editing && <EquationEditor initial={editing === "new" ? null : editing} roomCount={roomCount} defaultClass={classLevel || "JSS1"} defaultRoom={room || 1} onClose={() => setEditing(null)} />}
      {bulkOpen && <BulkImport roomCount={roomCount} onClose={() => setBulkOpen(false)} />}
    </div>
  );
}

// ─── create / edit one equation ─────────────────────────────────────
function EquationEditor({ initial, roomCount, defaultClass, defaultRoom, onClose }: {
  initial: HeistEquation | null; roomCount: number; defaultClass: HeistClass; defaultRoom: number; onClose: () => void;
}) {
  const save = useSaveHeistEquation();
  const [classLevel, setClassLevel] = useState<HeistClass>(initial?.classLevel ?? defaultClass);
  const [room, setRoom] = useState(initial?.room ?? defaultRoom);
  const [equation, setEquation] = useState(initial?.equation ?? "");
  const [steps, setSteps] = useState<string[]>(initial?.steps ?? [""]);
  const [wrong, setWrong] = useState<string[]>(initial?.distractors ?? ["", ""]);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [check, setCheck] = useState<{ ok: boolean; warnings: string[] } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const clean = (l: string[]) => l.map((s) => s.trim());
  const setAt = (l: string[], set: (v: string[]) => void, i: number, v: string) => set(l.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    const n = [...steps];
    [n[i], n[j]] = [n[j], n[i]];
    setSteps(n);
    setCheck(null);
  };

  const problems = (): string | null => {
    const s = clean(steps), w = clean(wrong), eq = equation.trim();
    if (eq.length < 3) return "Type the equation (at least 3 characters).";
    if (s.some((x) => !x) || s.length < 1 || s.length > 4) return "Add 1 to 4 steps and fill them all in.";
    if (w.some((x) => !x) || w.length < 2 || w.length > 6) return "Add 2 to 6 wrong tiles and fill them all in.";
    if (new Set([...s, ...w]).size !== s.length + w.length) return "Every tile (steps and wrong tiles) must be different.";
    return null;
  };

  const runCheck = async () => {
    const p = problems();
    if (p) return setLocalError(p);
    setLocalError(null);
    try {
      setCheck(await checkHeistEquation(equation.trim(), clean(steps)));
    } catch (e) {
      setLocalError(extractErrorMessage(e));
    }
  };

  const submit = () => {
    const p = problems();
    if (p) return setLocalError(p);
    setLocalError(null);
    const body: HeistEquationInput = { classLevel, room, equation: equation.trim(), steps: clean(steps), distractors: clean(wrong), isActive };
    save.mutate({ id: initial?.id, body }, { onSuccess: onClose });
  };

  const listEditor = (label: string, list: string[], set: (v: string[]) => void, max: number, min: number, ordered: boolean, placeholder: string) => (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <Label>{label}</Label>
        {list.length < max && <button type="button" onClick={() => set([...list, ""])} className="text-[11px] font-semibold text-green-700 flex items-center gap-1 -mt-1"><Plus size={11} /> Add</button>}
      </div>
      <div className="space-y-2">
        {list.map((v, i) => (
          <div key={i} className="flex items-center gap-2">
            {ordered && <span className="w-5 text-[11px] font-bold text-text-muted text-center">{i + 1}</span>}
            <input className={`${inputCls} font-mono`} maxLength={40} placeholder={placeholder} value={v} onChange={(e) => { setAt(list, set, i, e.target.value); setCheck(null); }} />
            {ordered && <><button type="button" title="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30"><ArrowUp size={13} /></button>
              <button type="button" title="Move down" onClick={() => move(i, 1)} disabled={i === list.length - 1} className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30"><ArrowDown size={13} /></button></>}
            <button type="button" title="Remove" onClick={() => set(list.filter((_, j) => j !== i))} disabled={list.length <= min} className="p-1.5 rounded-lg hover:bg-red-50 text-text-muted disabled:opacity-30"><Trash2 size={13} /></button>
          </div>
        ))}
      </div>
    </div>
  );

  const err = localError ?? (save.isError ? extractErrorMessage(save.error) : null);
  const preview = [...clean(steps), ...clean(wrong)].filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-serif text-lg text-green-900">{initial ? "Edit equation" : "Add equation"}</h3>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Class</Label><select title="class" className={inputCls} value={classLevel} onChange={(e) => setClassLevel(e.target.value as HeistClass)}>{HEIST_CLASSES.map((c) => <option key={c.key} value={c.key}>{c.key} · {c.description}</option>)}</select></div>
            <div><Label>Room (harder as it rises)</Label><select title="room" className={inputCls} value={room} onChange={(e) => setRoom(Number(e.target.value))}>{Array.from({ length: roomCount }, (_, i) => <option key={i} value={i + 1}>Room {i + 1}</option>)}</select></div>
          </div>
          <div><Label>Equation shown on the door</Label><input className={`${inputCls} font-mono`} maxLength={60} placeholder="2x + 3 = 11" value={equation} onChange={(e) => { setEquation(e.target.value); setCheck(null); }} /></div>
          {listEditor("Correct steps, in order", steps, setSteps, 4, 1, true, "2x = 8")}
          {listEditor("Wrong tiles (tempting but incorrect)", wrong, setWrong, 6, 2, false, "x = 7")}

          {preview.length > 0 && (
            <div>
              <Label>What players will see</Label>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-gray-50 p-3">
                {preview.map((t, i) => <span key={i} className={`px-3 py-1 rounded-full text-[12px] font-bold font-mono text-white ${i < clean(steps).length ? "bg-orange-500" : "bg-orange-400/80"}`}>{t}</span>)}
              </div>
              <p className="text-[11px] text-text-muted mt-1">Shuffled in the game. Wrong tiles look the same as correct ones.</p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div><div className="text-[13px] font-semibold text-green-900">Live in games</div><div className="text-[11px] text-text-muted">Retired equations are never dealt</div></div>
            <Toggle checked={isActive} onChange={() => setIsActive(!isActive)} />
          </div>

          {check && (
            <div className={`rounded-xl px-3 py-2.5 text-[12px] ${check.ok ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
              {check.ok ? "The steps check out against the equation." : check.warnings.map((w, i) => <p key={i}>{w}</p>)}
              <p className="opacity-70 mt-1">This is a best-effort check. You can still save.</p>
            </div>
          )}
          {err && <p className="text-[12px] text-red-600">{err}</p>}
        </div>
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-gray-100">
          <button type="button" onClick={runCheck} className="px-4 py-2.5 rounded-xl border border-gray-200 text-[13px] font-semibold text-text-muted hover:border-green-400 hover:text-green-800">Check algebra</button>
          <button onClick={submit} disabled={save.isPending} className="px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold disabled:opacity-40">{save.isPending ? "Saving…" : initial ? "Save changes" : "Add equation"}</button>
        </div>
      </div>
    </div>
  );
}

// ─── bulk import ────────────────────────────────────────────────────
const SAMPLE = `JSS1 | 1 | x + 3 = 7 | x = 4 | x = 10; x = 3; x = 5
JSS2 | 2 | 2x + 3 = 11 | 2x = 8; x = 4 | x = 7; 2x = 14; x = 2`;

function parseRows(text: string, roomCount: number): { rows: Omit<HeistEquationInput, "isActive">[]; errors: string[] } {
  const rows: Omit<HeistEquationInput, "isActive">[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    if (!line.trim()) return;
    const [c, r, eq, steps, wrong] = line.split("|").map((p) => p.trim());
    const cls = (c ?? "").toUpperCase() as HeistClass;
    const room = parseInt(r ?? "", 10);
    const split = (s?: string) => (s ?? "").split(";").map((x) => x.trim()).filter(Boolean);
    if (!HEIST_CLASSES.some((x) => x.key === cls)) return errors.push(`Line ${idx + 1}: unknown class "${c}".`);
    if (!Number.isInteger(room) || room < 1 || room > roomCount) return errors.push(`Line ${idx + 1}: room must be 1 to ${roomCount}.`);
    if (!eq) return errors.push(`Line ${idx + 1}: missing the equation.`);
    rows.push({ classLevel: cls, room, equation: eq, steps: split(steps), distractors: split(wrong) });
  });
  return { rows, errors };
}

function BulkImport({ roomCount, onClose }: { roomCount: number; onClose: () => void }) {
  const bulk = useBulkHeistEquations();
  const [text, setText] = useState("");
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const result = bulk.data;

  const run = () => {
    const { rows, errors } = parseRows(text, roomCount);
    setParseErrors(errors);
    if (!rows.length) return;
    bulk.mutate(rows);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-serif text-lg text-green-900">Bulk import</h3>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-[12px] text-text-muted">One equation per line: <code className="bg-gray-100 rounded px-1">class | room | equation | steps | wrong tiles</code>. Separate steps, and wrong tiles, with semicolons. Duplicates are skipped.</p>
          <textarea className={`${inputCls} font-mono h-48`} placeholder={SAMPLE} value={text} onChange={(e) => setText(e.target.value)} />
          {parseErrors.length > 0 && <ul className="text-[12px] text-red-600 list-disc pl-5">{parseErrors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>}
          {bulk.isError && <p className="text-[12px] text-red-600">{extractErrorMessage(bulk.error)}</p>}
          {result && (
            <div className="rounded-xl bg-green-50 text-green-800 text-[12px] p-3">
              Added {result.created}, skipped {result.skipped} duplicate{result.skipped === 1 ? "" : "s"}{result.errors.length ? `, ${result.errors.length} with problems:` : "."}
              {result.errors.length > 0 && <ul className="list-disc pl-5 mt-1 text-amber-800">{result.errors.slice(0, 8).map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul>}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-100">
          <button onClick={onClose} className="px-4 py-2.5 rounded-xl border border-gray-200 text-[13px] font-semibold text-text-muted">Close</button>
          <button onClick={run} disabled={!text.trim() || bulk.isPending} className="px-5 py-2.5 rounded-xl bg-green-800 text-white text-[13px] font-semibold disabled:opacity-40">{bulk.isPending ? "Importing…" : "Import"}</button>
        </div>
      </div>
    </div>
  );
}
