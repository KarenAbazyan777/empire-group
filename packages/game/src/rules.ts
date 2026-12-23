import { BOARD } from "./board";
import type { ErrorCode } from "./errors";
import type { Action, GameState, PlayerId, TradeSide } from "./state";
import type { AirportTile, ColorGroup, PropertyTile, Tile, UtilityTile } from "./types";

export const START_CASH = 1500;
export const START_BONUS = 200;
export const BAIL = 50;
export const JAIL_POSITION = 10;
export const HOUSE_LIMIT = 32;
export const HOTEL_LIMIT = 12;
export const HOTEL = 5;

export type OwnableTile = PropertyTile | AirportTile | UtilityTile;

export function getTile(index: number): Tile {
  const tile = BOARD[index];
  if (!tile) throw new Error(`There is no tile ${index}`);
  return tile;
}

export function isOwnable(tile: Tile): tile is OwnableTile {
  return tile.type === "property" || tile.type === "airport" || tile.type === "utility";
}

export function getOwnable(index: number): OwnableTile {
  const tile = getTile(index);
  if (!isOwnable(tile)) throw new Error(`${tile.name} cannot be owned`);
  return tile;
}

export function getGroupTiles(group: ColorGroup): number[] {
  return BOARD.flatMap((tile, i) => (tile.type === "property" && tile.group === group ? [i] : []));
}

export function getOwnedTiles(state: GameState, player: PlayerId): number[] {
  return Object.keys(state.holdings)
    .map(Number)
    .filter((tile) => state.holdings[tile]?.owner === player);
}

export function ownsGroup(state: GameState, player: PlayerId, group: ColorGroup): boolean {
  return getGroupTiles(group).every((tile) => state.holdings[tile]?.owner === player);
}

export function mortgageValue(index: number): number {
  return getOwnable(index).price / 2;
}

/** The bank charges 10% on mortgages, rounded up to a whole dollar. */
export function mortgageInterest(index: number): number {
  return Math.ceil(mortgageValue(index) / 10);
}

/** The player who has to act now. */
export function getActor(state: GameState): PlayerId {
  if (state.trade) return state.trade.to;
  return state.debts[0]?.debtor ?? state.auction?.active[0] ?? state.current;
}

export function getRent(state: GameState, index: number, diceTotal: number): number {
  const tile = getOwnable(index);
  const holding = state.holdings[index];
  if (!holding || holding.isMortgaged) return 0;

  if (tile.type === "property") {
    const rent = tile.rent[holding.houses] ?? 0;
    const isDoubled = holding.houses === 0 && ownsGroup(state, holding.owner, tile.group);
    return isDoubled ? rent * 2 : rent;
  }

  const sameKind = getOwnedTiles(state, holding.owner).filter(
    (other) => getTile(other).type === tile.type,
  ).length;
  if (tile.type === "airport") return 25 * 2 ** (sameKind - 1);
  return diceTotal * (sameKind === 2 ? 10 : 4);
}

export function countBuildings(state: GameState) {
  let houses = 0;
  let hotels = 0;
  for (const holding of Object.values(state.holdings)) {
    if (holding.houses === HOTEL) hotels++;
    else houses += holding.houses;
  }
  return { houses, hotels };
}

function groupHouses(state: GameState, group: ColorGroup): number[] {
  return getGroupTiles(group).map((tile) => state.holdings[tile]?.houses ?? 0);
}

export function hasBuildingsInGroup(state: GameState, index: number): boolean {
  const tile = getTile(index);
  return tile.type === "property" && groupHouses(state, tile.group).some((n) => n > 0);
}

/** Returns why the player cannot build here, or null when they can. */
export function whyNotBuild(state: GameState, player: PlayerId, index: number): ErrorCode | null {
  const tile = getTile(index);
  const holding = state.holdings[index];
  if (tile.type !== "property" || holding?.owner !== player) return "notYourTile";
  if (!ownsGroup(state, player, tile.group)) return "needWholeGroup";
  if (getGroupTiles(tile.group).some((t) => state.holdings[t]?.isMortgaged))
    return "groupIsMortgaged";
  if (holding.houses === HOTEL) return "alreadyHotel";
  if (holding.houses > Math.min(...groupHouses(state, tile.group)))
    return "buildEvenly";
  const { houses, hotels } = countBuildings(state);
  if (holding.houses === 4 ? hotels >= HOTEL_LIMIT : houses >= HOUSE_LIMIT)
    return "noBuildingsLeft";
  if ((state.players[player]?.cash ?? 0) < tile.houseCost) return "notEnoughCash";
  return null;
}

export function whyNotSellBuilding(
  state: GameState,
  player: PlayerId,
  index: number,
): ErrorCode | null {
  const tile = getTile(index);
  const holding = state.holdings[index];
  if (tile.type !== "property" || holding?.owner !== player) return "notYourTile";
  if (holding.houses === 0) return "noBuildings";
  if (holding.houses < Math.max(...groupHouses(state, tile.group)))
    return "sellEvenly";
  return null;
}

export function whyNotMortgage(state: GameState, player: PlayerId, index: number): ErrorCode | null {
  const holding = state.holdings[index];
  if (holding?.owner !== player) return "notYourTile";
  if (holding.isMortgaged) return "alreadyMortgaged";
  if (hasBuildingsInGroup(state, index)) return "sellBuildingsFirst";
  return null;
}

export function whyNotUnmortgage(state: GameState, player: PlayerId, index: number): ErrorCode | null {
  const holding = state.holdings[index];
  if (holding?.owner !== player) return "notYourTile";
  if (!holding.isMortgaged) return "notMortgaged";
  const cost = mortgageValue(index) + mortgageInterest(index);
  if ((state.players[player]?.cash ?? 0) < cost) return "notEnoughCash";
  return null;
}

/** All the cash a player could raise from the bank. */
export function getLiquidationValue(state: GameState, player: PlayerId): number {
  let total = state.players[player]?.cash ?? 0;
  for (const index of getOwnedTiles(state, player)) {
    const tile = getOwnable(index);
    const holding = state.holdings[index]!;
    if (tile.type === "property") total += (holding.houses * tile.houseCost) / 2;
    if (!holding.isMortgaged) total += mortgageValue(index);
  }
  return total;
}

function whyNotTradeSide(state: GameState, player: PlayerId, side: TradeSide): ErrorCode | null {
  const owner = state.players[player];
  if (!owner || owner.isBankrupt) return "wrongPlayer";
  if (!Number.isInteger(side.cash) || side.cash < 0) return "wrongAmount";
  if (side.cash > owner.cash) return "notEnoughCash";
  if (!Number.isInteger(side.jailCards) || side.jailCards < 0) return "wrongAmount";
  if (side.jailCards > owner.jailCards.length) return "noJailCard";
  if (new Set(side.tiles).size !== side.tiles.length) return "wrongTrade";
  for (const tile of side.tiles) {
    if (state.holdings[tile]?.owner !== player) return "notYourTile";
    if (hasBuildingsInGroup(state, tile)) return "sellBuildingsFirst";
  }
  return null;
}

export function whyNotTrade(
  state: GameState,
  from: PlayerId,
  { to, give, take }: Omit<Extract<Action, { type: "proposeTrade" }>, "type">,
): ErrorCode | null {
  if (from === to) return "wrongPlayer";
  const isEmpty = [give, take].every((s) => !s.cash && !s.tiles.length && !s.jailCards);
  if (isEmpty) return "emptyTrade";
  return whyNotTradeSide(state, from, give) ?? whyNotTradeSide(state, to, take);
}
