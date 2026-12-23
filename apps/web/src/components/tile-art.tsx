import type { Tile } from "@empire/game";
import type { ReactNode } from "react";

/** The landmarks, drawn on a 48x32 field. Half-transparent parts stand behind. */
const LANDMARKS: Record<string, ReactNode> = {
  Cairo: (
    <>
      <circle cx="41" cy="6" r="3.5" opacity=".5" />
      <path d="M21 31 34 13l13 18Z" opacity=".5" />
      <path d="M1 31 16 7l15 24Z" />
    </>
  ),
  Nairobi: (
    <>
      <circle cx="39" cy="22" r="5" opacity=".4" />
      <path d="M3 13q4-8 13-8 8-4 16 0 9 0 13 8-10-3-21-2-11-1-21 2Z" />
      <path d="M22 31q2-9 0-14l-8-6h3l7 4 7-4h3l-8 6q-2 5 0 14Z" />
    </>
  ),
  Tbilisi: (
    <>
      <path d="M0 31q12-12 24-8 12-6 24 8Z" opacity=".4" />
      <path d="m24 1 6 9H18ZM19 11h10v6H19ZM8 21l16-6 16 6ZM11 22h26v9H11Z" />
      <path d="M22 25h4v6h-4Z" className="fill-paper" />
    </>
  ),
  Athens: (
    <path d="M5 11 24 3l19 8ZM5 12h38v2.5H5ZM7 16h4v11H7ZM15 16h4v11h-4ZM22 16h4v11h-4ZM29 16h4v11h-4ZM37 16h4v11h-4ZM3 28h42v3H3Z" />
  ),
  Yerevan: (
    <>
      <path d="M0 31 18 5l8 12 7-5 15 19Z" />
      <path d="m18 5-6 8.6 3.5-1.4L18 15l3-2.6 2.8 1.1ZM33 12l-3 2.2 2.6 2 1.7-1.2 2 1.2Z" className="fill-paper" />
    </>
  ),
  Warsaw: (
    <>
      <path d="M6 23h36v8H6Z" opacity=".5" />
      <path d="m24 0 1.2 8h-2.4ZM20 8h8v23h-8ZM15 15h18v16H15Z" />
    </>
  ),
  Prague: (
    <path d="m13 0 4 10v21H9V10ZM35 0l4 10v21h-8V10ZM17 18l7-8 7 8v13h-4v-5a3 3 0 0 0-6 0v5h-4Z" />
  ),
  Vienna: (
    <>
      <path d="M24 14 14 31h3.5L24 19l6.5 12H34Z" />
      <circle cx="24" cy="14" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M24 2v24M12 14h24M15.5 5.5l17 17M32.5 5.5l-17 17" stroke="currentColor" />
    </>
  ),
  Istanbul: (
    <path d="M23.4 5h1.2v5A12 12 0 0 1 36 21H12A12 12 0 0 1 23.4 10ZM9 22h30v9h-5a4 4 0 0 0-4-4 4 4 0 0 0-4 4h-4a4 4 0 0 0-4-4 4 4 0 0 0-4 4H9ZM4.5 1 6.5 7v24h-4V7ZM43.5 1l2 6v24h-4V7Z" />
  ),
  Madrid: (
    <path d="M17 4h14v5H17ZM3 10h42v21h-5v-7a3.5 3.5 0 0 0-7 0v7h-4V20a5 5 0 0 0-10 0v11h-4v-7a3.5 3.5 0 0 0-7 0v7H3Z" />
  ),
  Rome: (
    <>
      <path d="M3 12q21-10 34-4v5l8 4v14H3Z" />
      <path
        d="M7 20v-4a2 2 0 0 1 4 0v4ZM15 19v-4a2 2 0 0 1 4 0v4ZM23 19v-4a2 2 0 0 1 4 0v4ZM31 20v-4a2 2 0 0 1 4 0v4ZM7 31v-5a2 2 0 0 1 4 0v5ZM15 31v-5a2 2 0 0 1 4 0v5ZM23 31v-5a2 2 0 0 1 4 0v5ZM31 31v-5a2 2 0 0 1 4 0v5ZM38.5 31v-5a1.7 1.7 0 0 1 3.4 0v5Z"
        className="fill-paper"
      />
    </>
  ),
  "Buenos Aires": (
    <>
      <path d="M4 20h9v11H4ZM35 17h9v14h-9Z" opacity=".45" />
      <path d="m24 0 2.5 5L28 28h5v3H15v-3h5l1.5-23Z" />
    </>
  ),
  "Rio de Janeiro": (
    <>
      <path d="M2 31q9-3 14-11h16q5 8 14 11Z" opacity=".55" />
      <circle cx="24" cy="3" r="2.6" />
      <path d="M9 7h30v3l-12 1.5V21h-6v-9.5L9 10Z" />
    </>
  ),
  Toronto: (
    <>
      <path d="M5 20h9v11H5ZM34 15h9v16h-9Z" opacity=".5" />
      <path d="M23.5 0h1l.4 9q5 .5 5 3t-4 3l1.6 16h-7L22 15q-4-.5-4-3t5-3Z" />
    </>
  ),
  Seoul: (
    <path d="m24 0 2 5q8 1 15 6l-6 2H13l-6-2q7-5 15-6ZM14 14h20v4H14ZM3 23q9-1 11-4h20q2 3 11 4l-6 2H9ZM10 26h28v5h-9v-3H19v3h-9Z" />
  ),
  Sydney: (
    <>
      <path d="M31 27q0-9 11-15 3 7 1 15Z" opacity=".55" />
      <path d="M3 27Q5 13 18 8q2 10-1 19ZM16 27Q17 8 33 2q3 13-1 25ZM1 28h46v3H1Z" />
    </>
  ),
  Singapore: (
    <path d="M2 5q22-3 44 0-2 5-6 5H8Q4 10 2 5ZM8 11h7l1 20H7ZM20.5 11h7l1 20h-9ZM33 11h7l1 20h-9Z" />
  ),
  Berlin: (
    <path d="M22 1h4v4h5v3H17V5h5ZM5 9h38v4H5ZM7 14h3.5v14H7ZM14 14h3.5v14H14ZM21 14h2v14h-2ZM25 14h2v14h-2ZM30.5 14H34v14h-3.5ZM37.5 14H41v14h-3.5ZM4 29h40v2H4Z" />
  ),
  Paris: (
    <path d="M23.5 0h1l.8 8 1.7 8h2v2h-1.5q2 7 6.5 13h-6q-.5-6-4-6t-4 6h-6q4.5-6 6.5-13H19v-2h2l1.7-8Z" />
  ),
  London: (
    <>
      <path d="M1 22h18v9H1ZM29 20l3-3 3 3 3-3 3 3 3-3 3 3v11H29Z" opacity=".5" />
      <path d="m24 0 5 8v23H19V8Z" />
      <circle cx="24" cy="13" r="3.2" className="fill-paper" />
      <path d="M24 11v2.2h1.6" fill="none" stroke="currentColor" />
    </>
  ),
  Tokyo: (
    <>
      <circle cx="24" cy="18" r="10" opacity=".3" />
      <path d="M4 3q20 4 40 0l-1.5 5Q24 10 5.5 8ZM9 13h30v3H9ZM12 9h4v22h-4ZM32 9h4v22h-4Z" />
    </>
  ),
  "New York": (
    <>
      <path d="M3 17h9v14H3ZM36 11h9v20h-9ZM12 23h5v8h-5Z" opacity=".5" />
      <path d="M23.5 0h1v5h2v4h2v5h3v17h-15V14h3V9h2V5h2Z" />
    </>
  ),
};

