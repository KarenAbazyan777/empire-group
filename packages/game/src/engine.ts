import { BOARD } from "./board";
import { CARDS, type CardEffect } from "./cards";
import { GameError, type ErrorCode } from "./errors";
import {
  BAIL,
  HOTEL,
  HOUSE_LIMIT,
  JAIL_POSITION,
  START_BONUS,
  START_CASH,
  countBuildings,
  getActor,
  getGroupTiles,
  getLiquidationValue,
  getOwnable,
  getOwnedTiles,
  getRent,
  getTile,
  isOwnable,
  mortgageInterest,
  mortgageValue,
  whyNotBuild,
  whyNotMortgage,
  whyNotSellBuilding,
  whyNotTrade,
  whyNotUnmortgage,
} from "./rules";
import type {
  Action,
  DebtReason,
  Dice,
  GameState,
  LogEvent,
  Move,
  Player,
  PlayerId,
  TradeSide,
} from "./state";
import type { Deck, PropertyTile } from "./types";

const LOG_LIMIT = 100;

function assert(condition: unknown, code: ErrorCode): asserts condition {
  if (!condition) throw new GameError(code);
}

function assertAllowed(reason: ErrorCode | null) {
  if (reason) throw new GameError(reason);
}

// ---------- Setup ----------

function shuffle(length: number, random: () => number): number[] {
  const items = Array.from({ length }, (_, i) => i);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export function createGame(names: string[], random: () => number = Math.random): GameState {
  assert(names.length >= 2 && names.length <= 8, "wrongPlayerCount");
  const current = Math.floor(random() * names.length);
  return {
    players: names.map((name) => ({
      name,
      cash: START_CASH,
      position: 0,
      jailTurns: null,
      jailCards: [],
      isBankrupt: false,
    })),
    current,
    phase: "roll",
    holdings: {},
    decks: {
      fortune: shuffle(CARDS.fortune.length, random),
      treasury: shuffle(CARDS.treasury.length, random),
    },
    dice: null,
    doublesInRow: 0,
    rollsAgain: false,
    lastCard: null,
    trade: null,
    debts: [],
    auction: null,
    auctionQueue: [],
    moves: [],
    log: [{ type: "started", player: current }],
  };
}

export function rollDice(random: () => number = Math.random): Dice {
  const die = () => Math.floor(random() * 6) + 1;
  return [die(), die()];
}

// ---------- Helpers. They change the draft made by applyAction. ----------

function getPlayer(state: GameState, id: PlayerId): Player {
  const player = state.players[id];
  assert(player, "wrongPlayer");
  return player;
}

function record(state: GameState, event: LogEvent) {
  state.log = [...state.log, event].slice(-LOG_LIMIT);
}

function alivePlayers(state: GameState): PlayerId[] {
  return state.players.flatMap((player, id) => (player.isBankrupt ? [] : [id]));
}

/** Alive players in turn order, starting after the given one, who comes last. */
function playersAfter(state: GameState, id: PlayerId): PlayerId[] {
  const alive = alivePlayers(state);
  return [...alive.filter((p) => p > id), ...alive.filter((p) => p <= id)];
}

function charge(
  state: GameState,
  debtor: PlayerId,
  creditor: PlayerId | null,
  amount: number,
  reason: DebtReason,
) {
  if (amount > 0) state.debts.push({ debtor, creditor, amount, reason });
}

/** Pays the open debts in order and stops at the first one that cannot be paid. */
function settleDebts(state: GameState) {
  while (state.debts[0]) {
    const { debtor, creditor, amount, reason } = state.debts[0];
    const payer = getPlayer(state, debtor);
    if (payer.cash < amount) return;
    payer.cash -= amount;
    if (creditor !== null) getPlayer(state, creditor).cash += amount;
    record(state, { type: "paid", player: debtor, to: creditor, amount, reason });
    state.debts.shift();
  }
}

function startAuction(state: GameState, tile: number) {
  state.auction = { tile, bid: 0, bidder: null, active: playersAfter(state, state.current) };
  record(state, { type: "auctionStarted", tile });
}

/** Drops players who cannot outbid, and closes the auction when it is decided. */
function updateAuction(state: GameState) {
  const { auction } = state;
  if (!auction) return;
  const { bidder, bid, tile } = auction;
  auction.active = auction.active.filter(
    (id) => id === bidder || getPlayer(state, id).cash > bid,
  );
  if (auction.active.some((id) => id !== bidder)) return;

  state.auction = null;
  if (bidder === null) {
    record(state, { type: "auctionFailed", tile });
    return;
  }
  const winner = getPlayer(state, bidder);
  winner.cash -= bid;
  state.holdings[tile] = { owner: bidder, houses: 0, isMortgaged: false };
  record(state, { type: "wonAuction", player: bidder, tile, amount: bid });
}

/** Resolves everything that needs no decision from a player. */
function finishAction(state: GameState) {
  if (state.phase === "over") return;
  settleDebts(state);
  if (state.debts.length > 0) return;
  updateAuction(state);
  while (!state.auction && state.auctionQueue.length > 0) {
    startAuction(state, state.auctionQueue.shift()!);
    updateAuction(state);
  }
}

function startNextTurn(state: GameState) {
  state.current = playersAfter(state, state.current)[0]!;
  state.phase = "roll";
  state.doublesInRow = 0;
  state.rollsAgain = false;
  state.lastCard = null;
}

function movePiece(state: GameState, to: number, direction: Move["direction"]) {
  const player = getPlayer(state, state.current);
  state.moves.push({ player: state.current, from: player.position, to, direction });
  player.position = to;
}

function goToJail(state: GameState) {
  const player = getPlayer(state, state.current);
  movePiece(state, JAIL_POSITION, "jump");
  player.jailTurns = 0;
  state.rollsAgain = false;
  state.phase = "end";
  record(state, { type: "wentToJail", player: state.current });
}

function moveTo(state: GameState, target: number) {
  const player = getPlayer(state, state.current);
  if (target <= player.position) {
    player.cash += START_BONUS;
    record(state, { type: "passedStart", player: state.current });
  }
  movePiece(state, target, "forward");
}

type RentRule = "normal" | "nearestAirport" | "nearestUtility";

/** Applies the tile the current player has just landed on. */
function land(state: GameState, rentRule: RentRule = "normal") {
  const id = state.current;
  const player = getPlayer(state, id);
  const tile = getTile(player.position);
  state.phase = state.rollsAgain ? "roll" : "end";
  record(state, { type: "landed", player: id, tile: player.position });

  if (tile.type === "tax") {
    charge(state, id, null, tile.amount, { type: "tax", tile: player.position });
  } else if (tile.type === "card") {
    drawCard(state, tile.deck);
  } else if (tile.type === "corner") {
    if (tile.corner === "goToJail") goToJail(state);
  } else {
    const holding = state.holdings[player.position];
    if (!holding) {
      state.phase = "buy";
    } else if (holding.owner !== id && !holding.isMortgaged) {
      const total = (state.dice?.[0] ?? 0) + (state.dice?.[1] ?? 0);
      let rent = getRent(state, player.position, total);
      if (rentRule === "nearestAirport") rent *= 2;
      if (rentRule === "nearestUtility") rent = total * 10;
      charge(state, id, holding.owner, rent, { type: "rent", tile: player.position });
    }
  }
}

function drawCard(state: GameState, deck: Deck) {
  const index = state.decks[deck].shift();
  const card = index === undefined ? undefined : CARDS[deck][index];
  assert(index !== undefined && card, "notAllowedNow");
  // The jail card stays with the player until it is used.
  if (card.effect.type !== "jailCard") state.decks[deck].push(index);
  state.lastCard = { deck, card: index };
  record(state, { type: "drewCard", player: state.current, deck, card: index });
  applyCard(state, deck, card.effect);
}

function applyCard(state: GameState, deck: Deck, effect: CardEffect) {
  const id = state.current;
  const player = getPlayer(state, id);

  switch (effect.type) {
    case "cash":
      if (effect.amount > 0) player.cash += effect.amount;
      else charge(state, id, null, -effect.amount, { type: "card" });
      break;
    case "cashPerPlayer":
      for (const other of alivePlayers(state)) {
        if (other === id) continue;
        if (effect.amount > 0) charge(state, other, id, effect.amount, { type: "card" });
        else charge(state, id, other, -effect.amount, { type: "card" });
      }
      break;
    case "goTo":
      moveTo(state, effect.tile);
      land(state);
      break;
    case "goToNearest": {
      let target = player.position;
      do target = (target + 1) % BOARD.length;
      while (getTile(target).type !== effect.kind);
      moveTo(state, target);
      land(state, effect.kind === "airport" ? "nearestAirport" : "nearestUtility");
      break;
    }
    case "goBack":
      movePiece(state, (player.position - effect.steps + BOARD.length) % BOARD.length, "back");
      land(state);
      break;
    case "goToJail":
      goToJail(state);
      break;
    case "jailCard":
      player.jailCards.push(deck);
      break;
    case "repairs": {
      let amount = 0;
      for (const tile of getOwnedTiles(state, id)) {
        const houses = state.holdings[tile]!.houses;
        amount += houses === HOTEL ? effect.hotel : houses * effect.house;
      }
      charge(state, id, null, amount, { type: "repairs" });
      break;
    }
  }
}

/** Puts a used jail card back at the bottom of its deck. */
function returnJailCard(state: GameState, deck: Deck) {
  state.decks[deck].push(CARDS[deck].findIndex((card) => card.effect.type === "jailCard"));
}

// ---------- Actions ----------

function roll(state: GameState, dice: Dice) {
  assert(state.phase === "roll", "notAllowedNow");
  assert(
    dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6),
    "wrongAmount",
  );
  const player = getPlayer(state, state.current);
  const isDouble = dice[0] === dice[1];
  state.dice = dice;
  state.lastCard = null;
  record(state, { type: "rolled", player: state.current, dice });

  if (player.jailTurns !== null) {
    state.rollsAgain = false;
    if (!isDouble) {
      player.jailTurns++;
      if (player.jailTurns < 3) {
        state.phase = "end";
        return;
      }
      charge(state, state.current, null, BAIL, { type: "bail" });
    }
    player.jailTurns = null;
  } else {
    state.doublesInRow = isDouble ? state.doublesInRow + 1 : 0;
    if (state.doublesInRow === 3) {
      goToJail(state);
      return;
    }
    state.rollsAgain = isDouble;
  }

  moveTo(state, (player.position + dice[0] + dice[1]) % BOARD.length);
  land(state);
}

