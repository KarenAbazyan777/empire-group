import { connection } from "next/server";
import { getAccounts } from "@/auth";

async function handle(request: Request) {
  // Never answered in advance by the build.
  await connection();
  return getAccounts()?.auth.handler(request) ?? new Response(null, { status: 404 });
}

export { handle as GET, handle as POST };
