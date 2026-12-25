import { across, box, cyl, down, el, gear, INK, line, path, pipe, rr, seeded, shade, sprite, star, words, type G } from '../art/kit';
import { floorDetail, roofDetail, stack, wallDetail } from '../art/details';
import { drawForm, product } from '../art/products';
import { dome, palm, pine, restaurant, siloTall, tractorShed, tree, windmill } from '../art/props';
import { plateColor } from '../art/stations';
import { STATIONS } from '../data/stations';
import { AREAS, beltStart, BOT, FARM_END, FARM_START, FIELDS, INLET, sideOf, TRACK_Y, WATER, END_LEG, HORIZON, LEGS, LINE_Y, numberOf, ORDER, PATH, ROW_PADS, PLOTS, PORT, RESTAURANT, ROAD_Y, SPOTS, TABLES, WORLD, YARD_END } from './layout';

interface Theme { sky: [string, string]; hills: [string, string, string]; grass: string; tuft: string; road: string; water: string; roof: string; plant: (g: G, i: number) => void }
export const THEMES: readonly Theme[] = [
  { sky: ['#3aa4f2', '#c9eeff'], hills: ['#8fc4ec', '#6fbf6a', '#58ac52'], grass: '#7fcf4e', tuft: '#62b53a', road: '#69728a', water: '#4fb9ea', roof: '#d9534a', plant: (g, i) => tree(g, ['#5cb83f', '#74cc4b', '#4aa53c'][i % 3], 0.95 + (i % 4) * 0.1) },
  { sky: ['#f59a4a', '#ffe9b8'], hills: ['#e8b06a', '#e0a33c', '#cc8a2c'], grass: '#eac25a', tuft: '#d3a53c', road: '#7d7468', water: '#58b8dc', roof: '#b5562c', plant: (g, i) => tree(g, ['#f08a2c', '#e8573a', '#f5b53a'][i % 3], 0.95 + (i % 4) * 0.1) },
  { sky: ['#6fa8dc', '#eef7ff'], hills: ['#c3d6ea', '#dbe8f4', '#b9cfe4'], grass: '#e8f1fa', tuft: '#c4d7ea', road: '#75839c', water: '#8fd6f5', roof: '#4a78b8', plant: (g, i) => pine(g, i % 3 !== 0) },
  { sky: ['#19b2dc', '#d3fbf2'], hills: ['#7fd6d8', '#4fc08a', '#3fa86c'], grass: '#8ddb62', tuft: '#5fbf48', road: '#8a8272', water: '#2fc4d8', roof: '#ef7a4a', plant: (g, i) => (i % 3 ? palm(g) : tree(g, '#4fb54a', 0.9)) },
  { sky: ['#1c1450', '#7a5bc4'], hills: ['#3d2f86', '#5442a4', '#4a3894'], grass: '#7a62c0', tuft: '#9a82e0', road: '#453c78', water: '#58e0d8', roof: '#8f4fd0', plant: (g, i) => (i % 2 ? dome(g) : tree(g, ['#d46be0', '#58d6c8'][(i >> 1) % 2], 0.95)) },
];
/** Hall colours for tiers 2, 3 and 4. */
const HALLS = [
  { wall: '#f1d6a4', beam: '#b9793a', floor: '#e9d9b8', grout: '#d2bd92', name: 'MILL & KITCHEN' },
  { wall: '#cfe3f5', beam: '#5f86b8', floor: '#dfe6f0', grout: '#c1cddd', name: 'DAIRY & BAKERY' },
  { wall: '#d9d3ea', beam: '#6d62a0', floor: '#d5d6de', grout: '#b9bbc8', name: 'PACKING' },
];

