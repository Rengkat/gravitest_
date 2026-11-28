import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Challenge } from './entities/challenge.entity';
import { ChallengeQuestion } from './entities/challenge-question.entity';
import { ChallengeEntry } from './entities/challenge-entry.entity';
import { Question } from 'src/questions/entities/question.entity';
import { StudentProfile } from 'src/students/entities/student-profile.entity';
import { User } from 'src/user/entities/user.entity';
import type { AutoPickFilters, ChallengeStatus, NotifiedFlags } from './challenge.types';

export interface BankFilters {
  q?: string;
  examType?: string;
  subject?: string;
  difficulty?: string;
  topic?: string;
  year?: number;
}

export interface BankRow {
  id: string;
  questionText: string;
  examType: string;
  subject: string;
  year: number;
  difficulty: string;
  topic: string | null;
  hasImage: boolean;
}

export interface RankUpdate {
  entryId: string;
  rank: number;
  prizeRank: number | null;
  prizeStatus: string;
}

export interface UserLite {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phoneNumber?: string | null;
  avatarUrl: string | null;
}

/** Rows come back as `[rows, count]` from an UPDATE ... RETURNING in the pg driver, and as `rows` from a SELECT. */
const rowsOf = (res: unknown): any[] => (Array.isArray(res) && Array.isArray(res[0]) ? (res[0] as any[]) : (res as any[]));

/**
 * ALL of the challenge feature's database access, in one place. Anything that must be race-safe (joining
 * a full challenge, starting an attempt, saving an answer, submitting, moving a challenge between states)
 * is a single conditional UPDATE here, so two requests — or two servers — can never both win.
 * The services above contain the rules; this class contains only the SQL, which keeps the rules testable.
 */
@Injectable()
export class ChallengeStore {
  constructor(
    @InjectRepository(Challenge) private readonly challenges: Repository<Challenge>,
    @InjectRepository(ChallengeQuestion) private readonly cqs: Repository<ChallengeQuestion>,
    @InjectRepository(ChallengeEntry) private readonly entries: Repository<ChallengeEntry>,
    @InjectRepository(Question) private readonly bank: Repository<Question>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(StudentProfile) private readonly profiles: Repository<StudentProfile>,
  ) {}

  // ─── challenges ────────────────────────────────────────────────────────────

  getChallenge(id: string): Promise<Challenge | null> {
    return this.challenges.findOne({ where: { id } });
  }

  async createChallenge(data: Partial<Challenge>): Promise<Challenge> {
    return this.challenges.save(this.challenges.create(data));
  }

  saveChallenge(c: Challenge): Promise<Challenge> {
    return this.challenges.save(c);
  }

  async deleteChallenge(id: string): Promise<void> {
    await this.cqs.delete({ challengeId: id });
    await this.challenges.delete({ id });
  }

