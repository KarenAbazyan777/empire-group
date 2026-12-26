import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export { schema };
export * from "./games";
export * from "./rooms";

/** Any PostgreSQL: a real server, or the one inside the tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export function openDatabase(url: string): { db: Database; close: () => Promise<void> } {
  // Few connections, which close soon, so that a free database can fall asleep.
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  // The database closes idle connections too. The next query simply opens a new one.
  pool.on("error", () => {});
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
