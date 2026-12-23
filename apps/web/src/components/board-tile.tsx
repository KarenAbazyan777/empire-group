"use client";

import { HOTEL, type Holding, type Tile } from "@empire/game";
import { getShortTileName } from "@/i18n";
import { useMessages } from "@/store/settings-store";
import { PLAYER_COLORS } from "./player-colors";
import { TileArt } from "./tile-art";
import { getArtColor, getTileAmount, getTileBackground } from "./tile-style";

export type BoardSide = "top" | "right" | "bottom" | "left";

/** The colour bar always faces the middle of the board, the owner's line the edge. */
const DIRECTION: Record<BoardSide, string> = {
  top: "flex-col-reverse",
  right: "flex-row",
  bottom: "flex-col",
  left: "flex-row-reverse",
};

type BoardTileProps = {
  index: number;
  tile: Tile;
  side: BoardSide;
  holding: Holding | undefined;
  onSelect: () => void;
};

function Buildings({ houses, isUpright }: { houses: number; isUpright: boolean }) {
  if (houses === HOTEL)
    return (
      <span
        className={`house bg-[#c4121c] ${isUpright ? "h-[1.5cqw] w-[3cqw] @max-xl:h-[2cqw]" : "h-[2.4cqw] w-[1.5cqw] @max-xl:w-[2cqw]"}`}
      />
    );
  return Array.from({ length: houses }, (_, i) => (
    <span key={i} className="house size-[1.3cqw] bg-[#0b6b2f] @max-xl:size-[1.5cqw]" />
  ));
}

export function BoardTile({ index, tile, side, holding, onSelect }: BoardTileProps) {
  const t = useMessages();
  const amount = getTileAmount(tile);
  const isCity = tile.type === "property";
  const isUpright = side === "top" || side === "bottom";
  // Small boards have room for either the picture or the name.
  const smallName = !isCity
    ? "@max-xl:sr-only"
    : isUpright
      ? "@max-xl:max-h-full @max-xl:[writing-mode:vertical-rl]"
      : "";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`tile flex size-full cursor-pointer overflow-hidden rounded-[0.4cqw] text-center text-stone-900 transition-[filter] hover:brightness-95 ${DIRECTION[side]}`}
    >
      {isCity && (
        <span
          className={`tile-bar flex shrink-0 items-center justify-center gap-[0.2cqw] ${getTileBackground(tile)} ${isUpright ? "h-[2.2cqw] w-full @max-xl:h-[3cqw]" : "h-full w-[2.2cqw] flex-col @max-xl:w-[3cqw]"}`}
        >
          <span className={`houses flex items-center gap-[0.2cqw] ${isUpright ? "" : "flex-col"}`}>
            <Buildings houses={holding?.houses ?? 0} isUpright={isUpright} />
          </span>
        </span>
      )}
      <span
        className={`flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center ${holding?.isMortgaged ? "opacity-30 grayscale" : ""}`}
      >
        <TileArt
          tile={tile}
          className={`shrink-0 ${getArtColor(tile)} ${tile.type === "corner" ? "h-[5cqw]" : isUpright ? "h-[3.7cqw]" : "h-[2.9cqw]"} ${isCity ? "@max-xl:hidden" : tile.type === "corner" ? "@max-xl:h-[7cqw]" : "@max-xl:h-[4.2cqw]"}`}
        />
        <span
          className={`mt-[0.3cqw] max-w-full text-[1.3cqw] leading-[1.15] font-extrabold [font-stretch:80%] @max-xl:mt-0 @max-xl:text-[2.15cqw] ${smallName}`}
        >
          {getShortTileName(t, index)}
        </span>
        {amount !== null && (
          <span className="text-[1.3cqw] leading-[1.2] font-bold text-ink @max-xl:sr-only">
            ${amount}
          </span>
        )}
      </span>
      {holding && (
        <span
          aria-hidden
          className={`tile-bar shrink-0 ${PLAYER_COLORS[holding.owner]} ${isUpright ? "h-[1cqw] w-full @max-xl:h-[1.5cqw]" : "h-full w-[1cqw] @max-xl:w-[1.5cqw]"}`}
        />
      )}
    </button>
  );
}
