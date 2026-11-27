import type { AdminChallenge, AdminChallengeDetail, AutoPickFilters, ChallengeInput, Cadence, Recurrence } from "@/lib/api/challengesAdmin";
import type { ChallengeTheme } from "@/lib/api/challenges";

export interface PrizeRow {
  title: string;
  amountNaira: string;
  description: string;
}

export interface ChallengeForm {
  title: string;
  description: string;
  cadence: Cadence;
  examType: string;
  subject: string;
  theme: ChallengeTheme;
  registrationOpensAt: string; // datetime-local value ("" = at publish)
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  audience: "targeted" | "all";
  minTier: string;
  maxParticipants: string;
  pointsPerCorrect: number;
  penaltyPerWrong: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  leaderboardVisibility: "live" | "after_close";
  prizes: PrizeRow[];
  prizeNote: string;
  recurrence: Recurrence;
  autoPickOn: boolean;
  autoPickCount: number;
  autoPickSubjects: string; // comma separated
  autoPickDifficulties: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO instant -> the "YYYY-MM-DDTHH:mm" an <input type="datetime-local"> wants, in the admin's own time zone. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (read as the admin's local time) -> an ISO instant, or null when empty. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const csv = (s: string): string[] => s.split(",").map((x) => x.trim()).filter(Boolean);

export const EMPTY_FORM: ChallengeForm = {
  title: "",
  description: "",
  cadence: "one_off",
  examType: "",
  subject: "",
  theme: "emerald",
  registrationOpensAt: "",
  startsAt: "",
  endsAt: "",
  durationMinutes: 30,
  audience: "targeted",
  minTier: "",
  maxParticipants: "",
  pointsPerCorrect: 1,
  penaltyPerWrong: 0,
  shuffleQuestions: true,
  shuffleOptions: true,
  leaderboardVisibility: "live",
  prizes: [{ title: "", amountNaira: "", description: "" }],
  prizeNote: "",
  recurrence: "none",
  autoPickOn: false,
  autoPickCount: 20,
  autoPickSubjects: "",
  autoPickDifficulties: "",
};

export function formFromChallenge(c?: AdminChallenge | null): ChallengeForm {
  if (!c) return { ...EMPTY_FORM, prizes: EMPTY_FORM.prizes.map((p) => ({ ...p })) };
  return {
    title: c.title,
    description: c.description ?? "",
    cadence: c.cadence,
    examType: c.examType ?? "",
    subject: c.subject ?? "",
    theme: c.theme,
    registrationOpensAt: toLocalInput(c.registrationOpensAt),
    startsAt: toLocalInput(c.startsAt),
    endsAt: toLocalInput(c.endsAt),
    durationMinutes: c.durationMinutes,
    audience: c.audience,
    minTier: c.minTier ?? "",
    maxParticipants: c.maxParticipants ? String(c.maxParticipants) : "",
    pointsPerCorrect: Number(c.pointsPerCorrect),
    penaltyPerWrong: Number(c.penaltyPerWrong),
    shuffleQuestions: c.shuffleQuestions,
    shuffleOptions: c.shuffleOptions,
    leaderboardVisibility: c.leaderboardVisibility,
    prizes: c.prizes.length ? c.prizes.map((p) => ({ title: p.title, amountNaira: p.amountNaira ? String(p.amountNaira) : "", description: p.description ?? "" })) : [{ title: "", amountNaira: "", description: "" }],
    prizeNote: c.prizeNote ?? "",
    recurrence: c.recurrence,
    autoPickOn: !!c.autoPick,
    autoPickCount: c.autoPick?.count ?? 20,
    autoPickSubjects: c.autoPick?.subjects?.join(", ") ?? "",
    autoPickDifficulties: c.autoPick?.difficulties?.join(", ") ?? "",
  };
}

function autoPickOf(f: ChallengeForm): AutoPickFilters | null {
  if (!f.autoPickOn) return null;
  const out: AutoPickFilters = { count: Math.max(1, Math.round(f.autoPickCount) || 1) };
  if (f.examType) out.examType = f.examType;
  const subjects = csv(f.autoPickSubjects);
  const difficulties = csv(f.autoPickDifficulties);
  if (subjects.length) out.subjects = subjects;
  if (difficulties.length) out.difficulties = difficulties;
  return out;
}

