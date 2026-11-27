"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { challengeFailure, setClaimContact } from "@/lib/api/challenges";

/** A winner leaves a phone/WhatsApp number. Bank details are deliberately NOT collected in the app. */
export default function ClaimContactForm({ challengeId, initial }: { challengeId: string; initial?: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const save = useMutation({ mutationFn: () => setClaimContact(challengeId, value) });
  const err = save.error ? challengeFailure(save.error) : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim().length >= 5) save.mutate();
      }}
      className="space-y-2">
      <label htmlFor="claim-contact" className="block text-[12px] font-semibold text-gray-800">Phone / WhatsApp number</label>
      <div className="flex flex-wrap gap-2">
        <input
          id="claim-contact"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="tel"
          maxLength={120}
          placeholder="e.g. 0803 123 4567"
          className="min-w-[200px] flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-green-500/40"
        />
        <button
          type="submit"
          disabled={value.trim().length < 5 || save.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2 text-[13px] font-bold text-white hover:bg-green-700 disabled:opacity-50">
          {save.isPending && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} Save
        </button>
      </div>
      {save.isSuccess && (
        <p role="status" className="inline-flex items-center gap-1.5 text-[13px] text-green-800">
          <CheckCircle2 size={14} aria-hidden="true" /> Saved. We&apos;ll contact you about your prize.
        </p>
      )}
      {err && <p role="alert" className="text-[13px] text-red-600">{err.message}</p>}
    </form>
  );
}
