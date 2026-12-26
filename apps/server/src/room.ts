import {
  GameError,
  applyAction,
  createGame,
  getActor,
  getIdleAction,
  leaveGame,
  rollDice,
  type Action,
  type Dice,
  type GameState,
} from "@empire/game";
import {
  MAX_PLAYERS,
  MAX_VOICES,
  type ChatMessage,
  type OnlineAction,
  type OnlineErrorCode,
  type OpenRoom,
  type RoomView,
  type VoiceDescription,
} from "@empire/protocol";
import type { GameResult } from "@empire/db";
import { randomBytes, randomInt } from "node:crypto";

/** Milliseconds. */
export type Times = {
  /** To decide something in your own turn. */
  turn: number;
  /** To bid or to answer a trade, while everybody waits. */
  quick: number;
  /** The same for a player without a connection. */
  absent: number;
  /** After this long a player who closed the page before the game loses the seat. A reload is faster. */
  closed: number;
  /** After this long without a connection a player is out. */
  leave: number;
  /** After this long without any player the room is closed. */
  empty: number;
};

export const DEFAULT_TIMES: Times = {
  turn: 120_000,
  quick: 45_000,
  absent: 30_000,
  closed: 15_000,
  leave: 5 * 60_000,
  empty: 15 * 60_000,
};

/** Somebody who comes later or reloads the page still sees this many messages. */
const CHAT_LIMIT = 50;
/** At most this many messages of one player in this time. */
const CHAT_BURST = 5;
const CHAT_TIME = 5000;

/** A game that ends sooner was not really played, and is not remembered. */
const MIN_ROLLS = 10;

/** The way to one browser. The room does not know about sockets. */
export type Connection = {
  send: (view: RoomView) => void;
  chat: (messages: ChatMessage[]) => void;
  signal: (from: number, description: VoiceDescription) => void;
  replaced: () => void;
};

type Seat = {
  name: string;
  token: string;
  connection: Connection | null;
  /** When the connection was lost. */
  lostAt: number;
  /** The page was closed or reloaded. Otherwise the phone may only be asleep. */
  hasClosed: boolean;
  hasLeft: boolean;
  /** When this player wrote the last messages. */
  saidAt: number[];
  voiceId: number | null;
  /** The account of the player, or null for a guest. */
  userId: string | null;
};

export class RoomError extends Error {
  constructor(public readonly code: OnlineErrorCode) {
    super(code);
  }
}

/** Unlike Math.random, nobody can work out the next number from earlier ones. */
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

/** One table: the players, their connections and the game. */
export class Room {
  private seats: Seat[] = [];
  private host = 0;
  private game: GameState | null = null;
  private lastRoll: Dice | null = null;
  private chat: ChatMessage[] = [];
  private lastVoiceId = 0;
  private startedAt = new Date();
  private rolls = 0;
  /** The seats of those who are bankrupt, in this order. */
  private losers: number[] = [];
  private timer: NodeJS.Timeout | undefined;
  /** When the player who has to act now got the turn. */
  private waitsSince = Date.now();
  private emptySince = Date.now();

  constructor(
    readonly code: string,
    private isPublic = false,
    private readonly times: Times = DEFAULT_TIMES,
    private readonly onEnd: (result: GameResult) => void = () => {},
  ) {}

  join(name: string, connection: Connection, userId: string | null = null): string {
    if (this.game) throw new RoomError("alreadyStarted");
    if (this.seats.length >= MAX_PLAYERS) throw new RoomError("roomFull");
    const isTaken = this.seats.some((seat) => seat.name.toLowerCase() === name.toLowerCase());
    if (isTaken) throw new RoomError("nameTaken");
    // Nobody can win against the own account from a second tab.
    const isTwice = this.seats.some((seat) => seat.userId === userId);
    const token = randomBytes(24).toString("base64url");
    this.seats.push({ name, token, connection, lostAt: 0, hasClosed: false, hasLeft: false, saidAt: [], voiceId: null,
      userId: isTwice ? null : userId,
    });
    connection.chat(this.chat);
    this.update();
    return token;
  }

  resume(token: string, isSameTab: boolean, connection: Connection) {
    const seat = this.seats.find((s) => s.token === token && !s.hasLeft);
    if (!seat) throw new RoomError("roomNotFound");
    if (seat.connection && !isSameTab) throw new RoomError("seatTaken");
    // When everybody was away, the others get their full time to come back.
    if (!this.hasConnections()) {
      for (const other of this.seats) other.lostAt = Date.now();
      this.waitsSince = Date.now();
    }
    const old = seat.connection;
    seat.connection = connection;
    seat.hasClosed = false;
    // The voice went from browser to browser, and this may be another one.
    seat.voiceId = null;
    old?.replaced();
    connection.chat(this.chat);
    this.update();
  }

