import { ExamType } from 'src/common/enums/enums';

/**
 * What the AI features know about the exam a question or conversation belongs to.
 * Every field is optional: with no context the prompts behave exactly as before.
 */
export interface PromptContext {
  examType?: ExamType | string | null;
  subject?: string | null;
  year?: number | null;
  candidateType?: string | null; // 'school' | 'private'
}

export interface ExamProfile {
  /** Short name used inside sentences, e.g. "WAEC". */
  name: string;
  /** Plural audience, used in the tutor persona: "... tutor for {audience}". */
  audience: string;
  /** Singular learner, used in "easy to follow for {learner}". */
  learner: string;
  /** Who the AI acts as in explain / scoring / grading: "You are an expert {examiner}". */
  examiner: string;
  /** Exam-specific instructions layered on top of the persona. */
  guidance: string;
}

// Used when there is no exam context at all — identical to the original hardcoded wording.
export const DEFAULT_PROFILE: Pick<
  ExamProfile,
  'audience' | 'learner' | 'examiner'
> = {
  audience: 'Nigerian secondary school and JAMB/WAEC/NECO students',
  learner: 'a Nigerian secondary school / JAMB student',
  examiner: 'Nigerian secondary school and JAMB examiner',
};

const MARKING_SCHEME_GUIDANCE =
  'Theory and essay answers are marked against a marking scheme that awards marks per correct point, step, ' +
  'formula, unit and correctly labelled diagram, so show full working, state formulae and units, and say which ' +
  'points earn marks. Use the terminology, spelling and syllabus scope this exam body uses for the subject, and ' +
  'answer at the depth the command word asks for (state, define, explain, describe, outline, differentiate, ' +
  'calculate). For objective questions, point out the trap behind each wrong option.';

const PROFILES: Partial<Record<ExamType, ExamProfile>> = {
  [ExamType.WAEC]: {
    name: 'WAEC',
    audience:
      'Nigerian secondary school students preparing for the WAEC (WASSCE) examination',
    learner: 'a Nigerian secondary school student preparing for WAEC',
    examiner: 'WAEC examiner',
    guidance: `Follow WAEC conventions. ${MARKING_SCHEME_GUIDANCE}`,
  },
  [ExamType.NECO]: {
    name: 'NECO',
    audience:
      'Nigerian secondary school students preparing for the NECO (SSCE) examination',
    learner: 'a Nigerian secondary school student preparing for NECO',
    examiner: 'NECO examiner',
    guidance: `Follow NECO conventions. ${MARKING_SCHEME_GUIDANCE}`,
  },
  [ExamType.NABTEB]: {
    name: 'NABTEB',
    audience:
      'Nigerian technical and business school students preparing for the NABTEB examination',
    learner: 'a Nigerian technical or business student preparing for NABTEB',
    examiner: 'NABTEB examiner',
    guidance:
      'Follow NABTEB conventions. This is a technical and business certification, so connect ideas to practical, ' +
      'trade-related and workplace applications, show working, and name tools, materials, safety measures and ' +
      'procedures where relevant. Marks are awarded per correct point, step and unit.',
  },
  [ExamType.BECE]: {
    name: 'BECE',
    audience: 'junior secondary (JSS3) students preparing for the BECE',
    learner: 'a junior secondary student preparing for the BECE',
    examiner: 'BECE examiner',
    guidance:
      'These are young learners at junior secondary level. Use short sentences and everyday Nigerian examples, ' +
      'and stay within the junior secondary curriculum — no senior-secondary or university-level detail.',
  },
  [ExamType.JUNIOR_NECO]: {
    name: 'Junior NECO',
    audience:
      'junior secondary students preparing for the Junior NECO examination',
    learner: 'a junior secondary student preparing for Junior NECO',
    examiner: 'Junior NECO examiner',
    guidance:
      'These are young learners at junior secondary level. Use short sentences and everyday Nigerian examples, ' +
      'and stay within the junior secondary curriculum — no senior-secondary or university-level detail.',
  },
  [ExamType.JAMB]: {
    name: 'JAMB UTME',
    audience: 'candidates preparing for the JAMB UTME',
    learner: 'a JAMB UTME candidate',
    examiner: 'JAMB UTME examiner',
    guidance:
      'This is the JAMB UTME: a timed, computer-based, multiple-choice exam, so speed and accuracy both matter. ' +
      'Give the fastest reliable route to the answer (a shortcut, an elimination strategy or a quick check) as ' +
      'well as the full reasoning, name the trap behind each wrong option, and stay within the JAMB syllabus for ' +
      'the subject. Keep it concise.',
  },
  [ExamType.POST_UTME]: {
    name: 'Post-UTME',
    audience: 'candidates preparing for university Post-UTME screening',
    learner: 'a Post-UTME candidate',
    examiner: 'university Post-UTME examiner',
    guidance:
      'Post-UTME screening questions are set by individual universities, are usually multiple-choice, and are ' +
      'often more applied or tricky than JAMB. Explain the reasoning carefully and do not assume any one ' +
      "institution's marking style.",
  },
  [ExamType.COMMON_ENTRANCE]: {
    name: 'Common Entrance',
    audience:
      'primary school pupils preparing for the Common Entrance examination',
    learner: 'a primary school pupil preparing for Common Entrance',
    examiner: 'Common Entrance examiner',
    guidance:
      'These are very young learners. Use very simple words, short sentences and familiar everyday examples.',
  },
};

