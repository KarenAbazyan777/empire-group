import { getLeaders, getProfile } from "@empire/db";
import { connection } from "next/server";
import { getAccounts } from "@/auth";

/** The own games of a player who is signed in, and the best players for everybody. */
export async function GET(request: Request) {
  // Never answered in advance by the build.
  await connection();
  const accounts = getAccounts();
  if (!accounts) return new Response(null, { status: 404 });
  const { db, auth } = accounts;
  const session = await auth.api.getSession({ headers: request.headers });
  const ownId = session?.user.id ?? null;
  const [profile, leaders] = await Promise.all([ownId ? getProfile(db, ownId) : null, getLeaders(db, ownId)]);
  return Response.json({ profile, leaders }, { headers: { "cache-control": "private, no-store" } });
}
