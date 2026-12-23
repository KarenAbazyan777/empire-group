import type { ColorGroup, Tile } from "@empire/game";

const GROUPS: Record<ColorGroup, { bg: string; text: string }> = {
  brown: { bg: "bg-group-brown", text: "text-group-brown" },
  lightBlue: { bg: "bg-group-light-blue", text: "text-art-light-blue" },
  pink: { bg: "bg-group-pink", text: "text-group-pink" },
  orange: { bg: "bg-group-orange", text: "text-art-orange" },
  red: { bg: "bg-group-red", text: "text-group-red" },
  yellow: { bg: "bg-group-yellow", text: "text-art-yellow" },
  green: { bg: "bg-group-green", text: "text-art-green" },
  darkBlue: { bg: "bg-group-dark-blue", text: "text-group-dark-blue" },
};

export function getTileBackground(tile: Tile) {
  return tile.type === "property" ? GROUPS[tile.group].bg : "bg-stone-400";
}

/** The colour of the tile's picture. */
export function getArtColor(tile: Tile) {
  switch (tile.type) {
    case "property":
      return GROUPS[tile.group].text;
    case "card":
      return tile.deck === "fortune" ? "text-art-orange" : "text-art-yellow";
    case "corner":
      return { start: "text-group-red", jail: "text-stone-700", park: "text-art-green", goToJail: "text-group-dark-blue" }[tile.corner];
    default:
      return "text-ink";
  }
}

export function getTileAmount(tile: Tile) {
  if ("price" in tile) return tile.price;
  if (tile.type === "tax") return tile.amount;
  return null;
}