/** Sky and hills move slower than the yard, which gives the scene depth. Drawn in screen pixels. */
export function paintSky(g: G, region: number, w: number, h: number, camX: number, horizon: number, z: number, t: number): void {
  const th = THEMES[region];
  g.fillStyle = down(g, 0, horizon, th.sky[0], th.sky[1]); g.fillRect(0, 0, w, h);
  if (region === 4) { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const r = 1 + ((i * 7) % 3) * 0.6 + Math.sin(t * 2 + i) * 0.4; g.beginPath(); g.arc((((i * 173 - camX * 0.03) % w) + w) % w, (i * 67) % horizon, Math.max(0.3, r), 0, 7); g.fill(); } }
  const strip = (k: number, y: number, img: HTMLCanvasElement) => { const iw = 1600 * z, off = ((camX * k * z) % iw + iw) % iw; for (let x = -off; x < w; x += iw) g.drawImage(img, x, horizon - y * z, iw + 1, 260 * z); };
  strip(0.12, 225, sprite(`far${region}`, 1600, 260, 0, 0, 1, (c) => { for (let i = -1; i < 9; i++) { const x = i * 200 + 60, q = 70 + ((i + 9) % 4) * 32; for (const dx of i < 0 || i > 7 ? [0] : [0]) path(c, `M${x + dx - 190} 262Q${x + dx - 70} ${215 - q} ${x + dx} ${205 - q}Q${x + dx + 80} ${222 - q} ${x + dx + 190} 262Z`, i % 2 ? th.hills[0] : shade2(th.hills[0]), 0); } }));
  const drift = t * 7; for (let i = 0; i < 7; i++) { const x = ((((i * 410 + drift - camX * 0.18) * z) % (w + 300)) + w + 300) % (w + 300) - 150, y = horizon - (250 + ((i * 61) % 110)) * z; g.fillStyle = region === 4 ? 'rgba(190,160,255,.35)' : 'rgba(255,255,255,.92)'; for (const [a, b, r] of [[-38, 6, 19], [-12, -8, 27], [20, -4, 23], [44, 7, 16]]) { g.beginPath(); g.arc(x + a * z, y + b * z, r * z, 0, 7); g.fill(); } g.fillRect(x - 40 * z, y + 4 * z, 86 * z, 19 * z); }
  strip(0.34, 150, sprite(`near${region}`, 1600, 260, 0, 0, 1, (c) => { for (let i = -1; i < 6; i++) { c.beginPath(); c.ellipse(i * 320 + 160, 170, 260, 74 + ((i + 6) % 3) * 18, 0, 0, 7); c.fillStyle = i % 2 ? th.hills[1] : th.hills[2]; c.fill(); } for (let i = 0; i < 26; i++) { const x = 30 + i * 60, y = 112 + ((i * 37) % 30); c.save(); c.translate(x, y); c.scale(0.45, 0.45); th.plant(c, i); c.restore(); } }));
}
const shade2 = (c: string) => { const n = parseInt(c.slice(1), 16); return `rgb(${(n >> 16) * 0.93},${((n >> 8) & 255) * 0.93},${(n & 255) * 0.96})`; };

