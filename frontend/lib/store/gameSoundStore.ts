import { create } from "zustand";
import { persist } from "zustand/middleware";

// The in-game 🔊 / 🔇 button. This is only a quick local mute: the player's
// real preferences (Settings → sound effects + volume) still apply on top.
interface GameSoundState {
  muted: boolean;
  setMuted: (muted: boolean) => void;
  toggle: () => void;
}

export const useGameSoundStore = create<GameSoundState>()(
  persist(
    (set, get) => ({
      muted: false,
      setMuted: (muted) => set({ muted }),
      toggle: () => set({ muted: !get().muted }),
    }),
    { name: "gravitest-game-sound" },
  ),
);
