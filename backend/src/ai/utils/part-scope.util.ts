import { BadRequestException } from '@nestjs/common';
import { flattenEssayParts } from 'src/questions/utils/flatten-essay-parts.util';
import { leafModelAnswer, partReference } from 'src/questions/utils/part-reference.util';

/**
 * What an AI explanation / video lesson must be limited to when it is asked about ONE sub-question
 * (e.g. part (b) of Question 7) of a theory/practical question — never the whole question.
 */
export interface PartScope {
  path: string;
  label: string;
  text: string;
  marks: number;
  /** Headings/stems above this part, e.g. "(a) Radioactivity …". */
  context: string;
  /** This part's own mark scheme, or the whole scheme when it cannot be split (see modelAnswerIsWhole). */
  modelAnswer: string | null;
  modelAnswerIsWhole: boolean;
  /** This part's slice of the stored explanation — null when there is none or it cannot be isolated. */
  explanation: string | null;
}

/** Returns null for a request about the whole question; throws for a part that does not exist. */
export function resolvePartScope(
  question: { modelAnswer?: string | null; structure?: any; explanations?: { text?: string }[] },
  partPath: string | undefined,
): PartScope | null {
  if (partPath === undefined || partPath === '') return null;
  const leaf = flattenEssayParts(question.structure).find((l) => l.path === partPath);
  if (!leaf) throw new BadRequestException('Unknown question part.');
  const ref = partReference(
    question.modelAnswer,
    question.structure,
    partPath,
    leafModelAnswer(question.structure, partPath),
  );
  const expl = partReference(question.explanations?.[0]?.text, question.structure, partPath);
  return {
    path: leaf.path,
    label: leaf.label,
    text: leaf.text,
    marks: leaf.maxScore,
    context: leaf.context,
    modelAnswer: ref.text,
    modelAnswerIsWhole: ref.scope === 'question',
    explanation: expl.scope === 'part' ? expl.text : null,
  };
}

/** The prompt lines that confine the model to this one part. */
export function partScopeLines(scope: PartScope, verb: 'explain' | 'teach'): string[] {
  return [
    `You are asked to ${verb} ONLY sub-question ${scope.path}${scope.marks ? ` (${scope.marks} mark${scope.marks === 1 ? '' : 's'})` : ''}:\n` +
      `${scope.context ? scope.context + '\n' : ''}${scope.label} ${scope.text}`.trim(),
    `The question above has other sub-questions. They are NOT part of this request: do not solve, summarise, or even start from them — begin directly with sub-question ${scope.path}, and use earlier parts only if this one genuinely depends on their result (then just state that result).`,
    scope.modelAnswer
      ? scope.modelAnswerIsWhole
        ? `Mark scheme for the WHOLE question (use only the part that applies to sub-question ${scope.path}):\n${scope.modelAnswer}`
        : `Model answer / mark scheme for sub-question ${scope.path}:\n${scope.modelAnswer}`
      : '',
    scope.explanation ? `Official explanation on file for sub-question ${scope.path}: ${scope.explanation}` : '',
  ];
}
