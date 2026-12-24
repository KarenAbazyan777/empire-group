"use client";

import {
  BAIL,
  getActor,
  getLiquidationValue,
  getOwnable,
  type GameState,
} from "@empire/game";
import { getCardText, getReasonText, getTileName } from "@/i18n";
import { useGameStore, type Roll } from "@/store/game-store";
import { useMessages } from "@/store/settings-store";
import { Button } from "./button";
import { Dice } from "./dice";
import { PLAYER_COLORS } from "./player-colors";

const BID_STEPS = [1, 10, 50, 100];

type ActionPanelProps = {
  game: GameState;
  /** The roll that is being animated. */
  roll: Roll | null;
  /** Whether the card of this roll is already open. */
  showsCard: boolean;
  onTrade: () => void;
};

/** The middle of the board: whose turn it is and what they can do. */
export function ActionPanel({ game, roll, showsCard, onTrade }: ActionPanelProps) {
  const t = useMessages();
  const error = useGameStore((store) => store.error);
  const actor = getActor(game);
  const player = game.players[actor]!;
  const dice = roll?.dice ?? game.dice;
  // Auctions and debts need the room, and by then the card has been seen.
  const openCard = game.auction || game.debts.length > 0 ? null : game.lastCard;
  const card = roll ? (showsCard ? roll.next.lastCard : null) : openCard;

  // The smallest phones cannot fit the dice next to these.
  const hasLongText = card !== null || game.debts.length > 0 || player.jailTurns !== null;

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-1.5 p-1.5 text-center text-xs font-semibold @max-[21rem]:gap-[1.9cqw] @max-[21rem]:p-[1.6cqw] @max-[21rem]:text-[3.9cqw] @xl:gap-3 @xl:text-base">
      <p className="flex max-w-full items-center gap-1.5 rounded-full border-2 border-line bg-panel px-3 font-display text-base font-black lining-nums shadow-md @max-[21rem]:px-[3.5cqw] @max-[21rem]:text-[5cqw] @xl:px-5 @xl:py-1 @xl:text-3xl">
        <span
          aria-hidden
          className={`size-3 shrink-0 rounded-full @max-[21rem]:size-[3.5cqw] ring-2 ring-white @xl:size-4 ${PLAYER_COLORS[actor]}`}
        />
        <span className="min-w-0 truncate">{player.name}</span>
        <span className="font-sans text-[0.85em] font-extrabold text-accent">${player.cash}</span>
      </p>
      {dice && game.phase !== "over" && (
        <div className={!roll && hasLongText ? "@max-[21rem]:hidden" : ""}>
          {/* The key starts the animation again when the same numbers come up. */}
          <Dice key={roll ? "rolling" : "resting"} dice={dice} isRolling={roll !== null} />
        </div>
      )}
      {card && (
        <p className={`max-w-sm rounded-lg border-2 border-ink px-2 py-1 font-bold text-ink shadow-lg @max-[21rem]:px-[1.3cqw] @max-[21rem]:py-[0.6cqw] @max-[21rem]:leading-tight @max-[21rem]:font-semibold @xl:px-4 @xl:py-3 ${card.deck === "fortune" ? "bg-card-fortune" : "bg-card-treasury"}`}>
          {getCardText(t, card.deck, card.card)}
        </p>
      )}
      {!roll && <Actions game={game} onTrade={onTrade} />}
      {error && (
        <p role="alert" className="text-accent">
          {t.errors[error]}
        </p>
      )}
    </div>
  );
}

function Actions({ game, onTrade }: { game: GameState; onTrade: () => void }) {
  const act = useGameStore((store) => store.act);
  const startRoll = useGameStore((store) => store.startRoll);
  const t = useMessages();
  const actor = getActor(game);
  const player = game.players[actor]!;
  const debt = game.debts[0];

  const tradeButton = (
    <Button variant="secondary" onClick={onTrade}>
      {t.actions.trade}
    </Button>
  );

  if (game.phase === "over")
    return (
      <p className="font-display text-xl font-bold text-accent @xl:text-4xl">
        {t.status.wins}
      </p>
    );
  if (game.trade) return <p>{t.status.mustAnswerTrade}</p>;

  if (debt) {
    const isLost = getLiquidationValue(game, actor) < debt.amount;
    return (
      <>
        <p>
          {t.status.owes(debt.amount, getReasonText(t, debt.reason))}{" "}
          {isLost
            ? t.status.nothingToSell
            : t.status.raiseMoney}
        </p>
        <div className="flex flex-wrap justify-center gap-2 @max-[21rem]:gap-[1.9cqw]">
          {tradeButton}
          {isLost && (
            <Button variant="danger" onClick={() => act({ type: "declareBankruptcy" })}>
              {t.actions.bankrupt}
            </Button>
          )}
        </div>
      </>
    );
  }

  if (game.auction) {
    const { bid, bidder, tile } = game.auction;
    return (
      <>
        <p>
          {t.actions.auction} · <b>{getTileName(t, tile)}</b>
          <br />
          {bidder === null ? t.status.noBids : t.status.highestBid(game.players[bidder]!.name, bid)}
        </p>
        <div className="flex flex-wrap justify-center gap-1.5 @max-[21rem]:gap-[1.9cqw]">
          {BID_STEPS.map((step) => (
            <Button
              key={step}
              disabled={bid + step > player.cash}
              onClick={() => act({ type: "bid", amount: bid + step })}
            >
              ${bid + step}
            </Button>
          ))}
          <Button variant="secondary" onClick={() => act({ type: "passBid" })}>
            {t.actions.pass}
          </Button>
        </div>
      </>
    );
  }

  if (game.phase === "buy") {
    const tile = getOwnable(player.position);
    return (
      <>
        <p>
          {t.status.forSale} · <b>{getTileName(t, player.position)}</b>
        </p>
        <div className="flex flex-wrap justify-center gap-1.5 @max-[21rem]:gap-[1.9cqw]">
          <Button disabled={player.cash < tile.price} onClick={() => act({ type: "buy" })}>
            {t.actions.buyFor(tile.price)}
          </Button>
          <Button variant="secondary" onClick={() => act({ type: "declineBuy" })}>
            {t.actions.auction}
          </Button>
        </div>
      </>
    );
  }

  if (game.phase === "end") {
    return (
      <div className="flex gap-1.5 @max-[21rem]:gap-[1.9cqw]">
        <Button onClick={() => act({ type: "endTurn" })}>{t.actions.endTurn}</Button>
        {tradeButton}
      </div>
    );
  }

  const isInJail = player.jailTurns !== null;
  return (
    <>
      {isInJail && <p>{t.status.inJail}</p>}
      {game.rollsAgain && <p>{t.status.rollAgain}</p>}
      <div className="flex flex-wrap justify-center gap-1.5 @max-[21rem]:gap-[1.9cqw]">
        <Button onClick={startRoll}>{t.actions.roll}</Button>
        {isInJail && (
          <Button
            variant="secondary"
            disabled={player.cash < BAIL}
            onClick={() => act({ type: "payBail" })}
          >
            {t.actions.payBail(BAIL)}
          </Button>
        )}
        {isInJail && player.jailCards.length > 0 && (
          <Button variant="secondary" onClick={() => act({ type: "useJailCard" })}>
            {t.actions.useCard}
          </Button>
        )}
        {tradeButton}
      </div>
    </>
  );
}
