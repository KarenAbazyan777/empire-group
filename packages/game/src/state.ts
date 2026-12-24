import type { Deck } from "./types";

/** Players are identified by their index in `GameState.players`. */
export type PlayerId = number;

export type Player = {
  name: string;
  cash: number;
  position: number;
  /** Failed attempts to leave jail, or null when not in jail. */
  jailTurns: number | null;
  jailCards: Deck[];
  isBankrupt: boolean;
};

export type Holding = {
  owner: PlayerId;
  /** 0-4 houses, 5 is a hotel. */
  houses: number;
  isMortgaged: boolean;
};

export type DebtReason =
  | { type: "rent" | "tax" | "interest"; tile: number }
  | { type: "card" | "repairs" | "bail" };

export type Debt = {
  debtor: PlayerId;
  /** null means the bank. */
  creditor: PlayerId | null;
  amount: number;
  reason: DebtReason;
};

export type Auction = {
  tile: number;
  bid: number;
  bidder: PlayerId | null;
  /** Players still in the auction. The first one acts next. */
  active: PlayerId[];
};

export type TradeSide = { cash: number; tiles: number[]; jailCards: number };

export type Trade = {
  from: PlayerId;
  to: PlayerId;
  give: TradeSide;
  take: TradeSide;
};

export type Dice = [number, number];

/** One movement of a piece, so that the interface can animate it. */
export type Move = {
  player: PlayerId;
  from: number;
  to: number;
  direction: "forward" | "back" | "jump";
};

/** What happened in the game. The interface turns it into text. */
export type LogEvent =
  | {
      type: "started" | "passedStart" | "wentToJail" | "usedJailCard" | "wentBankrupt" | "leftGame" | "won";
      player: PlayerId;
    }
  | { type: "rolled"; player: PlayerId; dice: Dice }
  | { type: "landed" | "mortgaged" | "unmortgaged"; player: PlayerId; tile: number }
  | { type: "bought" | "wonAuction" | "soldBuildings"; player: PlayerId; tile: number; amount: number }
  | { type: "built"; player: PlayerId; tile: number; isHotel: boolean }
  | { type: "paid"; player: PlayerId; to: PlayerId | null; amount: number; reason: DebtReason }
  | { type: "drewCard"; player: PlayerId; deck: Deck; card: number }
  | { type: "auctionStarted" | "auctionFailed"; tile: number }
  | { type: "answeredTrade"; player: PlayerId; from: PlayerId; isAccepted: boolean };

/**
 * `phase` is what the current player does next. An open trade, debt or auction
 * interrupts it and has to be finished first, in that order.
 */
export type GameState = {
  players: Player[];
  current: PlayerId;
  phase: "roll" | "buy" | "end" | "over";
  /** Owned tiles by tile index. */
  holdings: Record<number, Holding>;
  /** Card indexes, the next card first. */
  decks: Record<Deck, number[]>;
  dice: Dice | null;
  doublesInRow: number;
  rollsAgain: boolean;
  lastCard: { deck: Deck; card: number } | null;
  trade: Trade | null;
  debts: Debt[];
  auction: Auction | null;
  /** Tiles of a bankrupt player waiting to be auctioned. */
  auctionQueue: number[];
  /** Movements made by the last action. */
  moves: Move[];
  log: LogEvent[];
};

export type Action =
  | { type: "roll"; dice: Dice }
  | { type: "payBail" }
  | { type: "useJailCard" }
  | { type: "buy" }
  | { type: "declineBuy" }
  | { type: "bid"; amount: number }
  | { type: "passBid" }
  | { type: "build"; tile: number }
  | { type: "sellBuilding"; tile: number }
  | { type: "mortgage"; tile: number }
  | { type: "unmortgage"; tile: number }
  | { type: "proposeTrade"; to: PlayerId; give: TradeSide; take: TradeSide }
  | { type: "answerTrade"; accept: boolean }
  | { type: "declareBankruptcy" }
  | { type: "endTurn" };