  async listAdmin(opts: { status?: string; q?: string; page: number; limit: number }): Promise<{ items: Challenge[]; total: number }> {
    const qb = this.challenges.createQueryBuilder('c');
    if (opts.status) qb.andWhere('c.status = :status', { status: opts.status });
    if (opts.q) qb.andWhere('c.title ILIKE :q', { q: `%${opts.q}%` });
    qb.orderBy('c.createdAt', 'DESC')
      .skip((opts.page - 1) * opts.limit)
      .take(opts.limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  /** Open right now: published, inside its window. (Judged by the clock, so a late cron never blocks students.) */
  listLive(now: Date): Promise<Challenge[]> {
    return this.challenges
      .createQueryBuilder('c')
      .where('c.status IN (:...s)', { s: ['scheduled', 'live'] })
      .andWhere('c.startsAt <= :now AND c.endsAt > :now', { now })
      .orderBy('c.endsAt', 'ASC')
      .getMany();
  }

  listUpcoming(now: Date): Promise<Challenge[]> {
    return this.challenges
      .createQueryBuilder('c')
      .where('c.status = :s', { s: 'scheduled' })
      .andWhere('c.startsAt > :now', { now })
      .orderBy('c.startsAt', 'ASC')
      .getMany();
  }

  listCompleted(limit: number): Promise<Challenge[]> {
    return this.challenges.find({ where: { status: 'completed' as ChallengeStatus }, order: { finalizedAt: 'DESC' }, take: limit });
  }

  listByIds(ids: string[]): Promise<Challenge[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.challenges.find({ where: { id: In(ids) } });
  }

  /** Atomically move a challenge between states. True only for the ONE caller whose update matched. */
  async transition(id: string, from: ChallengeStatus[], patch: Partial<Challenge>): Promise<boolean> {
    const res = await this.challenges
      .createQueryBuilder()
      .update(Challenge)
      .set(patch as any)
      .where('id = :id AND status IN (:...from)', { id, from })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  async dueToOpen(now: Date): Promise<Challenge[]> {
    return this.challenges.createQueryBuilder('c').where("c.status = 'scheduled' AND c.startsAt <= :now", { now }).getMany();
  }

  /** Whose window has ended and that have not been closed yet (live, or scheduled-then-missed). */
  async dueToClose(now: Date): Promise<Challenge[]> {
    return this.challenges.createQueryBuilder('c').where("c.status IN ('scheduled','live') AND c.endsAt <= :now", { now }).getMany();
  }

  async stuckFinalizing(olderThan: Date): Promise<Challenge[]> {
    return this.challenges.createQueryBuilder('c').where("c.status = 'finalizing' AND c.updatedAt < :t", { t: olderThan }).getMany();
  }

  scheduledBetween(from: Date, to: Date): Promise<Challenge[]> {
    return this.challenges
      .createQueryBuilder('c')
      .where("c.status = 'scheduled' AND c.startsAt > :from AND c.startsAt <= :to", { from, to })
      .getMany();
  }

  liveEndingBefore(now: Date, to: Date): Promise<Challenge[]> {
    return this.challenges
      .createQueryBuilder('c')
      .where("c.status IN ('scheduled','live') AND c.startsAt <= :now AND c.endsAt > :now AND c.endsAt <= :to", { now, to })
      .getMany();
  }

  /** Links a challenge to the draft created for its next occurrence; true only for the first caller. */
  async claimNext(id: string, nextId: string): Promise<boolean> {
    const res = await this.challenges
      .createQueryBuilder()
      .update(Challenge)
      .set({ nextOccurrenceId: nextId })
      .where('id = :id AND "nextOccurrenceId" IS NULL', { id })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /** Sets a "this notification was sent" flag; true only for the first caller, so each goes out once. */
  async claimNotified(id: string, flag: keyof NotifiedFlags): Promise<boolean> {
    const res = await this.challenges.query(
      `UPDATE "challenges" SET "notified" = COALESCE("notified", '{}'::jsonb) || jsonb_build_object($2::text, true)
       WHERE "id" = $1 AND NOT (COALESCE("notified", '{}'::jsonb) ? $2::text) RETURNING "id"`,
      [id, flag],
    );
    return rowsOf(res).length > 0;
  }

  /** True when a place was reserved (respecting maxParticipants). */
  async reserveSeat(id: string): Promise<boolean> {
    const res = await this.challenges
      .createQueryBuilder()
      .update(Challenge)
      .set({ participantCount: () => '"participantCount" + 1' })
      .where('id = :id AND ("maxParticipants" IS NULL OR "participantCount" < "maxParticipants")', { id })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  async releaseSeat(id: string): Promise<void> {
    await this.challenges.query(`UPDATE "challenges" SET "participantCount" = GREATEST("participantCount" - 1, 0) WHERE "id" = $1`, [id]);
  }

  async countSubmitted(id: string): Promise<void> {
    await this.challenges.query(`UPDATE "challenges" SET "submittedCount" = "submittedCount" + 1 WHERE "id" = $1`, [id]);
  }

  /** Re-derive both counters from the entries (used when finalizing, so they are exactly right). */
  async recountEntries(id: string): Promise<{ participantCount: number; submittedCount: number }> {
    const participantCount = await this.entries.count({ where: { challengeId: id } });
    const submittedCount = await this.entries.count({ where: { challengeId: id, status: 'submitted' } });
    await this.challenges.update({ id }, { participantCount, submittedCount });
    return { participantCount, submittedCount };
  }

  // ─── questions ─────────────────────────────────────────────────────────────

  getQuestions(challengeId: string): Promise<ChallengeQuestion[]> {
    return this.cqs.find({ where: { challengeId }, order: { position: 'ASC' } });
  }

  async addQuestions(rows: Partial<ChallengeQuestion>[]): Promise<void> {
    if (rows.length) await this.cqs.save(rows.map((r) => this.cqs.create(r)));
  }

  saveQuestion(q: ChallengeQuestion): Promise<ChallengeQuestion> {
    return this.cqs.save(q);
  }

  async removeQuestion(challengeId: string, id: string): Promise<boolean> {
    const res = await this.cqs.delete({ id, challengeId });
    return (res.affected ?? 0) > 0;
  }

  async setPositions(challengeId: string, orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      await this.cqs.update({ id: orderedIds[i], challengeId }, { position: i + 1 });
    }
  }

  async setQuestionCount(id: string, questionCount: number): Promise<void> {
    await this.challenges.update({ id }, { questionCount });
  }

  async searchBank(f: BankFilters, page: number, limit: number): Promise<{ items: BankRow[]; total: number }> {
    const qb = this.bankQuery(f)
      .select(['q.id', 'q.questionText', 'q.examType', 'q.subject', 'q.year', 'q.difficulty', 'q.topic', 'q.questionImageUrl'])
      .orderBy('q.year', 'DESC')
      .addOrderBy('q.id', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit);
    const [rows, total] = await qb.getManyAndCount();
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        questionText: r.questionText,
        examType: r.examType,
        subject: r.subject,
        year: r.year,
        difficulty: r.difficulty,
        topic: r.topic,
        hasImage: !!r.questionImageUrl,
      })),
    };
  }

