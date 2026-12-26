import { getActor, getIdleAction, rollDice, type GameState } from "@empire/game";
import type { GameResult } from "@empire/db";
import type { ChatMessage, ClientEvents, OnlineAction, Reply, RoomView, ServerEvents, Ticket } from "@empire/protocol";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Accounts } from "./accounts";
import { DEFAULT_TIMES, type Times } from "./room";
import { createGameServer } from "./server";

const ORIGIN = "http://localhost:3000";

type Player = { socket: Socket<ServerEvents, ClientEvents>; views: RoomView[]; wasReplaced: boolean };

let cleanUp: (() => unknown)[] = [];
afterEach(async () => {
  for (const clean of cleanUp.reverse()) await clean();
  cleanUp = [];
});

async function startServer(times: Partial<Times> = {}, sweepEvery?: number, accounts?: Accounts) {
  const server = createGameServer({
    ...(accounts && { accounts }),
    origins: [ORIGIN],
    times: { ...DEFAULT_TIMES, ...times },
    ...(sweepEvery && { sweepEvery }),
  });
  await new Promise<void>((resolve) => server.http.listen(0, resolve));
  cleanUp.push(server.close);
  const { port } = server.http.address() as AddressInfo;
  return `http://localhost:${port}`;
}

function connect(url: string, origin = ORIGIN, token?: string): Player {
  const socket: Player["socket"] = io(url, {
    transports: ["websocket"],
    extraHeaders: { origin },
    reconnection: false,
    ...(token && { auth: { token } }),
  });
  const player: Player = { socket, views: [], wasReplaced: false };
  socket.on("room", (view) => player.views.push(view));
  socket.on("replaced", () => (player.wasReplaced = true));
  cleanUp.push(() => socket.disconnect());
  return player;
}

const last = (player: Player) => player.views.at(-1)!;
const game = (player: Player) => last(player).game as GameState;

function getTicket(reply: Reply<{ ticket: Ticket }>): Ticket {
  if (!reply.isOk) throw new Error(reply.error);
  return reply.ticket;
}

async function openTable(url: string, names: string[]) {
  const players = names.map(() => connect(url));
  const tickets: Ticket[] = [];
  for (const [i, { socket }] of players.entries()) {
    const reply =
      i === 0
        ? await socket.emitWithAck("createRoom", { name: names[i]!, isPublic: false })
        : await socket.emitWithAck("joinRoom", { code: tickets[0]!.code, name: names[i]! });
    tickets.push(getTicket(reply));
  }
  return { players, tickets };
}

async function startGame(url: string, names: string[]) {
  const table = await openTable(url, names);
  expect(await table.players[0]!.socket.emitWithAck("startGame")).toEqual({ isOk: true });
  await vi.waitFor(() => table.players.forEach((player) => expect(last(player).game).not.toBeNull()));
  const actor = table.players[getActor(game(table.players[0]!))]!;
  const other = table.players.find((player) => player !== actor)!;
  return { ...table, actor, other };
}

/** A database that only remembers rooms and results. */
function createStore(rooms: Map<string, unknown>, results: GameResult[] = []): Accounts {
  return {
    identify: async () => null,
    save: async (result) => void results.push(result),
    saveRooms: async (list) => list.forEach(({ code, data }) => rooms.set(code, JSON.parse(JSON.stringify(data)))),
    takeRoom: async (code) => {
      const data = rooms.get(code) ?? null;
      rooms.delete(code);
      return data;
    },
    close: async () => {},
  };
}

