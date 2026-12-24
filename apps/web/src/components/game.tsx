"use client";

import { useEffect, useState } from "react";
import { useGameStore } from "@/store/game-store";
import { MESSAGES } from "@/i18n";
import { useSettingsStore } from "@/store/settings-store";
import { ActionPanel } from "./action-panel";
import { Board } from "./board";
import { PieceShading } from "./pieces";
import { RulesModal } from "./rules-modal";
import { SetupScreen } from "./setup-screen";
import { SidePanel } from "./side-panel";
import { TileModal } from "./tile-modal";
import { TradeModal, TradeOfferModal } from "./trade-modal";
import { useRollAnimation } from "./use-roll-animation";
import { useSounds } from "./use-sounds";

type OpenModal = { type: "tile"; index: number } | { type: "trade" } | { type: "rules" } | null;

export function Game() {
  const game = useGameStore((store) => store.game);
  const quit = useGameStore((store) => store.quit);
  const locale = useSettingsStore((store) => store.locale);
  const { roll, moving, showsCard } = useRollAnimation();
  useSounds();
  const [modal, setModal] = useState<OpenModal>(null);
  const close = () => setModal(null);

  useEffect(() => {
    void useGameStore.persist.rehydrate();
    void useSettingsStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);

  // The saved game and language are only known in the browser.
  if (!locale) {
    return (
      <main className="flex min-h-dvh items-center table-surface justify-center">
        <h1 className="font-display text-4xl font-black text-accent">Empire Group</h1>
      </main>
    );
  }
  const t = MESSAGES[locale];


  if (!game) return <SetupScreen />;

  function handleNewGame() {
    if (window.confirm(t.panel.confirmNewGame)) quit();
  }

  return (
    <main className="flex h-dvh flex-col items-center gap-2 table-surface overflow-hidden p-2 phone-flat:p-1 landscape:flex-row landscape:justify-center">
      <PieceShading />
      <Board
        game={game}
        moving={moving}
        onSelectTile={(index) => setModal({ type: "tile", index })}>
        <ActionPanel
          game={game}
          roll={roll}
          showsCard={showsCard}
          onTrade={() => setModal({ type: "trade" })}
        />
      </Board>
      <SidePanel game={game} onNewGame={handleNewGame} onRules={() => setModal({ type: "rules" })} />
      {game.trade ? (
        <TradeOfferModal game={game} trade={game.trade} />
      ) : modal?.type === "tile" ? (
        <TileModal game={game} index={modal.index} onClose={close} />
      ) : modal?.type === "trade" ? (
        <TradeModal game={game} onClose={close} />
      ) : modal?.type === "rules" ? (
        <RulesModal onClose={close} />
      ) : null}
    </main>
  );
}
