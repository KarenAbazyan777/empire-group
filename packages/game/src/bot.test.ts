import { describe, expect, it } from "vitest";
import { getBotAction } from "./bot";
import { createGame } from "./engine";
import { simulateBots } from "./simulation";
import type { GameState, Holding } from "./state";

const own = (owner: number, extra: Partial<Holding> = {}): Holding => ({
  owner,
  houses: 0,
  isMortgaged: false,
  ...extra,
});

/** Player 0 is the computer and starts. */
function newGame(change: Partial<GameState> = {}): GameState {
  return { ...createGame(["Bot", "Ann", "Bob"], () => 0), ...change };
}

function withCash(state: GameState, ...cash: number[]): GameState {
  return { ...state, players: state.players.map((player, i) => ({ ...player, cash: cash[i] ?? player.cash })) };
}

describe("the computer player", () => {
  it("finishes every game against itself", () => {
    expect(simulateBots(1, 14)).toBe(14);
  }, 30_000);

  it("builds when it owns a whole colour, but keeps some cash", () => {
    const state = newGame({ holdings: { 1: own(0), 3: own(0) } });
    expect(getBotAction(state).type).toBe("build");
    expect(getBotAction(withCash(state, 120))).toEqual({ type: "roll" });
  });

  it("does not sell the last city of a colour cheaply", () => {
    const holdings = { 16: own(1), 18: own(1), 19: own(0) };
    const offer = (cash: number) =>
      newGame({
        holdings,
        current: 1,
        trade: {
          from: 1,
          to: 0,
          give: { cash, tiles: [], jailCards: 0 },
          take: { cash: 0, tiles: [19], jailCards: 0 },
        },
      });
    expect(getBotAction(offer(250))).toEqual({ type: "answerTrade", accept: false });
    expect(getBotAction(offer(900))).toEqual({ type: "answerTrade", accept: true });
  });

  it("asks for the last city of a colour once, and not again after a refusal", () => {
    const state = newGame({ phase: "end", holdings: { 16: own(0), 18: own(0), 19: own(1) } });
    expect(getBotAction(state)).toMatchObject({ type: "proposeTrade", to: 1, take: { tiles: [19] } });
    const refused = { type: "answeredTrade", player: 1, from: 0, isAccepted: false } as const;
    expect(getBotAction({ ...state, log: [refused] })).toEqual({ type: "endTurn" });
  });

  it("gives up a single tile before the houses of a colour", () => {
    const state = newGame({
      holdings: { 1: own(0, { houses: 1 }), 3: own(0, { houses: 1 }), 5: own(0) },
      debts: [{ debtor: 0, creditor: 1, amount: 90, reason: { type: "rent", tile: 39 } }],
    });
    expect(getBotAction(withCash(state, 10))).toEqual({ type: "mortgage", tile: 5 });
  });

  it("does not look at the next cards", () => {
    const state = newGame({ holdings: { 1: own(0), 5: own(1) } });
    const hidden = { ...state, decks: { fortune: [], treasury: [] } };
    expect(getBotAction(hidden)).toEqual(getBotAction(state));
  });
});