  /** Random bank questions matching the filters, skipping ones already used. Returns ids only. */
  async pickRandom(f: AutoPickFilters, excludeIds: string[], count: number): Promise<string[]> {
    const qb = this.bankQuery({ examType: f.examType });
    if (f.subjects?.length) qb.andWhere('q.subject IN (:...subjects)', { subjects: f.subjects });
    if (f.difficulties?.length) qb.andWhere('q.difficulty IN (:...diffs)', { diffs: f.difficulties });
    if (f.years?.length) qb.andWhere('q.year IN (:...years)', { years: f.years });
    if (f.topics?.length) qb.andWhere('q.topic IN (:...topics)', { topics: f.topics });
    if (excludeIds.length) qb.andWhere('q.id NOT IN (:...excl)', { excl: excludeIds });
    const rows = await qb.select(['q.id']).orderBy('RANDOM()').limit(count).getMany();
    return rows.map((r) => r.id);
  }

  loadBankQuestions(ids: string[]): Promise<Question[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.bank.find({ where: { id: In(ids) }, relations: { options: true, answer: true, explanations: true, passage: true } });
  }

  private bankQuery(f: BankFilters) {
    // Only active multiple-choice questions that have a recorded correct answer can be graded automatically.
    const qb = this.bank
      .createQueryBuilder('q')
      .innerJoin('q.answer', 'a')
      .where('q.isActive = true')
      .andWhere('q.type = :type', { type: 'mcq' });
    if (f.examType) qb.andWhere('q.examType = :examType', { examType: f.examType });
    if (f.subject) qb.andWhere('q.subject = :subject', { subject: f.subject });
    if (f.difficulty) qb.andWhere('q.difficulty = :difficulty', { difficulty: f.difficulty });
    if (f.year) qb.andWhere('q.year = :year', { year: f.year });
    if (f.topic) qb.andWhere('q.topic ILIKE :topic', { topic: `%${f.topic}%` });
    if (f.q) qb.andWhere('q.questionText ILIKE :text', { text: `%${f.q}%` });
    return qb;
  }

  // ─── entries ───────────────────────────────────────────────────────────────

  getEntry(challengeId: string, userId: string): Promise<ChallengeEntry | null> {
    return this.entries.findOne({ where: { challengeId, userId } });
  }

  getEntryById(id: string): Promise<ChallengeEntry | null> {
    return this.entries.findOne({ where: { id } });
  }

  /** Throws the pg unique-violation (23505) if this student already has an entry. */
  insertEntry(challengeId: string, userId: string): Promise<ChallengeEntry> {
    return this.entries.save(this.entries.create({ challengeId, userId, status: 'joined' }));
  }

