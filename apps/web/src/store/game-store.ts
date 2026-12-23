import {
  GameError,
  applyAction,
  createGame,
  rollDice,
  type Action,
  type Dice,
  type ErrorCode,
  type GameState,
} from "@empire/game";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** A roll that is being shown. `game` stays as before the roll until it ends. */
export type Roll = { dice: Dice; next: GameState };

type GameStore = {
  game: GameState | null;
  roll: Roll | null;
  error: ErrorCode | null;
  start: (names: string[]) => void;
  /** Returns whether the action was allowed. */
  act: (action: Action) => boolean;
  startRoll: () => void;
  finishRoll: () => void;
  quit: () => void;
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
        start: (names) => set({ game: createGame(names), roll: null, error: null }),
        act: (action) => {
          const next = apply(action);
          if (next) set({ game: next, error: null });
          return next !== null;
        },
        startRoll: () => {
          const dice = rollDice();
          const next = apply({ type: "roll", dice });
          if (next) set({ roll: { dice, next }, error: null });
        },
        finishRoll: () => {
          const { roll } = get();
          if (roll) set({ game: roll.next, roll: null });
        },
        quit: () => set({ game: null, roll: null, error: null }),
      };
    },
    {
      name: "empire-group-game",
      version: 2,
      // Saved right away, so that reloading the page cannot undo a bad roll.
      partialize: ({ game, roll }) => ({ game: roll?.next ?? game }),
      // Games saved by older versions have another shape.
      migrate: () => ({ game: null }),
      // The server does not know the saved game, so it is loaded in the browser.
      skipHydration: true,
    },
  ),
);
