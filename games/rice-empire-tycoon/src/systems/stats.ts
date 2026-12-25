import { FIELDS, MACHINES, PADS } from '../canvas/layout';
import { baseOf, chain, GRAIN, ingredientNeed, inputNow, ITEMS, MAKERS, SIDE_MAKERS, SIDE_SHARE, masteryOf, recipe, worthOf } from '../data/recipes';
import { levelPower, MAX_LEVEL, PLOT_COST, PLOT_RATE, plotUpgradeCost, station, upgradeCost } from '../data/stations';
import { DECOR, PRESTIGE_AT, REGIONS } from '../data/world';
import { upgrade } from '../data/upgrades';
import { SEEDS, type Seed } from '../data/seeds';
import { BEAT, BOX_GAP, FIELD_SHARE } from './line';
import { FIELD_LEVEL, machineLevel, nextMachine, recipeLevel, UNLOCKS, upgradeLevel, type Unlock } from '../data/unlocks';
import type { Ctl, SaveState } from './state';

/** Every number the game derives from the save. Pure functions, so the balance can be simulated. */
export const decorCharm = (s: SaveState): number => Math.min(60, s.decor.reduce((n, d) => n + (DECOR.find((k) => k.id === d.id)?.charm ?? 0), 0));

const PLAIN: Ctl = { off: false, pace: 1, flip: false };
/** Settings of a structure: a machine by its id, a field by 100 and up, the Rice House by 50. */
export const ctlOf = (s: SaveState, id: number): Ctl => s.ctl[id] ?? PLAIN;
/** How fast it runs, from 0 when switched off to 1. */
export const pace = (s: SaveState, id: number): number => { const c = s.ctl[id]; return !c ? 1 : c.off ? 0 : c.pace; };
export const plotLevel = (s: SaveState, k: number): number => (k ? s.plots[k] : s.stations[1]);
/** The field that can be unlocked now, or -1 when all are open. Only this one and the open ones are shown. */
export function nextPlot(s: SaveState): number { for (let k = 0; k < FIELDS; k++) if (!plotLevel(s, k)) return k; return -1; }
export function shownPlots(s: SaveState): number { let n = nextPlot(s) + 1; for (let k = n; k < FIELDS; k++) if (plotLevel(s, k)) n = k + 1; return n; }
export const plotShown = (s: SaveState, k: number): boolean => plotLevel(s, k) > 0 || k === nextPlot(s);
/** The player level is high enough to buy it. */
export const plotOpen = (s: SaveState, k: number): boolean => plotLevel(s, k) > 0 || s.level >= FIELD_LEVEL[k];
/** Only the built machines and the next one to build are shown. */
export const machineShown = (s: SaveState, id: number): boolean => s.stations[id] > 0 || id === nextMachine(s.stations);
export const machineOpen = (s: SaveState, id: number): boolean => s.stations[id] > 0 || s.level >= machineLevel(id);
export const upgradeOpen = (s: SaveState, id: number): boolean => s.upgrades[id] > 0 || s.level >= upgradeLevel(id);
export const buildCost = (s: SaveState, id: number): number => station(id).price * (1 - 0.05 * s.upgrades[15]);
/** The next machine or field to work for: its level first, then its price. */
export function nextUnlock(s: SaveState): (Unlock & { cost: number }) | null {
  const u = UNLOCKS.find((q) => (q.kind === 'machine' ? !s.stations[q.id] : q.kind === 'field' && !plotLevel(s, q.id)));
  return u ? { ...u, cost: u.kind === 'machine' ? buildCost(s, u.id) : plotCost(s, u.id) } : null;
}
export const wheelBonus = (s: SaveState): number => (s.stations[2] ? 1 + (0.4 + 0.08 * (s.stations[2] - 1)) * pace(s, 2) : 1);
/** Raw rice per second from one field. */
export function plotRate(s: SaveState, k: number, raining = false): number {
  return pace(s, 100 + k) * wheelBonus(s) * SEEDS[s.seeds[k]].rice * PLOT_RATE[k] * levelPower(plotLevel(s, k)) * (1 + s.upgrades[1]) * (1 + 0.04 * s.techs[10]) * (1 + 0.15 * s.techs[1]) * (s.region === 4 ? 1.5 : 1) * (s.region === 1 ? 1.5 : 1) * (raining ? 1.2 + 0.15 * s.techs[5] : 1);
}
export const plotCost = (s: SaveState, k: number): number => (plotLevel(s, k) ? plotUpgradeCost(k, plotLevel(s, k)) : PLOT_COST[k]) * (1 - 0.05 * s.upgrades[15]);
export const grown = (s: SaveState, raining = false): number => { let n = 0; for (let k = 0; k < FIELDS; k++) n += plotRate(s, k, raining); return n; };
/** The belt sets a limit on what all fields can send. */
export const sent = (s: SaveState, raining = false): number => Math.min(grown(s, raining), beltRate(s));

