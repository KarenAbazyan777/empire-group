"use client";

import type { RoomView } from "@empire/protocol";
import { MAX_PLAYERS } from "@empire/protocol/limits";
import { useState } from "react";
import { getErrorText } from "@/i18n";
import { useOnlineStore } from "@/store/online-store";
import { useMessages } from "@/store/settings-store";
import { BotIcon } from "./bot-icon";
import { Button } from "./button";
import { Chat, UnreadBadge } from "./chat";
import { Piece } from "./pieces";
import { PIECE_COLORS } from "./player-colors";
import { VoiceControls, VoiceMark } from "./voice";

/** Buttons on phones that lie on their side. */
const LOW = "phone-flat:py-1";

type LobbyProps = { room: Pick<RoomView, "code" | "seat" | "host" | "players" | "isPublic"> };

/** The room before the game: who is here, and the link for the others. */
export function Lobby({ room }: LobbyProps) {
  const t = useMessages();
  const { start, leave, setPublic, addBot, removeBot, error } = useOnlineStore();
  const [isCopied, setCopied] = useState(false);
  const [showsChat, setShowsChat] = useState(false);
  const isHost = room.seat === room.host;

  function addNextBot() {
    const names = room.players.map((player) => player.name);
    let number = 1;
    while (names.includes(t.setup.bot(number))) number++;
    void addBot(t.setup.bot(number));
  }

  async function share() {
    const url = `${window.location.origin}/?room=${room.code}`;
    // Phones show their own list of apps to send it with.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: "Empire Group", url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(t.online.share, url);
    }
  }

  return (
    <div className="space-y-3 phone:space-y-2 phone-flat:space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          <span className="phone-flat:sr-only">{t.online.code}</span>{" "}
          <b className="text-xl tracking-widest text-accent select-all phone-flat:text-base">{room.code}</b>
        </p>
        <VoiceControls className="ml-auto h-7" />
        <Button variant="secondary" className={LOW} onClick={() => void share()}>
          {isCopied ? t.online.copied : t.online.share}
        </Button>
      </div>
      {showsChat ? (
        <Chat className="h-52 phone-flat:h-28 phone-short:h-40" />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2 phone:gap-1.5 phone-flat:gap-1">
            {room.players.map((player, seat) => (
              <li
                key={player.name}
                className={`flex min-w-0 items-center gap-1.5 rounded-lg border-2 bg-white px-1.5 py-1 text-sm phone-flat:py-0.5 ${seat === room.seat ? "border-action" : "border-stone-500"} ${player.isConnected ? "" : "opacity-50"}`}
              >
                <span aria-hidden className="w-4 shrink-0 phone-flat:w-3">
                  <Piece color={PIECE_COLORS[seat]!} />
                </span>
                <span className="truncate font-semibold">{player.name}</span>
                <VoiceMark seat={seat} />
                {player.isBot && isHost && (
                  <button
                    type="button"
                    aria-label={t.online.removeBot(player.name)}
                    onClick={() => void removeBot(seat)}
                    className="ml-auto cursor-pointer px-1 text-stone-500 hover:text-group-red"
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
          {(isHost || room.isPublic) && (
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold phone-flat:text-xs">
                <input
                  type="checkbox"
                  checked={room.isPublic}
                  disabled={!isHost}
                  onChange={(event) => void setPublic(event.target.checked)}
                  className="size-4 accent-action"
                />
                {t.online.isPublic}
              </label>
              {isHost && (
                <button
                  type="button"
                  disabled={room.players.length === MAX_PLAYERS}
                  aria-label={t.online.addBot}
                title={t.online.addBot}
                onClick={addNextBot}
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border-2 border-stone-500 bg-white px-2 py-0.5 text-xs font-extrabold hover:border-ink disabled:opacity-40 phone-flat:py-0"
                >
                  <BotIcon />
                <span className="phone:hidden">{t.online.addBot}</span>
                <span aria-hidden className="hidden phone:inline">
                  +
                </span>
                </button>
              )}
            </div>
          )}
          <p
            role="status"
            className={`text-xs text-stone-600 ${isHost && !error && room.players.length > 1 ? "phone-flat:hidden" : ""}`}
          >
            {error
              ? getErrorText(t, error)
              : room.players.length < 2
                ? t.online.waitForPlayers
                : isHost
                  ? t.online.count(room.players.length, MAX_PLAYERS)
                  : t.online.waitForHost(room.players[room.host]?.name ?? "")}
          </p>
        </>
      )}
      <div className="flex justify-between gap-2">
        <Button variant="secondary" className={LOW} onClick={leave}>
          {t.online.leave}
        </Button>
        <Button variant="secondary" className={LOW} aria-pressed={showsChat} onClick={() => setShowsChat(!showsChat)}>
          {showsChat ? t.online.players : t.online.chat}
          {!showsChat && <UnreadBadge />}
        </Button>
        {isHost && (
          <Button className={LOW} disabled={room.players.length < 2} onClick={() => void start()}>
            {t.setup.start}
          </Button>
        )}
      </div>
    </div>
  );
}
