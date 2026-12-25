import { BELT_LENGTH, type Lay, MACHINES, movedBox, STOPS, STUB } from '../canvas/layout';
import { baseOf, recipe, SIDE_MAKERS, SIDE_SHARE } from '../data/recipes';

/** A place on the belt. With no units in it there is no box there, and a machine can put one down. */
export interface Box {
  /** Size of the box, as the number of upgrades it had when it was packed. */
  lv: number;
  id: number;
  /** 0 is raw rice, otherwise a recipe id. */
  item: number; units: number;
  /** Distance along the belt, and the next stop on the way. */
  s: number; k: number;
  /** Field that will fill it. */
  plot: number;
  gold: boolean; bad: boolean; fine: boolean; bag: boolean;
  /** Counts down while the contents slide in. */
  slide: number;
  /** The machine that has taken it off the belt for now, or 0. Its place on the belt stays free. */
  held: number;
}
/** `have` waits to be worked on, `load` is the batch being made and `prog` how far it is, `out` is finished. All but `out` count the input. */
export interface Machine { have: number; load: number; prog: number; cycle: number; out: number; making: number; wait: number; work: number; /** Adds up until it is this machine's turn to take a box. */ turn: number }
/** Something moving between the belt and a machine: from the belt in, or out to the belt. `box` means the whole box goes. */
export interface Slide { id: number; item: number; t: number; box: boolean; out: boolean; /** Size of the box. */ lv: number }

export interface LineRules {
  speed: number;
  /** Seconds between boxes. */
  gap: number;
  plot: () => number;
  fill: (b: Box, plot: number) => void;
  making: (id: number) => number;
  /** Units of the input a machine can work through each second. 0 is switched off. */
  rate: (id: number) => number;
  /** Share of the boxes a machine takes. */
  grab: number;
  /** How many pieces of an item fit in one box. */
  size: (item: number) => number;
  made: (id: number, b: Box, units: number) => void;
  /** A box comes to a machine that uses nothing of it. True when the machine takes it off the belt to work on it. */
  pass: (id: number, b: Box) => boolean;
  sell: (b: Box) => void;
}
export const SLIDE = 0.5;
/** Pixels between two boxes on the belt. */
export const BOX_GAP = 74;
/** Fields get one in FIELD_SHARE places on the belt and a machine puts down a box every BEAT places. So there is always room for everyone, and a bigger box never gets in the way of another. */
export const FIELD_SHARE = 2, BEAT = 6;
const EPS = 1e-6;

/** One belt that never stops. Machines take from passing boxes and fill empty ones. */
export class Line {
  /** Furthest along first. */
  boxes: Box[] = [];
  machines: Machine[] = Array.from({ length: 21 }, () => ({ have: 0, load: 0, prog: 0, cycle: 1, out: 0, making: 0, wait: 0, work: 0, turn: 0 }));
  slides: Slide[] = [];
  private feedT = 0;
  private fed = 0;
  private nextId = 1;

  step(dt: number, r: LineRules): void {
    for (const id of MACHINES) {
      const m = this.machines[id], make = r.making(id);
      // Half-made goods are lost when the recipe changes, so switching is a choice.
      if (make !== m.making) { m.making = make; m.have = m.load = m.prog = m.out = 0; }
      m.work = Math.max(0, m.work - dt); m.wait += dt;
      if (make) this.work(m, r.rate(id), dt, r.size(make));
    }
    for (const s of this.slides) s.t += dt / SLIDE;
    if (this.slides.length && this.slides[0].t >= 1) this.slides = this.slides.filter((s) => s.t < 1);

    const move = r.speed * dt;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      b.s += move;
      if (b.slide > 0) b.slide = Math.max(0, b.slide - dt / SLIDE);
      while (b.k < STOPS.length && STOPS[b.k].s <= b.s) {
        const at = STOPS[b.k++];
        if (at.kind === 'plot') { if (b.plot === at.id) r.fill(b, at.id); }
        else if (at.kind === 'back') { if (b.held === at.id) { b.held = 0; b.slide = 1; } else this.give(at.id, b, r); }
        else if (at.kind === 'in') { if (b.units > 0) this.take(at.id, b, r); }
        else this.give(at.id, b, r);
      }
    }
    while (this.boxes.length && this.boxes[0].s >= BELT_LENGTH) { const b = this.boxes.shift()!; if (b.units > 0) r.sell(b); }

