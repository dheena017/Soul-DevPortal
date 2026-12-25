/**
 * Where everything stands. One belt passes the fields from the left, then winds
 * up and down around every machine until it reaches the Rice House on the right.
 * Only the built machines and the next one to build have a place. `arrange` makes the belt longer
 * when one is added, so everything to its right moves over. The values marked `let` change with it.
 */
export interface Pt { x: number; y: number }
export const HORIZON = 330;
/** Upper and lower lanes of the belt, and the row of machines between them. */
export const TOP = 395, BOT = 830, LINE_Y = 640;
export const YARD_END = 900, ROAD_Y = 990;

const LEG0 = 1960, PITCH = 370;
/** The Water Wheel stands above the belt, between the first fields and the Optical Scanner. */
const WHEEL: Pt = { x: LEG0 - 172, y: 474 };
/** The main belt runs between two rows of fields. Field 1 is next to the wheel and the rest follow from right to left, odd ones above the belt and even ones below. */
export const FIELDS = 12, ROW = 152;
export const sideOf = (k: number): number => (k % 2 ? 1 : -1);
export const PLOTS: readonly Pt[] = Array.from({ length: FIELDS }, (_, i) => ({ x: WHEEL.x - 268 - Math.floor(i / 2) * 250, y: LINE_Y + sideOf(i) * ROW }));
/** Name tags sit on the edge away from the belt. */
export const plotTagY = (k: number): number => PLOTS[k].y + sideOf(k) * 79;
/** Left and right end of the fields. */
export const FARM_START = PLOTS[FIELDS - 1].x - 114, FARM_END = PLOTS[0].x + 114;
/** Machines in the order the belt passes them, by station id. */
export const PADS: readonly number[] = [15, 5, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18];
/** These take a box off the belt, do something to it and put the same box back. The others use up what they take. */
export const HANDLERS: ReadonlySet<number> = new Set([15, 8, 17, 18]);
/** Every machine there is. The wheel serves the fields and stands between them and the belt machines. Id 3 is no longer used. */
export const MACHINES: readonly number[] = [2, ...PADS];
/** Stations that can be seen now, from left to right, and those of them that stand at the belt. */
export let ORDER: readonly number[] = [1, ...MACHINES], ROW_PADS: readonly number[] = PADS;
/** The upright stretches of the belt, on both sides of each machine. */
export let LEGS: readonly number[] = [];
/** Middle of the in and out ramps, seen from the belt beside them. */
export const PORT = 66;
/** Where the belt goes down for the last time. */
export let END_LEG = 0;
/** The same with every machine built. */
export const FULL_END = LEG0 + PADS.length * PITCH;

/** Station id to its place. Station 1 is the first field. Machines that are not shown yet are far out of sight. */
export let SPOTS: readonly Pt[] = [];
/** 50 is the Rice House. Ids from 100 up are fields. */
export const spot = (id: number): Pt => (id === 50 ? RESTAURANT : id >= 100 ? PLOTS[id - 100] : SPOTS[id]);
/** Position of a station in the flow, 1 to 17, which is the number shown on it. */
export const numberOf = (id: number): number => ORDER.indexOf(id) + 1;
/** Water runs from the wheel into a ditch along each row of fields, and under the main belt to reach the lower one. The short belts cross it on bridges. */
export const WATER = { x: WHEEL.x, y: WHEEL.y + 74, rows: [LINE_Y - 63, LINE_Y + 63] };
/** Where a ditch opens into a field, beside the short belt. */
export const INLET = 78;
/** The tractor's track behind the upper fields. */
export const TRACK_Y = 372;

export let RESTAURANT: Pt = { x: 0, y: 745 };
/** The menu: the middle of the two boards, the size of both together without the posts, and the width of one. */
export let BOARD = { x: 0, y: 528, w: 840, h: 482, one: 402 };
export let TABLES: readonly Pt[] = [];
/** The kitchen hands out dishes here, at the side of the Rice House. */
export let COUNTER: Pt = { x: 0, y: 757 };
/** Each table has a chair on the left (-1) and on the right (1). */
export const seat = (i: number, side: number): Pt => ({ x: TABLES[i].x + side * 47, y: TABLES[i].y + 21 });
/** Guests come along the pavement and up the free strip to the right of their table. */
export const guestWay = (i: number, side: number): Pt[] => { const p = TABLES[i], s = seat(i, side), x = p.x + 76; return [{ x: RESTAURANT.x + 780, y: 890 }, { x, y: 890 }, { x, y: s.y + 6 }, s]; };
/** The waiter goes from the counter along the strip between the rows, to the left of the table. */
export const waiterWay = (i: number): Pt[] => { const p = TABLES[i], x = p.x - 76; return [{ x: COUNTER.x + 44, y: 762 }, { x, y: 762 }, { x, y: p.y + 12 }]; };
export const wayLength = (w: readonly Pt[]): number => w.reduce((n, p, i) => (i ? n + Math.hypot(p.x - w[i - 1].x, p.y - w[i - 1].y) : 0), 0);
/** The place at a share k of a way, and whether it leads left there. */
export function along(w: readonly Pt[], k: number): Pt & { left: boolean } {
  let d = Math.max(0, Math.min(1, k)) * wayLength(w);
  for (let i = 1; i < w.length; i++) {
    const a = w[i - 1], b = w[i], n = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= n || i === w.length - 1) return { x: a.x + (b.x - a.x) * (n ? d / n : 1), y: a.y + (b.y - a.y) * (n ? d / n : 1), left: b.x < a.x };
    d -= n;
  }
  return { ...w[0], left: false };
}
export let WORLD = { w: 0, h: 1130 };
/** The takeaway stand in front of the Rice House. People queue to its left along the pavement. */
export let STAND: Pt = { x: 0, y: 892 };
/** The farm, then one hall for each group of machines. A hall has no width until its first machine comes. */
export let AREAS: readonly { from: number; to: number }[] = [];

