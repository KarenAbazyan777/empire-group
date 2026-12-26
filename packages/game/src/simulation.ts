import { applyAction, createGame, leaveGame, rollDice } from "./engine";
import { GameError } from "./errors";
import { getBotAction } from "./bot";
import { getIdleAction } from "./idle";
import { HOTEL_LIMIT, HOUSE_LIMIT, countBuildings, getActor, getOwnedTiles, whyNotBuild, whyNotMortgage, whyNotSellBuilding, whyNotUnmortgage } from "./rules";
import type { Action, GameState } from "./state";

/** A small seeded generator, so that a failing game can be repeated. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WHY_NOT = {
  build: whyNotBuild,
  sellBuilding: whyNotSellBuilding,
  mortgage: whyNotMortgage,
  unmortgage: whyNotUnmortgage,
};

/** Everything the acting player might try. Not all of it is allowed. */
function candidates(state: GameState, random: () => number): Action[] {
  if (state.trade) return [{ type: "answerTrade", accept: random() < 0.5 }];
  const actor = getActor(state);
  const tiles = getOwnedTiles(state, actor);
  const on = (type: keyof typeof WHY_NOT) =>
    tiles
      .filter((tile) => WHY_NOT[type](state, actor, tile) === null)
      .map((tile): Action => ({ type, tile }));

  if (state.debts.length > 0)
    return [{ type: "declareBankruptcy" }, ...on("sellBuilding"), ...on("mortgage")];
  if (state.auction) {
    const bid: Action = { type: "bid", amount: state.auction.bid + 1 + Math.floor(random() * 50) };
    return random() < 0.6 ? [bid, { type: "passBid" }] : [{ type: "passBid" }];
  }

  const optional: Action[] = [];
  if (random() < 0.5) optional.push(...on("build"));
  if (random() < 0.1) optional.push(...on("unmortgage"));
  if (random() < 0.05) optional.push(...on("mortgage"), ...on("sellBuilding"));
  if (random() < 0.2) {
    const to = Math.floor(random() * state.players.length);
    const pick = (list: number[]) => list.filter(() => random() < 0.3);
    optional.push({
      type: "proposeTrade",
      to,
      give: { cash: Math.floor(random() * 100), tiles: pick(tiles), jailCards: 0 },
      take: { cash: 0, tiles: pick(getOwnedTiles(state, to)), jailCards: 0 },
    });
  }
  const required: Action[] = [
    ...(random() < 0.8 ? [{ type: "buy" } as const] : []),
    { type: "declineBuy" },
    { type: "useJailCard" },
    { type: "roll", dice: rollDice(random) },
    { type: "endTurn" },
  ];
  return [...optional, ...required];
}

function step(state: GameState, random: () => number): GameState {
  for (const action of candidates(state, random)) {
    try {
      return applyAction(state, action);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
    }
  }
  throw new Error(`Stuck: ${JSON.stringify({ ...state, log: state.log.slice(-5) })}`);
}

function checkInvariants(state: GameState) {
  for (const player of state.players) {
    if (!Number.isInteger(player.cash) || player.cash < 0) throw new Error("Wrong cash");
    if (player.position < 0 || player.position > 39) throw new Error("Wrong position");
  }
  for (const { owner, houses, isMortgaged } of Object.values(state.holdings)) {
    if (state.players[owner]!.isBankrupt) throw new Error("A bankrupt player owns a tile");
    if (houses < 0 || houses > 5 || (houses > 0 && isMortgaged)) throw new Error("Wrong houses");
  }
  const { houses, hotels } = countBuildings(state);
  if (houses > HOUSE_LIMIT || hotels > HOTEL_LIMIT) throw new Error("Too many buildings");
  const held = state.players.flatMap((p) => p.jailCards).length;
  if (state.decks.fortune.length + state.decks.treasury.length + held !== 32)
    throw new Error("Cards were lost");
}

/** Plays random games with these seeds and returns how many had a winner. */
export function simulateGames(firstSeed: number, count: number): number {
  let finished = 0;
  for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const random = seeded(seed);
    const names = Array.from({ length: 2 + (seed % 7) }, (_, i) => `P${i}`);
    let state = createGame(names, random);
    for (let i = 0; i < 3000 && state.phase !== "over"; i++) {
      state = step(state, random);
      checkInvariants(state);
    }
    if (state.phase === "over") finished++;
  }
  return finished;
}

/**
 * Like an online game: some players do not answer and some walk away. Returns
 * how many games had a winner.
 */
export function simulateAbsentPlayers(firstSeed: number, count: number): number {
  let finished = 0;
  for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const random = seeded(seed);
    const names = Array.from({ length: 2 + (seed % 7) }, (_, i) => `P${i}`);
    let state = createGame(names, random);
    for (let i = 0; i < 1500 && state.phase !== "over"; i++) {
      const id = Math.floor(random() * names.length);
      if (random() < 0.004 && !state.players[id]!.isBankrupt) state = leaveGame(state, id);
      else if (random() < 0.3) state = applyAction(state, getIdleAction(state, rollDice(random)));
      else state = step(state, random);
      checkInvariants(state);
    }
    if (state.phase === "over") finished++;
  }
  return finished;
}

/** Only computer players. Returns how many games had a winner. */
export function simulateBots(firstSeed: number, count: number): number {
  let finished = 0;
  for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const random = seeded(seed);
    const names = Array.from({ length: 2 + (seed % 7) }, (_, i) => `P${i}`);
    let state = createGame(names, random);
    for (let i = 0; i < 3000 && state.phase !== "over"; i++) {
      const action = getBotAction(state);
      state = applyAction(state, action.type === "roll" ? { type: "roll", dice: rollDice(random) } : action);
      checkInvariants(state);
    }
    if (state.phase === "over") finished++;
  }
  return finished;
}
