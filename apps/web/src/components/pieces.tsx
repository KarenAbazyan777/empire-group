import type { GameState } from "@empire/game";
import { getGridCell } from "./grid-cell";
import { PIECE_COLORS } from "./player-colors";

/** The piece that is moving now, and the tile it is on at this moment. */
export type MovingPiece = { player: number; tile: number };

/**
 * The centre of a grid row or column. The outer ones are --edge times wider
 * than the 9 between them, and --edge depends on the size of the board.
 */
function getCenter(line: number) {
  const [tiles, edges] = line === 1 ? [0, 0.5] : line === 11 ? [9, 1.5] : [line - 1.5, 1];
  return `(${tiles} + ${edges} * var(--edge)) / (9 + 2 * var(--edge)) * 100%`;
}

/** Uses the gradients from PieceShading. */
export function Piece({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 40 56" className={`block w-full ${color}`}>
      {[
        <ellipse key="base" cx="20" cy="48" rx="16" ry="7" />,
        <path key="body" d="M12 46 C16 36 16 30 14 23 L26 23 C24 30 24 36 28 46 Z" />,
        <ellipse key="collar" cx="20" cy="23" rx="9" ry="3.5" />,
        <circle key="head" cx="20" cy="12" r="10" />,
      ].map((shape) => (
        <g key={shape.key}>
          <g fill="currentColor">{shape}</g>
          <g fill={`url(#${shape.key === "head" ? "piece-ball" : "piece-side"})`}>{shape}</g>
        </g>
      ))}
    </svg>
  );
}

/** Light and shade that make the flat shapes look round. Needed once per page. */
export function PieceShading() {
  return (
    <svg aria-hidden className="absolute size-0">
      <defs>
        <radialGradient id="piece-ball" cx="35%" cy="28%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <linearGradient id="piece-side">
          <stop offset="0" stopColor="#000" stopOpacity="0.25" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** All pieces, drawn over the board. */
export function Pieces({ game, moving }: { game: GameState; moving: MovingPiece | null }) {
  const tiles = game.players.map((player, id) =>
    moving?.player === id ? moving.tile : player.position,
  );

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 [--edge:1.5] @max-xl:[--edge:2]"
    >
      {game.players.map((player, id) => {
        if (player.isBankrupt) return null;
        const tile = tiles[id]!;
        const { row, column } = getGridCell(tile);
        // Players on the same tile stand in rows of three, from right to left.
        const place = tiles.filter(
          (other, otherId) => other === tile && otherId < id && !game.players[otherId]!.isBankrupt,
        ).length;
        // They start in the lower right corner, to leave the name readable.
        const isWide = column === 1 || column === 11;
        const isTall = row === 1 || row === 11;
        const shiftX = (isWide ? 4 : 2.3) - (place % 3) * 2.2;
        const shiftY = (isTall ? 4.8 : 3.3) - Math.floor(place / 3) * 1.8;
        const isMoving = moving?.player === id;
        return (
          <div
            key={id}
            className="piece absolute w-[2.8cqw] -translate-x-1/2 -translate-y-full @max-xl:w-[3.6cqw]"
            style={{
              left: `calc(${getCenter(column)} + ${shiftX}cqw)`,
              top: `calc(${getCenter(row)} + ${shiftY}cqw)`,
              zIndex: isMoving ? 100 : row * 3 - Math.floor(place / 3),
            }}
          >
            <span className="piece-shadow absolute -bottom-[12%] -left-1/4 h-2/5 w-3/2" />
            {/* The key restarts the hop on every tile. */}
            <div
              key={isMoving ? tile : "resting"}
              className={`piece-body relative ${isMoving ? "is-hopping" : ""}`}
            >
              <Piece color={PIECE_COLORS[id]!} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
