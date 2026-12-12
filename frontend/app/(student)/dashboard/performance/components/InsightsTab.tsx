"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle, ChevronRight, Flag, Lightbulb, Trophy, XCircle, Clock, TrendingUp } from "lucide-react";
import * as studentsApi from "@/lib/api/students";
import { examDisplay, formatSubject } from "@/lib/constants/performance-filters";
import { EmptyCard, PerfGate, SectionCard, formatMinutes, modeLabel, useEmptyHint } from "./performance-ui";

// Every insight here is computed from the filtered performance data (the same numbers as the other tabs),
// with a minimum number of answered questions so a single lucky or unlucky question doesn't make a "strength"
// or a "weakness". Nothing is canned advice.
const MIN_QUESTIONS = 5;
const STRONG = 70;
const WEAK = 50;

interface Target {
  daysUntilExam: number | null;
  examTargets: string[];
}

const InsightsTab = () => {
  const emptyHint = useEmptyHint();
  const [target, setTarget] = useState<Target | null>(null);

  useEffect(() => {
    let cancelled = false;
    studentsApi
      .getMyOverview()
      .then((o) => {
        if (!cancelled) setTarget({ daysUntilExam: o.daysUntilExam, examTargets: o.profile.examTargets ?? [] });
      })
      .catch(() => {
        // The exam countdown is optional; the rest of the tab works without it.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PerfGate>
      {(data) => {
        if (data.overall.totalExams === 0) return <EmptyCard>{emptyHint}</EmptyCard>;

        const subjects = data.subjectPerformance.filter((s) => s.questionsAttempted >= MIN_QUESTIONS);
        const topics = data.topicMastery.filter((t) => t.questionsAttempted >= MIN_QUESTIONS);

        const strongSubjects = subjects.filter((s) => s.score >= STRONG).sort((a, b) => b.score - a.score).slice(0, 4);
        const weakSubjects = subjects.filter((s) => s.score < WEAK + 10).sort((a, b) => a.score - b.score).slice(0, 4);
        const strongTopics = topics.filter((t) => t.score >= STRONG).sort((a, b) => b.score - a.score).slice(0, 4);
        const weakTopics = topics.filter((t) => t.score < WEAK + 10).sort((a, b) => a.score - b.score).slice(0, 6);

        const improving = [...data.subjectPerformance]
          .filter((s) => s.trend !== null && s.trend >= 5)
          .sort((a, b) => (b.trend ?? 0) - (a.trend ?? 0))
          .slice(0, 3);
        const slipping = [...data.subjectPerformance]
          .filter((s) => s.trend !== null && s.trend <= -5)
          .sort((a, b) => (a.trend ?? 0) - (b.trend ?? 0))
          .slice(0, 3);

        const { overall, breakdown } = data;
        const patterns: string[] = [];
        if (overall.improvement !== null) {
          patterns.push(
            overall.improvement > 0
              ? `Your average is up ${overall.improvement} points on the previous period.`
              : overall.improvement < 0
                ? `Your average is down ${Math.abs(overall.improvement)} points on the previous period.`
                : "Your average is unchanged from the previous period.",
          );
        }
        const practice = breakdown.byMode.find((m) => m.mode !== "mock");
        const mock = breakdown.byMode.find((m) => m.mode === "mock");
        if (practice && mock && practice.sessions > 0 && mock.sessions > 0) {
          const gap = Math.round(practice.averageScore - mock.averageScore);
          if (Math.abs(gap) >= 5) {
            patterns.push(
              gap > 0
                ? `You score ${gap} points lower in mock exams (${mock.averageScore}%) than in practice (${practice.averageScore}%). Timed conditions are costing you marks.`
                : `You score ${Math.abs(gap)} points higher in mock exams (${mock.averageScore}%) than in practice (${practice.averageScore}%).`,
            );
          }
        } else if (practice && !mock) {
          patterns.push("You haven't taken a mock exam in this period. Mocks show how you cope with a strict timer.");
        }
        const formats = breakdown.byFormat.filter((f) => f.sessions > 0 && f.questions >= MIN_QUESTIONS);
        if (formats.length > 1) {
          const sorted = [...formats].sort((a, b) => a.averageScore - b.averageScore);
          patterns.push(
            `Your weakest question format is ${sorted[0].format === "MCQ" ? "objective (MCQ)" : sorted[0].format.toLowerCase()} at ${sorted[0].averageScore}%.`,
          );
        }
        if (overall.avgSecondsPerQuestion > 0) {
          patterns.push(
            `You average ${overall.avgSecondsPerQuestion}s per question across ${formatMinutes(overall.totalTimeSpentMinutes)} of study.`,
          );
        }
        if (overall.streak > 0) {
          patterns.push(`You're on a ${overall.streak}-day study streak (best: ${overall.bestStreak}).`);
        }

        const focus = [
          ...weakTopics.slice(0, 4).map((t) => ({
            key: `t-${t.subject}-${t.topic}`,
            text: `Review ${t.topic}${t.subject ? ` in ${formatSubject(t.subject)}` : ""}: ${t.score}% across ${t.questionsAttempted} questions.`,
          })),
          ...weakSubjects
            .filter((s) => s.score < WEAK + 10)
            .slice(0, 2)
            .map((s) => ({
              key: `s-${s.subject}`,
              text: `Spend more time on ${formatSubject(s.subject)}: your average is ${s.score}%.`,
            })),
        ];

        const enough = subjects.length > 0 || topics.length > 0;

        return (
          <div className="space-y-6">
            {!enough && (
              <EmptyCard>
                Not enough answered questions yet (at least {MIN_QUESTIONS} per subject or topic) to call anything a
                strength or a weakness. Keep practising.
              </EmptyCard>
            )}

            {enough && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl shadow-lg p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Trophy size={24} className="text-green-600" />
                    <h3 className="text-lg font-semibold text-gray-800">Strengths</h3>
                  </div>
                  {strongSubjects.length + strongTopics.length === 0 ? (
                    <p className="text-sm text-gray-400">
                      Nothing above {STRONG}% yet. Strengths appear once a subject or topic crosses that line.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {strongSubjects.map((s) => (
                        <li key={`s-${s.subject}`} className="flex items-start gap-2 text-gray-700">
                          <CheckCircle size={18} className="text-green-600 mt-0.5 shrink-0" />
                          <span>
                            {formatSubject(s.subject)}: averaging {s.score}% ({s.accuracy}% accuracy)
                          </span>
                        </li>
                      ))}
                      {strongTopics.map((t) => (
                        <li key={`t-${t.subject}-${t.topic}`} className="flex items-start gap-2 text-gray-700">
                          <CheckCircle size={18} className="text-green-600 mt-0.5 shrink-0" />
                          <span>
                            {t.topic}
                            {t.subject ? ` (${formatSubject(t.subject)})` : ""}: {t.score}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-white rounded-2xl shadow-lg p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <AlertCircle size={24} className="text-orange-600" />
                    <h3 className="text-lg font-semibold text-gray-800">Areas for Improvement</h3>
                  </div>
                  {weakSubjects.length + weakTopics.length === 0 ? (
                    <p className="text-sm text-gray-400">Nothing below {WEAK + 10}% in this period. Nice work.</p>
                  ) : (
                    <ul className="space-y-3">
                      {weakSubjects.map((s) => (
                        <li key={`s-${s.subject}`} className="flex items-start gap-2 text-gray-700">
                          <XCircle size={18} className="text-red-600 mt-0.5 shrink-0" />
                          <span>
                            {formatSubject(s.subject)}: averaging {s.score}% ({s.accuracy}% accuracy)
                          </span>
                        </li>
                      ))}
                      {weakTopics.map((t) => (
                        <li key={`t-${t.subject}-${t.topic}`} className="flex items-start gap-2 text-gray-700">
                          <XCircle size={18} className="text-red-600 mt-0.5 shrink-0" />
                          <span>
                            {t.topic}
                            {t.subject ? ` (${formatSubject(t.subject)})` : ""}: {t.score}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {(improving.length > 0 || slipping.length > 0) && (
              <SectionCard title="Momentum" subtitle="Subjects that moved 5+ points vs the previous period">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <ul className="space-y-2">
                    {improving.map((s) => (
                      <li key={s.subject} className="flex items-center gap-2 text-green-700">
                        <TrendingUp size={16} />
                        {formatSubject(s.subject)} +{s.trend} pts
                      </li>
                    ))}
                  </ul>
                  <ul className="space-y-2">
                    {slipping.map((s) => (
                      <li key={s.subject} className="flex items-center gap-2 text-red-700">
                        <TrendingUp size={16} className="rotate-180" />
                        {formatSubject(s.subject)} {s.trend} pts
                      </li>
                    ))}
                  </ul>
                </div>
              </SectionCard>
            )}

            {focus.length > 0 && (
              <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl shadow-lg p-6 text-white">
                <div className="flex items-center gap-2 mb-4">
                  <Lightbulb size={24} />
                  <h3 className="text-lg font-semibold">Where to Focus Next</h3>
                </div>
                <ul className="space-y-3">
                  {focus.map((f) => (
                    <li key={f.key} className="flex items-start gap-2">
                      <ChevronRight size={18} className="mt-0.5 shrink-0" />
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {patterns.length > 0 && (
              <SectionCard title="Study Patterns" subtitle="Worked out from your sessions in this period">
                <ul className="space-y-3">
                  {patterns.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-gray-700 text-sm">
                      <Clock size={16} className="text-blue-500 mt-0.5 shrink-0" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {data.examPerformance.length > 0 && (
              <SectionCard title="Best and Weakest Exam">
                <p className="text-sm text-gray-700">
                  {(() => {
                    const sorted = [...data.examPerformance].sort((a, b) => b.averageScore - a.averageScore);
                    const best = sorted[0];
                    const worst = sorted[sorted.length - 1];
                    return sorted.length === 1
                      ? `${examDisplay(best.examType)}: ${best.averageScore}% across ${best.examsTaken} sessions (${modeLabel("practice")} ${best.practiceSessions}, mock ${best.mockSessions}).`
                      : `Strongest: ${examDisplay(best.examType)} (${best.averageScore}%). Weakest: ${examDisplay(worst.examType)} (${worst.averageScore}%).`;
                  })()}
                </p>
              </SectionCard>
            )}

            {target && (target.daysUntilExam !== null || target.examTargets.length > 0) && (
              <SectionCard title="Exam Target">
                <div className="flex flex-wrap gap-8">
                  {target.daysUntilExam !== null && (
                    <div className="flex items-center gap-3">
                      <Flag size={22} className="text-blue-600" />
                      <div>
                        <p className="text-3xl font-bold text-blue-600">{target.daysUntilExam}</p>
                        <p className="text-sm text-gray-500">days until your exam</p>
                      </div>
                    </div>
                  )}
                  {target.examTargets.length > 0 && (
                    <div>
                      <p className="text-sm text-gray-500 mb-1">Targeting</p>
                      <p className="text-lg font-semibold text-gray-800">
                        {target.examTargets.map((t) => examDisplay(t)).join(", ")}
                      </p>
                    </div>
                  )}
                </div>
              </SectionCard>
            )}
          </div>
        );
      }}
    </PerfGate>
  );
};

export default InsightsTab;
