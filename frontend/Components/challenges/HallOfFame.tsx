"use client";

import Link from "next/link";
import { Crown } from "lucide-react";
import { useHallOfFame } from "@/lib/hooks/useChallenges";
import { examLabel } from "@/lib/constants/exam-types";
import { MEDALS } from "@/lib/challenges/helpers";

export default function HallOfFame() {
  const { data } = useHallOfFame();
  if (!data?.length) return null;
  return (
    <section aria-label="Hall of fame" className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-amber-50 p-5">
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-gray-900">
        <Crown size={17} className="text-amber-600" aria-hidden="true" /> Hall of fame
      </h2>
      <ul className="flex gap-3 overflow-x-auto pb-1">
        {data.map((w) => (
          <li key={`${w.challengeId}-${w.rank}`} className="shrink-0">
            <Link href={`/dashboard/challenges/${w.challengeId}`} className="flex w-52 flex-col rounded-xl border border-amber-100 bg-white p-3 hover:shadow-md">
              <span className="text-2xl" aria-hidden="true">{MEDALS[w.rank]}</span>
              <span className="mt-1 truncate text-[14px] font-semibold text-gray-900">{w.name}</span>
              <span className="truncate text-[12px] text-gray-600">{w.challengeTitle}</span>
              <span className="mt-1 text-[11.5px] text-gray-500">
                {w.examType ? `${examLabel(w.examType)} · ` : ""}
                {w.score} pts{w.prize ? ` · ${w.prize}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
