import type { Dice as DiceValue } from "@empire/game";
import type { CSSProperties } from "react";

/** Which of the 9 cells have a dot, for each number. */
const DOTS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Where each side sits on the cube. Opposite sides add up to 7. */
const SIDES: Record<number, string> = {
  1: "rotateY(0deg)",
  2: "rotateY(90deg)",
  3: "rotateX(90deg)",
  4: "rotateX(-90deg)",
  5: "rotateY(-90deg)",
  6: "rotateY(180deg)",
};

/** How to turn the cube so that a side faces the player. */
const TURNS: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

function Die({ value, isRolling, delay }: { value: number; isRolling: boolean; delay: number }) {
  const turn = TURNS[value]!;
  const style = {
    "--turn-x": `${turn.x}deg`,
    "--turn-y": `${turn.y}deg`,
    animationDelay: `${delay}ms`,
  } as CSSProperties;

  return (
    <span role="img" aria-label={String(value)} className="die-scene">
      <span className={`die-throw ${isRolling ? "is-rolling" : ""}`} style={style}>
        <span className="die-cube" style={{ animationDelay: `${delay}ms` }}>
          {Object.entries(SIDES).map(([side, transform]) => (
            <span
              key={side}
              className="die-side"
              style={{ transform: `${transform} translateZ(calc(var(--die) / 2))` }}
            >
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className={DOTS[Number(side)]!.includes(i) ? "die-dot" : ""} />
              ))}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

export function Dice({ dice, isRolling }: { dice: DiceValue; isRolling: boolean }) {
  return (
    <div className="flex gap-4 py-1 @max-[21rem]:gap-[5cqw] @max-[21rem]:py-[1cqw] @xl:gap-8 @xl:py-3">
      <Die value={dice[0]} isRolling={isRolling} delay={0} />
      <Die value={dice[1]} isRolling={isRolling} delay={90} />
    </div>
  );
}