  entriesForUser(userId: string): Promise<ChallengeEntry[]> {
    return this.entries.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  entriesForUserIn(userId: string, challengeIds: string[]): Promise<ChallengeEntry[]> {
    if (!challengeIds.length) return Promise.resolve([]);
    return this.entries.find({ where: { userId, challengeId: In(challengeIds) } });
  }

  async claimStart(entryId: string, patch: Partial<ChallengeEntry>): Promise<boolean> {
    const res = await this.entries
      .createQueryBuilder()
      .update(ChallengeEntry)
      .set(patch as any)
      .where("id = :id AND status = 'joined'", { id: entryId })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /**
   * Records one answer. Succeeds only while the attempt is in progress and the deadline (plus a short
   * network grace) has not passed, and never loses a concurrent answer to a different question.
   */
  async saveAnswer(entryId: string, questionId: string, key: string | null, graceMs: number): Promise<{ ok: boolean; answered: number }> {
    const set =
      key === null
        ? `"answers" = COALESCE("answers", '{}'::jsonb) - $1::text`
        : `"answers" = COALESCE("answers", '{}'::jsonb) || jsonb_build_object($1::text, $4::text)`;
    const params: unknown[] = key === null ? [questionId, entryId, graceMs] : [questionId, entryId, graceMs, key];
    const res = await this.entries.query(
      `UPDATE "challenge_entries" SET ${set}, "updatedAt" = now()
       WHERE "id" = $2 AND "status" = 'in_progress' AND "deadlineAt" > now() - ($3::int * interval '1 millisecond')
       RETURNING "answers"`,
      params,
    );
    const rows = rowsOf(res);
    if (!rows.length) return { ok: false, answered: 0 };
    return { ok: true, answered: Object.keys(rows[0].answers ?? {}).length };
  }

  async saveBlur(entryId: string, blur: number): Promise<void> {
    await this.entries.query(
      `UPDATE "challenge_entries"
       SET "integrity" = jsonb_set(COALESCE("integrity", '{}'::jsonb), '{blur}',
             to_jsonb(GREATEST(COALESCE(("integrity"->>'blur')::int, 0), $2::int)))
       WHERE "id" = $1 AND "status" = 'in_progress'`,
      [entryId, blur],
    );
  }

  async claimSubmit(entryId: string, patch: Partial<ChallengeEntry>): Promise<boolean> {
    const res = await this.entries
      .createQueryBuilder()
      .update(ChallengeEntry)
      .set(patch as any)
      .where("id = :id AND status = 'in_progress'", { id: entryId })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /** Submitted entries best-first (same order as rankEntries). */
  submittedBestFirst(challengeId: string, limit?: number): Promise<ChallengeEntry[]> {
    const qb = this.entries
      .createQueryBuilder('e')
      .where("e.challengeId = :id AND e.status = 'submitted'", { id: challengeId })
      .orderBy('e.score', 'DESC')
      .addOrderBy('e.timeTakenSec', 'ASC')
      .addOrderBy('e.submittedAt', 'ASC')
      .addOrderBy('e.id', 'ASC');
    if (limit) qb.limit(limit);
    return qb.getMany();
  }

  /** How many submitted entries beat this one (so rank = that + 1). Mirrors rankEntries' tie-breaks exactly. */
  countBetter(challengeId: string, e: { id: string; score: number; timeTakenSec: number; submittedAt: Date }): Promise<number> {
    return this.entries
      .createQueryBuilder('e')
      .where("e.challengeId = :cid AND e.status = 'submitted'", { cid: challengeId })
      .andWhere(
        `(e.score > :score OR (e.score = :score AND (e.timeTakenSec < :t OR (e.timeTakenSec = :t AND (e.submittedAt < :at OR (e.submittedAt = :at AND e.id < :eid))))))`,
        { score: e.score, t: e.timeTakenSec, at: e.submittedAt, eid: e.id },
      )
      .getCount();
  }

  entriesInProgress(challengeId: string): Promise<ChallengeEntry[]> {
    return this.entries.find({ where: { challengeId, status: 'in_progress' } });
  }

  expiredInProgress(before: Date, limit: number): Promise<ChallengeEntry[]> {
    return this.entries
      .createQueryBuilder('e')
      .where("e.status = 'in_progress' AND e.deadlineAt < :before", { before })
      .orderBy('e.deadlineAt', 'ASC')
      .limit(limit)
      .getMany();
  }

  /** Writes final ranks/prizes in bulk. A prize already marked PAID is never downgraded. */
  async applyRanks(challengeId: string, updates: RankUpdate[]): Promise<void> {
    // Anyone not in the ranking (disqualified, never submitted) has no rank and no pending prize.
    await this.entries.query(
      `UPDATE "challenge_entries"
       SET "rank" = NULL, "prizeRank" = NULL,
           "prizeStatus" = CASE WHEN "prizeStatus" = 'paid' THEN 'paid' WHEN "prizeStatus" = 'pending' THEN 'forfeited' ELSE "prizeStatus" END
       WHERE "challengeId" = $1 AND "status" <> 'submitted'`,
      [challengeId],
    );
    const CHUNK = 500;
    for (let i = 0; i < updates.length; i += CHUNK) {
      const chunk = updates.slice(i, i + CHUNK);
      const params: unknown[] = [];
      const values = chunk
        .map((u, k) => {
          params.push(u.entryId, u.rank, u.prizeRank, u.prizeStatus);
          const b = k * 4;
          return `($${b + 1}::uuid, $${b + 2}::int, $${b + 3}::int, $${b + 4}::text)`;
        })
        .join(', ');
      await this.entries.query(
        `UPDATE "challenge_entries" AS e
         SET "rank" = v.rank, "prizeRank" = v.prize,
             "prizeStatus" = CASE WHEN e."prizeStatus" = 'paid' AND v.prize IS NOT NULL THEN 'paid' ELSE v.pstatus END
         FROM (VALUES ${values}) AS v(id, rank, prize, pstatus)
         WHERE e."id" = v.id`,
        params,
      );
    }
  }

  async listParticipants(challengeId: string, page: number, limit: number, search?: string): Promise<{ items: ChallengeEntry[]; total: number }> {
    const qb = this.entries.createQueryBuilder('e').where('e.challengeId = :id', { id: challengeId });
    if (search) {
      qb.innerJoin(User, 'u', 'u.id = e.userId').andWhere('(u.firstName ILIKE :s OR u.lastName ILIKE :s OR u.email ILIKE :s)', { s: `%${search}%` });
    }
    // One row per entry (the user join is only a filter), so plain offset/limit is exact and avoids TypeORM's
    // two-step "distinct ids" query, which does not mix well with NULLS LAST ordering.
    qb.orderBy('e.rank', 'ASC', 'NULLS LAST')
      .addOrderBy('e.score', 'DESC')
      .addOrderBy('e.createdAt', 'ASC')
      .offset((page - 1) * limit)
      .limit(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  entriesForAnalytics(challengeId: string): Promise<ChallengeEntry[]> {
    return this.entries.find({ where: { challengeId, status: 'submitted' }, select: ['id', 'score', 'timeTakenSec', 'answers', 'questionOrder'] });
  }

  async saveEntry(e: ChallengeEntry): Promise<ChallengeEntry> {
    return this.entries.save(e);
  }

  /** The top three of recently completed challenges (prize or not), for the hub's "Hall of fame". */
  recentWinners(limit: number): Promise<Array<{ entry: ChallengeEntry; challenge: Challenge }>> {
    return this.entries
      .createQueryBuilder('e')
      .innerJoinAndMapOne('e.__c', Challenge, 'c', 'c.id = e.challengeId')
      .where("c.status = 'completed' AND e.rank IS NOT NULL AND e.rank <= 3 AND e.status = 'submitted'")
      .orderBy('c.finalizedAt', 'DESC')
      .addOrderBy('e.rank', 'ASC')
      .limit(limit)
      .getMany()
      .then((rows) => rows.map((r: any) => ({ entry: r, challenge: r.__c as Challenge })));
  }

  // ─── people ────────────────────────────────────────────────────────────────

  async getUsers(ids: string[]): Promise<Map<string, UserLite>> {
    if (!ids.length) return new Map();
    const rows = await this.users.find({
      where: { id: In(ids) },
      select: ['id', 'firstName', 'lastName', 'email', 'phoneNumber', 'avatarUrl'],
    });
    return new Map(rows.map((u) => [u.id, u]));
  }

  async examTargetsOf(userId: string): Promise<string[]> {
    const p = await this.profiles.findOne({ where: { user: { id: userId } } as any, select: ['id', 'examTargets'] as any });
    return (p?.examTargets as string[] | undefined) ?? [];
  }

  /** Active students/professional students to tell about a challenge. Empty exam targets = interested in everything. */
  async audience(examType: string | null, targeted: boolean): Promise<string[]> {
    const qb = this.profiles
      .createQueryBuilder('sp')
      .innerJoin('sp.user', 'u')
      .select('u.id', 'id')
      .where('u.isActive = true')
      .andWhere('u.role IN (:...roles)', { roles: ['student', 'professional_student'] });
    if (targeted && examType) {
      qb.andWhere('(cardinality(sp."examTargets") = 0 OR sp."examTargets"::text[] @> ARRAY[:exam]::text[])', { exam: examType });
    }
    const rows: { id: string }[] = await qb.getRawMany();
    return rows.map((r) => r.id);
  }

  async entrantIds(challengeId: string, statuses: string[]): Promise<string[]> {
    const rows = await this.entries.find({ where: { challengeId, status: In(statuses) as any }, select: ['userId'] });
    return rows.map((r) => r.userId);
  }
}
