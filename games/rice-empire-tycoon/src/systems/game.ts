import { ACHIEVEMENTS, QUESTS } from '../data/goals';
import { baseOf, discoverCost, GRAIN, ITEMS, MAKERS, SIDE_MAKERS, masteryOf, RECIPES, recipe, recipesOf } from '../data/recipes';
import { TECH_MAX, techCost, techParent } from '../data/research';
import { MAX_LEVEL, STATIONS } from '../data/stations';
import { UPGRADES } from '../data/upgrades';
import { REGROW, SEEDS } from '../data/seeds';
import { DECOR, MAX_DECOR, PRESTIGE_AT, REGIONS, SHOP, type ShopId } from '../data/world';
import { arrange, BELT_LENGTH, canPlace, FIELDS, moved, NOW, STOPS, waiterWay, wayLength, WORLD } from '../canvas/layout';
import { BOX_GAP, Line, type Box, type LineRules } from './line';
import { fresh, load, runnable, save, START_CASH, startMaking, type Ctl, type SaveState } from './state';
import * as calc from './stats';
import { cash, clock } from './format';
import { featureLevel, FEATURES, FIELD_LEVEL, machineLevel, nextMachine, shownMachines, UNLOCKS, upgradeLevel } from '../data/unlocks';

export type GameEvent =
  | { type: 'sale'; amount: number; crit: boolean } | { type: 'collect'; amount: number } | { type: 'work'; station: number }
  | { type: 'upgrade'; station: number } | { type: 'buy' | 'error' | 'jam' | 'rain' | 'overdrive' | 'overdriveEnd' | 'gift' | 'tap' }
  | { type: 'build'; station: number } | { type: 'fix'; station: number; cost: number } | { type: 'visitor'; x: number; y: number; text: string } | { type: 'pick'; x: number; y: number }
  | { type: 'guest'; amount: number; table: number } | { type: 'sell'; amount: number; item: number } | { type: 'harvest' | 'plot' | 'plant'; plot: number } | { type: 'house' } | { type: 'hungry'; table: number } | { type: 'gold' }
  | { type: 'celebrate'; title: string; text: string; icon: string } | { type: 'toast'; text: string; icon?: string };

export interface Guest { x: number; table: number; phase: 'in' | 'wait' | 'order' | 'eat' | 'out'; t: number; look: number; wish: number; happy: boolean;
  /** A friend at the same table, or -1. Side of the table when alone. */
  mate: number; side: number;
  /** Food critics pay four times the tip and a gem. */
  critic: boolean;
  /** Seconds since the guest sat down. */
  wait: number }
/** Carries one dish from the counter to a table (t 0 to 1) and walks back (1 to 2). */
export interface Waiter { guest: Guest | null; table: number; t: number }
export interface Visitor { kind: 'bird' | 'balloon'; x: number; y: number; t: number }

