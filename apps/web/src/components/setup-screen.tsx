"use client";

import { BOARD } from "@empire/game";
import { useState, type FormEvent } from "react";
import { useGameStore } from "@/store/game-store";
import { useMessages } from "@/store/settings-store";
import { Button } from "./button";
import { Globe } from "./globe";
import { LanguagePicker } from "./language-picker";
import { Piece, PieceShading } from "./pieces";
import { PIECE_COLORS } from "./player-colors";
import { RulesModal } from "./rules-modal";
import { SoundButton } from "./sound-button";
import { TileArt } from "./tile-art";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const SKYLINE = BOARD.filter((tile) => tile.type === "property");

export function SetupScreen() {
  const start = useGameStore((store) => store.start);
  const t = useMessages();
  const [names, setNames] = useState(["", ""]);
  const [showsRules, setShowsRules] = useState(false);

  // An empty field means the default name, which depends on the language.
  const finalNames = names.map((name, i) => name.trim() || t.setup.player(i + 1));
  const isValid = new Set(finalNames).size === finalNames.length;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isValid) start(finalNames);
  }

  return (
    <main className="@container table-surface relative flex min-h-dvh flex-col items-center justify-center gap-4 overflow-hidden p-4 phone-flat:p-2 landscape:flex-row landscape:gap-[6vw]">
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
        <p className="mt-2 text-sm font-semibold text-text sm:mt-4 sm:text-lg phone-flat:mt-2 phone-flat:text-sm">{t.setup.intro}</p>
        <div className="mt-3 flex justify-center gap-2 landscape:justify-start">
          <Button variant="ghost" onClick={() => setShowsRules(true)}>
            {t.rules.title}
          </Button>
          <LanguagePicker />
          <SoundButton />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-sm space-y-3 phone-flat:space-y-2 phone-flat:border-t-4 phone-flat:p-2 rounded-2xl border-2 border-t-8 border-ink border-t-action bg-paper p-4 text-stone-900 shadow-2xl"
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
                className="w-full min-w-0 py-1.5 text-sm phone-flat:py-1 outline-none"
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

        <div className="flex flex-wrap justify-between gap-2">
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
      {showsRules && <RulesModal onClose={() => setShowsRules(false)} />}
    </main>
  );
}
