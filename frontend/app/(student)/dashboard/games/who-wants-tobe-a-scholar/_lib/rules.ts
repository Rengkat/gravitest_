import type { ScholarConfig, ScholarLifelineId } from "@/lib/api/games";
import { fmtNaira } from "./format";

export const LIFELINE_META: Record<ScholarLifelineId, { label: string; name: string; blurb: string }> = {
  ll50: { label: "50:50", name: "50:50", blurb: "removes two wrong answers" },
  phone: { label: "Call", name: "Phone a Friend", blurb: "a friend tells you what they think" },
  crowd: { label: "Crowd", name: "Ask the Audience", blurb: "the audience votes" },
  skip: { label: "Skip", name: "Skip", blurb: "swaps this question for another, at the same prize" },
};

export const LIFELINE_ORDER: ScholarLifelineId[] = ["ll50", "phone", "crowd", "skip"];

type RulesInput = Pick<
  ScholarConfig,
  "questionsPerGame" | "timePerQuestionSec" | "prizeLadder" | "milestoneIndexes" | "lifelines" | "walkAwayPays"
>;

export function enabledLifelines(c: Pick<ScholarConfig, "lifelines">): ScholarLifelineId[] {
  return LIFELINE_ORDER.filter((id) => c.lifelines[id]);
}

export function topPrize(c: Pick<ScholarConfig, "prizeLadder">): number {
  return c.prizeLadder[c.prizeLadder.length - 1] ?? 0;
}

/** Plain-English rules, generated from the admin's settings so the text can never drift from the game. */
export function describeRules(c: RulesInput): string[] {
  const out: string[] = [];
  out.push(
    `Answer ${c.questionsPerGame} questions, each with multiple-choice options. Every correct answer climbs the prize ladder towards ${fmtNaira(topPrize(c))}.`,
  );
  out.push(
    c.timePerQuestionSec > 0
      ? `You have ${c.timePerQuestionSec} seconds for each question. If the clock runs out, the game ends.`
      : "There is no time limit on questions.",
  );
  if (c.milestoneIndexes.length) {
    const ms = [...c.milestoneIndexes].sort((a, b) => a - b);
    const list = ms.map((m) => `question ${m + 1} (${fmtNaira(c.prizeLadder[m])})`).join(", ");
    out.push(`Milestones at ${list} lock in your prize. A wrong answer or a timeout drops you back to the last milestone you passed.`);
  } else {
    out.push("There are no milestones: a wrong answer or a timeout ends the game with nothing.");
  }
  out.push(
    c.walkAwayPays === "guaranteed"
      ? "You can walk away at any time and take your last milestone prize."
      : "You can walk away at any time and keep what you have won so far.",
  );
  const lifelines = enabledLifelines({ lifelines: c.lifelines });
  if (lifelines.length) {
    out.push(
      `Lifelines (one use each): ${lifelines.map((id) => `${LIFELINE_META[id].name} \u2013 ${LIFELINE_META[id].blurb}`).join("; ")}.`,
    );
  } else {
    out.push("There are no lifelines in this game. It is just you and your knowledge.");
  }
  return out;
}
