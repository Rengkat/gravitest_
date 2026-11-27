"use client";

import { useParams } from "next/navigation";
import ResultView from "@/Components/challenges/ResultView";

export default function ChallengeResultPage() {
  const { id } = useParams<{ id: string }>();
  return <ResultView id={id} />;
}
