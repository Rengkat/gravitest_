import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Trophy } from "lucide-react";
import WordConnectGame from "./WordConnectGame";

export const metadata: Metadata = { title: "Word Connect" };

export default async function WordConnectPlayPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string }>;
}) {
  const { subject } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-[500px]">
      <div className="mb-3 flex items-center justify-between text-[13px] font-semibold">
        <Link
          href="/dashboard/games/word-connect"
          className="inline-flex items-center gap-1.5 text-text-muted hover:text-text-main"
        >
          <ArrowLeft size={14} /> Word Connect
        </Link>
        <Link
          href="/dashboard/games/word-connect/leaderboard"
          className="inline-flex items-center gap-1.5 text-text-muted hover:text-text-main"
        >
          <Trophy size={14} /> Leaderboard
        </Link>
      </div>
      <WordConnectGame initialSubject={subject} />
    </div>
  );
}