  disconnect(connection: Connection, hasClosed: boolean) {
    const seat = this.seats.find((s) => s.connection === connection);
    if (!seat) return;
    seat.connection = null;
    seat.voiceId = null;
    seat.lostAt = Date.now();
    seat.hasClosed = hasClosed;
    if (!this.hasConnections()) this.emptySince = Date.now();
    this.update();
  }

  setPublic(connection: Connection, isPublic: boolean) {
    if (this.findSeat(connection) !== this.host) throw new RoomError("notHost");
    this.isPublic = isPublic;
    if (isPublic) for (const seat of this.seats) seat.voiceId = null;
    this.update();
  }

  /** What strangers see in the list of open games, or null when they cannot join. */
  getListing(): OpenRoom | null {
    const isOpen = this.isPublic && !this.game && this.seats.length < MAX_PLAYERS;
    if (!isOpen || !this.hasConnections()) return null;
    const players = this.seats.filter((seat) => seat.connection).length;
    return { code: this.code, host: this.seats[this.host]!.name, players };
  }

  start(connection: Connection) {
    if (this.findSeat(connection) !== this.host) throw new RoomError("notHost");
    if (this.game && this.game.phase !== "over") throw new RoomError("alreadyStarted");
    const present = this.seats.filter((seat) => seat.connection);
    if (present.length < 2) throw new RoomError("needMorePlayers");
    this.seats = present;
    this.host = this.findSeat(connection);
    this.startedAt = new Date();
    this.rolls = 0;
    this.losers = [];
    this.change(createGame(present.map((seat) => seat.name), secureRandom));
  }

  act(connection: Connection, action: OnlineAction) {
    if (!this.game) throw new RoomError("badRequest");
    if (this.game.phase !== "over" && this.findSeat(connection) !== getActor(this.game))
      throw new RoomError("notYourTurn");
    this.play(action.type === "roll" ? { type: "roll", dice: rollDice(secureRandom) } : action);
  }

  say(connection: Connection, text: string) {
    const seat = this.seats[this.findSeat(connection)]!;
    seat.saidAt = seat.saidAt.filter((time) => Date.now() - time < CHAT_TIME);
    if (seat.saidAt.length >= CHAT_BURST) throw new RoomError("tooManyRequests");
    seat.saidAt.push(Date.now());
    const message = { id: (this.chat.at(-1)?.id ?? 0) + 1, name: seat.name, text };
    this.chat = [...this.chat, message].slice(-CHAT_LIMIT);
    for (const other of this.seats) other.connection?.chat([message]);
  }

  /** Browsers that talk to each other learn each other's address, so strangers may not. */
  joinVoice(connection: Connection) {
    const seat = this.seats[this.findSeat(connection)]!;
    if (this.isPublic) throw new RoomError("voiceIsPrivate");
    const others = this.seats.filter((other) => other !== seat && other.voiceId !== null);
    if (others.length >= MAX_VOICES) throw new RoomError("voiceFull");
    seat.voiceId = ++this.lastVoiceId;
    this.update();
  }

  leaveVoice(connection: Connection) {
    this.seats[this.findSeat(connection)]!.voiceId = null;
    this.update();
  }

  /** Somebody who has just left the voice chat is no error. */
  signal(connection: Connection, to: number, description: VoiceDescription) {
    const from = this.seats[this.findSeat(connection)]!.voiceId;
    if (from === null) throw new RoomError("badRequest");
    this.seats.find((seat) => seat.voiceId === to)?.connection?.signal(from, description);
  }

  leave(connection: Connection) {
    this.remove(this.findSeat(connection));
    if (!this.hasConnections()) this.emptySince = Date.now();
  }

  /** Gives up the seat of somebody who goes to another room, unless another tab still plays there. */
  release(token: string, isSameTab: boolean) {
    const id = this.seats.findIndex((seat) => seat.token === token && !seat.hasLeft);
    const connection = this.seats[id]?.connection;
    if (id < 0 || (connection && !isSameTab)) return;
    this.remove(id);
    connection?.replaced();
    if (!this.hasConnections()) this.emptySince = Date.now();
  }

