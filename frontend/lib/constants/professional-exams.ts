// Professional examination catalogue — the single source of truth for how each
// Nigerian professional body actually examines its candidates.
//
// Everything here is derived from the published structure of each exam
// (levels/stages, papers, delivery mode, question styles, sittings). Numbers such
// as paper length or question count are only filled in where the body publishes
// them; anything unknown is left out rather than guessed, so the practice wizard
// never pre-fills a size that does not match the real paper.
//
// How the pieces are used
//   • Student practice wizard — level picker, question-type options, pre-filled
//     size, and the "also assessed" panel (see ProfessionalLevelSection).
//   • Admin question forms — `getProfessionalExamSubjects` scopes the subject list
//     and `getProfessionalExamFormats` scopes the question types for an exam.
//   • Question selection — a level's `subjectsKey` narrows the question pool to
//     that level's papers (subjects are a flat global enum on the backend).
//
// Adding an exam: add its id to `ProfessionalExam` (types/practice.tsx) and the
// backend ExamType enum, add its subjects to `PROFESSIONAL_SUBJECTS`, then add an
// entry to `PROFESSIONAL_EXAMS`.

import {
  Activity,
  BarChart,
  Briefcase,
  Building2,
  Calculator,
  Compass,
  DraftingCompass,
  GraduationCap,
  HardHat,
  HeartPulse,
  LineChart,
  Pill,
  Radio,
  Scale,
  Stethoscope,
  Syringe,
  TestTube,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ProfessionalExam, QuestionType } from "@/types/practice";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";

// ── Types ────────────────────────────────────────────────────────────────────

/** A question format a level is examined in (the wizard's "Mixed" option is derived from these). */
export type ProfessionalFormat = Exclude<QuestionType, "ALL">;

/**
 * How the real paper is delivered.
 *  - CBT:       sat entirely on a computer (objective questions)
 *  - WRITTEN:   in-person pen-and-paper
 *  - HYBRID:    a computer-based or written theory component plus practical / oral assessment
 *  - PORTFOLIO: assessed mainly through a report, logbook and interview
 */
export type ProfessionalDelivery = "CBT" | "WRITTEN" | "HYBRID" | "PORTFOLIO";

export interface ProfessionalLevel {
  id: string;
  label: string;
  formats: ProfessionalFormat[];
  /** One-line description of how this level is examined. */
  note: string;
  delivery: ProfessionalDelivery;
  /** Number of papers sat at this level, where the body publishes it. */
  paperCount?: number;
  /** Components of the real exam that cannot be practised as CBT questions (OSCE, viva, logbook…). */
  alsoAssessed?: string[];
  /** Key of SUBJECTS — narrows the question pool to this level's papers. Without it the exam's whole bank is used. */
  subjectsKey?: string;
  /** The real paper's size, pre-filled when the level is picked (the student can still change it). */
  defaults?: { numQuestions?: number; numTheoryQuestions?: number; timeLimit?: number };
}

export interface ProfessionalExamDefinition {
  id: ProfessionalExam;
  name: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  description: string;
  field: string;
  /** When the body holds its sittings (e.g. "May & November"). */
  sittings?: string;
  levels: ProfessionalLevel[];
}

export const DELIVERY_LABEL: Record<ProfessionalDelivery, string> = {
  CBT: "Computer-based",
  WRITTEN: "Written paper",
  HYBRID: "CBT + practical/oral",
  PORTFOLIO: "Portfolio & interview",
};

// ── Subjects (papers) per level ──────────────────────────────────────────────
// Labels must exist in SUBJECT_LABEL_TO_ENUM; unmapped labels warn in development.

export function validated(labels: string[]): string[] {
  if (process.env.NODE_ENV === "development") {
    labels.forEach((label) => {
      if (!SUBJECT_LABEL_TO_ENUM[label]) {
        console.warn(`[SUBJECTS] No enum mapping for label: "${label}"`);
      }
    });
  }
  return labels;
}

