"use client";

import { useParams } from "next/navigation";
import AttemptScreen from "@/Components/challenges/AttemptScreen";

export default function PlayPage() {
  const { id } = useParams<{ id: string }>();
  return <AttemptScreen id={id} />;
}
