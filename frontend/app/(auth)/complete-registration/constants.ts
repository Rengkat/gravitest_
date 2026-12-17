import { User, GraduationCap, Briefcase, Target, type LucideIcon } from "lucide-react";

// ─── TRACKS & STEPS ──────────────────────────────────────────
// Gravitest serves two kinds of learner. The track decides which questions the wizard asks.
export type Track = "secondary" | "professional";

export type StepKey = "about" | "background" | "goals";

export const STEP_META: Record<Track, Record<StepKey, { title: string; icon: LucideIcon }>> = {
  secondary: {
    about: { title: "About You", icon: User },
    background: { title: "Academic Info", icon: GraduationCap },
    goals: { title: "Exam Goals", icon: Target },
  },
  professional: {
    about: { title: "About You", icon: User },
    background: { title: "Your Profession", icon: Briefcase },
    goals: { title: "Exam Goals", icon: Target },
  },
};

/** Most professional bodies a learner can prepare for at once (keeps recommendations focused). */
export const MAX_PROFESSIONAL_EXAMS = 3;

// ─── SECONDARY EXAM TARGETS ──────────────────────────────────
// Professional bodies come from the professional catalogue (lib/constants/professional-exams.ts).
export const SECONDARY_EXAMS = [
  {
    id: "jamb",
    label: "JAMB UTME",
    description: "Unified Tertiary Matriculation Examination",
    color: "#7c3aed",
  },
  {
    id: "waec",
    label: "WAEC SSCE",
    description: "West African Senior School Certificate",
    color: "#0284c7",
  },
  {
    id: "neco",
    label: "NECO SSCE",
    description: "National Exam Council Certificate",
    color: "#059669",
  },
  {
    id: "post-utme",
    label: "Post-UTME",
    description: "University entrance screening test",
    color: "#d97706",
  },
] as const;

// ─── SUBJECTS ────────────────────────────────────────────────
export const SUBJECTS = [
  "Mathematics",
  "English Language",
  "Physics",
  "Chemistry",
  "Biology",
  "Economics",
  "Government",
  "Literature in English",
  "History",
  "Geography",
  "Commerce",
  "Accounting",
  "Further Mathematics",
  "Civic Education",
  "Christian Religious Studies",
  "Islamic Religious Studies",
  "Agricultural Science",
  "Computer Science",
  "Technical Drawing",
  "Food & Nutrition",
  "French",
  "Yoruba",
  "Hausa",
  "Igbo",
] as const;

// ─── CLASSES ─────────────────────────────────────────────────
export const CLASSES = [
  "JSS1",
  "JSS2",
  "JSS3",
  "SS1",
  "SS2",
  "SS3",
  "100 Level",
  "200 Level",
  "300 Level",
  "400 Level",
  "Postgraduate",
] as const;

// ─── GRADUATION YEARS ────────────────────────────────────────
export const GRADUATION_YEARS = Array.from({ length: 10 }, (_, i) =>
  (new Date().getFullYear() + i).toString(),
);

// ─── SCORE PRESETS ───────────────────────────────────────────
export const SCORE_PRESETS = [
  { label: "300+", value: "300", exam: "jamb", description: "Top universities" },
  { label: "320+", value: "320", exam: "jamb", description: "Elite universities" },
  { label: "350+", value: "350", exam: "jamb", description: "Medicine / Law" },
  { label: "A1s", value: "90", exam: "waec", description: "Distinction in all" },
  { label: "7 A1s", value: "85", exam: "waec", description: "Strong passes" },
] as const;

// ─── POPULAR COURSES ─────────────────────────────────────────
export const POPULAR_COURSES = [
  "Medicine and Surgery",
  "Engineering (Electrical)",
  "Engineering (Civil)",
  "Computer Science",
  "Law",
  "Pharmacy",
  "Accounting",
  "Economics",
  "Architecture",
  "Mass Communication",
  "Nursing Science",
  "Business Administration",
] as const;