/** Where each field meets the belt, and its number among the stops. */
const PLOT_STOP = Array.from({ length: FIELDS }, (_, p) => { const k = STOPS.findIndex((q) => q.kind === 'plot' && q.id === p); return { k, s: STOPS[k].s }; });
/** What the Stone Grinder makes. */
const FLOUR = new Set(recipesOf(7).map((r) => r.id));
const OD_WAIT = 75;
/** Seconds a jam lasts when nobody pays for the repair. */
const JAM = 60;
/** A repair costs this many seconds of income. */
const REPAIR = 5;
const day = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export class Game {
  s: SaveState;
  hadSave: boolean;
  line = new Line();
  /** Dishes of each recipe that stand ready in the kitchen. */
  plates = new Array<number>(ITEMS).fill(0);
  guests: Guest[] = [];
  waiters: Waiter[] = [];
  visitor: Visitor | null = null;
  jam: { station: number; t: number; cost: number } | null = null;
  rain = 0;
  overdrive = 0;
  overdriveFull = 1;
  goldShower = 0;
  /** Popular recipe that sells for double. */
  craze: { recipe: number; left: number } | null = null;
  mood = new Array<number>(ITEMS).fill(1);
  /** Smoothed cash per second. */
  perSec = 0;
  offline: { cash: number; xp: number; secs: number } | null = null;
  version = 0;
  saveBlocked = false;
  /** Set when a newer tab has taken over the save. This tab must not write any more. */
  replaced = false;

  private readonly listeners = new Set<() => void>();
  private readonly ears = new Set<(e: GameEvent) => void>();
  private turn = 0;
  /** Seconds until each field has grown back after planting. */
  regrow = new Array<number>(FIELDS).fill(0);
  /** Rice that is ready in each field and waits for a box. */
  stock = new Array<number>(FIELDS).fill(0);
  /** No money or noise while the belt is filled at the start. */
  private quiet = false;
  /** Upgrade that pays back fastest: a station id, 0 for the belt, 100 and up for fields. */
  best = 0;
  private tick = 0;
  private slow = 0;
  private earned = 0;
  /** Seconds until the next guest, and how long the wait was at first. */
  guestT = 3; guestFull = 3;
  private jamT = 100;
  private visitT = 45;
  private rainT = 110;
  private crazeT = 80;
  private saveT = 0;

  constructor(state?: SaveState) {
    if (state) { this.s = state; this.hadSave = false; } else { const l = load(); this.s = l.state; this.hadSave = l.found; }
    arrange(shownMachines(this.s.stations)); this.fit();
    this.begin();
  }

  /** Decorations that no longer fit are paid back. */
  private fit(): boolean {
    const n = this.s.decor.length;
    this.s.decor = this.s.decor.filter((d) => { const ok = canPlace(d.x, d.y, []); if (!ok) this.s.cash += DECOR.find((k) => k.id === d.id)?.cost ?? 0; return ok; });
    return this.s.decor.length < n;
  }
  /** Gives the built machines and the next one their places. What stands to the right of a new one moves over with everything on it. */
  private arrange(): void {
    const old = NOW;
    if (!arrange(shownMachines(this.s.stations))) return;
    this.line.move(old);
    for (const d of this.s.decor) d.x = moved(old, d.x) ?? -1;
    if (this.visitor) this.visitor.x = moved(old, this.visitor.x) ?? this.visitor.x;
    if (this.fit()) this.emit({ type: 'toast', text: 'Decorations in the way were paid back', icon: 'tree' });
  }

  /** Fills the belt for the current state. */
  private begin(): void {
    this.arrange();
    this.line.clear();
    this.plates.fill(0);
    this.guests = []; this.waiters = []; this.visitor = null; this.jam = null; this.craze = null;
    this.overdrive = this.rain = this.goldShower = 0; this.regrow.fill(0); this.stock.fill(0);
    this.warm();
    this.perSec = this.flow().cash;
    this.best = calc.bestUpgrade(this.s, this.moodOf);
  }

  /** Runs the belt for a while, so the factory is busy from the first second. */
  private warm(): void {
    this.quiet = true;
    const secs = (BELT_LENGTH / calc.beltPixels(this.s)) * 1.15;
    const rules = this.rules();
    for (let t = 0; t < secs; t += 0.05) { this.grow(0.05); this.line.step(0.05, rules); }
    this.quiet = false;
  }
  /** Units of its input a machine works through each second, without Overdrive. */
  takes = (id: number): number => (calc.rateOf(this.s, id) * (this.jam?.station === id ? 0.2 : 1)) / GRAIN[recipe(this.s.making[id]).input];
  /** How far the Water Wheel is in this turn, 0 to 1, and seconds for a whole one. */
  wheel = 0;
  get wheelTime(): number { return 4 / Math.max(0.1, calc.pace(this.s, 2)); }
  private rules(): LineRules {
    const s = this.s, speed = calc.beltPixels(s), gap = BOX_GAP / speed;
    return {
      speed, gap, grab: calc.grab(s),
      plot: this.nextField, size: (item) => calc.boxSize(s, item),
      fill: this.fill,
      making: (id) => (s.stations[id] ? s.making[id] : 0),
      rate: this.takes,
      made: this.made, pass: this.pass, sell: this.sell,
    };
  }
  private growing = (k: number): boolean => calc.plotLevel(this.s, k) > 0 && calc.pace(this.s, 100 + k) > 0;
  /** How many fields share the places on the belt. */
  get fields(): number { let n = 0; for (let k = 0; k < FIELDS; k++) if (this.growing(k)) n++; return n; }
  /** Rice ripens all the time. A field that gets too few or too small boxes stops when it is full. */
  private grow(dt: number): void {
    const s = this.s, wet = this.rain > 0, size = calc.boxSize(s, 0);
    const k0 = (calc.sent(s, wet) / Math.max(1e-9, calc.grown(s, wet))) * (1 + calc.doubleChance(s)) * (this.visitor?.kind === 'bird' ? 0.7 : 1);
    for (let k = 0; k < FIELDS; k++) {
      if (!this.growing(k)) { this.stock[k] = 0; continue; }
      const rate = calc.plotRate(s, k, wet) * k0 * (this.regrow[k] > 0 ? 0.3 : 1), top = Math.max(size * 2, rate * 8);
      if (this.stock[k] < top) this.stock[k] = Math.min(top, this.stock[k] + rate * dt);
    }
  }
  /** The field that needs the next place on the belt most, or -1 when none has enough for a box. */
  private nextField = (): number => {
    const s = this.s, size = calc.boxSize(s, 0), speed = calc.beltPixels(s), part = calc.sent(s) / Math.max(1e-9, calc.grown(s));
    const sentTo = new Array<number>(FIELDS).fill(0);
    for (const b of this.line.boxes) if (b.plot >= 0 && b.units <= 0 && b.k <= PLOT_STOP[b.plot].k) sentTo[b.plot]++;
    let best = -1, most = 1 - 1e-3;
    for (let i = 1; i <= FIELDS; i++) {
      const k = (this.turn + i) % FIELDS;
      if (!this.growing(k)) continue;
      const v = Math.min(size, this.stock[k] + (calc.plotRate(s, k) * part * PLOT_STOP[k].s) / speed - sentTo[k] * size);
      if (v > most + 1e-6) { most = v; best = k; }
    }
    if (best >= 0) this.turn = best;
    return best;
  };
  /** A field loads its next box with whole pieces. */
  private fill = (b: Box, k: number): void => {
    const n = Math.min(calc.boxSize(this.s, 0), Math.floor(this.stock[k] + 1e-6));
    if (!this.growing(k) || n < 1) return;
    this.stock[k] = Math.max(0, this.stock[k] - n);
    b.item = 0; b.units = n; b.lv = this.s.boxes[0];
    b.bad = Math.random() < calc.badFrom(this.s, k);
  };
  private made = (id: number, b: Box, units: number): void => {
    const s = this.s, r = b.item;
    if (b.slide === 1) {
      b.gold = this.goldShower > 0 || Math.random() < calc.goldChance(s) + (s.flavor === 3 && s.stations[16] ? 0.06 : 0);
      b.fine = Math.random() < calc.fineChance(s);
    }
    if (this.quiet) return;
    const stars = masteryOf(r, s.sold[r]);
    s.sold[r] += units;
    if (masteryOf(r, s.sold[r]) > stars) this.emit({ type: 'toast', text: `${recipe(r).name} earned a star: +10% price`, icon: 'star' });
    this.emit({ type: 'work', station: id });
  };
  /** Machines that work on a box and put it back. */
  private pass = (id: number, b: Box): boolean => {
    const s = this.s;
    if (!s.stations[id] || MAKERS.has(id)) return false;
    // The scanner takes every bad box and tests some others, the silo wants flour, and the packers take food.
    if (id === 15 ? !b.bad && b.id % 2 > 0 : id === 8 ? !FLOUR.has(b.item) : !b.item) return false;
    // At half speed, only every second box gets done.
    if (Math.random() >= calc.pace(s, id)) return false;
    const p = this.passed[id]; p.item = b.item; p.units = b.units;
    if (id === 15) { if (b.bad) { b.bad = false; if (Math.random() < calc.scanFine(s)) b.fine = true; } }
    else if (id === 17) b.bag = true;
    return true;
  };
  /** What each machine that puts boxes back had last. */
  passed = Array.from({ length: 21 }, () => ({ item: 0, units: 0 }));
  private quality = (b: Box): number => (b.gold ? 5 : 1) * (b.fine ? 1.5 : 1) * (b.bad ? 0.4 : 1);
  /** Everything on the belt is sold here, at the Rice House. */
  private sell = (b: Box): void => {
    if (this.quiet) return;
    const s = this.s, crit = Math.random() < 0.05 * s.upgrades[14];
    const value = b.units * calc.priceOf(s, b.item) * this.moodOf(b.item) * this.quality(b) * (crit ? 10 : 1);
    this.earn(value);
    if (b.gold) { s.golds++; this.emit({ type: 'gold' }); }
    this.addXp(0.5 + b.item * 0.08);
    this.addRp(0.07 + s.level * 0.001);
    if (b.item) this.plates[b.item] = Math.min(4, this.plates[b.item] + 1);
    this.emit({ type: 'sell', amount: value, item: b.item });
    if (crit) this.emit({ type: 'sale', amount: value, crit });
  };

  // ---- Listening ----
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.version;
  on(fn: (e: GameEvent) => void) { this.ears.add(fn); return () => { this.ears.delete(fn); }; }
  emit(e: GameEvent) { if (this.quiet) return; for (const fn of this.ears) fn(e); }
  private changed() { this.version++; for (const fn of this.listeners) fn(); }

  // ---- Clock ----
  get odMult(): number { return this.overdrive > 0 ? 2 + this.s.upgrades[9] : 1; }
  moodOf = (r: number): number => this.mood[r] * (this.craze?.recipe === r ? 2 : 1);
  /** What the Rice House pays for one of these now. 0 is raw rice. */
  priceNow = (id: number): string => cash(calc.priceOf(this.s, id) * this.moodOf(id));
  flow = (): calc.Flow => calc.flow(this.s, this.moodOf);
  step(dt: number): void {
    this.arrange();
    const s = this.s;
    s.seconds += dt;
    // Overdrive runs time faster for the whole line, so no part is left behind.
    const fast = dt * this.odMult;
    if (this.overdrive > 0 && (this.overdrive -= dt) <= 0) { this.overdrive = 0; s.odWait = this.odRest; this.emit({ type: 'overdriveEnd' }); }
    if (this.overdrive <= 0) s.odWait = Math.max(0, s.odWait - dt);
    this.goldShower = Math.max(0, this.goldShower - dt);
    for (let k = 0; k < FIELDS; k++) this.regrow[k] = Math.max(0, this.regrow[k] - dt);

    if (calc.pace(s, 2)) this.wheel = (this.wheel + fast / this.wheelTime) % 1;
    this.grow(fast);
    this.line.step(fast, this.rules());
    this.runGuests(dt);

    this.tick += dt;
    if (this.tick >= 0.15) { this.tick = 0; this.changed(); }
    this.slow += dt;
    if (this.slow >= 1) { this.second(this.slow); this.slow = 0; }
  }

  private runGuests(dt: number): void {
    const s = this.s, open = calc.tables(s);
    // Nobody comes to eat before the first field grows. A closed house gets no new guests.
    if (s.stations[1] && calc.pace(s, calc.HOUSE)) this.guestT -= dt;
    if (this.guestT <= 0) {
      this.guestT = this.guestFull = calc.guestGap(s) * (0.7 + Math.random() * 0.6);
      const free = Array.from({ length: open }, (_, i) => i).filter((i) => !this.guests.some((g) => g.table === i && g.phase !== 'out'));
      if (free.length && this.guests.length < 12) this.guests.push({ x: 0, phase: 'in', t: 0, look: Math.floor(Math.random() * 36), table: free[Math.floor(Math.random() * free.length)], wish: this.wish(), happy: false,
        mate: Math.random() < 0.4 + 0.06 * s.upgrades[13] ? Math.floor(Math.random() * 36) : -1, side: Math.random() < 0.5 ? -1 : 1, critic: s.house >= 3 && Math.random() < 0.04 + 0.02 * s.upgrades[11], wait: 0 });
    }
    this.runWaiters(dt);
    for (const g of this.guests) {
      if (g.phase === 'wait' || g.phase === 'order') g.wait += dt;
      if (g.phase === 'order') continue;
      // The kitchen starts as soon as it has the dish.
      if (g.phase === 'wait' && g.wait > 1.5 && this.plates[g.wish] > 0) { this.plates[g.wish]--; g.phase = 'order'; g.t = 0; continue; }
      g.t += dt / (g.phase === 'eat' ? 4 : g.phase === 'wait' ? calc.patience(s) : 3);
      if (g.t < 1) continue;
      g.t = 0;
      if (g.phase === 'in') g.phase = 'wait';
      else if (g.phase === 'wait') { g.phase = 'out'; this.rate(1); this.emit({ type: 'hungry', table: g.table }); }
      else if (g.phase === 'eat') g.phase = 'out';
      else g.x = 1;
    }
    this.guests = this.guests.filter((g) => !g.x);
  }
  /** Something the factory makes now, mostly what it makes most of. */
  private wish(): number {
    const share = this.flow().share;
    let n = Math.random() * share.reduce((a, b, r) => a + (r ? Math.sqrt(b) : 0), 0);
    for (let r = 1; r < share.length; r++) if (share[r] > 0 && (n -= Math.sqrt(share[r])) <= 0) return r;
    return 2;
  }
  /** The rating follows the last few dozen guests. */
  private rate(stars: number): void { this.s.rating += (stars - this.s.rating) * 0.05; }
  private runWaiters(dt: number): void {
    while (this.waiters.length < calc.waiters(this.s)) this.waiters.push({ guest: null, table: 0, t: 2 });
    for (const w of this.waiters) {
      if (w.t >= 2) {
        const next = this.guests.find((g) => g.phase === 'order' && !this.waiters.some((q) => q.guest === g));
        if (!next) continue;
        w.guest = next; w.table = next.table; w.t = 0;
      }
      w.t += (dt * 230 * (1 + 0.2 * this.s.upgrades[10])) / wayLength(waiterWay(w.table));
      if (w.t >= 1 && w.guest) { this.deliver(w.guest); w.guest = null; }
    }
  }
  /** Food arrives: the guest pays a tip, worth a few seconds of income, and eats. Quick service gives a better rating. */
  private deliver(g: Guest): void {
    const s = this.s;
    this.rate(5 - 4 * Math.min(1, g.wait / calc.patience(s)));
    g.phase = 'eat'; g.t = 0; g.happy = true;
    s.served++;
    this.addXp(6);
    this.addRp(3 + s.level * 0.08);
    const value = this.perSec * 5 * (g.mate >= 0 ? 1.4 : 1) * (g.critic ? 4 : 1) * calc.tipRate(s);
    this.reward(value);
    if (g.critic) { s.gems++; this.emit({ type: 'toast', text: 'The food critic loved it: +1 gem', icon: 'gem' }); }
    this.emit({ type: 'guest', amount: value, table: g.table });
  }

  private earn(n: number): void {
    this.s.cash += n; this.s.runEarned += n; this.s.totalEarned += n; this.earned += n;
    this.s.bestRun = Math.max(this.s.bestRun, this.s.runEarned);
  }
  addRp(n: number): void { this.s.rp += n * calc.rpBoost(this.s); }
  addXp(n: number): void {
    const s = this.s;
    s.xp += n * calc.xpBoost(s);
    while (s.xp >= calc.xpNeed(s.level)) {
      s.xp -= calc.xpNeed(s.level);
      s.level++;
      s.gems += s.level % 5 ? 1 : 5;
      s.rp += 3 + s.level;
      // What opens at this level is said by name, the biggest thing first.
      const now = UNLOCKS.filter((u) => u.level === s.level), u = ['land', 'machine', 'field', 'feature', 'seed', 'recipe'].map((k) => now.find((x) => x.kind === k)).find(Boolean);
      if (u) this.emit({ type: 'toast', text: `Lv. ${s.level} opens ${u.name}${now.length > 1 ? `, and ${now.length - 1} more` : ''}`, icon: u.kind === 'machine' ? `m${u.id}` : u.kind === 'recipe' ? `r${u.id}` : u.kind === 'feature' ? FEATURES[u.id].icon : u.kind === 'land' ? 'map' : u.kind === 'field' ? 'field' : 'grain' });
      else this.emit({ type: 'toast', text: `Level ${s.level}: +${s.level % 5 ? 1 : 5} gem${s.level % 5 ? '' : 's'}`, icon: 'goldstar' });
    }
  }

  /** Slower things, once a second. */
  private second(dt: number): void {
    const s = this.s;
    this.perSec += (this.earned / dt - this.perSec) * 0.04;
    this.earned = 0;

    // The market likes variety: the more of the sales one product makes up, the less it pays.
    const f = this.flow();
    for (const r of RECIPES) this.mood[r.id] += (1.15 - 0.3 * f.share[r.id] - this.mood[r.id]) * 0.05;
    this.best = calc.bestUpgrade(s, this.moodOf);
    if (this.craze) { if ((this.craze.left -= dt) <= 0) this.craze = null; }
    else if ((this.crazeT -= dt) <= 0) {
      this.crazeT = 100 + Math.random() * 60;
      const known = RECIPES.filter((r) => s.recipes[r.id] && runnable(s, r.id)).slice(-6);
      if (known.length > 1) {
        const pick = known[Math.floor(Math.random() * known.length)];
        this.craze = { recipe: pick.id, left: 90 };
        this.emit({ type: 'toast', text: `Everyone wants ${pick.name}! It pays double`, icon: 'fire' });
      }
    }

    if (this.jam) { if ((this.jam.t -= dt) <= 0) this.jam = null; }
    else if ((this.jamT -= dt) <= 0) {
      this.jamT = 75 + Math.random() * 60;
      const busy = STATIONS.filter((d) => s.stations[1] && s.stations[d.id] && s.making[d.id] && calc.pace(s, d.id));
      if (busy.length) { this.jam = { station: busy[Math.floor(Math.random() * busy.length)].id, t: JAM * (1 - 0.08 * s.upgrades[19]), cost: Math.max(100, Math.round(this.flow().cash * REPAIR)) }; this.emit({ type: 'jam' }); }
    }
    if (this.visitor) { if ((this.visitor.t -= dt) <= 0) this.visitor = null; }
    else if ((this.visitT -= dt) <= 0) {
      this.visitT = 45 + Math.random() * 50;
      this.visitor = Math.random() < 0.5 ? { kind: 'bird', x: this.near(), y: 775, t: 25 } : { kind: 'balloon', x: this.near(), y: 480, t: 25 };
    }
    if (this.rain > 0) this.rain = Math.max(0, this.rain - dt);
    else if ((this.rainT -= dt) <= 0) { this.rainT = 170 + Math.random() * 90; this.rain = 40; this.emit({ type: 'rain' }); }

    for (let i = 0; i < ACHIEVEMENTS.length; i++) if (!s.claimed.includes(i) && !this.told.has(i) && ACHIEVEMENTS[i].has(s) >= ACHIEVEMENTS[i].need) { this.told.add(i); this.emit({ type: 'toast', text: `Trophy ready: ${ACHIEVEMENTS[i].name}`, icon: 'trophy' }); }
    if ((this.saveT += dt) >= 10) { this.saveT = 0; this.persist(); }
  }
  /** Middle of the player's view, so surprises turn up where they can be seen. */
  viewX = 700;
  private near = (): number => Math.min(WORLD.w - 300, Math.max(300, this.viewX + (Math.random() - 0.5) * 600));
  private told = new Set<number>();

  costOf = (id: number): number => (id >= 200 ? calc.boxCost(this.s, id - 200) : id >= 100 ? calc.plotCost(this.s, id - 100) : id === calc.HOUSE ? calc.houseCost(this.s) : id ? calc.levelCost(this.s, id) : calc.beltCost(this.s));
  upgradeAny(id: number, quiet = false): boolean { return id >= 200 ? this.upgradeBox(id - 200, quiet) : id >= 100 ? this.upgradePlot(id - 100, 1, quiet) > 0 : id === calc.HOUSE ? this.upgradeHouse(1, quiet) > 0 : id ? this.upgradeStation(id, 1, quiet) > 0 : this.upgradeBelt(quiet); }

  /** Cash given directly to the wallet, counted as earnings. */
  private reward(money: number, rp = 0, gems = 0): void {
    this.s.cash += money; this.s.runEarned += money; this.s.totalEarned += money; this.s.gems += gems;
    this.s.bestRun = Math.max(this.s.bestRun, this.s.runEarned);
    if (rp) this.addRp(rp);
  }

  // ---- Buying ----
  /** Says how much is missing and how long that takes, instead of only a sound. */
  private poor(cost: number): void {
    const gap = Math.max(1, cost - this.s.cash), secs = gap / this.flow().cash;
    const wait = this.stopped ? '. The factory is off' : secs < 6 * 3600 ? `, about ${clock(Math.max(1, Math.ceil(secs)))}` : '';
    this.emit({ type: 'error' }); this.emit({ type: 'toast', text: `You need ${cash(gap)} more${wait}`, icon: 'coin' });
  }
  /** True when the player has switched so much off that no money can come in. */
  get stopped(): boolean { return this.s.stations[1] > 0 && this.flow().cash <= 0; }
  /** Switches everything on again. It is free, so a player with no money can always go on. */
  restart(): void { for (const id of Object.keys(this.s.ctl).map(Number)) this.control(id, { off: false }); }
  private pay(cost: number): boolean {
    if (this.s.cash + 1e-6 < cost) { this.poor(cost); return false; }
    this.s.cash -= cost;
    return true;
  }
  /** Says at which level something opens. */
  private early(name: string, level: number): void { this.emit({ type: 'error' }); this.emit({ type: 'toast', text: `${name} opens at Lv. ${level}. Sell, build and upgrade for XP`, icon: 'lock' }); }
  /** Builds a machine that is still locked. Its first recipe comes with it. */
  build(id: number): boolean {
    const s = this.s, name = STATIONS.find((d) => d.id === id)?.name;
    if (!name || id === 1 || s.stations[id]) return false;
    const next = nextMachine(s.stations);
    if (id !== next) { this.emit({ type: 'error' }); this.emit({ type: 'toast', text: `Build the ${STATIONS.find((d) => d.id === next)!.name} first`, icon: 'lock' }); return false; }
    if (!calc.machineOpen(s, id)) { this.early(name, machineLevel(id)); return false; }
    if (!this.pay(calc.buildCost(s, id))) return false;
    s.stations[id] = 1;
    if (MAKERS.has(id)) s.recipes[s.making[id] = recipesOf(id)[0].id] = true;
    this.addXp(20 + machineLevel(id) * 15);
    this.best = calc.bestUpgrade(s, this.moodOf);
    this.arrange();
    this.emit({ type: 'build', station: id });
    this.emit({ type: 'celebrate', title: name, text: STATIONS.find((d) => d.id === id)!.does, icon: `m${id}` });
    this.changed();
    return true;
  }
  /** Buys up to `times` levels and returns how many it could pay for. */
  upgradeStation(id: number, times = 1, quiet = false): number {
    const s = this.s;
    let n = 0;
    while (n < times && s.stations[id] > 0 && s.stations[id] < MAX_LEVEL) {
      const cost = calc.levelCost(s, id);
      if (s.cash < cost) break;
      s.cash -= cost; s.stations[id]++; n++;
      this.addXp(5);
    }
    if (n) { if (!quiet) this.emit({ type: 'upgrade', station: id }); this.changed(); } else if (!quiet && s.stations[id] < MAX_LEVEL) this.poor(calc.levelCost(s, id));
    return n;
  }
  /** Unlocks the next field, or buys up to `times` levels for an open one. Returns how many it could pay for. */
  upgradePlot(k: number, times = 1, quiet = false): number {
    const s = this.s, isNew = !calc.plotLevel(s, k);
    if (!calc.plotShown(s, k)) return 0;
    if (!calc.plotOpen(s, k)) { if (!quiet) this.early(`Field ${k + 1}`, FIELD_LEVEL[k]); return 0; }
    let n = 0;
    while (n < (isNew ? 1 : times) && calc.plotLevel(s, k) < MAX_LEVEL) {
      const cost = calc.plotCost(s, k);
      if (s.cash < cost) break;
      s.cash -= cost; n++;
      if (k) s.plots[k]++; else s.stations[1]++;
      this.addXp(isNew ? 20 + k * 40 : 5);
    }
    // The first field fills the empty places that are already on their way to it.
    if (n && isNew && k === 0) this.line.assign(0);
    if (n) { if (!quiet) this.emit({ type: 'plot', plot: k }); this.changed(); } else if (!quiet && calc.plotLevel(s, k) < MAX_LEVEL) this.poor(calc.plotCost(s, k));
    return n;
  }
  /** Tapping a field cuts some rice by hand, which goes into its next box. */
  harvest(k: number): void {
    const rate = calc.plotRate(this.s, k);
    if (!rate) return;
    this.stock[k] = Math.min(Math.max(rate * 12, this.stock[k]), this.stock[k] + rate * 0.8);
    this.addXp(0.3);
    this.emit({ type: 'harvest', plot: k });
  }
  /** Doubles what fits in the boxes of one item. */
  upgradeBox(kind: number, quiet = false): boolean {
    const s = this.s, item = baseOf(kind);
    if (s.boxes[item] >= calc.BOX_MAX || (item && !s.recipes[item]) || !this.pay(calc.boxCost(s, item))) return false;
    s.boxes[item]++;
    this.addXp(5);
    if (!quiet) this.emit({ type: 'buy' });
    this.best = calc.bestUpgrade(s, this.moodOf);
    this.changed();
    return true;
  }
  upgradeHouse(times = 1, quiet = false): number {
    const s = this.s, stage = calc.houseStage(s), tables = calc.tables(s);
    let n = 0;
    while (n < times && s.house < calc.HOUSE_MAX && s.cash >= calc.houseCost(s)) { s.cash -= calc.houseCost(s); s.house++; n++; this.addXp(12); }
    if (!n) { if (!quiet && s.house < calc.HOUSE_MAX) this.poor(calc.houseCost(s)); return 0; }
    if (!quiet) this.emit({ type: 'house' });
    if (calc.houseStage(s) > stage) this.emit({ type: 'toast', text: s.house < 30 ? 'The Rice House has grown and has a new waiter' : 'The Rice House has grown', icon: 'house' });
    else if (calc.tables(s) > tables) this.emit({ type: 'toast', text: 'New table for guests', icon: 'house' });
    this.changed();
    return n;
  }
  /** Plants another kind of rice. The field needs a moment to grow back. */
  plant(k: number, seed: number): boolean {
    const s = this.s;
    if (s.seeds[k] === seed || !SEEDS[seed] || s.level < SEEDS[seed].level) return false;
    s.seeds[k] = seed; this.regrow[k] = REGROW;
    this.best = calc.bestUpgrade(s, this.moodOf);
    this.emit({ type: 'plant', plot: k });
    this.changed();
    return true;
  }
  /** Income per second, tips included, if a field grew something else. */
  incomeWithSeed(k: number, seed: number): number {
    const s = { ...this.s, seeds: this.s.seeds.map((v, i) => (i === k ? seed : v)) }, cash = calc.flow(s, this.moodOf).cash;
    return cash * (1 + (4 * calc.tipRate(s)) / calc.seatTime(s));
  }
  upgradeBelt(quiet = false): boolean {
    if (this.s.belt >= MAX_LEVEL) return false;
    if (!this.pay(calc.beltCost(this.s))) return false;
    this.s.belt++;
    this.addXp(5);
    if (!quiet) this.emit({ type: 'buy' });
    this.changed();
    return true;
  }
  buyUpgrade(id: number): boolean {
    const s = this.s;
    if (!calc.upgradeOpen(s, id)) { this.early(UPGRADES[id - 1].name, upgradeLevel(id)); return false; }
    if (s.upgrades[id] >= UPGRADES[id - 1].max || !this.pay(calc.powerCost(s, id))) return false;
    s.upgrades[id]++;
    this.addXp(30);
    this.emit({ type: 'buy' });
    this.changed();
    return true;
  }
  techOpen = (id: number): boolean => !techParent(id) || this.s.techs[techParent(id)] >= 2;
  research(id: number): boolean {
    const s = this.s;
    const cost = techCost(id, s.techs[id]);
    if (s.techs[id] >= TECH_MAX || !this.techOpen(id) || s.rp < cost) { this.emit({ type: 'error' }); return false; }
    s.rp -= cost; s.techs[id]++;
    this.addXp(25);
    this.emit({ type: 'buy' });
    this.changed();
    return true;
  }
  canDiscover(id: number): boolean {
    const m = calc.missing(this.s, id);
    return !this.s.recipes[id] && !m.level && !m.stations.length && !m.from.length && !m.region;
  }
  discover(id: number): boolean {
    const s = this.s;
    if (!this.canDiscover(id) || !this.pay(discoverCost(id))) return false;
    s.recipes[id] = true;
    this.addXp(50 + id * 12);
    this.addRp(5 + id * 2);
    const at = recipe(id).maker, now = s.making[at];
    if ((!now && MAKERS.has(at)) || this.incomeWith(at, id) > this.incomeWith(at, now)) s.making[at] = id;
    this.emit({ type: 'celebrate', title: recipe(id).name, text: 'New recipe discovered', icon: `r${id}` });
    this.changed();
    return true;
  }
  /** Income per second if a machine made something else. */
  incomeWith = (id: number, r: number): number => calc.flow({ ...this.s, making: this.s.making.map((m, i) => (i === id ? r : m)) }, this.moodOf).cash;
  /** Sets what a machine makes. The Scanner and the Silo can make nothing (0) and only do their own job. */
  setMaking(id: number, r: number): boolean {
    const s = this.s;
    if (!s.stations[id] || !(MAKERS.has(id) || SIDE_MAKERS.has(id)) || (r && (recipe(r).maker !== id || !s.recipes[r]))) return false;
    s.making[id] = r;
    this.best = calc.bestUpgrade(s, this.moodOf);
    this.emit({ type: 'tap' });
    this.changed();
    return true;
  }
  /** Switches a structure on or off, or changes its speed, or the water side of a field. */
  control(id: number, change: Partial<Ctl>): void {
    const s = this.s, c = { ...calc.ctlOf(s, id), ...change };
    c.pace = Math.min(1, Math.max(0.1, c.pace));
    if (c.off || c.flip || c.pace < 1) s.ctl[id] = c; else delete s.ctl[id];
    if (change.off === false && MAKERS.has(id) && !s.making[id]) s.making[id] = recipesOf(id).filter((r) => s.recipes[r.id]).pop()?.id ?? 0;
    // A machine that is switched off cannot be jammed.
    if (c.off && this.jam?.station === id) this.jam = null;
    this.best = calc.bestUpgrade(s, this.moodOf);
    if (change.pace === undefined) this.emit({ type: 'tap' });
    this.changed();
  }
  setFlavor(i: number): void { this.s.flavor = i; this.emit({ type: 'tap' }); this.changed(); }

  // ---- Things to do ----
  /** Seconds between two Overdrives. */
  get odRest(): number { return OD_WAIT * (1 - 0.04 * this.s.techs[15]); }
  startOverdrive(): boolean {
    if (this.overdrive > 0 || this.s.odWait > 0) { this.emit({ type: 'error' }); return false; }
    this.overdriveFull = this.overdrive = 15 + 15 * this.s.upgrades[8];
    this.s.overdrives++;
    this.emit({ type: 'overdrive' });
    this.changed();
    return true;
  }
  fixJam(): void {
    if (!this.jam) return;
    const { station: id, cost } = this.jam;
    if (this.s.cash < cost) { this.emit({ type: 'error' }); this.emit({ type: 'toast', text: `You need ${cash(cost)}. It starts again by itself in ${clock(Math.ceil(this.jam.t))}`, icon: 'coin' }); return; }
    this.s.cash -= cost;
    this.jam = null;
    this.s.fixes++;
    this.addRp(3); this.addXp(6);
    this.emit({ type: 'fix', station: id, cost });
    this.changed();
  }
  tapVisitor(): void {
    const v = this.visitor;
    if (!v) return;
    this.visitor = null;
    let text: string;
    if (v.kind === 'bird') { this.s.birds++; const n = 500 + this.flow().cash * 12; this.reward(n); text = `+${cash(n)}`; }
    else {
      const roll = Math.random();
      if (roll < 0.3) { const g = 1 + Math.floor(Math.random() * 3); this.reward(0, 0, g); text = `+${g} gems`; }
      else if (roll < 0.6) { this.reward(0, 10 + this.s.level * 0.3); text = 'Research points!'; }
      else { const n = 1000 + this.flow().cash * 30; this.reward(n); text = `+${cash(n)}`; }
    }
    this.addXp(8);
    this.emit({ type: 'visitor', x: v.x, y: v.y, text });
    this.changed();
  }
  /** Tapping a spoiled box makes it good again, so machines will take from it. */
  pickBox(t: Box, x: number, y: number): void {
    if (!t.bad) return;
    t.bad = false; t.fine = true;
    this.s.picked++;
    this.addXp(2);
    this.emit({ type: 'pick', x, y });
  }

  decorCost = (id: string): number => (DECOR.find((d) => d.id === id)?.cost ?? 0) * 1.25 ** this.s.decor.filter((d) => d.id === id).length;
  placeDecor(id: string, x: number, y: number): boolean {
    const full = this.s.decor.length >= MAX_DECOR;
    if (full || !canPlace(x, y, this.s.decor)) { this.emit({ type: 'error' }); this.emit({ type: 'toast', text: full ? `All ${MAX_DECOR} places are used` : 'No room here, try free ground', icon: 'tree' }); return false; }
    if (!this.pay(this.decorCost(id))) return false;
    this.s.decor.push({ id, x, y });
    this.addXp(10);
    this.emit({ type: 'buy' });
    this.changed();
    return true;
  }
  /** Gives back what the last one of its kind cost, so moving things around is free. */
  removeDecor(i: number): void {
    const [d] = this.s.decor.splice(i, 1);
    if (d) { this.s.cash += this.decorCost(d.id); this.emit({ type: 'tap' }); this.changed(); }
  }

  get questDone(): boolean { const q = QUESTS[this.s.quest]; return !!q && q.has(this.s) >= q.need; }
  claimQuest(): boolean {
    const q = QUESTS[this.s.quest];
    if (!q || !this.questDone) return false;
    this.reward(q.cash, q.rp, q.gems);
    this.addXp(25 + this.s.quest * 5);
    this.s.quest++;
    this.emit({ type: 'collect', amount: q.cash });
    this.changed();
    return true;
  }
  claimTrophy(i: number): void {
    const a = ACHIEVEMENTS[i];
    if (this.s.claimed.includes(i) || a.has(this.s) < a.need) return;
    this.s.claimed.push(i);
    this.s.gems += a.gems;
    this.emit({ type: 'gift' });
    this.changed();
  }
  get giftReady(): boolean { return this.s.giftDay !== day(); }
  /** Day 1 to 7 of the gift that is ready, or of the one taken today. A missed day starts again at 1. */
  get giftNo(): number {
    const s = this.s, y = new Date(); y.setDate(y.getDate() - 1);
    return !this.giftReady ? s.giftStreak : s.giftDay === day(y) ? (s.giftStreak % 7) + 1 : 1;
  }
  claimGift(): { gems: number; cash: number } | null {
    const s = this.s;
    if (!this.giftReady) return null;
    s.giftStreak = this.giftNo;
    s.giftDay = day();
    const gems = [0, 3, 4, 5, 6, 8, 10, 25][s.giftStreak];
    const money = 5000 + this.flow().cash * 120 * s.giftStreak;
    this.reward(money, 0, gems);
    this.emit({ type: 'gift' });
    this.changed();
    return { gems, cash: money };
  }
  buyShop(id: ShopId): boolean {
    const s = this.s;
    const item = SHOP.find((i) => i.id === id)!;
    if (s.gems < item.gems || (id === 'slot' && s.extraSlot) || (id === 'overdrive' && (this.overdrive > 0 || !s.odWait))) { this.emit({ type: 'error' }); return false; }
    s.gems -= item.gems;
    if (id === 'overdrive') s.odWait = 0;
    else if (id === 'gold') this.goldShower += 45;
    else if (id === 'warp') this.reward(this.flow().cash * 1800);
    else if (id === 'rp') this.addRp(60 + s.level * 8);
    else s.extraSlot = true;
    this.emit({ type: 'buy' });
    this.changed();
    return true;
  }

  // ---- Big steps ----
  travel(i: number): boolean {
    const s = this.s;
    const r = REGIONS[i];
    if (i === s.region) return false;
    if (i > s.regionTop) {
      if (i !== s.regionTop + 1 || s.level < r.level || !this.pay(r.fee)) { this.emit({ type: 'error' }); return false; }
      s.regionTop = i;
      this.emit({ type: 'celebrate', title: r.name, text: `All sales now pay ${r.profit}x`, icon: 'map' });
    }
    s.region = i;
    this.emit({ type: 'tap' });
    this.changed();
    return true;
  }
  get prestigeStars(): number { return calc.starsFor(this.s.runEarned); }
  /** Both goals shown on the Prestige page: the level and the money of this run. */
  get canPrestige(): boolean { return this.s.level >= featureLevel('prestige') && this.s.runEarned >= PRESTIGE_AT; }
  prestige(): boolean {
    const old = this.s;
    const stars = this.prestigeStars;
    if (!this.canPrestige) return false;
    const n = fresh();
    // Kept for good: stars, gems, level, research, recipes, regions, decorations, records.
    this.s = {
      ...old, stars: old.stars + stars, prestiges: old.prestiges + 1, cash: START_CASH * (1 + old.stars + stars), runEarned: 0,
      stations: old.stations.map((v, i) => (i === 1 || v ? 1 : 0)), belt: 1, plots: n.plots, boxes: n.boxes, house: 1, making: startMaking(), ctl: {}, upgrades: n.upgrades, odWait: 0,
    };
    this.begin();
    this.emit({ type: 'celebrate', title: `+${stars} Prestige Stars`, text: `Every sale now pays ${calc.starBonus(this.s).toFixed(1)}x`, icon: 'star' });
    this.persist();
    this.changed();
    return true;
  }
  reset(): void {
    const { volume, muted } = this.s;
    this.s = { ...fresh(), volume, muted };
    this.told.clear();
    this.hadSave = false;
    this.offline = null;
    this.begin();
    this.persist();
    this.changed();
  }

  /** Pays for time away. Called once when the game opens. */
  settleOffline(now = Date.now()): void {
    const away = Math.min((now - this.s.lastSeen) / 1000, calc.offlineCap(this.s));
    this.s.lastSeen = now;
    if (!(away > 90)) return;
    const pay = this.flow().cash * calc.offlineShare(this.s) * away;
    // Money that was not collected yet stays in the pile.
    this.offline = { cash: pay + (this.offline?.cash ?? 0), xp: calc.offlineXp(this.s, away) + (this.offline?.xp ?? 0), secs: away + (this.offline?.secs ?? 0) };
    this.changed();
  }
  takeOffline(): void {
    if (!this.offline) return;
    this.reward(this.offline.cash);
    this.addXp(this.offline.xp);
    this.emit({ type: 'collect', amount: this.offline.cash });
    this.offline = null;
    this.persist();
    this.changed();
  }
  set(patch: Partial<Pick<SaveState, 'volume' | 'muted' | 'hints'>>): void { Object.assign(this.s, patch); this.changed(); }
  persist(): void { if (this.replaced) return; this.saveBlocked = !save(this.s); }
}