/** Raw rice per second one machine can work through, without Overdrive. */
export function rateOf(s: SaveState, id: number): number {
  const level = s.stations[id];
  if (!level) return 0;
  const T = s.techs;
  let r = pace(s, id) * station(id).rate * levelPower(level) * (1 + s.upgrades[1]) * (1 + 0.04 * T[10]) * (s.region === 4 ? 1.5 : 1);
  if (id === 1) return plotRate(s, 0);
  if (id === 4) r /= 0.88 ** T[4];
  else if (id === 6) r *= 1 + 0.2 * T[6];
  else if (id === 7) r *= 1 + 0.25 * T[7];
  else if (id === 9) r /= 0.85 ** T[8];
  return r;
}
export const beltRate = (s: SaveState): number => 3 * levelPower(s.belt) * (1 + 2 * s.upgrades[2]) * (1 + 0.25 * s.techs[12]) * (1 + 0.1 * s.techs[3]);
export const beltCost = (s: SaveState): number => 4e3 * 1.55 ** (s.belt - 1) * (1 - 0.08 * s.upgrades[16]);
/** Pixels per second on screen. Grows slowly so boxes stay readable. */
export const beltPixels = (s: SaveState): number => Math.min(200, 118 + 3 * s.belt + 4 * s.upgrades[2] + 3 * s.techs[12]);

/** Boxes of an item that go onto the belt each second at most. */
export const boxRate = (s: SaveState, item: number): number => beltPixels(s) / BOX_GAP / (item ? BEAT : FIELD_SHARE);
/** Pieces in one full box. It starts with 1 and every upgrade doubles it. All kinds of one product share it. */
export const boxSize = (s: SaveState, item: number): number => 2 ** s.boxes[baseOf(item)];
export const BOX_MAX = 40;
/** The first doubling costs about as much as BOX_PRICE of the item bring in, and each later one BOX_GROW times more. */
const BOX_PRICE = 90, BOX_GROW = 3.4;
export const boxCost = (s: SaveState, item: number): number => BOX_PRICE * worthOf(baseOf(item)) * GRAIN[item] * BOX_GROW ** s.boxes[baseOf(item)] * (1 - 0.05 * s.upgrades[15]);
/** Raw rice a second that gets onto the belt: what grows, what the belt can carry, and what fits in the boxes. */
export const loaded = (s: SaveState): number => Math.min(sent(s) * (1 + doubleChance(s)), boxRate(s, 0) * boxSize(s, 0));
/** Box levels that let everything through that a save makes now. */
export function roomFor(s: SaveState): number[] {
  const free = { ...s, boxes: s.boxes.map(() => BOX_MAX) }, all = loaded(free);
  return s.boxes.map((_, i) => Math.min(BOX_MAX, Math.max(0, Math.ceil(Math.log2(all / GRAIN[i] / boxRate(s, i))))));
}

/** Share of the passing boxes that a machine takes, as long as it can keep up. Some always gets past, so later machines never starve. */
export const grab = (s: SaveState): number => Math.min(0.85, 0.5 + (s.stations[8] ? (0.05 + 0.002 * Math.min(25, s.stations[8])) * pace(s, 8) : 0) + 0.015 * s.techs[11] + (s.extraSlot ? 0.1 : 0));
/** Average of a rice property over all fields, by how much each one grows. */
function mix(s: SaveState, of: (r: Seed) => number): number {
  let n = 0, all = 0;
  for (let k = 0; k < FIELDS; k++) { const r = plotRate(s, k); all += r; n += r * of(SEEDS[s.seeds[k]]); }
  return n / Math.max(1e-9, all);
}
/** The first fields of a special rice help most, so a mix does better than one kind everywhere. */
const mixed = (s: SaveState, of: (r: Seed) => number): number => Math.sqrt(mix(s, of) * Math.max(...SEEDS.map(of)));
/** Chance that a box from one field is spoiled. */
export const badFrom = (s: SaveState, k: number): number => SEEDS[s.seeds[k]].bad * Math.max(0.005, 0.12 - 0.01 * s.techs[9]) * (s.region === 2 ? 0.5 : 1);
export const badChance = (s: SaveState): number => mix(s, (r) => r.bad) * Math.max(0.005, 0.12 - 0.01 * s.techs[9]) * (s.region === 2 ? 0.5 : 1);
export const goldChance = (s: SaveState): number => 0.02 + 0.03 * s.upgrades[6] + 0.01 * s.techs[6] + mixed(s, (r) => r.gold);
export const fineChance = (s: SaveState): number => 0.1 + 0.15 * s.upgrades[18];
export const doubleChance = (s: SaveState): number => 0.1 * (s.upgrades[5] + s.techs[2]);

