import { describe, expect, it } from "vitest";
import { applyAction, createGame, leaveGame } from "./engine";
import { simulateAbsentPlayers } from "./simulation";
import type { GameState } from "./state";

const newGame = (count: number): GameState => ({
  ...createGame(["A", "B", "C"].slice(0, count)),
  current: 0,
});

describe("leaveGame", () => {
  it("lets the last player win", () => {
    const state = leaveGame(newGame(2), 0);
    expect(state.phase).toBe("over");
    expect(state.current).toBe(1);
  });

  it("passes the turn on and auctions the cities", () => {
    const bought = applyAction(applyAction(newGame(3), { type: "roll", dice: [1, 2] }), { type: "buy" });
    const state = leaveGame(bought, 0);
    expect(state.current).toBe(1);
    expect(state.holdings[3]).toBeUndefined();
    expect(state.auction).toMatchObject({ tile: 3, active: [2, 1] });
  });

  it("starts an auction again without its highest bidder", () => {
    let state = applyAction(newGame(3), { type: "roll", dice: [1, 2] });
    state = applyAction(state, { type: "declineBuy" });
    state = applyAction(state, { type: "bid", amount: 50 });
    state = leaveGame(state, 1);
    expect(state.auction).toMatchObject({ bid: 0, bidder: null });
    expect(state.auction?.active).not.toContain(1);
  });

  it("does not change the given state", () => {
    const state = newGame(3);
    const copy = structuredClone(state);
    leaveGame(state, 1);
    expect(state).toEqual(copy);
  });
});

it("games with absent players never get stuck or break the rules", () => {
  expect(simulateAbsentPlayers(1, 25)).toBeGreaterThan(0);
}, 30_000);