// Professional bodies: adult candidates, technical register. One shared template, per-body details here.
const PROFESSIONAL_BODIES: Partial<
  Record<
    ExamType,
    { name: string; full: string; domain: string; extra?: string }
  >
> = {
  [ExamType.ICAN]: {
    name: 'ICAN',
    full: 'Institute of Chartered Accountants of Nigeria',
    domain:
      'accounting, auditing, taxation, financial reporting and business law',
    extra:
      'Show workings for computations (method earns marks) and name the applicable standard or statute, ' +
      'for example the relevant IFRS/IAS or tax law.',
  },
  [ExamType.NMCN]: {
    name: 'NMCN',
    full: 'Nursing and Midwifery Council of Nigeria',
    domain: 'nursing and midwifery practice',
    extra:
      'Put patient safety first and apply the nursing process. Where several answers look plausible, choose ' +
      'the safest and most clinically appropriate one and say why.',
  },
  [ExamType.CIPM]: {
    name: 'CIPM',
    full: 'Chartered Institute of Personnel Management of Nigeria',
    domain: 'human resource management',
    extra:
      'CIPM papers are fast, objective workplace scenarios: pick the answer that complies with Nigerian ' +
      'labour law and good HR practice, and say why. Show the working for HR metrics calculations such as ' +
      'turnover and absenteeism rates.',
  },
  [ExamType.NIM]: {
    name: 'NIM',
    full: 'Nigerian Institute of Management (Chartered)',
    domain: 'management',
    extra:
      'Proficiency papers are timed objective questions on management principles, ethics, project ' +
      'management and operations research. Professional papers also expect structured essays and ' +
      'organisational case-study analysis.',
  },
  [ExamType.NIESV]: {
    name: 'NIESV',
    full: 'Nigerian Institution of Estate Surveyors and Valuers',
    domain: 'estate surveying, valuation and property management',
    extra:
      'Show valuation workings step by step (method, capitalisation rate, adjustments) and cite the relevant ' +
      'land tenure or compulsory acquisition law. Applied questions are judged on how you would handle the ' +
      'transaction as a practising surveyor.',
  },
  [ExamType.CIBN]: {
    name: 'CIBN',
    full: 'Chartered Institute of Bankers of Nigeria',
    domain: 'banking and finance',
    extra:
      'Show workings for banking computations and credit or balance-sheet analysis. Tie answers to Nigerian ' +
      'banking practice and CBN regulation, and for higher-level questions give a clear recommendation.',
  },
  [ExamType.NSE]: {
    name: 'NSE',
    full: 'Nigerian Society of Engineers',
    domain: 'engineering',
    extra:
      'State the governing principle or formula, show calculations with units, and relate the answer to ' +
      'safe engineering practice.',
  },
  [ExamType.ICEN]: {
    name: 'ICEN',
    full: 'Institute of Chartered Economists of Nigeria',
    domain: 'economics',
    extra:
      'Support answers with the relevant model or theory, state assumptions, and interpret any data or ' +
      'regression output given. For policy questions weigh the trade-offs before concluding.',
  },
  [ExamType.NIQS]: {
    name: 'NIQS',
    full: 'Nigerian Institute of Quantity Surveyors',
    domain: 'quantity surveying and construction cost management',
    extra:
      'Show measurement and costing workings, and cite the contract provision or procurement rule that ' +
      'applies (construction law, tendering, contract administration).',
  },
  [ExamType.ARCON]: {
    name: 'ARCON',
    full: 'Architects Registration Council of Nigeria',
    domain: 'architecture',
    extra:
      'Cite the relevant building code or contract condition (for example JCT or FIDIC) and explain the ' +
      'decision a supervising architect should take on site.',
  },
  [ExamType.MLSCN]: {
    name: 'MLSCN',
    full: 'Medical Laboratory Science Council of Nigeria',
    domain: 'medical laboratory science',
    extra:
      'Describe the procedure, reagents, specimen handling and expected result, and the quality-control and ' +
      'safety steps. Bench practicals carry the most weight, so explain how a result is recognised at the bench.',
  },
  [ExamType.PCN]: {
    name: 'PCN',
    full: 'Pharmacists Council of Nigeria',
    domain: 'pharmacy practice',
    extra:
      'The PCN pre-registration exam is objective and calculators are not allowed, so show dosing ' +
      'calculations by hand. Flag drug interactions and the key counselling point for each answer.',
  },
  [ExamType.CIS]: {
    name: 'CIS',
    full: 'Chartered Institute of Stockbrokers',
    domain:
      'stockbroking, capital markets, securities trading and portfolio management',
    extra:
      'Ground answers in how the Nigerian capital market works (the Nigerian Exchange, the SEC and the ' +
      'securities laws and rules that govern dealers and issuers). Show workings for yield, return and ' +
      'valuation calculations.',
  },
  [ExamType.NLS]: {
    name: 'Nigerian Law School Bar Finals',
    full: 'Nigerian Law School (Bar Final examinations)',
    domain:
      'legal practice: civil and criminal litigation, corporate and property law practice, and professional ethics',
    extra:
      'Bar Finals test practice and procedure, not just doctrine: cite the governing statute, rule of court ' +
      'or rule of professional conduct, give the procedural steps in order, and apply them to the facts. ' +
      'For theory answers use the usual issue, rule, application, conclusion structure.',
  },
  [ExamType.MDCN]: {
    name: 'MDCN',
    full: 'Medical and Dental Council of Nigeria',
    domain:
      'clinical medicine, basic medical sciences and the licensing assessment for doctors',
    extra:
      'Answer as a clinician would: give the most likely diagnosis first, then the investigation and ' +
      'management in a safe order. For single-best-answer questions say why each distractor is wrong.',
  },
  [ExamType.NPMCN]: {
    name: 'NPMCN',
    full: 'National Postgraduate Medical College of Nigeria',
    domain:
      'postgraduate medical specialty training (fellowship Part 1 basic sciences and Part 2 clinical)',
    extra:
      'Candidates are doctors preparing for fellowship exams: go to specialist depth, cite guideline-level ' +
      'reasoning, and for clinical cases structure the answer as history, examination, investigation, ' +
      'diagnosis and management. Fellowship questions are mostly recalled by candidates rather than ' +
      'officially published, so treat the question as given and do not claim it is an official past question.',
  },
  [ExamType.WACS]: {
    name: 'WACS',
    full: 'West African College of Surgeons',
    domain: 'surgical specialty training and fellowship examinations',
    extra:
      'Go to specialist depth in surgical anatomy, pathophysiology, operative management and ' +
      'perioperative care, and structure clinical answers the way a fellowship viva would.',
  },
  [ExamType.WACP]: {
    name: 'WACP',
    full: 'West African College of Physicians',
    domain:
      'internal medicine, paediatrics, psychiatry, community health and related fellowship examinations',
    extra:
      'Go to specialist depth, reason from presentation to diagnosis to evidence-based management, and ' +
      'structure clinical answers the way a fellowship viva would.',
  },
  [ExamType.COREN]: {
    name: 'COREN',
    full: 'Council for the Regulation of Engineering in Nigeria',
    domain:
      'engineering practice, professional ethics and registration (COREN registration examination)',
    extra:
      'Combine technical fundamentals with the professional practice side: the COREN Act and code of ' +
      'conduct, safety and liability, and report writing. Show full working and units for calculations.',
  },
  [ExamType.TRCN]: {
    name: 'TRCN',
    full: 'Teachers Registration Council of Nigeria',
    domain:
      'teaching practice and the Professional Qualifying Examination (PQE): pedagogy, literacy, numeracy, ICT and safeguarding',
    extra:
      'The PQE is a 60-question, 60-minute CBT with 12 questions in each of five areas. Keep explanations short ' +
      'and exam-focused: name the theorist or principle, say why the best option is right, and why the others are not. ' +
      'Tie ethics and safeguarding answers to the TRCN code of conduct and child-protection practice in Nigerian schools.',
  },
};