/** Plays carefully for one person until the game has seen this many rolls. */
async function playUntil(player: Player, rolls: number) {
  let done = 0;
  player.socket.on("room", (view) => void (view.roll && done++));
  while (done < rolls && game(player).phase !== "over") {
    if (getActor(game(player)) === last(player).seat) {
      const idle = getIdleAction(game(player), rollDice());
      await player.socket.emitWithAck("act", idle.type === "roll" ? { type: "roll" } : idle);
    }
    // The server allows only so many messages in a second.
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

describe("a computer player", () => {
  it("is added and removed by the host only, before the game", async () => {
    const { players } = await openTable(await startServer(), ["Anna", "David"]);
    const [anna, david] = players.map(({ socket }) => socket) as [Player["socket"], Player["socket"]];
    expect(await david.emitWithAck("addBot", "Bot 1")).toMatchObject({ error: "notHost" });
    expect(await anna.emitWithAck("addBot", "david")).toMatchObject({ error: "nameTaken" });
    expect(await anna.emitWithAck("addBot", "Bot 1")).toEqual({ isOk: true });
    await vi.waitFor(() => expect(last(players[1]!).players[2]).toMatchObject({ name: "Bot 1", isBot: true, isConnected: true }));
    expect(await anna.emitWithAck("removeBot", 1)).toMatchObject({ error: "badRequest" });
    expect(await anna.emitWithAck("removeBot", 2)).toEqual({ isOk: true });
    await anna.emitWithAck("startGame");
    expect(await anna.emitWithAck("addBot", "Bot 1")).toMatchObject({ error: "alreadyStarted" });
  });

  it("plays its own turns, without a clock", async () => {
    const { players } = await openTable(await startServer({ bot: 1, animation: 0 }), ["Anna"]);
    const [anna] = players as [Player];
    await anna.socket.emitWithAck("addBot", "Bot 1");
    expect(await anna.socket.emitWithAck("startGame")).toEqual({ isOk: true });
    await playUntil(anna, 8);
    const rolled = game(anna).log.filter((event) => event.type === "rolled" && event.player === 1);
    expect(rolled.length).toBeGreaterThan(1);
    const botViews = anna.views.filter(({ game }) => game && game.phase !== "over" && getActor(game) === 1);
    expect(botViews.every(({ secondsLeft }) => secondsLeft === null)).toBe(true);
  });
});

describe("a restart of the server", () => {
  it("keeps the game, the seats and the ticket", async () => {
    const rooms = new Map<string, unknown>();
    const first = createGameServer({ origins: [ORIGIN], accounts: createStore(rooms) });
    await new Promise<void>((resolve) => first.http.listen(0, resolve));
    const url = `http://localhost:${(first.http.address() as AddressInfo).port}`;
    const { players, tickets, actor } = await startGame(url, ["Anna", "David"]);
    await actor.socket.emitWithAck("act", { type: "roll" });
    await players[0]!.socket.emitWithAck("say", "Hello");
    await vi.waitFor(() => expect(last(players[0]!).roll).not.toBeNull());
    const before = game(players[0]!);
    await first.close();
    expect(rooms.size).toBe(1);

    const next = await startServer({}, undefined, createStore(rooms));
    const back = tickets.map(() => connect(next));
    const messages: ChatMessage[] = [];
    back[0]!.socket.on("chat", (list) => messages.push(...list));
    // Both ask at the same time, and still meet in one room.
    const replies = await Promise.all(
      back.map(({ socket }, i) => socket.emitWithAck("resumeRoom", { ...tickets[i]!, isSameTab: true })),
    );
    expect(replies).toEqual([{ isOk: true }, { isOk: true }]);
    await vi.waitFor(() => expect(last(back[0]!).players.every(({ isConnected }) => isConnected)).toBe(true));
    expect(game(back[0]!)).toEqual(before);
    expect(last(back[1]!).seat).toBe(1);
    // The browsers know the first message, and the next one must be newer.
    await back[1]!.socket.emitWithAck("say", "Here again");
    await vi.waitFor(() => expect(messages.map(({ id }) => id)).toEqual([2]));
    expect(await connect(next).socket.emitWithAck("joinRoom", { code: "ZZZZZ", name: "Leo" })).toMatchObject({ error: "roomNotFound" });
  });
});

describe("a room", () => {
  it("shows everybody who has joined", async () => {
    const { players } = await openTable(await startServer(), ["Anna", "David"]);
    await vi.waitFor(() => expect(last(players[0]!).players).toHaveLength(2));
    expect(last(players[0]!)).toMatchObject({ seat: 0, host: 0, game: null });
    expect(last(players[1]!)).toMatchObject({ seat: 1, host: 0 });
  });

  it("refuses wrong codes, taken names and bad messages", async () => {
    const url = await startServer();
    const { tickets } = await openTable(url, ["Anna"]);
    const { socket } = connect(url);
    const { code } = tickets[0]!;
    const error = (error: string) => ({ isOk: false, error });
    expect(await socket.emitWithAck("joinRoom", { code: "ZZZZZ", name: "Leo" })).toEqual(error("roomNotFound"));
    expect(await socket.emitWithAck("joinRoom", { code, name: "anna" })).toEqual(error("nameTaken"));
    expect(await socket.emitWithAck("joinRoom", { code, name: " " })).toEqual(error("badRequest"));
    expect(await socket.emitWithAck("createRoom", null as never)).toEqual(error("badRequest"));
    expect(await socket.emitWithAck("act", { type: "roll" })).toEqual(error("roomNotFound"));
    // The code may be typed in small letters.
    expect(await socket.emitWithAck("joinRoom", { code: code.toLowerCase(), name: "Leo" })).toMatchObject({ isOk: true });
  });

  it("is started by the host, with two players or more", async () => {
    const url = await startServer();
    const { players, tickets } = await openTable(url, ["Anna"]);
    expect(await players[0]!.socket.emitWithAck("startGame")).toMatchObject({ error: "needMorePlayers" });
    const { socket } = connect(url);
    await socket.emitWithAck("joinRoom", { code: tickets[0]!.code, name: "David" });
    expect(await socket.emitWithAck("startGame")).toMatchObject({ error: "notHost" });
  });

  it("gets a new host when the first one leaves", async () => {
    const { players } = await openTable(await startServer(), ["Anna", "David", "Leo"]);
    await players[0]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(last(players[1]!)).toMatchObject({ seat: 0, host: 0 }));
    expect(last(players[1]!).players).toHaveLength(2);
  });

  it("is found by strangers only when it is public and waits for players", async () => {
    const url = await startServer();
    const { players, tickets } = await openTable(url, ["Anna", "David"]);
    const stranger = connect(url);
    const list = async () => {
      const reply = await stranger.socket.emitWithAck("listRooms", { search: "" });
      return reply.isOk ? reply.rooms : null;
    };
    expect(await list()).toEqual([]);
    expect(await players[1]!.socket.emitWithAck("setPublic", true)).toMatchObject({ error: "notHost" });
    expect(await players[0]!.socket.emitWithAck("setPublic", true)).toEqual({ isOk: true });
    expect(await list()).toEqual([{ code: tickets[0]!.code, host: "Anna", players: 2 }]);

    await players[0]!.socket.emitWithAck("startGame");
    expect(await list()).toEqual([]);
  });

  it("gathers strangers who want a quick game", async () => {
    const url = await startServer();
    const quick = async (name: string) =>
      getTicket(await connect(url).socket.emitWithAck("quickPlay", { name })).code;
    const first = await quick("Anna");
    expect(await quick("David")).toBe(first);
    // The same name cannot sit at one table twice.
    expect(await quick("anna")).not.toBe(first);
    // The fuller room is filled first.
    expect(await quick("Leo")).toBe(first);
  });

  it("never brings strangers into a private room", async () => {
    const url = await startServer();
    const { tickets } = await openTable(url, ["Anna"]);
    const reply = await connect(url).socket.emitWithAck("quickPlay", { name: "Leo" });
    expect(getTicket(reply).code).not.toBe(tickets[0]!.code);
  });

  it("can be searched for by the name of its host", async () => {
    const url = await startServer();
    for (const name of ["Anna", "Hanna", "David"])
      await connect(url).socket.emitWithAck("createRoom", { name, isPublic: true });
    const reply = await connect(url).socket.emitWithAck("listRooms", { search: " ANN" });
    expect(reply).toMatchObject({ isOk: true, total: 3 });
    expect(reply.isOk && reply.rooms.map((room) => room.host).sort()).toEqual(["Anna", "Hanna"]);
  });

  it("cannot be opened from another web page", async () => {
    const { socket } = connect(await startServer(), "https://example.com");
    await expect(new Promise((_, reject) => socket.on("connect_error", reject))).rejects.toThrow();
  });

  it("stops a player who floods it", async () => {
    const { players } = await openTable(await startServer(), ["Anna"]);
    const replies = await Promise.all(
      Array.from({ length: 60 }, () => players[0]!.socket.emitWithAck("startGame")),
    );
    expect(replies.at(-1)).toMatchObject({ error: "tooManyRequests" });
  });
});

describe("an online game", () => {
  it("lets only the player whose turn it is act, and throws the dice itself", async () => {
    const { actor, other } = await startGame(await startServer(), ["Anna", "David"]);
    expect(await other.socket.emitWithAck("act", { type: "roll" })).toMatchObject({ error: "notYourTurn" });
    const cheat = { type: "roll", dice: [6, 6] } as unknown as OnlineAction;
    expect(await actor.socket.emitWithAck("act", cheat)).toMatchObject({ error: "badRequest" });

    expect(await actor.socket.emitWithAck("act", { type: "roll" })).toEqual({ isOk: true });
    await vi.waitFor(() => expect(last(other).roll).not.toBeNull());
    expect(last(other).roll).toEqual(game(other).dice);
  });

  it("never shows the next cards", async () => {
    const { players } = await startGame(await startServer(), ["Anna", "David"]);
    expect(game(players[0]!).decks).toEqual({ fortune: [], treasury: [] });
  });

  it("gives the seat back after a lost connection", async () => {
    const url = await startServer();
    const { players, tickets } = await startGame(url, ["Anna", "David"]);
    players[1]!.socket.disconnect();
    await vi.waitFor(() => expect(last(players[0]!).players[1]!.isConnected).toBe(false));

    const again = connect(url);
    expect(await again.socket.emitWithAck("resumeRoom", { ...tickets[1]!, isSameTab: true })).toEqual({ isOk: true });
    await vi.waitFor(() => expect(last(again)).toMatchObject({ seat: 1 }));
    expect(game(again).players).toHaveLength(2);
    await vi.waitFor(() => expect(last(players[0]!).players[1]!.isConnected).toBe(true));
  });

  it("keeps one browser tab per seat", async () => {
    const url = await startServer();
    const { players, tickets } = await startGame(url, ["Anna", "David"]);
    const tab = connect(url);
    expect(await tab.socket.emitWithAck("resumeRoom", { ...tickets[1]!, isSameTab: false })).toMatchObject({ error: "seatTaken" });
    expect(await tab.socket.emitWithAck("resumeRoom", { ...tickets[1]!, isSameTab: true })).toEqual({ isOk: true });
    await vi.waitFor(() => expect(players[1]!.wasReplaced).toBe(true));
    // The old tab closing must not take the seat away.
    players[1]!.socket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(last(players[0]!).players[1]!.isConnected).toBe(true);
  });

  it("goes on when a player leaves, and ends with the last one", async () => {
    const { players } = await startGame(await startServer(), ["Anna", "David", "Leo"]);
    await players[0]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(game(players[1]!).players[0]!.isBankrupt).toBe(true));
    expect(game(players[1]!).phase).not.toBe("over");
    await players[1]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(game(players[2]!)).toMatchObject({ phase: "over", current: 2 }));
  });

  it("can be played again by those who stayed", async () => {
    const { players } = await startGame(await startServer(), ["Anna", "David", "Leo"]);
    const [anna, david, leo] = players as [Player, Player, Player];
    // David stays at the table but is out, so the game ends without him leaving it.
    await leo.socket.emitWithAck("leaveRoom");
    expect(await anna.socket.emitWithAck("startGame")).toMatchObject({ error: "alreadyStarted" });
    await david.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(game(anna).phase).toBe("over"));
    expect(await anna.socket.emitWithAck("startGame")).toMatchObject({ error: "needMorePlayers" });
  });

  it("plays for somebody who does not answer", async () => {
    const { players } = await startGame(await startServer({ turn: 40, quick: 20 }), ["Anna", "David"]);
    await vi.waitFor(() => expect(game(players[0]!).log.filter((e) => e.type === "rolled").length).toBeGreaterThan(4), 5000);
  });

  it("removes a player who does not come back", async () => {
    const { players } = await startGame(await startServer({ leave: 60 }, 20), ["Anna", "David", "Leo"]);
    players[2]!.socket.disconnect();
    await vi.waitFor(() => expect(game(players[0]!).players[2]!.isBankrupt).toBe(true));
  });

  it("is closed when everybody is gone", async () => {
    const url = await startServer({ empty: 40 }, 20);
    const { players } = await startGame(url, ["Anna", "David"]);
    for (const { socket } of players) socket.disconnect();
    await vi.waitFor(async () => expect(await (await fetch(url)).json()).toMatchObject({ rooms: 0 }));
  });

  it("keeps all players at the same state for hundreds of moves", async () => {
    const { players } = await startGame(await startServer(), ["Anna", "David", "Leo"]);
    for (let i = 0; i < 300 && game(players[0]!).phase !== "over"; i++) {
      const before = players.map((player) => player.views.length);
      const state = game(players[0]!);
      const idle = getIdleAction(state, rollDice());
      const { current } = state;
      const canBuy = state.phase === "buy" && !state.auction && !state.debts.length;
      const action: OnlineAction =
        canBuy && state.players[current]!.cash > 450 ? { type: "buy" } : idle.type === "roll" ? { type: "roll" } : idle;
      let reply = await players[getActor(state)]!.socket.emitWithAck("act", action);
      // The test is faster than any person, so it has to slow down.
      while (!reply.isOk && reply.error === "tooManyRequests") {
        await new Promise((resolve) => setTimeout(resolve, 100));
        reply = await players[getActor(state)]!.socket.emitWithAck("act", action);
      }
      expect(reply).toEqual({ isOk: true });
      await vi.waitFor(() => players.forEach((p, n) => expect(p.views.length).toBeGreaterThan(before[n]!)), { interval: 1 });
      expect(game(players[1]!)).toEqual(game(players[0]!));
      expect(game(players[2]!)).toEqual(game(players[0]!));
    }
    expect(game(players[0]!).log.length).toBe(100);
  }, 30_000);
});

