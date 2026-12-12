/**
 * The exams Gravitest knows about. Values match the backend's ExamType enum exactly (they are sent to the
 * API and validated there), so a new exam is added in both places.
 */
export interface ExamOption {
  value: string;
  label: string;
}

export interface ExamGroup {
  label: string;
  options: ExamOption[];
}

export const EXAM_GROUPS: ExamGroup[] = [
  {
    label: "Secondary school & admission",
    options: [
      { value: "jamb", label: "JAMB UTME" },
      { value: "waec", label: "WAEC (WASSCE)" },
      { value: "neco", label: "NECO (SSCE)" },
      { value: "nabteb", label: "NABTEB" },
      { value: "post_utme", label: "Post-UTME" },
      { value: "bece", label: "BECE" },
      { value: "junior_neco", label: "Junior NECO" },
      { value: "common_entrance", label: "Common Entrance" },
    ],
  },
  {
    label: "Professional exams",
    options: [
      { value: "ican", label: "ICAN" },
      { value: "nmcn", label: "NMCN (Nursing & Midwifery)" },
      { value: "cipm", label: "CIPM" },
      { value: "nim", label: "NIM" },
      { value: "niesv", label: "NIESV" },
      { value: "cibn", label: "CIBN" },
      { value: "nse", label: "NSE" },
      { value: "icen", label: "ICEN" },
      { value: "niqs", label: "NIQS" },
      { value: "arcon", label: "ARCON" },
      { value: "mlscn", label: "MLSCN" },
      { value: "pcn", label: "PCN" },
      { value: "cis", label: "CIS" },
      { value: "nls", label: "Law School" },
      { value: "mdcn", label: "MDCN" },
      { value: "npmcn", label: "NPMCN" },
      { value: "wacs", label: "WACS" },
      { value: "wacp", label: "WACP" },
      { value: "coren", label: "COREN" },
      { value: "trcn", label: "TRCN" },
    ],
  },
];

export const EXAM_OPTIONS: ExamOption[] = EXAM_GROUPS.flatMap((g) => g.options);

export function examLabel(value: string | null | undefined): string {
  if (!value) return "All exams";
  return EXAM_OPTIONS.find((o) => o.value === value)?.label ?? value;
}
