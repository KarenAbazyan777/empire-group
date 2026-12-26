import {
  openDatabase,
  saveGame,
  saveRooms,
  schema,
  takeRoom,
  type Database,
  type GameResult,
  type SavedRoom,
} from "@empire/db";
import { createLocalJWKSet, errors, jwtVerify, type JWK } from "jose";

/** Milliseconds. Wrong tokens must not keep the database busy. */
const READ_KEYS_EVERY = 60_000;

export type Accounts = {
  /** The account that the web app has signed this token for, or null. */
  identify: (token: string) => Promise<string | null>;
  save: (result: GameResult) => Promise<void>;
  /** Rooms that wait in the database while the server restarts. */
  saveRooms: (rooms: SavedRoom[]) => Promise<void>;
  takeRoom: (code: string) => Promise<unknown>;
  close: () => Promise<void>;
};

/**
 * The web app signs in the players and gives them a token for 15 minutes. The game
 * server checks its signature with the public key, which both find in the database.
 */
export function createAccounts(db: Database, origins: string[], close = async () => {}): Accounts {
  let keys: ReturnType<typeof createLocalJWKSet> | null = null;
  let readAt = 0;

  async function readKeys() {
    readAt = Date.now();
    const rows = await db.select({ kid: schema.jwks.id, key: schema.jwks.publicKey }).from(schema.jwks);
    return createLocalJWKSet({
      keys: rows.map(({ kid, key }) => ({ ...(JSON.parse(key) as JWK), alg: "EdDSA", kid })),
    });
  }

  async function verify(token: string) {
    keys ??= await readKeys();
    const { payload } = await jwtVerify(token, keys, { issuer: origins, audience: origins });
    return payload.sub ?? null;
  }

  return {
    identify: async (token) => {
      try {
        return await verify(token);
      } catch (error) {
        // The key may be newer than the ones that were read.
        const isUnknownKey = error instanceof errors.JWKSNoMatchingKey;
        if (!isUnknownKey || Date.now() - readAt < READ_KEYS_EVERY) return null;
        keys = null;
        return verify(token).catch(() => null);
      }
    },
    save: (result) =>
      saveGame(db, result).catch((error: unknown) => {
        console.error("A game was not saved:", error instanceof Error ? error.message : error);
      }),
    saveRooms: (rooms) => saveRooms(db, rooms),
    takeRoom: (code) => takeRoom(db, code),
    close,
  };
}

export async function connectAccounts(databaseUrl: string | undefined, origins: string[]) {
  if (!databaseUrl) return undefined;
  const { db, close } = openDatabase(databaseUrl);
  const { migrate } = await import("@empire/db/migrate");
  await migrate(db);
  return createAccounts(db, origins, close);
}
