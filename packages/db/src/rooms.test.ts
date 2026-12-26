import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it } from "vitest";
import { saveRooms, schema, takeRoom } from "./index";
import { MIGRATIONS } from "./migrate";

it("keeps a room for the next server, once and not for long", async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  await saveRooms(db, [{ code: "AAAAA", data: { host: 0 } }]);
  await saveRooms(db, [{ code: "AAAAA", data: { host: 1 } }, { code: "BBBBB", data: {} }]);
  expect(await takeRoom(db, "AAAAA")).toEqual({ host: 1 });
  expect(await takeRoom(db, "AAAAA")).toBeNull();

  await db.update(schema.room).set({ savedAt: new Date(Date.now() - 20 * 60_000) });
  expect(await takeRoom(db, "BBBBB")).toBeNull();
  await saveRooms(db, []);
  expect(await db.select().from(schema.room)).toEqual([]);
});
