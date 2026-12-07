"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  Coins,
  Heart,
  Layers,
  Lightbulb,
  Play,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  useWordConnectConfig,
  useWordConnectStats,
  useWordConnectSubjects,
} from "@/lib/hooks/useWordConnect";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

export default function WordConnectLandingPage() {
  const config = useWordConnectConfig();
  const stats = useWordConnectStats();
  const subjects = useWordConnectSubjects();

  const cfg = config.data;
  const closed = cfg?.status === "maintenance" || cfg?.status === "disabled";
  const totalPuzzles = subjects.data?.reduce((n, s) => n + s.puzzleCount, 0) ?? 0;
  const s = stats.data;

  const steps = [
    {
      icon: Lightbulb,
      title: "Read the clue",
      text: "Every word on the board comes with a clue from the subject you picked.",
    },
    {
      icon: Layers,
      title: "Spell it from the circles",
      text: "Tap letters to spell the answer. Beware — some circles are decoys.",
    },
    {
      icon: Coins,
      title: cfg ? `Earn ${naira(cfg.baseReward)} a word` : "Earn cash for every word",
      text: cfg
        ? cfg.perfectBonus > 0
          ? `Solve a word while you still have every heart and get a ${naira(cfg.perfectBonus)} bonus.`
          : "Keep your hearts to keep going."
        : "Keep your hearts to earn more.",
    },
    {
      icon: Heart,
      title: cfg ? `${cfg.livesPerLevel} hearts per level` : "Hearts per level",
      text: "A wrong word costs a heart. Lose them all and the level ends — but the next one is waiting.",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      {/* Hero */}
      <section className="rounded-3xl bg-dark p-6 text-white md:p-9">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold">
          <Sparkles size={12} /> Crossword-style word game
        </p>
        <h1 className="font-serif text-3xl md:text-4xl">Word Connect</h1>
        <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-white/70">
          Fill the wooden board word by word. Words cross on shared letters, so every answer helps you
          with the next. Pick any subject you study
          {totalPuzzles > 0 ? ` — ${totalPuzzles.toLocaleString()} puzzles are waiting` : ""}.
        </p>

        {closed ? (
          <p className="mt-5 rounded-xl bg-amber-500/15 px-4 py-3 text-[13px] text-amber-200">
            {cfg?.status === "maintenance"
              ? "Word Connect is down for maintenance. Please check back soon."
              : "Word Connect isn’t available right now."}
          </p>
        ) : (
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/dashboard/games/word-connect/play"
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-6 py-3 text-[14px] font-bold text-dark no-underline hover:bg-gold-dark"
            >
              <Play size={16} /> Play now
            </Link>
            <Link
              href="/dashboard/games/word-connect/leaderboard"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-[14px] font-semibold text-white no-underline hover:bg-white/10"
            >
              <Trophy size={16} /> Leaderboard
            </Link>
          </div>
        )}
      </section>

      {/* Real player stats */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Your best", value: s ? naira(s.highScore) : "—" },
          { label: "Games played", value: s ? s.gamesPlayed.toLocaleString() : "—" },
          { label: "Words solved", value: s ? s.wordsSolved.toLocaleString() : "—" },
          { label: "XP earned", value: s ? s.totalXp.toLocaleString() : "—" },
        ].map((x) => (
          <div key={x.label} className="rounded-2xl border border-cream-border bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-light">{x.label}</p>
            <p className="mt-1 font-serif text-2xl text-text-main">{x.value}</p>
          </div>
        ))}
      </section>
      {s?.bestSubject && (
        <p className="-mt-3 text-[12px] text-text-muted">
          Your strongest subject so far: {s.bestSubject.icon} <b>{s.bestSubject.subjectName}</b> (
          {naira(s.bestSubject.bestScore)}).
        </p>
      )}

      {/* How it works — numbers come from the live game settings */}
      <section className="rounded-3xl border border-cream-border bg-white p-6">
        <h2 className="mb-4 font-serif text-xl text-text-main">How it works</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {steps.map((st) => (
            <div key={st.title} className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-light text-gold-dark">
                <st.icon size={18} />
              </span>
              <div>
                <p className="text-[14px] font-semibold text-text-main">{st.title}</p>
                <p className="text-[13px] leading-relaxed text-text-muted">{st.text}</p>
              </div>
            </div>
          ))}
        </div>
        {cfg && (
          <p className="mt-4 text-[12px] text-text-muted">
            Each game is {cfg.levelsPerGame} levels, climbing from easy to hard. We show you puzzles
            you haven’t seen first, so there’s always something new.
          </p>
        )}
      </section>

      {/* Subjects */}
      <section className="rounded-3xl border border-cream-border bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-serif text-xl text-text-main">
            <BookOpenCheck size={18} className="text-gold-dark" /> Choose a subject
          </h2>
          <Link
            href="/dashboard/games/word-connect/play"
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-green-700 no-underline"
          >
            Open the game <ArrowRight size={13} />
          </Link>
        </div>

        {subjects.isLoading ? (
          <p className="text-[13px] text-text-muted">Loading subjects…</p>
        ) : subjects.isError ? (
          <p className="text-[13px] text-red-600">
            Couldn’t load subjects.{" "}
            <button className="font-semibold underline" onClick={() => void subjects.refetch()}>
              Retry
            </button>
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {subjects.data?.map((sub) => {
              const pct = sub.puzzleCount
                ? Math.round((sub.puzzlesDiscovered / sub.puzzleCount) * 100)
                : 0;
              return (
                <Link
                  key={sub.subjectKey}
                  href={
                    closed
                      ? "/dashboard/games/word-connect"
                      : `/dashboard/games/word-connect/play?subject=${sub.subjectKey}`
                  }
                  className="rounded-2xl border border-cream-border bg-cream p-3 no-underline transition hover:-translate-y-0.5 hover:shadow-card"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{sub.icon}</span>
                    <span className="truncate text-[13px] font-semibold text-text-main">
                      {sub.subjectName}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream-dark">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-text-muted">
                    {sub.puzzlesDiscovered}/{sub.puzzleCount} puzzles seen
                    {sub.bestScore > 0 ? ` · best ${naira(sub.bestScore)}` : ""}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
