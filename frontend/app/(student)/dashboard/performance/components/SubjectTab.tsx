"use client";

import { Clock, Target, Layers } from "lucide-react";
import { Bar, BarChart as RechartsBarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getMasteryColor, getScoreColor } from "@/lib/constants/subjectTab-helper";
import { formatSubject } from "@/lib/constants/performance-filters";
import { Delta, EmptyCard, PerfGate, ScoreBar, SectionCard, formatMinutes, useEmptyHint } from "./performance-ui";

const SubjectTab = () => {
  const emptyHint = useEmptyHint();

  return (
    <PerfGate>
      {(data) => {
        const subjects = [...data.subjectPerformance].sort((a, b) => b.score - a.score);
        if (subjects.length === 0) return <EmptyCard>{emptyHint}</EmptyCard>;

        const chartData = subjects.map((s) => ({ name: formatSubject(s.subject), score: s.score }));

        return (
          <div className="space-y-6">
            {subjects.length > 1 && (
              <SectionCard title="Subjects Compared" subtitle="Average score per subject in the selected period">
                <ResponsiveContainer width="100%" height={Math.max(220, subjects.length * 36)}>
                  <RechartsBarChart data={chartData} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="score" name="Average score (%)" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </SectionCard>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {subjects.map((s) => (
                <div key={s.subject} className="bg-white rounded-2xl shadow-lg p-6 hover:shadow-xl transition-all">
                  <div className="flex items-start justify-between mb-4 gap-2">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-800">{formatSubject(s.subject)}</h3>
                      <div className="mt-1">
                        <Delta value={s.trend} />
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${getMasteryColor(s.masteryLevel)}`}>
                      {s.masteryLevel.toUpperCase()}
                    </span>
                  </div>

                  <div className="mb-4">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-600">Average score</span>
                      <span className={`font-semibold ${getScoreColor(s.score)}`}>{s.score}%</span>
                    </div>
                    <ScoreBar score={s.score} />
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Questions answered</p>
                      <p className="font-semibold text-gray-800">{s.questionsAttempted}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Correct</p>
                      <p className="font-semibold text-gray-800">
                        {s.correctAnswers} <span className="text-gray-400 font-normal">({s.accuracy}%)</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Layers size={14} className="text-gray-400" />
                      <div>
                        <p className="text-gray-500">Sessions</p>
                        <p className="font-semibold text-gray-800">{s.sessions}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Target size={14} className="text-gray-400" />
                      <div>
                        <p className="text-gray-500">Best score</p>
                        <p className="font-semibold text-green-600">{s.bestScore}%</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 col-span-2">
                      <Clock size={14} className="text-gray-400" />
                      <div>
                        <p className="text-gray-500">Time spent</p>
                        <p className="font-semibold text-gray-800">{formatMinutes(s.timeSpent)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }}
    </PerfGate>
  );
};

export default SubjectTab;
