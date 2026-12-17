import { CandidateType, QuestionType } from "@/types/practice";
import { Brain, BookOpen, FlaskConical, GraduationCap, Landmark, Library } from "lucide-react";
import { PROFESSIONAL_SUBJECTS, validated } from "./professional-exams";

// Professional exam definitions (levels, papers, delivery, formats) live in
// ./professional-exams.ts; re-exported here so existing imports keep working.
export {
  PROFESSIONAL_EXAMS,
  DELIVERY_LABEL,
  getProfessionalExam,
  getProfessionalLevel,
  getProfessionalExamFormats,
  getProfessionalExamSubjects,
  levelQuestionTypes,
  levelHasLongForm,
} from "./professional-exams";
export type {
  ProfessionalDelivery,
  ProfessionalExamDefinition,
  ProfessionalFormat,
  ProfessionalLevel,
} from "./professional-exams";

// Labels/descriptions for the school (internal) vs private (external)
// candidate choice shown in the practice wizard for WAEC/NECO/NABTEB/
// BECE/Junior NECO — see CANDIDATE_TYPE_EXAMS in types/practice.tsx.
export const CANDIDATE_TYPE_OPTIONS: {
  id: CandidateType;
  label: string;
  description: string;
}[] = [
  {
    id: "SCHOOL",
    label: "School Candidate",
    description: "Registered through your secondary school (internal candidate).",
  },
  {
    id: "PRIVATE",
    label: "Private Candidate",
    description: "Registered on your own, not through a school (external candidate).",
  },
];

export const SECONDARY_EXAMS = [
  {
    id: "JAMB" as const,
    name: "JAMB",
    fullName: "UTME",
    icon: Brain,
    color: "#7c3aed",
    bg: "from-violet-500 to-purple-600",
    description: "Unified Tertiary Matriculation Examination",
    questionTypes: ["MCQ"] as QuestionType[],
    badge: "Most Popular",
  },
  {
    id: "WAEC" as const,
    name: "WAEC",
    fullName: "SSCE",
    icon: BookOpen,
    color: "#0284c7",
    bg: "from-sky-500 to-blue-600",
    description: "West African Senior School Certificate",
    questionTypes: ["MCQ", "THEORY", "PRACTICAL", "ALL"] as QuestionType[],
  },
  {
    id: "NECO" as const,
    name: "NECO",
    fullName: "SSCE",
    icon: Library,
    color: "#059669",
    bg: "from-emerald-500 to-teal-600",
    description: "National Examination Council",
    questionTypes: ["MCQ", "THEORY", "PRACTICAL", "ALL"] as QuestionType[],
  },
  {
    id: "NABTEB" as const,
    name: "NABTEB",
    fullName: "Technical",
    icon: FlaskConical,
    color: "#d97706",
    bg: "from-amber-500 to-orange-500",
    description: "Business & Technical Examinations Board",
    questionTypes: ["MCQ", "THEORY", "PRACTICAL", "ALL"] as QuestionType[],
  },
  {
    id: "BECE" as const,
    name: "BECE",
    fullName: "Junior",
    icon: GraduationCap,
    color: "#16a34a",
    bg: "from-green-500 to-emerald-500",
    description: "Basic Education Certificate Examination",
    questionTypes: ["MCQ", "THEORY"] as QuestionType[],
  },
  {
    id: "JUNIOR_NECO" as const,
    name: "Junior NECO",
    fullName: "JSS",
    icon: Landmark,
    color: "#0d9488",
    bg: "from-teal-500 to-cyan-500",
    description: "Junior Secondary Certificate Examination",
    questionTypes: ["MCQ", "THEORY"] as QuestionType[],
  },
];



// Validates every label at module load — blows up loud in dev if a label drifts
export const SUBJECTS: Record<string, string[]> = {
  JAMB: validated([
    "Use of English",
    "Agricultural Science",
    "Arabic",
    "Art (Fine Arts)",
    "Biology",
    "Chemistry",
    "Christian Religious Studies (CRS)",
    "Commerce",
    "Computer Studies / Data Processing",
    "Economics",
    "French",
    "Geography",
    "Government",
    "Hausa",
    "History",
    "Home Economics",
    "Igbo",
    "Islamic Studies (IRK)",
    "Literature in English",
    "Mathematics",
    "Music",
    "Physical & Health Education (PHE)",
    "Physics",
    "Principles of Accounts",
    "Yoruba",
  ]),
  WAEC: validated([
    "English",
    "Mathematics",
    "Physics",
    "Chemistry",
    "Biology",
    "Economics",
    "Government",
    "Literature",
    "CRS",
    "IRS",
    "Commerce",
    "Geography",
    "History",
    "Agricultural Science",
    "Further Mathematics",
    "Technical Drawing",
    "Food & Nutrition",
    "Home Economics",
  ]),
  NECO: validated([
    "English",
    "Mathematics",
    "Physics",
    "Chemistry",
    "Biology",
    "Economics",
    "Government",
    "Literature",
    "CRS",
    "IRS",
    "Commerce",
    "Geography",
    "History",
    "Agricultural Science",
    "Further Mathematics",
    "Home Economics",
  ]),
  NABTEB: validated([
    "English",
    "Mathematics",
    "Physics",
    "Chemistry",
    "Biology",
    "Economics",
    "Technical Drawing",
    "Building Construction",
    "Electrical Installation",
    "Woodwork",
    "Metalwork",
    "Auto Mechanics",
    "Computer Studies",
  ]),
  BECE: validated([
    "English",
    "Mathematics",
    "Basic Science",
    "Social Studies",
    "Civic Education",
    "Christian Studies",
    "Islamic Studies",
    "Home Economics",
    "Agricultural Science",
    "Business Studies",
    "French",
    "CCA",
  ]),
  JUNIOR_NECO: validated([
    "English",
    "Mathematics",
    "Basic Science",
    "Social Studies",
    "Civic Education",
    "PVS",
    "Business Studies",
    "French",
    "CCA",
    "Home Economics",
  ]),
  // Professional exams: one entry per level (see professional-exams.ts)
  ...PROFESSIONAL_SUBJECTS,
};

export const TOPICS: Record<string, string[]> = {
  Mathematics: ["Algebra", "Calculus", "Trigonometry", "Statistics", "Geometry", "Number Theory"],
  Physics: ["Mechanics", "Thermodynamics", "Waves", "Electricity", "Optics", "Modern Physics"],
  Chemistry: [
    "Organic Chemistry",
    "Inorganic Chemistry",
    "Physical Chemistry",
    "Electrochemistry",
    "Equilibrium",
  ],
  Biology: ["Cell Biology", "Genetics", "Ecology", "Evolution", "Human Physiology", "Plants"],
  English: ["Grammar", "Comprehension", "Literature", "Essay Writing", "Oral English"],
  Economics: ["Microeconomics", "Macroeconomics", "International Trade", "Public Finance"],
};
