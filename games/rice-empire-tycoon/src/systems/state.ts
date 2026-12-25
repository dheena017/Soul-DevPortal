import { chain, ITEMS, MAKERS, recipesOf } from '../data/recipes';
import { levelPower, MAX_LEVEL, PLOT_RATE, STATIONS } from '../data/stations';
import { DECOR, MAX_DECOR, REGIONS } from '../data/world';
import { TECH_MAX } from '../data/research';
import { UPGRADES } from '../data/upgrades';
import { FIRST_MACHINE, machineLevel, shownMachines } from '../data/unlocks';
import { ACHIEVEMENTS, QUESTS } from '../data/goals';
import { arrange, FIELDS, FULL_END, MACHINES, moved, NOW } from '../canvas/layout';
import { SEEDS } from '../data/seeds';
import { BOX_MAX, roomFor } from './stats';

/** Settings of one structure: switched off, speed from 0.1 to 1, and turned around. */
export interface Ctl { off: boolean; pace: number; /** Fields only: water comes in on the other side. */ flip: boolean }
export interface Placed { id: string; x: number; y: number }

/** Everything that is written to the save file. Lists are indexed by id, so slot 0 is unused. */
export interface SaveState {
  version: number;
  cash: number; gems: number; rp: number; stars: number;
  level: number; xp: number;
  runEarned: number; totalEarned: number; bestRun: number;
  stations: number[]; belt: number;
  /** Levels of fields 2 to 12. Field 1 is station 1. */
  plots: number[];
  /** How often the box of each item was doubled. 0 is raw rice. A box holds 1 piece at first. */
  boxes: number[];
  /** Kind of rice in each field, and the level of the Rice House. */
  seeds: number[]; house: number;
  /** What guests think of the Rice House, 1 to 5. */
  rating: number;
  /** What each machine makes, by station id. 0 is resting. */
  making: number[];
  /** Settings by id, only for structures that were changed. 50 is the Rice House, 100 and up are fields. */
  ctl: Record<string, Ctl>;
  recipes: boolean[]; sold: number[];
  techs: number[]; upgrades: number[];
  flavor: number; extraSlot: boolean;
  region: number; regionTop: number;
  decor: Placed[];
  quest: number; claimed: number[];
  prestiges: number; overdrives: number; fixes: number; birds: number; golds: number; picked: number; served: number;
  odWait: number; seconds: number;
  giftDay: string; giftStreak: number;
  volume: number; muted: boolean; hints: boolean;
  lastSeen: number;
}

const KEY = 'rice-empire-tycoon.save';
export const VERSION = 12;
export const START_CASH = 5e3;
/** Where the halls ended while there still was a warehouse. */
const OLD_END = 8250;

/** Every machine starts with the first recipe it can make. */
export const startMaking = (): number[] => Array.from({ length: 21 }, (_, id) => (MAKERS.has(id) ? recipesOf(id)[0].id : 0));
export function fresh(): SaveState {
  const stations = new Array<number>(21).fill(0);
  // One machine stands ready. All others, and the fields, are unlocked one by one.
  stations[FIRST_MACHINE] = 1;
  const recipes = new Array<boolean>(ITEMS).fill(false);
  recipes[startMaking()[FIRST_MACHINE]] = true;
  return {
    version: VERSION, cash: START_CASH, gems: 20, rp: 0, stars: 0, level: 1, xp: 0,
    runEarned: 0, totalEarned: 0, bestRun: 0, stations, belt: 1, plots: new Array<number>(FIELDS).fill(0), boxes: new Array<number>(ITEMS).fill(0), seeds: new Array<number>(FIELDS).fill(0), house: 1, rating: 3, making: startMaking(), ctl: {},
    recipes, sold: new Array<number>(ITEMS).fill(0),
    techs: new Array<number>(21).fill(0), upgrades: new Array<number>(21).fill(0),
    flavor: 0, extraSlot: false, region: 0, regionTop: 0, decor: [], quest: 0, claimed: [],
    prestiges: 0, overdrives: 0, fixes: 0, birds: 0, golds: 0, picked: 0, served: 0,
    odWait: 0, seconds: 0, giftDay: '', giftStreak: 0,
    volume: 0.6, muted: false, hints: true, lastSeen: Date.now(),
  };
}

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const good = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const int = (v: unknown, max: number, min = 0) => Math.max(min, good(v) ? Math.min(max, Math.floor(v)) : 0);

