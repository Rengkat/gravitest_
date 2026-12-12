import { QuestionType, CandidateType, ProfessionalExam } from "@/types/practice";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";
import {
  BarChart,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Calculator,
  Compass,
  DraftingCompass,
  FlaskConical,
  GraduationCap,
  Landmark,
  Library,
  Pill,
  Radio,
  Stethoscope,
  TestTube,
  TrendingUp,
  Users,
  Scale,
  HeartPulse,
  Syringe,
  Activity,
  HardHat,
  LineChart,
  type LucideIcon,
} from "lucide-react";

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

// A level/stage within a professional exam, and the question formats that
// level is actually examined in. Only these formats are offered in the
// practice wizard. `subjectsKey` (a key of SUBJECTS) narrows the question
// pool to that level's subjects; without it the whole exam's bank is used.
export type ProfessionalFormat = Exclude<QuestionType, "ALL">;
export interface ProfessionalLevel {
  id: string;
  label: string;
  formats: ProfessionalFormat[];
  note: string;
  subjectsKey?: string;
  // The real paper's size, pre-filled when the level is picked (student can still change it)
  defaults?: { numQuestions: number; timeLimit: number };
}

export const PROFESSIONAL_EXAMS: {
  id: ProfessionalExam;
  name: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  description: string;
  field: string;
  levels: ProfessionalLevel[];
}[] = [
  {
    id: "ICAN" as const,
    name: "ICAN",
    icon: Calculator,
    color: "#dc2626",
    bg: "from-red-500 to-rose-600",
    description: "Institute of Chartered Accountants of Nigeria",
    field: "Accounting & Finance",
    levels: [
      {
        id: "FOUNDATION",
        label: "Foundation",
        formats: ["MCQ"],
        note: "100% CBT: MCQs and short objective tasks",
        subjectsKey: "ICAN_FOUNDATION",
      },
      {
        id: "SKILLS",
        label: "Skills",
        formats: ["THEORY"],
        note: "Written: long-form calculations, financial statements and case studies",
        subjectsKey: "ICAN_SKILLS",
      },
      {
        id: "PROFESSIONAL",
        label: "Professional",
        formats: ["THEORY"],
        note: "Written: long-form calculations, financial statements and case studies",
        subjectsKey: "ICAN_PROFESSIONAL",
      },
    ],
  },
  {
    id: "NMCN" as const,
    name: "NMCN",
    icon: Stethoscope,
    color: "#0284c7",
    bg: "from-sky-500 to-blue-600",
    description: "Nursing & Midwifery Council of Nigeria",
    field: "Healthcare",
    levels: [
      {
        id: "BASIC",
        label: "Basic",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NMCN_BASIC",
      },
      {
        id: "POST_BASIC",
        label: "Post-Basic",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NMCN_POST_BASIC",
      },
      {
        id: "ADVANCED",
        label: "Advanced",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NMCN_ADVANCED",
      },
    ],
  },
  {
    id: "CIPM" as const,
    name: "CIPM",
    icon: Users,
    color: "#7c3aed",
    bg: "from-violet-500 to-purple-600",
    description: "Chartered Institute of Personnel Management",
    field: "HR & Management",
    levels: [
      {
        id: "FOUNDATION",
        label: "Foundation",
        formats: ["MCQ", "THEORY"],
        note: "CBT: a mix of MCQs and short-answer questions",
      },
      {
        id: "INTERMEDIATE",
        label: "Intermediate",
        formats: ["MCQ", "THEORY"],
        note: "CBT: a mix of MCQs and short-answer questions",
      },
      {
        id: "PROFESSIONAL",
        label: "Professional",
        formats: ["THEORY"],
        note: "Written essays and HR case studies",
      },
    ],
  },
  {
    id: "NIM" as const,
    name: "NIM",
    icon: Briefcase,
    color: "#d97706",
    bg: "from-amber-500 to-yellow-500",
    description: "Nigerian Institute of Management",
    field: "Management",
    levels: [
      {
        id: "DIPLOMA",
        label: "Diploma",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NIM_DIPLOMA",
      },
      {
        id: "GRADUATE",
        label: "Graduate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NIM_GRADUATE",
      },
      {
        id: "FELLOW",
        label: "Fellow",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
        subjectsKey: "NIM_FELLOW",
      },
    ],
  },
  {
    id: "NIESV" as const,
    name: "NIESV",
    icon: BarChart,
    color: "#059669",
    bg: "from-emerald-500 to-green-600",
    description: "Nigerian Institution of Estate Surveyors & Valuers",
    field: "Real Estate",
    levels: [
      {
        id: "PROBATIONER",
        label: "Probationer",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "GRADUATE",
        label: "Graduate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "CORPORATE",
        label: "Corporate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
    ],
  },
  {
    id: "CIBN" as const,
    name: "CIBN",
    icon: Building2,
    color: "#1d4ed8",
    bg: "from-blue-600 to-indigo-600",
    description: "Chartered Institute of Bankers of Nigeria",
    field: "Banking & Finance",
    levels: [
      {
        id: "DIPLOMA",
        label: "Diploma",
        formats: ["MCQ"],
        note: "Heavy MCQ and objective CBT sections",
      },
      {
        id: "INTERMEDIATE",
        label: "Intermediate",
        formats: ["MCQ"],
        note: "Heavy MCQ and objective CBT sections",
      },
      {
        id: "CHARTERED",
        label: "Chartered",
        formats: ["THEORY"],
        note: "Written essays and banking case studies",
      },
    ],
  },
  {
    id: "CIS" as const,
    name: "CIS",
    icon: LineChart,
    color: "#0f766e",
    bg: "from-teal-700 to-cyan-700",
    description: "Chartered Institute of Stockbrokers",
    field: "Stockbroking",
    levels: [
      {
        id: "DIPLOMA",
        label: "Diploma",
        formats: ["MCQ"],
        note: "CBT: MCQs and short calculations",
      },
      {
        id: "PROFESSIONAL",
        label: "Professional",
        formats: ["THEORY"],
        note: "Written essays, valuation calculations and case analysis",
      },
    ],
  },
  {
    id: "NLS" as const,
    name: "Law School",
    icon: Scale,
    color: "#7c2d12",
    bg: "from-orange-800 to-amber-700",
    description: "Nigerian Law School (Bar Finals)",
    field: "Law",
    levels: [
      {
        id: "PAPER_1",
        label: "Paper 1",
        formats: ["MCQ"],
        note: "100 MCQs: 20 from each of the 5 core courses",
      },
      {
        id: "PAPER_2",
        label: "Paper 2",
        formats: ["THEORY"],
        note: "Written essays, legal drafting and scenario analysis",
      },
    ],
  },
  {
    id: "MDCN" as const,
    name: "MDCN",
    icon: Stethoscope,
    color: "#2563eb",
    bg: "from-blue-600 to-sky-500",
    description: "Medical and Dental Council of Nigeria",
    field: "Medicine (Assessment)",
    levels: [
      {
        id: "PART_1",
        label: "Part 1",
        formats: ["MCQ"],
        note: "100% CBT: MCQs and image-based clinical spotters",
      },
      {
        id: "PART_2",
        label: "Part 2",
        formats: ["PRACTICAL"],
        note: "Practical OSCE: clinical stations with examiners and patients",
      },
    ],
  },
  {
    id: "NPMCN" as const,
    name: "NPMCN",
    icon: HeartPulse,
    color: "#dc2626",
    bg: "from-red-600 to-rose-500",
    description: "National Postgraduate Medical College of Nigeria",
    field: "Medical Fellowship",
    levels: [
      {
        id: "PRIMARY",
        label: "Primary",
        formats: ["MCQ"],
        note: "100% CBT: multiple-choice questions",
      },
      {
        id: "PART_1",
        label: "Part I",
        formats: ["MCQ", "THEORY"],
        note: "A heavy MCQ paper plus written essays and short-answer questions",
      },
      {
        id: "PART_2",
        label: "Part II",
        formats: ["THEORY", "PRACTICAL"],
        note: "Written essays, short-answer questions, clinicals and dissertation defence",
      },
    ],
  },
  {
    id: "WACS" as const,
    name: "WACS",
    icon: Syringe,
    color: "#4338ca",
    bg: "from-indigo-700 to-blue-600",
    description: "West African College of Surgeons",
    field: "Medical Fellowship",
    levels: [
      {
        id: "PRIMARY",
        label: "Primary",
        formats: ["MCQ"],
        note: "100% CBT: multiple-choice questions",
      },
      {
        id: "PART_1",
        label: "Part I",
        formats: ["MCQ", "THEORY"],
        note: "A heavy MCQ paper plus written essays and short-answer questions",
      },
      {
        id: "PART_2",
        label: "Part II",
        formats: ["THEORY", "PRACTICAL"],
        note: "Written essays, short-answer questions, clinicals and dissertation defence",
      },
    ],
  },
  {
    id: "WACP" as const,
    name: "WACP",
    icon: Activity,
    color: "#0e7490",
    bg: "from-cyan-700 to-teal-600",
    description: "West African College of Physicians",
    field: "Medical Fellowship",
    levels: [
      {
        id: "PRIMARY",
        label: "Primary",
        formats: ["MCQ"],
        note: "100% CBT: multiple-choice questions",
      },
      {
        id: "PART_1",
        label: "Part I",
        formats: ["MCQ", "THEORY"],
        note: "A heavy MCQ paper plus written essays and short-answer questions",
      },
      {
        id: "PART_2",
        label: "Part II",
        formats: ["THEORY", "PRACTICAL"],
        note: "Written essays, short-answer questions, clinicals and dissertation defence",
      },
    ],
  },
  {
    id: "NSE" as const,
    name: "NSE",
    icon: Radio,
    color: "#be185d",
    bg: "from-pink-600 to-rose-600",
    description: "Nigerian Society of Engineers",
    field: "Engineering",
    levels: [
      {
        id: "PART_1",
        label: "Part 1",
        formats: ["MCQ"],
        note: "Objective CBT screening on engineering fundamentals",
      },
      {
        id: "PART_2",
        label: "Part 2",
        formats: ["THEORY"],
        note: "Technical project report, essay writing and oral interview",
      },
    ],
  },
  {
    id: "COREN" as const,
    name: "COREN",
    icon: HardHat,
    color: "#a16207",
    bg: "from-yellow-700 to-orange-600",
    description: "Council for the Regulation of Engineering in Nigeria",
    field: "Engineering",
    levels: [
      {
        id: "REGISTRATION",
        label: "Registration",
        formats: ["THEORY"],
        note: "Technical project report, essay writing and oral interview",
      },
    ],
  },
  {
    id: "TRCN" as const,
    name: "TRCN",
    icon: GraduationCap,
    color: "#15803d",
    bg: "from-green-700 to-emerald-600",
    description: "Teachers Registration Council of Nigeria",
    field: "Teaching",
    levels: [
      {
        id: "PQE",
        label: "PQE",
        formats: ["MCQ"],
        note: "Professional Qualifying Exam (all categories A-D): 60 CBT questions in 60 minutes, 12 each on Pedagogy, Literacy, Numeracy, ICT and Safeguarding",
        subjectsKey: "TRCN_PQE",
        defaults: { numQuestions: 60, timeLimit: 60 },
      },
    ],
  },
  {
    id: "ICEN" as const,
    name: "ICEN",
    icon: TrendingUp,
    color: "#0891b2",
    bg: "from-cyan-600 to-sky-600",
    description: "Institute of Chartered Economists of Nigeria",
    field: "Economics",
    levels: [
      {
        id: "ASSOCIATE",
        label: "Associate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "CHARTERED",
        label: "Chartered",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "FELLOW",
        label: "Fellow",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
    ],
  },
  {
    id: "NIQS" as const,
    name: "NIQS",
    icon: Compass,
    color: "#65a30d",
    bg: "from-lime-600 to-green-600",
    description: "Nigerian Institute of Quantity Surveyors",
    field: "Quantity Surveying",
    levels: [
      {
        id: "PROBATIONER",
        label: "Probationer",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "GRADUATE",
        label: "Graduate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "CORPORATE",
        label: "Corporate",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
    ],
  },
  {
    id: "ARCON" as const,
    name: "ARCON",
    icon: DraftingCompass,
    color: "#9333ea",
    bg: "from-purple-600 to-fuchsia-600",
    description: "Architects Registration Council of Nigeria",
    field: "Architecture",
    levels: [
      {
        id: "PART_1",
        label: "Part I",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "PART_2",
        label: "Part II",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "PROFESSIONAL_PRACTICE",
        label: "Professional Practice",
        formats: ["THEORY"],
        note: "Written papers: essays, case studies and calculations",
      },
    ],
  },
  {
    id: "MLSCN" as const,
    name: "MLSCN",
    icon: TestTube,
    color: "#0d9488",
    bg: "from-teal-600 to-emerald-600",
    description: "Medical Laboratory Science Council of Nigeria",
    field: "Medical Lab Science",
    levels: [
      {
        id: "ASSISTANT",
        label: "Assistant",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "TECHNICIAN",
        label: "Technician",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "SCIENTIST",
        label: "Scientist",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
    ],
  },
  {
    id: "PCN" as const,
    name: "PCN",
    icon: Pill,
    color: "#e11d48",
    bg: "from-rose-600 to-red-600",
    description: "Pharmacists Council of Nigeria",
    field: "Pharmacy",
    levels: [
      {
        id: "PRE_REGISTRATION",
        label: "Pre-Registration",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "INTERNSHIP",
        label: "Internship",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
      {
        id: "LICENSURE",
        label: "Licensure",
        formats: ["MCQ", "THEORY"],
        note: "Multiple-choice and written questions",
      },
    ],
  },
];

// Validates every label at module load — blows up loud in dev if a label drifts
function validated(labels: string[]): string[] {
  if (process.env.NODE_ENV === "development") {
    labels.forEach((label) => {
      if (!SUBJECT_LABEL_TO_ENUM[label]) {
        console.warn(`[SUBJECTS] No enum mapping for label: "${label}"`);
      }
    });
  }
  return labels;
}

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
  ICAN_FOUNDATION: validated([
    "Quantitative Techniques in Business",
    "Business and Finance",
    "Financial Accounting",
    "Management Information",
    "Business Law",
  ]),
  ICAN_SKILLS: validated([
    "Audit and Assurance",
    "Financial Reporting",
    "Taxation",
    "Management Accounting",
    "Business Communication and Research Methodology",
  ]),
  ICAN_PROFESSIONAL: validated([
    "Corporate Reporting",
    "Advanced Audit and Assurance",
    "Strategic Financial Management",
    "Advanced Taxation",
    "Ethics and Governance",
  ]),
  NMCN_BASIC: validated([
    "Anatomy and Physiology",
    "Microbiology and Parasitology",
    "Nutrition and Dietetics",
    "Pharmacology",
    "Introduction to Nursing Practice",
    "Community Health Nursing",
  ]),
  NMCN_POST_BASIC: validated([
    "Medical-Surgical Nursing",
    "Paediatric Nursing",
    "Obstetric and Gynaecological Nursing",
    "Mental Health and Psychiatric Nursing",
    "Accident and Emergency Nursing",
  ]),
  NMCN_ADVANCED: validated([
    "Advanced Clinical Nursing",
    "Nursing Research and Education",
    "Nursing Administration and Management",
    "Nurse Prescribing and Pharmacotherapeutics",
    "Midwifery",
  ]),
  CIPM_ASSOCIATE: validated([
    "Organisational Behaviour",
    "Human Resource Management",
    "Employment Law",
    "Learning and Development",
    "Compensation and Benefits Management",
  ]),
  CIPM_CHARTERED: validated([
    "Strategic Human Resource Management",
    "Labour Relations and Collective Bargaining",
    "HR Metrics and Analytics",
    "Organisational Development and Change Management",
    "Performance Management",
  ]),
  CIPM_FELLOW: validated([
    "Leadership and Corporate Governance",
    "Advanced Strategic HRM",
    "HR Consulting and Advisory",
  ]),
  NIM_DIPLOMA: validated([
    "Principles of Management",
    "Business Communication",
    "Economics for Managers",
    "Accounting for Non-Accountants",
    "Marketing Management",
  ]),
  NIM_GRADUATE: validated([
    "Strategic Management",
    "Operations Management",
    "Human Resources Management",
    "Financial Management",
    "Business Law and Ethics",
    "Entrepreneurship and Innovation",
  ]),
  NIM_FELLOW: validated([
    "Corporate Governance",
    "Advanced Strategic Management",
    "Leadership and Executive Development",
    "Research Methods and Project",
  ]),
  TRCN_PQE: validated(["Pedagogy", "Literacy", "Numeracy", "ICT", "Safeguarding"]),
  NIESV_FOUNDATION: validated([
    "Land Law and Administration",
    "Building Construction and Technology",
    "Valuation Principles",
    "Town Planning and Development Control",
    "Economics of Property",
  ]),
  NIESV_PROFESSIONAL: validated([
    "Advanced Valuation",
    "Property Management",
    "Estate Agency and Marketing",
    "Facilities Management",
    "Dispute Resolution and Arbitration",
    "Real Estate Finance and Investment",
  ]),
};

export function getProfessionalLevel(
  examId?: ProfessionalExam,
  levelId?: string,
): ProfessionalLevel | undefined {
  return PROFESSIONAL_EXAMS.find((e) => e.id === examId)?.levels.find((l) => l.id === levelId);
}

/** The Question Type options a level allows: its own formats, plus "Mixed" when it has both MCQ and theory. */
export function levelQuestionTypes(level: ProfessionalLevel): QuestionType[] {
  const types: QuestionType[] = [...level.formats];
  if (level.formats.includes("MCQ") && level.formats.includes("THEORY")) types.push("ALL");
  return types;
}

export function levelHasLongForm(level: ProfessionalLevel): boolean {
  return level.formats.includes("THEORY") || level.formats.includes("PRACTICAL");
}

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