describe("a room before the game", () => {
  const getRooms = async (url: string) => (await (await fetch(url)).json()).rooms as number;

  it("disappears when its only player closes the page", async () => {
    const url = await startServer({ closed: 40 }, 20);
    const { players } = await openTable(url, ["Anna"]);
    players[0]!.socket.disconnect();
    await vi.waitFor(async () => expect(await getRooms(url)).toBe(0));
  });

  it("stays through a reload, and when a phone only falls asleep", async () => {
    const url = await startServer({ closed: 150 }, 20);
    const { players, tickets } = await openTable(url, ["Anna"]);
    players[0]!.socket.disconnect();
    const again = connect(url);
    expect(await again.socket.emitWithAck("resumeRoom", { ...tickets[0]!, isSameTab: true })).toEqual({ isOk: true });
    // The line is cut without a goodbye.
    again.socket.io.engine.close();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await getRooms(url)).toBe(1);
  });

  it("frees the seat of a player who closed the page", async () => {
    const { players } = await openTable(await startServer({ closed: 40 }, 20), ["Anna", "David"]);
    players[0]!.socket.disconnect();
    await vi.waitFor(() => expect(last(players[1]!)).toMatchObject({ seat: 0, host: 0, players: [{ name: "David" }] }));
  });

  it("is left by a player who opens another one", async () => {
    const url = await startServer({}, 20);
    const { players, tickets } = await openTable(url, ["Anna"]);
    players[0]!.socket.disconnect();
    await vi.waitFor(async () => {
      const previous = { ...tickets[0]!, isSameTab: false };
      const reply = await connect(url).socket.emitWithAck("createRoom", { name: "Anna", isPublic: true, previous });
      expect(getTicket(reply).code).not.toBe(tickets[0]!.code);
    });
    await vi.waitFor(async () => expect(await getRooms(url)).toBe(1));
  });

  it("is not left while another tab still sits there", async () => {
    const url = await startServer({}, 20);
    const { players, tickets } = await openTable(url, ["Anna"]);
    const previous = { ...tickets[0]!, isSameTab: false };
    await connect(url).socket.emitWithAck("createRoom", { name: "Anna", isPublic: false, previous });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await getRooms(url)).toBe(2);
    expect(players[0]!.wasReplaced).toBe(false);
  });
});

