import { migrate as run } from "drizzle-orm/node-postgres/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { fileURLToPath } from "node:url";
import type { Database } from "./index";

export const MIGRATIONS = fileURLToPath(new URL("../migrations", import.meta.url));

/** Creates the tables, or brings older ones up to date. Safe to run at every start. */
export async function migrate(db: Database) {
  await run(db as NodePgDatabase<Record<string, unknown>>, { migrationsFolder: MIGRATIONS });
}
