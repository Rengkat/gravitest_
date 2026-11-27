import { Injectable } from '@nestjs/common';
import type { Question } from 'src/questions/entities/question.entity';
import { ChallengeStore } from './challenge.store';
import type { Challenge } from './entities/challenge.entity';
import { ChallengeInputError, LIMITS, type AutoPickFilters, type QuestionSnapshot } from './challenge.types';

/**
 * Turns bank questions into challenge questions. Only questions that can be graded automatically are
 * allowed (multiple choice, at least two options, a recorded correct answer that is one of the options).
 */
@Injectable()
export class ChallengeQuestionsService {
  constructor(private readonly store: ChallengeStore) {}

  snapshotOf(q: Question): QuestionSnapshot {
    const options = [...(q.options ?? [])].sort((a, b) => a.order - b.order).map((o) => ({ label: o.label, text: o.text ?? '', imageUrl: o.imageUrl ?? null }));
    const correct = q.answer?.correctLabel;
    if (options.length < 2) throw new ChallengeInputError(`Question "${this.short(q)}" needs at least two options.`);
    if (!correct || !options.some((o) => o.label === correct)) {
      throw new ChallengeInputError(`Question "${this.short(q)}" has no valid correct answer, so it cannot be graded.`);
    }
    return {
      questionText: q.questionText,
      imageUrl: q.questionImageUrl ?? null,
      passageText: q.passage?.passageText ?? null,
      options,
      correctLabel: correct,
      explanation: q.explanations?.[0]?.text ?? null,
      subject: String(q.subject),
      topic: q.topic ?? null,
      difficulty: String(q.difficulty),
      year: q.year ?? null,
    };
  }

  /** Adds bank questions after the existing ones. Questions already in the challenge are skipped. */
  async add(challengeId: string, questionIds: string[]): Promise<{ added: number; skipped: number }> {
    const existing = await this.store.getQuestions(challengeId);
    const have = new Set(existing.map((q) => q.questionId));
    const wanted = [...new Set(questionIds)].filter((id) => !have.has(id));
    if (existing.length + wanted.length > LIMITS.maxQuestions) {
      throw new ChallengeInputError(`A challenge can have at most ${LIMITS.maxQuestions} questions.`);
    }
    const loaded = await this.store.loadBankQuestions(wanted);
    const byId = new Map(loaded.map((q) => [q.id, q]));
    const missing = wanted.filter((id) => !byId.has(id));
    if (missing.length) throw new ChallengeInputError(`${missing.length} question(s) were not found in the question bank.`);

    let position = existing.reduce((m, q) => Math.max(m, q.position), 0);
    const rows = wanted.map((id) => ({ challengeId, questionId: id, position: ++position, snapshot: this.snapshotOf(byId.get(id)!) }));
    await this.store.addQuestions(rows);
    await this.store.setQuestionCount(challengeId, existing.length + rows.length);
    return { added: rows.length, skipped: questionIds.length - rows.length };
  }

  /** Random matching questions not already in the challenge; optionally adds them. */
  async autoPick(c: Challenge, filters: AutoPickFilters, apply: boolean) {
    const existing = await this.store.getQuestions(c.id);
    const room = LIMITS.maxQuestions - existing.length;
    const count = Math.min(filters.count, Math.max(0, room));
    const ids = await this.store.pickRandom(filters, existing.map((q) => q.questionId), count);
    const loaded = await this.store.loadBankQuestions(ids);
    // A random pick may land on a question that cannot be graded; skip those rather than fail the whole pick.
    const usable: Question[] = [];
    for (const q of loaded) {
      try {
        this.snapshotOf(q);
        usable.push(q);
      } catch {
        /* skipped */
      }
    }
    if (apply && usable.length) await this.add(c.id, usable.map((q) => q.id));
    return {
      requested: filters.count,
      found: usable.length,
      applied: apply,
      questions: usable.map((q) => ({ id: q.id, questionText: q.questionText.slice(0, 160), subject: String(q.subject), year: q.year, difficulty: String(q.difficulty) })),
    };
  }

  /** At publish time: re-freeze every question from the bank so late edits are included, and prove they are all still gradable. */
  async refreshSnapshots(challengeId: string): Promise<number> {
    const rows = await this.store.getQuestions(challengeId);
    const bank = new Map((await this.store.loadBankQuestions(rows.map((r) => r.questionId))).map((q) => [q.id, q]));
    const problems: string[] = [];
    for (const row of rows) {
      const src = bank.get(row.questionId);
      if (!src) {
        problems.push(`Question #${row.position} was removed from the bank.`);
        continue;
      }
      try {
        row.snapshot = this.snapshotOf(src);
      } catch (err) {
        problems.push(`Question #${row.position}: ${(err as Error).message}`);
      }
    }
    if (problems.length) throw new ChallengeInputError(problems.join(' '));
    for (const row of rows) await this.store.saveQuestion(row);
    return rows.length;
  }

  async copy(fromId: string, toId: string): Promise<number> {
    const rows = await this.store.getQuestions(fromId);
    await this.store.addQuestions(rows.map((r) => ({ challengeId: toId, questionId: r.questionId, position: r.position, snapshot: r.snapshot })));
    await this.store.setQuestionCount(toId, rows.length);
    return rows.length;
  }

  private short(q: Question): string {
    return q.questionText.length > 50 ? `${q.questionText.slice(0, 50)}…` : q.questionText;
  }
}
