import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { User } from 'src/user/entities/user.entity';
import { UserRole } from 'src/common/enums/enums';
import { LeaderboardEntry } from './types/students.types';
import { buildPerformance, PerfFilters } from './utils/performance.util';
import { StudentProfile } from './entities/student-profile.entity';
import { WeakTopic } from './entities/weak-topic.entity';
import { ExamSession } from './entities/exam-session.entity';
import { StudyStreak } from './entities/study-streak.entity';
import { StudyActivity } from './entities/study-activity.entity';
import { TopicMasteryHistory } from './entities/topic-mastery-history.entity';

import {
  ActivityQueryDto,
  AdminUpdateStudentDto,
  AwardXpDto,
  RecordActivityDto,
  SessionHistoryFiltersDto,
  StudentFiltersDto,
  UpdateStudentProfileDto,
  WeakTopicFiltersDto,
} from './dto/update-student.dto';

import {
  DerivedWeakTopic,
  LeaderboardResult,
  StudentOverview,
  StudentPerformance,
} from './types/students.types';
import { PaginationProvider } from 'src/common/pagination/pagination.provider';
import { PaginatedResult } from 'src/common/pagination/pagination.interface';
import {
  SessionStatus,
  StreakStatus,
  SubscriptionStatus,
  SubscriptionTier,
  WeakTopicStatus,
} from 'src/common/enums/enums';
import { Subscription } from 'src/subscriptions/entities/subscription.entity';

// Streak "days" are calendar days in the students' timezone (Nigeria by
// default), not UTC. With UTC, anything studied between 00:00 and 01:00 WAT
// landed on the previous day, so two sessions on the same local day could
// count as two streak days — and a late-night session could break a streak.
const STUDY_TIMEZONE = process.env.STUDY_TIMEZONE || 'Africa/Lagos';

