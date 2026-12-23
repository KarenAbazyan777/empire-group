import type { Deck } from "./types";

export type CardEffect =
  | { type: "cash"; amount: number }
  | { type: "cashPerPlayer"; amount: number }
  | { type: "goTo"; tile: number }
  | { type: "goToNearest"; kind: "airport" | "utility" }
  | { type: "goBack"; steps: number }
  | { type: "goToJail" }
  | { type: "jailCard" }
  | { type: "repairs"; house: number; hotel: number };

/** The id is used to find the text of the card in the player's language. */
export type Card = { id: string; effect: CardEffect };

/** Positive amounts are received by the player, negative ones are paid. */
export const CARDS: Record<Deck, readonly Card[]> = {
  fortune: [
    { id: "flyToNewYork", effect: { type: "goTo", tile: 39 } },
    { id: "fortuneStart", effect: { type: "goTo", tile: 0 } },
    { id: "dealInToronto", effect: { type: "goTo", tile: 24 } },
    { id: "conferenceInWarsaw", effect: { type: "goTo", tile: 11 } },
    { id: "tripToSouthAirport", effect: { type: "goTo", tile: 5 } },
    { id: "lastCall", effect: { type: "goToNearest", kind: "airport" } },
    { id: "missedConnection", effect: { type: "goToNearest", kind: "airport" } },
    { id: "inspection", effect: { type: "goToNearest", kind: "utility" } },
    { id: "dividend", effect: { type: "cash", amount: 50 } },
    { id: "fortuneJailCard", effect: { type: "jailCard" } },
    { id: "forgotPassport", effect: { type: "goBack", steps: 3 } },
    { id: "fortuneGoToJail", effect: { type: "goToJail" } },
    { id: "renovation", effect: { type: "repairs", house: 25, hotel: 100 } },
    { id: "speeding", effect: { type: "cash", amount: -15 } },
    { id: "investorsDinner", effect: { type: "cashPerPlayer", amount: -50 } },
    { id: "loanPaysOff", effect: { type: "cash", amount: 150 } },
  ],
  treasury: [
    { id: "treasuryStart", effect: { type: "goTo", tile: 0 } },
    { id: "bankMistake", effect: { type: "cash", amount: 200 } },
    { id: "dentist", effect: { type: "cash", amount: -50 } },
    { id: "soldShares", effect: { type: "cash", amount: 50 } },
    { id: "treasuryJailCard", effect: { type: "jailCard" } },
    { id: "treasuryGoToJail", effect: { type: "goToJail" } },
    { id: "holidaySavings", effect: { type: "cash", amount: 100 } },
    { id: "taxRefund", effect: { type: "cash", amount: 20 } },
    { id: "birthday", effect: { type: "cashPerPlayer", amount: 10 } },
    { id: "insurance", effect: { type: "cash", amount: 100 } },
    { id: "hospital", effect: { type: "cash", amount: -100 } },
    { id: "languageSchool", effect: { type: "cash", amount: -50 } },
    { id: "goodAdvice", effect: { type: "cash", amount: 25 } },
    { id: "streetRepairs", effect: { type: "repairs", house: 40, hotel: 115 } },
    { id: "cookingContest", effect: { type: "cash", amount: 10 } },
    { id: "inheritance", effect: { type: "cash", amount: 100 } },
  ],
};
