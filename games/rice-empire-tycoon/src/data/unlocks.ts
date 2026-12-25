import { basic, chain, RECIPES } from './recipes';
import { PLOT_COST, STATIONS } from './stations';
import { SEEDS } from './seeds';
import { REGIONS } from './world';

/**
 * When everything opens. A thing needs a player level first and then money, so there is always
 * a next goal to work for. The price of a machine is in `stations.ts`, of a recipe in `recipes.ts`.
 */
/** The one machine that stands there in a new game. */
export const FIRST_MACHINE = 5;
/** Player level for each machine, by station id. They open along the belt, with the helpers in between. */
const MACHINE_LEVEL: Readonly<Record<number, number>> = { 5: 1, 4: 2, 6: 4, 2: 6, 7: 8, 15: 10, 8: 12, 9: 14, 10: 18, 11: 21, 12: 24, 13: 27, 14: 30, 16: 34, 17: 38, 18: 43 };
export const machineLevel = (id: number): number => MACHINE_LEVEL[id] ?? 1;
const BY_LEVEL: readonly number[] = Object.keys(MACHINE_LEVEL).map(Number).sort((a, b) => machineLevel(a) - machineLevel(b));
/** Machines open one after the other. This is the one that can be built now, or 0 when all stand. */
export const nextMachine = (stations: readonly number[]): number => BY_LEVEL.find((id) => !stations[id]) ?? 0;
/** The built ones and the next one. The others are not shown yet. */
export const shownMachines = (stations: readonly number[]): number[] => { const n = nextMachine(stations); return BY_LEVEL.filter((id) => stations[id] || id === n); };
/** Player level for each field, the first one at the start. */
export const FIELD_LEVEL: readonly number[] = [1, 3, 7, 11, 16, 22, 28, 35, 42, 47, 56, 67];
/** Player level for each upgrade, by id. */
const UPGRADE_LEVEL: readonly number[] = [0, 14, 9, 11, 9, 20, 25, 10, 13, 32, 12, 17, 15, 19, 45, 23, 16, 21, 29, 14, 55];
export const upgradeLevel = (id: number): number => UPGRADE_LEVEL[id];

/** Buttons that open later, so a new player meets one thing at a time. */
export const FEATURES = [
  { id: 'research', name: 'Research', icon: 'flask', level: 5 },
  { id: 'decor', name: 'Decorations', icon: 'tree', level: 7 },
  { id: 'upgrades', name: 'Upgrades', icon: 'up', level: 9 },
  { id: 'map', name: 'World Map', icon: 'map', level: 20 },
  { id: 'prestige', name: 'Prestige', icon: 'star', level: 30 },
] as const;
export const featureLevel = (id: string): number => FEATURES.find((f) => f.id === id)?.level ?? 1;

const LEVELS: readonly number[] = [0, ...RECIPES.map((r) => {
  const machines = Math.max(...chain(r.id).map(machineLevel));
  // The more a food is worth, the later it opens, but never before its machines. In the last two lands it comes a little after the land.
  return basic(r.id) ? machines : Math.max(machines + 1, Math.round(6 + Math.log(r.worth / 300) * 12), REGIONS[r.region].level + (r.region > 2 ? 3 : 0));
})];
export const recipeLevel = (id: number): number => LEVELS[id];

export interface Unlock { kind: 'machine' | 'field' | 'recipe' | 'seed' | 'feature' | 'land'; id: number; name: string; level: number }
/** Everything there is to open, in order. */
export const UNLOCKS: readonly Unlock[] = [
  ...STATIONS.filter((d) => d.id > 1).map((d): Unlock => ({ kind: 'machine', id: d.id, name: d.name, level: machineLevel(d.id) })),
  ...PLOT_COST.map((_, k): Unlock => ({ kind: 'field', id: k, name: `Field ${k + 1}`, level: FIELD_LEVEL[k] })),
  ...RECIPES.filter((r) => !basic(r.id)).map((r): Unlock => ({ kind: 'recipe', id: r.id, name: r.name, level: recipeLevel(r.id) })),
  ...SEEDS.map((r, i): Unlock => ({ kind: 'seed', id: i, name: `${r.name} Rice field`, level: r.level })).slice(1),
  ...FEATURES.map((f, i): Unlock => ({ kind: 'feature', id: i, name: f.name, level: f.level })),
  ...REGIONS.map((r, i): Unlock => ({ kind: 'land', id: i, name: r.name, level: r.level })).slice(1),
].sort((a, b) => a.level - b.level);
