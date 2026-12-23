"use client";

import {
  getActor,
  getOwnedTiles,
  getTile,
  hasBuildingsInGroup,
  whyNotTrade,
  type GameState,
  type PlayerId,
  type Trade,
  type TradeSide,
} from "@empire/game";
import { useState } from "react";
import { getTileName, type Messages } from "@/i18n";
import { useGameStore } from "@/store/game-store";
import { useMessages } from "@/store/settings-store";
import { Button } from "./button";
import { Modal } from "./modal";
import { getTileBackground } from "./tile-style";

const EMPTY_SIDE: TradeSide = { cash: 0, tiles: [], jailCards: 0 };

export function TradeModal({ game, onClose }: { game: GameState; onClose: () => void }) {
  const t = useMessages();
  const act = useGameStore((store) => store.act);
  const from = getActor(game);
  const others = game.players.flatMap((p, id) => (id !== from && !p.isBankrupt ? [id] : []));
  const [to, setTo] = useState<PlayerId>(others[0]!);
  const [give, setGive] = useState(EMPTY_SIDE);
  const [take, setTake] = useState(EMPTY_SIDE);
  const reason = whyNotTrade(game, from, { to, give, take });

  return (
    <Modal title={t.trade.title} onClose={onClose}>
      <label className="flex items-center gap-2 text-sm">
        {t.trade.with}
        <select
          value={to}
          onChange={(event) => {
            setTo(Number(event.target.value));
            setTake(EMPTY_SIDE);
          }}
          className="rounded-md border border-stone-300 px-2 py-1"
        >
          {others.map((id) => (
            <option key={id} value={id}>
              {game.players[id]!.name}
            </option>
          ))}
        </select>
      </label>
      <div className="my-3 grid grid-cols-2 gap-3 phone-flat:my-1">
        <SideEditor game={game} player={from} title={t.trade.youGive} side={give} onChange={setGive} />
        <SideEditor game={game} player={to} title={t.trade.youGet} side={take} onChange={setTake} />
      </div>
      {/* Stays in view when the list of cities is long. */}
      <div className="sticky bottom-0 flex items-center gap-2 bg-paper py-1.5 phone-flat:py-1">
        <Button
          disabled={reason !== null}
          onClick={() => {
            if (act({ type: "proposeTrade", to, give, take })) onClose();
          }}
        >
          {t.trade.send}
        </Button>
        {reason && <span className="text-xs text-stone-600">{t.errors[reason]}</span>}
      </div>
    </Modal>
  );
}

type SideEditorProps = {
  game: GameState;
  player: PlayerId;
  title: string;
  side: TradeSide;
  onChange: (side: TradeSide) => void;
};

function SideEditor({ game, player, title, side, onChange }: SideEditorProps) {
  const t = useMessages();
  const { cash, jailCards } = game.players[player]!;
  const tiles = getOwnedTiles(game, player);

  return (
    <fieldset className="min-w-0 space-y-1.5 text-sm phone:space-y-1 phone:text-xs">
      <legend className="font-semibold">{title}</legend>
      <label className="block">
        {t.trade.cash(cash)}
        <input
          type="number"
          min={0}
          max={cash}
          value={side.cash || ""}
          placeholder="0"
          onChange={(event) => onChange({ ...side, cash: Number(event.target.value) })}
          className="w-full rounded-md border border-stone-300 px-2 py-1"
        />
      </label>
      {jailCards.length > 0 && (
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={side.jailCards > 0}
            onChange={(event) => onChange({ ...side, jailCards: event.target.checked ? 1 : 0 })}
          />
          {t.trade.jailCard}
        </label>
      )}
      <div className="space-y-1.5 phone:space-y-1 phone-flat:grid phone-flat:grid-cols-2 phone-flat:gap-x-2 phone-flat:space-y-0">
        {tiles.map((index) => {
          const tile = getTile(index);
          return (
            <label key={index} className="flex min-w-0 items-center gap-1.5">
              <input
                type="checkbox"
                checked={side.tiles.includes(index)}
                disabled={hasBuildingsInGroup(game, index)}
                onChange={(event) =>
                  onChange({
                    ...side,
                    tiles: event.target.checked
                      ? [...side.tiles, index]
                      : side.tiles.filter((other) => other !== index),
                  })
                }
              />
              <span
                aria-hidden
                className={`size-2.5 shrink-0 rounded-xs ${getTileBackground(tile)}`}
              />
              <span className="truncate">{getTileName(t, index)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function describe(t: Messages, side: TradeSide): string {
  const parts = side.tiles.map((index) => getTileName(t, index));
  if (side.cash > 0) parts.unshift(`$${side.cash}`);
  if (side.jailCards > 0) parts.push(t.trade.jailCard);
  return parts.join(", ") || t.trade.nothing;
}

export function TradeOfferModal({ game, trade }: { game: GameState; trade: Trade }) {
  const t = useMessages();
  const act = useGameStore((store) => store.act);
  const from = game.players[trade.from]!.name;
  const to = game.players[trade.to]!.name;
  const answer = (accept: boolean) => act({ type: "answerTrade", accept });

  return (
    <Modal title={t.trade.offerFor(to)} onClose={() => answer(false)}>
      <p className="mb-2 text-sm text-stone-600">{t.trade.from(from)}</p>
      <p>
        {t.trade.youGet}: <b>{describe(t, trade.give)}</b>
      </p>
      <p>
        {t.trade.youGive}: <b>{describe(t, trade.take)}</b>
      </p>
      <div className="mt-4 flex gap-2">
        <Button onClick={() => answer(true)}>{t.trade.accept}</Button>
        <Button variant="secondary" onClick={() => answer(false)}>
          {t.trade.reject}
        </Button>
      </div>
    </Modal>
  );
}