/** Chance that the Scanner turns a bad box into a fine one. */
export const scanFine = (s: SaveState): number => Math.min(1, 0.3 + 0.01 * (s.stations[15] - 1));
/** What the Packager and the Robot Packer add to every price. */
export const bagBonus = (s: SaveState): number => (s.stations[17] ? 1 + (0.25 + 0.01 * (s.stations[17] - 1)) * pace(s, 17) : 1);
export const packBonus = (s: SaveState): number => (s.stations[18] ? 1 + pace(s, 18) * (0.2 + 0.01 * (s.stations[18] - 1)) * (1 + 0.3 * s.techs[14]) : 1);

export const starBonus = (s: SaveState): number => 1 + s.stars * 0.1 * (1 + 0.25 * s.upgrades[20]);
export const starsFor = (run: number): number => (run < PRESTIGE_AT ? 0 : Math.floor(5 * (run / PRESTIGE_AT) ** 0.2));
/** Every open field after the first adds 10% to all prices. */
export const fieldBonus = (s: SaveState): number => 1 + 0.1 * s.plots.filter((l) => l > 0).length;
export const globalProfit = (s: SaveState): number => REGIONS[s.regionTop].profit * starBonus(s) * (1 + 0.2 * s.techs[16]) * bagBonus(s) * packBonus(s) * houseBonus(s) * fieldBonus(s);

/** The Rice House makes the brand known, so everything sells for more. It also has room for more tables. */
export const HOUSE = 50, HOUSE_MAX = 50;
export const houseBonus = (s: SaveState): number => 1 + 0.04 * (s.house - 1);
export const houseCost = (s: SaveState): number => 15e3 * 2.2 ** (s.house - 1) * (1 - 0.05 * s.upgrades[15]);
export const tables = (s: SaveState): number => Math.min(6, 2 + Math.floor(s.house / 5));
/** One more waiter at Lv. 10 and 20. */
export const waiters = (s: SaveState): number => Math.min(3, 1 + Math.floor(s.house / 10));
/** Three stars is normal. Five add 20% to tips and one takes 20% away. */
export const ratingBonus = (s: SaveState): number => 0.7 + 0.1 * s.rating;
/** 0 to 3. The building grows at each step. */
export const houseStage = (s: SaveState): number => Math.min(3, Math.floor(s.house / 10));

/** Food sells for more than its plain worth. */
const COOKED = 1.5;
/** Money for one unit, before market mood. */
export function priceOf(s: SaveState, id: number): number {
  if (!id) return worthOf(0) * globalProfit(s);
  const def = recipe(id);
  return def.worth * GRAIN[id] * (1 + 0.1 * masteryOf(id, s.sold[id])) * (def.snack && s.flavor === 0 && s.stations[16] ? 1.3 : 1) * COOKED * (1 + 0.1 * s.upgrades[3]) * (1 + 0.05 * s.techs[13]) * globalProfit(s);
}
export const guestGap = (s: SaveState): number => 6 / ((1 + 0.25 * s.techs[17]) * (s.region === 3 ? 2 : 1));
/** Seconds a guest waits for food, and the average seconds between two that are served. */
export const patience = (s: SaveState): number => 25 * (1 + 0.1 * s.techs[18]);
export const seatTime = (s: SaveState): number => Math.max(guestGap(s), 18 / tables(s));
export const tipRate = (s: SaveState): number => 0.2 * ratingBonus(s) * (1 + 0.5 * s.upgrades[7]) * (1 + 0.1 * s.techs[19]) * (1 + decorCharm(s) * 0.03) * (s.region === 0 ? 1.5 : 1) * (s.flavor === 1 && s.stations[16] ? 2 : 1) + mixed(s, (r) => r.tip);
export const xpBoost = (s: SaveState): number => (1 + 0.5 * s.upgrades[17]) * (s.flavor === 2 && s.stations[16] ? 1.4 : 1);
export const rpBoost = (s: SaveState): number => 1 + 0.25 * s.upgrades[12];
/** Climbs steeply up to level 50, then only 1% a level, because nothing pays more XP that late. */
export const xpNeed = (level: number): number => { const l = Math.min(50, level); return Math.round(1.5 * (130 + 120 * l + 9 * l * l + 0.12 * l ** 3) * (1 + 0.01 * (level - l))); };

