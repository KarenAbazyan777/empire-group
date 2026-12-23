import { describe, expect, it } from "vitest";
import { CARDS } from "./cards";
import { applyAction, createGame } from "./engine";
import { getActor, getRent } from "./rules";
import type { Action, GameState, Holding } from "./state";
import type { Deck } from "./types";

/** A game where player 0 starts and nobody has moved yet. */
function newGame(playerCount = 3): GameState {
  return createGame(["Ann", "Bob", "Cat", "Dan"].slice(0, playerCount), () => 0);
}

function own(owner: number, extra: Partial<Holding> = {}): Holding {
  return { owner, houses: 0, isMortgaged: false, ...extra };
}

function play(state: GameState, ...actions: Action[]) {
  return actions.reduce(applyAction, state);
}

/** Puts the card with this effect on top of the deck. */
function stack(state: GameState, deck: Deck, id: string) {
  const index = CARDS[deck].findIndex((card) => card.id === id);
  expect(index).toBeGreaterThanOrEqual(0);
  state.decks[deck] = [index, ...state.decks[deck].filter((i) => i !== index)];
}

const nothing = { cash: 0, tiles: [], jailCards: 0 };

describe("moving", () => {
  it("never changes the given state", () => {
    const game = newGame();
    const copy = structuredClone(game);
    applyAction(game, { type: "roll", dice: [1, 2] });
    expect(game).toEqual(copy);
  });

  it("pays $200 for passing Start", () => {
    const game = newGame();
    game.players[0]!.position = 38;
    const next = play(game, { type: "roll", dice: [1, 4] });
    expect(next.players[0]).toMatchObject({ position: 3, cash: 1700 });
  });

  it("gives another roll after a double", () => {
    const next = play(newGame(), { type: "roll", dice: [3, 3] }, { type: "buy" });
    expect(next).toMatchObject({ phase: "roll", current: 0 });
  });

  it("sends the player to jail after three doubles in a row", () => {
    const next = play(
      newGame(),
      { type: "roll", dice: [5, 5] },
      { type: "roll", dice: [5, 5] },
      { type: "roll", dice: [1, 1] },
    );
    expect(next.players[0]).toMatchObject({ position: 10, jailTurns: 0, cash: 1500 });
    expect(next.phase).toBe("end");
  });

  it("lists every movement of a roll for the animation", () => {
    const game = newGame();
    stack(game, "fortune", "forgotPassport");
    const next = play(game, { type: "roll", dice: [3, 4] });
    expect(next.moves).toEqual([
      { player: 0, from: 0, to: 7, direction: "forward" },
      { player: 0, from: 7, to: 4, direction: "back" },
    ]);
    expect(play(next, { type: "endTurn" }).moves).toEqual([]);
  });

  it("does not allow ending the turn before rolling", () => {
    expect(() => play(newGame(), { type: "endTurn" })).toThrow();
  });
});

describe("rent", () => {
  it("is paid to the owner", () => {
    const game = newGame();
    game.holdings[9] = own(1);
    const next = play(game, { type: "roll", dice: [4, 5] });
    expect(next.players.map((p) => p.cash)).toEqual([1492, 1508, 1500]);
  });

  it("is not paid for a mortgaged tile", () => {
    const game = newGame();
    game.holdings[9] = own(1, { isMortgaged: true });
    expect(play(game, { type: "roll", dice: [4, 5] }).players[0]!.cash).toBe(1500);
  });

  it("doubles for a full group without buildings", () => {
    const game = newGame();
    game.holdings = { 1: own(0), 3: own(0) };
    expect(getRent(game, 3, 7)).toBe(8);
    game.holdings[3]!.houses = 1;
    expect(getRent(game, 3, 7)).toBe(20);
    expect(getRent(game, 1, 7)).toBe(4);
  });

  it("depends on the number of airports and utilities", () => {
    const game = newGame();
    game.holdings = { 5: own(0), 12: own(0) };
    expect(getRent(game, 5, 7)).toBe(25);
    expect(getRent(game, 12, 7)).toBe(28);
    game.holdings = { 5: own(0), 15: own(0), 25: own(0), 35: own(0), 12: own(0), 28: own(0) };
    expect(getRent(game, 5, 7)).toBe(200);
    expect(getRent(game, 12, 7)).toBe(70);
  });
});

