import { getActor, getOwnedTiles, whyNotMortgage, whyNotSellBuilding } from "./rules";
import type { Action, Dice, GameState } from "./state";

/** The most careful move, for a player who does not answer in time. */
export function getIdleAction(state: GameState, dice: Dice): Action {
  if (state.trade) return { type: "answerTrade", accept: false };

  if (state.debts.length > 0) {
    const actor = getActor(state);
    const tiles = getOwnedTiles(state, actor);
    const toSell = tiles.find((tile) => !whyNotSellBuilding(state, actor, tile));
    if (toSell !== undefined) return { type: "sellBuilding", tile: toSell };
    const toMortgage = tiles.find((tile) => !whyNotMortgage(state, actor, tile));
    if (toMortgage !== undefined) return { type: "mortgage", tile: toMortgage };
    return { type: "declareBankruptcy" };
  }

  if (state.auction) return { type: "passBid" };
  if (state.phase === "buy") return { type: "declineBuy" };
  if (state.phase === "end") return { type: "endTurn" };
  return { type: "roll", dice };
}
