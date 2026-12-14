import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ExplainQuestionDto {
  @IsUUID()
  questionId!: string;

  // The option label the student actually picked (e.g. 'B') — when given,
  // the explanation specifically addresses why that choice was wrong.
  @IsOptional()
  @IsString()
  studentAnswerLabel?: string;

  // Theory/practical only: the dot-path of ONE sub-question (e.g. "(b)" or "(a).(ii)"). The explanation is then
  // about that part alone, never the whole question. Omit it for MCQ or a whole-question explanation.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  partPath?: string;

  // 'standard' (default) is the normal explanation shown right after
  // answering. 'detailed' is the on-demand "explain more" follow-up —
  // step-by-step reasoning, a worked example, and common misconceptions.
  @IsOptional()
  @IsIn(['standard', 'detailed'])
  detailLevel?: 'standard' | 'detailed';
}
