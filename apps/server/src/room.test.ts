import type { GameState } from "@empire/game";
import type { RoomView } from "@empire/protocol";
import { afterEach, expect, it } from "vitest";
import { Room, type Connection } from "./room";

let room: Room;
afterEach(() => room.close());

function open(): Connection & { view: () => RoomView } {
  let last: RoomView;
  return { send: (view) => (last = view), chat: () => {}, signal: () => {}, replaced: () => {}, view: () => last };
}

it("starts the next game without those who have gone", () => {
  room = new Room("ABCDE");
  const [anna, david, leo] = [open(), open(), open()];
  room.join("Anna", anna);
  room.join("David", david);
  room.join("Leo", leo);
  room.start(anna);
  expect(() => room.start(anna)).toThrow("alreadyStarted");

  room.leave(anna);
  // The end of a whole game is a matter of the rules, so it is only pretended here.
  (room as unknown as { game: GameState }).game.phase = "over";
  expect(david.view().host).toBe(1);
  expect(() => room.start(leo)).toThrow("notHost");
  room.start(david);

  expect(david.view()).toMatchObject({ seat: 0, host: 0 });
  expect(leo.view().seat).toBe(1);
  expect(leo.view().game?.players.map((player) => player.name)).toEqual(["David", "Leo"]);
});