export const levelCost = (s: SaveState, id: number): number => upgradeCost(id, s.stations[id]) * (1 - 0.05 * s.upgrades[15]);
/** Price of several levels at once. Ids as in `bestUpgrade`. */
export function costFor(s: SaveState, id: number, n: number): number {
  let sum = 0;
  const from = levelOf(s, id);
  for (let i = 0; i < n; i++) {
    const lv = from + i;
    sum += id === HOUSE ? houseCost({ ...s, house: lv }) : id >= 100 ? (lv ? plotUpgradeCost(id - 100, lv) * (1 - 0.05 * s.upgrades[15]) : plotCost(s, id - 100)) : upgradeCost(id, lv) * (1 - 0.05 * s.upgrades[15]);
  }
  return sum;
}
export const levelOf = (s: SaveState, id: number): number => (id === HOUSE ? s.house : id >= 100 ? plotLevel(s, id - 100) : s.stations[id]);
export const topOf = (id: number): number => (id === HOUSE ? HOUSE_MAX : MAX_LEVEL);
/** Levels it takes until something runs twice as fast. */
export function toDouble(level: number): number { let n = 1; while (level + n < MAX_LEVEL && levelPower(level + n) < 2 * levelPower(level)) n++; return Math.min(n, MAX_LEVEL - level); }
export const powerCost = (s: SaveState, id: number): number => upgrade(id).cost * upgrade(id).grow ** s.upgrades[id];

export interface Flow {
  /** Raw rice per second on the belt, and money per second. */
  units: number; cash: number;
  /** Units made per second, by recipe, and what each part of the sales is. */
  made: number[]; share: number[];
  /** Raw rice a second that passes a machine because it cannot keep up, by station. */
  missed: number[];
  /** Items that would sell more if their boxes were bigger. */
  tight: boolean[];
}
/** Follows the rice down the belt, machine by machine. */
export function flow(s: SaveState, mood: (r: number) => number = () => 1): Flow {
  const have = new Array<number>(ITEMS).fill(0), made = new Array<number>(ITEMS).fill(0), share = new Array<number>(ITEMS).fill(0), missed = new Array<number>(21).fill(0);
  const tight = new Array<boolean>(ITEMS).fill(false);
  const units = loaded(s), take = grab(s);
  tight[0] = units < sent(s) * (1 + doubleChance(s)) * 0.999;
  const bad = units * badChance(s);
  have[0] = units - bad;
  let spoiled = bad;
  for (const id of PADS) {
    if (!s.stations[id]) continue;
    if (id === 15) { const p = pace(s, 15); have[0] += spoiled * p; spoiled *= 1 - p; }
    const r = s.making[id];
    if (!r) continue;
    const input = inputNow(s.making, r), want = have[input] * take * (SIDE_MAKERS.has(id) ? SIDE_SHARE : 1), room = boxRate(s, r) * boxSize(s, r) * GRAIN[r];
    let n = Math.min(want, rateOf(s, id));
    missed[id] = want - n;
    if (n > room) { n = room; tight[baseOf(r)] = true; }
    have[input] -= n; have[r] += n; made[r] += n / GRAIN[r];
  }
  let cash = spoiled * worthOf(0) * globalProfit(s) * 0.4;
  have.forEach((n, r) => { if (!n) return; share[r] = (n / GRAIN[r]) * priceOf(s, r) * mood(r); cash += share[r]; });
  const total = Math.max(1e-9, cash);
  const quality = (1 + fineChance(s) * 0.5) * (1 + goldChance(s) * 4) * (1 + 0.45 * s.upgrades[14]);
  return { units, cash: cash * quality, made, share: share.map((c) => c / total), missed, tight };
}

