export type ColorGroup =
  | "brown"
  | "lightBlue"
  | "pink"
  | "orange"
  | "red"
  | "yellow"
  | "green"
  | "darkBlue";

/** Rent by number of houses: [none, 1, 2, 3, 4, hotel]. */
export type RentTable = [number, number, number, number, number, number];

export type PropertyTile = {
  type: "property";
  name: string;
  group: ColorGroup;
  price: number;
  houseCost: number;
  rent: RentTable;
};

export type AirportTile = {
  type: "airport";
  name: string;
  price: number;
};

export type UtilityTile = {
  type: "utility";
  name: string;
  price: number;
};

export type TaxTile = {
  type: "tax";
  name: string;
  amount: number;
};

export type Deck = "fortune" | "treasury";

export type CardTile = {
  type: "card";
  name: string;
  deck: Deck;
};

export type CornerTile = {
  type: "corner";
  name: string;
  corner: "start" | "jail" | "park" | "goToJail";
};

export type Tile =
  | PropertyTile
  | AirportTile
  | UtilityTile
  | TaxTile
  | CardTile
  | CornerTile;