function leaveJail(state: GameState, withCard: boolean) {
  const player = getPlayer(state, state.current);
  assert(state.phase === "roll" && player.jailTurns !== null, "notInJail");
  if (withCard) {
    const deck = player.jailCards.shift();
    assert(deck, "noJailCard");
    returnJailCard(state, deck);
    record(state, { type: "usedJailCard", player: state.current });
  } else {
    assert(player.cash >= BAIL, "notEnoughCash");
    charge(state, state.current, null, BAIL, { type: "bail" });
  }
  player.jailTurns = null;
}

function buy(state: GameState) {
  assert(state.phase === "buy", "notAllowedNow");
  const player = getPlayer(state, state.current);
  const tile = getOwnable(player.position);
  assert(player.cash >= tile.price, "notEnoughCash");
  player.cash -= tile.price;
  state.holdings[player.position] = { owner: state.current, houses: 0, isMortgaged: false };
  state.phase = state.rollsAgain ? "roll" : "end";
  record(state, {
    type: "bought",
    player: state.current,
    tile: player.position,
    amount: tile.price,
  });
}

function declineBuy(state: GameState) {
  assert(state.phase === "buy", "notAllowedNow");
  state.phase = state.rollsAgain ? "roll" : "end";
  startAuction(state, getPlayer(state, state.current).position);
}

