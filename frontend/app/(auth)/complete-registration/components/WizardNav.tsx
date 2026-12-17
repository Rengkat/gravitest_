"use client";

import { Loader2, CheckCircle } from "lucide-react";

interface Props {
  /** Omit on the first visible step. */
  onBack?: () => void;
  onSkip: () => void;
  isSkipping?: boolean;
  /** Final step: shows the completion button and its busy state. */
  isFinal?: boolean;
  isSubmitting?: boolean;
}

// Back / Skip / Continue row shared by every wizard step.
export function WizardNav({ onBack, onSkip, isSkipping, isFinal, isSubmitting }: Props) {
  const busy = isSubmitting || isSkipping;
  return (
    <div className="flex justify-between items-center">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="px-6 py-3 rounded-xl border-2 border-gray-200 text-[14px] font-semibold text-text-muted hover:bg-gray-50 transition-all disabled:opacity-50">
          ← Back
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className="text-[13px] font-medium text-text-muted hover:text-green-800 transition-colors disabled:opacity-50">
          Skip for now
        </button>
        <button
          type="submit"
          disabled={busy}
          className="px-8 py-3 rounded-xl bg-green-800 text-white font-semibold hover:bg-green-700 transition-all shadow-lg hover:shadow-xl text-[14px] flex items-center gap-2 disabled:opacity-70">
          {isSubmitting ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Setting up your account…
            </>
          ) : isFinal ? (
            <>
              <CheckCircle size={16} /> Complete Registration
            </>
          ) : (
            <>Continue →</>
          )}
        </button>
      </div>
    </div>
  );
}
