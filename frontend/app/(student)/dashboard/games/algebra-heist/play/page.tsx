import { Suspense } from "react";
import { HeistGame } from "../_components/HeistGame";

export default function AlgebraHeistPlay() {
  return (
    <Suspense fallback={null}>
      <HeistGame />
    </Suspense>
  );
}
