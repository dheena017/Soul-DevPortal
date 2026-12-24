import { TILE_META, TileId } from './TileTypes';
import { TILE_SIZE } from './WorldGenerator';

function hash2(x: number, y: number, seed = 42): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function seamlessNoise(x: number, y: number, period: number, seed = 42): number {
  const ix = ((Math.floor(x) % period) + period) % period;
  const iy = ((Math.floor(y) % period) + period) % period;
  const nx = (ix + 1) % period;
  const ny = (iy + 1) % period;

  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy, seed);
  const b = hash2(nx, iy, seed);
  const c = hash2(ix, ny, seed);
  const d = hash2(nx, ny, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export class SpriteAtlas {
  private tileSprites = new Map<TileId, HTMLCanvasElement>();

  constructor() {
    this.bakeAllTiles();
  }

  public getTileSprite(id: TileId): HTMLCanvasElement | undefined {
    return this.tileSprites.get(id);
  }

  private bakeAllTiles(): void {
    const ids = Object.values(TILE_META).map((m) => m.id);
    for (const id of ids) {
      if (id === TileId.AIR) continue;
      this.tileSprites.set(id, this.bakeTile(id));
    }
  }

  private bakeTile(id: TileId): HTMLCanvasElement {
    const size = TILE_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const meta = TILE_META[id];

    // 1. Seamless periodic noise-shaded rock/soil base (zero grid seams)
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const [br, bg, bb] = hexToRgb(meta.color);
    const seed = id * 131 + 17;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * 6;
        const v = (y / size) * 6;
        const n1 = seamlessNoise(u, v, 6, seed);
        const n2 = seamlessNoise(u * 2, v * 2, 12, seed + 5);
        const n3 = seamlessNoise(u * 4, v * 4, 24, seed + 13);
        const strata = Math.sin((y / size) * Math.PI * 2 + n1 * 1.4) * 0.5 + 0.5;
        const shade = 0.74 + n1 * 0.24 + n2 * 0.12 + n3 * 0.08 + strata * 0.06;

        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.max(0, Math.round(br * shade)));
        data[idx + 1] = Math.min(255, Math.max(0, Math.round(bg * shade)));
        data[idx + 2] = Math.min(255, Math.max(0, Math.round(bb * shade)));
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Organic mineral pebbles / speckles on soil & rock
    for (let i = 0; i < 6; i++) {
      const px = 4 + hash2(i, 41, seed) * (size - 8);
      const py = 4 + hash2(i, 43, seed) * (size - 8);
      const pr = 1.2 + hash2(i, 47, seed) * 1.8;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle fracture lines only on hard rock (not soft dirt/clay)
    if (id !== TileId.DIRT && id !== TileId.CLAY) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        const sx = 8 + hash2(i, 1, seed) * (size - 16);
        const sy = 8 + hash2(i, 2, seed) * (size - 16);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (hash2(i, 3, seed) - 0.5) * 16, sy + (hash2(i, 4, seed) - 0.5) * 14);
        ctx.stroke();
      }
    }

    // 2. Specific surface features
    if (id === TileId.BOULDER) {
      this.drawBoulder(ctx, size);
    } else if (id === TileId.GRAVEL) {
      this.drawGravel(ctx, size, seed);
    } else if (id === TileId.BEDROCK) {
      this.drawBedrock(ctx, size);
    } else if (meta.isOre) {
      if (meta.isCrystal) {
        this.drawCrystalCluster(ctx, size, meta.accentColor, meta.glowColor ?? '#ffffff', seed);
      } else {
        this.drawMetallicVein(ctx, meta.accentColor, id === TileId.COAL, seed);
      }
    }

    return canvas;
  }

  private drawBoulder(ctx: CanvasRenderingContext2D, size: number): void {
    // Rounded granite boulder embedded in rock
    const grad = ctx.createRadialGradient(size * 0.4, size * 0.35, 3, size * 0.5, size * 0.5, size * 0.46);
    grad.addColorStop(0, '#71717a');
    grad.addColorStop(0.65, '#3f3f46');
    grad.addColorStop(1, '#18181b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(10, 8);
    ctx.lineTo(34, 6);
    ctx.lineTo(42, 18);
    ctx.lineTo(39, 38);
    ctx.lineTo(22, 42);
    ctx.lineTo(7, 34);
    ctx.lineTo(6, 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Deep fracture
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(24, 24);
    ctx.lineTo(34, 21);
    ctx.moveTo(24, 24);
    ctx.lineTo(20, 36);
    ctx.stroke();
  }

  private drawGravel(ctx: CanvasRenderingContext2D, size: number, seed: number): void {
    for (let i = 0; i < 14; i++) {
      const px = 6 + hash2(i, 10, seed) * (size - 12);
      const py = 6 + hash2(i, 20, seed) * (size - 12);
      const r = 2.8 + hash2(i, 30, seed) * 3.5;
      const g = ctx.createRadialGradient(px - 1, py - 1, 0.5, px, py, r);
      g.addColorStop(0, '#a1a1aa');
      g.addColorStop(1, '#3f3f46');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBedrock(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1;
    ctx.strokeRect(2, 2, size - 4, size - 4);
  }

  private drawMetallicVein(
    ctx: CanvasRenderingContext2D,
    color: string,
    isCoal: boolean,
    seed: number
  ): void {
    const spots = [
      { x: 14, y: 14, r: 7 },
      { x: 32, y: 20, r: 8 },
      { x: 18, y: 34, r: 6.5 },
      { x: 35, y: 36, r: 5 },
    ];

    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const ox = s.x + (hash2(i, 5, seed) - 0.5) * 4;
      const oy = s.y + (hash2(i, 6, seed) - 0.5) * 4;

      // Ambient occlusion pocket
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.arc(ox + 1, oy + 1, s.r + 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Irregular metallic nugget
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        const rad = s.r * (0.75 + hash2(i * 6 + a, 9, seed) * 0.4);
        const vx = ox + Math.cos(ang) * rad;
        const vy = oy + Math.sin(ang) * rad;
        if (a === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();

      // Specular highlight
      ctx.fillStyle = isCoal ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(ox - s.r * 0.25, oy - s.r * 0.25, s.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCrystalCluster(
    ctx: CanvasRenderingContext2D,
    size: number,
    color: string,
    glowColor: string,
    seed: number
  ): void {
    const drawPrism = (cx: number, cy: number, w: number, h: number, angle: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // Dark base socket
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.4, w * 1.2, w * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crystal body
      const grad = ctx.createLinearGradient(-w, -h, w, h);
      grad.addColorStop(0, glowColor);
      grad.addColorStop(0.5, color);
      grad.addColorStop(1, '#09090b');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(w, -h * 0.2);
      ctx.lineTo(w * 0.75, h * 0.6);
      ctx.lineTo(-w * 0.75, h * 0.6);
      ctx.lineTo(-w, -h * 0.2);
      ctx.closePath();
      ctx.fill();

      // Bright facet reflection
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(-w, -h * 0.2);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const j = (hash2(1, 2, seed) - 0.5) * 0.3;
    drawPrism(size * 0.32, size * 0.56, 5, 11, -0.45 + j);
    drawPrism(size * 0.66, size * 0.58, 5, 10, 0.5 + j);
    drawPrism(size * 0.49, size * 0.48, 6.5, 14, 0.05 + j);
  }
}