/** Every field in the shape the API expects. Blank optional fields become null, which clears them. */
export function toInput(f: ChallengeForm): ChallengeInput {
  return {
    title: f.title.trim(),
    description: f.description.trim() || null,
    cadence: f.cadence,
    examType: f.examType || null,
    subject: f.subject.trim() || null,
    theme: f.theme,
    registrationOpensAt: fromLocalInput(f.registrationOpensAt),
    startsAt: fromLocalInput(f.startsAt),
    endsAt: fromLocalInput(f.endsAt),
    durationMinutes: Number(f.durationMinutes),
    audience: f.audience,
    minTier: f.minTier || null,
    maxParticipants: f.maxParticipants ? Number(f.maxParticipants) : null,
    pointsPerCorrect: Number(f.pointsPerCorrect),
    penaltyPerWrong: Number(f.penaltyPerWrong),
    shuffleQuestions: f.shuffleQuestions,
    shuffleOptions: f.shuffleOptions,
    leaderboardVisibility: f.leaderboardVisibility,
    prizes: f.prizes
      .filter((p) => p.title.trim())
      .map((p, i) => ({
        rank: i + 1,
        title: p.title.trim(),
        ...(p.description.trim() ? { description: p.description.trim() } : {}),
        ...(p.amountNaira.trim() && Number(p.amountNaira) > 0 ? { amountNaira: Number(p.amountNaira) } : {}),
      })),
    prizeNote: f.prizeNote.trim() || null,
    recurrence: f.recurrence,
    autoPick: autoPickOf(f),
  } as ChallengeInput;
}

/**
 * What to send. On create: everything. On update: ONLY the fields the admin actually changed — the server
 * rejects any locked field present in the request (even unchanged), so sending the whole form would fail on
 * every published challenge.
 */
export function buildPayload(form: ChallengeForm, initial?: ChallengeForm): ChallengeInput {
  const next = toInput(form);
  if (!initial) return next;
  const before = toInput(initial) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next as Record<string, unknown>)) {
    if (JSON.stringify(v) !== JSON.stringify(before[k])) out[k] = v;
  }
  return out as ChallengeInput;
}

/** Fields an admin may still change after publishing — mirrors the server's rule. */
export const EDITABLE_AFTER_PUBLISH: Record<string, readonly string[]> = {
  scheduled: ["title", "description", "theme", "prizes", "prizeNote", "maxParticipants", "endsAt", "recurrence", "autoPick"],
  live: ["title", "description", "theme", "prizeNote", "endsAt", "recurrence", "autoPick"],
  finalizing: [],
  completed: ["prizeNote", "description", "recurrence", "autoPick"],
  cancelled: [],
};

export function isLocked(status: string | undefined, field: string): boolean {
  if (!status || status === "draft") return false;
  return !(EDITABLE_AFTER_PUBLISH[status] ?? []).includes(field);
}

export interface ReadinessItem {
  label: string;
  done: boolean;
}

/** The "is it ready to publish?" checklist, so the admin sees what is missing before pressing Publish. */
export function readiness(c: Pick<AdminChallengeDetail, "title" | "startsAt" | "endsAt" | "durationMinutes" | "questionCount" | "prizes">, nowMs = Date.now()): { ready: boolean; items: ReadinessItem[] } {
  const start = c.startsAt ? Date.parse(c.startsAt) : NaN;
  const end = c.endsAt ? Date.parse(c.endsAt) : NaN;
  const windowOk = Number.isFinite(start) && Number.isFinite(end) && end > start && (end - start) / 60_000 >= c.durationMinutes;
  const items: ReadinessItem[] = [
    { label: "Has a title", done: c.title.trim().length >= 3 },
    { label: "Start and end are set", done: Number.isFinite(start) && Number.isFinite(end) },
    { label: "Starts at least a minute from now", done: Number.isFinite(start) && start >= nowMs + 60_000 },
    { label: `The window is at least as long as the ${c.durationMinutes}-minute timer`, done: windowOk },
    { label: "Has at least 3 questions", done: c.questionCount >= 3 },
    { label: "Prizes are set (optional but motivating)", done: c.prizes.length > 0 },
  ];
  // Prizes are encouraged, not required.
  return { ready: items.filter((i) => !i.label.startsWith("Prizes")).every((i) => i.done), items };
}
