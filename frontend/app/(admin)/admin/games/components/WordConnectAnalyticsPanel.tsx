"use client";

import { useState } from "react";
import { Activity, Clock, Coins, Gamepad2, Target, Users, X, Zap } from "lucide-react";
import { useWcAnalytics } from "@/lib/hooks/useAdminWordConnect";
import { Card, MiniStatCard, SectionTitle } from "./Primitives";

const RANGES = [7, 30, 90] as const;

const fmtDuration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

export function WordConnectAnalyticsPanel({ onClose }: { onClose: () => void }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data, isLoading, isError, refetch, isFetching } = useWcAnalytics(days);

  const maxPlays = Math.max(1, ...(data?.daily.map((d) => d.plays) ?? [1]));
  const empty = !!data && data.kpis.totalPlays === 0;

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Analytics</h2>
          <p className="text-[12px] text-text-muted">Word Connect — live from player sessions</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {RANGES.map((r) => (
              <button
                key={r}
                onClick={() => setDays(r)}
                className={`px-3 py-1.5 text-[12px] font-semibold ${
                  days === r ? "bg-green-800 text-white" : "text-text-muted hover:bg-gray-50"
                }`}>
                {r}d
              </button>
            ))}
          </div>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
            <X size={18} />
          </button>
        </div>
      </div>

      {isLoading ? (
        <p className="p-6 text-[13px] text-text-muted">Loading…</p>
      ) : isError || !data ? (
        <p className="p-6 text-[13px] text-red-600">
          Couldn’t load analytics.{" "}
          <button className="underline" onClick={() => void refetch()}>
            Retry
          </button>
        </p>
      ) : (
        <div className={`p-6 space-y-7 max-h-[70vh] overflow-y-auto ${isFetching ? "opacity-70" : ""}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MiniStatCard icon={Gamepad2} label="Games played" value={data.kpis.totalPlays.toLocaleString()} color="#3b82f6" />
            <MiniStatCard icon={Users} label="Unique players" value={data.kpis.uniquePlayers.toLocaleString()} color="#2e8b57" />
            <MiniStatCard icon={Coins} label="Avg score (₦)" value={data.kpis.avgScore.toLocaleString()} color="#f59e0b" />
            <MiniStatCard icon={Target} label="Games completed" value={`${data.kpis.completionRate}%`} color="#ef4444" />
            <MiniStatCard icon={Clock} label="Avg session" value={fmtDuration(data.kpis.avgSessionSeconds)} color="#8b5cf6" />
            <MiniStatCard
              icon={Zap}
              label="Word accuracy"
              value={`${data.kpis.accuracy}%`}
              sub={`${data.kpis.wordsSolved.toLocaleString()} solved · ${data.kpis.wordsMissed.toLocaleString()} missed`}
              color="#10b981"
            />
            <MiniStatCard icon={Activity} label="Levels cleared" value={data.kpis.levelsCleared.toLocaleString()} color="#0ea5e9" />
            <MiniStatCard
              icon={Coins}
              label="XP awarded"
              value={data.kpis.totalXpAwarded.toLocaleString()}
              sub={`₦${data.kpis.totalCashAwarded.toLocaleString()} in-game cash`}
              color="#d4a017"
            />
          </div>

          {empty ? (
            <p className="text-[13px] text-text-muted bg-gray-50 rounded-xl p-4">
              No games were played in the last {days} days. Numbers will appear here as students play.
            </p>
          ) : (
            <>
              <div>
                <SectionTitle>Games per day</SectionTitle>
                <div className="flex items-end gap-[2px] h-32">
                  {data.daily.map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.plays} games, ${d.players} players`}
                      className="flex-1 rounded-t bg-green-600/70 hover:bg-green-700 transition-colors"
                      style={{ height: `${(d.plays / maxPlays) * 100}%`, minHeight: d.plays ? 3 : 1 }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-text-muted mt-1">
                  <span>{data.daily[0]?.date}</span>
                  <span>{data.daily[data.daily.length - 1]?.date}</span>
                </div>
              </div>

              <div>
                <SectionTitle>By subject</SectionTitle>
                <Card className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="text-left text-text-muted">
                      <tr>
                        <th className="p-3 font-semibold">Subject</th>
                        <th className="p-3 font-semibold text-right">Games</th>
                        <th className="p-3 font-semibold text-right">Avg ₦</th>
                        <th className="p-3 font-semibold text-right">Words</th>
                        <th className="p-3 font-semibold text-right">Completed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bySubject.map((s) => (
                        <tr key={s.subjectKey} className="border-t border-gray-100">
                          <td className="p-3 font-semibold text-green-900">{s.subjectName}</td>
                          <td className="p-3 text-right">{s.plays}</td>
                          <td className="p-3 text-right">{s.avgScore.toLocaleString()}</td>
                          <td className="p-3 text-right">{s.wordsSolved.toLocaleString()}</td>
                          <td className="p-3 text-right">{s.completionRate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            </>
          )}

          <div>
            <SectionTitle>Difficulty (all time)</SectionTitle>
            <div className="grid grid-cols-3 gap-3">
              {data.byDifficulty.map((d) => (
                <Card key={d.difficulty} className="p-4">
                  <div className="text-[11px] font-bold uppercase text-text-muted">{d.difficulty}</div>
                  <div className="text-[20px] font-bold text-green-900">{d.timesPlayed ? `${d.clearRate}%` : "—"}</div>
                  <div className="text-[11px] text-text-muted">
                    cleared · {d.timesPlayed.toLocaleString()} plays · {d.puzzles} puzzles
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {data.hardestPuzzles.length > 0 && (
            <div>
              <SectionTitle>Hardest puzzles (min. 5 plays)</SectionTitle>
              <ul className="space-y-2">
                {data.hardestPuzzles.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-green-900">
                        {p.subjectName} · <span className="capitalize">{p.difficulty}</span>
                      </p>
                      <p className="text-[11px] text-text-muted truncate">{p.words.join(" · ")}</p>
                    </div>
                    <span className="shrink-0 text-[12px] font-bold text-red-600">{p.clearRate}% cleared</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
