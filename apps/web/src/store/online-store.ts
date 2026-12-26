import type { ErrorCode } from "@empire/game";
import type {
  ChatMessage,
  ClientEvents,
  IceServer,
  OnlineErrorCode,
  RoomList,
  Reply,
  RoomView,
  ServerEvents,
  Ticket,
  VoiceDescription,
} from "@empire/protocol";
import { io, type Socket } from "socket.io-client";
import { create } from "zustand";
import { getGameToken } from "./account-store";
import { useGameStore } from "./game-store";

/** Without an address the online game is not offered. */
export const SERVER_URL =
  process.env.NEXT_PUBLIC_SERVER_URL ??
  (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");

const TICKET_KEY = "empire-group-room";
const MUTED_KEY = "empire-group-muted";
/** A free server falls asleep and needs about a minute to wake up. */
const WAKE_TIME = 90_000;
/** Milliseconds between two looks at the list of open games. */
const LIST_EVERY = 3000;
const CHAT_SHOWN = 200;

type OnlineStore = {
  /** `joining` is on the way to a room, `lost` waits for the connection to come back. */
  status: "offline" | "joining" | "connected" | "lost";
  room: Omit<RoomView, "game" | "roll" | "secondsLeft"> | null;
  /** When the server will play for the player who has to act, by the clock of this device. */
  deadline: number | null;
  /** The room code from the link that was opened. */
  invite: string | null;
  error: OnlineErrorCode | ErrorCode | null;
  /** Wakes the server, reads the link, and goes back to the room after a reload. */
  init: () => void;
  /** The public rooms, or null until the server has told them. */
  openRooms: RoomList | null;
  /** Keeps the list fresh until the returned function is called. */
  watchRooms: (search: string) => () => void;
  quickPlay: (name: string) => Promise<void>;
  create: (name: string, isPublic: boolean) => Promise<void>;
  join: (code: string, name: string) => Promise<void>;
  setPublic: (isPublic: boolean) => Promise<void>;
  addBot: (name: string) => Promise<void>;
  removeBot: (seat: number) => Promise<void>;
  start: () => Promise<void>;
  leave: () => void;
  chat: ChatMessage[];
  /** The number of the last message that was on the screen. */
  readId: number;
  markRead: () => void;
  /** The names of players whose messages this player does not want to see. Nobody else knows. */
  muted: string[];
  toggleMuted: (name: string) => void;
  joinVoice: () => Promise<Reply<{ iceServers: IceServer[] }>>;
  leaveVoice: () => void;
  signal: (to: number, description: VoiceDescription) => void;
  /** Returns the error, if there was one. */
  say: (text: string) => Promise<OnlineStore["error"]>;
  forgetInvite: () => void;
};

function setLinkCode(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set("room", code);
  else url.searchParams.delete("room");
  window.history.replaceState(null, "", url);
}

/** Only for this room and tab, so that a reload does not bring the messages back. */
function readMuted(code: string): string[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(MUTED_KEY) ?? "null") as { code: string; names: string[] } | null;
    return saved?.code === code ? saved.names : [];
  } catch {
    return [];
  }
}

/** The seat in this room, or in any. Two tabs may hold two seats, so the tab's own ticket comes first. */
function readTicket(code?: string): (Ticket & { isSameTab: boolean }) | undefined {
  for (const storage of [sessionStorage, localStorage]) {
    try {
      const ticket = JSON.parse(storage.getItem(TICKET_KEY) ?? "null") as Ticket | null;
      if (ticket && (!code || ticket.code === code)) return { ...ticket, isSameTab: storage === sessionStorage };
    } catch {
      // A broken entry is the same as none.
    }
  }
}

if (typeof window !== "undefined") {
  // Tells the server at once that the page is closed. Alone it would notice much later.
  window.addEventListener("pagehide", () => socket?.disconnect());
  // The browser may keep a page and show it again with the Back button.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) socket?.connect();
  });
}

let socket: Socket<ServerEvents, ClientEvents> | null = null;
let ticket: Ticket | null = null;
let isSending = false;
let onSignal: ServerEvents["signal"] = () => {};