function professionalProfile(examType: ExamType): ExamProfile | null {
  const b = PROFESSIONAL_BODIES[examType];
  if (!b) return null;
  return {
    name: b.name,
    audience: `candidates preparing for the ${b.full} (${b.name}) professional examination`,
    learner: `a candidate preparing for the ${b.name} professional examination`,
    examiner: `${b.name} examiner and professional tutor`,
    guidance:
      `This is a professional-body examination in ${b.domain}, taken by adult candidates — not a secondary ` +
      'school exam, so do not simplify to secondary-school level. Use the correct technical register and ' +
      'professional terminology, apply the standards, regulations, codes of practice and Nigerian law or practice ' +
      'that govern the field, show full working for calculations, and reason the way a practising professional ' +
      'would. Standards and regulations change: if you are not certain a rule is current, say so instead of ' +
      `guessing.${b.extra ? ` ${b.extra}` : ''}`,
  };
}

export function getExamProfile(
  examType?: ExamType | string | null,
): ExamProfile | null {
  if (!examType) return null;
  const key = String(examType).toLowerCase() as ExamType;
  return PROFILES[key] ?? professionalProfile(key);
}

/** 'further_mathematics' -> 'Further Mathematics' */
export function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function examLabel(ctx: PromptContext): string | null {
  if (!ctx.examType) return null;
  return getExamProfile(ctx.examType)?.name ?? humanize(String(ctx.examType));
}

