import { describe, expect, it } from "vitest";
import { BOARD } from "./board";
import type { PropertyTile, Tile } from "./types";

const cities = BOARD.filter((t): t is PropertyTile => t.type === "property");

function countOf(type: Tile["type"]) {
  return BOARD.filter((tile) => tile.type === type).length;
}

describe("BOARD", () => {
  it("has 40 tiles of the right kinds", () => {
    expect(BOARD).toHaveLength(40);
    expect(countOf("property")).toBe(22);
    expect(countOf("airport")).toBe(4);
    expect(countOf("utility")).toBe(2);
    expect(countOf("card")).toBe(6);
    expect(countOf("tax")).toBe(2);
    expect(countOf("corner")).toBe(4);
  });

  it("has a corner on every tenth tile and an airport in the middle of each side", () => {
    for (const i of [0, 10, 20, 30]) expect(BOARD[i]?.type).toBe("corner");
    for (const i of [5, 15, 25, 35]) expect(BOARD[i]?.type).toBe("airport");
  });

  it("has 2 cities in the first and last groups and 3 in the others", () => {
    const sizes: Record<string, number> = {};
    for (const { group } of cities) sizes[group] = (sizes[group] ?? 0) + 1;
    expect(sizes).toEqual({
      brown: 2,
      lightBlue: 3,
      pink: 3,
      orange: 3,
      red: 3,
      yellow: 3,
      green: 3,
      darkBlue: 2,
    });
  });

  it("has unique city names", () => {
    expect(new Set(cities.map((c) => c.name)).size).toBe(cities.length);
  });

  it("raises the rent with every building", () => {
    for (const { name, rent } of cities) {
      const sorted = [...rent].sort((a, b) => a - b);
      expect(rent, name).toEqual(sorted);
    }
  });
});
