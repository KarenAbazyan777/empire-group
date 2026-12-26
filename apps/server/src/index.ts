import { createIceServers } from "./ice";
import { createGameServer } from "./server";

const port = Number(process.env.PORT ?? 4000);
/** The addresses of the web app, separated by commas. */
const origins = (process.env.WEB_ORIGINS ?? "http://localhost:3000").split(",");

const { http, close } = createGameServer({
  origins,
  ice: createIceServers(process.env.TURN_URL),
});
http.listen(port, () => console.log(`The game server listens on port ${port}`));

process.on("SIGTERM", () => void close().then(() => process.exit(0)));