export const PROFESSIONAL_SUBJECTS: Record<string, string[]> = {
  // ICAN — 15 papers across three stages (Case Study is its own sitting)
  ICAN_FOUNDATION: validated([
    "Business, Management and Finance",
    "Financial Accounting",
    "Management Information",
    "Business Law",
  ]),
  ICAN_SKILLS: validated([
    "Financial Reporting",
    "Audit and Assurance",
    "Taxation",
    "Performance Management",
    "Public Sector Accounting and Finance",
    "Corporate Strategic Management and Ethics",
  ]),
  ICAN_PROFESSIONAL: validated([
    "Corporate Reporting",
    "Advanced Audit and Assurance",
    "Strategic Financial Management",
    "Advanced Taxation",
  ]),
  ICAN_CASE_STUDY: validated(["Case Study"]),

  // NMCN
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
    "Community Health Nursing",
  ]),
  NMCN_ADVANCED: validated([
    "Advanced Clinical Nursing",
    "Nursing Research and Education",
    "Nursing Administration and Management",
    "Nurse Prescribing and Pharmacotherapeutics",
    "Midwifery",
  ]),

  // CIPM
  CIPM_FOUNDATION: validated([
    "Economics",
    "Principles of Management",
    "Business Communication",
    "Business Law",
  ]),
  CIPM_INTERMEDIATE: validated([
    "Accounting",
    "Statistics",
    "Organisational Behaviour",
    "Labour Relations and Collective Bargaining",
    "Human Resource Management",
  ]),
  CIPM_PROFESSIONAL: validated([
    "Advanced Strategic HRM",
    "Employment Law",
    "Labour Relations and Collective Bargaining",
    "Organisational Development and Change Management",
    "HR Metrics and Analytics",
  ]),

  // NIM
  NIM_PROFICIENCY: validated([
    "Principles of Management",
    "Business Ethics",
    "Project Management",
    "Operations Research",
    "Financial Management",
    "Marketing Management",
  ]),
  NIM_MPE: validated([
    "Strategic Management",
    "Quantitative Techniques in Business",
    "Organisational Behaviour",
    "Functional Management",
  ]),

  // TRCN
  TRCN_PQE: validated(["Pedagogy", "Literacy", "Numeracy", "ICT", "Safeguarding"]),

  // CIBN
  CIBN_INTERMEDIATE: validated([
    "Banking Operations",
    "Banking Law and Regulation",
    "Financial Accounting",
    "Economics",
  ]),
  CIBN_CHARTERED: validated([
    "Strategic Bank Management",
    "Bank Risk Management",
    "Credit Management",
  ]),

  // CIS
  CIS_LEVEL_1: validated([
    "Financial Accounting",
    "Quantitative Methods",
    "Economics",
    "Financial Markets",
    "Corporate Finance and Equity Valuation",
  ]),
  CIS_LEVEL_2: validated([
    "Fixed Income Valuation and Analysis",
    "Portfolio Management",
    "Securities Regulation",
    "Investment Banking and Financial Advisory",
  ]),

  // ICEN
  ICEN_FOUNDATION: validated([
    "Microeconomics",
    "Macroeconomics",
    "Mathematics for Economists",
    "Statistics",
  ]),
  ICEN_INTERMEDIATE: validated([
    "Intermediate Economic Theory",
    "Econometrics",
    "Public Finance",
    "Monetary Economics",
  ]),
  ICEN_PROFESSIONAL: validated([
    "Applied Econometrics",
    "Development Economics",
    "Economic Policy Analysis",
    "Research Methods and Project",
  ]),

  // Nigerian Law School
  NLS_BAR_FINALS: validated([
    "Civil Litigation",
    "Criminal Litigation",
    "Corporate Law Practice",
    "Property Law Practice",
    "Professional Ethics and Skills",
  ]),

  // MDCN
  MDCN_PART_1: validated([
    "Anatomy",
    "Physiology",
    "Biochemistry",
    "Pathology",
    "Microbiology",
    "Pharmacology",
  ]),
  MDCN_PART_2: validated([
    "Internal Medicine",
    "General Surgery",
    "Obstetrics and Gynaecology",
    "Paediatrics",
    "Psychiatry",
    "Community Medicine",
    "Pharmacology",
  ]),

  // MLSCN
  MLSCN_CADRES: validated([
    "Chemical Pathology",
    "Haematology",
    "Medical Microbiology",
    "Histopathology",
  ]),

  // PCN
  PCN_PEP: validated([
    "Pharmacology and Therapeutics",
    "Clinical Pharmacy",
    "Pharmaceutics",
    "Pharmaceutical Chemistry",
    "Pharmacognosy",
    "Pharmacy Law and Ethics",
  ]),

  // COREN
  COREN_REGISTRATION: validated(["Engineering Ethics and Practice", "Engineering Management"]),

  // NIESV
  NIESV_PQE: validated([
    "Valuation Principles",
    "Land Law and Administration",
    "Building Construction and Technology",
    "Property Management",
    "Feasibility and Appraisal",
  ]),
  NIESV_PPE: validated(["Estate Agency and Marketing", "Compulsory Acquisition", "Ethics"]),
  NIESV_PROFESSIONAL: validated([
    "Advanced Valuation",
    "Property Management",
    "Estate Agency and Marketing",
    "Facilities Management",
    "Dispute Resolution and Arbitration",
    "Real Estate Finance and Investment",
  ]),

  // NIQS
  NIQS_WRITTEN: validated([
    "Construction Law",
    "Procurement and Tendering",
    "Contract Administration",
    "Bills of Quantities",
  ]),
  NIQS_PCI: validated(["Bills of Quantities", "Cost Control and Valuation"]),

  // ARCON / NIA
  ARCON_NIA: validated([
    "Architectural Design",
    "Building Construction and Technology",
    "Building Codes and Regulations",
  ]),
  ARCON_PPCE: validated([
    "Contract Administration",
    "Project Management",
    "Building Codes and Regulations",
    "Site Supervision",
    "Ethics",
  ]),
};