describe("auction", () => {
  it("starts when a tile is not bought and goes to the highest bidder", () => {
    const game = play(newGame(), { type: "roll", dice: [4, 5] }, { type: "declineBuy" });
    expect(getActor(game)).toBe(1);
    const next = play(
      game,
      { type: "bid", amount: 10 },
      { type: "bid", amount: 30 },
      { type: "passBid" },
      { type: "passBid" },
    );
    expect(next.auction).toBeNull();
    expect(next.holdings[9]).toMatchObject({ owner: 2 });
    expect(next.players[2]!.cash).toBe(1470);
    expect(next.phase).toBe("end");
  });

  it("leaves the tile with the bank when everybody passes", () => {
    const pass: Action = { type: "passBid" };
    const next = play(newGame(), { type: "roll", dice: [4, 5] }, { type: "declineBuy" }, pass, pass, pass);
    expect(next.auction).toBeNull();
    expect(next.holdings[9]).toBeUndefined();
  });

  it("rejects low and unaffordable bids", () => {
    const game = play(newGame(), { type: "roll", dice: [4, 5] }, { type: "declineBuy" });
    expect(() => play(game, { type: "bid", amount: 0 })).toThrow();
    expect(() => play(game, { type: "bid", amount: 1501 })).toThrow();
  });
});

describe("buildings and mortgages", () => {
  function withGroup() {
    const game = newGame();
    game.holdings = { 1: own(0), 3: own(0) };
    return game;
  }

  it("must be built and sold evenly", () => {
    const one = play(withGroup(), { type: "build", tile: 1 });
    expect(one.players[0]!.cash).toBe(1450);
    expect(() => play(one, { type: "build", tile: 1 })).toThrow("buildEvenly");
    const two = play(one, { type: "build", tile: 3 }, { type: "build", tile: 1 });
    expect(() => play(two, { type: "sellBuilding", tile: 3 })).toThrow("sellEvenly");
    expect(play(two, { type: "sellBuilding", tile: 1 }).players[0]!.cash).toBe(1375);
  });

  it("need the whole group", () => {
    const game = withGroup();
    game.holdings[3] = own(1);
    expect(() => play(game, { type: "build", tile: 1 })).toThrow("needWholeGroup");
  });

  it("stop at 32 houses", () => {
    const game = withGroup();
    for (const tile of [6, 8, 9, 11, 13, 14, 16, 18]) game.holdings[tile] = own(1, { houses: 4 });
    expect(() => play(game, { type: "build", tile: 1 })).toThrow("noBuildingsLeft");
  });

  it("sells the whole group when the bank has no houses to replace a hotel", () => {
    const game = withGroup();
    game.holdings[1]!.houses = 5;
    game.holdings[3]!.houses = 5;
    for (const tile of [6, 8, 9, 11, 13, 14, 16, 18]) game.holdings[tile] = own(1, { houses: 4 });
    const next = play(game, { type: "sellBuilding", tile: 1 });
    expect(next.players[0]!.cash).toBe(1750);
    expect(next.holdings[3]!.houses).toBe(0);
  });

  it("pays half the price for a mortgage and costs 10% more to pay off", () => {
    const mortgaged = play(withGroup(), { type: "mortgage", tile: 1 });
    expect(mortgaged.players[0]!.cash).toBe(1530);
    expect(() => play(mortgaged, { type: "build", tile: 3 })).toThrow("groupIsMortgaged");
    expect(play(mortgaged, { type: "unmortgage", tile: 1 }).players[0]!.cash).toBe(1497);
  });
});

describe("jail", () => {
  function inJail(jailTurns = 0) {
    const game = newGame();
    Object.assign(game.players[0]!, { position: 10, jailTurns });
    return game;
  }

  it("is left with a double, without another roll", () => {
    const next = play(inJail(), { type: "roll", dice: [2, 2] }, { type: "buy" });
    expect(next.players[0]).toMatchObject({ position: 14, jailTurns: null });
    expect(next.phase).toBe("end");
  });

  it("costs $50 after the third failed roll", () => {
    const stays = play(inJail(1), { type: "roll", dice: [1, 2] });
    expect(stays.players[0]).toMatchObject({ position: 10, jailTurns: 2, cash: 1500 });
    const leaves = play(inJail(2), { type: "roll", dice: [1, 2] });
    expect(leaves.players[0]).toMatchObject({ position: 13, jailTurns: null, cash: 1450 });
  });

  it("can be left with bail or a card", () => {
    expect(play(inJail(), { type: "payBail" })).toMatchObject({ phase: "roll" });
    const game = inJail();
    game.players[0]!.jailCards = ["fortune"];
    game.decks.fortune = game.decks.fortune.filter((i) => i !== 9);
    const next = play(game, { type: "useJailCard" });
    expect(next.players[0]).toMatchObject({ jailTurns: null, cash: 1500, jailCards: [] });
    expect(next.decks.fortune.at(-1)).toBe(9);
  });
});

