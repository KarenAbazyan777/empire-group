import { getActor, getBotAction } from "@empire/game";
import { useEffect } from "react";
import { useGameStore } from "@/store/game-store";

/** Milliseconds, so that people can follow what the computer does. */
const THINK_TIME = 900;
/** Nobody is left to follow every step. */
const FAST_TIME = 250;

/** Plays for the computer players of the game on this device. */
export function useBots() {
  const { game, roll, online, bots, act, startRoll } = useGameStore();

  useEffect(() => {
    if (!game || roll || online || game.phase === "over" || !bots.includes(getActor(game))) return;
    const isWatched = game.players.some((player, id) => !player.isBankrupt && !bots.includes(id));
    const timer = setTimeout(
      () => {
        const action = getBotAction(game);
        if (action.type === "roll") startRoll();
        else act(action);
      },
      isWatched ? THINK_TIME : FAST_TIME,
    );
    return () => clearTimeout(timer);
  }, [game, roll, online, bots, act, startRoll]);
}
