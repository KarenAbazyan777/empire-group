import { BOARD, type Move } from "@empire/game";
import { useEffect, useState } from "react";
import { useGameStore } from "@/store/game-store";
import type { MovingPiece } from "./pieces";

const DICE_TIME = 1400;
const STEP_TIME = 210;
const CARD_TIME = 2200;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The tiles a piece touches on its way. */
function getPath({ from, to, direction }: Move): number[] {
  if (direction === "jump") return [to];
  const step = direction === "forward" ? 1 : -1;
  const path: number[] = [];
  for (let tile = from; tile !== to; ) {
    tile = (tile + step + BOARD.length) % BOARD.length;
    path.push(tile);
  }
  return path;
}

/** Plays a roll: the dice, then every movement, then the result. */
export function useRollAnimation() {
  const roll = useGameStore((store) => store.roll);
  const finishRoll = useGameStore((store) => store.finishRoll);
  const [moving, setMoving] = useState<MovingPiece | null>(null);
  const [showsCard, setShowsCard] = useState(false);

  useEffect(() => {
    if (!roll) return;
    let isCancelled = false;

    async function play({ next }: NonNullable<typeof roll>) {
      const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!isReduced) await wait(DICE_TIME);
      for (const [i, move] of next.moves.entries()) {
        // After the first movement, only a card can move the piece again.
        if (i > 0 && next.lastCard && !isCancelled) {
          setShowsCard(true);
          await wait(CARD_TIME);
        }
        for (const tile of isReduced ? [move.to] : getPath(move)) {
          if (isCancelled) return;
          setMoving({ player: move.player, tile });
          await wait(STEP_TIME);
        }
      }
      if (isCancelled) return;
      finishRoll();
      setMoving(null);
      setShowsCard(false);
    }

    void play(roll);
    return () => {
      isCancelled = true;
      setMoving(null);
      setShowsCard(false);
    };
  }, [roll, finishRoll]);

  return { roll, moving, showsCard };
}
