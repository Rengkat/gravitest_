import { Crown } from "lucide-react";
import type { LeaderboardView } from "@/lib/api/challenges";
import { MEDALS, formatDurationSec } from "@/lib/challenges/helpers";

function Avatar({ name, url }: { name: string; url: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" className="h-8 w-8 rounded-full object-cover" />;
  return (
    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 text-[12px] font-bold text-green-800">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export default function LeaderboardList({ data, title = "Leaderboard" }: { data: LeaderboardView | undefined; title?: string }) {
  if (!data) return null;
  if (data.hidden) {
    return (
      <section aria-label={title} className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
        <Crown size={22} className="mx-auto mb-2 text-gray-400" aria-hidden="true" />
        <p className="text-[14px] font-semibold text-gray-700">Standings are a surprise!</p>
        <p className="text-[12.5px] text-gray-500">The leaderboard is revealed when the challenge closes.</p>
      </section>
    );
  }
  const meInList = data.entries.some((e) => e.isMe);
  return (
    <section aria-label={title} className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
        <span className="text-[12px] text-gray-500">{data.final ? "Final results" : "Live"} · {data.total} finished</span>
      </div>
      {data.entries.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-gray-500">No one has finished yet. Be the first on the board!</p>
      ) : (
        <ol className="divide-y divide-gray-100">
          {data.entries.map((e) => (
            <li key={`${e.rank}-${e.name}`} data-testid="leaderboard-row" aria-current={e.isMe ? "true" : undefined} className={`flex items-center gap-3 py-2.5 ${e.isMe ? "-mx-2 rounded-lg bg-green-50 px-2" : ""}`}>
              <span className="w-8 text-center text-[14px] font-bold text-gray-700">{MEDALS[e.rank] ?? e.rank}</span>
              <Avatar name={e.name} url={e.avatarUrl} />
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-gray-900">
                {e.name} {e.isMe && <span className="ml-1 rounded bg-green-700 px-1.5 py-0.5 text-[10px] font-bold text-white">YOU</span>}
              </span>
              <span className="text-[12px] tabular-nums text-gray-500">{formatDurationSec(e.timeTakenSec)}</span>
              <span className="w-14 text-right text-[14px] font-bold tabular-nums text-gray-900">{e.score}</span>
            </li>
          ))}
        </ol>
      )}
      {data.me && !meInList && (
        <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-[13px] text-green-900">
          You&apos;re <strong>#{data.me.rank}</strong> with <strong>{data.me.score}</strong> points.
        </p>
      )}
    </section>
  );
}
