"use client";

import { format, parseISO } from "date-fns";
import { Trophy } from "lucide-react";
import { Bar, BarChart as RechartsBarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getScoreColor } from "@/lib/constants/subjectTab-helper";
import { examDisplay, formatSubject } from "@/lib/constants/performance-filters";
import { Delta, EmptyCard, PerfGate, ScoreBar, SectionCard, formatMinutes, useEmptyHint } from "./performance-ui";

function safeDate(iso: string): string {
  try {
    return format(parseISO(iso), "d MMM yyyy");
  } catch {
    return "—";
  }
}

const ExamsTab = () => {
  const emptyHint = useEmptyHint();

  return (
    <PerfGate>
      {(data) => {
        const exams = [...data.examPerformance].sort((a, b) => b.examsTaken - a.examsTaken);
        if (exams.length === 0) return <EmptyCard>{emptyHint}</EmptyCard>;

        const chartData = exams.map((e) => ({
          name: examDisplay(e.examType),
          average: e.averageScore,
          best: e.bestScore,
          lowest: e.worstScore,
        }));

        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {exams.map((e) => (
                <div key={e.examType} className="bg-white rounded-2xl shadow-lg p-6">
                  <div className="flex items-start justify-between mb-4 gap-2">
                    <div>
                      <h3 className="text-xl font-semibold text-gray-800">{examDisplay(e.examType)}</h3>
                      <div className="mt-1">
                        <Delta value={e.trend} />
                      </div>
                    </div>
                    <Trophy size={24} className={e.averageScore >= 80 ? "text-yellow-500" : "text-gray-300"} />
                  </div>

                  <div className="mb-4">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-600">Average score</span>
                      <span className={`font-semibold ${getScoreColor(e.averageScore)}`}>{e.averageScore}%</span>
                    </div>
                    <ScoreBar score={e.averageScore} />
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                    <div>
                      <p className="text-gray-500">Sessions</p>
                      <p className="font-semibold text-gray-800">
                        {e.examsTaken}{" "}
                        <span className="text-gray-400 font-normal">
                          ({e.practiceSessions} practice · {e.mockSessions} mock)
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Accuracy</p>
                      <p className="font-semibold text-gray-800">
                        {e.accuracy}%{" "}
                        <span className="text-gray-400 font-normal">
                          ({e.correctAnswers}/{e.questions})
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Best / lowest</p>
                      <p className="font-semibold">
                        <span className="text-green-600">{e.bestScore}%</span>
                        <span className="text-gray-400"> / </span>
                        <span className="text-red-600">{e.worstScore}%</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Time spent</p>
                      <p className="font-semibold text-gray-800">{formatMinutes(e.timeSpent)}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-gray-500">Last attempt</p>
                      <p className="font-semibold text-gray-800">{safeDate(e.lastAttemptAt)}</p>
                    </div>
                  </div>

                  {e.subjects.length > 0 && (
                    <div className="border-t border-gray-100 pt-4">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                        By subject / section
                      </p>
                      <div className="space-y-3">
                        {[...e.subjects]
                          .sort((a, b) => b.score - a.score)
                          .map((s) => (
                            <div key={s.subject}>
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-gray-700">{formatSubject(s.subject)}</span>
                                <span className={`font-semibold ${getScoreColor(s.score)}`}>
                                  {s.score}% <span className="text-gray-400 font-normal">· {s.questions} Qs</span>
                                </span>
                              </div>
                              <ScoreBar score={s.score} />
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <SectionCard title="Exam Comparison" subtitle="Average, best and lowest score per exam">
              <ResponsiveContainer width="100%" height={360}>
                <RechartsBarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="average" name="Average" fill="#3B82F6" />
                  <Bar dataKey="best" name="Best" fill="#10B981" />
                  <Bar dataKey="lowest" name="Lowest" fill="#EF4444" />
                </RechartsBarChart>
              </ResponsiveContainer>
            </SectionCard>
          </div>
        );
      }}
    </PerfGate>
  );
};

export default ExamsTab;