/** Length of the short belt from inside a field to the main one. */
export const STUB = ROW - 30;
/** Where the belt begins while only this many fields can be seen. */
export const beltStart = (shown: number): number => PLOTS[Math.max(1, shown) - 1].x - 56;
/** Where the farm ends on the left while only this many fields can be seen. */
export const farmStart = (shown: number): number => PLOTS[Math.max(1, shown) - 1].x - 150;
/** Corners of the belt. */
export let PATH: readonly Pt[] = [];
export interface Seg { a: Pt; b: Pt; from: number; len: number; dx: number; dy: number }
export let SEGS: readonly Seg[] = [];
export let BELT_LENGTH = 0;
export function beltAt(s: number): Pt {
  const d = Math.max(0, Math.min(BELT_LENGTH, s));
  let lo = 0, hi = SEGS.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (SEGS[m].from <= d) lo = m; else hi = m - 1; }
  const g = SEGS[lo], k = d - g.from;
  return { x: g.a.x + g.dx * k, y: g.a.y + g.dy * k };
}
/** Distance along the belt where it passes leg i at machine height. */
const legAt = (i: number): number => { const x = LEGS[i], g = SEGS.find((q) => (q.dy ? q.a.x === x && (LINE_Y - q.a.y) * (LINE_Y - q.b.y) <= 0 : q.a.y === LINE_Y && q.a.x <= x && q.b.x >= x))!; return g.from + Math.abs(LINE_Y - g.a.y) + (g.dx ? x - g.a.x : 0); };

/** Things that happen to a box on its way, in order. */
export interface Stop { s: number; kind: 'plot' | 'in' | 'out' | 'back'; id: number }
export let STOPS: readonly Stop[] = [];

