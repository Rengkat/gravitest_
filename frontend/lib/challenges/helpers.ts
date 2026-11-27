import type { ChallengeCard, ChallengeTheme } from "@/lib/api/challenges";

/**
 * The student's clock is never trusted. Every response carries the SERVER's time; the difference between
 * that and the device's clock (the "offset") is applied to every countdown, so a phone whose clock is five
 * minutes fast or slow still shows the true time left.
 */
export function clockOffset(serverNowIso: string, deviceNowMs = Date.now()): number {
  const server = Date.parse(serverNowIso);
  return Number.isFinite(server) ? server - deviceNowMs : 0;
}

export function remainingMs(targetIso: string | null | undefined, offsetMs: number, deviceNowMs = Date.now()): number {
  if (!targetIso) return 0;
  const target = Date.parse(targetIso);
  return Number.isFinite(target) ? Math.max(0, target - (deviceNowMs + offsetMs)) : 0;
}

/** "2d 4h", "3h 12m", "12m 05s", "45s" — the two most useful units, for big countdowns on cards. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

/** "29:05" / "1:02:09" — the running clock during an attempt. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 725 -> "12m 05s", 45 -> "45s" */
export function formatDurationSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** Total stated cash value of a prize list (prizes without an amount count as zero). */
export const prizePool = (prizes: Array<{ amountNaira?: number }>): number => prizes.reduce((s, p) => s + (p.amountNaira ?? 0), 0);

export const formatNaira = (n: number): string => `₦${Math.round(n).toLocaleString("en-NG")}`;

export const MEDALS: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export type DisplayState = "live" | "upcoming" | "completed" | "cancelled" | "closing";

/**
 * What to show on a card, judged by the (server-corrected) clock rather than the stored status, so a card
 * flips to "Live" the second the challenge opens even if the server's scheduler has not run yet.
 */
export function displayState(c: Pick<ChallengeCard, "status" | "startsAt" | "endsAt">, nowMs: number): DisplayState {
  if (c.status === "cancelled") return "cancelled";
  if (c.status === "completed") return "completed";
  const start = c.startsAt ? Date.parse(c.startsAt) : Infinity;
  const end = c.endsAt ? Date.parse(c.endsAt) : 0;
  if (nowMs >= end) return "closing"; // ended; results are being worked out
  if (nowMs >= start) return "live";
  return "upcoming";
}

export interface ThemeStyle {
  /** Banner gradient */
  gradient: string;
  /** Soft tinted background for chips and highlights */
  soft: string;
  /** Text colour that reads on `soft` */
  ink: string;
  ring: string;
}

const THEMES: Record<ChallengeTheme, ThemeStyle> = {
  emerald: { gradient: "from-emerald-600 via-emerald-700 to-teal-800", soft: "bg-emerald-50", ink: "text-emerald-800", ring: "ring-emerald-300" },
  gold: { gradient: "from-amber-500 via-orange-500 to-rose-600", soft: "bg-amber-50", ink: "text-amber-800", ring: "ring-amber-300" },
  violet: { gradient: "from-violet-600 via-purple-700 to-indigo-800", soft: "bg-violet-50", ink: "text-violet-800", ring: "ring-violet-300" },
  rose: { gradient: "from-rose-500 via-pink-600 to-fuchsia-700", soft: "bg-rose-50", ink: "text-rose-800", ring: "ring-rose-300" },
  sky: { gradient: "from-sky-500 via-blue-600 to-indigo-700", soft: "bg-sky-50", ink: "text-sky-800", ring: "ring-sky-300" },
};

export function themeStyle(theme: string | null | undefined): ThemeStyle {
  return THEMES[(theme as ChallengeTheme) ?? "emerald"] ?? THEMES.emerald;
}

export const CADENCE_LABEL: Record<string, string> = {
  one_off: "One-off",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
  custom: "Special",
};

/** Plain-language reason a join button is disabled. */
export function joinBlockMessage(reason: string | undefined, minTier?: string | null): string {
  switch (reason) {
    case "tier":
      return `Available on the ${minTier ?? "higher"} plan and above.`;
    case "full":
      return "This challenge is full.";
    case "not_open":
      return "Registration hasn't opened yet.";
    case "ended":
    case "closed":
      return "This challenge has ended.";
    case "cancelled":
      return "This challenge was cancelled.";
    case "joined":
      return "You're in!";
    default:
      return "You can't join right now.";
  }
}
