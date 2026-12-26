"use client";

import { JAIL_POSITION, getActor, getOwnedTiles, getTile, type GameState } from "@empire/game";
import { useState } from "react";
import { getLogText } from "@/i18n";
import { useOnlineStore } from "@/store/online-store";
import { useMessages } from "@/store/settings-store";
import { Button } from "./button";
import { Chat, UnreadBadge } from "./chat";
import { LanguagePicker } from "./language-picker";
import { Piece } from "./pieces";
import { PIECE_COLORS, PLAYER_COLORS } from "./player-colors";
import { SoundButton } from "./sound-button";
import { TicketIcon, TileArt } from "./tile-art";
import { VoiceControls, VoiceMark } from "./voice";

const ICON = "ml-0.5 inline h-2.5 phone:mx-0 phone:h-[0.45rem] align-[-0.15em] [&_.fill-paper]:fill-panel";

type SidePanelProps = { game: GameState; onNewGame: () => void; onRules: () => void };

/** Players, and the game log or the chat, whose newest lines are visible without scrolling. Next to the board, or below it on tall screens. */
export function SidePanel({ game, onNewGame, onRules }: SidePanelProps) {
  const t = useMessages();
  const actor = getActor(game);
  const room = useOnlineStore((store) => store.room);
  const [showsChat, setShowsChat] = useState(false);
  const isAway = (id: number) => room?.players[id]?.isConnected === false;

  return (
    <aside className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-2 text-xs landscape:h-[calc(100dvh-1rem)] landscape:max-w-xs phone-flat:h-[calc(100dvh-0.5rem)] phone-flat:max-w-[min(20rem,85dvh)] phone-flat:gap-1">
      {/* Four in a row on upright screens. Phones get smaller cards, and there the chat needs their place. */}
      <ul className={`grid shrink-0 grid-cols-2 gap-1 portrait:grid-cols-4 phone:text-[0.65rem] phone:leading-tight ${room && showsChat ? "phone:hidden portrait:hidden" : ""}`}>
        {game.players.map((player, id) => (
          <li
            key={id}
            aria-current={id === actor}
            title={isAway(id) ? t.online.away : room?.seat === id ? t.online.you : undefined}
            className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1 rounded-lg border-2 px-1 py-1 phone:gap-x-0.5 phone:px-1 phone:py-0.5 ${id === actor ? "border-action shadow-[0_0_0_1px_var(--color-action)]" : "border-line"} ${room?.seat === id ? "bg-card-treasury" : "bg-panel"} ${player.isBankrupt ? "line-through opacity-50" : isAway(id) ? "border-dashed opacity-60" : ""}`}
          >
            <span
              aria-hidden
              className="row-span-2 w-4 phone:row-span-1 phone:row-start-2 phone:w-2"
            >
              <Piece color={PIECE_COLORS[id]!} />
            </span>
            <span className="truncate font-extrabold phone:col-span-2 phone:[font-stretch:80%] phone:row-start-1">
              {player.name}
              <VoiceMark seat={id} />
            </span>
            <span className="truncate font-bold text-accent">
              ${player.cash}
              {player.jailTurns !== null && (
                <TileArt tile={getTile(JAIL_POSITION)} className={ICON} />
              )}
              <span className="phone:hidden">
                <TileArt tile={getTile(39)} className={ICON} />
                {getOwnedTiles(game, id).length}
                {player.jailCards.length > 0 && (
                  <>
                    <TicketIcon className={ICON} />
                    {player.jailCards.length}
                  </>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {room && (
        <div className="-mb-1 flex shrink-0 gap-1 phone-flat:mb-0">
          <div role="tablist" className="flex min-w-0 flex-1 gap-1">
            {[false, true].map((chat) => (
              <button
                key={String(chat)}
                type="button"
                role="tab"
                aria-selected={showsChat === chat}
                onClick={() => setShowsChat(chat)}
                className="min-w-0 flex-1 cursor-pointer truncate rounded-lg border-2 border-line bg-panel px-2 phone:px-1 phone:[font-stretch:80%] py-1 font-extrabold text-text opacity-70 aria-selected:border-action aria-selected:opacity-100 phone-flat:py-0 phone-flat:text-[0.65rem]"
              >
                {chat ? t.online.chat : t.panel.log}
                {chat && !showsChat && <UnreadBadge />}
              </button>
            ))}
          </div>
          <VoiceControls />
        </div>
      )}
      {room && showsChat ? (
        <Chat className="flex-1" />
      ) : (
        <ol
          aria-label={t.panel.log}
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto rounded-lg border-2 border-line bg-panel p-2 phone-flat:p-1 phone-flat:text-[0.7rem] font-medium text-text"
        >
          {game.log.toReversed().map((event, i) => (
            <li key={game.log.length - i} className={`flex gap-1.5 ${i === 0 ? "font-extrabold" : ""}`}>
              <span
                aria-hidden
                className={`mt-1 size-2 shrink-0 rounded-full ${"player" in event ? PLAYER_COLORS[event.player] : "bg-brass"}`}
              />
              {getLogText(t, event, game.players)}
            </li>
          ))}
        </ol>
      )}
      <div className="flex shrink-0 gap-2 phone-flat:gap-1">
        <Button variant="ghost" className="flex-1 phone:px-1 phone-flat:py-1 phone-flat:text-[0.65rem]" onClick={onRules}>
          {t.rules.title}
        </Button>
        <Button variant="ghost" className="flex-1 phone:px-1 phone-flat:py-1 phone-flat:text-[0.65rem]" onClick={onNewGame}>
          {room ? t.online.leave : t.panel.newGame}
        </Button>
        <SoundButton className="phone:px-1.5 phone-flat:py-1" />
        <LanguagePicker />
      </div>
    </aside>
  );
}
