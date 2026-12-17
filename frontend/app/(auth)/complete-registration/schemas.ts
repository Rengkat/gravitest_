import { z } from "zod";
import { SECONDARY_EXAMS, MAX_PROFESSIONAL_EXAMS } from "./constants";

// One schema per wizard step. Secondary and professional learners answer different
// questions, so each track has its own background and goals schemas.

const nameField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(50, `${label} is too long`)
    .regex(/^[\p{L}\s'.-]+$/u, `${label} can only contain letters, spaces, hyphens and apostrophes`);

// ─── STEP: ABOUT YOU (both tracks) ───────────────────────────
// Name and email were collected at sign-up, so the form only asks for what is missing.
export const aboutSchema = z.object({
  firstName: nameField("First name"),
  lastName: nameField("Last name"),
  gender: z.enum(["male", "female"]).optional(),
  accountType: z.enum(["student", "professional_student"], {
    message: "Please choose how you will use Gravitest",
  }),
});

// ─── SECONDARY: BACKGROUND ───────────────────────────────────
export const secondaryBackgroundSchema = z.object({
  currentSchool: z
    .string()
    .trim()
    .min(3, "School name must be at least 3 characters")
    .max(120, "School name is too long"),

  currentClass: z.string().min(1, "Please select your current class"),

  graduationYear: z
    .string()
    .min(1, "Please select your graduation year")
    .refine((val) => {
      const year = parseInt(val, 10);
      const now = new Date().getFullYear();
      return year >= now && year <= now + 10;
    }, "Please select a valid graduation year"),

  focusSubjects: z
    .array(z.string())
    .min(1, "Select at least one subject")
    .max(6, "You can select up to 6 subjects"),
});

// ─── SECONDARY: GOALS ────────────────────────────────────────
const SECONDARY_EXAM_IDS = SECONDARY_EXAMS.map((e) => e.id) as [string, ...string[]];

export const secondaryGoalsSchema = z
  .object({
    examTargets: z.array(z.enum(SECONDARY_EXAM_IDS)).min(1, "Select at least one exam target"),
    targetScore: z.string().min(1, "Target score is required"),
    targetCourse: z.string().trim().max(120, "Course name is too long"),
  })
  .superRefine((val, ctx) => {
    const score = parseInt(val.targetScore, 10);
    // JAMB is scored out of 400; WAEC / NECO / Post-UTME goals are percentages.
    const max = val.examTargets.includes("jamb") ? 400 : 100;
    if (Number.isNaN(score) || score < 1 || score > max) {
      ctx.addIssue({
        code: "custom",
        path: ["targetScore"],
        message: `Enter a score between 1 and ${max}`,
      });
    }
    // A course only matters to students heading into university admission.
    const needsCourse = val.examTargets.includes("jamb") || val.examTargets.includes("post-utme");
    if (needsCourse && val.targetCourse.length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["targetCourse"],
        message: "Target course must be at least 3 characters",
      });
    }
  });

// ─── PROFESSIONAL: BACKGROUND ────────────────────────────────
export const professionalBackgroundSchema = z
  .object({
    /** Professional exam ids from the catalogue (e.g. "ICAN"). */
    examTargets: z
      .array(z.string())
      .min(1, "Select the professional exam you are preparing for")
      .max(MAX_PROFESSIONAL_EXAMS, `Pick up to ${MAX_PROFESSIONAL_EXAMS} exams`),
    /** Level / stage the learner is at, per selected exam: { ICAN: "SKILLS" }. */
    levels: z.record(z.string(), z.string()),
    /** Papers to prioritise, as subject labels from the catalogue. */
    focusSubjects: z.array(z.string()).max(6, "You can select up to 6 papers"),
  })
  .superRefine((val, ctx) => {
    if (val.examTargets.some((id) => !val.levels[id])) {
      ctx.addIssue({
        code: "custom",
        path: ["levels"],
        message: "Choose your level for each exam",
      });
    }
  });

// ─── PROFESSIONAL: GOALS ─────────────────────────────────────
export const professionalGoalsSchema = z.object({
  /** ISO date (yyyy-MM-dd) of the sitting the learner is aiming for. Optional. */
  examDate: z
    .string()
    .optional()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), "Enter a valid date"),
  /** Target percentage. Optional. */
  targetScore: z
    .string()
    .optional()
    .refine((val) => {
      if (!val) return true;
      const n = parseInt(val, 10);
      return !Number.isNaN(n) && n >= 1 && n <= 100;
    }, "Enter a score between 1 and 100"),
});

// ─── INFERRED TYPES ──────────────────────────────────────────
export type AboutData = z.infer<typeof aboutSchema>;
export type SecondaryBackgroundData = z.infer<typeof secondaryBackgroundSchema>;
export type SecondaryGoalsData = z.infer<typeof secondaryGoalsSchema>;
export type ProfessionalBackgroundData = z.infer<typeof professionalBackgroundSchema>;
export type ProfessionalGoalsData = z.infer<typeof professionalGoalsSchema>;

/** Everything collected so far. Each step fills in its own slice. */
export interface RegistrationDraft {
  about?: AboutData;
  secondaryBackground?: SecondaryBackgroundData;
  secondaryGoals?: SecondaryGoalsData;
  professionalBackground?: ProfessionalBackgroundData;
  professionalGoals?: ProfessionalGoalsData;
}
