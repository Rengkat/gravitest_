import { EXAM_GROUPS, type ExamGroup } from "@/lib/constants/exam-types";
import { SUBJECTS } from "@/lib/constants/practice";
import { getProfessionalExamSubjects } from "@/lib/constants/professional-exams";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";
import { EXAM_LABELS } from "@/utils/config";
import type { ExamType } from "@/utils/enums";

/** Exam options for the performance filters: every secondary and professional exam, grouped. */
export const PERFORMANCE_EXAM_GROUPS: ExamGroup[] = EXAM_GROUPS;

export interface SubjectFilterOption {
  value: string; // the backend subject value, e.g. "use_of_english"
  label: string;
}

const toOption = (label: string): SubjectFilterOption => ({
  value: SUBJECT_LABEL_TO_ENUM[label] ?? label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
  label,
});

function dedupeSort(labels: string[]): SubjectFilterOption[] {
  const byValue = new Map<string, SubjectFilterOption>();
  labels.map(toOption).forEach((o) => byValue.has(o.value) || byValue.set(o.value, o));
  return [...byValue.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Subjects offered for the chosen exam. "all" lists every subject; a specific exam lists only its own
 * (a professional exam's subjects are the union of its levels' papers, from the professional catalogue).
 * A body with no subject list (its questions are not split by subject) gets an empty list.
 */
export function subjectOptionsForExam(exam: string): SubjectFilterOption[] {
  if (exam === "all") return dedupeSort(Object.values(SUBJECTS).flat());
  const key = exam.toUpperCase();
  const professional = getProfessionalExamSubjects(key);
  if (professional.length > 0) return dedupeSort(professional);
  const labels = Object.entries(SUBJECTS)
    .filter(([k]) => k === key || k.startsWith(`${key}_`))
    .flatMap(([, v]) => v);
  return dedupeSort(labels);
}

/** "banking_operations" -> "Banking operations", or the known display label when there is one. */
export function formatSubject(value: string | null | undefined): string {
  if (!value) return "";
  const known = Object.entries(SUBJECT_LABEL_TO_ENUM).find(([, v]) => v === value)?.[0];
  if (known) return known;
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Short exam name for charts and chips: "jamb" -> "JAMB", "custom_exam" -> "Custom practice". */
export function examDisplay(value: string | null | undefined): string {
  if (!value) return "";
  const v = value.toLowerCase();
  if (v === "custom_exam") return "Custom practice";
  return EXAM_LABELS[v as ExamType]?.name ?? value.toUpperCase();
}
