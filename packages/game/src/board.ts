import type {
  AirportTile,
  CardTile,
  ColorGroup,
  PropertyTile,
  RentTable,
  Tile,
  UtilityTile,
} from "./types";

const HOUSE_COST: Record<ColorGroup, number> = {
  brown: 50,
  lightBlue: 50,
  pink: 100,
  orange: 100,
  red: 150,
  yellow: 150,
  green: 200,
  darkBlue: 200,
};

function city(
  name: string,
  group: ColorGroup,
  price: number,
  rent: RentTable,
): PropertyTile {
  return { type: "property", name, group, price, houseCost: HOUSE_COST[group], rent };
}

function airport(name: string): AirportTile {
  return { type: "airport", name, price: 200 };
}

function utility(name: string): UtilityTile {
  return { type: "utility", name, price: 150 };
}

const FORTUNE: CardTile = { type: "card", name: "Fortune", deck: "fortune" };
const TREASURY: CardTile = { type: "card", name: "Treasury", deck: "treasury" };

/** The 40 tiles in playing order. A player's position is an index in this array. */
export const BOARD: readonly Tile[] = [
  // Bottom side, right to left
  { type: "corner", name: "Start", corner: "start" },
  city("Cairo", "brown", 60, [2, 10, 30, 90, 160, 250]),
  TREASURY,
  city("Nairobi", "brown", 60, [4, 20, 60, 180, 320, 450]),
  { type: "tax", name: "Income Tax", amount: 200 },
  airport("South Airport"),
  city("Tbilisi", "lightBlue", 100, [6, 30, 90, 270, 400, 550]),
  FORTUNE,
  city("Athens", "lightBlue", 100, [6, 30, 90, 270, 400, 550]),
  city("Yerevan", "lightBlue", 120, [8, 40, 100, 300, 450, 600]),

  // Left side, bottom to top
  { type: "corner", name: "Jail", corner: "jail" },
  city("Warsaw", "pink", 140, [10, 50, 150, 450, 625, 750]),
  utility("Power Grid"),
  city("Prague", "pink", 140, [10, 50, 150, 450, 625, 750]),
  city("Vienna", "pink", 160, [12, 60, 180, 500, 700, 900]),
  airport("West Airport"),
  city("Istanbul", "orange", 180, [14, 70, 200, 550, 750, 950]),
  TREASURY,
  city("Madrid", "orange", 180, [14, 70, 200, 550, 750, 950]),
  city("Rome", "orange", 200, [16, 80, 220, 600, 800, 1000]),

  // Top side, left to right
  { type: "corner", name: "City Park", corner: "park" },
  city("Buenos Aires", "red", 220, [18, 90, 250, 700, 875, 1050]),
  FORTUNE,
  city("Rio de Janeiro", "red", 220, [18, 90, 250, 700, 875, 1050]),
  city("Toronto", "red", 240, [20, 100, 300, 750, 925, 1100]),
  airport("North Airport"),
  city("Seoul", "yellow", 260, [22, 110, 330, 800, 975, 1150]),
  city("Sydney", "yellow", 260, [22, 110, 330, 800, 975, 1150]),
  utility("Water Supply"),
  city("Singapore", "yellow", 280, [24, 120, 360, 850, 1025, 1200]),

  // Right side, top to bottom
  { type: "corner", name: "Go to Jail", corner: "goToJail" },
  city("Berlin", "green", 300, [26, 130, 390, 900, 1100, 1275]),
  city("Paris", "green", 300, [26, 130, 390, 900, 1100, 1275]),
  TREASURY,
  city("London", "green", 320, [28, 150, 450, 1000, 1200, 1400]),
  airport("East Airport"),
  FORTUNE,
  city("Tokyo", "darkBlue", 350, [35, 175, 500, 1100, 1300, 1500]),
  { type: "tax", name: "Luxury Tax", amount: 100 },
  city("New York", "darkBlue", 400, [50, 200, 600, 1400, 1700, 2000]),
];
