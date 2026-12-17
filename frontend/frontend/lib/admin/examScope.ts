// Admin question forms: limit the choices to what a professional exam is really
// examined in, driven by the professional catalogue (lib/constants/professional-exams.ts).
// Non-professional exams are unrestricted here (subjects are the flat global list,
// types follow MCQ_ONLY_EXAMS).

import { ALL_SUBJECTS } from "@/lib/constants/subjects";
import {
  getProfessionalExam,
  getProfessionalExamFormats,
  getProfessionalExamSubjects,
  type ProfessionalFormat,
} from "@/lib/constants/professional-exams";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";
import type { QuestionType } from "@/types/questions";

type Option = { value: string; label: string };

const FORMAT_TO_ADMIN_TYPE: Record<ProfessionalFormat, QuestionType> = {
  MCQ: "mcq",
  THEORY: "theory",
  PRACTICAL: "practical",
};

/**
 * Subjects an admin can tag a question with for this exam. A professional exam gets only
 * the papers in its catalogue; `keep` (the question's current subject, when editing) is
 * always included so an existing question never loses its value. Other exams get everything.
 */
export function subjectOptionsForExam(examType: string, keep?: string): Option[] {
  if (!getProfessionalExam(examType)) return ALL_SUBJECTS;
  const options = getProfessionalExamSubjects(examType).flatMap((label) => {
    const value = SUBJECT_LABEL_TO_ENUM[label];
    return value ? [{ value, label }] : [];
  });
  const unique = [...new Map(options.map((o) => [o.value, o])).values()];
  if (keep && !unique.some((o) => o.value === keep)) {
    const existing = ALL_SUBJECTS.find((s) => s.value === keep);
    if (existing) unique.push(existing);
  }
  return unique;
}

/** Question types this professional exam uses, or `null` when the exam is not professional (no restriction). */
export function professionalQuestionTypes(examType: string): QuestionType[] | null {
  if (!getProfessionalExam(examType)) return null;
  return getProfessionalExamFormats(examType).map((f) => FORMAT_TO_ADMIN_TYPE[f]);
}
