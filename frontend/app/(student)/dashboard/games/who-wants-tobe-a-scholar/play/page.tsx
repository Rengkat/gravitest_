import { ScholarGame } from "../_components/ScholarGame";

// All game logic lives in ../_lib/useScholarGame (state machine) and ../_components.
// Rules (rounds, timer, prizes, lifelines) are loaded from the server, where the
// admin controls them.
export default function WhoWantsToBeAScholarPlay() {
  return <ScholarGame />;
}
