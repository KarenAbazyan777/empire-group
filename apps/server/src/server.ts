import { GameError } from "@empire/game";
import {
  CODE_LENGTH,
  chatText,
  createRequest,
  joinRequest,
  listRequest,
  onlineAction,
  playerName,
  quickRequest,
  resumeRequest,
  signalRequest,
  type ClientEvents,
  type OpenRoom,
  type Reply,
  type RoomList,
  type ServerEvents,
} from "@empire/protocol";
import { randomInt } from "node:crypto";
import { createServer } from "node:http";
import { Server, type DefaultEventsMap } from "socket.io";
import { ZodError, z } from "zod";
import { ROOM_LIFETIME } from "@empire/db";
import type { Accounts } from "./accounts";
import { createIceServers } from "./ice";
import { DEFAULT_TIMES, Room, RoomError, type Connection, type Times } from "./room";

/** Without letters and digits that look alike. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAX_ROOMS = 1000;
/** A player who sends more than this many messages in a second is ignored. */
const MAX_MESSAGES = 15;
const MAX_LISTED = 30;

/** The commit that Render has deployed, to see whether the server is up to date. */
const VERSION = process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? "local";

type Options = {
  origins: string[];
  times?: Times;
  sweepEvery?: number;
  ice?: ReturnType<typeof createIceServers>;
  /** Without a database everybody is a guest. */
  accounts?: Accounts;
};

