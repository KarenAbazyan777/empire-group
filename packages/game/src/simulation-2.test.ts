import { expect, it } from "vitest";
import { simulateGames } from "./simulation";

// The games are split over three files because Vitest runs files in parallel.
it("random games never get stuck or break the rules (2/3)", () => {
  expect(simulateGames(21, 20)).toBeGreaterThan(0);
}, 60_000);