function bid(state: GameState, amount: number) {
  const { auction } = state;
  assert(auction, "notAllowedNow");
  const id = auction.active.shift()!;
  assert(Number.isInteger(amount) && amount > auction.bid, "bidTooLow");
  assert(amount <= getPlayer(state, id).cash, "notEnoughCash");
  auction.active.push(id);
  auction.bid = amount;
  auction.bidder = id;
}

function build(state: GameState, actor: PlayerId, index: number) {
  assertAllowed(whyNotBuild(state, actor, index));
  const player = getPlayer(state, actor);
  const tile = getTile(index) as PropertyTile;
  const holding = state.holdings[index]!;
  player.cash -= tile.houseCost;
  holding.houses++;
  record(state, { type: "built", player: actor, tile: index, isHotel: holding.houses === HOTEL });
}

function sellBuilding(state: GameState, actor: PlayerId, index: number) {
  assertAllowed(whyNotSellBuilding(state, actor, index));
  const player = getPlayer(state, actor);
  const tile = getTile(index) as PropertyTile;
  const holding = state.holdings[index]!;

  // A hotel turns back into 4 houses. If the bank does not have them,
  // all buildings of the group are sold at once.
  const mustSellGroup =
    holding.houses === HOTEL && countBuildings(state).houses + 4 > HOUSE_LIMIT;
  let sold = 1;
  if (mustSellGroup) {
    sold = 0;
    for (const other of getGroupTiles(tile.group)) {
      sold += state.holdings[other]!.houses;
      state.holdings[other]!.houses = 0;
    }
  } else {
    holding.houses--;
  }
  const income = (sold * tile.houseCost) / 2;
  player.cash += income;
  record(state, { type: "soldBuildings", player: actor, tile: index, amount: income });
}