/** The voice chat listens to what the other browsers say. */
export function setSignalListener(listener: ServerEvents["signal"]) {
  onSignal = listener;
}

export const useOnlineStore = create<OnlineStore>()((set, get) => {
  /** Sends a request and always gets a reply, also without a connection. */
  async function ask<T>(
    send: (socket: Socket<ServerEvents, ClientEvents>, ack: (reply: Reply<T>) => void) => void,
    time = WAKE_TIME,
  ): Promise<Reply<T>> {
    const current = getSocket();
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ isOk: false, error: "noConnection" }), time);
      send(current, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
    });
  }

  /** For the buttons in the room: only an error needs an answer. */
  async function tell(send: (socket: Socket<ServerEvents, ClientEvents>, ack: (reply: Reply) => void) => void) {
    const reply = await ask(send, 10_000);
    if (!reply.isOk) set({ error: reply.error });
  }

  function getSocket() {
    if (socket) return socket;
    socket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
      // Asked again for every new connection, because a token does not live long.
      auth: (send) => void getGameToken().then((token) => send(token ? { token } : {})),
    });

    socket.on("room", ({ game, roll, secondsLeft, ...room }) => {
      const store = useGameStore.getState();
      if (store.online?.seat !== room.seat) store.goOnline({ seat: room.seat, send });
      set({
        ...(!get().room && { muted: readMuted(room.code) }),
        room,
        status: "connected",
        error: null,
        deadline: secondsLeft === null ? null : Date.now() + secondsLeft * 1000,
      });
      useGameStore.getState().receive({ game, roll });
    });
    socket.on("chat", (messages) => {
      const { chat } = get();
      // After a lost connection the last messages come again.
      const lastId = chat.at(-1)?.id ?? 0;
      const fresh = messages.filter(({ id }) => id > lastId);
      if (fresh.length > 0) set({ chat: [...chat, ...fresh].slice(-CHAT_SHOWN) });
    });
    socket.on("signal", (from, description) => onSignal(from, description));
    socket.on("replaced", () => exit("seatTaken"));
    socket.on("connect", () => {
      if (get().status === "lost" && ticket) void resume(ticket, true);
    });
    socket.on("disconnect", (reason) => {
      if (get().status === "connected") set({ status: "lost" });
      // After any other reason the library connects again by itself.
      if (reason === "io server disconnect") socket?.connect();
    });
    return socket;
  }

  function send(action: Parameters<ClientEvents["act"]>[0]) {
    // A second click before the answer is not a second move.
    if (isSending) return;
    isSending = true;
    void ask((s, ack) => s.emit("act", action, ack), 10_000).then((reply) => {
      isSending = false;
      if (!reply.isOk) useGameStore.getState().setError(reply.error);
    });
  }

  async function enter(
    send: (socket: Socket<ServerEvents, ClientEvents>, ack: (reply: Reply<{ ticket: Ticket }>) => void) => void,
  ) {
    if (get().status !== "offline") return;
    set({ status: "joining", error: null });
    const reply = await ask(send);
    if (!reply.isOk) return exit(reply.error);
    ticket = reply.ticket;
    for (const storage of [sessionStorage, localStorage])
      storage.setItem(TICKET_KEY, JSON.stringify(ticket));
    setLinkCode(ticket.code);
    set({ invite: null });
  }

  async function resume(saved: Ticket, isSameTab: boolean) {
    const { code, token } = saved;
    const reply = await ask((s, ack) => s.emit("resumeRoom", { code, token, isSameTab }, ack));
    if (reply.isOk) {
      ticket = { code, token };
      sessionStorage.setItem(TICKET_KEY, JSON.stringify(ticket));
      set({ invite: null });
    } else if (reply.error === "seatTaken" && !isSameTab) {
      // Another tab of this browser plays that seat, so this one may join anew.
      ticket = null;
      set({ status: "offline", invite: code });
    } else {
      exit(reply.error);
    }
  }

  function exit(error: OnlineStore["error"] = null) {
    if (ticket) {
      sessionStorage.removeItem(TICKET_KEY);
      if (error !== "seatTaken") localStorage.removeItem(TICKET_KEY);
      setLinkCode(null);
    }
    ticket = null;
    isSending = false;
    socket?.disconnect();
    socket = null;
    set({ status: "offline", room: null, deadline: null, error, chat: [], readId: 0, muted: [] });
    if (useGameStore.getState().online) useGameStore.getState().goOffline();
  }

  return {
    status: "offline",
    room: null,
    deadline: null,
    invite: null,
    error: null,
    init: () => {
      // Wakes the server while the visitor is still looking at the first screen.
      if (SERVER_URL) void fetch(SERVER_URL, { mode: "no-cors" }).catch(() => {});
      const code = new URL(window.location.href).searchParams.get("room")?.toUpperCase();
      if (!code || !SERVER_URL || get().status !== "offline") return;
      const saved = readTicket(code);
      if (!saved) {
        set({ invite: code });
        return;
      }
      ticket = saved;
      set({ status: "joining" });
      void resume(saved, saved.isSameTab);
    },
    chat: [],
    readId: 0,
    markRead: () => set(({ chat }) => ({ readId: chat.at(-1)?.id ?? 0 })),
    muted: [],
    toggleMuted: (name) => {
      const { muted, room } = get();
      const names = muted.includes(name) ? muted.filter((other) => other !== name) : [...muted, name];
      sessionStorage.setItem(MUTED_KEY, JSON.stringify({ code: room?.code, names }));
      set({ muted: names });
    },
    joinVoice: () => ask((s, ack) => s.emit("joinVoice", ack), 10_000),
    leaveVoice: () => void ask((s, ack) => s.emit("leaveVoice", ack), 10_000),
    signal: (to, description) => void ask((s, ack) => s.emit("signal", { to, description }, ack), 10_000),
    say: async (text) => {
      const reply = await ask((s, ack) => s.emit("say", text, ack), 10_000);
      return reply.isOk ? null : reply.error;
    },
    openRooms: null,
    watchRooms: (search) => {
      let timer: ReturnType<typeof setTimeout>;
      let isWatching = true;
      async function look() {
        if (!document.hidden && get().status === "offline") {
          const reply = await ask<RoomList>((s, ack) => s.emit("listRooms", { search }, ack));
          if (!isWatching) return;
          set({ openRooms: reply.isOk ? reply : null });
        }
        timer = setTimeout(() => void look(), LIST_EVERY);
      }
      void look();
      return () => {
        isWatching = false;
        clearTimeout(timer);
      };
    },
    quickPlay: (name) =>
      enter((s, ack) => s.emit("quickPlay", { name, previous: readTicket() }, ack)),
    create: (name, isPublic) =>
      enter((s, ack) => s.emit("createRoom", { name, isPublic, previous: readTicket() }, ack)),
    join: (code, name) =>
      enter((s, ack) => s.emit("joinRoom", { code, name, previous: readTicket() }, ack)),
    setPublic: (isPublic) => tell((s, ack) => s.emit("setPublic", isPublic, ack)),
    addBot: (name) => tell((s, ack) => s.emit("addBot", name, ack)),
    removeBot: (seat) => tell((s, ack) => s.emit("removeBot", seat, ack)),
    start: () => tell((s, ack) => s.emit("startGame", ack)),
    leave: () => {
      const leaving = socket;
      // The connection is closed after the server has heard the goodbye.
      if (leaving?.connected) {
        socket = null;
        leaving.removeAllListeners();
        leaving.emit("leaveRoom", () => leaving.disconnect());
      }
      exit();
    },
    forgetInvite: () => {
      setLinkCode(null);
      set({ invite: null, error: null });
    },
  };
});

/** How many messages of the others have not been on the screen yet. */
export function useUnread() {
  return useOnlineStore(({ chat, readId, room, muted }) => {
    const ownName = room?.players[room.seat]?.name;
    return chat.filter(({ id, name }) => id > readId && name !== ownName && !muted.includes(name)).length;
  });
}
