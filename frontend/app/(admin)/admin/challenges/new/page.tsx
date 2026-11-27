"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import ChallengeFormPanel from "@/Components/admin/challenges/ChallengeFormPanel";

export default function NewChallengePage() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/admin/challenges" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-text-muted hover:text-green-900">
        <ArrowLeft size={14} aria-hidden="true" /> All challenges
      </Link>
      <div>
        <h1 className="font-serif text-2xl text-green-900">New challenge</h1>
        <p className="text-[13px] text-text-muted">Set it up now; you&apos;ll add questions next, then publish.</p>
      </div>
      <ChallengeFormPanel onSaved={(c) => router.replace(`/admin/challenges/${c.id}`)} />
    </div>
  );
}