  /** Called now and then. Returns whether the room can be closed. */
  sweep(): boolean {
    const hasClosed = (seat: Seat) =>
      !this.game && seat.hasClosed && !seat.connection && Date.now() - seat.lostAt >= this.times.closed;
    for (let id; (id = this.seats.findIndex(hasClosed)) >= 0; ) this.remove(id);
    if (this.seats.every((seat) => seat.hasLeft)) return true;
    if (!this.hasConnections()) return Date.now() - this.emptySince >= this.times.empty;
    const isGone = (seat: Seat) =>
      !seat.hasLeft && !seat.connection && Date.now() - seat.lostAt >= this.times.leave;
    for (let id; (id = this.seats.findIndex(isGone)) >= 0; ) this.remove(id);
    return false;
  }

  close() {
    clearTimeout(this.timer);
  }

  private findSeat(connection: Connection): number {
    const id = this.seats.findIndex((seat) => seat.connection === connection);
    if (id < 0) throw new RoomError("roomNotFound");
    return id;
  }

  private hasConnections() {
    return this.seats.some((seat) => seat.connection);
  }

  private remove(id: number) {
    const seat = this.seats[id]!;
    if (!this.game) {
      this.seats.splice(id, 1);
      if (this.host > id) this.host--;
      else if (this.host === id) this.host = 0;
      this.update();
      return;
    }
    // The seats are the players of the game, so an empty one stays.
    seat.hasLeft = true;
    seat.voiceId = null;
    seat.connection = null;
    const isPlaying = this.game.phase !== "over" && !this.game.players[id]!.isBankrupt;
    if (isPlaying) this.change(leaveGame(this.game, id));
    else this.update();
  }

  private play(action: Action) {
    this.change(applyAction(this.game!, action), action.type === "roll" ? action.dice : null);
  }

  private change(game: GameState, roll: Dice | null = null) {
    game.players.forEach((player, id) => {
      if (player.isBankrupt && !this.losers.includes(id)) this.losers.push(id);
    });
    if (roll) this.rolls++;
    const hasEnded = game.phase === "over" && this.game?.phase !== "over";
    this.game = game;
    this.lastRoll = roll;
    this.waitsSince = Date.now();
    this.update();
    // Only the change itself is a roll, not the news about players after it.
    this.lastRoll = null;
    if (hasEnded && this.rolls >= MIN_ROLLS) this.onEnd(this.getResult());
  }

  private getResult(): GameResult {
    const winner = this.seats.findIndex((_, id) => !this.losers.includes(id));
    const order = [winner, ...[...this.losers].reverse()];
    return {
      startedAt: this.startedAt,
      endedAt: new Date(),
      players: order.map((id) => ({ name: this.seats[id]!.name, userId: this.seats[id]!.userId })),
    };
  }

  /** Until when the player who has to act may think, or null when nobody waits. */
  private getDeadline(): number | null {
    if (!this.game || this.game.phase === "over" || !this.hasConnections()) return null;
    const { turn, quick, absent } = this.times;
    const isQuick = this.game.trade !== null || this.game.auction !== null;
    const time = isQuick ? quick : turn;
    const isAbsent = !this.seats[getActor(this.game)]!.connection;
    return this.waitsSince + (isAbsent ? Math.min(absent, time) : time);
  }

  /** Tells everybody, and plays for a player who takes too long. */
  private update() {
    if (!this.seats[this.host]?.connection) {
      const next = this.seats.findIndex((seat) => seat.connection);
      if (next >= 0) this.host = next;
    }

    clearTimeout(this.timer);
    const deadline = this.getDeadline();
    const timeLeft = deadline === null ? null : Math.max(0, deadline - Date.now());
    if (timeLeft !== null) this.timer = setTimeout(() => this.playForAbsent(), timeLeft);

    this.seats.forEach((seat, id) => seat.connection?.send(this.getView(id, timeLeft)));
  }

  private playForAbsent() {
    try {
      this.play(getIdleAction(this.game!, rollDice(secureRandom)));
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      console.error("The idle move was not allowed:", error.code);
    }
  }

  private getView(seat: number, timeLeft: number | null): RoomView {
    return {
      code: this.code,
      seat,
      host: this.host,
      isPublic: this.isPublic,
      players: this.seats.map(({ name, connection, hasLeft, voiceId }) => ({
        name,
        isConnected: connection !== null,
        hasLeft,
        voiceId,
      })),
      game: this.game && { ...this.game, decks: { fortune: [], treasury: [] } },
      roll: this.lastRoll,
      secondsLeft: timeLeft === null ? null : Math.ceil(timeLeft / 1000),
    };
  }
}