// ── Postgraduate medical colleges share one three-stage residency structure ──

function postgraduateLevels(college: string): ProfessionalLevel[] {
  return [
    {
      id: "PRIMARY",
      label: "Primary",
      formats: ["MCQ"],
      delivery: "CBT",
      note: `Computer-based test of the basic sciences relevant to your ${college} specialty`,
    },
    {
      id: "PART_1",
      label: "Part I (Membership)",
      formats: ["MCQ", "THEORY", "PRACTICAL"],
      delivery: "HYBRID",
      note: "Written papers (MCQs and essays) plus clinical stations and cases",
      alsoAssessed: ["OSCE", "Long and short patient cases", "Viva voce"],
    },
    {
      id: "PART_2",
      label: "Part II (Fellowship)",
      formats: ["THEORY", "PRACTICAL"],
      delivery: "PORTFOLIO",
      note: "Sub-specialty mastery, advanced clinical and oral examination",
      alsoAssessed: ["Dissertation defence", "Verified clinical/surgical logbook", "Advanced oral exam"],
    },
  ];
}

// ── The catalogue ────────────────────────────────────────────────────────────

export const PROFESSIONAL_EXAMS: ProfessionalExamDefinition[] = [
  {
    id: "ICAN",
    name: "ICAN",
    icon: Calculator,
    color: "#dc2626",
    bg: "from-red-500 to-rose-600",
    description: "Institute of Chartered Accountants of Nigeria",
    field: "Accounting & Finance",
    sittings: "May & November",
    levels: [
      {
        id: "FOUNDATION",
        label: "Foundation",
        formats: ["MCQ", "THEORY"],
        delivery: "WRITTEN",
        paperCount: 4,
        note: "4 papers, 3h 15m each: about 20% MCQs and 80% written calculations and theory",
        subjectsKey: "ICAN_FOUNDATION",
        defaults: { timeLimit: 195 },
      },
      {
        id: "SKILLS",
        label: "Skills",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        paperCount: 6,
        note: "6 papers, 3h 15m each: scenario-based computations and technical reporting",
        subjectsKey: "ICAN_SKILLS",
        defaults: { timeLimit: 195 },
      },
      {
        id: "PROFESSIONAL",
        label: "Professional",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        paperCount: 4,
        note: "4 papers, 3h 15m each: multi-subject synthesis across reporting, audit, finance and tax",
        subjectsKey: "ICAN_PROFESSIONAL",
        defaults: { timeLimit: 195 },
      },
      {
        id: "CASE_STUDY",
        label: "Case Study",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        paperCount: 1,
        note: "4 hours: a formal business report reacting to unseen developments in a pre-seen company",
        subjectsKey: "ICAN_CASE_STUDY",
        alsoAssessed: ["Pre-seen company financials are issued before exam day"],
        defaults: { timeLimit: 240 },
      },
    ],
  },
  {
    id: "NMCN",
    name: "NMCN",
    icon: Stethoscope,
    color: "#0284c7",
    bg: "from-sky-500 to-blue-600",
    description: "Nursing & Midwifery Council of Nigeria",
    field: "Healthcare",
    levels: [
      {
        id: "BASIC",
        label: "Basic (RN / RM)",
        formats: ["MCQ", "PRACTICAL"],
        delivery: "HYBRID",
        note: "Scenario-based MCQs (priority action, diagnosis, drug and IV dosage calculations) plus OSCE stations",
        subjectsKey: "NMCN_BASIC",
        alsoAssessed: ["OSCE: 12 stations of 5 minutes each", "Oral / viva defence"],
      },
      {
        id: "POST_BASIC",
        label: "Post-Basic",
        formats: ["MCQ", "PRACTICAL"],
        delivery: "HYBRID",
        note: "Specialist-track MCQs (perioperative, paediatric, A&E, public health…) plus OSCE stations",
        subjectsKey: "NMCN_POST_BASIC",
        alsoAssessed: ["OSCE: 12 stations of 5 minutes each", "Oral / viva defence"],
      },
      {
        id: "ADVANCED",
        label: "Advanced (BNSc)",
        formats: ["MCQ", "PRACTICAL"],
        delivery: "HYBRID",
        note: "University degree-level licensure: scenario MCQs plus OSCE stations",
        subjectsKey: "NMCN_ADVANCED",
        alsoAssessed: ["OSCE: 12 stations of 5 minutes each", "Oral / viva defence"],
      },
    ],
  },
  {
    id: "CIPM",
    name: "CIPM",
    icon: Users,
    color: "#7c3aed",
    bg: "from-violet-500 to-purple-600",
    description: "Chartered Institute of Personnel Management",
    field: "HR & Management",
    sittings: "March, June, September & December",
    levels: [
      {
        id: "FOUNDATION",
        label: "Foundation",
        formats: ["MCQ"],
        delivery: "CBT",
        note: "Remotely proctored online CBT, 1 hour per paper: definitions and principles",
        subjectsKey: "CIPM_FOUNDATION",
        defaults: { timeLimit: 60 },
      },
      {
        id: "INTERMEDIATE",
        label: "Intermediate (I & II)",
        formats: ["MCQ"],
        delivery: "CBT",
        note: "Remotely proctored online CBT, 1 hour per paper: accounting, statistics, behaviour and industrial relations",
        subjectsKey: "CIPM_INTERMEDIATE",
        defaults: { timeLimit: 60 },
      },
      {
        id: "PROFESSIONAL",
        label: "Professional Exam (PE I & II)",
        formats: ["MCQ"],
        delivery: "CBT",
        note: "Remotely proctored online CBT, 1 hour per paper: workplace scenarios, labour law and HR analytics",
        subjectsKey: "CIPM_PROFESSIONAL",
        defaults: { timeLimit: 60 },
      },
    ],
  },
  {
    id: "NIM",
    name: "NIM",
    icon: Briefcase,
    color: "#d97706",
    bg: "from-amber-500 to-yellow-500",
    description: "Nigerian Institute of Management",
    field: "Management",
    sittings: "MPE: May & November",
    levels: [
      {
        id: "PROFICIENCY",
        label: "Proficiency Certificate",
        formats: ["MCQ"],
        delivery: "CBT",
        note: "Timed online objective test leading to Graduate Membership (GMNIM)",
        subjectsKey: "NIM_PROFICIENCY",
      },
      {
        id: "MPE",
        label: "Management Professional Exam (I & II)",
        formats: ["MCQ", "THEORY"],
        delivery: "WRITTEN",
        note: "2-hour in-person papers: objective and short-answer questions, essays and case studies (AMNIM)",
        subjectsKey: "NIM_MPE",
        defaults: { timeLimit: 120 },
      },
    ],
  },
  {
    id: "NIESV",
    name: "NIESV",
    icon: BarChart,
    color: "#059669",
    bg: "from-emerald-500 to-green-600",
    description: "Nigerian Institution of Estate Surveyors & Valuers",
    field: "Real Estate",
    levels: [
      {
        id: "PQE",
        label: "Foundation (PQE 1–3)",
        formats: ["MCQ", "THEORY"],
        delivery: "WRITTEN",
        note: "Written papers: valuation computations and land tenure / legal problem solving",
        subjectsKey: "NIESV_PQE",
      },
      {
        id: "PPE",
        label: "Professional Practice (PPE)",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        note: "Applied estate agency, compulsory acquisition and professional ethics",
        subjectsKey: "NIESV_PPE",
      },
      {
        id: "ELECTION",
        label: "Corporate Election (ANIVS / RSV)",
        formats: ["THEORY"],
        delivery: "PORTFOLIO",
        note: "Defend a critical analysis of a real transaction or valuation you handled",
        subjectsKey: "NIESV_PROFESSIONAL",
        alsoAssessed: ["Logbook (2 years supervised pupillage)", "Thesis synopsis", "Oral interview"],
      },
    ],
  },
  {
    id: "CIBN",
    name: "CIBN",
    icon: Building2,
    color: "#1d4ed8",
    bg: "from-blue-600 to-indigo-600",
    description: "Chartered Institute of Bankers of Nigeria",
    field: "Banking & Finance",
    sittings: "April & October",
    levels: [
      {
        id: "DIPLOMA",
        label: "Diploma in Banking",
        formats: ["MCQ", "THEORY"],
        delivery: "CBT",
        note: "CBT: objective questions with structured banking computations (foundation banking and business modules)",
      },
      {
        id: "INTERMEDIATE",
        label: "Intermediate Professional",
        formats: ["MCQ", "THEORY"],
        delivery: "CBT",
        note: "CBT: core banking operations, law, accounting and economics, with balance-sheet scenarios",
        subjectsKey: "CIBN_INTERMEDIATE",
      },
      {
        id: "CHARTERED",
        label: "Chartered Banker",
        formats: ["MCQ", "THEORY"],
        delivery: "CBT",
        note: "CBT: strategic bank management, risk and credit analysis with applied management case studies",
        subjectsKey: "CIBN_CHARTERED",
        alsoAssessed: ["Experiential Learning Module", "Elective paper"],
      },
    ],
  },
  {
    id: "CIS",
    name: "CIS",
    icon: LineChart,
    color: "#0f766e",
    bg: "from-teal-700 to-cyan-700",
    description: "Chartered Institute of Stockbrokers",
    field: "Stockbroking",
    sittings: "March & September",
    levels: [
      {
        id: "LEVEL_1",
        label: "Professional Level 1",
        formats: ["MCQ"],
        delivery: "CBT",
        paperCount: 4,
        note: "100% CBT, 3 hours per paper, 150 MCQs: rapid quantitative and valuation calculations",
        subjectsKey: "CIS_LEVEL_1",
        defaults: { numQuestions: 150, timeLimit: 180 },
      },
      {
        id: "LEVEL_2",
        label: "Professional Level 2",
        formats: ["MCQ", "THEORY"],
        delivery: "HYBRID",
        paperCount: 4,
        note: "3 hours per paper: MCQs, short-answer problems and case studies requiring investment recommendations",
        subjectsKey: "CIS_LEVEL_2",
        alsoAssessed: ["Mandatory 3-month internship"],
        defaults: { timeLimit: 180 },
      },
    ],
  },
  {
    id: "NLS",
    name: "Law School",
    icon: Scale,
    color: "#7c2d12",
    bg: "from-orange-800 to-amber-700",
    description: "Nigerian Law School (Bar Finals)",
    field: "Law",
    sittings: "August / September",
    levels: [
      {
        id: "PAPER_1",
        label: "Paper 1 (MCQ)",
        formats: ["MCQ"],
        delivery: "WRITTEN",
        paperCount: 1,
        note: "100 OMR-shaded MCQs in 1 hour: 20 per course across the five Bar Finals courses",
        subjectsKey: "NLS_BAR_FINALS",
        defaults: { numQuestions: 100, timeLimit: 60 },
      },
      {
        id: "PAPER_2",
        label: "Paper 2 (Theory & Drafting)",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        paperCount: 5,
        note: "Five 3-hour papers: manual drafting (writs, charges, deeds, resolutions, wills) and procedural remedies",
        subjectsKey: "NLS_BAR_FINALS",
        defaults: { timeLimit: 180 },
      },
    ],
  },
  {
    id: "MDCN",
    name: "MDCN",
    icon: Stethoscope,
    color: "#2563eb",
    bg: "from-blue-600 to-sky-500",
    description: "Medical and Dental Council of Nigeria",
    field: "Medicine (Assessment)",
    sittings: "Twice yearly",
    levels: [
      {
        id: "PART_1",
        label: "Part 1",
        formats: ["MCQ"],
        delivery: "CBT",
        note: "Basic medical / dental sciences and pre-clinical foundations",
        subjectsKey: "MDCN_PART_1",
      },
      {
        id: "PART_2",
        label: "Part 2",
        formats: ["MCQ", "PRACTICAL"],
        delivery: "HYBRID",
        note: "Diagnostic and therapeutic reasoning MCQs plus clinical cases",
        subjectsKey: "MDCN_PART_2",
        alsoAssessed: ["OSCE", "Long and short clinical cases", "Oral viva"],
      },
    ],
  },
  {
    id: "NPMCN",
    name: "NPMCN",
    icon: HeartPulse,
    color: "#dc2626",
    bg: "from-red-600 to-rose-500",
    description: "National Postgraduate Medical College of Nigeria",
    field: "Medical Fellowship",
    levels: postgraduateLevels("NPMCN"),
  },
  {
    id: "WACS",
    name: "WACS",
    icon: Syringe,
    color: "#4338ca",
    bg: "from-indigo-700 to-blue-600",
    description: "West African College of Surgeons",
    field: "Medical Fellowship",
    levels: postgraduateLevels("surgical"),
  },
  {
    id: "WACP",
    name: "WACP",
    icon: Activity,
    color: "#0e7490",
    bg: "from-cyan-700 to-teal-600",
    description: "West African College of Physicians",
    field: "Medical Fellowship",
    levels: postgraduateLevels("medical"),
  },
  {
    id: "NSE",
    name: "NSE",
    icon: Radio,
    color: "#be185d",
    bg: "from-pink-600 to-rose-600",
    description: "Nigerian Society of Engineers",
    field: "Engineering",
    levels: [
      {
        id: "MNSE",
        label: "Corporate Membership (MNSE)",
        formats: ["MCQ"],
        delivery: "HYBRID",
        note: "1-hour CBT: discipline-specific engineering, English and ICT questions",
        alsoAssessed: ["Technical report defence", "Oral interview"],
        defaults: { timeLimit: 60 },
      },
    ],
  },
  {
    id: "COREN",
    name: "COREN",
    icon: HardHat,
    color: "#a16207",
    bg: "from-yellow-700 to-orange-600",
    description: "Council for the Regulation of Engineering in Nigeria",
    field: "Engineering",
    levels: [
      {
        id: "REGISTRATION",
        label: "R.Eng Registration",
        formats: ["THEORY"],
        delivery: "PORTFOLIO",
        note: "Assessed on real projects you designed or supervised; practise the scenario questions here",
        subjectsKey: "COREN_REGISTRATION",
        alsoAssessed: ["Work experience / technical design report", "Verified proposers", "Professional competency interview"],
      },
    ],
  },
  {
    id: "TRCN",
    name: "TRCN",
    icon: GraduationCap,
    color: "#15803d",
    bg: "from-green-700 to-emerald-600",
    description: "Teachers Registration Council of Nigeria",
    field: "Teaching",
    sittings: "May & November",
    levels: [
      {
        id: "PQE",
        label: "Professional Qualifying Exam",
        formats: ["MCQ"],
        delivery: "CBT",
        paperCount: 1,
        note: "60-minute CBT, 60 MCQs split equally across pedagogy, literacy, numeracy, ICT and safeguarding",
        subjectsKey: "TRCN_PQE",
        defaults: { numQuestions: 60, timeLimit: 60 },
      },
    ],
  },
  {
    id: "ICEN",
    name: "ICEN",
    icon: TrendingUp,
    color: "#0891b2",
    bg: "from-cyan-600 to-sky-600",
    description: "Institute of Chartered Economists of Nigeria",
    field: "Economics",
    sittings: "June & December",
    levels: [
      {
        id: "FOUNDATION",
        label: "Foundation",
        formats: ["MCQ", "THEORY"],
        delivery: "HYBRID",
        note: "Micro and macroeconomics, mathematics for economists and statistics",
        subjectsKey: "ICEN_FOUNDATION",
      },
      {
        id: "INTERMEDIATE",
        label: "Intermediate",
        formats: ["MCQ", "THEORY"],
        delivery: "HYBRID",
        note: "Economic theory, econometrics, public finance and monetary economics: analytical essays and data interpretation",
        subjectsKey: "ICEN_INTERMEDIATE",
      },
      {
        id: "PROFESSIONAL",
        label: "Professional I–III",
        formats: ["THEORY"],
        delivery: "HYBRID",
        note: "Applied econometrics, development economics and policy evaluation scenarios (leads to ACE)",
        subjectsKey: "ICEN_PROFESSIONAL",
        alsoAssessed: ["Research project"],
      },
    ],
  },
  {
    id: "NIQS",
    name: "NIQS",
    icon: Compass,
    color: "#65a30d",
    bg: "from-lime-600 to-green-600",
    description: "Nigerian Institute of Quantity Surveyors",
    field: "Quantity Surveying",
    levels: [
      {
        id: "GDE",
        label: "Graduateship Exam (GDE)",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        note: "Bridging written papers, mainly for HND holders",
        subjectsKey: "NIQS_WRITTEN",
      },
      {
        id: "TPC",
        label: "Test of Professional Competence",
        formats: ["THEORY"],
        delivery: "WRITTEN",
        note: "3-hour written paper: construction law, procurement, tendering and contract administration",
        subjectsKey: "NIQS_WRITTEN",
        alsoAssessed: ["2 years supervised practical training", "Logbook assessment"],
        defaults: { timeLimit: 180 },
      },
      {
        id: "PCI",
        label: "Professional Competency Interview",
        formats: ["PRACTICAL"],
        delivery: "PORTFOLIO",
        note: "Oral panel on Bills of Quantities, cost control and project valuations from your logbook",
        subjectsKey: "NIQS_PCI",
        alsoAssessed: ["Logbook", "Oral panel interview"],
      },
    ],
  },
  {
    id: "ARCON",
    name: "ARCON",
    icon: DraftingCompass,
    color: "#9333ea",
    bg: "from-purple-600 to-fuchsia-600",
    description: "Architects Registration Council of Nigeria",
    field: "Architecture",
    levels: [
      {
        id: "NIA_PART_1",
        label: "NIA Finals Part I",
        formats: ["THEORY"],
        delivery: "HYBRID",
        note: "B.Sc. benchmark: written theory papers alongside design studio juries",
        subjectsKey: "ARCON_NIA",
        alsoAssessed: ["Design studio jury"],
      },
      {
        id: "NIA_PART_2",
        label: "NIA Finals Part II",
        formats: ["THEORY"],
        delivery: "HYBRID",
        note: "M.Sc. benchmark: advanced design and technical synthesis written papers",
        subjectsKey: "ARCON_NIA",
        alsoAssessed: ["Design studio jury"],
      },
      {
        id: "PPCE",
        label: "Professional Practice (PPCE)",
        formats: ["THEORY", "PRACTICAL"],
        delivery: "PORTFOLIO",
        note: "Building codes, JCT/FIDIC contract administration, ethics and site supervision decisions",
        subjectsKey: "ARCON_PPCE",
        alsoAssessed: ["2-year logbook", "Case study report (2,000+ words)", "Oral defence"],
      },
    ],
  },
  {
    id: "MLSCN",
    name: "MLSCN",
    icon: TestTube,
    color: "#0d9488",
    bg: "from-teal-600 to-emerald-600",
    description: "Medical Laboratory Science Council of Nigeria",
    field: "Medical Lab Science",
    levels: (
      [
        ["MLA", "Medical Laboratory Assistant (MLA)"],
        ["MLT", "Medical Laboratory Technician (MLT)"],
        ["MLS", "Medical Laboratory Scientist (MLS)"],
      ] as const
    ).map(([id, label]) => ({
      id,
      label,
      formats: ["MCQ", "THEORY", "PRACTICAL"] as ProfessionalFormat[],
      delivery: "HYBRID" as const,
      note: "First and Final professional exams. Bench practicals and spot tests carry the most weight (40–50%)",
      subjectsKey: "MLSCN_CADRES",
      alsoAssessed: ["Wet-lab bench practicals (40–50%)", "Oral viva (20%)", "Logbook (10%)"],
    })),
  },
  {
    id: "PCN",
    name: "PCN",
    icon: Pill,
    color: "#e11d48",
    bg: "from-rose-600 to-red-600",
    description: "Pharmacists Council of Nigeria",
    field: "Pharmacy",
    sittings: "Twice yearly",
    levels: [
      {
        id: "PEP",
        label: "Pre-Registration Exam (PEP)",
        formats: ["MCQ"],
        delivery: "WRITTEN",
        paperCount: 1,
        note: "200 MCQs in 2h 15m on OMR, no calculators: drug interactions, dosing calculations and counselling",
        subjectsKey: "PCN_PEP",
        defaults: { numQuestions: 200, timeLimit: 135 },
      },
    ],
  },
];

