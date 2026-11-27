import { describe, expect, it } from "vitest";
import {
  clockOffset,
  displayState,
  formatClock,
  formatCountdown,
  formatDurationSec,
  formatNaira,
  joinBlockMessage,
  ordinal,
  prizePool,
  remainingMs,
  themeStyle,
} from "../helpers";

describe("server-corrected clock", () => {
  it("shows the true time left even when the phone's clock is wrong", () => {
    const deviceNow = Date.parse("2026-03-01T10:05:00Z"); // phone is 5 minutes FAST
    const offset = clockOffset("2026-03-01T10:00:00Z", deviceNow); // the server says it is 10:00
    expect(offset).toBe(-5 * 60_000);
    // deadline 10:30 server time → 30 minutes left, whatever the phone thinks
    expect(remainingMs("2026-03-01T10:30:00Z", offset, deviceNow)).toBe(30 * 60_000);
  });

  it("never goes negative, and tolerates missing or garbage input", () => {
    expect(remainingMs("2026-03-01T10:00:00Z", 0, Date.parse("2026-03-01T11:00:00Z"))).toBe(0);
    expect(remainingMs(null, 0)).toBe(0);
    expect(remainingMs("not a date", 0)).toBe(0);
    expect(clockOffset("not a date", 123)).toBe(0);
  });
});

describe("formatting", () => {
  it("shortens big countdowns to the two most useful units", () => {
    expect(formatCountdown(2 * 86400_000 + 4 * 3600_000 + 59_000)).toBe("2d 4h");
    expect(formatCountdown(3 * 3600_000 + 12 * 60_000)).toBe("3h 12m");
    expect(formatCountdown(12 * 60_000 + 5_000)).toBe("12m 05s");
    expect(formatCountdown(45_000)).toBe("45s");
    expect(formatCountdown(-5)).toBe("0s");
  });

  it("formats the running attempt clock, rounding up so it never shows 00:00 early", () => {
    expect(formatClock(29 * 60_000 + 5_000)).toBe("29:05");
    expect(formatClock(3600_000 + 2 * 60_000 + 9_000)).toBe("1:02:09");
    expect(formatClock(400)).toBe("00:01");
    expect(formatClock(0)).toBe("00:00");
  });

  it("formats durations, ordinals and naira", () => {
    expect(formatDurationSec(725)).toBe("12m 05s");
    expect(formatDurationSec(45)).toBe("45s");
    expect(formatDurationSec(null)).toBe("—");
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"]);
    expect(formatNaira(50000)).toBe("₦50,000");
    expect(prizePool([{ amountNaira: 50000 }, {}, { amountNaira: 10000 }])).toBe(60000);
  });
});

describe("displayState", () => {
  const c = { status: "scheduled" as const, startsAt: "2026-03-01T09:00:00Z", endsAt: "2026-03-01T11:00:00Z" };
  const at = (iso: string) => Date.parse(iso);

  it("judges by the clock, so a card goes Live the moment the window opens", () => {
    expect(displayState(c, at("2026-03-01T08:59:59Z"))).toBe("upcoming");
    expect(displayState(c, at("2026-03-01T09:00:00Z"))).toBe("live");
    expect(displayState(c, at("2026-03-01T11:00:00Z"))).toBe("closing");
  });

  it("respects the stored final states", () => {
    expect(displayState({ ...c, status: "completed" }, at("2026-03-01T10:00:00Z"))).toBe("completed");
    expect(displayState({ ...c, status: "cancelled" }, at("2026-03-01T10:00:00Z"))).toBe("cancelled");
  });
});

describe("themes and messages", () => {
  it("falls back to emerald for an unknown theme", () => {
    expect(themeStyle("nope")).toEqual(themeStyle("emerald"));
    expect(themeStyle("gold").gradient).toContain("amber");
  });

  it("explains why a student can't join", () => {
    expect(joinBlockMessage("tier", "standard")).toContain("standard");
    expect(joinBlockMessage("full")).toContain("full");
    expect(joinBlockMessage("whatever")).toContain("can't join");
  });
});
