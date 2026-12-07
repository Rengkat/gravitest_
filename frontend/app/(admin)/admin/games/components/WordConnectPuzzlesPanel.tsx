"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2, Wand2, X } from "lucide-react";
import type { WordConnectDifficulty } from "@/lib/api/games";
import { autoLayoutWc, type WcAdminPuzzle, type WcAdminWord } from "@/lib/api/admin-games";
import {
  useDeleteWcPuzzle,
  useSaveWcPuzzle,
  useToggleWcPuzzle,
  useWcCoverage,
  useWcPuzzles,
} from "@/lib/hooks/useAdminWordConnect";
import { Label, inputCls, SectionTitle } from "./Primitives";

const DIFFS: WordConnectDifficulty[] = ["easy", "medium", "hard"];
const MAX_GRID = 10;
const MIN_WORDS = 2;
const MAX_WORDS = 8;

const DIFF_STYLE: Record<WordConnectDifficulty, string> = {
  easy: "bg-green-100 text-green-700",
  medium: "bg-amber-100 text-amber-700",
  hard: "bg-red-100 text-red-700",
};

function describeError(e: unknown): string[] {
  const data = (e as { response?: { data?: { message?: unknown; errors?: unknown } } }).response?.data;
  if (Array.isArray(data?.errors)) return data.errors.map(String);
  const m = data?.message;
  if (Array.isArray(m)) return m.map(String);
  if (typeof m === "string") return [m];
  return ["Something went wrong. Please try again."];
}

