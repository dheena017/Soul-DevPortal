export interface StationDef {
  /** Fixed number, 1 to 18. 3 is no longer used. */
  id: number;
  name: string;
  tier: 1 | 2 | 3 | 4;
  /** What it costs to build, and the price of its first upgrade. */
  price: number;
  cost: number;
  /** Raw rice per second it can work through at level 1. 0 means it takes nothing off the belt. */
  rate: number;
  does: string;
}

const S = (id: number, name: string, tier: 1 | 2 | 3 | 4, price: number, cost: number, rate: number, does: string): StationDef => ({ id, name, tier, price, cost, rate, does });

export const STATIONS: readonly StationDef[] = [
  S(1, 'Paddy Field', 1, 0, 3000, 1.2, 'Fills boxes with raw rice'),
  S(2, 'Water Wheel', 1, 180000, 32000, 0, 'Makes every field grow faster'),
  S(4, 'Drying Deck', 1, 12000, 3000, 1.7, 'Turns brown rice golden'),
  S(5, 'Husk Separator', 1, 0, 3000, 1.5, 'Blows the husks off'),
  S(6, 'Rice Mill', 1, 70000, 12800, 1.5, 'Polishes brown rice white'),
  S(7, 'Stone Grinder', 2, 1.4e6, 144000, 1.4, 'Grinds rice into flour'),
  S(8, 'Flour Silo', 2, 1.4e7, 1.44e6, 1.5, 'Machines grab more from each box'),
  S(9, 'Steamer Vat', 2, 5.25e7, 6e6, 1.3, 'Cooks rice and dough'),
  S(10, 'Noodle Extruder', 2, 2.8e8, 2.88e7, 1.4, 'Presses dough into noodles'),
  S(11, 'Puffing Cannon', 2, 1.4e9, 1.44e8, 1.5, 'Pops rice into crispy cakes'),
  S(12, 'Oil Fryer', 2, 7e9, 7.2e8, 1.3, 'Fries golden rice chips'),
  S(13, 'Milk Cold-Press', 3, 3.5e10, 3.6e9, 1.4, 'Presses creamy rice milk'),
  S(14, 'Bakery Oven', 3, 1.75e11, 1.68e10, 1.3, 'Bakes bread and cookies'),
  S(15, 'Optical Scanner', 3, 4.2e6, 480000, 2, 'Finds bad boxes and fixes them'),
  S(16, 'Seasoning Drum', 3, 4.2e11, 8.4e10, 1.6, 'Coats snacks in flavour'),
  S(17, 'Vacuum Packager', 3, 4.2e12, 4.32e11, 1.8, 'Bags food so everything sells for more'),
  S(18, 'Robot Packer', 4, 2.8e13, 2.4e12, 0, 'Packs boxes so everything sells for more'),
];

const BY_ID = new Map(STATIONS.map((d) => [d.id, d]));
export const station = (id: number): StationDef => BY_ID.get(id)!;
export const MAX_LEVEL = 250;

/** Speed multiplier from a machine's own level, with a jump every ten levels. */
export const levelPower = (level: number): number => (level < 1 ? 0 : (1 + 0.25 * (level - 1)) * 1.5 ** Math.floor(level / 10));

/** Each level costs this much more than the one before. */
export const LEVEL_GROW = 1.54;
/** Cost to go from `level` to the next one. */
export const upgradeCost = (id: number, level: number): number => station(id).cost * LEVEL_GROW ** (level - 1);

/** Fields open one after the other. The first is free. Each later one costs far more and grows 1.7 times as much. */
export const PLOT_COST: readonly number[] = Array.from({ length: 12 }, (_, k) => (k ? 25e3 * 12.5 ** (k - 1) : 0));
export const PLOT_RATE: readonly number[] = Array.from({ length: 12 }, (_, k) => 1.2 * 1.7 ** k);
export const plotUpgradeCost = (k: number, level: number): number => Math.max(3e3, PLOT_COST[k] * 0.15) * LEVEL_GROW ** (level - 1);
