import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, expect, it } from "vitest";
import { forgetName, getLeaders, getProfile, saveGame, schema, type Database } from "./index";
import { MIGRATIONS } from "./migrate";

let db: Database;

beforeEach(async () => {
  const local = drizzle(new PGlite(), { schema });
  await migrate(local, { migrationsFolder: MIGRATIONS });
  db = local;
  await db.insert(schema.user).values(
    ["anna", "david"].map((id) => ({ id, name: `${id} Realname`, email: `${id}@example.com` })),
  );
});

/** The winner first. Names in small letters are accounts, the others are guests. */
const play = (...names: string[]) =>
  saveGame(db, {
    startedAt: new Date("2026-12-26T10:00:00Z"),
    endedAt: new Date("2026-12-26T11:00:00Z"),
    players: names.map((name) => ({ name: `${name}!`, userId: /^[a-z]/.test(name) ? name : null })),
  });

it("counts the games and wins of a player", async () => {
  await play("anna", "Guest", "david");
  await play("david", "anna");
  expect(await getProfile(db, "anna")).toEqual({
    games: 2,
    wins: 1,
    recent: [
      { id: 2, endedAt: "2026-12-26T11:00:00.000Z", place: 2, players: ["david!", "anna!"] },
      { id: 1, endedAt: "2026-12-26T11:00:00.000Z", place: 1, players: ["anna!", "Guest!", "david!"] },
    ],
  });
  expect(await getProfile(db, "nobody")).toEqual({ games: 0, wins: 0, recent: [] });
});

it("ranks only games between two accounts, by the name in the game", async () => {
  await play("anna", "Guest");
  await play("anna", "Guest");
  await play("david", "anna");
  expect(await getLeaders(db, "david")).toEqual([
    { name: "david!", games: 1, wins: 1, isMe: true },
    { name: "anna!", games: 1, wins: 0, isMe: false },
  ]);
});

it("keeps the games of the others when an account is deleted", async () => {
  await play("anna", "david");
  await forgetName(db, "anna");
  await db.delete(schema.user).where(eq(schema.user.id, "anna"));
  expect((await getProfile(db, "david")).recent[0]).toMatchObject({ place: 2, players: ["", "david!"] });
  expect(await getLeaders(db, null)).toHaveLength(1);
});

it("saves a game although an account was deleted while it was played", async () => {
  await play("gone", "david");
  expect(await getProfile(db, "david")).toMatchObject({ games: 1, wins: 0 });
});
