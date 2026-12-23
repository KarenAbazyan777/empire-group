/** Why an action is not allowed. The interface turns it into text. */
export type ErrorCode =
  | "alreadyHotel"
  | "alreadyMortgaged"
  | "answerTradeFirst"
  | "bidTooLow"
  | "buildEvenly"
  | "canStillPay"
  | "emptyTrade"
  | "finishAuctionFirst"
  | "gameIsOver"
  | "groupIsMortgaged"
  | "needWholeGroup"
  | "noBuildings"
  | "noBuildingsLeft"
  | "noJailCard"
  | "notAllowedNow"
  | "notEnoughCash"
  | "notInJail"
  | "notMortgaged"
  | "notYourTile"
  | "payDebtFirst"
  | "sellBuildingsFirst"
  | "sellEvenly"
  | "wrongAmount"
  | "wrongPlayer"
  | "wrongPlayerCount"
  | "wrongTrade";

/** Thrown when an action is not allowed in the current state. */
export class GameError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}