/** Everything that never moves between x0 and x1. The sky is left clear. */
/** Wooden deck beside the Rice House. Places for later tables show the level that brings them. */
function terrace(g: G, stage: number, tables: number): void {
  const l = RESTAURANT.x + 214, r = RESTAURANT.x + 676, top = 598, end = 874;
  rr(g, l, top, r - l, end - top, 10, '#d9a467', 4); g.save(); g.beginPath(); g.roundRect(l + 2, top + 2, r - l - 4, end - top - 4, 8); g.clip();
  for (let y = top + 24, k = 0; y < end; y += 24, k++) { line(g, [l, y, r, y], '#bd854a', 2.5); for (let x = l + (k % 2 ? 60 : 130); x < r; x += 140) line(g, [x, y - 24, x, y], '#bd854a', 2.5); }
  g.restore();
  // Hedge along the back and flower boxes at the front corners, with a way in between
  for (let x = l + 16; x < r - 6; x += 30) { el(g, x, top - 8, 20, 17, '#4fae3c'); el(g, x - 4, top - 13, 8, 6, '#7ad05c', 0); } rr(g, l - 4, top + 2, r - l + 8, 15, 4, '#f4ead6');
  for (const x of [l + 6, r - 6]) { rr(g, x - 20, end - 18, 40, 20, 4, '#a4682f'); for (let i = 0; i < 3; i++) { el(g, x - 11 + i * 11, end - 22, 8, 7, '#4fae3c', 2); star(g, x - 11 + i * 11, end - 26, 6, ['#ff6b8b', '#ffd22e', '#fff'][i], 1.5); } }
  // Paper lanterns come with a bigger building
  if (stage) {
    const n = 4, w = (r - l - 20) / n; for (let i = 0; i <= n; i++) { const x = l + 10 + i * w; line(g, [x, top + 4, x, top - 84], INK, 8); line(g, [x, top + 4, x, top - 84], '#a4682f', 4); }
    for (let i = 0; i < n; i++) { const x = l + 10 + i * w; path(g, `M${x} ${top - 80}Q${x + w / 2} ${top - 52} ${x + w} ${top - 80}`, 'rgba(0,0,0,0)', 2.5); for (const k of [0.25, 0.5, 0.75]) el(g, x + w * k, top - 80 + 112 * k * (1 - k) * 0.5 + 9, 8, 10, ['#ff5a47', '#ffc832', '#5bb8f0'][(i + k * 4) % 3], 2.5); }
  }
  TABLES.slice(tables).forEach((p, i) => { g.setLineDash([10, 8]); g.beginPath(); g.ellipse(p.x, p.y + 4, 58, 27, 0, 0, 7); g.strokeStyle = '#8f5c2c'; g.lineWidth = 3.5; g.stroke(); g.setLineDash([]); words(g, `Lv. ${(tables + i - 1) * 5}`, p.x, p.y + 5, 20, '#fff3d6', INK, 4); });
}
export function paintGround(g: G, region: number, magnet: boolean, x0: number, x1: number, stage = 0, tables = 6, shown = FIELDS, inlet: (k: number) => number = () => INLET): void {
  const th = THEMES[region], rnd = seeded(77 + region);
  const at = (x: number, y: number, r: number, f: () => void, k = 1) => { if (x + r < x0 || x - r > x1) return; g.save(); g.translate(x, y); g.scale(k, k); f(); g.restore(); };
  // Land
  g.fillStyle = th.grass; g.fillRect(x0, HORIZON, x1 - x0, WORLD.h - HORIZON);
  g.beginPath(); for (let x = -40; x < WORLD.w + 80; x += 60) if (x + 60 > x0 && x - 60 < x1) { g.moveTo(x, HORIZON + 6); g.ellipse(x, HORIZON + 6, 42, 15 + ((x / 60) % 3) * 4, 0, 0, 7); } g.fill();
  for (let i = 0; i < 1500; i++) { const x = rnd() * WORLD.w, y = HORIZON + 10 + rnd() * (WORLD.h - HORIZON); if (x > x0 - 9 && x < x1 + 9) line(g, [x - 4, y - 6, x, y, x + 5, y - 7], th.tuft, 3); }

  // Farm: fence, windmill, barn, stream and terraces
  const farm = AREAS[0];
  for (let x = 20; x < farm.to - 60; x += 48) if (x > x0 - 60 && x < x1 + 60) { rr(g, x, HORIZON - 26, 10, 42, 2, '#b9793a', 2.5); for (const y of [-14, 2]) { line(g, [x, HORIZON + y, x + 50, HORIZON + y], INK, 9); line(g, [x, HORIZON + y, x + 50, HORIZON + y], '#cf9250', 4); } }
  at(415, 322, 130, () => tractorShed(g), 1.2); at(620, 330, 130, () => windmill(g), 1.25); at(1130, 326, 80, () => siloTall(g, 120)); at(1212, 332, 80, () => siloTall(g, 88, 62)); at(1480, 330, 120, () => tractorShed(g), 1.05);
  const wheel = ORDER.includes(2);
  if (wheel) at(SPOTS[2].x - 30, 0, 130, () => { path(g, `M-46 ${HORIZON - 2}Q-34 372-52 402T-60 530H66Q74 460 52 402T46 ${HORIZON - 2}Z`, '#c9a86a'); path(g, `M-34 ${HORIZON}Q-22 372-40 402T-46 530H52Q60 460 40 402T34 ${HORIZON}Z`, th.water, 2); for (const [x, y] of [[-14, 350], [8, 372]]) line(g, [x - 11, y, x + 11, y], 'rgba(255,255,255,.8)', 4); });
  // Dry ditch from the water wheel to the fields. The scene fills it once the wheel turns.
  const seen = PLOTS.slice(0, shown), far = (row: number) => { let x = 0; seen.forEach((p, k) => { if (k % 2 === row) x = p.x + inlet(k); }); return x; };
  const ditch = !wheel ? [] : [[WATER.x, WATER.y, WATER.x, WATER.rows[0], far(0), WATER.rows[0]], ...(far(1) ? [[WATER.x, WATER.rows[0], WATER.x, WATER.rows[1], far(1), WATER.rows[1]]] : []),
    ...seen.map((p, k) => [p.x + inlet(k), WATER.rows[k % 2], p.x + inlet(k), p.y - sideOf(k) * 56])];
  // Dirt track for the tractor
  if (x0 < FARM_END) { line(g, [FARM_START, TRACK_Y + 2, FARM_END, TRACK_Y + 2], '#cfae72', 30); for (const d of [-6, 9]) line(g, [FARM_START + 6, TRACK_Y + d, FARM_END - 6, TRACK_Y + d], '#b8935a', 5); }
  g.lineJoin = 'round'; for (const [w, c] of [[34, INK], [28, '#c9a86a'], [17, '#a5834c']] as const) ditch.forEach((d) => line(g, d, c, w));
  // Halls
  AREAS.slice(1).forEach((a, i) => { if (a.to <= a.from || a.to < x0 - 60 || a.from > x1 + 60) return; hall(g, a.from, a.to, HALLS[i], th.roof, i, x0, x1); });

  // Street with the restaurant and its garden
  const end = AREAS[3].to;
  if (x1 > end) {
    g.fillStyle = '#e8dcc6'; g.fillRect(end, 470, x1 - end, YARD_END - 470); g.strokeStyle = '#d2c3a4'; g.lineWidth = 2.5; g.beginPath();
    for (let x = end; x < x1; x += 55) { g.moveTo(x, 470); g.lineTo(x, YARD_END); } for (let y = 470; y < YARD_END; y += 54) { g.moveTo(end, y); g.lineTo(x1, y); } g.stroke(); line(g, [end, 470, x1, 470], INK, 3);
    terrace(g, stage, tables);
  }

  // The belt: one long lane, with short feeders at the fields and machines
  const near = (a: number, b: number) => Math.max(a, b) > x0 - 90 && Math.min(a, b) < x1 + 90;
  const lane = (pts: readonly { x: number; y: number }[], k: number) => {
    const draw = (w: number, c: string, dy = 0) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y + dy) : g.moveTo(p.x, p.y + dy))); g.lineWidth = w * k; g.strokeStyle = c; g.stroke(); };
    g.lineJoin = 'round'; g.lineCap = 'butt';
    draw(78, 'rgba(40,30,60,.22)', 12); draw(76, INK); draw(70, magnet ? '#38c9d6' : '#a9b5ca'); draw(56, INK); draw(51, magnet ? '#1d5a72' : '#49526a');
  };
  // Stone bridges carry the short belts over the ditches
  if (wheel) for (let k = 0; k < shown; k++) { const p = PLOTS[k], y = WATER.rows[k % 2]; if (near(p.x, p.x)) rr(g, p.x - 45, y - 21, 90, 42, 6, '#c3cad6', 3); }
  seen.forEach((p, k) => { const d = sideOf(k); if (near(p.x, p.x)) lane([{ x: p.x, y: p.y - d * 60 }, { x: p.x, y: LINE_Y + d * 20 }], 0.86); });
  const plate = (d: (typeof STATIONS)[number]) => at(SPOTS[d.id].x, SPOTS[d.id].y, 140, () => { const c = plateColor[d.tier]; rr(g, -122, 0, 244, 76, 16, shade(c, -0.28)); rr(g, -117, 2, 234, 65, 12, c, 0); words(g, String(numberOf(d.id)), -100, 57, 17, '#fff', INK, 4); });
  // The belt is only as long as the fields need. A roller closes its open end.
  const from = beltStart(shown), belt = [{ x: from, y: LINE_Y }, ...PATH.slice(1)];
  if (near(from, from)) { el(g, from, LINE_Y + 10, 15, 38, 'rgba(40,30,60,.22)', 0); el(g, from, LINE_Y, 14, 38, magnet ? '#38c9d6' : '#a9b5ca'); el(g, from, LINE_Y, 9, 27, '#49526a', 2); }
  lane(belt, 1);
  // Bolts along both edges
  g.fillStyle = INK;
  for (let i = 1; i < belt.length; i++) { const a = belt[i - 1], b = belt[i]; if (!near(a.x, b.x)) continue; const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y), dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); for (let d = 48; d < len - 40; d += 48) for (const s of [-31.5, 31.5]) { g.beginPath(); g.arc(a.x + dx * d + dy * s, a.y + dy * d + dx * s, 2.2, 0, 7); g.fill(); } }

  // Plates under the machines
  STATIONS.forEach((d) => { if (d.id > 1 && ORDER.includes(d.id)) plate(d); });
  // Two ramps join each machine to the belt beside it, one for in and one for out. The scene puts the arrows on them.
  ROW_PADS.forEach((_, i) => { for (const x of [LEGS[i] + PORT, LEGS[i + 1] - PORT]) if (near(x, x)) { rr(g, x - 30, LINE_Y - 19, 60, 48, 5, 'rgba(40,30,60,.22)', 0); rr(g, x - 30, LINE_Y - 24, 60, 48, 5, '#f0a92b', 3.5); rr(g, x - 28, LINE_Y - 16, 56, 32, 3, '#2f3850', 2.5); } });

  // Planters in the open bends, below the machines
  ROW_PADS.forEach((_, i) => { if (i % 2 === 0) at(LEGS[i] + 185, BOT + 14, 90, () => { rr(g, -62, -22, 124, 22, 6, '#a4682f'); for (let k = 0; k < 9; k++) el(g, -50 + k * 12.5, -24, 9, 8, k % 2 ? '#4fae3c' : '#6cc84c', 0); for (let k = 0; k < 6; k++) star(g, -44 + k * 17.5, -31 + (k % 2) * 5, 7.5, ['#ff7a9a', '#ffd22e', '#fff', '#a77bf0'][(k + i) % 4], 1.6, 5, 0.6); }); });

  // Pavement, road and verge
  g.fillStyle = '#d9d0bd'; g.fillRect(x0, YARD_END, x1 - x0, 34); line(g, [x0, YARD_END, x1, YARD_END], INK, 3); g.strokeStyle = '#bfb39a'; g.lineWidth = 2; g.beginPath(); for (let x = Math.floor(x0 / 44) * 44; x < x1; x += 44) { g.moveTo(x, YARD_END + 2); g.lineTo(x, YARD_END + 32); } g.stroke();
  g.fillStyle = th.road; g.fillRect(x0, YARD_END + 35, x1 - x0, 112); line(g, [x0, YARD_END + 35, x1, YARD_END + 35], INK, 3); line(g, [x0, YARD_END + 147, x1, YARD_END + 147], INK, 3);
  for (let x = Math.floor(x0 / 96) * 96; x < x1; x += 96) { g.fillStyle = '#fff7da'; g.fillRect(x, ROAD_Y - 3, 50, 7); }
  // Street lamps and front trees
  for (let x = 155; x < WORLD.w; x += 500) at(x, YARD_END + 32, 40, () => { line(g, [0, 0, 0, -84], INK, 9); line(g, [0, 0, 0, -84], '#5b6478', 4); rr(g, -13, -104, 26, 24, 6, '#ffe9a0', 3); path(g, 'M-17-102 0-116 17-102Z', '#39455f'); });
  for (let i = 0; i < 125; i++) { const x = i * 84 + rnd() * 50; at(x, WORLD.h - 48 + rnd() * 34, 80, () => th.plant(g, i)); }
  for (let i = 0; i < 30; i++) { const farmSide = i < 8, x = farmSide ? 20 + rnd() * (farm.to - 60) : END_LEG + 60 + rnd() * (WORLD.w - END_LEG - 60), y = farmSide ? HORIZON + 26 : 455; if (!farmSide || (x < LEGS[0] - 70 && (!wheel || Math.abs(x - SPOTS[2].x) > 130))) at(x, y, 80, () => th.plant(g, i), farmSide ? 0.85 : 1); }
  at(RESTAURANT.x, RESTAURANT.y, 200, () => restaurant(g, stage), 1.12);
  if (region === 2) { g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 500; i++) { const x = rnd() * WORLD.w, y = 460 + rnd() * 430; if (x > x0 && x < x1) { g.beginPath(); g.ellipse(x, y, 7 + rnd() * 13, 3 + rnd() * 4, 0, 0, 7); g.fill(); } } }
}