/** The upgrade that brings in the most for its price. 0 is the belt, 50 the Rice House, 100 and up are fields, 200 and up the boxes of an item, -1 is nothing. */
export function bestUpgrade(s: SaveState, mood?: (r: number) => number): number {
  const base = flow(s, mood).cash;
  let best = -1, top = 1e-12;
  const test = (id: number, cost: number, next: SaveState) => { const v = (flow(next, mood).cash - base) / cost; if (v > top) { top = v; best = id; } };
  const up = (list: number[], i: number) => list.map((l, k) => (k === i ? l + 1 : l));
  flow(s, mood).tight.forEach((t, i) => { if (t && s.boxes[i] < BOX_MAX) test(200 + i, boxCost(s, i), { ...s, boxes: up(s.boxes, i) }); });
  if (s.belt < MAX_LEVEL) test(0, beltCost(s), { ...s, belt: s.belt + 1 });
  if (s.house < HOUSE_MAX) test(HOUSE, houseCost(s), { ...s, house: s.house + 1 });
  for (const id of MACHINES) if (s.stations[id] && s.stations[id] < MAX_LEVEL && !(MAKERS.has(id) && !s.making[id])) test(id, levelCost(s, id), { ...s, stations: up(s.stations, id) });
  for (let k = 0; k < FIELDS; k++) { if (plotShown(s, k) && plotOpen(s, k) && plotLevel(s, k) < MAX_LEVEL) test(100 + k, Math.max(1, plotCost(s, k)), k ? { ...s, plots: up(s.plots, k) } : { ...s, stations: up(s.stations, 1) }); }
  // Fields, belt and boxes can hold each other back. Then one level alone gains nothing.
  if (best < 0) {
    const gain = (k: number) => { const lv = plotLevel(s, k); return plotShown(s, k) && plotOpen(s, k) && lv < MAX_LEVEL ? (pace(s, 100 + k) * PLOT_RATE[k] * (levelPower(lv + 1) - levelPower(lv))) / Math.max(1, plotCost(s, k)) : 0; };
    const field = s.plots.map((_, k) => k).filter((k) => gain(k) > 0).sort((a, b) => gain(b) - gain(a))[0];
    const limits: [number, number, boolean][] = [[beltRate(s), 0, s.belt < MAX_LEVEL], [grown(s), 100 + (field ?? 0), field !== undefined], [(boxRate(s, 0) * boxSize(s, 0)) / (1 + doubleChance(s)), 200, s.boxes[0] < BOX_MAX]];
    const low = limits.sort((p, q) => p[0] - q[0])[0];
    if (low[2]) return low[1];
  }
  return best;
}
/** What a machine that makes nothing, or the Rice House, does right now. */
export function effectOf(s: SaveState, id: number): string {
  const more = (n: number) => `+${Math.round((n - 1) * 100)}% price`;
  return id === 15 ? `${Math.round(scanFine(s) * 100)}% Grade A` : id === 17 ? more(bagBonus(s)) : id === 18 ? more(packBonus(s)) : id === 2 ? `x${wheelBonus(s).toFixed(2)} rice` : id === 8 ? `${(grab(s) * 100).toFixed(1)}% per box` : id === HOUSE ? more(houseBonus(s)) : '';
}
/** Levels that the money allows, one after the other. */
export function canBuy(s: SaveState, id: number): number {
  let n = 0, left = s.cash;
  const from = levelOf(s, id), top = topOf(id);
  while (from + n < top) { const c = costFor(id === HOUSE ? { ...s, house: from + n } : id >= 100 ? { ...s, stations: s.stations.map((l, i) => (i === 1 && id === 100 ? from + n : l)), plots: s.plots.map((l, i) => (i === id - 100 ? from + n : l)) } : { ...s, stations: s.stations.map((l, i) => (i === id ? from + n : l)) }, id, 1); if (c > left) break; left -= c; n++; }
  return n;
}
/** Time away is only a small help: playing always earns far more, even with every upgrade. */
export const offlineShare = (s: SaveState): number => 0.03 + 0.01 * s.upgrades[4];
export const offlineCap = (s: SaveState): number => (4 + 0.5 * s.techs[20]) * 3600;
/** 1% of the level bar for each hour away. */
export const offlineXp = (s: SaveState, secs: number): number => (xpNeed(s.level) * 0.01 * secs) / 3600;

/** Why a recipe cannot be discovered yet. */
export function missing(s: SaveState, id: number): { level: boolean; stations: number[]; from: number[]; region: boolean } {
  const def = recipe(id);
  return { level: s.level < recipeLevel(id), stations: chain(id).filter((st) => !s.stations[st]), from: def.from.filter((r) => s.sold[r] < ingredientNeed(id, r)), region: s.regionTop < def.region };
}
