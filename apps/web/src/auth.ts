import { forgetName, openDatabase, schema, type Database } from "@empire/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { jwt } from "better-auth/plugins";

function createAuth(db: Database) {
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL!,
    secret: process.env.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        prompt: "select_account",
      },
    },
    databaseHooks: {
      // What the game does not need is not kept: the picture, and the keys to the Google account.
      user: { create: { before: async (user) => ({ data: { ...user, image: null } }) } },
      account: {
        create: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
        update: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
    },
    user: {
      deleteUser: { enabled: true, beforeDelete: ({ id }) => forgetName(db, id) },
    },
    // Without passwords there is nothing to ask again before an account is deleted.
    session: { freshAge: 0 },
    advanced: { ipAddress: { disableIpTracking: true } },
    plugins: [
      // For the game server, which cannot see the cookies of this site.
      jwt({ jwt: { definePayload: () => ({}), expirationTime: "15m" } }),
    ],
  });
}

let opened: { db: Database; auth: ReturnType<typeof createAuth> } | null = null;

/** Null without a database: then everybody plays as a guest. Opened with the first request. */
export function getAccounts() {
  const url = process.env.DATABASE_URL;
  if (!url || !process.env.GOOGLE_CLIENT_ID) return null;
  if (!opened) {
    const { db } = openDatabase(url);
    opened = { db, auth: createAuth(db) };
  }
  return opened;
}
