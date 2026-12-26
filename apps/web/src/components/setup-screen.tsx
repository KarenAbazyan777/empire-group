"use client";

import { BOARD } from "@empire/game";
import { MAX_PLAYERS } from "@empire/protocol/limits";
import { useState, type FormEvent } from "react";
import { useGameStore } from "@/store/game-store";
import { SERVER_URL, useOnlineStore } from "@/store/online-store";
import { useMessages } from "@/store/settings-store";
import { AccountButton } from "./account";
import { Button } from "./button";
import { Globe } from "./globe";
import { LanguagePicker } from "./language-picker";
import { Lobby } from "./lobby";
import { OnlineForm } from "./online-form";
import { Piece, PieceShading } from "./pieces";
import { PIECE_COLORS } from "./player-colors";
import { RulesModal } from "./rules-modal";
import { SoundButton } from "./sound-button";
import { TileArt } from "./tile-art";

const MIN_PLAYERS = 2;
const SKYLINE = BOARD.filter((tile) => tile.type === "property");

export function SetupScreen() {
  const t = useMessages();
  const room = useOnlineStore((store) => store.room);
  // A link to a room, or a failed way back to one, opens the online side.
  const isInvited = useOnlineStore(
    (store) => store.invite !== null || store.status === "joining" || store.error !== null,
  );
  const [choice, setChoice] = useState<boolean | null>(null);
  const isOnline = SERVER_URL !== "" && (choice ?? isInvited);
  const [showsRules, setShowsRules] = useState(false);

  function setOnline(online: boolean) {
    setChoice(online);
    // Also brings back the game that was saved on this device.
    if (!online) useOnlineStore.getState().forgetInvite();
  }

  return (
    <main className="@container table-surface relative flex min-h-dvh flex-col items-center justify-center gap-4 overflow-hidden p-4 phone-short:gap-2 phone-short:p-2 phone-flat:px-2 phone-flat:py-1 landscape:flex-row landscape:gap-[6vw] phone-flat:gap-[2vw]">
      <PieceShading />
      <Globe className="absolute top-1/2 left-1/2 size-[130vmin] -translate-1/2 opacity-60" />
      {/* All the cities of the game along the horizon. */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-2 text-accent opacity-60 [&_.fill-paper]:fill-table">
        {SKYLINE.map((tile) => (
          <TileArt key={tile.name} tile={tile} className="h-10 shrink-0 sm:h-14" />
        ))}
      </div>

      <div className="relative max-w-md text-center landscape:text-left">
        <h1 className="font-display text-4xl leading-none font-black text-accent sm:text-6xl lg:text-7xl phone-flat:text-4xl">
          Empire Group
        </h1>
        <p className="mt-2 text-sm font-semibold text-text phone-short:hidden sm:mt-4 sm:text-lg phone-flat:mt-2 phone-flat:text-sm">{t.setup.intro}</p>
        <div className="mt-3 flex justify-center gap-2 landscape:justify-start">
          <Button variant="ghost" onClick={() => setShowsRules(true)}>
            {t.rules.title}
          </Button>
          <LanguagePicker />
          <SoundButton />
          {!room && <AccountButton />}
        </div>
      </div>

      <div className="relative w-full max-w-sm rounded-2xl border-2 border-t-8 border-ink border-t-action bg-paper p-4 text-stone-900 shadow-2xl phone-short:p-2 phone-flat:border-t-4 phone-flat:p-2">
        {room ? (
          <Lobby room={room} />
        ) : (
          <>
            {SERVER_URL && (
              <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg phone-short:mb-1.5 bg-paper-dark p-1 phone-flat:mb-1.5 phone-flat:p-0.5">
                {[false, true].map((online) => (
                  <button
                    key={String(online)}
                    type="button"
                    aria-pressed={isOnline === online}
                    onClick={() => setOnline(online)}
                    className="cursor-pointer rounded-md px-2 py-1.5 text-sm font-extrabold text-stone-600 phone:text-xs phone:whitespace-nowrap aria-pressed:bg-white aria-pressed:text-accent aria-pressed:shadow phone-flat:py-0.5"
                  >
                    {online ? t.online.online : t.online.oneDevice}
                  </button>
                ))}
              </div>
            )}
            {isOnline ? <OnlineForm /> : <LocalForm />}
          </>
        )}
      </div>
      {showsRules && <RulesModal onClose={() => setShowsRules(false)} />}
    </main>
  );
}

/** The names of the players who share this device. */
function LocalForm() {
  const start = useGameStore((store) => store.start);
  const t = useMessages();
  const [names, setNames] = useState(["", ""]);

  // An empty field means the default name, which depends on the language.
  const finalNames = names.map((name, i) => name.trim() || t.setup.player(i + 1));
  const isValid = new Set(finalNames).size === finalNames.length;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isValid) start(finalNames);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 phone-flat:space-y-1.5"
    >
      <ul className="grid grid-cols-2 gap-2 phone-flat:gap-1">
        {names.map((name, index) => (
          <li
            key={index}
            className="flex min-w-0 items-center gap-1.5 rounded-lg border-2 border-stone-500 bg-white px-1.5 focus-within:border-brass"
          >
            <span aria-hidden className="w-4 shrink-0">
              <Piece color={PIECE_COLORS[index]!} />
            </span>
            <input
              aria-label={t.setup.nameOf(index + 1)}
              placeholder={t.setup.player(index + 1)}
              value={name}
              maxLength={12}
              onChange={(event) =>
                setNames(names.map((old, i) => (i === index ? event.target.value : old)))
              }
              className="w-full min-w-0 py-1.5 text-sm phone-flat:py-0.5 outline-none"
            />
            {names.length > MIN_PLAYERS && (
              <button
                type="button"
                aria-label={t.setup.remove(index + 1)}
                onClick={() => setNames(names.filter((_, i) => i !== index))}
                className="cursor-pointer px-1 text-stone-500 hover:text-group-red"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>

      {!isValid && <p className="text-sm text-group-red">{t.setup.uniqueNames}</p>}

      <div className="flex flex-wrap justify-between gap-2 phone-flat:gap-1.5">
        <Button
          variant="secondary"
          disabled={names.length === MAX_PLAYERS}
          onClick={() => setNames([...names, ""])}
        >
          {t.setup.addPlayer}
        </Button>
        <Button type="submit" disabled={!isValid}>
          {t.setup.start}
        </Button>
      </div>
    </form>
  );
}
