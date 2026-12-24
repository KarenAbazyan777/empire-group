import { BOARD, type GameState } from "@empire/game";
import type { ReactNode } from "react";
import { BoardTile, type BoardSide } from "./board-tile";
import { Globe } from "./globe";
import { getGridCell } from "./grid-cell";
import { Pieces, type MovingPiece } from "./pieces";

function getSide(index: number): BoardSide {
  if (index <= 10) return "bottom";
  if (index < 20) return "left";
  if (index <= 30) return "top";
  return "right";
}

type BoardProps = {
  game: GameState;
  moving: MovingPiece | null;
  onSelectTile: (index: number) => void;
  /** Shown in the middle of the board. */
  children: ReactNode;
};

/**
 * The board is a square as large as the screen allows next to the side panel.
 * Text on the tiles is sized in cqw (1% of the board's width), so everything
 * scales together.
 */
export function Board({ game, moving, onSelectTile, children }: BoardProps) {
  return (
    <div className="@container relative aspect-square min-h-0 w-[min(100vw-1rem,100dvh-15rem)] shrink-0 landscape:w-[min(100dvh-1rem,100vw-19rem)] phone-flat:w-[min(100dvh-0.5rem,100vw-17rem)]">
      <div className="board-frame grid h-full grid-cols-[minmax(0,1.5fr)_repeat(9,minmax(0,1fr))_minmax(0,1.5fr)] grid-rows-[minmax(0,1.5fr)_repeat(9,minmax(0,1fr))_minmax(0,1.5fr)] gap-0.5 rounded-lg p-1 @max-xl:grid-cols-[minmax(0,2fr)_repeat(9,minmax(0,1fr))_minmax(0,2fr)] @max-xl:grid-rows-[minmax(0,2fr)_repeat(9,minmax(0,1fr))_minmax(0,2fr)] @max-xl:gap-px @max-xl:p-0.5">
        {BOARD.map((tile, index) => {
          const { row, column } = getGridCell(index);
          return (
            <div
              key={index}
              className="min-h-0 min-w-0"
              style={{ gridRow: row, gridColumn: column }}
            >
              <BoardTile
                index={index}
                tile={tile}
                side={getSide(index)}
                holding={game.holdings[index]}
                onSelect={() => onSelectTile(index)}
              />
            </div>
          );
        })}
        <div className="relative col-start-2 col-end-11 row-start-2 row-end-11 overflow-hidden rounded-[0.4cqw] bg-field">
          <Globe className="absolute inset-[4%] size-[92%] " />
          <div data-board-center className="relative h-full overflow-auto">
            {children}
          </div>
        </div>
      </div>
      <Pieces game={game} moving={moving} />
    </div>
  );
}
