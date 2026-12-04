"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Crown, History, Map as MapIcon, Play, Shield, Trophy, Zap } from "lucide-react";
import * as gamesApi from "@/lib/api/games";
import { ART, CLUE_ICONS } from "./_lib/art";

const BASE = "/dashboard/games/madam-koi-koi";
const Svg = ({ html }: { html: string }) => <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />;

// Everything on this page comes from the admin's settings: the title and character, the
// rules, the clue types, the artifacts. Nothing about the game is hard-coded here.
export default function KoiLandingPage() {
  const router = useRouter();
  const [config, setConfig] = useState<gamesApi.KoiConfig | null>(null);
  const [stats, setStats] = useState<gamesApi.KoiStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    gamesApi.getKoiConfig().then(setConfig).catch(() => setError("Couldn't load the game. Please try again."));
    gamesApi.getMyKoiStats().then(setStats).catch(() => setStats(null));
  }, []);

  const paused = config?.status === "maintenance";
  const blocked = !config || paused || !config.ready;
  const rules = config
    ? [
        `Read the witness clue and pick the right state from ${config.choicesPerQuestion} options.`,
        `${config.timerSeconds} seconds per clue: faster answers earn up to +${config.points.timeBonusPerSecond} pts per second left.`,
        `${config.startLeads} leads in total. A wrong answer or a timeout costs one.`,
        `${config.points.streakEvery} correct in a row earns +${config.points.streakBonus} bonus points.`,
        `${config.startHints} hints per game${config.interrogationEvery > 0 ? `; interrogate a witness every ${config.interrogationEvery} states to earn more` : ""}.`,
        ...(config.finalChase.enabled ? [`The last state is a ${config.finalChase.clues}-clue final chase against a ${config.finalChase.seconds}s clock.`] : []),
      ]
    : [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#060e1f] via-[#0d1f3c] to-[#1a0a00]">
      <div className="relative z-10 max-w-5xl mx-auto px-4 py-10">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gold/10 border border-gold/30 text-[12px] font-bold text-gold mb-5">
            <Shield size={13} /> {config?.badge ?? "…"}
          </div>
          <div className="flex justify-center mb-4">
            <Svg html={ART.madam} />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-2">{config?.title ?? "Loading…"}</h1>
          <p className="text-[#ff9f45] font-semibold mb-3">{config?.subtitle}</p>
          {config?.tagline && <p className="text-amber-200/60 text-sm max-w-xl mx-auto italic">&ldquo;{config.tagline}&rdquo;</p>}
        </div>

        {config && (
          <div className="grid md:grid-cols-3 gap-4 mb-8">
            {[
              { icon: MapIcon, label: `${config.gameLength} states per case` },
              { icon: Clock, label: `${config.timerSeconds}s per clue` },
              { icon: Zap, label: config.finalChase.enabled ? "Final chase finale" : `${Object.keys(config.clueLabels).length} clue types` },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3 p-4 rounded-2xl bg-[rgba(6,14,31,0.7)] border border-white/10 text-white">
                <Icon size={18} className="text-gold" />
                <span className="text-[13px] font-semibold">{label}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="bg-[rgba(6,14,31,0.7)] border border-white/10 rounded-2xl p-5">
            <h2 className="text-white font-bold mb-3">How to play</h2>
            {!config && !error && <p className="text-white/40 text-sm">Loading the rules…</p>}
            {error && <p className="text-red-300 text-sm">{error}</p>}
            <ul className="space-y-2.5">
              {rules.map((r) => (
                <li key={r} className="flex gap-2 text-[13px] text-white/80">
                  <span className="text-gold">★</span>
                  {r}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[rgba(6,14,31,0.7)] border border-white/10 rounded-2xl p-5">
            <h2 className="text-white font-bold mb-3">Clue types</h2>
            <div className="space-y-2">
              {config &&
                (Object.keys(config.clueLabels) as gamesApi.KoiClueField[]).map((f) => (
                  <div key={f} className="flex items-center gap-2.5 text-[13px] text-white/80">
                    <span className="w-7 h-7 rounded-full bg-gold/10 flex items-center justify-center text-gold">
                      <Svg html={CLUE_ICONS[f] ?? ""} />
                    </span>
                    {config.clueLabels[f]}
                  </div>
                ))}
            </div>
            {config && config.artifacts.length > 0 && (
              <>
                <h2 className="text-white font-bold mt-5 mb-2">Artifacts to recover</h2>
                <div className="flex flex-wrap gap-1.5">
                  {config.artifacts.map((a) => (
                    <span key={a.name} className="px-2 py-1 rounded-md bg-gold/10 text-gold text-[10px] font-bold">
                      {a.name}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="max-w-md mx-auto text-center">
          {config && (
            <p className="text-white/70 text-sm mb-3">
              Lead detective: <strong className="text-gold">{config.player.displayName}</strong>
            </p>
          )}
          {paused ? (
            <p className="text-amber-200/70 text-sm mb-3">The game is taking a short break. Check back soon!</p>
          ) : config && !config.ready ? (
            <p className="text-amber-200/70 text-sm mb-3">{config.notReadyReason}</p>
          ) : null}
          <button
            disabled={blocked || starting}
            onClick={() => {
              setStarting(true);
              router.push(`${BASE}/play`);
            }}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-gold to-[#e8720c] text-[#060e1f] font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] transition-transform">
            <Play size={18} /> {starting ? "Opening case file…" : stats?.hasGameInProgress ? "Resume or start a case" : "Begin Investigation"}
          </button>
          {stats && stats.gamesPlayed > 0 && (
            <p className="text-white/50 text-[12px] mt-3 flex items-center justify-center gap-1.5">
              <Crown size={12} className="text-gold" /> Best score {stats.highScore.toLocaleString("en-NG")} · {stats.gamesPlayed} played
            </p>
          )}
          <div className="flex justify-center gap-6 mt-4">
            {config?.leaderboardEnabled && (
              <Link href={`${BASE}/leaderboard`} className="inline-flex items-center gap-1.5 text-gold/80 hover:text-gold text-[13px] font-semibold no-underline">
                <Trophy size={14} /> Leaderboard
              </Link>
            )}
            <Link href={`${BASE}/history`} className="inline-flex items-center gap-1.5 text-gold/80 hover:text-gold text-[13px] font-semibold no-underline">
              <History size={14} /> My cases
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
