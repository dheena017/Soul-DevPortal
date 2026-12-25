import { PLOTS, WORLD } from './layout';

/** What part of the factory is on screen. x and y are the middle of the view in world units. It only moves left and right: the bottom of the world always stays at the bottom of the screen. */
export class Camera {
  x = 0; y = 500; zoom = 0.8;
  private to: number | null = null;
  w = 1; h = 1;
  /** Room kept free for the buttons on the left, in screen pixels. */
  private left = 90;
  /** Left end of what can be seen. The land beyond the next field to unlock is empty, so it stays out of view. */
  private from = 0;
  startAt(x: number): void { if (x !== this.from) { this.from = x; this.clamp(); } }

  /** Zoomed all the way out, sky fills the space above. */
  get min(): number { return (this.h / WORLD.h) * 0.6; }
  /** Closest view. The whole belt, from its top lane to the road, still fits. */
  get max(): number { return (this.h / WORLD.h) * 1.13; }
  private get fit(): number { return this.w < this.h ? (this.h / WORLD.h) * 0.76 : this.max; }
  resize(w: number, h: number): void {
    const first = this.w === 1, turned = this.w < this.h !== w < h;
    if (!first) this.zoom *= h / this.h;
    this.w = w; this.h = h;
    if (first) { this.zoom = this.fit; this.x = this.w < this.h ? PLOTS[0].x + 40 : PLOTS[0].x + 150; }
    else if (turned) this.zoom = this.fit;
    this.clamp();
  }
  private clamp(): void {
    this.zoom = Math.min(this.max, Math.max(this.min, this.zoom));
    const half = this.w / 2 / this.zoom, lo = this.from + half - this.left / this.zoom, hi = WORLD.w - half;
    this.x = lo > hi ? hi : Math.min(hi, Math.max(lo, this.x));
    this.y = WORLD.h - this.h / 2 / this.zoom;
  }
  drag(dx: number): void { this.to = null; this.x -= dx / this.zoom; this.clamp(); }
  zoomAt(sx: number, k: number): void { this.to = null; const x = this.world(sx, 0).x; this.zoom *= k; this.clamp(); this.x = x - (sx - this.w / 2) / this.zoom; this.clamp(); }
  glide(x: number): void { this.to = x; }
  step(dt: number): void {
    if (this.to === null) return;
    const was = this.x;
    this.x += (this.to - this.x) * (1 - Math.exp(-dt * 6));
    this.clamp();
    // Done when it is there, or when the end of the factory stops it.
    if (Math.abs(this.to - this.x) < 2 || (dt > 0 && Math.abs(this.x - was) < 0.01)) this.to = null;
  }
  world(sx: number, sy: number) { return { x: this.x + (sx - this.w / 2) / this.zoom, y: this.y + (sy - this.h / 2) / this.zoom }; }
  screen(x: number, y: number) { return { x: (x - this.x) * this.zoom + this.w / 2, y: (y - this.y) * this.zoom + this.h / 2 }; }
}
