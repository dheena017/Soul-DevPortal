// Bitmap cache for expensive vector drawings (sprites, stone walls).
// Each entry is rendered once at the current screen resolution and then blitted.

const CACHE = new Map<string, HTMLCanvasElement>(); // sprite frames: least-recently-used eviction
const PINNED = new Map<string, HTMLCanvasElement>(); // big static pieces (walls) that must never be evicted
const MAX = 1600;

/** Current screen pixels per world unit for this context, rounded so the cache stays small. */
export function resOf(ctx: CanvasRenderingContext2D) {
  const m = ctx.getTransform();
  return Math.max(0.5, Math.round(Math.hypot(m.a, m.b) * 4) / 4);
}

/**
 * Draw `draw` (in world units) through a cached bitmap covering the world rect (wx, wy, ww, wh).
 */
export function cached(
  ctx: CanvasRenderingContext2D, key: string, wx: number, wy: number, ww: number, wh: number,
  draw: (c: CanvasRenderingContext2D) => void, pinned = false,
) {
  const res = resOf(ctx);
  const k = key + '@' + res;
  const store = pinned ? PINNED : CACHE;
  let c = store.get(k);
  if (c && !pinned) { CACHE.delete(k); CACHE.set(k, c); } // mark as recently used
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(ww * res));
    c.height = Math.max(1, Math.ceil(wh * res));
    const cx = c.getContext('2d')!;
    cx.scale(res, res);
    cx.translate(-wx, -wy);
    draw(cx);
    if (!pinned && CACHE.size >= MAX) {
      let n = 0;
      for (const key0 of CACHE.keys()) { CACHE.delete(key0); if (++n > 200) break; }
    }
    if (pinned && PINNED.size > 300) PINNED.clear(); // e.g. after many window resizes
    store.set(k, c);
  }
  ctx.drawImage(c, wx, wy, ww, wh);
}

/** Measure the painted bounds of a drawing (world units, origin 0,0), with a margin. */
const BOUNDS = new Map<string, [number, number, number, number]>();
export function boundsOf(key: string, span: number, draws: ((c: CanvasRenderingContext2D) => void)[]): [number, number, number, number] {
  const hit = BOUNDS.get(key);
  if (hit) return hit;
  const S = Math.ceil(span * 2);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const cx = c.getContext('2d', { willReadFrequently: true })!;
  for (const d of draws) { cx.save(); cx.translate(S / 2, S / 2); d(cx); cx.restore(); }
  const data = cx.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = 0, y1 = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (data[(y * S + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const m = 3;
  const b: [number, number, number, number] = x1 < x0
    ? [-span / 2, -span / 2, span, span]
    : [x0 - S / 2 - m, y0 - S / 2 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
  BOUNDS.set(key, b);
  return b;
}

/** Soft round glow, drawn from a pre-rendered sprite instead of a new radial gradient each frame. */
const GLOWS = new Map<string, HTMLCanvasElement>();
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha <= 0.005 || r <= 0) return;
  let c = GLOWS.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const p = parseInt(color.slice(1, 7), 16);
    const rgb = `${(p >> 16) & 255},${(p >> 8) & 255},${p & 255}`;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.35, `rgba(${rgb},0.55)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    GLOWS.set(color, c);
  }
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * Math.min(1, alpha);
  ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a0;
}
