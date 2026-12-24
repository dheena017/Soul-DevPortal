export class Camera {
  public x = 0;
  public y = 0;
  public shakeX = 0;
  public shakeY = 0;
  private trauma = 0;

  public snapTo(targetX: number, targetY: number, viewW: number, viewH: number, worldW: number, worldH: number): void {
    const desiredX = targetX - viewW / 2;
    const desiredY = targetY - viewH * 0.45;
    this.x = this.clampX(desiredX, viewW, worldW);
    this.y = this.clampY(desiredY, viewH, worldH);
  }

  public follow(
    targetX: number,
    targetY: number,
    viewW: number,
    viewH: number,
    worldW: number,
    worldH: number,
    dt: number
  ): void {
    const desiredX = targetX - viewW / 2;
    const desiredY = targetY - viewH * 0.45;

    const clampedX = this.clampX(desiredX, viewW, worldW);
    const clampedY = this.clampY(desiredY, viewH, worldH);

    const t = 1 - Math.exp(-8.5 * dt);
    this.x += (clampedX - this.x) * t;
    this.y += (clampedY - this.y) * t;

    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma * 18;
      this.shakeX = (Math.random() * 2 - 1) * shake;
      this.shakeY = (Math.random() * 2 - 1) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 2.8);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private clampX(x: number, viewW: number, worldW: number): number {
    if (worldW <= viewW) {
      return -(viewW - worldW) / 2;
    }
    return Math.max(0, Math.min(worldW - viewW, x));
  }

  private clampY(y: number, viewH: number, worldH: number): number {
    const minY = -120;
    const maxY = Math.max(minY, worldH - viewH);
    return Math.max(minY, Math.min(maxY, y));
  }
}
