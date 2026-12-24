export class GameLoop {
  private rafId: number | null = null;
  private lastTime = 0;
  private paused = false;
  private hitStopTimer = 0;
  private running = false;

  private readonly onUpdate: (dt: number) => void;
  private readonly onRender: () => void;

  constructor(onUpdate: (dt: number) => void, onRender: () => void) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public triggerHitStop(durationSec: number): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // On slow machines a frame can take 100ms+. Instead of slowing the whole game down,
    // simulate that time in small fixed-size steps so physics stays stable (no tunneling).
    let remaining = Math.min(Math.max(rawDt, 0), 0.15);
    const maxStep = 1 / 30;

    if (!this.paused) {
      while (remaining > 1e-4 && !this.paused) {
        const dt = Math.min(maxStep, remaining);
        remaining -= dt;
        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
        } else {
          this.onUpdate(dt);
        }
      }
    }

    this.onRender();
    this.rafId = requestAnimationFrame(this.tick);
  };
}
