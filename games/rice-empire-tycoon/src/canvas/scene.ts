import { blank, el, forget, INK, keep, line, onForget, path, rr, stamp, star, TAU, words, type G } from '../art/kit';
import { icon } from '../art/icons';
import { crate, drawForm, item, layGoods } from '../art/products';
import { balloon, chairs, counter, decor, mood, parasolTable, person, sails, sparrow, truck, wheels } from '../art/props';
import { ART } from '../art/stations';
import { baseOf, MAKERS, MENU, RECIPES } from '../data/recipes';
import { REGROW, SEEDS } from '../data/seeds';
import { FIELD_LEVEL, machineLevel, nextMachine } from '../data/unlocks';
import { MAX_LEVEL, station } from '../data/stations';
import { cash, short } from '../systems/format';
import type { Game, GameEvent } from '../systems/game';
import type { Box } from '../systems/line';
import * as calc from '../systems/stats';
import { Camera } from './camera';
import { paintGround, paintSky, THEMES } from './ground';
import { along, AREAS, BELT_LENGTH, beltAt, beltStart, BOARD, BOT, canPlace, COUNTER, FARM_END, FARM_START, farmStart, FIELDS, guestWay, INLET, plotTagY, sideOf, TRACK_Y, WATER, seat, waiterWay, HORIZON, LEGS, LINE_Y, moved, NOW, ORDER, PATH, ROW_PADS, PLOTS, PORT, RESTAURANT, ROAD_Y, ROW, SEGS, SPOTS, STOPS, STAND, STUB, TABLES, WORLD, YARD_END } from './layout';

interface Floater { x: number; y: number; t: number; life: number; text: string; color: string; size: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; r: number; kind: 0 | 1 }
export interface Tool { mode: 'none' | 'place' | 'remove'; id: string; x: number; y: number; over: boolean }

/** Width of one cached strip of scenery. */
const TILE = 800;
/** Kept between visits, so loading can paint them and coming back from the title screen is instant. */
const tiles = new Map<number, HTMLCanvasElement>();
/** The menu board is one picture, painted again only when a price changes. */
let menu: { key: string; c: HTMLCanvasElement } | null = null;
onForget(() => { tiles.clear(); menu = null; });
/** Sharpness of the scenery. Computers with little memory get smaller pictures. */
const FINE = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ? 1 : 1.25;
let tileKey = '', farmKey = '';

export class Scene {
  cam = new Camera();
  tool: Tool = { mode: 'none', id: '', x: 0, y: 0, over: false };
  picked = 0;
  private floaters: Floater[] = [];
  private sparks: Spark[] = [];
  private chev = 0;
  private roll = 0;
  /** People in the takeaway queue, those who walk off with food, and how far the queue still has to move up. */
  private queue = [4, 9, 14, 20, 27, 31];
  private buyers: { look: number; item: number; d: number }[] = [];
  private moveUp = 0;
  private nextLook = 5;
  private buyT = 0;
  private hop: number[] = new Array<number>(21).fill(0);
  private shake: number[] = new Array<number>(FIELDS).fill(0);
  private board = '';
  private boardT = 9;
  private sale: Scene['floaters'][number] | null = null;
  private sold = 0;
  /** Raw rice in an average box, to tell full boxes from light ones. */

  constructor(private game: Game) {}
  private lay = NOW;
  /** A new machine moves everything to its right. The view goes along, so it keeps showing the same place. */
  private follow(): void {
    if (this.lay === NOW) return;
    const x = moved(this.lay, this.cam.x); this.lay = NOW;
    if (x !== null) this.cam.x = x;
  }

