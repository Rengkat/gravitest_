"use client";

import { CheckCircle, Clock, Target, Zap, Calendar, ListChecks, Trophy, TrendingDown } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import dynamic from "next/dynamic";
import type { StudentPerformance } from "@/lib/api/students";
import { examDisplay, formatSubject } from "@/lib/constants/performance-filters";
import {
  Delta,
  EmptyCard,
  PerfGate,
  ScoreBar,
  SectionCard,
  formatBucket,
  formatLabel,
  formatMinutes,
  modeLabel,
  useEmptyHint,
} from "./performance-ui";

const PerformanceDot = dynamic(() => import("./PerformanceDot"), { ssr: false });

function Overview({ data }: { data: StudentPerformance }) {
  const emptyHint = useEmptyHint();
  const { overall, weeklyTrend, subjectPerformance, recentActivity, breakdown, filters } = data;
  const hasSessions = overall.totalExams > 0;

  const subjectChart = subjectPerformance
    .slice(0, 8)
    .map((s) => ({ ...s, label: formatSubject(s.subject) }));
  const trendChart = weeklyTrend.map((t) => ({ ...t, label: formatBucket(t.week, filters.granularity) }));
  const maxDistribution = Math.max(1, ...breakdown.scoreDistribution.map((b) => b.sessions));

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl shadow-lg p-6 hover:shadow-xl transition-all">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <Target size={24} className="text-blue-600" />
            </div>
            <Delta value={hasSessions ? overall.improvement : null} />
          </div>
          <h3 className="text-2xl font-bold text-gray-800">{hasSessions ? `${overall.averageScore}%` : "-"}</h3>
          <p className="text-gray-600 text-sm">Average Score</p>
          <div className="mt-2 text-xs text-gray-500">
            {overall.previousAverageScore !== null
              ? `Previous period: ${overall.previousAverageScore}%`
              : "Across your sessions in this range"}
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-6 hover:shadow-xl transition-all">
          <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mb-4">
            <CheckCircle size={24} className="text-green-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-800">
            {overall.correctAnswers}/{overall.totalQuestions}
          </h3>
          <p className="text-gray-600 text-sm">Correct Answers</p>
          <div className="mt-2 text-xs text-gray-500">{overall.accuracyRate}% accuracy</div>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-6 hover:shadow-xl transition-all">
          <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center mb-4">
            <Clock size={24} className="text-purple-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-800">{formatMinutes(overall.totalTimeSpentMinutes)}</h3>
          <p className="text-gray-600 text-sm">Study Time</p>
          <div className="mt-2 text-xs text-gray-500">
            {overall.avgSecondsPerQuestion > 0
              ? `About ${overall.avgSecondsPerQuestion}s per question`
              : "In practice sessions"}
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-6 hover:shadow-xl transition-all">
          <div className="w-12 h-12 rounded-full bg-yellow-100 flex items-center justify-center mb-4">
            <Zap size={24} className="text-yellow-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-800">{overall.streak}</h3>
          <p className="text-gray-600 text-sm">Current Streak</p>
          <div className="mt-2 text-xs text-gray-500">Best: {overall.bestStreak} days</div>
        </div>
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { icon: ListChecks, label: "Sessions completed", value: overall.totalExams, tone: "text-blue-600" },
          {
            icon: Trophy,
            label: "Best session",
            value: overall.bestScore === null ? "-" : `${overall.bestScore}%`,
            tone: "text-green-600",
          },
          {
            icon: TrendingDown,
            label: "Lowest session",
            value: overall.worstScore === null ? "-" : `${overall.worstScore}%`,
            tone: "text-red-500",
          },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl shadow p-4 flex items-center gap-3">
            <s.icon size={20} className={s.tone} />
            <div>
              <p className="text-lg font-bold text-gray-800 leading-tight">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {!hasSessions && (
        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5 text-center text-blue-700 text-sm">
          {emptyHint}
        </div>
      )}

      {/* Trend + subjects */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Performance Trend"
          subtitle={`Average score per ${filters.granularity}, from your completed sessions`}>
          {trendChart.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={trendChart}>
                <defs>
                  <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" fontSize={12} />
                <YAxis domain={[0, 100]} />
                <CartesianGrid strokeDasharray="3 3" />
                <Tooltip
                  formatter={(value, name) => [name === "score" ? `${value}%` : value, name === "score" ? "Average score" : name]}
                  labelFormatter={(label, items) => {
                    const p = items?.[0]?.payload as (typeof trendChart)[number] | undefined;
                    return p ? `${label} - ${p.sessions} session${p.sessions === 1 ? "" : "s"}, ${p.questionsAttempted} questions` : label;
                  }}
                />
                <Area type="monotone" dataKey="score" stroke="#3B82F6" fillOpacity={1} fill="url(#colorScore)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-sm text-gray-400">
              Not enough sessions yet to chart a trend
            </div>
          )}
        </SectionCard>

        <SectionCard title="Subject Scores" subtitle="Your score in each subject you practised">
          {subjectChart.length >= 3 ? (
            <ResponsiveContainer width="100%" height={300}>
              <RadarChart data={subjectChart}>
                <PolarGrid />
                <PolarAngleAxis dataKey="label" fontSize={11} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} />
                <Radar name="Your score" dataKey="score" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.6} />
                <Tooltip formatter={(v) => `${v}%`} />
              </RadarChart>
            </ResponsiveContainer>
          ) : subjectChart.length > 0 ? (
            <div className="space-y-5 py-4">
              {subjectChart.map((s) => (
                <div key={s.subject}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-gray-700">{s.label}</span>
                    <span className="font-semibold text-gray-800">{s.score}%</span>
                  </div>
                  <ScoreBar score={s.score} />
                </div>
              ))}
              <p className="text-xs text-gray-400">Practise 3 or more subjects to see a radar comparison.</p>
            </div>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-sm text-gray-400">
              Practise a few subjects to see a breakdown here
            </div>
          )}
        </SectionCard>
      </div>

      {/* Breakdowns */}
      {hasSessions && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SectionCard title="Score Distribution" subtitle="How many sessions landed in each score range">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={breakdown.scoreDistribution}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="band" fontSize={11} interval={0} />
                <YAxis allowDecimals={false} domain={[0, maxDistribution]} />
                <Tooltip formatter={(v) => [v, "Sessions"]} />
                <Bar dataKey="sessions" fill="#6366F1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="How You Practise" subtitle="Sessions and average score by mode and question format">
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase text-gray-400 mb-2">Mode</p>
                <div className="space-y-2">
                  {breakdown.byMode.map((m) => (
                    <div key={m.mode} className="flex items-center justify-between text-sm">
                      <span className="text-gray-700">{modeLabel(m.mode)}</span>
                      <span className="text-gray-500">
                        {m.sessions} session{m.sessions === 1 ? "" : "s"} - {m.questions} questions -{" "}
                        <span className="font-semibold text-gray-800">{m.averageScore}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-gray-400 mb-2">Question format</p>
                <div className="space-y-2">
                  {breakdown.byFormat.map((f) => (
                    <div key={f.format} className="flex items-center justify-between text-sm">
                      <span className="text-gray-700">{formatLabel(f.format)}</span>
                      <span className="text-gray-500">
                        {f.sessions} session{f.sessions === 1 ? "" : "s"} - {f.questions} questions -{" "}
                        <span className="font-semibold text-gray-800">{f.averageScore}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              {breakdown.byDifficulty.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400 mb-2">Difficulty</p>
                  <div className="space-y-2">
                    {breakdown.byDifficulty.map((d) => (
                      <div key={d.difficulty} className="flex items-center justify-between text-sm">
                        <span className="text-gray-700 capitalize">{d.difficulty}</span>
                        <span className="text-gray-500">
                          {d.sessions} session{d.sessions === 1 ? "" : "s"} -{" "}
                          <span className="font-semibold text-gray-800">{d.averageScore}%</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* Study activity heatmap (about how often you study, so exam / subject filters don't apply) */}
      <div className="bg-white rounded-2xl shadow-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <Calendar size={20} className="text-gray-600" />
          <h3 className="text-lg font-semibold text-gray-800">Study Activity</h3>
        </div>
        <PerformanceDot data={data.studyHeatmap} />
        <div className="flex items-center gap-2 mt-3 text-xs text-gray-500">
          <span>Less</span>
          <div className="flex gap-1">
            {["bg-gray-100", "bg-green-200", "bg-green-300", "bg-green-400", "bg-green-600"].map((c, i) => (
              <div key={i} className={`w-3 h-3 rounded-sm ${c}`} />
            ))}
          </div>
          <span>More</span>
        </div>
      </div>

      {/* Recent activity */}
      <div className="bg-white rounded-2xl shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Recent Activity</h3>
        {recentActivity.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">{emptyHint}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {["Date", "Exam", "Subject", "Mode", "Score", "Time Spent", "Correct"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {recentActivity.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{a.date}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{examDisplay(a.examType)}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {a.subjects.length === 0
                        ? "-"
                        : a.subjects.length > 2
                          ? `${a.subjects.slice(0, 2).map(formatSubject).join(", ")} +${a.subjects.length - 2}`
                          : a.subjects.map(formatSubject).join(", ")}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{modeLabel(a.mode)}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-gray-800">{a.score}%</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{formatMinutes(a.timeSpent)}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {a.questionsCorrect}/{a.totalQuestions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const OverviewTab = () => <PerfGate>{(data) => <Overview data={data} />}</PerfGate>;

export default OverviewTab;
