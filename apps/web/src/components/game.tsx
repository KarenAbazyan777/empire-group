"use client";

import { Suspense, lazy, useEffect } from "react";
import { useGameStore } from "@/store/game-store";
import { useOnlineStore } from "@/store/online-store";
import { useSettingsStore } from "@/store/settings-store";
import { SetupScreen } from "./setup-screen";
import { useSounds } from "./use-sounds";

const loadGameView = () => import("./game-view");
const GameView = lazy(loadGameView);

export function Game() {
  const game = useGameStore((store) => store.game);
  const locale = useSettingsStore((store) => store.locale);
  const { room, invite, init } = useOnlineStore();
  // Here and not at the table, because a phone allows sound only after the first click.
  useSounds();

  useEffect(() => {
    void useGameStore.persist.rehydrate();
    void useSettingsStore.persist.rehydrate();
    init();
    // Fetched while the players write their names, so that the game starts at once.
    void loadGameView().catch(() => {});
  }, [init]);

  // An iPhone enlarges the page when a small field is touched. With this limit it does not,
  // and two fingers still can. Only there, because other phones would forbid the fingers too.
  useEffect(() => {
    if (!CSS.supports("-webkit-touch-callout", "none")) return;
    const viewport = document.querySelector<HTMLMetaElement>("meta[name=viewport]");
    if (viewport) viewport.content = "width=device-width, initial-scale=1, maximum-scale=1";
  }, []);

  useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);

  // The saved game and language are only known in the browser.
  if (!locale) return <Title />;

  // Somebody who opened an invitation sees it before their own saved game.
  if (!game || (invite && !room)) return <SetupScreen />;

  return (
    <Suspense fallback={<Title />}>
      <GameView game={game} />
    </Suspense>
  );
}

function Title() {
  return (
    <main className="flex min-h-dvh items-center table-surface justify-center">
      <h1 className="animate-pulse font-display text-4xl font-black text-accent">Empire Group</h1>
    </main>
  );
}
