import { relations } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = time("created_at").notNull().defaultNow();
const updatedAt = time("updated_at").notNull().defaultNow();

// ---------- Accounts. Better Auth prescribes these tables and the names of their fields. ----------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt,
  updatedAt,
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: userId(),
    createdAt,
    updatedAt,
  },
  (table) => [index("session_user").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: userId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (table) => [index("account_user").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: time("expires_at").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index("verification_identifier").on(table.identifier)],
);

/** The keys that sign the tokens with which the game server recognizes a player. */
export const jwks = pgTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  alg: text("alg"),
  crv: text("crv"),
  createdAt,
  expiresAt: time("expires_at"),
});

// ---------- Finished online games ----------

export const game = pgTable("game", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  startedAt: time("started_at").notNull(),
  endedAt: time("ended_at").notNull(),
  /** Counts for the list of the best players, because at least two accounts took part. */
  isRated: boolean("is_rated").notNull(),
});

export const gamePlayer = pgTable(
  "game_player",
  {
    gameId: integer("game_id")
      .notNull()
      .references(() => game.id, { onDelete: "cascade" }),
    /** 1 for the winner, then the last who went bankrupt, and so on. */
    place: integer("place").notNull(),
    /** The name in that game, empty after the account was deleted. */
    name: text("name").notNull(),
    /** Null for a guest. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    primaryKey({ columns: [table.gameId, table.place] }),
    index("game_player_user").on(table.userId),
  ],
);

// ---------- Online rooms, only while the game server restarts ----------

export const room = pgTable("room", {
  code: text("code").primaryKey(),
  data: jsonb("data").notNull(),
  savedAt: time("saved_at").notNull(),
});

export const gameRelations = relations(game, ({ many }) => ({ players: many(gamePlayer) }));
export const gamePlayerRelations = relations(gamePlayer, ({ one }) => ({
  game: one(game, { fields: [gamePlayer.gameId], references: [game.id] }),
}));
