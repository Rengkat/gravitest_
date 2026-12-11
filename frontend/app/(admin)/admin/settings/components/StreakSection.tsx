"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  getStreakRules,
  resetStreakRules,
  updateStreakRules,
  type StreakRules,
} from "@/lib/api/admin-streak";
import { SaveBar, SettingsCard, ToggleRow } from "./ui";

const FIELDS: { key: Exclude<keyof StreakRules, "enabled">; label: string; hint: string }[] = [
  {
    key: "dayThreshold",
    label: "Points needed per day",
    hint: "A day counts towards the streak at this many points.",
  },
  {
    key: "examPoints",
    label: "CBT / exam points",
    hint: "Should be at least the threshold: one CBT keeps the streak.",
  },
  { key: "gamePoints", label: "Points per finished game", hint: "Abandoned games earn nothing." },
  {
    key: "mediaPoints",
    label: "Points per video / audio",
    hint: "Per library item watched for the minimum time.",
  },
  {
    key: "mediaMinSeconds",
    label: "Minimum watch time (seconds)",
    hint: "Real playing time on one item, e.g. 180 = 3 minutes.",
  },
  {
    key: "readingPoints",
    label: "Points per document read",
    hint: "Per library document opened for the minimum time.",
  },
  {
    key: "readingMinSeconds",
    label: "Minimum reading time (seconds)",
    hint: "Tab must be visible while reading.",
  },
  {
    key: "perSourceCap",
    label: "Daily cap per light source",
    hint: "Max points games, videos or reading can each add per day.",
  },
];

export default function StreakSection() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "streak-rules"],
    queryFn: getStreakRules,
  });
  const [draft, setDraft] = useState<StreakRules | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  const onDone = (v: StreakRules) => {
    qc.setQueryData(["admin", "streak-rules"], v);
    setDraft(v);
    setSaved(true);
    setError(null);
  };
  const onFail = (e: unknown) => {
    const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    setError(Array.isArray(m) ? m.join("; ") : (m ?? "Could not save"));
  };
  const save = useMutation({
    mutationFn: (v: StreakRules) => updateStreakRules(v),
    onSuccess: onDone,
    onError: onFail,
  });
  const reset = useMutation({ mutationFn: resetStreakRules, onSuccess: onDone, onError: onFail });

  if (isLoading || !draft) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={24} className="animate-spin text-green-700" />
      </div>
    );
  }

  const dirty = !!data && JSON.stringify(data) !== JSON.stringify(draft);
  const set = <K extends keyof StreakRules>(k: K, v: StreakRules[K]) => {
    setSaved(false);
    setDraft({ ...draft, [k]: v });
  };

  return (
    <div className="space-y-5">
      <SettingsCard
        title="Daily streak rules"
        description="A CBT keeps the streak on its own. Games, library videos and reading weigh less and add up to the daily threshold.">
        <ToggleRow
          label="Count games, videos and reading"
          description="Off = only a completed CBT keeps the streak."
          value={draft.enabled}
          onChange={(v) => set("enabled", v)}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="text-[13px] font-semibold text-gray-800">{f.label}</span>
              <input
                type="number"
                min={0}
                value={draft[f.key]}
                onChange={(e) => set(f.key, Math.round(Number(e.target.value)) as never)}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-[14px] text-gray-900 bg-white"
              />
              <span className="text-[11px] text-gray-400">{f.hint}</span>
            </label>
          ))}
        </div>
        <SaveBar
          visible={dirty || saved || !!error}
          onSave={() => save.mutate(draft)}
          onDiscard={() => {
            setDraft(data ?? draft);
            setError(null);
            setSaved(false);
          }}
          isSaving={save.isPending}
          saved={saved}
          error={error}
        />
        <button
          onClick={() => reset.mutate()}
          disabled={reset.isPending}
          className="mt-4 text-[12px] font-semibold text-gray-500 hover:text-gray-800 underline">
          Reset to defaults
        </button>
      </SettingsCard>
    </div>
  );
}
