"use client";

import { MAX_MESSAGE_LENGTH } from "@empire/protocol/limits";
import { useEffect, useState, type FormEvent } from "react";
import { getErrorText } from "@/i18n";
import { useOnlineStore, useUnread } from "@/store/online-store";
import { useMessages } from "@/store/settings-store";
import { PLAYER_COLORS } from "./player-colors";

/** The messages of the room and a field for a new one. It fills the height it is given. */
export function Chat({ className = "" }: { className?: string }) {
  const t = useMessages();
  const { chat, room, say, markRead, muted, toggleMuted } = useOnlineStore();
  const [text, setText] = useState("");
  const [error, setError] = useState<Awaited<ReturnType<typeof say>>>(null);

  const ownName = room?.players[room.seat]?.name;
  const shown = chat.filter(({ name }) => !muted.includes(name));

  // Whatever arrives while the chat is open has been read.
  useEffect(markRead, [chat, markRead]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setText("");
    const problem = await say(text);
    setError(problem);
    // Nobody likes to write the same thing twice.
    if (problem) setText((newer) => newer || text);
  }

  return (
    <div className={`flex min-h-0 flex-col gap-1 ${className}`}>
      {/* Upside down, which keeps the newest message in view at the bottom. */}
      <ol
        role="log"
        aria-label={t.online.chat}
        className="flex min-h-0 flex-1 flex-col-reverse gap-0.5 overflow-y-auto overscroll-contain rounded-lg border-2 border-line bg-panel p-2 text-xs font-medium text-text phone-flat:p-1 phone-flat:text-[0.7rem]"
      >
        {shown.length === 0 && <li className="m-auto text-center opacity-70">{t.online.noMessages}</li>}
        {shown.toReversed().map(({ id, name, text }) => {
          const seat = room?.players.findIndex((player) => player.name === name) ?? -1;
          return (
            <li key={id} className="flex gap-1.5">
              <span
                aria-hidden
                className={`mt-1 size-2 shrink-0 rounded-full ${PLAYER_COLORS[seat] ?? "bg-brass"}`}
              />
              <span className="min-w-0 wrap-anywhere">
                {name === ownName ? (
                  <b className="font-extrabold">
                    <bdi>{name}</bdi>:
                  </b>
                ) : (
                  <button
                    type="button"
                    title={t.online.mute}
                    aria-label={`${t.online.mute}: ${name}`}
                    onClick={() => toggleMuted(name)}
                    className="cursor-pointer font-extrabold"
                  >
                    <bdi>{name}</bdi>
                    <MuteIcon />:
                  </button>
                )}{" "}
                <bdi>{text}</bdi>
              </span>
            </li>
          );
        })}
      </ol>
      {muted.length > 0 && (
        <div className="flex shrink-0 gap-1 overflow-x-auto">
          {muted.map((name) => (
            <button
              key={name}
              type="button"
              title={t.online.unmute}
              aria-label={`${t.online.unmute}: ${name}`}
              onClick={() => toggleMuted(name)}
              className="shrink-0 cursor-pointer rounded-full border border-line bg-panel px-2 text-[0.65rem] font-bold text-text"
            >
              <s>
                <bdi>{name}</bdi>
              </s>
              <MuteIcon /> ✕
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="shrink-0 text-xs font-semibold text-accent">
          {getErrorText(t, error)}
        </p>
      )}
      <form onSubmit={(event) => void handleSubmit(event)} className="flex shrink-0 gap-1">
        {/* An iPhone zooms the page into a field with letters smaller than 16 pixels. */}
        <input
          aria-label={t.online.message}
          placeholder={t.online.message}
          value={text}
          maxLength={MAX_MESSAGE_LENGTH}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
          className="w-full min-w-0 rounded-lg border-2 border-line bg-white px-2 py-1 text-sm text-stone-900 outline-none focus:border-action phone-flat:py-0 pointer-coarse:text-base"
        />
        <button
          type="submit"
          aria-label={t.online.send}
          title={t.online.send}
          disabled={!text.trim()}
          className="shrink-0 cursor-pointer rounded-lg bg-action px-3 text-on-action disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M2 21 23 12 2 3v7l13 2-13 2z" />
          </svg>
        </button>
      </form>
    </div>
  );
}

/** A speech bubble that is crossed out. */
function MuteIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="mx-0.5 inline size-3.5 fill-none stroke-current stroke-2 align-[-0.2em] opacity-60"
    >
      <path d="M4 5h16v11H10l-4 4v-4H4zM3 3l18 18" />
    </svg>
  );
}

/** How many new messages wait. */
export function UnreadBadge() {
  const unread = useUnread();
  if (unread === 0) return null;
  return (
    <span className="ml-1 inline-block min-w-4 rounded-full bg-action px-1 text-center text-[0.65rem] leading-4 font-extrabold text-on-action">
      {unread > 9 ? "9+" : unread}
    </span>
  );
}