export function createGameServer({
  origins,
  times = DEFAULT_TIMES,
  sweepEvery = 5000,
  ice = createIceServers(),
  accounts,
}: Options) {
  const rooms = new Map<string, Room>();
  /** Rooms on their way from the database. Two players may ask for the same one. */
  const waking = new Map<string, Promise<Room>>();
  const startedAt = Date.now();
  let isClosing = false;

  // Hosting services ask this address whether the server is alive.
  const http = createServer((_, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", rooms: rooms.size, version: VERSION }));
  });
  const io = new Server<ClientEvents, ServerEvents, DefaultEventsMap, { userId: string | null }>(http, {
    cors: { origin: origins },
    // CORS does not stop web sockets, so the page is checked here as well.
    allowRequest: (request, callback) => {
      const { origin } = request.headers;
      callback(null, origin === undefined || origins.includes(origin));
    },
    maxHttpBufferSize: 20_000,
    // A phone that vanished without a word is noticed after half a minute.
    pingInterval: 10_000,
    pingTimeout: 20_000,
  });

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    socket.data.userId = null;
    if (!accounts || typeof token !== "string") return next();
    // A wrong or old token is no reason to keep somebody from playing as a guest.
    void accounts
      .identify(token)
      .then((userId) => (socket.data.userId = userId))
      .finally(() => next());
  });

  function openRoom(isPublic: boolean): Room {
    if (rooms.size >= MAX_ROOMS) throw new RoomError("serverFull");
    let code;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    } while (rooms.has(code));
    const room = createRoom(code, isPublic);
    rooms.set(code, room);
    return room;
  }

  function createRoom(code: string, isPublic: boolean) {
    return new Room(code, isPublic, times, (result) => void accounts?.save(result));
  }

  /** Brings back a room that the server before this one has saved. */
  async function wakeRoom(code: string): Promise<Room> {
    // Later there is nothing left to find, and the database may sleep.
    const saved = Date.now() - startedAt < ROOM_LIFETIME ? await accounts?.takeRoom(code) : null;
    const room = createRoom(code, false);
    if (!saved || !room.restore(saved)) throw new RoomError("roomNotFound");
    rooms.set(code, room);
    return room;
  }

  /** Uses a room at once when it is open here, and otherwise looks for it in the database. */
  function withRoom<T>(code: string, use: (room: Room) => T): T | Promise<T> {
    const room = rooms.get(code);
    if (room) return use(room);
    let work = waking.get(code);
    if (!work) {
      work = wakeRoom(code).finally(() => waking.delete(code));
      waking.set(code, work);
    }
    return work.then(use);
  }

  /** Must come before the new seat, or a player could meet their own empty chair. */
  function leavePrevious(previous: z.output<typeof createRequest>["previous"]) {
    if (previous) rooms.get(previous.code)?.release(previous.token, previous.isSameTab);
  }

  /** The public rooms that wait for players, the fullest first. */
  function getOpenRooms(): OpenRoom[] {
    return [...rooms.values()]
      .flatMap((room) => room.getListing() ?? [])
      .sort((a, b) => b.players - a.players);
  }

  function listRooms(search: string): RoomList {
    const open = getOpenRooms();
    const wanted = search.trim().toLowerCase();
    const found = open.filter(({ host }) => host.toLowerCase().includes(wanted));
    return { rooms: found.slice(0, MAX_LISTED), total: open.length };
  }

  /** Strangers gather in one room instead of waiting alone in many. */
  function joinAnyRoom(name: string, connection: Connection, userId: string | null) {
    for (const { code } of getOpenRooms()) {
      const room = rooms.get(code)!;
      try {
        return { room, token: room.join(name, connection, userId) };
      } catch (error) {
        // Somebody there has the same name, so the next room is tried.
        if (!(error instanceof RoomError)) throw error;
      }
    }
    const room = openRoom(true);
    return { room, token: room.join(name, connection, userId) };
  }

  io.on("connection", (socket) => {
    let room: Room | null = null;
    let messages = 0;
    let second = 0;

    const connection: Connection = {
      send: (view) => socket.emit("room", view),
      chat: (messages) => socket.emit("chat", messages),
      signal: (from, description) => socket.emit("signal", from, description),
      replaced: () => {
        room = null;
        socket.emit("replaced");
      },
    };

    /** Runs a request and turns every expected error into a reply. */
    function answer<T extends object>(ack: unknown, run: () => T | Promise<T>) {
      if (typeof ack !== "function") return;
      const reply = ack as (reply: Reply<T>) => void;
      const now = Math.floor(Date.now() / 1000);
      messages = now === second ? messages + 1 : 1;
      second = now;
      const refuse = (error: unknown) => {
        if (error instanceof RoomError || error instanceof GameError)
          reply({ isOk: false, error: error.code });
        else {
          if (!(error instanceof ZodError)) console.error(error);
          reply({ isOk: false, error: "badRequest" });
        }
      };
      try {
        if (isClosing) throw new RoomError("noConnection");
        if (messages > MAX_MESSAGES) throw new RoomError("tooManyRequests");
        const result = run();
        if (result instanceof Promise) result.then((value) => reply({ isOk: true, ...value })).catch(refuse);
        else reply({ isOk: true, ...result });
      } catch (error) {
        refuse(error);
      }
    }

    function getRoom(): Room {
      if (!room) throw new RoomError("roomNotFound");
      return room;
    }

    function assertNoRoom() {
      if (room) throw new RoomError("badRequest");
    }

    /** Somebody may have gone while their room was on its way. */
    function assertHere() {
      assertNoRoom();
      if (!socket.connected) throw new RoomError("noConnection");
    }

    socket.on("createRoom", (request, ack) =>
      answer(ack, () => {
        assertNoRoom();
        const { name, isPublic, previous } = createRequest.parse(request);
        leavePrevious(previous);
        room = openRoom(isPublic);
        return { ticket: { code: room.code, token: room.join(name, connection, socket.data.userId) } };
      }),
    );

    socket.on("joinRoom", (request, ack) =>
      answer(ack, () => {
        assertNoRoom();
        const { code, name, previous } = joinRequest.parse(request);
        return withRoom(code, (found) => {
          assertHere();
          leavePrevious(previous);
          const token = found.join(name, connection, socket.data.userId);
          room = found;
          return { ticket: { code, token } };
        });
      }),
    );

    socket.on("resumeRoom", (request, ack) =>
      answer(ack, () => {
        assertNoRoom();
        const { code, token, isSameTab } = resumeRequest.parse(request);
        return withRoom(code, (found) => {
          assertHere();
          found.resume(token, isSameTab, connection);
          room = found;
          return {};
        });
      }),
    );

    socket.on("quickPlay", (request, ack) =>
      answer(ack, () => {
        assertNoRoom();
        const { name, previous } = quickRequest.parse(request);
        leavePrevious(previous);
        const joined = joinAnyRoom(name, connection, socket.data.userId);
        room = joined.room;
        return { ticket: { code: room.code, token: joined.token } };
      }),
    );

    socket.on("listRooms", (request, ack) =>
      answer(ack, () => listRooms(listRequest.parse(request).search)),
    );

    socket.on("setPublic", (isPublic, ack) =>
      answer(ack, () => {
        getRoom().setPublic(connection, z.boolean().parse(isPublic));
        return {};
      }),
    );

    socket.on("addBot", (name, ack) =>
      answer(ack, () => {
        getRoom().addBot(connection, playerName.parse(name));
        return {};
      }),
    );

    socket.on("removeBot", (seat, ack) =>
      answer(ack, () => {
        getRoom().removeBot(connection, z.number().int().parse(seat));
        return {};
      }),
    );

    socket.on("startGame", (ack) =>
      answer(ack, () => {
        getRoom().start(connection);
        return {};
      }),
    );

    socket.on("act", (action, ack) =>
      answer(ack, () => {
        getRoom().act(connection, onlineAction.parse(action));
        return {};
      }),
    );

    socket.on("say", (text, ack) =>
      answer(ack, () => {
        getRoom().say(connection, chatText.parse(text));
        return {};
      }),
    );

    socket.on("joinVoice", (ack) =>
      answer(ack, () => {
        getRoom().joinVoice(connection);
        return { iceServers: ice.get() };
      }),
    );

    socket.on("leaveVoice", (ack) =>
      answer(ack, () => {
        getRoom().leaveVoice(connection);
        return {};
      }),
    );

    socket.on("signal", (request, ack) =>
      answer(ack, () => {
        const { to, description } = signalRequest.parse(request);
        getRoom().signal(connection, to, description);
        return {};
      }),
    );

    socket.on("leaveRoom", (ack) =>
      answer(ack, () => {
        getRoom().leave(connection);
        room = null;
        return {};
      }),
    );

    socket.on("disconnect", (reason) =>
      // The web app says goodbye when its page is closed.
      room?.disconnect(connection, reason === "client namespace disconnect"),
    );
  });

  const sweeper = setInterval(() => {
    for (const [code, room] of rooms) {
      if (!room.sweep()) continue;
      room.close();
      rooms.delete(code);
    }
  }, sweepEvery);

  return {
    http,
    close: async () => {
      isClosing = true;
      clearInterval(sweeper);
      ice.close();
      for (const room of rooms.values()) room.close();
      // Before the players lose the connection, because then they ask the next server for the room.
      const saved = [...rooms].map(([code, room]) => ({ code, data: room.save() }));
      await accounts?.saveRooms(saved).catch((error: unknown) => {
        console.error("The rooms were not saved:", error instanceof Error ? error.message : error);
      });
      await io.close();
      await accounts?.close();
    },
  };
}
