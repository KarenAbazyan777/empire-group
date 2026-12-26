import type { Action, Dice, ErrorCode, GameState } from "@empire/game";
import { z } from "zod";
import { CODE_LENGTH, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, MAX_PLAYERS } from "./limits";

/** What the web app and the server say to each other. */

export * from "./limits";

// ---------- From the player. The server trusts nothing, so all of it is checked. ----------

const amount = z.number().int().min(0).max(1_000_000);
const tile = z.number().int().min(0).max(39);
const tradeSide = z.strictObject({
  cash: amount,
  tiles: z.array(tile).max(28),
  jailCards: z.number().int().min(0).max(2),
});

/** The same as the actions of the game, but the server throws the dice. */
export type OnlineAction = Exclude<Action, { type: "roll" }> | { type: "roll" };

export const onlineAction: z.ZodType<OnlineAction> = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("roll") }),
  z.strictObject({ type: z.literal("payBail") }),
  z.strictObject({ type: z.literal("useJailCard") }),
  z.strictObject({ type: z.literal("buy") }),
  z.strictObject({ type: z.literal("declineBuy") }),
  z.strictObject({ type: z.literal("bid"), amount }),
  z.strictObject({ type: z.literal("passBid") }),
  z.strictObject({ type: z.literal("build"), tile }),
  z.strictObject({ type: z.literal("sellBuilding"), tile }),
  z.strictObject({ type: z.literal("mortgage"), tile }),
  z.strictObject({ type: z.literal("unmortgage"), tile }),
  z.strictObject({
    type: z.literal("proposeTrade"),
    to: z.number().int().min(0).max(MAX_PLAYERS - 1),
    give: tradeSide,
    take: tradeSide,
  }),
  z.strictObject({ type: z.literal("answerTrade"), accept: z.boolean() }),
  z.strictObject({ type: z.literal("declareBankruptcy") }),
  z.strictObject({ type: z.literal("endTurn") }),
]);

export const playerName = z.string().trim().min(1).max(MAX_NAME_LENGTH);
const code = z.string().trim().toUpperCase().length(CODE_LENGTH);

/** One line, so that nobody can push the others out of the window with empty lines. */
export const chatText = z
  .string()
  .max(MAX_MESSAGE_LENGTH)
  .transform((text) => text.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1));
/** How two browsers find each other for the voice. The server only passes it on. */
export const signalRequest = z.strictObject({
  to: z.number().int(),
  description: z.strictObject({ type: z.enum(["offer", "answer"]), sdp: z.string().max(15_000) }),
});
export type VoiceDescription = z.output<typeof signalRequest>["description"];
export const listRequest = z.strictObject({ search: z.string().max(MAX_NAME_LENGTH) });
export const resumeRequest = z.strictObject({
  code,
  token: z.string().max(64),
  /** Whether the seat may be taken over from a connection that still looks alive. */
  isSameTab: z.boolean(),
});

/** The seat this browser had before. Whoever goes to another room gives it up. */
const previous = resumeRequest.optional();
export const createRequest = z.strictObject({ name: playerName, isPublic: z.boolean(), previous });
export const quickRequest = z.strictObject({ name: playerName, previous });
export const joinRequest = z.strictObject({ code, name: playerName, previous });

// ---------- From the server ----------

export type OnlineErrorCode =
  | "badRequest"
  | "tooManyRequests"
  | "serverFull"
  | "roomNotFound"
  | "roomFull"
  | "alreadyStarted"
  | "nameTaken"
  | "seatTaken"
  | "notHost"
  | "needMorePlayers"
  | "notYourTurn"
  | "voiceFull"
  | "voiceIsPrivate"
  | "noConnection";

export type Reply<T = object> =
  | ({ isOk: true } & T)
  | { isOk: false; error: OnlineErrorCode | ErrorCode };

export type RoomPlayer = {
  name: string;
  /** The computer plays this seat. */
  isBot: boolean;
  isConnected: boolean;
  hasLeft: boolean;
  /** A new number every time the player joins the voice chat, or null outside of it. */
  voiceId: number | null;
};

/** Everything one player may know about the room. */
export type RoomView = {
  code: string;
  /** The index of this player, also in the game. */
  seat: number;
  host: number;
  /** Whether strangers find the room in the list of open games. */
  isPublic: boolean;
  players: RoomPlayer[];
  /** The decks are empty, because nobody may know the next cards. */
  game: GameState | null;
  /** The dice, when the last thing that happened was a roll. */
  roll: Dice | null;
  /** Until the server plays for the player who has to act. */
  secondsLeft: number | null;
};

/** The number grows by one with every message in the room. */
export type ChatMessage = { id: number; name: string; text: string };

/** The servers that help two browsers to connect, in the form that WebRTC takes. */
export type IceServer = { urls: string | string[]; username?: string; credential?: string };

/** A public room that waits for players. */
export type OpenRoom = { code: string; host: string; players: number };

/** The fullest rooms come first. `total` counts all of them, also those not sent. */
export type RoomList = { rooms: OpenRoom[]; total: number };

/** The secret that lets a player come back to the same seat. */
export type Ticket = { code: string; token: string };

type Ack<T = object> = (reply: Reply<T>) => void;

export type ClientEvents = {
  createRoom: (request: z.input<typeof createRequest>, ack: Ack<{ ticket: Ticket }>) => void;
  joinRoom: (request: z.input<typeof joinRequest>, ack: Ack<{ ticket: Ticket }>) => void;
  resumeRoom: (request: z.input<typeof resumeRequest>, ack: Ack) => void;
  /** Joins the fullest public room, or opens one when there is none. */
  quickPlay: (request: z.input<typeof quickRequest>, ack: Ack<{ ticket: Ticket }>) => void;
  listRooms: (request: z.input<typeof listRequest>, ack: Ack<RoomList>) => void;
  setPublic: (isPublic: boolean, ack: Ack) => void;
  /** Only the host, and only before the game. */
  addBot: (name: string, ack: Ack) => void;
  removeBot: (seat: number, ack: Ack) => void;
  startGame: (ack: Ack) => void;
  act: (action: OnlineAction, ack: Ack) => void;
  say: (text: string, ack: Ack) => void;
  joinVoice: (ack: Ack<{ iceServers: IceServer[] }>) => void;
  leaveVoice: (ack: Ack) => void;
  signal: (request: z.input<typeof signalRequest>, ack: Ack) => void;
  leaveRoom: (ack: Ack) => void;
};

export type ServerEvents = {
  room: (view: RoomView) => void;
  /** A new message, or the last ones for somebody who has just come. */
  chat: (messages: ChatMessage[]) => void;
  signal: (from: number, description: VoiceDescription) => void;
  /** The same seat was opened somewhere else. */
  replaced: () => void;
};
