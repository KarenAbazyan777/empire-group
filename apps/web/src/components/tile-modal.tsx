"use client";

import {
  getActor,
  getTile,
  isOwnable,
  mortgageInterest,
  mortgageValue,
  whyNotBuild,
  whyNotMortgage,
  whyNotSellBuilding,
  whyNotUnmortgage,
  type GameState,
  type Tile,
} from "@empire/game";
import { getTileName, type Messages } from "@/i18n";
import { useGameStore } from "@/store/game-store";
import { useMessages } from "@/store/settings-store";
import { Button } from "./button";
import { Modal } from "./modal";
import { TileArt } from "./tile-art";
import { getArtColor, getTileBackground } from "./tile-style";

function getRows(t: Messages, tile: Tile): [string, string][] {
  switch (tile.type) {
    case "property":
      return [
        ...tile.rent.map((rent, i): [string, string] => [t.tile.rents[i]!, `$${rent}`]),
        [t.tile.groupRent, `$${tile.rent[0] * 2}`],
        [t.tile.buildingCost, `$${tile.houseCost}`],
      ];
    case "airport":
      return [1, 2, 3, 4].map((n) => [t.tile.rentWithOwned(n), `$${25 * 2 ** (n - 1)}`]);
    case "utility":
      return [
        [t.tile.rentWithOwned(1), t.tile.timesDice(4)],
        [t.tile.rentWithOwned(2), t.tile.timesDice(10)],
      ];
    default:
      return [];
  }
}

function getDescription(t: Messages, tile: Tile) {
  if (tile.type === "tax") return t.tile.tax(tile.amount);
  if (tile.type === "card") return t.tile.card;
  if (tile.type === "corner") return t.tile[tile.corner];
  return null;
}

type TileModalProps = { game: GameState; index: number; onClose: () => void };

export function TileModal({ game, index, onClose }: TileModalProps) {
  const t = useMessages();
  const tile = getTile(index);
  const isRolling = useGameStore((store) => store.roll !== null);
  const holding = game.holdings[index];
  const description = getDescription(t, tile);
  const visitors = game.players.filter((p) => p.position === index && !p.isBankrupt);

  return (
    <Modal title={getTileName(t, index)} onClose={onClose}>
      {/* On a phone on its side the prices stand next to the rest. */}
      <div className={isOwnable(tile) ? "phone-flat:grid phone-flat:grid-cols-2 phone-flat:grid-rows-[auto_1fr] phone-flat:gap-x-3" : ""}>
        <div>
          <div className="mb-3 overflow-hidden rounded-lg bg-paper-dark phone:mb-1.5">
            <TileArt tile={tile} className={`mx-auto h-20 py-2 phone:h-12 phone:py-1 phone-short:hidden phone-flat:h-9 ${getArtColor(tile)}`} />
            {tile.type === "property" && <div className={`h-4 phone:h-2.5 ${getTileBackground(tile)}`} />}
          </div>
          {visitors.length > 0 && (
            <p className="mb-2 text-sm text-stone-600 phone:mb-1 phone:text-xs">
              {t.tile.here}: {visitors.map((player) => player.name).join(", ")}
            </p>
          )}
          {description && <p>{description}</p>}
          {isOwnable(tile) && (
            <p className="mb-2 text-sm phone:mb-1 phone:text-xs">
              {holding ? t.tile.ownedBy(game.players[holding.owner]!.name) : t.tile.forSale(tile.price)}
              {holding?.isMortgaged && ` · ${t.tile.mortgaged}`}
            </p>
          )}
        </div>
        {isOwnable(tile) && (
          <>
            <table className="w-full self-start text-sm phone:text-xs phone-flat:row-span-2 phone-flat:text-[0.7rem]">
              <tbody>
                {[...getRows(t, tile), [t.tile.mortgage, `$${mortgageValue(index)}`]].map(([label, value]) => (
                  <tr key={label} className="border-b border-stone-200">
                    <th scope="row" className="py-1 text-left font-normal phone:py-[0.15rem] phone-flat:py-px">
                      {label}
                    </th>
                    <td className="text-right font-semibold">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {holding?.owner === getActor(game) && game.phase !== "over" && !isRolling && (
              <ManageButtons game={game} index={index} />
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function ManageButtons({ game, index }: { game: GameState; index: number }) {
  const t = useMessages();
  const act = useGameStore((store) => store.act);
  const actor = getActor(game);
  const tile = getTile(index);
  const holding = game.holdings[index]!;
  const hasDebt = game.debts.length > 0;

  if (game.auction && !hasDebt)
    return <p className="mt-3 text-sm text-stone-600">{t.errors.finishAuctionFirst}</p>;

  const buttons = [
    ...(tile.type === "property"
      ? [
          {
            type: "build" as const,
            label: t.tile.build(tile.houseCost),
            reason: hasDebt ? "payDebtFirst" as const : whyNotBuild(game, actor, index),
          },
          {
            type: "sellBuilding" as const,
            label: t.tile.sell(tile.houseCost / 2),
            reason: whyNotSellBuilding(game, actor, index),
          },
        ]
      : []),
    holding.isMortgaged
      ? {
          type: "unmortgage" as const,
          label: t.tile.payOff(mortgageValue(index) + mortgageInterest(index)),
          reason: hasDebt ? "payDebtFirst" as const : whyNotUnmortgage(game, actor, index),
        }
      : {
          type: "mortgage" as const,
          label: t.tile.mortgageFor(mortgageValue(index)),
          reason: whyNotMortgage(game, actor, index),
        },
  ];

  return (
    <ul className="mt-3 space-y-1.5 phone:mt-1.5 phone-flat:mt-0 phone-flat:space-y-1">
      {buttons.map(({ type, label, reason }) => (
        <li key={type} className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="shrink-0 phone:px-2 phone-flat:py-0.5 phone-flat:text-[0.65rem]"
            disabled={reason !== null}
            onClick={() => act({ type, tile: index })}
          >
            {label}
          </Button>
          {reason && <span className="text-xs text-stone-600 phone:text-[0.65rem] phone:leading-tight">{t.errors[reason]}</span>}
        </li>
      ))}
    </ul>
  );
}
