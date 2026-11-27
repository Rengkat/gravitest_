import { describe, expect, it } from "vitest";
import { EMPTY_FORM, buildPayload, formFromChallenge, fromLocalInput, isLocked, readiness, toInput, toLocalInput } from "../adminForm";
import type { AdminChallenge } from "@/lib/api/challengesAdmin";

const challenge = (over: Partial<AdminChallenge> = {}): AdminChallenge => ({
  id: "c1", title: "NECO Maths Challenge", description: "Rules", cadence: "monthly", examType: "neco", subject: "mathematics", status: "draft", theme: "gold",
  registrationOpensAt: null, startsAt: "2026-03-01T09:00:00.000Z", endsAt: "2026-03-01T11:00:00.000Z", durationMinutes: 30, minTier: null, maxParticipants: null,
  audience: "targeted", pointsPerCorrect: 1, penaltyPerWrong: 0, shuffleQuestions: true, shuffleOptions: true, leaderboardVisibility: "live",
  prizes: [{ rank: 1, title: "₦50,000", amountNaira: 50000 }, { rank: 2, title: "₦20,000" }], prizeNote: null, recurrence: "monthly", autoPick: { count: 20, subjects: ["mathematics"] },
  questionCount: 10, participantCount: 0, submittedCount: 0, publishedAt: null, finalizedAt: null, cancelReason: null, nextOccurrenceId: null, previousOccurrenceId: null, createdAt: "2026-02-01T00:00:00Z",
  ...over,
});

describe("datetime-local conversion", () => {
  it("round-trips an instant at minute precision, whatever the admin's time zone", () => {
    for (const iso of ["2026-03-01T09:00:00.000Z", "2026-12-31T23:59:00.000Z", "2026-07-15T00:30:00.000Z"]) {
      expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    }
  });

  it("treats blank and garbage as empty", () => {
    expect(toLocalInput(null)).toBe("");
    expect(toLocalInput("nope")).toBe("");
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("nope")).toBeNull();
  });
});

describe("form <-> challenge", () => {
  it("loads every setting into the form and back out unchanged", () => {
    const c = challenge();
    const f = formFromChallenge(c);
    expect(f.examType).toBe("neco");
    expect(f.prizes).toEqual([{ title: "₦50,000", amountNaira: "50000", description: "" }, { title: "₦20,000", amountNaira: "", description: "" }]);
    expect(f.autoPickOn).toBe(true);
    expect(f.autoPickSubjects).toBe("mathematics");
    const out = toInput(f);
    expect(out.startsAt).toBe(c.startsAt);
    expect(out.prizes).toEqual([{ rank: 1, title: "₦50,000", amountNaira: 50000 }, { rank: 2, title: "₦20,000" }]);
    expect(out.autoPick).toEqual({ count: 20, subjects: ["mathematics"], examType: "neco" });
  });

  it("numbers prizes by position, drops blank rows, and ignores zero amounts", () => {
    const f = { ...EMPTY_FORM, title: "T", prizes: [{ title: "Gold", amountNaira: "0", description: "" }, { title: " ", amountNaira: "5", description: "" }, { title: "Silver", amountNaira: "20000", description: "Trophy" }] };
    expect(toInput(f).prizes).toEqual([{ rank: 1, title: "Gold" }, { rank: 2, title: "Silver", description: "Trophy", amountNaira: 20000 }]);
  });

  it("turns cleared optional fields into null, so the server clears them", () => {
    const out = toInput({ ...EMPTY_FORM, title: "T", examType: "", minTier: "", maxParticipants: "", registrationOpensAt: "" });
    expect(out).toEqual(expect.objectContaining({ examType: null, minTier: null, maxParticipants: null, registrationOpensAt: null, autoPick: null }));
  });
});

describe("buildPayload", () => {
  it("sends everything when creating", () => {
    expect(Object.keys(buildPayload({ ...EMPTY_FORM, title: "New" })).length).toBeGreaterThan(15);
  });

  it("sends ONLY what changed when editing, so locked fields never reach the server", () => {
    const initial = formFromChallenge(challenge({ status: "scheduled" }));
    const edited = { ...initial, title: "NECO Maths Challenge 2026", prizeNote: "Paid in 7 days" };
    expect(buildPayload(edited, initial)).toEqual({ title: "NECO Maths Challenge 2026", prizeNote: "Paid in 7 days" });
  });

  it("sends nothing for an untouched form", () => {
    const initial = formFromChallenge(challenge());
    expect(buildPayload(initial, initial)).toEqual({});
  });

  it("detects a changed prize ladder and a cleared auto-pick", () => {
    const initial = formFromChallenge(challenge());
    const edited = { ...initial, prizes: [...initial.prizes, { title: "₦10,000", amountNaira: "10000", description: "" }], autoPickOn: false };
    const payload = buildPayload(edited, initial) as Record<string, unknown>;
    expect((payload.prizes as unknown[]).length).toBe(3);
    expect(payload.autoPick).toBeNull();
  });
});

describe("locking", () => {
  it("locks fairness-critical fields after publishing but not before", () => {
    expect(isLocked("draft", "durationMinutes")).toBe(false);
    expect(isLocked("scheduled", "durationMinutes")).toBe(true);
    expect(isLocked("scheduled", "title")).toBe(false);
    expect(isLocked("live", "prizes")).toBe(true);
    expect(isLocked("scheduled", "prizes")).toBe(false);
    expect(isLocked("completed", "prizeNote")).toBe(false);
    expect(isLocked("cancelled", "title")).toBe(true);
  });
});

describe("readiness checklist", () => {
  const now = Date.parse("2026-02-01T00:00:00Z");
  const base = { title: "A good title", startsAt: "2026-03-01T09:00:00Z", endsAt: "2026-03-01T11:00:00Z", durationMinutes: 30, questionCount: 10, prizes: [{ rank: 1, title: "x" }] };

  it("is ready when everything required is in place", () => {
    expect(readiness(base, now).ready).toBe(true);
  });

  it("does not require prizes", () => {
    expect(readiness({ ...base, prizes: [] }, now).ready).toBe(true);
  });

  it("flags too few questions, a past start, and a window shorter than the timer", () => {
    expect(readiness({ ...base, questionCount: 2 }, now).ready).toBe(false);
    expect(readiness({ ...base, startsAt: "2026-01-01T09:00:00Z", endsAt: "2026-01-01T11:00:00Z" }, now).ready).toBe(false);
    expect(readiness({ ...base, endsAt: "2026-03-01T09:10:00Z" }, now).items.find((i) => i.label.includes("window"))!.done).toBe(false);
  });

  it("flags missing dates", () => {
    expect(readiness({ ...base, startsAt: null, endsAt: null }, now).ready).toBe(false);
  });
});