/** YYYY-MM-DD for `date` in the study timezone ('en-CA' formats as ISO). */
function studyDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STUDY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** The calendar day before a YYYY-MM-DD string. */
function previousDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split('T')[0];
}

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(StudentProfile)
    private readonly profileRepo: Repository<StudentProfile>,

    @InjectRepository(WeakTopic)
    private readonly weakTopicRepo: Repository<WeakTopic>,

    @InjectRepository(ExamSession)
    private readonly sessionRepo: Repository<ExamSession>,

    @InjectRepository(StudyStreak)
    private readonly streakRepo: Repository<StudyStreak>,

    @InjectRepository(StudyActivity)
    private readonly activityRepo: Repository<StudyActivity>,

    @InjectRepository(TopicMasteryHistory)
    private readonly masteryRepo: Repository<TopicMasteryHistory>,

    private readonly dataSource: DataSource,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  // ─── FIND ONE (by profile id or user id) ─────────────────────────────────

  async findByProfileId(profileId: string): Promise<StudentProfile> {
    const profile = await this.profileRepo.findOne({
      where: { id: profileId },
      relations: ['weakTopics', 'streakHistory'],
    });
    if (!profile)
      throw new NotFoundException(`Student profile "${profileId}" not found.`);
    return profile;
  }

  async findByUserId(userId: string): Promise<StudentProfile> {
    const profile =
      (await this.loadProfileByUserId(userId)) ??
      (await this.createMissingProfile(userId));
    if (!profile)
      throw new NotFoundException(`No student profile for user "${userId}".`);
    return profile;
  }

  private loadProfileByUserId(userId: string): Promise<StudentProfile | null> {
    return this.profileRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.weakTopics', 'weakTopics')
      .where('p.user_id = :userId', { userId })
      .getOne();
  }

  /**
   * A learner account should always have a profile, but accounts created through social login
   * before profiles were provisioned there do not. Create it on first use so those users are not
   * locked out. Returns null for users who are not learners (admins), which stays a 404.
   */
  private async createMissingProfile(
    userId: string,
  ): Promise<StudentProfile | null> {
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: userId, deletedAt: IsNull() } });
    if (
      !user ||
      (user.role !== UserRole.STUDENT &&
        user.role !== UserRole.PROFESSIONAL_STUDENT)
    ) {
      return null;
    }
    try {
      await this.profileRepo.save(
        this.profileRepo.create({
          user,
          totalXp: 0,
          level: 1,
          levelTitle: 'Beginner',
          currentStreak: 0,
          longestStreak: 0,
        }),
      );
    } catch (error: any) {
      // 23505: another request created it first — that is fine, load theirs.
      if (error?.code !== '23505') throw error;
    }
    return this.loadProfileByUserId(userId);
  }

  // ─── LIST / SEARCH (admin) ────────────────────────────────────────────────

  async findAll(
    filters: StudentFiltersDto,
  ): Promise<PaginatedResult<StudentProfile>> {
    const {
      page,
      limit,
      search,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
      ...fieldFilters
    } = filters;

    const qb = this.profileRepo
      .createQueryBuilder('p')
      .leftJoin('p.user', 'u')
      .addSelect([
        'u.id',
        'u.firstName',
        'u.lastName',
        'u.email',
        'u.avatarUrl',
        'u.isActive',
      ]);

    if (search) {
      qb.andWhere(
        '(u.firstName ILIKE :s OR u.lastName ILIKE :s OR u.email ILIKE :s)',
        { s: `%${search}%` },
      );
    }

    if (fieldFilters.examTarget)
      qb.andWhere(':examTarget = ANY(p.examTargets)', {
        examTarget: fieldFilters.examTarget,
      });

    const isActive = fieldFilters.isActive;

    if (isActive === true || (isActive as any) === 'true')
      qb.andWhere('u.isActive = true');
    else if (isActive === false || (isActive as any) === 'false')
      qb.andWhere('u.isActive = false');

    const sortMap: Record<string, string> = {
      createdAt: 'p.createdAt',
      totalXp: 'p.totalXp',
      averageScore: 'p.averageScore',
      currentStreak: 'p.currentStreak',
      totalExamsTaken: 'p.totalExamsTaken',
    };
    qb.orderBy(sortMap[sortBy] ?? 'p.createdAt', sortOrder);

    return this.paginationProvider.paginateQueryBuilder(qb, { page, limit });
  }

  // ─── DASHBOARD OVERVIEW ───────────────────────────────────────────────────

  /**
   * "Topics to improve" for the dashboard. Nothing in the app ever wrote to the weak_topics table, so this card
   * was always empty. It is now worked out from the topic scores in the student's recent completed sessions
   * (last 90 days, at least 5 questions per topic, below 60%), weakest first.
   */
  private async deriveWeakTopics(
    profileId: string,
  ): Promise<DerivedWeakTopic[]> {
    const now = new Date();
    const days = 90;
    const sessions = await this.sessionRepo
      .createQueryBuilder('s')
      .where('s.studentProfileId = :profileId', { profileId })
      .andWhere('s.status IN (:...done)', {
        done: [SessionStatus.SUBMITTED, SessionStatus.TIMED_OUT],
      })
      .andWhere('s.createdAt >= :since', {
        since: new Date(now.getTime() - days * 24 * 60 * 60 * 1000),
      })
      .orderBy('s.createdAt', 'DESC')
      .take(1000)
      .getMany();
    return buildPerformance(sessions, days, {}, now)
      .topicMastery.filter((t) => t.questionsAttempted >= 5 && t.score < 60)
      .sort((a, b) => a.score - b.score)
      .slice(0, 4)
      .map((t) => ({
        id: `${t.subject}|${t.topic}`,
        subject: t.subject,
        topic: t.topic,
        averageScore: t.score,
        questionsAttempted: t.questionsAttempted,
        status: WeakTopicStatus.ACTIVE,
      }));
  }

  async getOverview(profileId: string): Promise<StudentOverview> {
    const profile = await this.findByProfileId(profileId);

    const [recentSessions, weakTopics] = await Promise.all([
      this.sessionRepo.find({
        where: { studentProfileId: profileId },
        order: { createdAt: 'DESC' },
        take: 5,
      }),
      this.deriveWeakTopics(profileId),
    ]);

    const daysUntilExam = profile.examDate
      ? Math.ceil(
          (new Date(profile.examDate).getTime() - Date.now()) /
            (1000 * 60 * 60 * 24),
        )
      : null;

    return {
      profile,
      stats: {
        totalXp: profile.totalXp,
        level: profile.level,
        levelTitle: profile.levelTitle,
        currentStreak: this.effectiveStreak(profile),
        longestStreak: profile.longestStreak,
        averageScore: profile.averageScore,
        totalExamsTaken: profile.totalExamsTaken,
        totalQuestionsAttempted: profile.totalQuestionsAttempted,
        totalQuestionsCorrect: profile.totalQuestionsCorrect,
        accuracyRate: profile.accuracyRate,
        totalMinutesStudied: profile.totalMinutesStudied,
        bestScore: profile.bestScore,
        worstScore: profile.worstScore,
        leaderboardRank: profile.leaderboardRank,
        percentileStanding: profile.percentileStanding,
      },
      recentSessions,
      weakTopics,
      daysUntilExam,
    };
  }

  // ─── PERFORMANCE ANALYTICS ────────────────────────────────────────────────

  async getPerformance(
    profileId: string,
    days = 90,
    filters: PerfFilters = {},
  ): Promise<StudentPerformance> {
    const profile = await this.findByProfileId(profileId); // 404 guard, and source of the streak numbers

    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;
    const since = new Date(now.getTime() - days * dayMs);
    // Also load the window before this one, so trends can compare against it.
    const loadFrom = new Date(now.getTime() - 2 * days * dayMs);

    const [sessions, activities] = await Promise.all([
      this.sessionRepo
        .createQueryBuilder('s')
        .where('s.studentProfileId = :profileId', { profileId })
        .andWhere('s.status IN (:...done)', {
          done: [SessionStatus.SUBMITTED, SessionStatus.TIMED_OUT],
        })
        .andWhere('s.createdAt >= :loadFrom', { loadFrom })
        .orderBy('s.createdAt', 'DESC')
        .take(5000)
        .getMany(),
      this.activityRepo
        .createQueryBuilder('a')
        .where('a.studentProfileId = :profileId', { profileId })
        .andWhere('a.date >= :since', {
          since: since.toISOString().split('T')[0],
        })
        .orderBy('a.date', 'ASC')
        .getMany(),
    ]);

    // Every number below comes from the sessions in the chosen window (and the exam / subject
    // filters), so the cards, charts and breakdowns on the dashboard always agree.
    const result = buildPerformance(sessions, days, filters, now);

    return {
      ...result,
      overall: {
        ...result.overall,
        streak: this.effectiveStreak(profile),
        bestStreak: profile.longestStreak,
      },
      // The study heatmap is about how often the student studied, so it ignores exam / subject filters.
      studyHeatmap: this.buildHeatmap(activities, Math.min(days, 365)),
    };
  }

  // ─── SESSION HISTORY ──────────────────────────────────────────────────────

  async getSessionHistory(
    profileId: string,
    filters: SessionHistoryFiltersDto,
  ): Promise<PaginatedResult<ExamSession>> {
    await this.findByProfileId(profileId);

    const {
      page,
      limit,
      sortBy = 'createdAt',
      sortOrder = 'DESC',
      ...fieldFilters
    } = filters;

    const qb = this.sessionRepo
      .createQueryBuilder('s')
      .where('s.studentProfileId = :profileId', { profileId });

    if (fieldFilters.examType)
      qb.andWhere('s.examType = :examType', {
        examType: fieldFilters.examType,
      });

    if (fieldFilters.subject)
      qb.andWhere(':subject = ANY(s.subjects)', {
        subject: fieldFilters.subject,
      });

    if (fieldFilters.from)
      qb.andWhere('s.createdAt >= :from', { from: fieldFilters.from });

    if (fieldFilters.to)
      qb.andWhere('s.createdAt <= :to', { to: fieldFilters.to });

    const sortMap: Record<string, string> = {
      createdAt: 's.createdAt',
      percentage: 's.percentage',
      scaledScore: 's.scaledScore',
      timeSpentSeconds: 's.timeSpentSeconds',
    };
    qb.orderBy(sortMap[sortBy] ?? 's.createdAt', sortOrder);

    return this.paginationProvider.paginateQueryBuilder(qb, { page, limit });
  }

  // ─── WEAK TOPICS ──────────────────────────────────────────────────────────

  async getWeakTopics(
    profileId: string,
    filters: WeakTopicFiltersDto,
  ): Promise<PaginatedResult<WeakTopic>> {
    await this.findByProfileId(profileId);

    const {
      page,
      limit,
      sortBy = 'averageScore',
      sortOrder = 'ASC',
      ...fieldFilters
    } = filters;

    const qb = this.weakTopicRepo
      .createQueryBuilder('w')
      .where('w.studentProfileId = :profileId', { profileId });

    if (fieldFilters.subject)
      qb.andWhere('w.subject = :subject', { subject: fieldFilters.subject });

    if (fieldFilters.status)
      qb.andWhere('w.status = :status', { status: fieldFilters.status });

    const sortMap: Record<string, string> = {
      averageScore: 'w.averageScore',
      timesPracticed: 'w.timesPracticed',
      lastPracticedAt: 'w.lastPracticedAt',
      improvementRate: 'w.improvementRate',
    };
    qb.orderBy(sortMap[sortBy] ?? 'w.averageScore', sortOrder);

    return this.paginationProvider.paginateQueryBuilder(qb, { page, limit });
  }

  // ─── STUDY ACTIVITY / HEATMAP ─────────────────────────────────────────────

  async getStudyActivity(
    profileId: string,
    query: ActivityQueryDto,
  ): Promise<StudyActivity[]> {
    await this.findByProfileId(profileId);

    const qb = this.activityRepo
      .createQueryBuilder('a')
      .where('a.studentProfileId = :profileId', { profileId });

    if (query.from) {
      qb.andWhere('a.date >= :from', { from: query.from });
    } else {
      const since = new Date();
      since.setDate(since.getDate() - (query.days ?? 90));
      qb.andWhere('a.date >= :since', {
        since: since.toISOString().split('T')[0],
      });
    }

    if (query.to) qb.andWhere('a.date <= :to', { to: query.to });

    return qb.orderBy('a.date', 'ASC').getMany();
  }

  // ─── STREAK INFO ──────────────────────────────────────────────────────────

  async getStreakInfo(profileId: string) {
    const profile = await this.findByProfileId(profileId);
    const streak = await this.streakRepo.findOne({
      where: { studentProfileId: profileId, status: StreakStatus.ACTIVE },
      order: { createdAt: 'DESC' },
    });

    const today = studyDay();
    const lastStudy = profile.lastStudyDate
      ? new Date(profile.lastStudyDate).toISOString().split('T')[0]
      : null;

    return {
      currentStreak: this.effectiveStreak(profile),
      longestStreak: profile.longestStreak,
      lastStudyDate: profile.lastStudyDate,
      shields: profile.streakShields,
      milestones: {
        day3: (streak?.milestones?.day3 ?? null) !== null,
        day7: (streak?.milestones?.day7 ?? null) !== null,
        day14: (streak?.milestones?.day14 ?? null) !== null,
        day30: (streak?.milestones?.day30 ?? null) !== null,
        day100: (streak?.milestones?.day100 ?? null) !== null,
      },
      todayComplete: lastStudy === today,
    };
  }

  // ─── LEADERBOARD ──────────────────────────────────────────────────────────
  //
  // NOTE: This is the original, simple, XP-only leaderboard. It is kept
  // exactly as-is so nothing calling /students/leaderboard breaks. The
  // full redesigned leaderboard (category + exam-type scopes, streak/
  // performance/consistency-weighted scoring, admin-configurable weights,
  // anti-gaming thresholds, monthly finalization + incentives, history)
  // lives in src/leaderboard/ — see LeaderboardService. New frontend work
  // should call GET /leaderboard and GET /leaderboard/me instead.
  async getLeaderboard(params: {
    page: number;
    limit: number;
    currentProfileId?: string;
  }): Promise<LeaderboardResult> {
    const { currentProfileId } = params;

    const qb = this.profileRepo
      .createQueryBuilder('p')
      .leftJoin('p.user', 'u')
      .addSelect(['u.firstName', 'u.lastName', 'u.avatarUrl'])
      .orderBy('p.totalXp', 'DESC');

    const paginated = await this.paginationProvider.paginateQueryBuilder(qb, {
      page: params.page,
      limit: params.limit,
    });

    const skip = (paginated.meta.currentPage - 1) * paginated.meta.itemsPerPage;

    const entries = paginated.data.map((p, idx) => ({
      rank: skip + idx + 1,
      studentProfileId: p.id,
      name: `${(p.user as any)?.firstName ?? ''} ${(p.user as any)?.lastName ?? ''}`.trim(),
      avatarUrl: (p.user as any)?.avatarUrl ?? null,
      totalXp: p.totalXp,
      level: p.level,
      levelTitle: p.levelTitle,
      currentStreak: p.currentStreak,
      averageScore: p.averageScore,
      isCurrentUser: p.id === currentProfileId,
    }));

    let currentUserEntry = entries.find((e) => e.isCurrentUser) ?? null;

    // If current user is not on this page, fetch their rank separately
    if (!currentUserEntry && currentProfileId) {
      const rank = await this.profileRepo
        .createQueryBuilder('p')
        .where(
          'p.totalXp > (SELECT totalXp FROM student_profiles WHERE id = :id)',
          {
            id: currentProfileId,
          },
        )
        .getCount();

      const userProfile = await this.findByProfileId(currentProfileId);
      currentUserEntry = {
        rank: rank + 1,
        studentProfileId: userProfile.id,
        name: '',
        avatarUrl: null,
        totalXp: userProfile.totalXp,
        level: userProfile.level,
        levelTitle: userProfile.levelTitle,
        currentStreak: userProfile.currentStreak,
        averageScore: userProfile.averageScore,
        isCurrentUser: true,
      };
    }

    return {
      entries,
      currentUserEntry,
      total: paginated.meta.totalItems,
      page: paginated.meta.currentPage,
      limit: paginated.meta.itemsPerPage,
      totalPages: paginated.meta.totalPages,
      period: 'all-time',
    };
  }

  // ─── MONTHLY LEADERBOARD (subscribers only) ────────────────────────────────
  //
  // NOTE: Original XP-only monthly incentive leaderboard, kept as-is for
  // backward compatibility with /students/leaderboard/monthly. The
  // redesigned version (streak + performance + consistency weighted,
  // anti-gaming thresholds, category/exam-type splits, admin-configurable
  // formula, automatic month-end finalization + incentive notifications)
  // lives in src/leaderboard/ — see LeaderboardService.getLeaderboard with
  // scope + period params, and LeaderboardService.finalizeMonth.
  //
  // A separate, subscriber-only incentive leaderboard scoped to XP earned
  // within the current calendar month — resets automatically every month
  // since it's computed live from StudyActivity rows, not a stored/reset
  // counter. "Subscriber" = an ACTIVE subscription with a non-FREE tier
  // (see SubscriptionTier/SubscriptionStatus in common/enums).
  //
  // Ranking source: StudyActivity.xpEarned, summed per student for the
  // current month. This covers all activity-driven XP (exam sessions,
  // the primary source recordActivity() is called from) — XP awarded via
  // awardXp() outside of a recorded activity (if any exists) is not
  // reflected here, same as it wouldn't be reflected in any other
  // date-scoped view of StudyActivity.
  async getMonthlyLeaderboard(params: {
    page: number;
    limit: number;
    currentProfileId?: string;
  }): Promise<LeaderboardResult> {
    const { page, limit, currentProfileId } = params;
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const periodResetsAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );

    // Base query: sum this month's xpEarned per student, restricted to
    // students with an active, paid (non-free) subscription.
    const baseQb = () =>
      this.activityRepo
        .createQueryBuilder('a')
        .innerJoin(StudentProfile, 'p', 'p.id = a.studentProfileId')
        .innerJoin('p.user', 'u')
        .innerJoin(
          'u.subscriptions',
          'sub',
          'sub.status = :active AND sub.tier != :free AND (sub.expiresAt IS NULL OR sub.expiresAt > :now)',
          {
            active: SubscriptionStatus.ACTIVE,
            free: SubscriptionTier.FREE,
            now: new Date(),
          },
        )
        .where('a.date >= :monthStart', { monthStart })
        .groupBy('a.studentProfileId')
        .addGroupBy('p.id')
        .addGroupBy('u.firstName')
        .addGroupBy('u.lastName')
        .addGroupBy('u.avatarUrl')
        .addGroupBy('p.level')
        .addGroupBy('p.levelTitle')
        .addGroupBy('p.currentStreak')
        .addGroupBy('p.averageScore')
        .addGroupBy('p.totalXp')
        .select('a.studentProfileId', 'studentProfileId')
        .addSelect('SUM(a.xpEarned)', 'periodXp')
        .addSelect('u.firstName', 'firstName')
        .addSelect('u.lastName', 'lastName')
        .addSelect('u.avatarUrl', 'avatarUrl')
        .addSelect('p.level', 'level')
        .addSelect('p.levelTitle', 'levelTitle')
        .addSelect('p.currentStreak', 'currentStreak')
        .addSelect('p.averageScore', 'averageScore')
        .addSelect('p.totalXp', 'totalXp')
        .orderBy('"periodXp"', 'DESC');

    const totalRow = await baseQb()
      .select('COUNT(DISTINCT a.studentProfileId)', 'count')
      .getRawOne();
    const total = parseInt(totalRow?.count ?? '0', 10);

    const rows = await baseQb()
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    const entries: LeaderboardEntry[] = rows.map((r, idx) => ({
      rank: (page - 1) * limit + idx + 1,
      studentProfileId: r.studentProfileId,
      name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim(),
      avatarUrl: r.avatarUrl ?? null,
      totalXp: parseInt(r.totalXp, 10) || 0,
      periodXp: parseInt(r.periodXp, 10) || 0,
      level: r.level,
      levelTitle: r.levelTitle,
      currentStreak: r.currentStreak,
      averageScore: parseFloat(r.averageScore) || 0,
      isCurrentUser: r.studentProfileId === currentProfileId,
    }));

    let currentUserEntry = entries.find((e) => e.isCurrentUser) ?? null;
    let requiresSubscription = false;

    // If the requesting student isn't on this page, check why: either
    // they qualify but ranked lower (compute their real rank), or they
    // don't have an active paid subscription at all (the leaderboard
    // is invite-only in that sense — tell the frontend so it can show
    // an upsell instead of "you're not ranked yet").
    if (!currentUserEntry && currentProfileId) {
      const qualifies = await baseQb()
        .andWhere('a.studentProfileId = :id', { id: currentProfileId })
        .getRawOne();

      if (qualifies) {
        const rank = await baseQb()
          .andWhere('a.studentProfileId != :id', { id: currentProfileId })
          .having('SUM(a.xpEarned) > :myXp', { myXp: qualifies.periodXp })
          .getRawMany();

        const userProfile = await this.findByProfileId(currentProfileId);
        currentUserEntry = {
          rank: rank.length + 1,
          studentProfileId: userProfile.id,
          name: '',
          avatarUrl: null,
          totalXp: userProfile.totalXp,
          periodXp: parseInt(qualifies.periodXp, 10) || 0,
          level: userProfile.level,
          levelTitle: userProfile.levelTitle,
          currentStreak: userProfile.currentStreak,
          averageScore: userProfile.averageScore,
          isCurrentUser: true,
        };
      } else {
        // Either no subscription, or no activity yet this month — tell
        // the frontend which, so it can show an upsell vs. "no XP yet".
        const userProfile = await this.profileRepo.findOne({
          where: { id: currentProfileId },
          relations: ['user'],
        });
        const userId = (userProfile?.user as any)?.id;
        const activeSub = userId
          ? await this.profileRepo.manager.getRepository(Subscription).findOne({
              where: {
                user: { id: userId },
                status: SubscriptionStatus.ACTIVE,
              },
            })
          : null;
        requiresSubscription =
          !activeSub || activeSub.tier === SubscriptionTier.FREE;
      }
    }

    return {
      entries,
      currentUserEntry,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      period: 'monthly',
      periodResetsAt,
      requiresSubscription,
    };
  }

  // ─── UPDATE PROFILE ───────────────────────────────────────────────────────

  async updateProfile(
    profileId: string,
    dto: UpdateStudentProfileDto,
  ): Promise<StudentProfile> {
    await this.findByProfileId(profileId); // 404 guard
    await this.profileRepo.update(profileId, dto as any);
    return this.findByProfileId(profileId);
  }

  // Resolves the profile from the authenticated user's id first, so a
  // student can only ever update their own profile — the id never comes
  // from client input.
  async updateProfileByUserId(
    userId: string,
    dto: UpdateStudentProfileDto,
  ): Promise<StudentProfile> {
    const profile = await this.findByUserId(userId); // 404 guard
    await this.profileRepo.update(profile.id, dto as any);
    return this.findByProfileId(profile.id);
  }

  // ─── ADMIN UPDATE ─────────────────────────────────────────────────────────

  async adminUpdate(
    profileId: string,
    dto: AdminUpdateStudentDto,
  ): Promise<StudentProfile> {
    await this.findByProfileId(profileId);
    const { isActive, ...profileFields } = dto;

    await this.dataSource.transaction(async (manager) => {
      if (Object.keys(profileFields).length) {
        await manager.update(StudentProfile, profileId, profileFields as any);
      }
      if (isActive !== undefined) {
        // isActive lives on User, not StudentProfile
        const profile = await manager.findOne(StudentProfile, {
          where: { id: profileId },
          relations: ['user'],
        });
        if (profile?.user) {
          await manager.update(
            profile.user.constructor as any,
            profile.user.id,
            { isActive },
          );
        }
      }
    });

    return this.findByProfileId(profileId);
  }

  // ─── AWARD XP ─────────────────────────────────────────────────────────────
  // Called by ExamSessions module after a completed session

  async awardXp(
    dto: AwardXpDto,
  ): Promise<{ totalXp: number; level: number; levelTitle: string }> {
    const profile = await this.findByProfileId(dto.studentProfileId);
    profile.addXp(dto.xp);
    await this.profileRepo.save(profile);
    return {
      totalXp: profile.totalXp,
      level: profile.level,
      levelTitle: profile.levelTitle,
    };
  }

  // ─── RECORD STUDY ACTIVITY ────────────────────────────────────────────────
  // Called by ExamSessions module after session completes.
  // Upserts today's StudyActivity and updates StudentProfile caches.

  async recordActivity(dto: RecordActivityDto): Promise<void> {
    const today = studyDay();

    await this.dataSource.transaction(async (manager) => {
      // 1. Upsert StudyActivity for today
      let activity = await manager.findOne(StudyActivity, {
        where: { studentProfileId: dto.studentProfileId, date: today as any },
      });

      if (!activity) {
        activity = manager.create(StudyActivity, {
          studentProfileId: dto.studentProfileId,
          date: today as any,
          minutesStudied: 0,
          questionsAttempted: 0,
          questionsCorrect: 0,
          examSessionsCompleted: 0,
          xpEarned: 0,
          isStreakDay: false,
          goalMet: false,
        });
      }

      activity.minutesStudied += dto.minutesStudied;
      activity.questionsAttempted += dto.questionsAttempted;
      activity.questionsCorrect += dto.questionsCorrect;
      activity.examSessionsCompleted += 1;
      activity.xpEarned += dto.xpEarned ?? 0;
      activity.averageScore =
        activity.questionsAttempted > 0
          ? (activity.questionsCorrect / activity.questionsAttempted) * 100
          : 0;

      if (dto.subjectBreakdown?.length) {
        const existing = activity.subjects ?? [];
        for (const s of dto.subjectBreakdown) {
          const found = existing.find((e) => e.subject === s.subject);
          if (found) {
            found.minutes += s.minutes;
            found.questionsAttempted += s.questionsAttempted;
            found.questionsCorrect += s.questionsCorrect;
            found.score =
              found.questionsAttempted > 0
                ? (found.questionsCorrect / found.questionsAttempted) * 100
                : 0;
          } else {
            existing.push(s);
          }
        }
        activity.subjects = existing;
      }

      await manager.save(activity);

      // 2. Update StudentProfile aggregate caches
      await manager.increment(
        StudentProfile,
        { id: dto.studentProfileId },
        'totalQuestionsAttempted',
        dto.questionsAttempted,
      );
      await manager.increment(
        StudentProfile,
        { id: dto.studentProfileId },
        'totalQuestionsCorrect',
        dto.questionsCorrect,
      );
      await manager.increment(
        StudentProfile,
        { id: dto.studentProfileId },
        'totalMinutesStudied',
        dto.minutesStudied,
      );

      // 3. Update streak
      await this.updateStreak(dto.studentProfileId, today, manager);
    });
  }

  // ─── UPDATE PROFILE CACHES AFTER SESSION ──────────────────────────────────
  // Called by ExamSessions module after scoring is complete.

  async updateAfterSession(params: {
    profileId: string;
    percentage: number;
    examType: string | null;
    subjects: string[];
    subjectScores:
      | { subject: string; score: number; total: number; percentage: number }[]
      | null;
  }): Promise<void> {
    const profile = await this.findByProfileId(params.profileId);

    // Update best/worst scores
    if (profile.bestScore === null || params.percentage > profile.bestScore) {
      profile.bestScore = params.percentage;
    }
    if (profile.worstScore === null || params.percentage < profile.worstScore) {
      profile.worstScore = params.percentage;
    }

    // Recalculate overall average
    const newTotal = profile.totalExamsTaken + 1;
    profile.averageScore =
      (profile.averageScore * profile.totalExamsTaken + params.percentage) /
      newTotal;
    profile.totalExamsTaken = newTotal;

    // Update per-exam cache
    if (params.examType) {
      const examPerf = profile.examPerformance ?? {};
      const existing = examPerf[params.examType] ?? {
        examsTaken: 0,
        bestScore: 0,
        worstScore: 100,
        averageScore: 0,
        lastAttemptAt: '',
      };
      existing.examsTaken += 1;
      existing.bestScore = Math.max(existing.bestScore, params.percentage);
      existing.worstScore = Math.min(existing.worstScore, params.percentage);
      existing.averageScore =
        (existing.averageScore * (existing.examsTaken - 1) +
          params.percentage) /
        existing.examsTaken;
      existing.lastAttemptAt = new Date().toISOString();
      examPerf[params.examType] = existing;
      profile.examPerformance = examPerf;
    }

    // Update per-subject cache
    if (params.subjectScores?.length) {
      const subPerf = profile.subjectPerformance ?? {};
      for (const s of params.subjectScores) {
        const existing = subPerf[s.subject] ?? {
          averageScore: 0,
          questionsAttempted: 0,
          questionsCorrect: 0,
          totalMinutes: 0,
          lastPracticedAt: '',
        };
        const newAttempts = existing.questionsAttempted + s.total;
        const newCorrect =
          existing.questionsCorrect +
          Math.round((s.percentage / 100) * s.total);
        existing.questionsAttempted = newAttempts;
        existing.questionsCorrect = newCorrect;
        existing.averageScore =
          newAttempts > 0 ? (newCorrect / newAttempts) * 100 : 0;
        existing.lastPracticedAt = new Date().toISOString();
        subPerf[s.subject] = existing;
      }
      profile.subjectPerformance = subPerf;
    }

    await this.profileRepo.save(profile);
  }

  // ─── TOPIC MASTERY HISTORY ────────────────────────────────────────────────

  async getTopicMasteryHistory(profileId: string, subject?: string) {
    await this.findByProfileId(profileId);

    const qb = this.masteryRepo
      .createQueryBuilder('h')
      .where('h.student_profile_id = :profileId', { profileId })
      .orderBy('h.recordedAt', 'DESC');

    if (subject) qb.andWhere('h.subject = :subject', { subject });

    return qb.take(200).getMany();
  }

  // ─── PRIVATE HELPERS ──────────────────────────────────────────────────────

  // The cached currentStreak only changes when the student studies, so it
  // goes stale the moment a day is missed. Report 0 unless they studied
  // today or yesterday (today's session is still to come → streak is alive).
  private effectiveStreak(profile: StudentProfile): number {
    if (!profile.lastStudyDate) return 0;
    const lastStudy = new Date(profile.lastStudyDate)
      .toISOString()
      .split('T')[0];
    const today = studyDay();
    return lastStudy === today || lastStudy === previousDay(today)
      ? profile.currentStreak
      : 0;
  }

  private async updateStreak(
    profileId: string,
    today: string,
    manager: any,
  ): Promise<void> {
    const profile = await manager.findOne(StudentProfile, {
      where: { id: profileId },
    });
    if (!profile) return;

    const lastStudy = profile.lastStudyDate
      ? new Date(profile.lastStudyDate).toISOString().split('T')[0]
      : null;

    if (lastStudy === today) return; // already recorded today

    const yesterdayStr = previousDay(today);
    const continuing = lastStudy === yesterdayStr;

    let streak = await manager.findOne(StudyStreak, {
      where: { studentProfileId: profileId, status: StreakStatus.ACTIVE },
      order: { createdAt: 'DESC' },
    });

    if (!streak || !continuing) {
      // No active streak row, or a day was missed — start a new one.
      // (If the row is missing but the student DID study yesterday, carry
      // the cached count forward instead of resetting to 1.)
      if (streak) {
        streak.status = StreakStatus.BROKEN;
        streak.endDate = new Date();
        await manager.save(streak);
      }
      streak = manager.create(StudyStreak, {
        studentProfileId: profileId,
        currentStreak: continuing ? (profile.currentStreak ?? 0) + 1 : 1,
        longestStreak: Math.max(
          continuing ? (profile.currentStreak ?? 0) + 1 : 1,
          profile.longestStreak,
        ),
        status: StreakStatus.ACTIVE,
        startDate: new Date(today),
        lastStudyDate: new Date(today),
        endDate: null,
        milestones: null,
      });
    } else {
      // Continuing streak
      streak.currentStreak += 1;
      streak.lastStudyDate = new Date(today);
      streak.longestStreak = Math.max(
        streak.longestStreak,
        streak.currentStreak,
      );

      // Check milestones
      const milestones = streak.milestones ?? {};
      const cs = streak.currentStreak;
      if (cs >= 3 && !milestones.day3) milestones.day3 = new Date();
      if (cs >= 7 && !milestones.day7) milestones.day7 = new Date();
      if (cs >= 14 && !milestones.day14) milestones.day14 = new Date();
      if (cs >= 30 && !milestones.day30) milestones.day30 = new Date();
      if (cs >= 100 && !milestones.day100) milestones.day100 = new Date();
      streak.milestones = milestones;
    }

    await manager.save(streak);

    // Sync profile streak cache
    profile.currentStreak = streak.currentStreak;
    profile.longestStreak = Math.max(
      profile.longestStreak,
      streak.currentStreak,
    );
    profile.lastStudyDate = new Date(today);
    await manager.save(profile);
  }

  private buildHeatmap(activities: StudyActivity[], days: number) {
    const map: Record<string, { count: number; minutesStudied: number }> = {};
    for (const a of activities) {
      const key = new Date(a.date).toISOString().split('T')[0];
      map[key] = {
        count: a.examSessionsCompleted,
        minutesStudied: a.minutesStudied,
      };
    }

    const result: { date: string; count: number; minutesStudied: number }[] =
      [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      result.push({
        date: key,
        ...(map[key] ?? { count: 0, minutesStudied: 0 }),
      });
    }
    return result;
  }

  // ─── USAGE STATS (for the Billing "This Billing Period" card) ──────────
  // Deliberately only returns numbers this schema actually tracks. There is
  // no video-watch-time tracking and no per-student storage tracking
  // anywhere in the app (R2 storage is for admin-uploaded library content,
  // not per-student usage) — the caller (TransactionsService.getUsageSummary)
  // omits those fields entirely rather than inventing zeros for them.
  async getExamUsageStats(
    userId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<{ examSessions: number; questionsAnswered: number }> {
    const profile = await this.profileRepo
      .createQueryBuilder('p')
      .where('p.user_id = :userId', { userId })
      .getOne();
    if (!profile) return { examSessions: 0, questionsAnswered: 0 };

    const sessions = await this.sessionRepo
      .createQueryBuilder('s')
      .where('s.studentProfileId = :profileId', { profileId: profile.id })
      .andWhere('s.startedAt >= :periodStart', { periodStart })
      .andWhere('s.startedAt <= :periodEnd', { periodEnd })
      .getMany();

    return {
      examSessions: sessions.length,
      questionsAnswered: sessions.reduce(
        (sum, s) => sum + s.questionsAttempted,
        0,
      ),
    };
  }
}