describe("the chat", () => {
  const listen = (player: Player) => {
    const heard: ChatMessage[] = [];
    player.socket.on("chat", (messages) => heard.push(...messages));
    return heard;
  };

  it("brings a message to everybody in the room, and to nobody else", async () => {
    const url = await startServer();
    const { players } = await openTable(url, ["Anna", "David"]);
    const { players: strangers } = await openTable(url, ["Leo"]);
    const [anna, david, leo] = [...players, ...strangers].map(listen);
    expect(await players[0]!.socket.emitWithAck("say", "  Hello\n\n all ")).toEqual({ isOk: true });
    await vi.waitFor(() => expect(david).toEqual([{ id: 1, name: "Anna", text: "Hello all" }]));
    expect(anna).toEqual(david);
    expect(leo).toEqual([]);
  });

  it("shows the last messages to somebody who comes later", async () => {
    const url = await startServer();
    const { players, tickets } = await openTable(url, ["Anna"]);
    await players[0]!.socket.emitWithAck("say", "Hello");
    const david = connect(url);
    const heard = listen(david);
    await david.socket.emitWithAck("joinRoom", { code: tickets[0]!.code, name: "David" });
    await vi.waitFor(() => expect(heard.map(({ text }) => text)).toEqual(["Hello"]));
  });

  it("refuses empty and long messages, a flood, and people without a room", async () => {
    const url = await startServer();
    const { socket } = (await openTable(url, ["Anna"])).players[0]!;
    expect(await connect(url).socket.emitWithAck("say", "Hello")).toMatchObject({ error: "roomNotFound" });
    expect(await socket.emitWithAck("say", " \n ")).toMatchObject({ error: "badRequest" });
    expect(await socket.emitWithAck("say", "a".repeat(201))).toMatchObject({ error: "badRequest" });
    for (let i = 0; i < 5; i++) expect(await socket.emitWithAck("say", `${i}`)).toEqual({ isOk: true });
    expect(await socket.emitWithAck("say", "more")).toMatchObject({ error: "tooManyRequests" });
  });
});

