import type { Leader, Profile } from "@empire/db";
import { MAX_NAME_LENGTH } from "@empire/protocol/limits";
import { create } from "zustand";
import { useSettingsStore } from "./settings-store";

/** Set by next.config.ts when the site has a database. */
export const HAS_ACCOUNTS = process.env.NEXT_PUBLIC_HAS_ACCOUNTS === "1";

/** Milliseconds. Whoever cannot be recognized by then plays as a guest. */
const PATIENCE = 6000;

type User = { name: string; email: string };
export type PlayersPage = { profile: Profile | null; leaders: Leader[] };

type AccountStore = {
  /** Undefined until the site has answered, null for a guest. */
  user: User | null | undefined;
  load: () => Promise<void>;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
};

/** Calls the site itself. Returns null when anything goes wrong. */
async function call<T>(path: string, body?: object): Promise<T | null> {
  try {
    const response = await fetch(`/api/${path}`, {
      signal: AbortSignal.timeout(PATIENCE),
      ...(body && {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

let loading: Promise<void> | null = null;

export const useAccountStore = create<AccountStore>()((set) => ({
  user: undefined,
  load: () => (loading ??= readUser(set)),
  signIn: async () => {
    // Google brings the player back to this address.
    const callbackURL = window.location.pathname + window.location.search;
    const reply = await call<{ url: string }>("auth/sign-in/social", {
      provider: "google",
      callbackURL,
      // Also when the player changes their mind there.
      errorCallbackURL: callbackURL,
    });
    if (reply) window.location.assign(reply.url);
    return reply !== null;
  },
  signOut: () => leave("auth/sign-out"),
  deleteAccount: () => leave("auth/delete-user"),
}));

async function readUser(set: (state: { user: User | null }) => void) {
  forgetSignInError();
  const session = HAS_ACCOUNTS ? await call<{ user: User } | null>("auth/get-session") : null;
  const user = session?.user ?? null;
  set({ user });
  const { name, setName } = useSettingsStore.getState();
  // Only the first name is suggested, because everybody in the room will see it.
  if (user && !name) setName(user.name.split(" ")[0]!.slice(0, MAX_NAME_LENGTH));
}

/** Whoever comes back from Google without signing in is simply a guest. */
function forgetSignInError() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("error")) return;
  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  window.history.replaceState(null, "", url);
}

async function leave(path: string) {
  const isDone = (await call(path, {})) !== null;
  // Also closes the connection that still knows the account.
  if (isDone) window.location.reload();
  return isDone;
}

/** Tells the game server who plays. Null for a guest. */
export async function getGameToken(): Promise<string | null> {
  await useAccountStore.getState().load();
  if (!useAccountStore.getState().user) return null;
  return (await call<{ token: string }>("auth/token"))?.token ?? null;
}

export function loadPlayersPage() {
  return call<PlayersPage>("players");
}