// ═════════════════════════ PANEL ═════════════════════════
export function WordConnectPuzzlesPanel({ onClose }: { onClose: () => void }) {
  const [subjectKey, setSubjectKey] = useState("");
  const [difficulty, setDifficulty] = useState<WordConnectDifficulty | "">("");
  const [status, setStatus] = useState<"" | "true" | "false">("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<WcAdminPuzzle | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const query = {
    subjectKey: subjectKey || undefined,
    difficulty: difficulty || undefined,
    isActive: status === "" ? undefined : status === "true",
    search: search.trim() || undefined,
    page,
    limit: 12,
  };
  const list = useWcPuzzles(query);
  const coverage = useWcCoverage();
  const toggle = useToggleWcPuzzle();
  const del = useDeleteWcPuzzle();

  const totalActive = coverage.data?.subjects.reduce((n, s) => n + s.active, 0) ?? 0;

  const remove = (p: WcAdminPuzzle) => {
    const retire = !!p.seedKey || p.timesPlayed > 0;
    const msg = retire
      ? "This puzzle has been played (or ships with the app), so it will be retired instead of deleted. Continue?"
      : "Delete this puzzle permanently?";
    if (!window.confirm(msg)) return;
    del.mutate(p.id, {
      onSuccess: (r) => setNotice(r.deleted ? "Puzzle deleted." : "Puzzle retired (hidden from players)."),
      onError: (e) => setNotice(describeError(e)[0]),
    });
  };

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Puzzles</h2>
          <p className="text-[12px] text-text-muted">
            {coverage.data
              ? `${totalActive.toLocaleString()} active puzzles across ${coverage.data.subjects.length} subjects`
              : "Word Connect content"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing("new")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-800 text-white text-[12px] font-semibold hover:bg-green-700">
            <Plus size={14} /> New puzzle
          </button>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
        {/* Filters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            title="subject"
            value={subjectKey}
            onChange={(e) => {
              setSubjectKey(e.target.value);
              setPage(1);
            }}
            className={inputCls}>
            <option value="">All subjects</option>
            {coverage.data?.subjects.map((s) => (
              <option key={s.subjectKey} value={s.subjectKey}>
                {s.icon} {s.subjectName} ({s.active})
              </option>
            ))}
          </select>
          <select
            title="difficulty"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value as WordConnectDifficulty | "");
              setPage(1);
            }}
            className={inputCls}>
            <option value="">Any difficulty</option>
            {DIFFS.map((d) => (
              <option key={d} value={d} className="capitalize">
                {d}
              </option>
            ))}
          </select>
          <select
            title="status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "" | "true" | "false");
              setPage(1);
            }}
            className={inputCls}>
            <option value="">Active &amp; retired</option>
            <option value="true">Active only</option>
            <option value="false">Retired only</option>
          </select>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search words or clues"
              className={`${inputCls} pl-8`}
            />
          </div>
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-xl bg-green-50 px-4 py-2 text-[12px] text-green-800">
            {notice}
            <button onClick={() => setNotice(null)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}

        {/* List */}
        {list.isLoading ? (
          <p className="text-[13px] text-text-muted">Loading…</p>
        ) : list.isError || !list.data ? (
          <p className="text-[13px] text-red-600">
            Couldn’t load puzzles.{" "}
            <button className="underline" onClick={() => void list.refetch()}>
              Retry
            </button>
          </p>
        ) : list.data.items.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-text-muted">No puzzles match these filters.</p>
        ) : (
          <ul className={`space-y-2 ${list.isFetching ? "opacity-70" : ""}`}>
            {list.data.items.map((p) => (
              <li
                key={p.id}
                className={`flex items-center gap-3 rounded-xl border p-3 ${
                  p.isActive ? "border-gray-100" : "border-dashed border-gray-300 bg-gray-50"
                }`}>
                <span className="text-xl">{p.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-green-900">{p.subjectName}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${DIFF_STYLE[p.difficulty]}`}>
                      {p.difficulty}
                    </span>
                    {!p.isActive && (
                      <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold text-gray-600">
                        Retired
                      </span>
                    )}
                    {p.seedKey === null && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                        Custom
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[12px] text-text-muted">{p.words.map((w) => w.word).join(" · ")}</p>
                  <p className="text-[11px] text-text-muted">
                    {p.timesPlayed.toLocaleString()} plays
                    {p.timesPlayed > 0 ? ` · ${Math.round((p.timesCleared / p.timesPlayed) * 100)}% cleared` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    title={p.isActive ? "Retire" : "Reactivate"}
                    onClick={() => toggle.mutate({ id: p.id, isActive: !p.isActive })}
                    className="rounded-lg p-2 hover:bg-gray-100">
                    {p.isActive ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button title="Edit" onClick={() => setEditing(p)} className="rounded-lg p-2 hover:bg-gray-100">
                    <Pencil size={15} />
                  </button>
                  <button title="Delete" onClick={() => remove(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50">
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {list.data && list.data.totalPages > 1 && (
          <div className="flex items-center justify-between pt-1 text-[12px]">
            <button
              disabled={page <= 1}
              onClick={() => setPage((n) => n - 1)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold disabled:opacity-40">
              Prev
            </button>
            <span className="text-text-muted">
              Page {list.data.page} of {list.data.totalPages} · {list.data.total} puzzles
            </span>
            <button
              disabled={page >= list.data.totalPages}
              onClick={() => setPage((n) => n + 1)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold disabled:opacity-40">
              Next
            </button>
          </div>
        )}
      </div>

      {editing && (
        <PuzzleEditor
          puzzle={editing === "new" ? null : editing}
          subjects={coverage.data?.allSubjects ?? []}
          defaultSubject={subjectKey}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setNotice(msg);
          }}
        />
      )}
    </div>
  );
}

// ═════════════════════════ EDITOR ═════════════════════════
interface Row {
  word: string;
  clue: string;
  dir: "h" | "v";
  row: number;
  col: number;
}

const blankRow = (i: number): Row => ({ word: "", clue: "", dir: i % 2 === 0 ? "h" : "v", row: 0, col: 0 });

function PuzzleEditor({
  puzzle,
  subjects,
  defaultSubject,
  onClose,
  onSaved,
}: {
  puzzle: WcAdminPuzzle | null;
  subjects: Array<{ key: string; name: string }>;
  defaultSubject: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [subjectKey, setSubjectKey] = useState(puzzle?.subjectKey ?? defaultSubject);
  const [difficulty, setDifficulty] = useState<WordConnectDifficulty>(puzzle?.difficulty ?? "medium");
  const [rows, setRows] = useState<Row[]>(
    puzzle
      ? puzzle.words.map((w: WcAdminWord) => ({ ...w }))
      : [blankRow(0), blankRow(1), blankRow(2), blankRow(3)],
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const save = useSaveWcPuzzle();

  const update = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  // Live preview: letters per cell, and which cells disagree.
  const preview = useMemo(() => {
    const cells = new Map<string, { letter: string; clash: boolean }>();
    let maxR = 0;
    let maxC = 0;
    rows.forEach((r) => {
      const w = r.word.trim().toUpperCase();
      for (let i = 0; i < w.length; i++) {
        const rr = r.dir === "h" ? r.row : r.row + i;
        const cc = r.dir === "h" ? r.col + i : r.col;
        maxR = Math.max(maxR, rr + 1);
        maxC = Math.max(maxC, cc + 1);
        const k = `${rr},${cc}`;
        const ex = cells.get(k);
        if (ex && ex.letter !== w[i]) cells.set(k, { letter: w[i], clash: true });
        else if (!ex) cells.set(k, { letter: w[i], clash: false });
      }
    });
    return { cells, rows: maxR, cols: maxC };
  }, [rows]);

  const filled = rows.filter((r) => r.word.trim());

  const arrange = async () => {
    const words = filled.map((r) => ({ word: r.word.trim().toUpperCase(), clue: r.clue.trim() }));
    if (words.length < MIN_WORDS) {
      setErrors([`Enter at least ${MIN_WORDS} words first.`]);
      return;
    }
    setLayoutBusy(true);
    setErrors([]);
    try {
      const res = await autoLayoutWc(words);
      const byWord = new Map(res.words.map((w) => [w.word, w]));
      setRows((rs) =>
        rs.map((r) => {
          const placed = byWord.get(r.word.trim().toUpperCase());
          return placed ? { ...r, dir: placed.dir, row: placed.row, col: placed.col } : r;
        }),
      );
      if (res.unplaced.length) {
        setErrors([
          `Couldn’t connect: ${res.unplaced.join(", ")}. Each word must share a letter with another.`,
        ]);
      }
    } catch (e) {
      setErrors(describeError(e));
    } finally {
      setLayoutBusy(false);
    }
  };

  const submit = () => {
    setErrors([]);
    if (!subjectKey) {
      setErrors(["Choose a subject."]);
      return;
    }
    save.mutate(
      {
        id: puzzle?.id,
        body: {
          subjectKey,
          difficulty,
          words: filled.map((r) => ({
            word: r.word.trim().toUpperCase(),
            clue: r.clue.trim(),
            dir: r.dir,
            row: r.row,
            col: r.col,
          })),
        },
      },
      {
        onSuccess: () => onSaved(puzzle ? "Puzzle updated." : "Puzzle created."),
        onError: (e) => setErrors(describeError(e)),
      },
    );
  };

  const tooBig = preview.rows > MAX_GRID || preview.cols > MAX_GRID;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <h3 className="font-serif text-lg text-green-900">{puzzle ? "Edit puzzle" : "New puzzle"}</h3>
          <button title="close" onClick={onClose} className="rounded-lg p-2 hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Subject</Label>
              <select title="subject" value={subjectKey} onChange={(e) => setSubjectKey(e.target.value)} className={inputCls}>
                <option value="">Choose…</option>
                {subjects.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Difficulty</Label>
              <div className="flex gap-2">
                {DIFFS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`flex-1 rounded-xl border px-3 py-2.5 text-[12px] font-semibold capitalize ${
                      difficulty === d ? "border-green-500 bg-green-50 text-green-900" : "border-gray-200 text-text-muted"
                    }`}>
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <SectionTitle>Words &amp; clues</SectionTitle>
              <button
                type="button"
                onClick={() => void arrange()}
                disabled={layoutBusy}
                className="mb-3 flex items-center gap-1.5 rounded-lg border border-green-300 px-3 py-1.5 text-[12px] font-semibold text-green-800 hover:bg-green-50 disabled:opacity-50">
                <Wand2 size={13} /> {layoutBusy ? "Arranging…" : "Auto-arrange"}
              </button>
            </div>
            <p className="-mt-1 mb-3 text-[11px] text-text-muted">
              Type the words and clues, then Auto-arrange to place them so they cross on shared letters
              (or set direction, row and column yourself). Rows and columns start at 0.
            </p>
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-12 items-center gap-2">
                  <input
                    value={r.word}
                    onChange={(e) => update(i, { word: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
                    placeholder="WORD"
                    maxLength={12}
                    className={`${inputCls} col-span-3 font-mono tracking-wider`}
                  />
                  <input
                    value={r.clue}
                    onChange={(e) => update(i, { clue: e.target.value })}
                    placeholder="Clue (must not contain the word)"
                    className={`${inputCls} col-span-5`}
                  />
                  <select
                    title="direction"
                    value={r.dir}
                    onChange={(e) => update(i, { dir: e.target.value as "h" | "v" })}
                    className={`${inputCls} col-span-2 px-2`}>
                    <option value="h">→ Across</option>
                    <option value="v">↓ Down</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={MAX_GRID - 1}
                    title="row"
                    value={r.row}
                    onChange={(e) => update(i, { row: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                    className={`${inputCls} col-span-1 px-2`}
                  />
                  <div className="col-span-1 flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={MAX_GRID - 1}
                      title="column"
                      value={r.col}
                      onChange={(e) => update(i, { col: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                      className={`${inputCls} px-2`}
                    />
                    {rows.length > MIN_WORDS && (
                      <button
                        title="Remove word"
                        onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}
                        className="text-red-500">
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {rows.length < MAX_WORDS && (
              <button
                type="button"
                onClick={() => setRows((rs) => [...rs, blankRow(rs.length)])}
                className="mt-2 text-[12px] font-semibold text-green-700">
                + Add word
              </button>
            )}
          </div>

          {preview.cells.size > 0 && (
            <div>
              <SectionTitle>
                Preview ({preview.rows}×{preview.cols})
              </SectionTitle>
              <div className="overflow-x-auto rounded-xl bg-gray-50 p-3">
                <div className="inline-grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${preview.cols}, 28px)` }}>
                  {Array.from({ length: preview.rows * preview.cols }, (_, idx) => {
                    const r = Math.floor(idx / preview.cols);
                    const c = idx % preview.cols;
                    const cell = preview.cells.get(`${r},${c}`);
                    return (
                      <div
                        key={idx}
                        className={`grid h-7 w-7 place-items-center rounded text-[12px] font-bold ${
                          !cell
                            ? "bg-transparent"
                            : cell.clash
                              ? "bg-red-200 text-red-800"
                              : "bg-green-100 text-green-900"
                        }`}>
                        {cell?.letter}
                      </div>
                    );
                  })}
                </div>
              </div>
              {tooBig && (
                <p className="mt-1 text-[11px] text-red-600">
                  The grid can be at most {MAX_GRID}×{MAX_GRID}.
                </p>
              )}
            </div>
          )}

          {errors.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-red-50 p-3 text-[12px] text-red-700" role="alert">
              {errors.map((e, i) => (
                <li key={i}>• {e}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <button onClick={onClose} className="rounded-xl border border-gray-200 px-5 py-2.5 text-[13px] font-semibold text-text-muted">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={save.isPending}
            className="rounded-xl bg-green-800 px-5 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50">
            {save.isPending ? "Saving…" : puzzle ? "Save changes" : "Create puzzle"}
          </button>
        </div>
      </div>
    </div>
  );
}
