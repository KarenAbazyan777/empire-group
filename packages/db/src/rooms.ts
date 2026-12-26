import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Database } from "./index";
import { room } from "./schema";

/** Milliseconds. By then everybody who wanted to go on has come back. */
export const ROOM_LIFETIME = 15 * 60_000;

export type SavedRoom = { code: string; data: unknown };

/** Keeps the rooms of a game server that is about to stop. */
export async function saveRooms(db: Database, rooms: SavedRoom[]) {
  await db.delete(room).where(lte(room.savedAt, new Date(Date.now() - ROOM_LIFETIME)));
  if (rooms.length === 0) return;
  const savedAt = new Date();
  await db
    .insert(room)
    .values(rooms.map(({ code, data }) => ({ code, data, savedAt })))
    .onConflictDoUpdate({ target: room.code, set: { data: sql`excluded.data`, savedAt } });
}

/** Gives a saved room to the first server that asks, and only once. */
export async function takeRoom(db: Database, code: string): Promise<unknown> {
  const isFresh = gt(room.savedAt, new Date(Date.now() - ROOM_LIFETIME));
  const [saved] = await db.delete(room).where(and(eq(room.code, code), isFresh)).returning({ data: room.data });
  return saved?.data ?? null;
}
