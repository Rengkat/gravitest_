export function fmtNaira(n: number): string {
  return "\u20A6" + n.toLocaleString("en-NG");
}

export function fmtDuration(sec: number | null): string {
  if (sec === null) return "\u2014";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export type EndReasonCopy = { label: string; tone: "win" | "ok" | "lose" };

/** Plain-language end reason for lists and summaries. */
export function endReasonCopy(reason: string | null, status: string): EndReasonCopy {
  switch (reason) {
    case "jackpot":
      return { label: "Jackpot!", tone: "win" };
    case "walked_away":
      return { label: "Walked away", tone: "ok" };
    case "timeout":
      return { label: "Ran out of time", tone: "lose" };
    case "wrong":
      return { label: "Wrong answer", tone: "lose" };
    case "abandoned":
      return { label: "Left unfinished", tone: "lose" };
    default:
      return status === "won"
        ? { label: "Jackpot!", tone: "win" }
        : status === "quit"
          ? { label: "Walked away", tone: "ok" }
          : { label: "Game over", tone: "lose" };
  }
}
