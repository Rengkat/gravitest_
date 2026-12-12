"use client";

import { useState } from "react";
import { getMasteryColor, getScoreColor } from "@/lib/constants/subjectTab-helper";
import { formatSubject } from "@/lib/constants/performance-filters";
import type { MasteryLevel } from "@/lib/api/students";
import { Delta, EmptyCard, PerfGate, ScoreBar, SectionCard, useEmptyHint } from "./performance-ui";

type Sort = "weakest" | "strongest" | "most";

const LEVELS: MasteryLevel[] = ["expert", "advanced", "intermediate", "beginner"];

const TopicsTab = () => {
  const emptyHint = useEmptyHint();
  const [sort, setSort] = useState<Sort>("weakest");
  const [level, setLevel] = useState<MasteryLevel | "all">("all");

  return (
    <PerfGate>
      {(data) => {
        const topics = data.topicMastery;
        if (topics.length === 0) {
          return (
            <EmptyCard>
              No topic-level data for this selection. Topics are recorded from the questions you answer, so they
              appear after you finish a session in this period. {emptyHint}
            </EmptyCard>
          );
        }

        const shown = topics
          .filter((t) => level === "all" || t.masteryLevel === level)
          .sort((a, b) =>
            sort === "weakest"
              ? a.score - b.score
              : sort === "strongest"
                ? b.score - a.score
                : b.questionsAttempted - a.questionsAttempted,
          );

        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {LEVELS.map((l) => {
                const count = topics.filter((t) => t.masteryLevel === l).length;
                const active = level === l;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLevel(active ? "all" : l)}
                    className={`rounded-xl p-4 text-center transition-all ${getMasteryColor(l)} ${
                      active ? "ring-2 ring-blue-500" : ""
                    }`}>
                    <div className="text-2xl font-bold">{count}</div>
                    <div className="text-sm font-medium capitalize mt-1">{l}</div>
                  </button>
                );
              })}
            </div>

            <SectionCard
              title="Topic Mastery Breakdown"
              subtitle={`${shown.length} of ${topics.length} topics${level !== "all" ? ` · ${level} only (tap the card again to clear)` : ""}`}>
              <div className="flex gap-2 mb-5 flex-wrap">
                {(
                  [
                    ["weakest", "Weakest first"],
                    ["strongest", "Strongest first"],
                    ["most", "Most practised"],
                  ] as [Sort, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSort(value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium ${
                      sort === value ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}>
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-5">
                {shown.map((t) => (
                  <div key={`${t.subject}|${t.topic}`}>
                    <div className="flex justify-between text-sm mb-1 gap-3">
                      <span className="font-medium text-gray-700">
                        {t.topic}
                        {t.subject && <span className="text-gray-400 font-normal"> · {formatSubject(t.subject)}</span>}
                      </span>
                      <span className={`font-semibold shrink-0 ${getScoreColor(t.score)}`}>{t.score}%</span>
                    </div>
                    <ScoreBar score={t.score} />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mt-1.5">
                      <span className={`px-2 py-0.5 rounded-full ${getMasteryColor(t.masteryLevel)}`}>
                        {t.masteryLevel}
                      </span>
                      <span>
                        {t.correctAnswers}/{t.questionsAttempted} correct
                      </span>
                      <Delta value={t.improvement} />
                    </div>
                  </div>
                ))}
                {shown.length === 0 && <p className="text-sm text-gray-400">No topics at this level.</p>}
              </div>
            </SectionCard>
          </div>
        );
      }}
    </PerfGate>
  );
};

export default TopicsTab;
