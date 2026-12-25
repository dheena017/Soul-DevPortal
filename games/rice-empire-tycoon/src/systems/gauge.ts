import { STOPS, type Stop } from '../canvas/layout';
import { inputNow, MAKERS } from '../data/recipes';
import { levelPower, station } from '../data/stations';
import { short } from './format';
import type { Game } from './game';
import { BOX_GAP } from './line';
import * as calc from './stats';

/** What goes in and out of a structure right now, and how long until the next step. */
export interface Gauge {
  in: { icon: string; n: number; text?: string }; out: { icon: string; n: number; text?: string };
  prog: number; left: number;
  /** Shown instead of the countdown when nothing is running. */
  note?: string;
  speed: string;
  /** Speed compared with level 1. */
  times?: number;
}
const stopOf = (kind: Stop['kind'], id: number): number => STOPS.find((q) => q.kind === kind && q.id === id)?.s ?? 0;
const pic = (item: number) => (item ? `r${item}` : 'grain');
const per = (n: number, unit: string) => `${n < 10 ? n.toFixed(1) : short(n)}${unit}`;

export function gauge(g: Game, id: number): Gauge {
  const s = g.s, on = calc.pace(s, id) > 0, fast = calc.beltPixels(s) * g.odMult;
  if (id === calc.HOUSE) {
    const ready = g.plates.reduce((a, b) => a + b, 0);
    return { in: { icon: 'bowl', n: ready }, out: { icon: 'check', n: s.served }, prog: 1 - g.guestT / g.guestFull, left: Math.max(0, g.guestT), note: on ? undefined : 'Closed', speed: per(on ? 60 / calc.guestGap(s) : 0, ' guests/min') };
  }
  if (id >= 100) {
    // The next empty box on its way to this field
    const k = id - 100, stop = stopOf('plot', k), way = BOX_GAP * Math.max(1, g.fields);
    let d = way;
    for (const b of g.line.boxes) if (b.plot === k && b.units <= 0 && b.s < stop) { d = stop - b.s; break; }
    const size = calc.boxSize(s, 0), ready = Math.min(size, Math.floor(g.stock[k]));
    const rate = calc.plotRate(s, k) * Math.min(1, calc.sent(s) / Math.max(1e-9, calc.grown(s)));
    return { in: { icon: 'water', n: 0, text: `x${calc.wheelBonus(s).toFixed(1)}` }, out: { icon: 'grain', n: ready }, prog: Math.max(0, 1 - d / way), left: d / fast, note: on ? undefined : 'Off', speed: per(rate, '/s'), times: calc.pace(s, id) * levelPower(calc.plotLevel(s, k)) };
  }
  if (id === 2) return { in: { icon: 'water', n: 0, text: 'Stream' }, out: { icon: 'grain', n: 0, text: `x${calc.wheelBonus(s).toFixed(2)}` }, prog: g.wheel, left: (1 - g.wheel) * g.wheelTime, note: on ? undefined : 'Off', speed: `${g.fields} field${g.fields === 1 ? '' : 's'} watered` };
  if (MAKERS.has(id) || s.making[id]) {
    const m = g.line.machines[id], r = s.making[id];
    if (!r) return { in: { icon: 'grain', n: 0 }, out: { icon: 'grain', n: 0 }, prog: 0, left: 0, note: 'Off', speed: '0/s' };
    const rate = g.takes(id) * g.odMult, def = station(id);
    return { in: { icon: pic(inputNow(s.making, r)), n: m.have + m.load }, out: { icon: pic(r), n: m.out }, prog: m.load ? m.prog : 0, left: ((1 - m.prog) * m.cycle) / g.odMult,
      note: !on ? 'Off' : g.jam?.station === id ? 'Jam!' : m.load ? undefined : m.out >= calc.boxSize(s, r) * 2 ? 'Boxes full' : 'Waiting', speed: per(rate, '/s'), times: calc.rateOf(s, id) / def.rate };
  }
  // The rest put the same box back, so the countdown is the box they are holding
  const from = stopOf('in', id), to = stopOf('back', id), last = g.passed[id], held = g.line.boxes.filter((b) => b.held === id), now = held[0];
  return { in: { icon: pic(now?.item ?? last.item), n: held.reduce((n, b) => n + b.units, 0) }, out: { icon: pic(last.item), n: last.units }, prog: now ? Math.min(1, (now.s - from) / (to - from)) : 0, left: now ? Math.max(0, to - now.s) / fast : 0, note: !on ? 'Off' : now ? undefined : 'Waiting', speed: per((60 * fast) / BOX_GAP, ' boxes/min') };
}