/** One open-front building: roof, back wall with things on it, and a tiled floor. */
function hall(g: G, from: number, to: number, c: (typeof HALLS)[number], roof: string, kind: number, x0: number, x1: number): void {
  const w = to - from, top = 150, base = 352;
  g.fillStyle = c.floor; g.fillRect(from, base, w, YARD_END - base);
  g.strokeStyle = c.grout; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= w / 62; i++) { const x = from + i * 62; g.moveTo(x, base); g.lineTo(x, YARD_END); } for (let y = base + 40; y < YARD_END; y += 56) { g.moveTo(from, y); g.lineTo(to, y); } g.stroke();
  for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(70,60,90,.06)'; g.fillRect(from + ((i * 11) % 35) * 62 + 2, base + 42 + ((i * 7) % 9) * 56, 58, 52); }
  g.fillStyle = 'rgba(50,40,70,.16)'; g.fillRect(from, base, w, 20);
  rr(g, from, top, w, base - top, 0, down(g, top, base, shade(c.wall, 0.25), c.wall)); g.fillStyle = shade(c.wall, -0.14); g.fillRect(from + 2, base - 36, w - 4, 34); line(g, [from, base - 37, to, base - 37], INK, 2.5);
  const inside = (f: (seen: (x: number) => boolean) => void) => { g.save(); g.translate(from, 0); f((x) => from + x > x0 - 220 && from + x < x1 + 220); g.restore(); };
  inside((seen) => { wallDetail(g, w, top, base, kind, c.beam, seen); floorDetail(g, w, base, YARD_END, seen); });
  // Bays: window, shelf, window, board...
  const bays = Math.floor(w / 335);
  for (let i = 0; i < bays; i++) {
    const x = from + (w - bays * 335) / 2 + 167 + i * 335; if (x + 260 < x0 || x - 260 > x1) continue;
    g.save(); g.translate(x + 167, 0);
    if (i < bays - 1) { rr(g, -52, 188, 104, 104, 8, c.beam); rr(g, -44, 196, 88, 88, 5, down(g, 196, 284, '#8fd4ff', '#e2f6ff'), 2.5); path(g, 'M-42 283Q-20 246 6 262T42 252V283Z', '#8ccf6a', 0); line(g, [0, 197, 0, 283], c.beam, 6); line(g, [-43, 240, 43, 240], c.beam, 6); line(g, [-34, 222, -16, 204], 'rgba(255,255,255,.8)', 5); }
    g.restore();
    g.save(); g.translate(x, 0);
    if (kind === 0) { for (const s of [-104, 104]) { rr(g, s - 34, 224, 68, 9, 2, '#a4682f', 2.5); for (let k = 0; k < 3; k++) { g.save(); g.translate(s - 21 + k * 21, 211); g.scale(0.4, 0.4); if (i % 2) product(g, 1 + ((i * 3 + k) % 10)); else drawForm(g, 'bag', 1 + k + i); g.restore(); } } }
    else if (kind === 1) { pipe(g, [-150, 178, 150, 178], '#8fb2dc', 11); pipe(g, [-104, 178, -104, 300], '#8fb2dc', 9); gear(g, -104, 236, 15, '#ffd257'); rr(g, 78, 208, 56, 46, 5, '#33476b'); for (let k = 0; k < 4; k++) { g.fillStyle = ['#6ff0b0', '#ffd22e', '#6fc8f2', '#ff8a7a'][k]; g.fillRect(86 + k * 11, 244 - 7 - ((i + k) % 3) * 8, 7, 7 + ((i + k) % 3) * 8); } }
    else { for (const s of [-104, 104]) { line(g, [s - 40, 190, s - 40, 316], INK, 8); line(g, [s + 40, 190, s + 40, 316], INK, 8); line(g, [s - 40, 190, s - 40, 316], '#e8703a', 4); line(g, [s + 40, 190, s + 40, 316], '#e8703a', 4); for (const y of [236, 284]) { rr(g, s - 42, y, 84, 7, 1, '#e8703a', 2.5); for (let k = 0; k < 2; k++) box(g, s - 19 + k * 38, y, 30, 22, 7, (i + k) % 2 ? '#c88a4a' : '#d9a05c', '#edc48a', 2); } } }
    g.restore();
    g.save(); g.translate(x + (i % 2 ? 60 : -58), base + 4); g.scale(0.9, 0.9); stack(g, kind); g.restore();
    // Hanging lamps
    if (Math.abs(x + 84 - from - w / 2) > 160) { g.save(); g.translate(x + 84, 0); line(g, [0, 150, 0, 172], INK, 4); path(g, 'M-20 188Q-16 170 0 170T20 188Z', '#ffc22e'); el(g, 0, 189, 8, 5, '#fffbe0', 2); g.restore(); }
  }
  // Pillars, roof and sign
  for (const x of [from + 9, to - 9]) { rr(g, x - 13, top, 26, base - top + 14, 3, across(g, x - 13, x + 13, c.beam)); rr(g, x - 18, base + 4, 36, 14, 3, shade(c.beam, -0.2)); }
  path(g, `M${from - 26} ${top + 10}L${from + 22} ${top - 46}H${to - 22}L${to + 26} ${top + 10}Z`, down(g, top - 46, top + 10, shade(roof, 0.18), shade(roof, -0.08)));
  g.strokeStyle = 'rgba(42,33,64,.35)'; g.lineWidth = 3; g.beginPath(); for (let x = from + 30; x < to - 20; x += 44) { g.moveTo(x + 10, top - 43); g.lineTo(x, top + 7); } g.stroke(); rr(g, from - 28, top + 5, w + 56, 13, 5, shade(roof, 0.35));
  inside((seen) => roofDetail(g, w, top, roof, seen));
  for (const x of [from + 330, to - 330]) { cyl(g, x, top - 34, 42, 52, '#b9c4d6'); rr(g, x - 25, top - 94, 50, 11, 3, '#8d98ae'); }
  for (const x of [from + w / 2]) { for (const s of [-110, 110]) line(g, [x + s, top + 10, x + s, top + 26], INK, 5); rr(g, x - 130, top + 20, 260, 42, 10, '#7a4422', 4); rr(g, x - 123, top + 26, 246, 30, 7, '#fff3d6', 2); words(g, c.name, x, top + 42, 25, '#7a4422', '', 0); }
}
