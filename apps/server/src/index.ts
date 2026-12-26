import { connectAccounts } from "./accounts";
import { createIceServers } from "./ice";
import { createGameServer } from "./server";

const port = Number(process.env.PORT ?? 4000);
/** The addresses of the web app, separated by commas. */
const origins = (process.env.WEB_ORIGINS ?? "http://localhost:3000").split(",");

const accounts = await connectAccounts(process.env.DATABASE_URL, origins).catch((error: unknown) => {
  // The game goes on without accounts.
  console.error("No database:", error instanceof Error ? error.message : error);
  return undefined;
});

const { http, close } = createGameServer({
  origins,
  ice: createIceServers(process.env.TURN_URL),
  ...(accounts && { accounts }),
});
http.listen(port, () =>
  console.log(`The game server listens on port ${port}, ${accounts ? "with" : "without"} accounts`),
);

process.on("SIGTERM", () => void close().then(() => process.exit(0)));