// ── Lookups ──────────────────────────────────────────────────────────────────

export function getProfessionalExam(id?: ProfessionalExam | string | null) {
  return PROFESSIONAL_EXAMS.find((e) => e.id === String(id ?? "").toUpperCase());
}

export function getProfessionalLevel(
  examId?: ProfessionalExam,
  levelId?: string,
): ProfessionalLevel | undefined {
  return getProfessionalExam(examId)?.levels.find((l) => l.id === levelId);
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

/** Every question format any level of the exam is examined in (admin forms offer only these). */
export function getProfessionalExamFormats(id?: ProfessionalExam | string | null): ProfessionalFormat[] {
  const exam = getProfessionalExam(id);
  if (!exam) return [];
  const all = new Set<ProfessionalFormat>();
  exam.levels.forEach((l) => l.formats.forEach((f) => all.add(f)));
  return (["MCQ", "THEORY", "PRACTICAL"] as const).filter((f) => all.has(f));
}

/** Every subject label across the exam's levels, de-duplicated, in syllabus order (admin subject scoping). */
export function getProfessionalExamSubjects(id?: ProfessionalExam | string | null): string[] {
  const exam = getProfessionalExam(id);
  if (!exam) return [];
  const labels = new Set<string>();
  exam.levels.forEach((l) => {
    if (l.subjectsKey) (PROFESSIONAL_SUBJECTS[l.subjectsKey] ?? []).forEach((s) => labels.add(s));
  });
  return [...labels];
}

/**
 * The papers a student at this level sits, as subject labels. Levels without their own paper list
 * (e.g. CIBN Diploma) fall back to every paper the exam has, so there is always something to pick.
 */
export function getProfessionalLevelSubjects(
  examId?: ProfessionalExam | string | null,
  levelId?: string,
): string[] {
  const level = getProfessionalLevel(String(examId ?? "").toUpperCase() as ProfessionalExam, levelId);
  if (level?.subjectsKey) return PROFESSIONAL_SUBJECTS[level.subjectsKey] ?? [];
  return getProfessionalExamSubjects(examId);
}