function mortgage(state: GameState, actor: PlayerId, index: number) {
  assertAllowed(whyNotMortgage(state, actor, index));
  state.holdings[index]!.isMortgaged = true;
  getPlayer(state, actor).cash += mortgageValue(index);
  record(state, { type: "mortgaged", player: actor, tile: index });
}

function unmortgage(state: GameState, actor: PlayerId, index: number) {
  assertAllowed(whyNotUnmortgage(state, actor, index));
  state.holdings[index]!.isMortgaged = false;
  getPlayer(state, actor).cash -= mortgageValue(index) + mortgageInterest(index);
  record(state, { type: "unmortgaged", player: actor, tile: index });
}

/** Gives a tile to another player, who pays the interest if it is mortgaged. */
function transferTile(state: GameState, index: number, to: PlayerId) {
  const holding = state.holdings[index]!;
  holding.owner = to;
  if (holding.isMortgaged)
    charge(state, to, null, mortgageInterest(index), {
      type: "interest",
      tile: index,
    });
}

function transferSide(state: GameState, from: PlayerId, to: PlayerId, side: TradeSide) {
  const giver = getPlayer(state, from);
  const receiver = getPlayer(state, to);
  giver.cash -= side.cash;
  receiver.cash += side.cash;
  receiver.jailCards.push(...giver.jailCards.splice(0, side.jailCards));
  for (const tile of side.tiles) transferTile(state, tile, to);
}

function answerTrade(state: GameState, accept: boolean) {
  const { trade } = state;
  assert(trade, "notAllowedNow");
  state.trade = null;
  record(state, {
    type: "answeredTrade",
    player: trade.to,
    from: trade.from,
    isAccepted: accept,
  });
  if (!accept) return;
  transferSide(state, trade.from, trade.to, trade.give);
  transferSide(state, trade.to, trade.from, trade.take);
}

function declareBankruptcy(state: GameState) {
  const debt = state.debts[0];
  assert(debt, "notAllowedNow");
  const { debtor, creditor } = debt;
  assert(getLiquidationValue(state, debtor) < debt.amount, "canStillPay");
  record(state, { type: "wentBankrupt", player: debtor });
  removePlayer(state, debtor, creditor);
}

