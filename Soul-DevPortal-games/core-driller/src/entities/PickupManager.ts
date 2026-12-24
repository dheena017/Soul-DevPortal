import { TileId } from '../world/TileTypes';
import {
  SURFACE_ROWS,
  TILE_SIZE,
  WORLD_COLS,
  WORLD_ROWS,
  WorldGenerator,
  rowToMeters,
} from '../world/WorldGenerator';

export type PickupKind = 'fuel' | 'repair' | 'cash';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  amount: number;
  phase: number;
}

/**
 * Supply caches resting on cave floors: fuel cans, repair kits and lost cash bags.
 * They give a reason to explore caverns and a lifeline on deep runs.
 */
export class PickupManager {
  private pickups: Pickup[] = [];

  public populate(world: WorldGenerator): void {
    this.pickups = [];
    for (let r = SURFACE_ROWS + 8; r < WORLD_ROWS - 3; r++) {
      for (let c = 1; c < WORLD_COLS - 1; c++) {
        // only on cave floors: air with solid rock below
        if (world.getTile(c, r) !== TileId.AIR) continue;
        const below = world.getTile(c, r + 1);
        if (below === TileId.AIR) continue;
        if (Math.random() > 0.075) continue;
        const m = rowToMeters(r);
        const roll = Math.random();
        let kind: PickupKind;
        let amount: number;
        if (roll < 0.5) {
          kind = 'fuel';
          amount = Math.round(18 + m * 0.06);
        } else if (roll < 0.8) {
          kind = 'repair';
          amount = Math.round(22 + m * 0.07);
        } else {
          kind = 'cash';
          amount = Math.round((40 + m * 1.6) / 5) * 5;
        }
        this.pickups.push({
          kind,
          amount,
          x: c * TILE_SIZE + TILE_SIZE / 2,
          y: r * TILE_SIZE + TILE_SIZE - 14,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  /** Returns any pickups the rig touched this frame (and removes them). */
  public collect(rigX: number, rigY: number): Pickup[] {
    const got: Pickup[] = [];
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (Math.abs(p.x - rigX) < 26 && Math.abs(p.y - rigY) < 30) {
        got.push(p);
        this.pickups.splice(i, 1);
      }
    }
    return got;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldGenerator,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    now: number
  ): void {
    for (const p of this.pickups) {
      const sx = p.x - camX;
      const sy = p.y - camY;
      if (sx < -30 || sx > viewW + 30 || sy < -30 || sy > viewH + 30) continue;
      const col = Math.floor(p.x / TILE_SIZE);
      const row = Math.floor(p.y / TILE_SIZE);
      if (world.revealed[row * WORLD_COLS + col] !== 1) continue;

      const bob = Math.sin(now * 0.004 + p.phase) * 2.5;
      ctx.save();
      ctx.translate(sx, sy + bob);

      // soft halo
      const halo =
        p.kind === 'fuel' ? 'rgba(251, 191, 36, 0.22)' : p.kind === 'repair' ? 'rgba(52, 211, 153, 0.22)' : 'rgba(250, 204, 21, 0.22)';
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 15 + Math.sin(now * 0.006 + p.phase) * 2, 0, Math.PI * 2);
      ctx.fill();

      if (p.kind === 'fuel') {
        // jerry can
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.roundRect(-7, -9, 14, 18, 2);
        ctx.fill();
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(-7, -2, 14, 2);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-4, -12, 5, 3);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 7px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('F', 0, 7);
      } else if (p.kind === 'repair') {
        // repair kit with cross
        ctx.fillStyle = '#e4e4e7';
        ctx.beginPath();
        ctx.roundRect(-9, -7, 18, 14, 2);
        ctx.fill();
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(-1.8, -5, 3.6, 10);
        ctx.fillRect(-5, -1.8, 10, 3.6);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(-3, -9, 6, 2);
      } else {
        // cash bag
        ctx.fillStyle = '#a16207';
        ctx.beginPath();
        ctx.ellipse(0, 2, 8, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#854d0e';
        ctx.fillRect(-3, -8, 6, 4);
        ctx.fillStyle = '#fde047';
        ctx.font = '800 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('$', 0, 5);
      }
      ctx.restore();
    }
  }
}
