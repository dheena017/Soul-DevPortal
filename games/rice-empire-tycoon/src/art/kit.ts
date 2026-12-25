/** Small drawing kit: flat colour, soft two-tone shading and one ink outline, so all art matches. */
export type G = CanvasRenderingContext2D;
export const INK = '#2a2140';
export const TAU = Math.PI * 2;

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16);
  const f = (c: number) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
export function ink(g: G, w = 3, color = INK): void {
  if (!w) return;
  g.lineWidth = w; g.strokeStyle = color; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
}
export function rr(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = 3): void {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); ink(g, line);
}
export function el(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, line = 3, rot = 0): void {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = fill; g.fill(); ink(g, line);
}
export function poly(g: G, pts: readonly number[], fill: string | CanvasGradient, line = 3, close = true): void {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  if (close) g.closePath();
  g.fillStyle = fill; g.fill(); ink(g, line);
}
export function line(g: G, pts: readonly number[], color: string, w: number): void {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  ink(g, w, color);
}
/** Outlined line, for pipes and arms. */
export function pipe(g: G, pts: readonly number[], color: string, w: number): void {
  line(g, pts, INK, w + 5); line(g, pts, color, w);
  g.save(); g.translate(-w * 0.12, -w * 0.18); line(g, pts, shade(color, 0.35), w * 0.28); g.restore();
}
export function path(g: G, d: string, fill: string | CanvasGradient, w = 3): void {
  const p = new Path2D(d);
  g.fillStyle = fill; g.fill(p);
  if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = g.lineCap = 'round'; g.stroke(p); }
}
export const down = (g: G, y0: number, y1: number, a: string, b: string): CanvasGradient => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, a); l.addColorStop(1, b); return l; };
export function across(g: G, x0: number, x1: number, c: string): CanvasGradient {
  const l = g.createLinearGradient(x0, 0, x1, 0);
  l.addColorStop(0, shade(c, -0.12)); l.addColorStop(0.25, shade(c, 0.35)); l.addColorStop(0.6, c); l.addColorStop(1, shade(c, -0.28));
  return l;
}
/** A block seen from the front and a little above. (x, y) is the middle of its bottom edge. */
export function box(g: G, x: number, y: number, w: number, h: number, d: number, c: string, top = shade(c, 0.4), r = 5): void {
  rr(g, x - w / 2, y - h - d, w, d + 12, r, top);
  rr(g, x - w / 2, y - h, w, h, r, down(g, y - h, y, shade(c, 0.12), shade(c, -0.16)));
  g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x - w / 2 + 5, y - h + 4, w - 10, 3);
}
/** Upright cylinder standing on (x, y). */
export function cyl(g: G, x: number, y: number, w: number, h: number, c: string, top = shade(c, 0.45), k = 0.16): void {
  const r = w / 2, e = w * k;
  g.beginPath(); g.moveTo(x - r, y - h); g.lineTo(x - r, y); g.ellipse(x, y, r, e, 0, Math.PI, 0, true); g.lineTo(x + r, y - h); g.closePath();
  g.fillStyle = across(g, x - r, x + r, c); g.fill(); ink(g);
  el(g, x, y - h, r, e, top);
}
export function gear(g: G, x: number, y: number, r: number, c: string, a = 0, teeth = 8): void {
  g.beginPath();
  for (let i = 0; i < teeth * 4; i++) { const t = a + (i / (teeth * 4)) * TAU; const q = i % 4 < 2 ? r : r * 0.76; g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); }
  g.closePath(); g.fillStyle = c; g.fill(); ink(g, Math.min(3, r * 0.14 + 1));
  el(g, x, y, r * 0.32, r * 0.32, shade(c, -0.45), 2);
}
export function star(g: G, x: number, y: number, r: number, c: string, w = 3, n = 5, inner = 0.5): void {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n; const q = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fillStyle = c; g.fill(); ink(g, w);
}
/** A drooping ear of ripe rice from (x, y), leaning by `lean`. */
export function ear(g: G, x: number, y: number, len: number, lean: number, c = '#f6c52f', w = 2): void {
  const tx = x + lean * len * 0.8, ty = y - len * 0.72, cx = x + lean * len * 0.12, cy = y - len * 1.02;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, tx, ty); ink(g, Math.max(1.5, len * 0.05), '#5d9a2c');
  // One dark shape behind, then the grains, so small ears stay golden instead of turning into outline.
  const s = len * 0.09, edge = Math.min(w, len * 0.03) + 0.6;
  for (const pass of w ? [0, 1] : [1]) for (let i = 3; i <= 11; i++) {
    const t = i / 11, u = 1 - t;
    const px = u * u * x + 2 * u * t * cx + t * t * tx, py = u * u * y + 2 * u * t * cy + t * t * ty;
    const a = Math.atan2(2 * u * (cy - y) + 2 * t * (ty - cy), 2 * u * (cx - x) + 2 * t * (tx - cx));
    for (const side of [-1, 1]) el(g, px + Math.cos(a + side * 1.2) * s * 0.85, py + Math.sin(a + side * 1.2) * s * 0.85, s * 1.15 + (pass ? 0 : edge), s * 0.62 + (pass ? 0 : edge), pass ? (i % 2 ? c : shade(c, 0.35)) : shade(INK, 0.05), 0, a + side * 0.5);
  }
}
export function words(g: G, s: string, x: number, y: number, size: number, fill: string, edge = INK, w = size * 0.22, font = 'Lilita One'): void {
  g.font = `${size}px "${font}", "Fredoka Variable", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (w) { g.lineWidth = w; g.strokeStyle = edge; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = fill; g.fillText(s, x, y);
}

const cache = new Map<string, HTMLCanvasElement>();
const others: (() => void)[] = [];
/** Runs when the painted pictures are thrown away, for pictures kept elsewhere. */
export const onForget = (fn: () => void): void => { others.push(fn); };
/** Throws away every painted picture. Each one is painted again when it is next needed. */
export function forget(): void { cache.clear(); others.forEach((fn) => fn()); }
/** A computer can drop pictures from its graphics memory at any time, which leaves them blank. Then all are painted again. */
export function keep(c: HTMLCanvasElement): HTMLCanvasElement { c.addEventListener('contextlost', forget); return c; }
let tester: CanvasRenderingContext2D | null = null;
/** True when a picture has nothing at a point that was painted. Not every browser tells when one is lost. */
export function blank(c: HTMLCanvasElement, x: number, y: number): boolean {
  if (!tester) { const t = document.createElement('canvas'); t.width = t.height = 1; tester = t.getContext('2d', { willReadFrequently: true }); }
  if (!tester) return false;
  tester.clearRect(0, 0, 1, 1); tester.drawImage(c, x, y, 1, 1, 0, 0, 1, 1);
  return tester.getImageData(0, 0, 1, 1).data[3] < 128;
}
/** Draws once into a picture and reuses it. (0,0) in `draw` lands on the anchor (ax, ay). */
export function sprite(key: string, w: number, h: number, ax: number, ay: number, res: number, draw: (g: G) => void): HTMLCanvasElement {
  const id = `${key}@${res}`;
  let c = cache.get(id);
  if (!c) {
    // The oldest make room, not all at once, so the picture never stutters.
    if (cache.size > 500) { let n = 120; for (const k of cache.keys()) { if (!n--) break; cache.delete(k); } }
    c = keep(document.createElement('canvas'));
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const g = c.getContext('2d')!;
    g.scale(res, res); g.translate(ax, ay);
    draw(g);
    cache.set(id, c);
  }
  return c;
}
export function stamp(g: G, key: string, w: number, h: number, ax: number, ay: number, res: number, x: number, y: number, draw: (g: G) => void, scale = 1): void {
  g.drawImage(sprite(key, w, h, ax, ay, res, draw), x - ax * scale, y - ay * scale, w * scale, h * scale);
}
/** Repeatable random numbers, so scenery stays put. */
export function seeded(n: number): () => number { let s = n; return () => { s = (s * 16807) % 2147483647; return (s & 0xfffffff) / 0x10000000; }; }