/** Takes a player out. Everything goes to the creditor, or back to the bank. */
function removePlayer(state: GameState, debtor: PlayerId, creditor: PlayerId | null) {
  const player = getPlayer(state, debtor);
  const tiles = getOwnedTiles(state, debtor);

  // Buildings go back to the bank for half the price.
  for (const index of tiles) {
    const tile = getTile(index);
    const holding = state.holdings[index]!;
    if (tile.type === "property") player.cash += (holding.houses * tile.houseCost) / 2;
    holding.houses = 0;
  }

  const { cash, jailCards } = player;
  player.cash = 0;
  player.jailCards = [];
  player.jailTurns = null;
  player.isBankrupt = true;
  state.debts = state.debts.filter((d) => d.debtor !== debtor && d.creditor !== debtor);

  if (creditor === null) {
    for (const deck of jailCards) returnJailCard(state, deck);
    for (const index of tiles) delete state.holdings[index];
    state.auctionQueue.push(...tiles);
  } else {
    const receiver = getPlayer(state, creditor);
    receiver.cash += cash;
    receiver.jailCards.push(...jailCards);
    for (const index of tiles) transferTile(state, index, creditor);
  }

  const [winner, ...others] = alivePlayers(state);
  if (winner !== undefined && others.length === 0) {
    state.phase = "over";
    state.current = winner;
    state.debts = [];
    state.auction = null;
    state.auctionQueue = [];
    record(state, { type: "won", player: winner });
  } else if (debtor === state.current) {
    startNextTurn(state);
  }
}

/** Returns the state after a player has walked away, whoever's turn it is. */
export function leaveGame(state: GameState, id: PlayerId): GameState {
  assert(state.phase !== "over", "gameIsOver");
  const next: GameState = { ...structuredClone({ ...state, log: [], moves: [] }), log: state.log };
  assert(next.players[id] && !next.players[id].isBankrupt, "wrongPlayer");
  record(next, { type: "leftGame", player: id });
  if (next.trade?.from === id || next.trade?.to === id) next.trade = null;
  removePlayer(next, id, null);
  if (next.auction) {
    // Without the highest bidder the auction starts again.
    if (next.auction.bidder === id)
      next.auction = {
        tile: next.auction.tile,
        bid: 0,
        bidder: null,
        active: playersAfter(next, next.current),
      };
    next.auction.active = next.auction.active.filter((other) => other !== id);
  }
  finishAction(next);
  return next;
}

/** What a player may do while they owe money. */
const DEBT_ACTIONS = new Set<Action["type"]>([
  "sellBuilding",
  "mortgage",
  "proposeTrade",
  "answerTrade",
  "declareBankruptcy",
]);

const AUCTION_ACTIONS = new Set<Action["type"]>(["bid", "passBid"]);

/** Returns the state after an action. The given state is never changed. */
export function applyAction(state: GameState, action: Action): GameState {
  assert(state.phase !== "over", "gameIsOver");
  // The log is replaced, never changed in place, so it does not need a copy.
  const next: GameState = { ...structuredClone({ ...state, log: [], moves: [] }), log: state.log };
  const actor = getActor(next);
  const hasDebt = next.debts.length > 0;

  assert(!next.trade || action.type === "answerTrade", "answerTradeFirst");
  if (hasDebt) assert(DEBT_ACTIONS.has(action.type), "payDebtFirst");
  else if (next.auction) assert(AUCTION_ACTIONS.has(action.type), "finishAuctionFirst");

  switch (action.type) {
    case "roll":
      roll(next, action.dice);
      break;
    case "payBail":
      leaveJail(next, false);
      break;
    case "useJailCard":
      leaveJail(next, true);
      break;
    case "buy":
      buy(next);
      break;
    case "declineBuy":
      declineBuy(next);
      break;
    case "bid":
      bid(next, action.amount);
      break;
    case "passBid":
      assert(next.auction, "notAllowedNow");
      next.auction.active.shift();
      break;
    case "build":
      build(next, actor, action.tile);
      break;
    case "sellBuilding":
      sellBuilding(next, actor, action.tile);
      break;
    case "mortgage":
      mortgage(next, actor, action.tile);
      break;
    case "unmortgage":
      unmortgage(next, actor, action.tile);
      break;
    case "proposeTrade": {
      const { to, give, take } = action;
      assertAllowed(whyNotTrade(next, actor, { to, give, take }));
      next.trade = structuredClone({ from: actor, to, give, take });
      break;
    }
    case "answerTrade":
      answerTrade(next, action.accept);
      break;
    case "declareBankruptcy":
      declareBankruptcy(next);
      break;
    case "endTurn":
      assert(next.phase === "end", "notAllowedNow");
      startNextTurn(next);
      break;
  }

  finishAction(next);
  return next;
}