  // ---- Reactions ----
  hear(e: GameEvent): void {
    this.follow();
    const at = (id: number) => SPOTS[id];
    switch (e.type) {
      case 'sale': this.float(RESTAURANT.x, RESTAURANT.y - 130, `+${cash(e.amount)}`, '#ff8a3c', 50); this.burst(RESTAURANT.x, RESTAURANT.y - 90, 24, ['#ffd22e', '#ff8a3c', '#fff']); break;
      case 'guest': this.float(TABLES[e.table].x, TABLES[e.table].y - 90, `Tip ${cash(e.amount)}`, '#b8ff9a', 24); break;
      case 'sell': {
        // Somebody at the stand takes this dish home.
        if (e.item && this.buyT <= 0) { this.buyT = 1.5; this.buyers.push({ look: this.queue.shift()!, item: e.item, d: 0 }); this.queue.push(this.nextLook = (this.nextLook + 7) % 36); this.moveUp = 1; }
        // Sales close together share one number, so they never lie on top of each other.
        const f = this.sale; if (f && f.t < 0.7 && this.floaters.includes(f)) { this.sold += e.amount; f.text = `+${cash(this.sold)}`; f.size = 30; break; }
        this.sold = e.amount; this.float(RESTAURANT.x, RESTAURANT.y - 70, `+${cash(e.amount)}`, '#ffe15a', e.item ? 30 : 24); this.sale = this.floaters[this.floaters.length - 1]; break;
      }
      case 'house': this.burst(RESTAURANT.x, RESTAURANT.y - 120, 30, ['#ffd22e', '#e8503c', '#fff']); this.float(RESTAURANT.x, RESTAURANT.y - 210, `Lv. ${this.game.s.house}`, '#a8ff7a', 40); break;
      case 'plant': { const p = PLOTS[e.plot], r = SEEDS[this.game.s.seeds[e.plot]]; this.burst(p.x, p.y, 24, [r.leaf, r.grain, '#fff']); this.float(p.x, p.y - 80, `${r.name} rice`, '#fff', 34); break; }
      case 'harvest': { const p = PLOTS[e.plot]; this.shake[e.plot] = 1; this.burst(p.x + (Math.random() - 0.5) * 120, p.y - 10, 4, ['#8edb4c', '#ffd22e']); this.float(p.x + (Math.random() - 0.5) * 80, p.y - 50, '+Rice', '#d8ff9a', 26); break; }
      case 'plot': { const p = PLOTS[e.plot]; this.shake[e.plot] = 1; this.burst(p.x, p.y, 16, ['#8dff6a', '#ffd22e', '#fff']); const lv = calc.plotLevel(this.game.s, e.plot); this.float(p.x, p.y - 80, lv > 1 ? `Lv. ${lv}` : 'Unlocked!', '#a8ff7a', lv > 1 ? 36 : 44);
        // Moves over when the next field to unlock would be out of view.
        const next = lv > 1 ? -1 : calc.nextPlot(this.game.s), half = this.cam.w / 2 / this.cam.zoom; if (next >= 0 && PLOTS[next].x - 130 < this.cam.x - half + 90 / this.cam.zoom) this.cam.glide(PLOTS[next].x + Math.min(half - 230, 250)); break; }
      case 'upgrade': { const p = at(e.station); this.burst(p.x, p.y - 60, 12, ['#8dff6a', '#ffd22e', '#fff']); this.float(p.x, p.y - 150, `Lv. ${this.game.s.stations[e.station]}`, '#a8ff7a', 36); this.hop[e.station] = 0.6; break; }
      case 'build': { const p = at(e.station); this.burst(p.x, p.y - 60, 34, ['#8dff6a', '#ffd22e', '#fff', '#7fe0ff']); this.float(p.x, p.y - 150, 'Built!', '#a8ff7a', 46); this.hop[e.station] = 1;
        // Shows the next one when it is out of view.
        const next = nextMachine(this.game.s.stations), half = this.cam.w / 2 / this.cam.zoom; // On a wide screen the cards on the right cover part of it.
        const right = this.cam.w > 700 ? 300 / this.cam.zoom + 130 : 200;
        if (next && (SPOTS[next].x - this.cam.x > half - right || this.cam.x - SPOTS[next].x > half - 200)) this.cam.glide(SPOTS[next].x); break; }
      case 'fix': { const p = at(e.station); this.burst(p.x, p.y - 60, 18, ['#ffd22e', '#b9c6da']); this.float(p.x, p.y - 150, 'Fixed!', '#9ae6ff', 40); this.float(p.x, p.y - 105, `-${cash(e.cost)}`, '#ffb3a6', 30); break; }
      case 'visitor': this.burst(e.x, e.y - 40, 22, ['#ffd22e', '#ff8a3c', '#7fe0ff']); this.float(e.x, e.y - 90, e.text, '#fff', 38); break;
      case 'pick': this.burst(e.x, e.y, 9, ['#a8ff7a', '#fff']); this.float(e.x, e.y - 34, 'Grade A', '#a8ff7a', 26); break;
      case 'gold': { this.burst(RESTAURANT.x - 78, RESTAURANT.y - 30, 8, ['#ffd22e', '#fff3b8']); break; }
      case 'collect': for (let i = 0; i < 3; i++) this.burst(this.cam.x + (i - 1) * 180 / this.cam.zoom, this.cam.y + 180 / this.cam.zoom, 10, ['#ffd22e', '#ffbf26']); break;
    }
  }
  private float(x: number, y: number, text: string, color: string, size: number): void { if (this.floaters.length > 14) this.floaters.shift(); this.floaters.push({ x, y, text, color, size, t: 0, life: 1.5 }); }
  private burst(x: number, y: number, n: number, cs: string[]): void { for (let i = 0; i < n && this.sparks.length < 130; i++) { const a = Math.random() * TAU, v = 90 + Math.random() * 230; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, t: 0, life: 0.6 + Math.random() * 0.5, c: cs[i % cs.length], r: 5 + Math.random() * 6, kind: i % 3 ? 0 : 1 }); } }

  /** What is under a point, most urgent first. */
  hit(x: number, y: number): { type: 'visitor' | 'jam' | 'restaurant' | 'menu' } | { type: 'box'; box: Box; x: number; y: number } | { type: 'station'; id: number } | { type: 'field' | 'unlock'; k: number } | { type: 'decor'; i: number } | null {
    const g = this.game;
    if (g.visitor && Math.hypot(x - g.visitor.x, y - (g.visitor.y - (g.visitor.kind === 'balloon' ? 50 : 0))) < 85) return { type: 'visitor' };
    if (g.jam) { const p = SPOTS[g.jam.station]; if (Math.abs(x - p.x) < 125 && y > p.y - 190 && y < p.y + 60) return { type: 'jam' }; }
    let best: { type: 'box'; box: Box; x: number; y: number } | null = null, far = 40;
    for (const b of g.line.boxes) if (b.bad && b.units > 0 && !b.held) { const p = beltAt(b.s), d = Math.hypot(p.x - x, p.y - y); if (d < far) { far = d; best = { type: 'box', box: b, x: p.x, y: p.y }; } }
    if (best) return best;
    const i = g.s.decor.findIndex((d) => Math.abs(d.x - x) < 34 && y < d.y + 14 && y > d.y - 70);
    if (this.tool.mode === 'remove') return i >= 0 ? { type: 'decor', i } : null;
    for (let k = 0; k < FIELDS; k++) { if (!calc.plotShown(g.s, k)) continue; const p = PLOTS[k], tag = Math.abs(y - plotTagY(k)) < 27; if (Math.abs(x - p.x) > 118 || (!tag && Math.abs(y - p.y) > 70)) continue; if (!calc.plotLevel(g.s, k)) return { type: 'unlock', k }; return !tag ? { type: 'field', k } : { type: 'station', id: 100 + k }; }
    for (const id of ORDER) { if (id === 1) continue; const p = SPOTS[id]; if (Math.abs(x - p.x) < 120 && y > p.y - 175 && y < p.y + 62) return { type: 'station', id }; }
    if (Math.abs(x - BOARD.x) < BOARD.w / 2 && Math.abs(y - BOARD.y) < BOARD.h / 2) return { type: 'menu' };
    if (Math.abs(x - RESTAURANT.x) < 150 && y > RESTAURANT.y - 250 && y < RESTAURANT.y) return { type: 'restaurant' };
    return null;
  }
  draw(g: G, dpr: number, dt: number, t: number): void {
    const game = this.game, s = game.s, cam = this.cam;
    this.follow();
    // Every unlocked field opens a little more land.
    cam.startAt(farmStart(calc.shownPlots(s)));
    cam.step(dt);
    const z = cam.zoom;
    const res = Math.min(2, Math.max(1, Math.ceil(z * dpr * 2) / 2));
    const magnet = s.techs[12] > 0;
    const key = `${NOW.key}|${s.region}${magnet}${calc.houseStage(s)}-${calc.tables(s)}`;
    if (tileKey !== key) { tileKey = key; tiles.clear(); }
    // One more field only changes the farm, so just those strips are painted again.
    const shown = calc.shownPlots(s);
    const farm = `${shown}${PLOTS.map((_, k) => (calc.ctlOf(s, 100 + k).flip ? 1 : 0)).join('')}`;
    this.dt = dt;
    if (farmKey !== farm) { farmKey = farm; for (let i = -1; i * TILE < FARM_END; i++) tiles.delete(i); }
    game.viewX = cam.x;
    const a = cam.world(0, 0), b = cam.world(cam.w, cam.h);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintSky(g, s.region, cam.w, cam.h, cam.x, cam.screen(0, HORIZON + 12).y, z, t);
    g.fillStyle = THEMES[s.region].grass; const foot = cam.screen(0, HORIZON + 8).y; g.fillRect(0, foot, cam.w, cam.h - foot);
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
    // The scenery is painted in strips when first needed, one spare strip per frame after that.
    const first = Math.max(-1, Math.floor(a.x / TILE)), last = Math.min(Math.ceil(WORLD.w / TILE) - 1, Math.floor(b.x / TILE));
    for (let i = first; i <= last; i++) g.drawImage(this.tile(i, s.region, magnet), i * TILE, 0, TILE + 0.5, WORLD.h);
    for (const i of [last + 1, first - 1]) if (i >= -1 && i * TILE < WORLD.w && !tiles.has(i)) { this.tile(i, s.region, magnet); break; }
    const see = (x: number, y: number, r = 150) => x > a.x - r && x < b.x + r && y > a.y - r && y < b.y + r;

    if (see(620, 200)) { g.save(); g.translate(620, 192); sails(g, t * 0.5, 96); g.restore(); }
    for (const area of AREAS.slice(1)) if (area.to > area.from) for (const x of [area.from + 330, area.to - 330]) if (see(x, 60)) for (let i = 0; i < 3; i++) { const k = (t * 0.3 + i / 3) % 1; el(g, x + k * 40, 50 - k * 80, 12 + k * 20, 10 + k * 17, `rgba(255,255,255,${0.7 * (1 - k)})`, 0); }

    // Moving arrows on the belt
    const od = game.odMult;
    this.chev = (this.chev + dt * calc.beltPixels(s) * Math.min(od, 3)) % 56;
    g.beginPath();
    // The short belts at fields and machines move too, once the field is open.
    const feeds = PLOTS.flatMap((p, k) => (calc.plotLevel(s, k) && calc.pace(s, 100 + k) ? [{ a: { x: p.x, y: p.y - sideOf(k) * 60 }, b: { x: p.x, y: LINE_Y + sideOf(k) * 34 }, from: 0, len: ROW - 94, dx: 0, dy: -sideOf(k) }] : []));
    const open = beltStart(shown) + 26;
    for (const q of [...SEGS, ...feeds]) {
      if (Math.max(q.a.x, q.b.x) < a.x - 30 || Math.min(q.a.x, q.b.x) > b.x + 30) continue;
      // Arrows keep their spacing around corners, but skip the corners themselves.
      for (let d = 56 - ((q.from - this.chev) % 56 + 56) % 56; d < q.len; d += 56) {
        const edge = q.len < 70 ? 14 : 26;
        if (d < edge || d > q.len - edge) continue;
        const x = q.a.x + q.dx * d, y = q.a.y + q.dy * d;
        if (x < a.x - 20 || x > b.x + 20 || x < open) continue;
        if (q.dx) { g.moveTo(x - 6 * q.dx, y - 10); g.lineTo(x + 5 * q.dx, y); g.lineTo(x - 6 * q.dx, y + 10); } else { g.moveTo(x - 10, y - 6 * q.dy); g.lineTo(x, y + 5 * q.dy); g.lineTo(x + 10, y - 6 * q.dy); }
      }
    }
    g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = od > 1 ? '#ffd22e' : magnet ? '#6ff0f5' : '#8290ae'; g.stroke();

    // Arrows on the ramps: from the belt into the machine, and out again
    ROW_PADS.forEach((id, i) => {
      const on = s.stations[id] > 0 && calc.pace(s, id) > 0 && (!MAKERS.has(id) || s.making[id] > 0), move = on ? ((t * 0.9) % 1) * 12 - 6 : 0;
      for (const x of [LEGS[i] + PORT, LEGS[i + 1] - PORT]) if (see(x, LINE_Y, 60)) stamp(g, `port${on}`, 50, 40, 25, 20, res, x + move, LINE_Y, (c) => { path(c, 'M-16-5H1V-12L17 0 1 12V5H-16Z', on ? '#ffe14a' : '#8b95aa', 2.5); });
    });
    this.water(g, a.x, b.x, t);
    // Boxes still inside a field are hidden by its rice
    const boxes = game.line.boxes;
    for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].k <= STOPS.findIndex((q) => q.kind === 'plot' && q.id === boxes[i].plot)) this.box(g, boxes[i], res, see, t);
    // Fields and everything on the belt
    for (let k = 0; k < shown; k++) if (see(PLOTS[k].x, PLOTS[k].y) && calc.plotShown(s, k)) this.field(g, k, res, t);
    for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i].units > 0 && !boxes[i].held) this.box(g, boxes[i], res, see, t);
    // The scanner is open, so the box under its beam can be seen.
    const under = boxes.find((q) => q.held === 15), spotX = SPOTS[15].x;
    if (under && see(spotX, LINE_Y)) { this.crate(g, under.lv, res, spotX, LINE_Y + 8); stamp(g, `i-${under.item}`, 72, 72, 36, 40, res, spotX, LINE_Y + 7, (c) => item(c, under.item), 0.62); }
    for (const q of game.line.slides) {
      const i = ROW_PADS.indexOf(q.id), x = (q.out ? LEGS[i + 1] - 95 : LEGS[i]) + q.t * 95;
      if (!see(x, LINE_Y)) continue;
      if (q.box) this.crate(g, q.lv, res, x, LINE_Y);
      stamp(g, `i-${q.item}`, 72, 72, 36, 40, res, x, LINE_Y - 1, (c) => item(c, q.item), 0.68);
    }


    // Decorations, machines and people from back to front
    const jobs: { y: number; f: () => void }[] = [];
    s.decor.forEach((d) => { if (see(d.x, d.y)) jobs.push({ y: d.y, f: () => stamp(g, `d-${d.id}`, 120, 120, 60, 100, res, d.x, d.y, (c) => decor(c, d.id)) }); });
    for (const id of ORDER) if (id > 1 && see(SPOTS[id].x, SPOTS[id].y, 200)) jobs.push({ y: SPOTS[id].y + 40, f: () => (s.stations[id] ? this.machine(g, id, res, t) : this.site(g, id, res)) });
    this.crew(g, t, jobs);
    jobs.sort((p, q) => p.y - q.y).forEach((j) => j.f());

    this.street(g, t, dt, res);
    if (see(BOARD.x, BOARD.y, 300)) this.prices(dt, g, res);
    if (see(RESTAURANT.x, RESTAURANT.y, 260)) this.nameTag(g, 'house', 'Rice House', `Lv. ${s.house}`, s.house < calc.HOUSE_MAX && s.cash >= calc.houseCost(s), game.best === calc.HOUSE, res, RESTAURANT.x + 62, RESTAURANT.y + 36);
    for (let k = 0; k < shown; k++) if (see(PLOTS[k].x, PLOTS[k].y, 220) && calc.plotShown(s, k)) this.plotTag(g, k, res, t);
    for (const id of ORDER) if (id > 1 && see(SPOTS[id].x, SPOTS[id].y, 220)) this.tag(g, id, res, t);
    this.visitors(g, t);
    if (this.tool.mode === 'place' && this.tool.over) { const ok = canPlace(this.tool.x, this.tool.y, s.decor); el(g, this.tool.x, this.tool.y - 4, 48, 20, ok ? 'rgba(110,240,90,.5)' : 'rgba(255,70,60,.5)', 3); g.globalAlpha = 0.8; g.save(); g.translate(this.tool.x, this.tool.y); decor(g, this.tool.id); g.restore(); g.globalAlpha = 1; }
    if (this.tool.mode === 'remove') for (const d of s.decor) { el(g, d.x, d.y - 74 + Math.sin(t * 4) * 3, 15, 15, '#fff', 3); g.save(); g.translate(d.x, d.y - 74 + Math.sin(t * 4) * 3); g.scale(0.32, 0.32); icon(g, 'remove'); g.restore(); }
    this.effects(g, dt);
    this.weather(g, dpr, t);
  }

  private checkT = 0; private checkI = 0; private seenT = 0;
  /** Has everything painted again when the scenery on screen is gone. Reading a picture back takes a moment, so it is only done after a pause in the drawing, when the player comes back, and one strip now and then. */
  check(now = false): void {
    const t = performance.now(), from = Math.floor(this.cam.world(0, 0).x / TILE), n = Math.floor(this.cam.world(this.cam.w, 0).x / TILE) - from + 1;
    const paused = t - this.seenT > 400; this.seenT = t;
    for (let i = from; i < from + n; i++) if (tiles.get(i)?.getContext('2d')?.isContextLost?.()) { forget(); return; }
    if (!now && t - this.checkT < (paused ? 1000 : 6000)) return;
    this.checkT = t;
    const c = tiles.get(from + (this.checkI++ % n));
    if (c && blank(c, c.width >> 1, c.height - 6)) forget();
  }
  private tile(i: number, region: number, magnet: boolean): HTMLCanvasElement {
    let c = tiles.get(i);
    if (!c) {
      const q = FINE;
      c = keep(document.createElement('canvas')); c.width = TILE * q; c.height = WORLD.h * q;
      const g = c.getContext('2d')!; g.scale(q, q); g.translate(-i * TILE, 0);
      paintGround(g, region, magnet, i * TILE, (i + 1) * TILE, calc.houseStage(this.game.s), calc.tables(this.game.s), calc.shownPlots(this.game.s), this.inlet);
      tiles.set(i, c);
    }
    return c;
  }
  private inlet = (k: number): number => (calc.ctlOf(this.game.s, 100 + k).flip ? -INLET : INLET);
  /** Water from the wheel to every field that is planted. */
  private water(g: G, x0: number, x1: number, t: number): void {
    const s = this.game.s;
    if (!s.stations[2] || !calc.pace(s, 2) || x0 > WATER.x + 40) return;
    if (!calc.plotLevel(s, 0)) return;
    const last = WATER.rows.map((_, row) => { let n = -1; for (let k = row; k < FIELDS; k += 2) if (calc.plotLevel(s, k)) n = k; return n; });
    g.beginPath(); g.moveTo(WATER.x, WATER.y + 4); g.lineTo(WATER.x, WATER.rows[0]);
    // On its way to the lower row the water goes under the belt.
    if (last[1] >= 0) { g.lineTo(WATER.x, LINE_Y - 44); g.moveTo(WATER.x, LINE_Y + 50); g.lineTo(WATER.x, WATER.rows[1]); }
    // Each ditch is wet as far as its last open field, and passes under the bridges.
    WATER.rows.forEach((y, row) => {
      let from = WATER.x;
      for (let k = row; k <= last[row]; k += 2) {
        const p = PLOTS[k];
        g.moveTo(from, y); g.lineTo(p.x + (k === last[row] && this.inlet(k) > 0 ? INLET : 54), y); from = p.x - 54;
        if (k === last[row] && this.inlet(k) < 0) { g.moveTo(from, y); g.lineTo(p.x - INLET, y); }
        if (calc.plotLevel(s, k) && p.x > x0 - 200 && p.x < x1 + 200) { const x = p.x + this.inlet(k); g.moveTo(x, y); g.lineTo(x, p.y - sideOf(k) * 58); }
      }
    });
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 17; g.strokeStyle = THEMES[s.region].water; g.stroke();
    g.setLineDash([14, 40]); g.lineDashOffset = -t * 60; g.lineWidth = 3.5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.setLineDash([]);
  }
  private box(g: G, b: Box, res: number, see: (x: number, y: number, r?: number) => boolean, time: number): void {
    const wait = b.units <= 0, p = beltAt(b.s);
    let x = p.x - b.slide * 95, y = p.y;
    if (wait) {
      // Rides up the field's own belt and meets its place on the main one.
      const f = PLOTS[b.plot], left = f ? f.x - PATH[0].x - b.s : -1;
      if (left > STUB || left < 0) return;
      x = f.x; y = LINE_Y + sideOf(b.plot) * left;
    }
    // Goes in through the Rice House door.
    const inside = (b.s - BELT_LENGTH + 40) / 40;
    if (!see(x, y, 60)) return;
    g.globalAlpha = Math.min(1, 1 - inside);
    const lv = wait ? this.game.s.boxes[0] : b.lv;
    this.crate(g, lv, res, x, y);
    if (b.bag) stamp(g, `bag-${b.item}`, 72, 72, 36, 36, res, x, y, (c) => drawForm(c, 'bag', b.item), 0.7);
    else {
      // Spoiled rice is brown and wilted.
      const bad = b.bad && !wait, wilt = (c: G) => { item(c, b.item); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(104,84,62,.78)'; c.fillRect(-60, -60, 120, 120); };
      // The more in it, the bigger the heap, and the number for anything over one.
      const h = layGoods(lv, wait ? 1 : b.units);
      for (const [dx, dy] of h.at) stamp(g, `${bad ? 'w' : 'i'}-${b.item}`, 72, 72, 36, 40, res, x + dx * 0.82, y - 2 + dy * 0.82, bad ? wilt : (c) => item(c, b.item), h.k * 0.82);
    }
    if (!wait && b.units > 1 && !b.gold) { const n = `x${short(b.units)}`; stamp(g, `n-${n}`, 60, 24, 30, 12, res, x + 12, y + 19, (c) => words(c, n, 0, 0, 16, '#fff', INK, 4)); }
    // A coloured label tells which kind of rice is inside.
    const seed = this.game.s.seeds[b.plot];
    if (!b.item && seed) stamp(g, `label-${seed}`, 40, 16, 20, 8, res, x, y + 17, (c) => rr(c, -16, -5, 32, 10, 4, SEEDS[seed].leaf, 2.5));
    if (b.gold) for (let i = 0; i < 2; i++) { const k = (time * 1.3 + i * 0.5 + b.id * 0.3) % 1; stamp(g, 'twinkle', 24, 24, 12, 12, res, x - 18 + i * 34, y - 24 + i * 9, (c) => star(c, 0, 0, 10, '#ffe15a', 2, 4, 0.35), Math.sin(k * Math.PI)); }
    if (b.gold) stamp(g, 'goldtag', 30, 30, 15, 15, res, x + 19, y + 17, (c) => { el(c, 0, 0, 11, 11, '#ffc832', 2.5); words(c, '5x', 0, 1, 12, '#fff', '#a85a08', 3); });
    g.globalAlpha = 1;
  }
  private field(g: G, k: number, res: number, t: number): void {
    const p = PLOTS[k], lv = calc.plotLevel(this.game.s, k);
    if (!lv) {
      // The next field: ploughed earth, waiting for its price.
      stamp(g, 'plough', 260, 180, 130, 90, res, p.x, p.y, (c) => { rr(c, -114, -66, 228, 134, 24, '#a9793f', 0); for (let y = -46; y < 60; y += 21) line(c, [-98, y, 98, y], '#8a5f2e', 7); c.setLineDash([13, 9]); c.beginPath(); c.roundRect(-114, -66, 228, 134, 24); c.lineWidth = 5; c.strokeStyle = '#fff3d6'; c.stroke(); });
      return;
    }
    stamp(g, 'soil', 260, 180, 130, 90, res, p.x, p.y, (c) => {
      el(c, 0, 60, 112, 16, 'rgba(40,60,30,.25)', 0); rr(c, -114, -66, 228, 134, 24, '#8a6a3e'); rr(c, -105, -57, 210, 116, 18, '#58b4d8', 2); rr(c, -98, -50, 196, 50, 14, 'rgba(255,255,255,.22)', 0);
    });
    const hop = this.shake[k] = Math.max(0, this.shake[k] - 0.05);
    // Better fields have thicker, riper rows.
    const ripe = Math.min(3, Math.floor(lv / 8)), seed = this.game.s.seeds[k], kind = SEEDS[seed], size = 1 - 0.65 * (this.game.regrow[k] / REGROW);
    for (let row = 0; row < 3; row++) {
      g.save(); g.translate(p.x, p.y - 14 + row * 34); g.transform(1, 0, Math.sin(t * 1.5 + row + k) * 0.06, (1 - hop * 0.22 * Math.sin(t * 30 + row)) * size, 0, 0);
      stamp(g, `rice-${ripe}-${seed}`, 220, 70, 110, 60, res, 0, 0, (c) => { for (let i = 0; i < 9; i++) { const x = -86 + i * 21.5, green = ripe < 1 ? 1 : i % 4 >= ripe; for (const [dx, h] of [[-7, 24], [0, 33], [7, 25]]) { c.beginPath(); c.moveTo(x, 2); c.quadraticCurveTo(x + dx * 0.4, -h * 0.6, x + dx * 1.5, -h); c.lineCap = 'round'; c.lineWidth = 7; c.strokeStyle = '#2f7a2a'; c.stroke(); c.lineWidth = 3.6; c.strokeStyle = green ? kind.leaf : kind.grain; c.stroke(); } } });
      g.restore();
    }
  }
  private plotTag(g: G, k: number, res: number, t: number): void {
    const s = this.game.s, p = PLOTS[k], lv = calc.plotLevel(s, k), cost = calc.plotCost(s, k), ready = calc.plotOpen(s, k), can = ready && s.cash >= cost && lv < MAX_LEVEL, best = this.game.best === 100 + k;
    if (!lv) {
      this.sign(g, `f${k}`, `Field ${k + 1}`, FIELD_LEVEL[k], cost, ready, can, res, p.x, p.y + (can ? Math.sin(t * 4) * 5 : 0));
      return;
    }
    this.nameTag(g, `f${k}`, `Field ${k + 1}`, calc.pace(s, 100 + k) ? `Lv. ${lv}` : 'Off', can, best, res, p.x, plotTagY(k));
  }
  /** What it takes to open something: a level first, then the price. */
  private sign(g: G, key: string, name: string, level: number, cost: number, ready: boolean, can: boolean, res: number, x: number, y: number): void {
    stamp(g, `u-${key}-${ready}-${can}-${cost}`, 230, 100, 115, 50, res, x, y, (c) => {
      rr(c, -98, -37, 196, 74, 14, can ? '#54c636' : ready ? '#e8912a' : '#4a6fb5', 4); rr(c, -92, -31, 184, 24, 10, 'rgba(255,255,255,.2)', 0);
      words(c, name, 0, -15, 20, '#fff');
      if (ready) { words(c, cost ? cash(cost) : 'Free', 0, 15, 28, '#fff6a8'); return; }
      c.save(); c.translate(-74, 14); c.scale(0.44, 0.44); icon(c, 'lock'); c.restore();
      words(c, `Lv. ${level}`, -30, 15, 23, '#fff'); words(c, cash(cost), 48, 15, 21, '#ffe9a0');
    });
  }
  /** A machine that is still locked: its place behind a building fence, with a see-through picture of what will stand there. */
  private site(g: G, id: number, res: number): void {
    const p = SPOTS[id];
    stamp(g, `site-${id}`, 300, 270, 150, 200, res, p.x, p.y, (c) => {
      c.globalAlpha = 0.6; ART[id].still(c); c.globalAlpha = 1;
      for (const x of [-96, 0, 96]) rr(c, x - 5, 6, 10, 48, 2, '#b9793c', 3);
      rr(c, -108, 14, 216, 22, 4, '#ffd23f', 3.5);
      c.save(); c.beginPath(); c.rect(-106, 16, 212, 18); c.clip(); for (let x = -120; x < 120; x += 36) path(c, `M${x} 36 ${x + 18} 14H${x + 34}L${x + 16} 36Z`, '#3a3350', 0); c.restore();
    });
  }
  private nameTag(g: G, key: string, name: string, sub: string, can: boolean, best: boolean, res: number, x: number, y: number): void {
    stamp(g, `t-${key}-${sub}-${can}-${best}`, 250, 70, 125, 35, res, x, y, (c) => {
      c.font = '19px "Fredoka Variable", sans-serif'; const w = Math.max(116, Math.max(c.measureText(name).width * 1.08, best ? c.measureText(`${sub}  Best buy`).width : 0) + (can ? 64 : 30));
      rr(c, -w / 2, -25, w, 48, 10, best ? '#ffe2a4' : '#fffdf5'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; const m = can ? -19 : 0;
      c.font = '700 19px "Fredoka Variable", sans-serif'; c.fillText(name, m, -10); c.font = '600 18px "Fredoka Variable", sans-serif'; c.fillStyle = best ? '#b4570c' : '#4a5b86'; c.fillText(best ? `${sub}  Best buy` : sub, m, 11);
      if (can) { rr(c, w / 2 - 41, -19, 35, 36, 8, '#4cc22f'); c.translate(w / 2 - 23.5, -1); c.scale(0.4, 0.4); icon(c, 'up'); }
    });
  }
  /** The menu: every food there is, with what the Rice House pays for one. Foods without a recipe yet are faded. */
  private prices(dt: number, g: G, res: number): void {
    const s = this.game.s;
    if (!this.board || (this.boardT += dt) > 2) { this.boardT = 0; this.board = [0, ...RECIPES.map((r) => r.id)].map((id) => `${this.game.priceNow(id)}${!id || s.recipes[id] ? '' : '?'}`).join(' '); }
    const key = `${this.board}|${res}`, W = BOARD.w + 20, H = BOARD.h + 70;
    if (menu?.key !== key) {
      const c = menu?.c ?? keep(document.createElement('canvas')), m = c.getContext('2d')!;
      c.width = W * res; c.height = H * res; m.scale(res, res); m.translate(W / 2, 6);
      this.paintMenu(m, this.board.split(' '));
      menu = { key, c };
    }
    g.drawImage(menu.c, BOARD.x - W / 2, BOARD.y - BOARD.h / 2 - 6, W, H);
  }
  private paintMenu(g: G, list: string[]): void {
    const w = BOARD.one, h = BOARD.h, cols = 4, cw = (w - 40) / cols, ch = 66;
    MENU.forEach((board, b) => {
      g.save(); g.translate((b ? 1 : -1) * (BOARD.w - w) / 2, 0);
      for (const x of [-w / 2 + 60, w / 2 - 60]) rr(g, x - 8, h - 8, 16, 32, 2, '#7a4422');
      rr(g, -w / 2, 0, w, h, 14, '#7a4422', 4); rr(g, -w / 2 + 12, 12, w - 24, h - 24, 8, '#2f4a3c', 2);
      words(g, board.name, 0, 35, 27, '#ffe9a8', INK, 4);
      const rows = Math.ceil(board.items.length / cols), last = board.items.length - (rows - 1) * cols;
      board.items.forEach((id, i) => {
        const row = Math.floor(i / cols), x = -w / 2 + 20 + (i % cols + 0.5 + (row === rows - 1 ? (cols - last) / 2 : 0)) * cw, y = 78 + row * ch, locked = list[id].endsWith('?');
        g.globalAlpha = locked ? 0.55 : 1;
        g.save(); g.translate(x - 9, y - 1); g.scale(0.8, 0.8); item(g, id); g.restore();
        g.font = '400 15px "Lilita One", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffe14a'; g.fillText('x1', x + 22, y + 4);
        g.globalAlpha = locked ? 0.75 : 1;
        g.font = '400 20px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(list[id].replace('?', ''), x, y + 32);
        g.globalAlpha = 1;
      });
      g.restore();
    });
  }
  /** Own clock of each machine, so its parts move as fast as it is set to. */
  private clock: number[] = new Array<number>(21).fill(0);
  private dt = 0;
  private machine(g: G, id: number, res: number, t: number): void {
    const p = SPOTS[id], art = ART[id], m = this.game.line.machines[id];
    const jam = this.game.jam?.station === id;
    const pace = calc.pace(this.game.s, id), on = !jam && pace > 0 && (m.work > 0 || !MAKERS.has(id));
    this.clock[id] += this.dt * pace * (on && this.game.overdrive > 0 ? 1.8 : 1);
    const h = this.hop[id] = Math.max(0, this.hop[id] - 0.035);
    const sq = Math.sin(h * Math.PI * 3) * h * 0.13;
    g.save(); g.translate(p.x + (jam ? Math.sin(t * 40) * 1.5 : 0), p.y + 48); g.scale(1 + sq, 1 - sq); g.translate(0, -48);
    stamp(g, `m-${id}`, 300, 270, 150, 200, res, 0, 0, (c) => { el(c, 0, 48, 104, 11, 'rgba(40,30,60,.22)', 0); art.still(c); });
    art.move?.(g, this.clock[id], on);
    // Gold stripes show how far a machine has come.
    const rank = Math.min(5, Math.floor(this.game.s.stations[id] / 10));
    for (let i = 0; i < rank; i++) stamp(g, 'rank', 26, 26, 13, 13, res, (i - (rank - 1) / 2) * 23, 46, (c) => star(c, 0, 1, 11, '#ffcf33', 2.5));
    if (this.picked === id) { g.setLineDash([14, 10]); g.lineDashOffset = -t * 30; g.beginPath(); g.roundRect(-120, -62, 240, 124, 16); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); }
    if (jam) { for (let i = 0; i < 3; i++) { const k = (t * 0.8 + i / 3) % 1; el(g, -20 + i * 20, -90 - k * 50, 9 + k * 13, 8 + k * 11, `rgba(70,70,90,${0.6 * (1 - k)})`, 0); } }
    g.restore();
  }
  private tag(g: G, id: number, res: number, t: number): void {
    const s = this.game.s, p = SPOTS[id], lv = s.stations[id], y = p.y - (id === 8 || id === 13 ? 176 : 168);
    if (this.game.jam?.station === id) {
      stamp(g, 'jam', 96, 100, 48, 82, res, p.x, y + 26 + Math.sin(t * 7) * 6, (c) => { path(c, 'M0 12-16-6H16Z', '#ff5a47', 3.5); el(c, 0, -36, 37, 37, '#ff5a47', 4); el(c, 0, -36, 28, 28, '#fff', 0); c.translate(0, -36); c.scale(0.7, 0.7); icon(c, 'wrench'); });
      // The price of the repair hangs on the sign: green when there is enough money.
      const price = this.game.jam.cost, can = s.cash >= price;
      stamp(g, `fix${price}${can}`, 140, 48, 70, 24, res, p.x, y - 72 + Math.sin(t * 7) * 6, (c) => { rr(c, -62, -18, 124, 36, 18, can ? '#4fbf3a' : '#8b93a8', 4); words(c, cash(price), 0, 1, 24, '#fff'); });
      return;
    }
    const name = station(id).name;
    if (!lv) { const cost = calc.buildCost(s, id), ready = calc.machineOpen(s, id), can = ready && s.cash >= cost; this.sign(g, `m${id}`, name, machineLevel(id), cost, ready, can, res, p.x, y + 4 + (can ? Math.sin(t * 4) * 5 : 0)); return; }
    const making = s.making[id], idle = !calc.pace(s, id) || (MAKERS.has(id) && !making), side = 104;
    this.nameTag(g, String(id), name, idle ? 'Off' : `Lv. ${lv}`, s.cash >= calc.levelCost(s, id) && lv < MAX_LEVEL, this.game.best === id, res, p.x, y);
    // A bubble shows what comes out, on the side where it comes out.
    if (making && !idle) stamp(g, `out-${making}`, 60, 60, 30, 30, res, p.x + side, p.y - 66, (c) => { path(c, 'M-6 18 4 28 12 16Z', '#fff'); el(c, 0, -2, 23, 23, '#fff'); c.translate(0, -2); c.scale(0.56, 0.56); item(c, making); });
  }

  private crew(g: G, t: number, jobs: { y: number; f: () => void }[]): void {
    const s = this.game.s;
    const put = (x: number, y: number, f: () => void) => jobs.push({ y, f: () => { g.save(); g.translate(x, y); f(); g.restore(); } });
    // Workers walk along the front, below the belt.
    for (let row = 0; row < 4; row++) {
      if (row && !ROW_PADS.some((id) => s.stations[id] && SPOTS[id].x > AREAS[row].from && SPOTS[id].x < AREAS[row].to)) continue;
      const area = AREAS[row], y = row ? YARD_END - 8 : YARD_END + 30, span = Math.max(150, area.to - area.from - (row === 3 ? 520 : 160));
      // A short hall needs fewer people. All walk at one pace, so they never end up in a bunch.
      const crowd = Math.min(3, Math.ceil(span / 700));
      for (let k = 0; k < crowd; k++) {
        const v = (t * 40 + row * 300 + (k * span * 2) / crowd + k * 90) % (span * 2);
        const back = v > span, x = area.from + 80 + (back ? span * 2 - v : v);
        if (x < this.cam.world(0, 0).x - 60 || x > this.cam.world(this.cam.w, 0).x + 60) continue;
        put(x, y, () => { g.scale(back ? -1.4 : 1.4, 1.4); person(g, row * 2 + k, t * 9, row === 0 ? 'straw' : 'hard', k === 1 ? 0 : 1 + row * 5 + k); });
      }
    }
    // The tractor drives along the track behind the fields.
    { const from = FARM_START + 40, end = FARM_END - 50, span = end - from, v = (t * 90) % (span * 2), away = v < span, x = away ? end - v : from + v - span; if (x > this.cam.world(0, 0).x - 80 && x < this.cam.world(this.cam.w, 0).x + 80) put(x, TRACK_Y + 8, () => { g.scale(away ? -1.2 : 1.2, 1.2); g.translate(0, -24 + Math.sin(t * 16)); icon(g, 'tractor'); }); }
    // One more looks after the machines above each lower bend.
    ROW_PADS.forEach((id, i) => { if (i % 4 || !s.stations[id] || SPOTS[id].x < this.cam.world(0, 0).x - 200 || SPOTS[id].x > this.cam.world(this.cam.w, 0).x + 200) return; const v = (t * 40 + i * 90) % 280, back = v > 140; put(SPOTS[id].x - 70 + (back ? 280 - v : v), BOT - 46, () => { g.scale(back ? -1.3 : 1.3, 1.3); person(g, i, t * 9, 'hard', 0); }); });
  }
  private street(g: G, t: number, dt: number, res: number): void {
    if (WORLD.w > this.cam.world(0, 0).x && COUNTER.x - 60 < this.cam.world(this.cam.w, 0).x) this.terrace(g, t, res);
    this.takeaway(g, t, dt, res);
    this.roll += dt * 9;
    // Passing traffic keeps the long road alive
    for (let i = 0; i < 4; i++) { const len = WORLD.w + 600, right = i % 2 === 0, d = (t * (95 + i * 22) + i * 2300) % len; const x = right ? d - 300 : WORLD.w + 300 - d; if (x < this.cam.world(0, 0).x - 130 || x > this.cam.world(this.cam.w, 0).x + 130) continue; g.save(); g.translate(x, right ? ROAD_Y - 16 : ROAD_Y + 44); g.scale(right ? 1 : -1, 1); stamp(g, `car-${i}`, 190, 130, 95, 110, res, 0, 0, (c) => truck(c, 0, ['#5fb84a', '#a663e0', '#e8503c', '#4a8fe0'][i])); wheels(g, this.roll); g.restore(); }
  }
  /** Boxes from the belt go out over this stand. The first in the queue takes one and walks off with it. */
  private takeaway(g: G, t: number, dt: number, res: number): void {
    this.buyT -= dt; this.moveUp = Math.max(0, this.moveUp - dt * 1.4);
    for (const b of this.buyers) b.d += dt * 105;
    this.buyers = this.buyers.filter((b) => STAND.x + b.d < WORLD.w + 40);
    if (this.cam.world(this.cam.w, 0).x < STAND.x - 420) return;
    const put = (x: number, y: number, f: () => void) => { g.save(); g.translate(x, y); g.scale(1.4, 1.4); f(); g.restore(); };
    put(STAND.x + 16, STAND.y - 18, () => person(g, 10, 0, 'cook'));
    stamp(g, 'counter', 110, 80, 55, 60, res, STAND.x + 16, STAND.y, counter);
    const top = this.game.line.boxes.reduce((n, b) => (b.item && b.s > n.s && b.units > 0 ? { s: b.s, item: b.item } : n), { s: 0, item: 0 }).item;
    if (top) this.goodsBox(g, top, res, STAND.x + 18, STAND.y - 50, 0.6);
    for (let i = this.queue.length - 1; i >= 0; i--) put(STAND.x - 52 - (i + this.moveUp) * 42, YARD_END + 20, () => person(g, this.queue[i], this.moveUp > 0 ? t * 11 : 0, 'none', 0));
    for (const b of this.buyers) { const x = STAND.x - 30 + b.d, y = YARD_END + 26; put(x, y, () => person(g, b.look, t * 10, 'none', 0)); this.goodsBox(g, b.item, res, x + 19, y - 36, 0.5); }
  }
  /** An empty box of one size. */
  private crate(g: G, lv: number, res: number, x: number, y: number, k = 0.82): void { stamp(g, `crate-${lv}`, 76, 76, 38, 38, res, x, y, (c) => crate(c, lv), k); }
  private goodsBox(g: G, id: number, res: number, x: number, y: number, k: number): void { this.crate(g, this.game.s.boxes[baseOf(id)], res, x, y, k); stamp(g, `i-${id}`, 72, 72, 36, 40, res, x, y - 1, (c) => item(c, id), k * 0.78); }
  /** Tables, guests, the cook and the waiters, from back to front. */
  private terrace(g: G, t: number, res: number): void {
    const game = this.game, jobs: { y: number; f: () => void }[] = [], open = calc.tables(game.s);
    const put = (x: number, y: number, left: boolean, f: () => void) => { g.save(); g.translate(x, y); g.scale(left ? -1.4 : 1.4, 1.4); f(); g.restore(); };
    const dish = (id: number, x: number, y: number, k = 0.46) => stamp(g, `i-${id}`, 72, 72, 36, 40, res, x, y, (c) => item(c, id), k);
    for (let i = 0; i < open; i++) {
      const p = TABLES[i], q = game.guests.find((o) => o.table === i && (o.phase === 'wait' || o.phase === 'order' || o.phase === 'eat'));
      jobs.push({ y: p.y + 21, f: () => {
        stamp(g, 'chairs', 150, 80, 75, 40, res, p.x, p.y, chairs);
        const both = q && q.mate >= 0;
        if (q) for (const side of both ? [-1, 1] : [q.side]) {
          const o = seat(i, side), eat = q.phase === 'eat' ? Math.abs(Math.sin(t * 7 + side)) * 2 : 0;
          put(o.x, o.y + eat, side > 0, () => person(g, both && side > 0 ? q.mate : q.look, 0, 'none', 0, true));
        }
        stamp(g, `table-${i % 3}`, 130, 170, 65, 130, res, p.x, p.y, (c) => parasolTable(c, ['#ef5a4a', '#3f8be0', '#4fae3c'][i % 3]));
        if (q?.phase === 'eat') { const k = 0.5 * (1 - q.t * 0.55); if (both) { dish(q.wish, p.x - 16, p.y - 14, k); dish(q.wish, p.x + 16, p.y - 14, k); } else dish(q.wish, p.x + q.side * 13, p.y - 14, k); }
      } });
    }
    for (const q of game.guests) {
      if (q.phase !== 'in' && q.phase !== 'out') continue;
      const out = q.phase === 'out', way = guestWay(q.table, q.mate >= 0 ? 1 : q.side);
      (q.mate >= 0 ? [q.look, q.mate] : [q.look]).forEach((look, n) => {
        const k = (out ? 1 - q.t : q.t) - n * 0.07 * (out ? -1 : 1), o = along(way, k);
        jobs.push({ y: o.y, f: () => {
          put(o.x, o.y, o.left !== out, () => person(g, look, t * 10 + n, 'none', 0));
          if (q.critic && !n) stamp(g, 'crown', 44, 44, 22, 22, res, o.x, o.y - 88, (c) => { c.scale(0.5, 0.5); icon(c, 'crown'); });
          if (out && !n) stamp(g, `mood-${q.happy}`, 40, 40, 20, 20, res, o.x, o.y - 98 + Math.sin(t * 6) * 2, (c) => mood(c, q.happy));
        } });
      });
    }
    // The cook stands behind the counter. Dishes wait on it until a waiter is free.
    const taken = new Set(game.waiters.map((w) => w.guest)), ready = game.guests.filter((q) => q.phase === 'order' && !taken.has(q));
    jobs.push({ y: COUNTER.y, f: () => {
      put(COUNTER.x, COUNTER.y - 20 + (ready.length ? Math.sin(t * 12) * 1.5 : 0), false, () => person(g, 3, 0, 'cook'));
      stamp(g, 'counter', 110, 80, 55, 60, res, COUNTER.x, COUNTER.y, counter);
      ready.slice(0, 3).forEach((q, n) => dish(q.wish, COUNTER.x - 24 + n * 24, COUNTER.y - 44, 0.42));
    } });
    game.waiters.forEach((w, n) => {
      const busy = w.t < 2, o = busy ? along(waiterWay(w.table), w.t <= 1 ? w.t : 2 - w.t) : { x: COUNTER.x + 52 + n * 26, y: COUNTER.y + 8 + n * 9, left: true }, left = busy && w.t > 1 ? !o.left : o.left;
      jobs.push({ y: o.y, f: () => {
        put(o.x, o.y, left, () => person(g, n * 2 + 1, busy ? t * 12 : 0, 'waiter'));
        if (w.guest) { const x = o.x + (left ? -20 : 20), y = o.y - 40; el(g, x, y, 17, 5, '#d8dfea', 2.5); dish(w.guest.wish, x, y - 9, 0.44); }
      } });
    });
    jobs.sort((p, q) => p.y - q.y).forEach((o) => o.f());
    // Wishes, with the time left around them. Green means the kitchen has the dish.
    for (const q of game.guests) {
      if (q.phase !== 'wait') continue;
      const p = TABLES[q.table], can = game.plates[q.wish] > 0, by = p.y - 112 + (can ? Math.sin(t * 5 + q.table) * 4 : 0), bx = p.x + 50;
      stamp(g, `wish-${q.wish}-${can}`, 84, 90, 42, 42, res, bx, by, (c) => { path(c, 'M-9 24 -2 40 9 24Z', can ? '#e4ffd2' : '#fff'); el(c, 0, 0, 31, 31, can ? '#e4ffd2' : '#fff'); c.scale(0.72, 0.72); item(c, q.wish); });
      g.beginPath(); g.arc(bx, by, 26.5, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - q.t)); g.lineWidth = 5; g.lineCap = 'butt'; g.strokeStyle = q.t > 0.7 ? '#ef5a47' : can ? '#4cc22f' : '#ffb21e'; g.stroke();
      if (q.critic) stamp(g, 'crown', 44, 44, 22, 22, res, bx, by - 38, (c) => { c.scale(0.5, 0.5); icon(c, 'crown'); });
      else if (q.mate >= 0) stamp(g, 'x2', 44, 30, 22, 15, res, bx + 26, by + 20, (c) => words(c, 'x2', 0, 0, 19, '#fff', INK, 4));
    }
    // Rating over the terrace entrance
    const half = Math.round(game.s.rating * 2);
    stamp(g, `rating-${half}`, 150, 40, 75, 20, res, RESTAURANT.x + 62, RESTAURANT.y + 78, (c) => { rr(c, -68, -15, 136, 30, 12, '#2b2f52', 3); for (let i = 0; i < 5; i++) { const x = -48 + i * 24; star(c, x, 0, 10, '#596089', 2); if (half > i * 2) { c.save(); c.beginPath(); c.rect(x - 14, -15, half > i * 2 + 1 ? 28 : 14, 30); c.clip(); star(c, x, 0, 10, '#ffd22e', 2); c.restore(); } } });
  }
  private visitors(g: G, t: number): void {
    const v = this.game.visitor;
    if (!v) return;
    g.save(); g.translate(v.x + Math.sin(t * 0.9) * 26, v.y + Math.sin(t * 2.1) * 9);
    if (v.kind === 'bird') { for (const [x, y] of [[-46, 8], [0, -14], [44, 10]]) { g.save(); g.translate(x, y); g.scale(1.25, 1.25); sparrow(g, t + x); g.restore(); } } else { el(g, 0, 96, 34, 9, 'rgba(30,30,50,.2)', 0); g.scale(1.15, 1.15); balloon(g); }
    g.restore();
    words(g, 'Tap!', v.x, v.y - (v.kind === 'bird' ? 62 : 150) + Math.sin(t * 6) * 5, 30, '#fff');
  }
  private effects(g: G, dt: number): void {
    for (const p of this.sparks) { p.t += dt; p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.t / p.life; if (k <= 0) continue; if (p.kind) star(g, p.x, p.y, p.r * k + 2, p.c, 2); else { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * k, 0, TAU); g.fill(); } }
    this.sparks = this.sparks.filter((p) => p.t < p.life);
    for (const f of this.floaters) { f.t += dt; const k = f.t / f.life; g.globalAlpha = Math.min(1, (1 - k) * 3); const pop = Math.min(1, f.t * 7); words(g, f.text, f.x, f.y - k * 62, f.size * (0.6 + 0.4 * pop) / Math.max(0.75, this.cam.zoom), f.color); g.globalAlpha = 1; }
    this.floaters = this.floaters.filter((f) => f.t < f.life);
  }
  private weather(g: G, dpr: number, t: number): void {
    const { w, h } = this.cam, game = this.game;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (game.rain > 0) {
      const k = Math.min(1, game.rain / 2, (40 - game.rain) / 2 + 0.05);
      g.fillStyle = `rgba(50,80,140,${0.16 * k})`; g.fillRect(0, 0, w, h);
      const snow = game.s.region === 2;
      if (snow) { g.fillStyle = `rgba(255,255,255,${0.9 * k})`; for (let i = 0; i < 70; i++) { g.beginPath(); g.arc((i * 97 + Math.sin(t + i) * 26 + w) % w, (i * 53 + t * (50 + (i % 5) * 12)) % h, 2 + (i % 3), 0, TAU); g.fill(); } }
      else { g.strokeStyle = `rgba(210,235,255,${0.6 * k})`; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 90; i++) { const x = (i * 131 + 4000 - t * 130) % (w + 60) , y = (i * 71 + t * (760 + (i % 5) * 60)) % (h + 40) - 20; g.moveTo(x, y); g.lineTo(x - 4, y + 19); } g.stroke(); }
    }
    if (game.overdrive > 0) { g.strokeStyle = 'rgba(255,225,90,.8)'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 14; i++) { const y = ((i * 89) % h), left = i % 2; const x = (t * 900 + i * 210) % 260 - 60; g.moveTo(left ? x : w - x, y); g.lineTo(left ? x + 46 : w - x - 46, y); } g.stroke(); }
  }
}
