"use client";

import { useState } from "react";
import { Activity, Clock, Coins, DoorOpen, Gamepad2, Lightbulb, Target, Timer, Users, X } from "lucide-react";
import { useHeistAnalytics } from "@/lib/hooks/useAdminHeist";
import { Card, MiniStatCard, SectionTitle } from "./Primitives";

const RANGES = [7, 30, 90] as const;
const fmtDuration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

export function HeistAnalyticsPanel({ onClose }: { onClose: () => void }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data, isLoading, isError, refetch, isFetching } = useHeistAnalytics(days);
  const maxPlays = Math.max(1, ...(data?.daily.map((d) => d.plays) ?? [1]));
  const empty = !!data && data.kpis.totalPlays === 0;

  return (
    <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
      <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <div>
          <h2 className="font-serif text-lg text-green-900">Analytics</h2>
          <p className="text-[12px] text-text-muted">Biodun&apos;s Algebra Heist, live from player sessions</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {RANGES.map((r) => (
              <button key={r} onClick={() => setDays(r)} className={`px-3 py-1.5 text-[12px] font-semibold ${days === r ? "bg-green-800 text-white" : "text-text-muted hover:bg-gray-50"}`}>{r}d</button>
            ))}
          </div>
          <button title="close" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors"><X size={18} /></button>
        </div>
      </div>

      {isLoading ? (
        <p className="p-6 text-[13px] text-text-muted">Loading…</p>
      ) : isError || !data ? (
        <p className="p-6 text-[13px] text-red-600">Couldn’t load analytics. <button className="underline" onClick={() => void refetch()}>Retry</button></p>
      ) : (
        <div className={`p-6 space-y-7 max-h-[70vh] overflow-y-auto ${isFetching ? "opacity-70" : ""}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MiniStatCard icon={Gamepad2} label="Games played" value={data.kpis.totalPlays.toLocaleString()} color="#3b82f6" />
            <MiniStatCard icon={Users} label="Unique players" value={data.kpis.uniquePlayers.toLocaleString()} color="#2e8b57" />
            <MiniStatCard icon={Coins} label="Avg score" value={data.kpis.avgScore.toLocaleString()} color="#f59e0b" />
            <MiniStatCard icon={Target} label="Escaped" value={`${data.kpis.completionRate}%`} sub="games won" color="#ef4444" />
            <MiniStatCard icon={Clock} label="Avg session" value={fmtDuration(data.kpis.avgSessionSeconds)} color="#8b5cf6" />
            <MiniStatCard icon={DoorOpen} label="Doors opened" value={data.kpis.doorsSolved.toLocaleString()} sub={`${data.kpis.roomsCleared.toLocaleString()} rooms cleared`} color="#10b981" />
            <MiniStatCard icon={Timer} label="Timeouts" value={data.kpis.timeouts.toLocaleString()} sub={`${data.kpis.wrongTiles.toLocaleString()} wrong tiles`} color="#f97316" />
            <MiniStatCard icon={Lightbulb} label="Hints used" value={data.kpis.hintsUsed.toLocaleString()} sub={`${data.kpis.totalXpAwarded.toLocaleString()} XP awarded`} color="#0ea5e9" />
          </div>

          {empty ? (
            <p className="text-[13px] text-text-muted bg-gray-50 rounded-xl p-4">No games were played in the last {days} days. Numbers will appear here as students play.</p>
          ) : (
            <>
              <div>
                <SectionTitle>Games per day</SectionTitle>
                <div className="flex items-end gap-[2px] h-32">
                  {data.daily.map((d) => (
                    <div key={d.date} title={`${d.date}: ${d.plays} games, ${d.players} players`} className="flex-1 rounded-t bg-green-600/70 hover:bg-green-700 transition-colors" style={{ height: `${(d.plays / maxPlays) * 100}%`, minHeight: d.plays ? 3 : 1 }} />
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-text-muted mt-1"><span>{data.daily[0]?.date}</span><span>{data.daily[data.daily.length - 1]?.date}</span></div>
              </div>

              <div>
                <SectionTitle>By class</SectionTitle>
                <Card className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="text-left text-text-muted"><tr>
                      <th className="p-3 font-semibold">Class</th><th className="p-3 font-semibold text-right">Games</th><th className="p-3 font-semibold text-right">Avg score</th><th className="p-3 font-semibold text-right">Escaped</th><th className="p-3 font-semibold text-right">Avg rooms</th>
                    </tr></thead>
                    <tbody>
                      {data.byClass.map((c) => (
                        <tr key={c.classLevel} className="border-t border-gray-100">
                          <td className="p-3 font-semibold text-green-900">{c.classLevel}</td>
                          <td className="p-3 text-right">{c.plays}</td>
                          <td className="p-3 text-right">{c.avgScore.toLocaleString()}</td>
                          <td className="p-3 text-right">{c.plays ? `${c.winRate}%` : "—"}</td>
                          <td className="p-3 text-right">{c.plays ? c.avgRoomsCleared : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>

              <div>
                <SectionTitle>Where players get caught</SectionTitle>
                <div className="space-y-2">
                  {data.byRoom.map((r) => (
                    <div key={r.room} className="flex items-center gap-3">
                      <span className="w-14 text-[12px] font-semibold text-green-900">Room {r.room}</span>
                      <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden"><div className="h-full bg-green-600" style={{ width: `${r.clearRate}%` }} /></div>
                      <span className="w-40 text-right text-[11px] text-text-muted">{r.reached ? `${r.clearRate}% cleared` : "no one yet"} · {r.reached} reached</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {data.hardest.length > 0 && (
            <div>
              <SectionTitle>Hardest equations (min. 5 deals)</SectionTitle>
              <ul className="space-y-2">
                {data.hardest.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-green-900 font-mono truncate">{e.equation}</p>
                      <p className="text-[11px] text-text-muted">{e.classLevel} · room {e.room} · dealt {e.served}×</p>
                    </div>
                    <span className="shrink-0 text-[12px] font-bold text-red-600"><Activity size={11} className="inline mr-1" />{e.solveRate}% solved</span>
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