/** One arrangement. It is never changed, so a kept one can be compared with `NOW`. */
export interface Lay { key: string; pads: readonly number[]; legs: readonly number[]; end: number; stops: readonly Stop[]; length: number }
export let NOW: Lay = { key: '', pads: [], legs: [], end: 0, stops: [], length: 0 };
/** Gives each of these machines a place. Returns false when nothing changed. */
export function arrange(shown: readonly number[]): boolean {
  const pads = PADS.filter((id) => shown.includes(id)), n = pads.length, wheel = shown.includes(2), key = `${wheel ? 'w' : ''}${pads.join()}`;
  if (key === NOW.key) return false;
  ROW_PADS = pads; ORDER = [1, ...(wheel ? [2] : []), ...pads];
  LEGS = Array.from({ length: n + 1 }, (_, i) => LEG0 + i * PITCH);
  // After an even number of machines the belt is low, so it goes over one short bend to pass the way out of the last one.
  END_LEG = LEGS[n] + (n % 2 ? 0 : 150);
  SPOTS = Array.from({ length: 21 }, (_, id) => { const i = pads.indexOf(id); return id === 1 ? PLOTS[0] : id === 2 && wheel ? WHEEL : { x: i < 0 ? -9999 : LEGS[i] + PITCH / 2, y: LINE_Y }; });
  RESTAURANT = { x: END_LEG + 1075, y: 745 };
  BOARD = { ...BOARD, x: END_LEG + 478 };
  TABLES = [0, 1, 2, 3, 4, 5].map((i) => ({ x: RESTAURANT.x + 290 + (i % 3) * 150, y: 684 + Math.floor(i / 3) * 150 }));
  COUNTER = { x: RESTAURANT.x + 186, y: 757 };
  STAND = { x: RESTAURANT.x + 196, y: 892 };
  WORLD = { ...WORLD, w: RESTAURANT.x + 740 };
  const first = pads.filter((id) => PADS.indexOf(id) < 6).length, second = first + pads.filter((id) => PADS.indexOf(id) >= 6 && PADS.indexOf(id) < 12).length, end = END_LEG + 20;
  const cut = [0, LEGS[0], first === n ? end : LEGS[first], second === n ? end : LEGS[second], end];
  AREAS = [0, 1, 2, 3].map((i) => ({ from: cut[i], to: cut[i + 1] }));
  // Starts as far before the last field as its own short belt is long, so every field works the same way.
  const p: Pt[] = [{ x: PLOTS[FIELDS - 1].x - STUB, y: LINE_Y }, { x: LEGS[0], y: LINE_Y }];
  // It goes around every machine, over one and under the next, and never through any.
  pads.forEach((_, i) => { const y = i % 2 ? BOT : TOP; p.push({ x: LEGS[i], y }, { x: LEGS[i + 1], y }); });
  if (n % 2 === 0) p.push({ x: LEGS[n], y: TOP }, { x: END_LEG, y: TOP });
  // The last stretch stays low and climbs to the door.
  p.push({ x: END_LEG, y: BOT }, { x: RESTAURANT.x - 78, y: BOT }, { x: RESTAURANT.x - 78, y: RESTAURANT.y - 6 });
  PATH = p;
  let at = 0;
  SEGS = p.slice(1).map((b, i) => { const a = p[i], len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y), g = { a, b, from: at, len, dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) }; at += len; return g; });
  BELT_LENGTH = at;
  STOPS = [
    ...PLOTS.map((q, i): Stop => ({ s: q.x - p[0].x, kind: 'plot', id: i })),
    ...pads.flatMap((id, i): Stop[] => [{ s: legAt(i), kind: 'in', id }, { s: legAt(i + 1) - 16, kind: HANDLERS.has(id) ? 'back' : 'out', id }]),
  ].sort((a, b) => a.s - b.s);
  NOW = { key, pads, legs: LEGS, end: END_LEG, stops: STOPS, length: BELT_LENGTH };
  return true;
}
arrange(MACHINES);

/** Where something at x in an older arrangement stands now, or null when its machine has no place any more. */
export function moved(old: Lay, x: number): number | null {
  if (x < LEG0) return x;
  const n = old.pads.length;
  if (x >= old.legs[n]) return x + NOW.end - old.end;
  const i = Math.floor((x - LEG0) / PITCH), k = NOW.pads.indexOf(old.pads[i]);
  return k < 0 ? null : x - old.legs[i] + NOW.legs[k];
}
/** The same for a box on the belt. It keeps its place between the stops around it. */
export function movedBox(old: Lay, s: number): { s: number; k: number } {
  let a = 0, b = 0, passed = 0, c = old.length, d = NOW.length;
  for (const q of old.stops) {
    const k = NOW.stops.findIndex((o) => o.kind === q.kind && o.id === q.id);
    if (k < 0) continue;
    if (q.s <= s) { a = q.s; b = NOW.stops[k].s; passed = k + 1; } else { c = q.s; d = NOW.stops[k].s; break; }
  }
  const to = b + ((s - a) / (c - a)) * (d - b);
  while (passed < NOW.stops.length && NOW.stops[passed].s <= to) passed++;
  return { s: to, k: passed };
}

/** Decorations go in free ground, never on a belt, a field, a machine or the road. */
export function canPlace(x: number, y: number, others: readonly Pt[]): boolean {
  if (x < 60 || x > WORLD.w - 60 || y < HORIZON + 30 || y > YARD_END - 6) return false;
  // Fields, ditches, the wheel and the tractor's track fill the farm up to the first hall.
  if (x > FARM_START - 30 && x < LEGS[0]) return false;
  if (x < LEGS[0] && y < TRACK_Y + 24) return false;
  for (const id of ORDER) if (id > 1 && Math.abs(x - SPOTS[id].x) < 185 && y > SPOTS[id].y - 200 && y < SPOTS[id].y + 84) return false;
  for (const g of SEGS) if (x > Math.min(g.a.x, g.b.x) - 52 && x < Math.max(g.a.x, g.b.x) + 52 && y > Math.min(g.a.y, g.b.y) - 40 && y < Math.max(g.a.y, g.b.y) + 62) return false;
  if (Math.abs(x - STAND.x) < 90 && y > STAND.y - 90) return false;
  if (x > COUNTER.x - 60 && x < COUNTER.x + 70 && y > 690 && y < 800) return false;
  if (Math.abs(x - RESTAURANT.x) < 200 || Math.abs(x - BOARD.x) < BOARD.w / 2 + 30) return false;
  if (TABLES.some((t) => Math.hypot(t.x - x, t.y - y) < 80)) return false;
  return others.every((o) => Math.hypot(o.x - x, (o.y - y) * 1.3) > 46);
}
