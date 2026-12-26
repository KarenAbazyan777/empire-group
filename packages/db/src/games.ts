import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "./index";
import { game, gamePlayer, user } from "./schema";

const RECENT_GAMES = 10;
const LEADERS = 20;

export type GameResult = {
  startedAt: Date;
  endedAt: Date;
  /** The winner comes first. A guest has no `userId`. */
  players: { name: string; userId: string | null }[];
};

export type Profile = {
  games: number;
  wins: number;
  recent: { id: number; endedAt: string; place: number; players: string[] }[];
};

export type Leader = { name: string; games: number; wins: number; isMe: boolean };

const wins = sql<number>`count(*) filter (where ${gamePlayer.place} = 1)`.mapWith(Number);

export async function saveGame(db: Database, { startedAt, endedAt, players }: GameResult) {
  await db.transaction(async (tx) => {
    const ids = players.flatMap(({ userId }) => userId ?? []);
    // An account may have been deleted during the game.
    const found = ids.length
      ? await tx.select({ id: user.id }).from(user).where(inArray(user.id, ids)).for("share")
      : [];
    const known = new Set(found.map(({ id }) => id));
    const [saved] = await tx
      .insert(game)
      .values({ startedAt, endedAt, isRated: known.size >= 2 })
      .returning({ id: game.id });
    await tx.insert(gamePlayer).values(
      players.map(({ name, userId }, i) => ({
        gameId: saved!.id,
        place: i + 1,
        name,
        userId: userId !== null && known.has(userId) ? userId : null,
      })),
    );
  });
}

export async function getProfile(db: Database, userId: string): Promise<Profile> {
  const [totals] = await db
    .select({ games: count(), wins })
    .from(gamePlayer)
    .where(eq(gamePlayer.userId, userId));
  const own = await db
    .select({ id: game.id, endedAt: game.endedAt, place: gamePlayer.place })
    .from(gamePlayer)
    .innerJoin(game, eq(game.id, gamePlayer.gameId))
    .where(eq(gamePlayer.userId, userId))
    .orderBy(desc(game.id))
    .limit(RECENT_GAMES);
  const everybody = own.length
    ? await db
        .select({ gameId: gamePlayer.gameId, name: gamePlayer.name })
        .from(gamePlayer)
        .where(inArray(gamePlayer.gameId, own.map(({ id }) => id)))
        .orderBy(gamePlayer.place)
    : [];
  return {
    games: totals?.games ?? 0,
    wins: totals?.wins ?? 0,
    recent: own.map(({ id, endedAt, place }) => ({
      id,
      endedAt: endedAt.toISOString(),
      place,
      players: everybody.filter(({ gameId }) => gameId === id).map(({ name }) => name),
    })),
  };
}

/** The best players under the name of their last game, never under the name of the account. */
export async function getLeaders(db: Database, ownId: string | null): Promise<Leader[]> {
  const rows = await db
    .select({
      userId: gamePlayer.userId,
      name: sql<string>`(array_agg(${gamePlayer.name} order by ${gamePlayer.gameId} desc))[1]`,
      games: count(),
      wins,
    })
    .from(gamePlayer)
    .innerJoin(game, eq(game.id, gamePlayer.gameId))
    .where(and(eq(game.isRated, true), sql`${gamePlayer.userId} is not null`))
    .groupBy(gamePlayer.userId)
    .orderBy(desc(wins), count(), gamePlayer.userId)
    .limit(LEADERS);
  return rows.map(({ userId, ...row }) => ({ ...row, isMe: userId === ownId }));
}

/** The other players keep the game, but not the name. */
export async function forgetName(db: Database, userId: string) {
  await db.update(gamePlayer).set({ name: "" }).where(eq(gamePlayer.userId, userId));
}
