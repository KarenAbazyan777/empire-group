import {
  CARDS,
  getTile,
  type DebtReason,
  type Deck,
  type ErrorCode,
  type LogEvent,
  type Player,
} from "@empire/game";
import type { OnlineErrorCode } from "@empire/protocol";
import { en, type Messages } from "./en";
import { hy } from "./hy";
import { ru } from "./ru";

export type { Messages };

export const MESSAGES = { en, ru, hy };
export type Locale = keyof typeof MESSAGES;
export const LOCALES = Object.keys(MESSAGES) as Locale[];

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** The first browser language that the game supports. */
export function detectLocale(languages: readonly string[]): Locale {
  return languages.map((language) => language.slice(0, 2)).find(isLocale) ?? "en";
}

export function getErrorText(t: Messages, error: ErrorCode | OnlineErrorCode): string {
  return error in t.errors ? t.errors[error as ErrorCode] : t.online.errors[error as OnlineErrorCode];
}

/** The tile name in the player's language. */
export function getTileName(t: Messages, index: number): string {
  const { name } = getTile(index);
  return t.tiles[name] ?? name;
}

/** The name that fits on the board. */
export function getShortTileName(t: Messages, index: number): string {
  return t.shortTiles[getTile(index).name] ?? getTileName(t, index);
}

export function getCardText(t: Messages, deck: Deck, card: number): string {
  return t.cards[CARDS[deck][card]?.id ?? ""] ?? "";
}

export function getReasonText(t: Messages, reason: DebtReason): string {
  return "tile" in reason
    ? t.reasons[reason.type](getTileName(t, reason.tile))
    : t.reasons[reason.type];
}

export function getLogText(
  t: Messages,
  event: LogEvent,
  players: Player[],
): string {
  const name = (id: number) => players[id]?.name ?? "";
  const tile = (index: number) => getTileName(t, index);

  switch (event.type) {
    case "rolled":
      return t.log.rolled(name(event.player), ...event.dice);
    case "landed":
    case "mortgaged":
    case "unmortgaged":
      return t.log[event.type](name(event.player), tile(event.tile));
    case "bought":
    case "wonAuction":
    case "soldBuildings":
      return t.log[event.type](name(event.player), tile(event.tile), event.amount);
    case "built":
      return t.log[event.isHotel ? "builtHotel" : "builtHouse"](
        name(event.player),
        tile(event.tile),
      );
    case "paid": {
      const reason = getReasonText(t, event.reason);
      return event.to === null
        ? t.log.paidBank(name(event.player), event.amount, reason)
        : t.log.paidPlayer(name(event.player), name(event.to), event.amount, reason);
    }
    case "drewCard":
      return getCardText(t, event.deck, event.card);
    case "auctionStarted":
    case "auctionFailed":
      return t.log[event.type](tile(event.tile));
    case "answeredTrade":
      return t.log[event.isAccepted ? "acceptedTrade" : "rejectedTrade"](
        name(event.player),
        name(event.from),
      );
    default:
      return t.log[event.type](name(event.player));
  }
}