    this.feedT += dt;
    if (this.feedT >= r.gap) {
      this.feedT = Math.min(r.gap, this.feedT - r.gap);
      this.boxes.push({ lv: 0, id: this.nextId++, item: 0, units: 0, s: 0, k: 0, plot: this.fed++ % FIELD_SHARE ? -1 : r.plot(), gold: false, bad: false, fine: false, bag: false, slide: 0, held: 0 });
    }
  }

  /** Works through batches of whole products. When two full boxes of them wait for a place on the belt, it stops until they are gone. */
  private work(m: Machine, rate: number, dt: number, size: number): void {
    if (rate <= 0) return;
    const n = recipe(m.making).n;
    let left = dt;
    while (left > 0) {
      if (!m.load) {
        if (m.have < n - EPS || m.out >= size * 2) return;
        // Fast machines do several at once, so a batch is never too short to follow.
        m.load = n * Math.min(Math.floor((m.have + EPS) / n), Math.max(1, Math.ceil((rate * 0.5) / n)));
        m.have = Math.max(0, m.have - m.load); m.prog = 0;
      }
      m.cycle = m.load / rate;
      const need = (1 - m.prog) * m.cycle;
      m.work = 0.3;
      if (left < need) { m.prog += left / m.cycle; return; }
      left -= need; m.out += Math.round(m.load / n); m.load = 0; m.prog = 0;
    }
  }
  private take(id: number, b: Box, r: LineRules): void {
    const m = this.machines[id];
    // Spoiled boxes are left alone.
    if (!m.making || b.bad || recipe(m.making).input !== baseOf(b.item) || !this.wants(id, m, r)) { if (r.pass(id, b)) { b.held = id; m.work = 1.2; this.slide(id, b.item, false, b.lv).box = true; } return; }
    m.have += b.units;
    this.slide(id, b.item, false, b.lv).box = true;
    this.empty(b);
  }
  /** It takes whole boxes, and lets some go by for the machines further on. */
  private wants(id: number, m: Machine, r: LineRules): boolean {
    const rate = r.rate(id);
    if (rate <= 0 || m.have >= Math.max(recipe(m.making).n * 2, rate * 3) || (m.turn += r.grab * (SIDE_MAKERS.has(id) ? SIDE_SHARE : 1)) < 1) return false;
    m.turn--;
    return true;
  }
  private give(id: number, b: Box, r: LineRules): void {
    const m = this.machines[id];
    if (!m.making || m.out < 1) return;
    if (b.units > 0 || m.wait < BEAT * r.gap) return;
    b.item = m.making; b.units = Math.min(m.out, r.size(m.making)); b.lv = Math.round(Math.log2(r.size(m.making))); b.slide = 1;
    m.out -= b.units; m.wait = 0;
    r.made(id, b, b.units);
  }
  slide(id: number, item: number, out: boolean, lv = 0): Slide {
    const s = { id, item, t: 0, box: false, out, lv };
    if (this.slides.length < 40) this.slides.push(s);
    return s;
  }
  private empty(b: Box): void { b.units = 0; b.gold = b.bad = b.fine = b.bag = false; }

  /** Gives places on the belt that wait for no field, and have not come past this one yet, to it. */
  assign(plot: number): void {
    const stop = STOPS.find((q) => q.kind === 'plot' && q.id === plot)!.s;
    for (const b of this.boxes) if (b.plot < 0 && b.units <= 0 && b.s < stop - STUB) b.plot = plot;
  }
  /** The belt got longer. Every box keeps its place between the machines around it. */
  move(old: Lay): void { for (const b of this.boxes) Object.assign(b, movedBox(old, b.s)); }
  clear(): void {
    this.boxes = []; this.slides = []; this.feedT = 0;
    for (const m of this.machines) { m.have = m.load = m.prog = m.out = m.wait = m.work = m.turn = 0; m.making = 0; }
  }
}
