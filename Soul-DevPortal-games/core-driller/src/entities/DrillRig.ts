import { TileId } from '../world/TileTypes';
import { SURFACE_ROWS, TILE_SIZE, WORLD_COLS } from '../world/WorldGenerator';

export interface CargoItem {
  tileId: TileId;
  value: number;
}

export interface DrillingState {
  col: number;
  row: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  tileId: TileId;
}

export type FacingDir = 'down' | 'left' | 'right' | 'up';

export class DrillRig {
  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public fuel = 100;
  public hull = 100;
  public cargo: CargoItem[] = [];
  public facing: FacingDir = 'down';
  public drilling: DrillingState | null = null;
  public thrusterActive = false;
  public grounded = false;
  public drillSpinPhase = 0;
  public bounceTimer = 0;
  public damageFlash = 0;

  constructor(maxFuel: number, maxHull: number) {
    this.x = Math.floor(WORLD_COLS / 2) * TILE_SIZE + TILE_SIZE / 2;
    this.y = (SURFACE_ROWS - 1) * TILE_SIZE + TILE_SIZE / 2;
    this.fuel = maxFuel;
    this.hull = maxHull;
  }

  public resetToSurface(maxFuel: number, maxHull: number, clearCargo = true): void {
    this.x = Math.floor(WORLD_COLS / 2) * TILE_SIZE + TILE_SIZE / 2;
    this.y = (SURFACE_ROWS - 1) * TILE_SIZE + TILE_SIZE / 2;
    this.vx = 0;
    this.vy = 0;
    this.drilling = null;
    this.thrusterActive = false;
    this.facing = 'down';
    this.fuel = maxFuel;
    this.hull = maxHull;
    if (clearCargo) {
      this.cargo = [];
    }
  }

  public getCol(): number {
    return Math.max(0, Math.min(WORLD_COLS - 1, Math.floor(this.x / TILE_SIZE)));
  }

  public getRow(): number {
    return Math.max(0, Math.floor(this.y / TILE_SIZE));
  }

  public render(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const sx = this.x - camX;
    const sy = this.y - camY;

    ctx.save();
    ctx.translate(sx, sy);

    // Dual thruster flames when active
    if (this.thrusterActive) {
      const flicker = 0.85 + Math.random() * 0.45;
      for (const nx of [-9, 9]) {
        const grad = ctx.createRadialGradient(nx, 16, 1, nx, 24 * flicker, 14);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(nx, 21 * flicker, 5.5, 13 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Rotate rig body toward facing
    let angle = 0;
    if (this.facing === 'left') angle = Math.PI / 2;
    else if (this.facing === 'right') angle = -Math.PI / 2;
    else if (this.facing === 'up') angle = Math.PI;

    ctx.rotate(angle);

    // Side thruster nozzles
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(-13, -18, 5, 5);
    ctx.fillRect(8, -18, 5, 5);

    // Heavy caterpillar treads with bogie wheels
    const treadShift = Math.floor(this.drillSpinPhase * 2) % 6;
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(-19, -15, 7, 26, 3);
    ctx.roundRect(12, -15, 7, 26, 3);
    ctx.fill();

    ctx.fillStyle = '#52525b';
    for (let i = -13 + treadShift; i <= 7; i += 6) {
      ctx.fillRect(-19, i, 7, 2.2);
      ctx.fillRect(12, i, 7, 2.2);
    }

    // Chassis with metallic gradient
    const hullGrad = ctx.createLinearGradient(-13, -16, 13, 10);
    if (this.damageFlash > 0) {
      hullGrad.addColorStop(0, '#f87171');
      hullGrad.addColorStop(1, '#991b1b');
    } else {
      hullGrad.addColorStop(0, '#3f3f46');
      hullGrad.addColorStop(0.5, '#27272a');
      hullGrad.addColorStop(1, '#18181b');
    }
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = '#71717a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-13, -16, 26, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Rivets & cobalt armor plates
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(-13, -5, 3.5, 10);
    ctx.fillRect(9.5, -5, 3.5, 10);

    // Curved glass cockpit dome
    const glassGrad = ctx.createLinearGradient(-7, -11, 7, -1);
    glassGrad.addColorStop(0, '#60a5fa');
    glassGrad.addColorStop(0.5, '#2563eb');
    glassGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.roundRect(-7, -11, 14, 10, 4);
    ctx.fill();

    // Glass specular highlight
    ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.beginPath();
    ctx.roundRect(-5, -9.5, 7, 2.5, 1);
    ctx.fill();

    // Hydraulic drill collar
    ctx.fillStyle = '#52525b';
    ctx.fillRect(-11, 6, 22, 4);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-9, 7, 4, 2);
    ctx.fillRect(5, 7, 4, 2);

    // Headlamp emitter
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 8, 3, 0, Math.PI * 2);
    ctx.fill();

    // 3D-shaded helical auger drill bit
    const drillGrad = ctx.createLinearGradient(-10, 10, 10, 26);
    drillGrad.addColorStop(0, '#71717a');
    drillGrad.addColorStop(0.45, '#f4f4f5');
    drillGrad.addColorStop(1, '#3f3f46');
    ctx.fillStyle = drillGrad;
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(10, 10);
    ctx.lineTo(0, 26);
    ctx.closePath();
    ctx.fill();

    // Helical auger flutes
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    const offset = (this.drillSpinPhase % 1) * 5;
    for (let gy = 12 + offset; gy < 24; gy += 5) {
      const halfW = Math.max(1, (1 - (gy - 10) / 16) * 9);
      ctx.beginPath();
      ctx.moveTo(-halfW, gy);
      ctx.lineTo(halfW, gy + 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

