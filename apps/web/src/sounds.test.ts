import { applyAction, createGame } from "@empire/game";
import { describe, expect, it } from "vitest";
import { getSounds } from "./sounds";

describe("getSounds", () => {
  const start = createGame(["Anna", "David"]);
  const landed = applyAction(start, { type: "roll", dice: [1, 2] });

  it("plays only what the last action did", () => {
    expect(getSounds(landed, applyAction(landed, { type: "buy" }))).toEqual(["buy"]);
  });

  it("plays the hammer for an auction and a note for every bid", () => {
    const auction = applyAction(landed, { type: "declineBuy" });
    expect(getSounds(landed, auction)).toEqual(["auction"]);
    expect(getSounds(auction, applyAction(auction, { type: "bid", amount: 10 }))).toEqual(["bid"]);
  });

  it("announces the next player", () => {
    const bought = applyAction(landed, { type: "buy" });
    expect(getSounds(bought, applyAction(bought, { type: "endTurn" }))).toEqual(["turn"]);
  });
});