describe("the voice chat", () => {
  it("introduces two players to each other, and passes on what their browsers say", async () => {
    const { players } = await openTable(await startServer(), ["Anna", "David", "Leo"]);
    const [anna, david, leo] = players as [Player, Player, Player];
    expect(await anna.socket.emitWithAck("joinVoice")).toMatchObject({ isOk: true, iceServers: [{}] });
    await david.socket.emitWithAck("joinVoice");
    await vi.waitFor(() => expect(last(anna).players.map((p) => p.voiceId)).toEqual([1, 2, null]));

    const heard: unknown[] = [];
    for (const { socket } of [anna, leo]) socket.on("signal", (...signal) => heard.push(signal));
    const description = { type: "offer" as const, sdp: "v=0" };
    expect(await david.socket.emitWithAck("signal", { to: 1, description })).toEqual({ isOk: true });
    await vi.waitFor(() => expect(heard).toEqual([[2, description]]));
    // Who does not take part cannot send anything.
    expect(await leo.socket.emitWithAck("signal", { to: 1, description })).toMatchObject({ error: "badRequest" });

    await david.socket.emitWithAck("leaveVoice");
    await vi.waitFor(() => expect(last(anna).players[1]!.voiceId).toBeNull());
    anna.socket.disconnect();
    await vi.waitFor(() => expect(last(leo).players[0]!.voiceId).toBeNull());
  });

  it("is only for private rooms", async () => {
    const { players } = await openTable(await startServer(), ["Anna", "David"]);
    const [anna, david] = players as [Player, Player];
    await anna.socket.emitWithAck("joinVoice");
    await anna.socket.emitWithAck("setPublic", true);
    await vi.waitFor(() => expect(last(david).players[0]!.voiceId).toBeNull());
    expect(await david.socket.emitWithAck("joinVoice")).toMatchObject({ error: "voiceIsPrivate" });
  });

  it("has room for six", async () => {
    const { players } = await openTable(await startServer(), ["A", "B", "C", "D", "E", "F", "G"]);
    const replies = [];
    for (const { socket } of players) replies.push((await socket.emitWithAck("joinVoice")).isOk);
    expect(replies).toEqual([true, true, true, true, true, true, false]);
  });
});

