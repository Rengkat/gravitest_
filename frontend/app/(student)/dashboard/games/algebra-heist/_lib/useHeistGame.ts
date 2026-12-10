"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getActiveHeistSession,
  heistHint,
  placeHeistTile,
  quitHeist,
  selectHeistDoor,
  startHeistSession,
  timeoutHeist,
  type HeistClass,
  type HeistConfig,
  type HeistEndSummary,
  type HeistPlaceResponse,
  type HeistView,
} from "@/lib/api/games";
import { useRefreshHeistData } from "@/lib/hooks/useHeist";
import { getHeistSound, trackForRoom } from "./sound";

export type HeistFxKind =
  | "correct"
  | "wrong"
  | "door"
  | "room"
  | "timeout"
  | "hint"
  | "escaped"
  | "caught";

export interface HeistFx {
  id: number;
  kind: HeistFxKind;
  text?: string; // e.g. "+12", "-4s"
  slot?: number;
  door?: number;
}

export type HeistPhase = "boot" | "menu" | "playing" | "ended";

const errMsg = (e: unknown, fallback: string) => {
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m[0] : m || fallback;
};

/**
 * The Heist state machine. The server decides everything (placements, clocks, scores); this hook
 * keeps a local countdown between server views, calls `timeout` at 0:00, plays sounds and publishes
 * short-lived `fx` events the scene turns into flashes, shakes and score pops.
 */
