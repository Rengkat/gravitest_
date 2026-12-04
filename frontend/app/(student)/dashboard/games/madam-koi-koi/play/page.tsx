import { KoiGame } from "../_components/KoiGame";

// All game logic lives in ../_lib/useKoiGame (state machine) and ../_components.
// Every rule, string, the map, artifacts and witnesses are loaded from the server,
// where the admin controls them; the player's name comes from their account.
export default function WhereIsMadamKoiKoiPlay() {
  return <KoiGame />;
}
