import { applyAction } from "./engine";
import { BOARD } from "./board";
import {
  BAIL,
  HOTEL,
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
  ownsGroup,
  whyNotBuild,
  whyNotMortgage,
  whyNotSellBuilding,
  whyNotTrade,
  whyNotUnmortgage,
} from "./rules";
import type { Action, GameState, PlayerId, Trade, TradeSide } from "./state";

/** Whoever runs the game throws the dice, also for the computer. */
export type BotAction = Exclude<Action, { type: "roll" }> | { type: "roll" };

/** The cash that a bot always keeps, and the most that it keeps for high rents. */
const MIN_RESERVE = 100;
const MAX_RESERVE = 400;
/** Extra cash before a bot pays back a mortgage, which brings less than houses. */
const SPARE_CASH = 300;
const BID_STEP = 10;
const OFFER_STEP = 25;
const JAIL_CARD_VALUE = 40;
/** A whole colour is worth this many times more than its cities. */
const GROUP_BONUS = 1.5;
/** With fewer free tiles than this, jail is a good place to hide from the rents. */
const FREE_TILES_TO_LEAVE_JAIL = 8;

const GROUPS = [...new Set(BOARD.flatMap((tile) => (tile.type === "property" ? [tile.group] : [])))];

/** What the computer does next for the player who has to act. It knows only what is on the table. */
export function getBotAction(state: GameState): BotAction {
  const me = getActor(state);
  if (state.trade) return { type: "answerTrade", accept: isGoodTrade(state, state.trade, me) };
  if (state.debts.length > 0) return raiseMoney(state, me, state.debts[0]!.amount);
  if (state.auction) return bid(state, me);

  const { cash, position, jailTurns, jailCards } = state.players[me]!;
  if (state.phase === "buy") {
    const { price } = getOwnable(position);
    const isWanted = getValue(state, me, position) > price;
    const canPay = cash >= price && (isWanted || cash - price >= MIN_RESERVE);
    return { type: canPay ? "buy" : "declineBuy" };
  }

  const improvement = build(state, me) ?? unmortgage(state, me);
  if (improvement) return improvement;
  if (state.phase === "end") return offerTrade(state, me) ?? { type: "endTurn" };

  if (jailTurns !== null) {
    const free = BOARD.filter((tile, i) => isOwnable(tile) && !state.holdings[i]).length;
    if (free >= FREE_TILES_TO_LEAVE_JAIL) {
      if (jailCards.length > 0) return { type: "useJailCard" };
      if (cash >= BAIL + MIN_RESERVE) return { type: "payBail" };
    }
  }
  return { type: "roll" };
}

/** Half of the highest rent that somebody could ask for. */
function getReserve(state: GameState, me: PlayerId): number {
  const rents = Object.entries(state.holdings).map(([tile, { owner }]) =>
    owner === me ? 0 : getRent(state, Number(tile), 7),
  );
  return Math.min(MAX_RESERVE, Math.max(MIN_RESERVE, ...rents.map((rent) => rent / 2)));
}

/** What everything a player owns is worth. Tiles that belong together are worth more. */
function getWealth(state: GameState, player: PlayerId): number {
  const { cash, jailCards } = state.players[player]!;
  const tiles = getOwnedTiles(state, player);
  let wealth = cash + jailCards.length * JAIL_CARD_VALUE;
  for (const tile of tiles) {
    wealth += getOwnable(tile).price;
    if (state.holdings[tile]!.isMortgaged) wealth -= mortgageValue(tile) + mortgageInterest(tile);
  }
  for (const group of GROUPS) {
    const all = getGroupTiles(group);
    const own = all.filter((tile) => tiles.includes(tile));
    const price = own.reduce((sum, tile) => sum + getOwnable(tile).price, 0);
    if (own.length === all.length) wealth += price * GROUP_BONUS;
    else if (own.length > 1) wealth += price / 4;
  }
  const airports = tiles.filter((tile) => getTile(tile).type === "airport").length;
  const utilities = tiles.filter((tile) => getTile(tile).type === "utility").length;
  return wealth + airports * (airports - 1) * 50 + (utilities === 2 ? 150 : 0);
}

/** What a free tile is worth to a player, also to keep it from somebody else. */
function getValue(state: GameState, me: PlayerId, tile: number): number {
  const gain = (player: PlayerId) => {
    const holdings = { ...state.holdings, [tile]: { owner: player, houses: 0, isMortgaged: false } };
    return getWealth({ ...state, holdings }, player) - getWealth(state, player);
  };
  const others = state.players.flatMap((player, id) => (id === me || player.isBankrupt ? [] : [gain(id)]));
  return Math.max(gain(me), ...others.map((value) => value / 2));
}

