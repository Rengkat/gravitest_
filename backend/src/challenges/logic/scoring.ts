export interface GradableQuestion {
  /** ChallengeQuestion id */
  id: string;
  correctLabel: string;
}

export interface ScoringRules {
  pointsPerCorrect: number;
  /** Points taken off for each WRONG answer (not for skipped ones). 0 = no negative marking. */
  penaltyPerWrong: number;
}

export interface Grade {
  score: number;
  correct: number;
  wrong: number;
  unanswered: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Grades one attempt. `answers` maps a challenge-question id to the ORIGINAL option label the student
 * chose (options are shuffled per student for display, but answers are always stored by original label).
 * Anything that is not a known question, and any blank answer, counts as unanswered. The score never
 * goes below zero, so negative marking cannot produce a negative leaderboard.
 */
export function gradeEntry(questions: GradableQuestion[], answers: Record<string, string | null | undefined>, rules: ScoringRules): Grade {
  let correct = 0;
  let wrong = 0;
  for (const q of questions) {
    const given = answers[q.id];
    if (given === undefined || given === null || given === '') continue;
    if (given === q.correctLabel) correct++;
    else wrong++;
  }
  const unanswered = questions.length - correct - wrong;
  const score = Math.max(0, correct * rules.pointsPerCorrect - wrong * rules.penaltyPerWrong);
  return { score: round2(score), correct, wrong, unanswered };
}

/** The most a student can score — used for the "score / max" display and percentage. */
export function maxScore(questionCount: number, pointsPerCorrect: number): number {
  return round2(questionCount * pointsPerCorrect);
}