describe("a player with an account", () => {
  async function playWithAccounts(tokens: (string | undefined)[], rolls: number) {
    const saved: GameResult[] = [];
    const accounts: Accounts = {
      identify: async (token) => (token.startsWith("token-of-") ? token.slice(9) : null),
      save: async (result) => void saved.push(result),
      saveRooms: async () => {},
      takeRoom: async () => null,
      close: async () => {},
    };
    const url = await startServer({}, undefined, accounts);
    const players = tokens.map((token) => connect(url, ORIGIN, token));
    const reply = await players[0]!.socket.emitWithAck("createRoom", { name: "P0", isPublic: false });
    const { code } = getTicket(reply);
    for (const [i, { socket }] of players.entries())
      if (i > 0) await socket.emitWithAck("joinRoom", { code, name: `P${i}` });
    await players[0]!.socket.emitWithAck("startGame");
    await vi.waitFor(() => players.forEach((player) => expect(last(player).game).not.toBeNull()));
    for (let done = 0; done < rolls; ) {
      const state = game(players[0]!);
      const idle = getIdleAction(state, rollDice());
      const before = players[0]!.views.length;
      const action: OnlineAction = idle.type === "roll" ? { type: "roll" } : idle;
      const answer = await players[getActor(state)]!.socket.emitWithAck("act", action);
      if (!answer.isOk) await new Promise((resolve) => setTimeout(resolve, 100));
      else {
        if (action.type === "roll") done++;
        await vi.waitFor(() => expect(players[0]!.views.length).toBeGreaterThan(before), { interval: 1 });
      }
    }
    return { players, saved };
  }

  it("has the finished game saved, with the winner first", async () => {
    const { players, saved } = await playWithAccounts(["token-of-anna", "wrong", "token-of-leo"], 12);
    await players[1]!.socket.emitWithAck("leaveRoom");
    expect(saved).toEqual([]);
    await players[0]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.players).toEqual([
      { name: "P2", userId: "leo" },
      { name: "P0", userId: "anna" },
      { name: "P1", userId: null },
    ]);
  });

  it("is not remembered for a game against the computer alone", async () => {
    const saved: GameResult[] = [];
    const accounts = createStore(new Map(), saved);
    const url = await startServer({ bot: 1, animation: 0 }, undefined, accounts);
    const { players } = await openTable(url, ["Anna"]);
    await players[0]!.socket.emitWithAck("addBot", "Bot 1");
    await players[0]!.socket.emitWithAck("startGame");
    await playUntil(players[0]!, 12);
    await players[0]!.socket.emitWithAck("leaveRoom");
    expect(saved).toEqual([]);
  });

  it("cannot win against the own account, or without playing", async () => {
    const twice = await playWithAccounts(["token-of-anna", "token-of-anna"], 12);
    await twice.players[0]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(twice.saved[0]?.players.map(({ userId }) => userId)).toEqual([null, "anna"]));

    const short = await playWithAccounts(["token-of-anna", "token-of-leo"], 2);
    await short.players[0]!.socket.emitWithAck("leaveRoom");
    await vi.waitFor(() => expect(game(short.players[1]!).phase).toBe("over"));
    expect(short.saved).toEqual([]);
  });
});
