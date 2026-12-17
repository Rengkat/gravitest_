import { getProfessionalExam } from "@/lib/constants/professional-exams";
import type { UpdateAcademicPayload } from "@/lib/api/profile";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";
import type { Track } from "./constants";
import type { RegistrationDraft } from "./schemas";

// The complete-registration form uses UI-friendly labels/ids for exam types and subjects. The backend's Postgres enums use different
// casing/spelling in a handful of cases. Centralizing the mismatches here
// so the form components themselves can keep using nice display values.

// ExamType enum values are lowercase snake_case. Professional catalogue ids are uppercase
// ("ICAN"), and only "post-utme" needs translating.
const EXAM_TYPE_OVERRIDES: Record<string, string> = {
  "post-utme": "post_utme",
};

export function toBackendExamType(uiId: string): string {
  const id = uiId.toLowerCase();
  return EXAM_TYPE_OVERRIDES[id] ?? id;
}

export function toBackendExamTypes(uiIds: string[]): string[] {
  return uiIds.map(toBackendExamType);
}

// Subject enum uses lowercase snake_case; UI shows Title Case labels
// (sometimes with "&" or multi-word names), so every entry needs mapping.
const SUBJECT_MAP: Record<string, string> = {
  Mathematics: "mathematics",
  "English Language": "english",
  Physics: "physics",
  Chemistry: "chemistry",
  Biology: "biology",
  Economics: "economics",
  Government: "government",
  "Literature in English": "literature_in_english",
  History: "history",
  Geography: "geography",
  Commerce: "commerce",
  Accounting: "accounting",
  "Further Mathematics": "further_mathematics",
  "Civic Education": "civic_education",
  "Christian Religious Studies": "christian_religious_studies",
  "Islamic Religious Studies": "islamic_religious_studies",
  "Agricultural Science": "agricultural_science",
  "Computer Science": "computer_science",
  "Technical Drawing": "technical_drawing",
  "Food & Nutrition": "food_and_nutrition",
  French: "french",
  Yoruba: "yoruba",
  Hausa: "hausa",
  Igbo: "igbo",
};

export function toBackendSubject(uiLabel: string): string {
  return (
    SUBJECT_MAP[uiLabel] ??
    SUBJECT_LABEL_TO_ENUM[uiLabel] ?? // professional papers
    uiLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_")
  );
}

export function toBackendSubjects(uiLabels: string[]): string[] {
  return uiLabels.map(toBackendSubject);
}

// ─── PAYLOAD BUILDER ─────────────────────────────────────────

/** Postgres column limit for StudentProfile.currentClass. */
const CURRENT_CLASS_MAX = 100;

/** "ICAN: Skills · NMCN: Basic (RN / RM)" — where a professional learner is, per exam. */
function describeProfessionalLevels(examIds: string[], levels: Record<string, string>): string {
  return examIds
    .map((id) => {
      const exam = getProfessionalExam(id);
      const level = exam?.levels.find((l) => l.id === levels[id]);
      return exam && level ? `${exam.name}: ${level.label}` : null;
    })
    .filter((part): part is string => part !== null)
    .join(" · ")
    .slice(0, CURRENT_CLASS_MAX);
}

const toIntOrNull = (value?: string): number | null => {
  if (!value) return null;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
};

/**
 * Turns the wizard's answers into the student-profile update the API expects.
 * Secondary learners describe a school and class; professional learners describe the exam
 * body and level they are at (stored in `currentClass`, since there is no school).
 */
export function buildAcademicPayload(
  track: Track,
  draft: RegistrationDraft,
): UpdateAcademicPayload {
  if (track === "professional") {
    const background = draft.professionalBackground;
    const goals = draft.professionalGoals;
    return {
      examTargets: toBackendExamTypes(background?.examTargets ?? []),
      currentClass: background
        ? describeProfessionalLevels(background.examTargets, background.levels)
        : null,
      focusSubjects: toBackendSubjects(background?.focusSubjects ?? []),
      targetScore: toIntOrNull(goals?.targetScore),
      examDate: goals?.examDate || null,
    };
  }

  const background = draft.secondaryBackground;
  const goals = draft.secondaryGoals;
  return {
    currentSchool: background?.currentSchool ?? null,
    currentClass: background?.currentClass ?? null,
    graduationYear: toIntOrNull(background?.graduationYear),
    focusSubjects: toBackendSubjects(background?.focusSubjects ?? []),
    examTargets: toBackendExamTypes(goals?.examTargets ?? []),
    targetScore: toIntOrNull(goals?.targetScore),
    targetCourse: goals?.targetCourse || null,
  };
}