/** e.g. "WAEC (private candidate) · Physics · 2019" — only the parts that are known. */
export function buildContextLine(ctx: PromptContext): string {
  const exam = examLabel(ctx);
  const candidate = ctx.candidateType
    ? ` (${ctx.candidateType} candidate)`
    : '';
  const parts = [
    exam ? `${exam}${candidate}` : null,
    ctx.subject ? humanize(ctx.subject) : null,
    ctx.year ? String(ctx.year) : null,
  ].filter(Boolean);
  return parts.length ? `Exam context: ${parts.join(' · ')}.` : '';
}

/**
 * The exam-specific layer appended to a feature's base prompt. Empty when there is no context, so
 * behaviour without an exam is unchanged.
 */
export function buildExamLayer(
  ctx: PromptContext,
  opts: { withGuidance: boolean },
): string {
  const line = buildContextLine(ctx);
  if (!line) return '';
  const profile = opts.withGuidance ? getExamProfile(ctx.examType) : null;
  if (!profile) return line;
  return [
    line,
    profile.guidance,
    'This exam context takes precedence over any audience or level stated earlier in these instructions.',
  ].join(' ');
}

/** Lets admins write one prompt that adapts: {{exam}}, {{subject}}, {{year}}, {{audience}}, {{examiner}}. */
export function applyPlaceholders(text: string, ctx: PromptContext): string {
  const profile = getExamProfile(ctx.examType);
  const values: Record<string, string> = {
    exam: examLabel(ctx) ?? 'the exam',
    subject: ctx.subject ? humanize(ctx.subject) : 'the subject',
    year: ctx.year ? String(ctx.year) : '',
    audience: profile?.audience ?? DEFAULT_PROFILE.audience,
    examiner: profile?.examiner ?? DEFAULT_PROFILE.examiner,
  };
  return text.replace(
    /\{\{\s*(exam|subject|year|audience|examiner)\s*\}\}/g,
    (_, k: string) => values[k],
  );
}

/** The "easy to follow for ..." phrase used inside user messages (see explain service). */
export function learnerPhrase(ctx: PromptContext): string {
  return getExamProfile(ctx.examType)?.learner ?? DEFAULT_PROFILE.learner;
}