function bid(state: GameState, me: PlayerId): BotAction {
  const { tile, bid } = state.auction!;
  const limit = Math.min(state.players[me]!.cash - MIN_RESERVE, getValue(state, me, tile));
  return bid + BID_STEP <= limit ? { type: "bid", amount: bid + BID_STEP } : { type: "passBid" };
}

/** Gives up first what brings the least: single tiles, then buildings, then whole colours. */
function raiseMoney(state: GameState, me: PlayerId, amount: number): BotAction {
  if (getLiquidationValue(state, me) < amount) return { type: "declareBankruptcy" };
  const tiles = getOwnedTiles(state, me).sort((a, b) => getOwnable(a).price - getOwnable(b).price);
  const isInGroup = (index: number) => {
    const tile = getTile(index);
    return tile.type === "property" && ownsGroup(state, me, tile.group);
  };
  const toMortgage = tiles.filter((tile) => !whyNotMortgage(state, me, tile));
  const single = toMortgage.find((tile) => !isInGroup(tile));
  if (single !== undefined) return { type: "mortgage", tile: single };
  const building = tiles.find((tile) => !whyNotSellBuilding(state, me, tile));
  if (building !== undefined) return { type: "sellBuilding", tile: building };
  return { type: "mortgage", tile: toMortgage[0]! };
}

/** The house that raises the rent the most for its price. */
function build(state: GameState, me: PlayerId): BotAction | null {
  const spare = state.players[me]!.cash - getReserve(state, me);
  let best: { tile: number; gain: number } | null = null;
  for (const index of getOwnedTiles(state, me)) {
    const tile = getTile(index);
    if (tile.type !== "property" || tile.houseCost > spare || whyNotBuild(state, me, index)) continue;
    const { houses } = state.holdings[index]!;
    // Three houses are the big step, so the first two are counted with it.
    const next = Math.min(HOTEL, Math.max(houses + 1, 3));
    const gain = (tile.rent[next]! - tile.rent[houses]!) / ((next - houses) * tile.houseCost);
    if (!best || gain > best.gain) best = { tile: index, gain };
  }
  return best && { type: "build", tile: best.tile };
}

function unmortgage(state: GameState, me: PlayerId): BotAction | null {
  const spare = state.players[me]!.cash - getReserve(state, me) - SPARE_CASH;
  const tile = getOwnedTiles(state, me).find(
    (index) => !whyNotUnmortgage(state, me, index) && mortgageValue(index) + mortgageInterest(index) <= spare,
  );
  return tile === undefined ? null : { type: "unmortgage", tile };
}

/** A trade is good when it brings enough, and does not help the other player much more. */
function isGoodTrade(state: GameState, trade: Trade, me: PlayerId): boolean {
  const other = trade.from === me ? trade.to : trade.from;
  const after = applyAction({ ...state, trade }, { type: "answerTrade", accept: true });
  const gain = getWealth(after, me) - getWealth(state, me);
  const pays = after.players[me]!.cash < state.players[me]!.cash;
  if (after.debts.length > 0 || (pays && after.players[me]!.cash < MIN_RESERVE)) return false;
  return gain > 0 && gain >= (getWealth(after, other) - getWealth(state, other)) / 2;
}

/** Asks for the last missing city of a colour, for cash or together with a tile. */
function offerTrade(state: GameState, me: PlayerId): BotAction | null {
  const wasRefused = state.log.some(
    (event) => event.type === "answeredTrade" && event.from === me && !event.isAccepted,
  );
  // Nobody likes to be asked again and again.
  if (wasRefused) return null;

  const own = getOwnedTiles(state, me);
  for (const group of GROUPS) {
    const missing = getGroupTiles(group).filter((tile) => !own.includes(tile));
    const to = state.holdings[missing[0]!]?.owner;
    if (missing.length !== 1 || to === undefined) continue;
    const take: TradeSide = { cash: 0, tiles: missing, jailCards: 0 };
    for (const tile of [null, ...own]) {
      const tiles = tile === null ? [] : [tile];
      const offer = (cash: number): Trade => ({ from: me, to, give: { cash, tiles, jailCards: 0 }, take });
      if (whyNotTrade(state, me, offer(0))) continue;
      for (let cash = 0; cash <= state.players[me]!.cash - MIN_RESERVE; cash += OFFER_STEP) {
        if (!isGoodTrade(state, offer(cash), to)) continue;
        if (isGoodTrade(state, offer(cash), me)) return { type: "proposeTrade", ...offer(cash) };
        break;
      }
    }
  }
  return null;
}