describe("cards", () => {
  function draw(id: string, setup?: (game: GameState) => void) {
    const game = newGame();
    stack(game, "fortune", id);
    setup?.(game);
    return play(game, { type: "roll", dice: [3, 4] });
  }

  it("collect double rent at the nearest airport", () => {
    const next = draw("lastCall", (game) => void (game.holdings[15] = own(1)));
    expect(next.players[0]).toMatchObject({ position: 15, cash: 1450 });
  });

  it("charge 10 times the roll at the nearest utility", () => {
    const next = draw("inspection", (game) => void (game.holdings[12] = own(1)));
    expect(next.players[0]).toMatchObject({ position: 12, cash: 1430 });
  });

  it("apply the tile after moving back", () => {
    expect(draw("forgotPassport").players[0]).toMatchObject({ position: 4, cash: 1300 });
  });

  it("pay every other player", () => {
    expect(draw("investorsDinner").players.map((p) => p.cash)).toEqual([1400, 1550, 1550]);
  });

  it("keep the jail card out of the deck", () => {
    const next = draw("fortuneJailCard");
    expect(next.players[0]!.jailCards).toEqual(["fortune"]);
    expect(next.decks.fortune).toHaveLength(15);
  });
});

describe("trade", () => {
  it("swaps tiles and cash after the other player accepts", () => {
    const game = newGame();
    game.holdings = { 1: own(0), 5: own(1, { isMortgaged: true }) };
    const offer = play(game, {
      type: "proposeTrade",
      to: 1,
      give: { cash: 100, tiles: [1], jailCards: 0 },
      take: { cash: 0, tiles: [5], jailCards: 0 },
    });
    expect(getActor(offer)).toBe(1);
    expect(() => play(offer, { type: "roll", dice: [1, 2] })).toThrow("answerTradeFirst");

    const next = play(offer, { type: "answerTrade", accept: true });
    expect(next.holdings[1]!.owner).toBe(1);
    expect(next.holdings[5]!.owner).toBe(0);
    // $100 in the trade and $10 interest for the mortgaged airport
    expect(next.players.map((p) => p.cash)).toEqual([1390, 1600, 1500]);
    expect(play(offer, { type: "answerTrade", accept: false }).holdings).toEqual(game.holdings);
  });

  it("does not allow tiles from a group with buildings", () => {
    const game = newGame();
    game.holdings = { 1: own(0, { houses: 1 }), 3: own(0) };
    const give = { ...nothing, tiles: [3] };
    expect(() => play(game, { type: "proposeTrade", to: 1, give, take: nothing })).toThrow();
  });
});

describe("bankruptcy", () => {
  /** Player 0 lands on New York with a hotel. */
  function inDebt(playerCount: number) {
    const game = newGame(playerCount);
    game.players[0]!.position = 32;
    game.holdings = { 39: own(1, { houses: 5 }), 37: own(1, { houses: 5 }), 5: own(0) };
    return play(game, { type: "roll", dice: [3, 4] });
  }

  it("waits until the debtor raises the money", () => {
    const game = inDebt(3);
    game.players[0]!.cash = 1950;
    expect(getActor(game)).toBe(0);
    expect(() => play(game, { type: "endTurn" })).toThrow("payDebtFirst");
    expect(() => play(game, { type: "declareBankruptcy" })).toThrow("canStillPay");
    const next = play(game, { type: "mortgage", tile: 5 });
    expect(next.debts).toEqual([]);
    expect(next.players[0]!.cash).toBe(50);
  });

  it("gives everything to the creditor", () => {
    const next = play(inDebt(3), { type: "declareBankruptcy" });
    expect(next.players[0]).toMatchObject({ isBankrupt: true, cash: 0 });
    expect(next.players[1]!.cash).toBe(3000);
    expect(next.holdings[5]!.owner).toBe(1);
    expect(next).toMatchObject({ current: 1, phase: "roll" });
  });

  it("ends the game when one player is left", () => {
    const next = play(inDebt(2), { type: "declareBankruptcy" });
    expect(next).toMatchObject({ phase: "over", current: 1 });
  });

  it("puts the tiles up for auction when the debt is to the bank", () => {
    const game = newGame();
    game.players[0]!.cash = 10;
    game.holdings[1] = own(0, { isMortgaged: true });
    const next = play(game, { type: "roll", dice: [1, 3] }, { type: "declareBankruptcy" });
    expect(next.auction).toMatchObject({ tile: 1, active: [2, 1] });
    expect(next.holdings).toEqual({});
  });
});
