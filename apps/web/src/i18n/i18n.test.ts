import { BOARD, CARDS } from "@empire/game";
import { describe, expect, it } from "vitest";
import { LOCALES, MESSAGES, detectLocale } from ".";

const cardIds = [...CARDS.fortune, ...CARDS.treasury].map((card) => card.id);
const tileNames = [...new Set(BOARD.map((tile) => tile.name))];

describe("translations", () => {
  it.each(LOCALES)("%s has a text for every card and no others", (locale) => {
    expect(Object.keys(MESSAGES[locale].cards).sort()).toEqual([...cardIds].sort());
  });

  it.each(["ru", "hy"] as const)("%s has a name for every tile and no others", (locale) => {
    expect(Object.keys(MESSAGES[locale].tiles).sort()).toEqual([...tileNames].sort());
  });

  it("keeps the amounts of the cards the same in every language", () => {
    const amounts = (text = "") => (text.match(/\d+/g) ?? []).sort();
    for (const id of cardIds) {
      for (const locale of LOCALES)
        expect(amounts(MESSAGES[locale].cards[id]), `${locale} ${id}`).toEqual(
          amounts(MESSAGES.en.cards[id]),
        );
    }
  });
});

describe("detectLocale", () => {
  it("takes the first supported language", () => {
    expect(detectLocale(["de-DE", "hy-AM", "ru"])).toBe("hy");
    expect(detectLocale(["de-DE"])).toBe("en");
  });
});