/** Rebuilds a valid state from anything, field by field. */
export function sanitize(raw: unknown): SaveState {
  const s = fresh();
  if (!isObj(raw)) return s;
  const out = s as unknown as Loose;
  for (const key of Object.keys(s)) {
    const base = out[key];
    const v = raw[key];
    if (typeof base === 'number' ? good(v) : typeof base === typeof v && !Array.isArray(base) && !isObj(base)) out[key] = v;
  }
  const list = (key: string) => (Array.isArray(raw[key]) ? (raw[key] as unknown[]) : []);
  s.version = VERSION;
  s.stations = s.stations.map((min, i) => int(list('stations')[i], MAX_LEVEL, min));
  s.techs = s.techs.map((_, i) => int(list('techs')[i], TECH_MAX));
  s.upgrades = s.upgrades.map((_, i) => (i ? int(list('upgrades')[i], UPGRADES[i - 1].max) : 0));
  s.recipes = s.recipes.map((d, i) => d || (i > 0 && list('recipes')[i] === true));
  s.sold = s.sold.map((_, i) => (good(list('sold')[i]) ? (list('sold')[i] as number) : 0));
  s.belt = int(s.belt, MAX_LEVEL, 1);
  s.level = int(s.level, 999, 1);
  s.regionTop = int(s.regionTop, REGIONS.length - 1);
  s.region = int(s.region, s.regionTop);
  s.flavor = int(s.flavor, 3);
  s.boxes = s.boxes.map((_, i) => int(list('boxes')[i], BOX_MAX));
  s.seeds = s.seeds.map((_, i) => int(list('seeds')[i], SEEDS.length - 1));
  s.house = int(s.house, 50, 1);
  s.rating = good(raw.rating) ? Math.min(5, Math.max(1, raw.rating)) : 3;
  s.quest = int(s.quest, 999);
  s.volume = Math.min(1, s.volume);
  s.plots = s.plots.map((_, i) => (i ? int(list('plots')[i], MAX_LEVEL) : 0));
  if (isObj(raw.ctl)) for (const id of [2, ...STATIONS.map((d) => d.id).filter((i) => i > 2), 50, ...s.plots.map((_, k) => 100 + k)]) {
    const c = raw.ctl[id];
    if (isObj(c)) s.ctl[id] = { off: c.off === true, pace: good(c.pace) ? Math.min(1, Math.max(0.1, c.pace)) : 1, flip: Number(id) >= 100 && c.flip === true };
  }
  // All machines used to stand ready. Those that open later and were never upgraded or used for a new recipe are locked again.
  if (!(good(raw.version) && raw.version >= 11)) for (const { id } of STATIONS) {
    if (id > 1 && id !== FIRST_MACHINE && s.stations[id] === 1 && s.level < machineLevel(id) && !recipesOf(id).some((r, i) => (i || !MAKERS.has(id)) && s.recipes[r.id])) s.stations[id] = 0;
  }
  // A machine that only cooks knows its first recipe from the day it is built.
  for (const id of MAKERS) s.recipes[recipesOf(id)[0].id] = s.stations[id] > 0;
  // Machines used to rest by making nothing. Now they are switched off instead.
  STATIONS.forEach(({ id }) => { if (list('making')[id] === 0 && good(list('stations')[id]) && (list('stations')[id] as number) > 0 && MAKERS.has(id)) s.ctl[id] = { ...(s.ctl[id] ?? { pace: 1, flip: false }), off: true }; });
  // Machines that were not built yet, or have no saved choice, start on their best known recipe.
  s.making = s.making.map((_, id) => { const known = recipesOf(id).filter((r) => s.recipes[r.id]).map((r) => r.id), v = list('making')[id]; return known.includes(v as number) ? (v as number) : (MAKERS.has(id) ? known[known.length - 1] : 0); });
  s.claimed = [...new Set(list('claimed').filter((i): i is number => good(i) && i < ACHIEVEMENTS.length))];
  s.decor = list('decor').filter((d): d is Loose => isObj(d) && DECOR.some((k) => k.id === d.id) && good(d.x) && good(d.y)).slice(0, MAX_DECOR).map((d) => ({ id: d.id as string, x: d.x as number, y: d.y as number }));
  // The Auto-Harvester is gone. Money spent on it comes back, and decorations move along with the halls.
  if (!(good(raw.version) && raw.version >= 5)) {
    for (let l = 1; l < s.stations[3]; l++) s.cash += 4e3 * 1.37 ** (l - 1);
    s.decor.forEach((d) => { if (d.x > 2200) d.x -= 300; });
  }
  // The warehouse, the trucks and the orders are gone. Money put into them and uncollected tips come back.
  if (!(good(raw.version) && raw.version >= 6)) {
    for (const id of [19, 20]) for (let l = 1; l < s.stations[id]; l++) s.cash += 4e3 * 1.37 ** (l - 1);
    if (good(raw.pot)) s.cash += raw.pot;
    for (const o of list('orders')) if (isObj(o) && good(o.done) && good(o.need) && o.need > 0 && good(o.cash)) s.cash += o.cash * Math.min(1, o.done / o.need);
    s.decor.forEach((d) => { if (d.x > OLD_END) d.x -= OLD_END - FULL_END; });
  }
  // For one version all fields were given at the start and grew less. Those never upgraded are locked again, and the others keep at least their rice.
  if (raw.version === 7) {
    for (let k = FIELDS - 1; k > 0 && s.plots[k] <= 1; k--) s.plots[k] = 0;
    for (let k = 0; k < FIELDS; k++) {
      const had = k ? s.plots[k] : s.stations[1]; let lv = had ? 1 : 0;
      while (lv < had && PLOT_RATE[k] * levelPower(lv) < (0.15 + 0.012 * k) * levelPower(had)) lv++;
      if (k) s.plots[k] = lv; else s.stations[1] = lv;
    }
  }
  s.stations[3] = s.stations[19] = s.stations[20] = 0;
  // Boxes had no limit before. Older saves get boxes that are big enough for what they make.
  if (!(good(raw.version) && raw.version >= 9)) s.boxes = roomFor(s);
  // The goals are new, so older saves go on with the first one they have not reached yet.
  if (!(good(raw.version) && raw.version >= 11)) { const i = QUESTS.findIndex((q) => q.has(s) < q.need); s.quest = i < 0 ? QUESTS.length : i; }
  // The belt used to have room for every machine. Now it grows with them, and decorations move along.
  if (!(good(raw.version) && raw.version >= 12)) {
    arrange(MACHINES); const old = NOW; arrange(shownMachines(s.stations));
    for (const d of s.decor) d.x = moved(old, d.x) ?? -1;
  }
  return s;
}

/** True when every machine from the field to this product is built. */
export const runnable = (s: SaveState, id: number): boolean => chain(id).every((st) => s.stations[st] > 0);

export function load(): { state: SaveState; found: boolean } {
  try {
    const text = localStorage.getItem(KEY);
    if (text) return { state: sanitize(JSON.parse(text)), found: true };
  } catch { /* unreadable or blocked storage starts a new game */ }
  return { state: fresh(), found: false };
}
export function save(s: SaveState): boolean {
  try {
    s.lastSeen = Date.now();
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
