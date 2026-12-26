import {
  GameError,
  applyAction,
  createGame,
  getActor,
  rollDice,
  type Action,
  type Dice,
  type ErrorCode,
  type GameState,
} from "@empire/game";
import type { OnlineAction, OnlineErrorCode } from "@empire/protocol";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** A roll that is being shown. `game` stays as before the roll until it ends. */
export type Roll = { dice: Dice; next: GameState };

/** In an online game the server decides, and this browser plays one seat. */
type Online = { seat: number; send: (action: OnlineAction) => void };

type News = { game: GameState | null; roll: Dice | null };

/** With more news than this waiting, the animations are skipped. */
const MAX_WAITING = 4;

type GameStore = {
  game: GameState | null;
  roll: Roll | null;
  error: ErrorCode | OnlineErrorCode | null;
  online: Online | null;
  /** The game on this device, set aside during an online game. */
  localGame: GameState | null;
  /** The seats that the computer plays in the game on this device. */
  bots: number[];
  /** News from the server that came during an animation. */
  waiting: News[];
  start: (names: string[], bots: number[]) => void;
  /** Returns whether the action was allowed. */
  act: (action: Action) => boolean;
  startRoll: () => void;
  finishRoll: () => void;
  quit: () => void;
  setError: (error: GameStore["error"]) => void;
  goOnline: (online: Online) => void;
  receive: (news: News) => void;
  goOffline: () => void;
};

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      function apply(action: Action): GameState | null {
        const { game, roll } = get();
        if (!game || roll) return null;
        try {
          return applyAction(game, action);
        } catch (error) {
          if (!(error instanceof GameError)) throw error;
          set({ error: error.code });
          return null;
        }
      }

      return {
        game: null,
        roll: null,
        error: null,
        online: null,
        localGame: null,
        bots: [],
        waiting: [],
        start: (names, bots) => set({ game: createGame(names), bots, roll: null, error: null }),
        act: (action) => {
          const { online } = get();
          const next = apply(action);
          if (!next) return false;
          // The server applies it too, and its answer is the one that counts.
          if (online) online.send(action);
          else set({ game: next, error: null });
          return true;
        },
        startRoll: () => {
          const { online, roll } = get();
          if (online) {
            if (!roll) online.send({ type: "roll" });
            return;
          }
          const dice = rollDice();
          const next = apply({ type: "roll", dice });
          if (next) set({ roll: { dice, next }, error: null });
        },
        finishRoll: () => {
          const { roll, waiting } = get();
          if (!roll) return;
          set({ game: roll.next, roll: null, waiting: [] });
          for (const news of waiting) get().receive(news);
        },
        quit: () => set({ game: null, roll: null, error: null }),
        setError: (error) => set({ error }),
        goOnline: (online) =>
          set((store) => ({
            online,
            // Also called when the seat changes, and then the game is kept.
            ...(!store.online && {
              localGame: store.roll?.next ?? store.game,
              game: null,
              roll: null,
              error: null,
              waiting: [],
            }),
          })),
        receive: (news) => {
          const { game, roll, waiting } = get();
          // Nobody watches a hidden tab, and timers are slow there.
          const isBehind = document.hidden || waiting.length >= MAX_WAITING;
          if (roll && !isBehind) set({ waiting: [...waiting, news] });
          else if (news.roll && news.game && game && !isBehind)
            set({ roll: { dice: news.roll, next: news.game }, error: null });
          else set({ game: news.game, roll: null, waiting: [], error: null });
        },
        goOffline: () =>
          set(({ localGame }) => ({
            game: localGame,
            localGame: null,
            online: null,
            roll: null,
            waiting: [],
            error: null,
          })),
      };
    },
    {
      name: "empire-group-game",
      version: 2,
      // Saved right away, so that reloading the page cannot undo a bad roll.
      partialize: ({ game, roll, online, localGame, bots }) => ({
        bots,
        game: online ? localGame : (roll?.next ?? game),
      }),
      // Games saved by older versions have another shape.
      migrate: () => ({ game: null, bots: [] }),
      // The server does not know the saved game, so it is loaded in the browser.
      skipHydration: true,
    },
  ),
);

/** Whether the person at this screen has to act now. */
export function useCanAct() {
  return useGameStore(({ game, online, bots }) => {
    if (!game) return false;
    const actor = getActor(game);
    return online ? online.seat === actor : !bots.includes(actor);
  });
}