export function useHeistGame(config: HeistConfig | undefined, startClass?: HeistClass | null) {
  const refreshData = useRefreshHeistData();
  const sound = getHeistSound();

  const [phase, setPhase] = useState<HeistPhase>("boot");
  const [view, setView] = useState<HeistView | null>(null);
  const [end, setEnd] = useState<HeistEndSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ slot: number; tile: string } | null>(null);
  const [hintTile, setHintTile] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fx, setFx] = useState<HeistFx | null>(null);
  const [roomBanner, setRoomBanner] = useState<{ room: number; bonus: number; next: string | null; emoji: string | null } | null>(null);

  const deadline = useRef(0);
  const fxId = useRef(0);
  const timeoutInFlight = useRef(false);
  const viewRef = useRef<HeistView | null>(null);
  viewRef.current = view;

  const emit = useCallback((kind: HeistFxKind, extra: Partial<HeistFx> = {}) => {
    fxId.current += 1;
    setFx({ id: fxId.current, kind, ...extra });
  }, []);

  const applyView = useCallback((v: HeistView) => {
    deadline.current = Date.now() + v.secondsLeft * 1000;
    timeoutInFlight.current = false;
    setView(v);
    setSecondsLeft(v.secondsLeft);
    setHintTile(null);
  }, []);

  const finish = useCallback(
    (summary: HeistEndSummary) => {
      setEnd(summary);
      setPhase("ended");
      setPending(null);
      sound.stopMusic(300);
      sound.play(summary.status === "won" ? "victory" : "defeat", { restart: true, fadeIn: 200 });
      refreshData();
    },
    [refreshData, sound],
  );

  // ── boot: start the chosen class (this settles any old game as abandoned), or resume the unfinished one ──
  useEffect(() => {
    let alive = true;
    const boot = startClass ? startHeistSession(startClass) : getActiveHeistSession();
    boot
      .then((v) => {
        if (!alive) return;
        if (v) {
          applyView(v);
          setPhase("playing");
        } else setPhase("menu");
      })
      .catch((e) => {
        if (!alive) return;
        setError(errMsg(e, "Couldn't start the game. Please try again."));
        setPhase("menu");
      });
    return () => {
      alive = false;
    };
  }, [applyView, startClass]);

  // ── local countdown + timeout ───────────────────────────────
  const doTimeout = useCallback(async () => {
    const v = viewRef.current;
    if (!v || timeoutInFlight.current) return;
    timeoutInFlight.current = true;
    setBusy(true);
    try {
      const r = await timeoutHeist(v.sessionId);
      if (r.event === "caught" && r.end) {
        sound.caught();
        emit("caught", { text: "Out of time!" });
        window.setTimeout(() => finish(r.end!), 1100);
      } else if (r.view) {
        if (r.event === "timeout") {
          sound.growl();
          emit("timeout", { text: "Time's up! Door reset" });
        }
        applyView(r.view);
        if (r.event === "not_expired") {
          // Our clock ran slightly ahead of the server's: wait a moment and ask again.
          timeoutInFlight.current = true;
          window.setTimeout(() => {
            timeoutInFlight.current = false;
          }, 800);
        }
      }
    } catch (e) {
      setError(errMsg(e, "Lost connection. Retrying…"));
      window.setTimeout(() => {
        timeoutInFlight.current = false;
      }, 1500);
    } finally {
      setBusy(false);
    }
  }, [applyView, emit, finish, sound]);

  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSecondsLeft((prev) => {
        if (left !== prev && left > 0 && left <= 5) sound.tick();
        return left;
      });
      if (left <= 0) void doTimeout();
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, doTimeout, sound]);

  // Re-sync the clock when the tab comes back (timers are throttled while hidden).
  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) setSecondsLeft(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // ── music follows the room and how close the monster is ─────
  useEffect(() => {
    if (phase === "menu" || phase === "boot") sound.play("lobby");
    else if (phase === "playing" && view) sound.play(trackForRoom(view.room, view.totalRooms, view.danger));
  }, [phase, view?.room, view?.totalRooms, (view?.danger ?? 0) >= 0.55, sound]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── actions ─────────────────────────────────────────────────
  const start = useCallback(
    async (classLevel: HeistClass) => {
      setBusy(true);
      setError(null);
      try {
        const v = await startHeistSession(classLevel);
        setEnd(null);
        applyView(v);
        setPhase("playing");
        sound.unlock();
      } catch (e) {
        setError(errMsg(e, "Couldn't start the game. Please try again."));
      } finally {
        setBusy(false);
      }
    },
    [applyView, sound],
  );

  const afterPlace = useCallback(
    (r: HeistPlaceResponse, before: HeistView, slot: number, tile: string) => {
      const reveal = (fn: () => void, ms = 750) => window.setTimeout(fn, ms);
      if (r.event === "correct" && r.view) {
        sound.correct();
        emit("correct", { slot });
        applyView(r.view);
        return;
      }
      // The door's clock had already run out when the tile arrived (server-side expiry).
      if ((r.event as string) === "timeout" && r.view) {
        sound.growl();
        emit("timeout", { text: "Time's up! Door reset" });
        applyView(r.view);
        return;
      }
      if (r.event === "wrong" && r.view) {
        sound.wrong();
        emit("wrong", { slot, text: `-${config?.rules.wrongTilePenaltySec ?? 0}s` });
        applyView(r.view);
        return;
      }
      if (r.event === "caught" && r.end) {
        if (r.caughtReason !== "timeouts") sound.wrong();
        sound.caught();
        emit("caught", { text: r.caughtReason === "timeouts" ? "Out of time!" : "Wrong again!" });
        reveal(() => finish(r.end!), 1200);
        return;
      }
      // door solved / room cleared / escaped: show the last tile locking in, then move on.
      const shown: HeistView = {
        ...before,
        slots: before.slots.map((s, i) => (i === slot ? tile : s)),
        doors: before.doors.map((d) => (d.index === (r.solvedDoor ?? before.currentDoor) ? { ...d, state: "solved" as const } : d)),
      };
      setView(shown);
      sound.correct();
      window.setTimeout(() => sound.doorOpen(), 120);
      emit("door", { door: r.solvedDoor ?? before.currentDoor, text: r.scoreDelta ? `+${r.scoreDelta}` : undefined });
      if ((r.streak ?? 0) >= 2) window.setTimeout(() => sound.streak(), 450);
      if (r.event === "escaped" && r.end) {
        reveal(() => {
          emit("escaped");
          finish(r.end!);
        }, 1100);
        return;
      }
      if (r.roomCleared) {
        const rc = r.roomCleared;
        window.setTimeout(() => {
          sound.roomClear();
          emit("room", { text: `+${rc.bonus}` });
          setRoomBanner({ room: rc.room, bonus: rc.bonus, next: rc.nextRoomName, emoji: rc.nextRoomEmoji });
          window.setTimeout(() => setRoomBanner(null), 2600);
        }, 500);
      }
      reveal(() => r.view && applyView(r.view));
    },
    [applyView, config, emit, finish, sound],
  );

  const place = useCallback(
    async (slot: number, tile: string) => {
      const v = viewRef.current;
      if (!v || busy || phase !== "playing") return;
      sound.drop();
      setPending({ slot, tile });
      setBusy(true);
      setError(null);
      try {
        const r = await placeHeistTile(v.sessionId, slot, tile);
        setPending(null);
        afterPlace(r, v, slot, tile);
        if (r.event === "door_solved" || r.event === "room_cleared" || r.event === "escaped") {
          window.setTimeout(() => setBusy(false), 800);
          return;
        }
      } catch (e) {
        setPending(null);
        setError(errMsg(e, "That didn't go through. Please try again."));
        // The game may have moved on (timeout, resumed elsewhere): ask the server where we are.
        getActiveHeistSession().then((a) => a && applyView(a)).catch(() => undefined);
      }
      setBusy(false);
    },
    [afterPlace, applyView, busy, phase, sound],
  );

  const hint = useCallback(async () => {
    const v = viewRef.current;
    if (!v || busy || v.hintsLeft <= 0) return;
    setBusy(true);
    try {
      const r = await heistHint(v.sessionId);
      sound.hint();
      const next = r.view;
      deadline.current = Date.now() + next.secondsLeft * 1000;
      setView(next);
      setSecondsLeft(next.secondsLeft);
      setHintTile(r.hint);
      emit("hint", { text: `-${config?.rules.hintPenaltySec ?? 0}s` });
    } catch (e) {
      setError(errMsg(e, "No hint available."));
    } finally {
      setBusy(false);
    }
  }, [busy, config, emit, sound]);

  const switchDoor = useCallback(
    async (door: number) => {
      const v = viewRef.current;
      if (!v || busy || !v.canSwitchDoor || door === v.currentDoor || v.doors[door]?.state === "solved") return;
      setBusy(true);
      try {
        const r = await selectHeistDoor(v.sessionId, door);
        sound.pickup();
        applyView(r.view);
      } catch (e) {
        setError(errMsg(e, "Can't switch doors now."));
      } finally {
        setBusy(false);
      }
    },
    [applyView, busy, sound],
  );

  const quit = useCallback(async () => {
    const v = viewRef.current;
    if (!v) return;
    setBusy(true);
    try {
      const r = await quitHeist(v.sessionId);
      finish(r.end);
    } catch (e) {
      setError(errMsg(e, "Couldn't leave the game."));
    } finally {
      setBusy(false);
    }
  }, [finish]);

  const backToMenu = useCallback(() => {
    setEnd(null);
    setView(null);
    setPhase("menu");
  }, []);

  /** Tiles still in the bank (placed ones are hidden), in the server's stable order. */
  const bank = useMemo(() => {
    if (!view) return [];
    const used = new Map<string, number>();
    for (const s of view.slots) if (s) used.set(s, (used.get(s) ?? 0) + 1);
    if (pending) used.set(pending.tile, (used.get(pending.tile) ?? 0) + 1);
    return view.tiles.filter((t) => {
      const n = used.get(t) ?? 0;
      if (n > 0) {
        used.set(t, n - 1);
        return false;
      }
      return true;
    });
  }, [view, pending]);

  return {
    phase, view, end, busy, pending, hintTile, secondsLeft, error, fx, roomBanner, bank,
    start, place, hint, switchDoor, quit, backToMenu, clearError: () => setError(null),
  };
}