const ICONS = {
  airport: (
    <path d="M24 0q2.5 2 2.5 8v4L44 21v4l-17.5-4v6l4.5 3v2l-7-1.5L17 32v-2l4.5-3v-6L4 25v-4l17.5-9V8Q21.5 2 24 0Z" />
  ),
  "Power Grid": <path d="M28 0 12 18h9l-3 14 18-19h-9.5Z" />,
  "Water Supply": (
    <>
      <path d="M24 0q11 13 11 20.5a11 11 0 0 1-22 0Q13 13 24 0Z" />
      <path d="M17.5 20a6.5 6.5 0 0 0 6 7" fill="none" strokeWidth="2" className="stroke-paper" />
    </>
  ),
  "Income Tax": (
    <>
      <path d="M12 0h24v32l-4-3-4 3-4-3-4 3-4-3-4 3Z" />
      <path d="m19 18 10-10M19.5 9.5h1M27.5 16.5h1M17 23h14" strokeWidth="2.5" strokeLinecap="round" className="stroke-paper" />
    </>
  ),
  "Luxury Tax": (
    <>
      <path d="M13 3h22l10 10-21 19L3 13Z" opacity=".55" />
      <path d="m18 13 6-10 6 10-6 19Z" />
    </>
  ),
  fortune: (
    <>
      <path d="M25 18q1 8 7 13h-4q-5-5-5-13Z" />
      <path d="M24 16q-9 1-10-5t6-5q-1-6 4-6t4 6q7-1 6 5t-10 5Z" opacity=".55" />
      <path d="M24 15q-3-3-7-1t-1 7 8-4q3 6 8 4t-1-7-7 1Z" />
    </>
  ),
  treasury: (
    <>
      <path d="M6 14Q6 4 15 4h18q9 0 9 10Z" opacity=".6" />
      <path d="M6 16h36v14H6Z" />
      <path d="M20 13h8v9h-8Z" className="fill-paper" />
      <circle cx="24" cy="17.5" r="1.8" />
    </>
  ),
  start: (
    <>
      <path d="M8 0h3v32H8Z" />
      <path d="M12 2h28l-7 8 7 8H12Z" />
      <path d="M12 2h7v5.3h-7ZM19 7.3h7v5.4h-7ZM12 12.7h7V18h-7ZM26 2h7v5.3h-7ZM26 12.7h7V18h-7Z" className="fill-paper" opacity=".85" />
    </>
  ),
  jail: (
    <path d="M7 0h34v32H7ZM11 4v24h3V4ZM18 4v24h3V4ZM25 4v24h4V4ZM33 4v24h4V4Z" fillRule="evenodd" />
  ),
  park: (
    <>
      <path d="M34 8q8 4 6 11-2 5-5 5v7h-3v-7q-6-2-4-8 1-6 6-8Z" opacity=".5" />
      <path d="M18 0q9 3 9 12 0 8-7 9v10h-4V21q-7-1-7-9 0-9 9-12Z" />
    </>
  ),
  goToJail: (
    <>
      <path d="m24 0 15 5v10q0 11-15 17Q9 26 9 15V5Z" />
      <path d="m24 7 2.3 5 5.4.5-4 3.6 1.2 5.4-4.9-2.8-4.9 2.8 1.2-5.4-4-3.6 5.4-.5Z" className="fill-paper" />
    </>
  ),
};

/** A ticket, for the cards that let a player leave jail. */
export function TicketIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 32" fill="currentColor" className={className}>
      <path d="M3 4h42v8a4 4 0 0 0 0 8v8H3v-8a4 4 0 0 0 0-8ZM30 7v4h2V7ZM30 14v4h2v-4ZM30 21v4h2v-4Z" fillRule="evenodd" />
    </svg>
  );
}

function getArt(tile: Tile) {
  switch (tile.type) {
    case "property":
      return LANDMARKS[tile.name];
    case "airport":
      return ICONS.airport;
    case "card":
      return ICONS[tile.deck];
    case "corner":
      return ICONS[tile.corner];
    default:
      return ICONS[tile.name as keyof typeof ICONS];
  }
}

/** The picture of a tile. It takes the text colour. */
export function TileArt({ tile, className = "" }: { tile: Tile; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 32" fill="currentColor" className={className}>
      {getArt(tile)}
    </svg>
  );
}
