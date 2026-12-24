import { DrillRig } from '../entities/DrillRig';
import { InputManager } from '../engine/InputManager';
import { SpriteAtlas } from './SpriteAtlas';
import { TILE_META, TileId } from './TileTypes';
import {
  SURFACE_ROWS,
  TILE_SIZE,
  WORLD_COLS,
  WORLD_ROWS,
  WorldGenerator,
  getBiomeAtRow,
  rowToMeters,
  CHUNK_ROWS,
} from './WorldGenerator';
import { RELICS } from '../systems/UpgradeConfig';
import { ART_PAD_TOP, ART_PAD_X, BUILDINGS, BuildingLayout, SurfaceArt, SurfaceBuilding, museumSlotPositions } from './SurfaceArt';

/** Same E-key zones the game uses in App.buildingAtCol. */
function buildingZoneHas(id: SurfaceBuilding, col: number): boolean {
  if (id === 'upgrades') return col >= 2 && col <= 7;
  if (id === 'sell') return col >= 8 && col <= 13;
  if (id === 'fuel') return col >= 17 && col <= 22;
  return col >= 23 && col <= 28;
}

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function hazardStripeLive(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x, y + h / 2 - 1, w, 2);
}

function hashCell(c: number, r: number): number {
  let n = Math.imul(c, 374761393) + Math.imul(r, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export class WorldRenderer {
  private atlas = new SpriteAtlas();
  private art = new SurfaceArt();
  private wallGradients = new Map<string, CanvasGradient>();

  /** Tile-local (0..TILE_SIZE) back-wall gradient, cached per biome. */
  private getWallGradient(ctx: CanvasRenderingContext2D, top: string, bottom: string): CanvasGradient {
    const key = top + bottom;
    let g = this.wallGradients.get(key);
    if (!g) {
      g = ctx.createLinearGradient(0, 0, 0, TILE_SIZE);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      this.wallGradients.set(key, g);
    }
    return g;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldGenerator,
    rig: DrillRig,
    input: InputManager,
    discoveredRelics: number[],
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    const now = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0055);

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, viewW, viewH);

    const surfaceLineY = SURFACE_ROWS * TILE_SIZE - camY;
    if (surfaceLineY > 0) {
      this.renderSurface(ctx, rig, discoveredRelics, camX, surfaceLineY, viewW, now);
    }

    const startRow = Math.max(SURFACE_ROWS, Math.floor(camY / TILE_SIZE) - 1);
    const endRow = Math.min(WORLD_ROWS - 1, Math.ceil((camY + viewH) / TILE_SIZE) + 1);
    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endCol = Math.min(WORLD_COLS - 1, Math.ceil((camX + viewW) / TILE_SIZE) + 1);

    const rigRow = rig.getRow();

    // 1) Static tile layer: blit cached chunk images (redrawn only when tiles/visibility change)
    const firstChunk = Math.floor(startRow / CHUNK_ROWS);
    const lastChunk = Math.floor(endRow / CHUNK_ROWS);
    for (let ci = firstChunk; ci <= lastChunk; ci++) {
      const img = this.getChunk(world, ci);
      const cy = ci * CHUNK_ROWS * TILE_SIZE - camY;
      ctx.drawImage(img, -camX, cy, WORLD_COLS * TILE_SIZE, CHUNK_ROWS * TILE_SIZE);
    }
    this.evictChunks(firstChunk, lastChunk);

    // 2) Live overlays for the few animated tiles in view
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const idx = r * WORLD_COLS + c;
        const tile = world.tiles[idx] as TileId;
        if (tile === TileId.AIR) continue;
        const rev = world.revealed[idx];
        if (rev === 0) continue;
        const meta = TILE_META[tile];
        const x = c * TILE_SIZE - camX;
        const y = r * TILE_SIZE - camY;
        if (rev === 2) {
          if (meta.isOre || meta.isHazard || tile === TileId.RELIC) {
            ctx.save();
            ctx.globalAlpha = 0.25 + pulse * 0.6;
            ctx.strokeStyle = meta.isHazard ? '#ef4444' : tile === TileId.RELIC ? '#fde047' : '#60a5fa';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.restore();
          }
          continue;
        }
        if (tile === TileId.RELIC) this.drawAnimatedRelic(ctx, x, y, pulse, now);
        else if (tile === TileId.GAS_POCKET) this.drawGasPocket(ctx, x, y, pulse, now);
        else if (tile === TileId.LAVA_POCKET) this.drawLavaPocket(ctx, x, y, pulse, now);
        else if (meta.isOre || meta.isCrystal) {
          // Ore glints: an occasional sparkle so valuable veins catch the eye
          const h = hashCell(c, r);
          const phase = (now * 0.001 + h * 17) % 3.2;
          if (phase < 0.5) {
            const a = Math.sin((phase / 0.5) * Math.PI);
            const gx = x + 10 + h * 28;
            const gy = y + 10 + ((h * 7.3) % 1) * 28;
            const len = 3 + a * 4;
            ctx.save();
            ctx.globalAlpha = a * 0.9;
            ctx.strokeStyle = meta.glowColor ?? '#fef9c3';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(gx - len, gy);
            ctx.lineTo(gx + len, gy);
            ctx.moveTo(gx, gy - len);
            ctx.lineTo(gx, gy + len);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    // Crack overlay + heat glow on the tile being drilled
    if (rig.drilling) {
      const x = rig.drilling.col * TILE_SIZE - camX;
      const y = rig.drilling.row * TILE_SIZE - camY;
      const p = rig.drilling.progress;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 8);
      ctx.lineTo(x + 8 + p * 28, y + 12 + p * 24);
      ctx.moveTo(x + 38, y + 10);
      ctx.lineTo(x + 38 - p * 24, y + 14 + p * 26);
      ctx.moveTo(x + 24, y + 6);
      ctx.lineTo(x + 24 + (p - 0.5) * 14, y + 6 + p * 34);
      ctx.stroke();
      ctx.save();
      ctx.globalAlpha = 0.3 + p * 0.7;
      ctx.drawImage(this.getGlowSprite('rgb(251, 146, 60)', 34, 0.6), x + TILE_SIZE / 2 - 34, y + TILE_SIZE / 2 - 34);
      ctx.restore();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2, 9, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }

    // 3) Darkness: one light-mask overlay around the rig (replaces per-tile shading)
    this.renderLightMask(ctx, rig.x - camX, rig.y - camY, Math.max(0, surfaceLineY), viewW, viewH);

    // 4) Floating dust / embers in the current biome
    if (rigRow >= SURFACE_ROWS) this.renderAmbientMotes(ctx, getBiomeAtRow(rigRow).name, viewW, viewH, now);

    this.renderDepthMarkers(ctx, startRow, endRow, camY);
    this.renderHeadlamp(ctx, rig, camX, camY);

    // Magma Core ambient heat shimmer
    const rigBiome = getBiomeAtRow(rigRow);
    if (rigBiome.ambientHeat > 0) {
      const heatAlpha = 0.06 + pulse * 0.05;
      ctx.fillStyle = `rgba(239, 68, 68, ${heatAlpha})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    rig.render(ctx, camX, camY);

    // Subtle cinematic edge vignette
    // Underground the light mask already darkens the edges; vignette only on the surface.
    if (rigRow < SURFACE_ROWS) {
      ctx.drawImage(this.getVignette(viewW, viewH, 'rgb(0, 0, 0)', 0.42), 0, 0, viewW, viewH);
    }

    // Touch joystick visual
    const joy = input.getJoystick();
    if (joy.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(joy.originX, joy.originY, 46, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(37, 99, 235, 0.55)';
      ctx.beginPath();
      ctx.arc(joy.currentX, joy.currentY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawAnimatedRelic(ctx: CanvasRenderingContext2D, x: number, y: number, pulse: number, now: number): void {
    ctx.save();
    const cx = x + TILE_SIZE / 2;
    const cy = y + TILE_SIZE / 2;
    ctx.fillStyle = `rgba(253, 224, 71, ${0.18 + pulse * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(253, 224, 71, ${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, 13 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(cx, cy);
    ctx.rotate(now * 0.0018);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawGasPocket(ctx: CanvasRenderingContext2D, x: number, y: number, pulse: number, now: number): void {
    const cx = x + TILE_SIZE / 2;
    const cy = y + TILE_SIZE / 2;
    ctx.fillStyle = 'rgba(132, 204, 22, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(190, 242, 100, ${0.55 + pulse * 0.25})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 11 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();

    // Swirling vapor bubbles
    ctx.fillStyle = 'rgba(236, 252, 203, 0.7)';
    for (let i = 0; i < 3; i++) {
      const a = now * 0.003 + i * 2.1;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawLavaPocket(ctx: CanvasRenderingContext2D, x: number, y: number, pulse: number, now: number): void {
    const cx = x + TILE_SIZE / 2;
    const cy = y + TILE_SIZE / 2;
    ctx.fillStyle = 'rgba(153, 27, 27, 0.75)';
    ctx.beginPath();
    ctx.arc(cx, cy, 19 + pulse * 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(cx, cy, 13 + pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + pulse * 0.8, 0, Math.PI * 2);
    ctx.fill();

    // Floating dark basalt crust spots
    ctx.fillStyle = '#291515';
    ctx.beginPath();
    ctx.arc(cx - 5 + Math.sin(now * 0.002) * 2, cy - 3, 3.5, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy + 5 + Math.cos(now * 0.002) * 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderSurface(
    ctx: CanvasRenderingContext2D,
    rig: DrillRig,
    discoveredRelics: number[],
    camX: number,
    surfaceLineY: number,
    viewW: number,
    now: number
  ): void {
    const skyBottom = Math.min(surfaceLineY, 900);
    const skyGrad = ctx.createLinearGradient(0, surfaceLineY - 270, 0, surfaceLineY);
    skyGrad.addColorStop(0, '#03040a');
    skyGrad.addColorStop(0.5, '#0b1224');
    skyGrad.addColorStop(0.85, '#1e2a4a');
    skyGrad.addColorStop(1, '#3b3255');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewW, skyBottom);

    // Moon with soft halo (halo is a cached sprite)
    const moonX = viewW * 0.82 - camX * 0.04;
    const moonY = Math.max(40, surfaceLineY - 200);
    ctx.drawImage(this.getGlowSprite('rgb(203, 213, 225)', 60, 0.18), moonX - 60, moonY - 60);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(148,163,184,0.45)';
    ctx.beginPath();
    ctx.arc(moonX - 5, moonY - 3, 3.5, 0, Math.PI * 2);
    ctx.arc(moonX + 4, moonY + 6, 2.5, 0, Math.PI * 2);
    ctx.arc(moonX + 6, moonY - 6, 2, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling stars
    for (let i = 0; i < 40; i++) {
      const sx = ((hashCell(i, 7) * 1800 - camX * 0.12) % viewW + viewW) % viewW;
      const sy = hashCell(i, 19) * Math.max(40, surfaceLineY - 90);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.002 + i));
      ctx.fillStyle = `rgba(226, 232, 240, ${tw * 0.8})`;
      const size = hashCell(i, 3) > 0.85 ? 2.5 : 1.5;
      ctx.fillRect(sx, sy, size, size);
    }

    // Two parallax mountain layers
    const layers = [
      { par: 0.15, step: 110, base: 70, amp: 70, color: '#111a33', seed: 61 },
      { par: 0.3, step: 70, base: 30, amp: 45, color: '#0c1326', seed: 51 },
    ];
    for (const L of layers) {
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(0, surfaceLineY);
      const off = (camX * L.par) % L.step;
      const first = Math.floor((camX * L.par) / L.step);
      for (let k = -1; k * L.step - off <= viewW + L.step; k++) {
        const h = L.base + hashCell(first + k, L.seed) * L.amp;
        ctx.lineTo(k * L.step - off, surfaceLineY - h);
      }
      ctx.lineTo(viewW, surfaceLineY);
      ctx.closePath();
      ctx.fill();
    }

    // Asphalt yard with curb and lane markings
    const groundX = -camX;
    const groundW = WORLD_COLS * TILE_SIZE;
    ctx.fillStyle = '#1f1f23';
    ctx.fillRect(groundX, surfaceLineY - 8, groundW, 8);
    ctx.fillStyle = '#52525b';
    ctx.fillRect(groundX, surfaceLineY - 8, groundW, 1.5);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
    for (let lx = 0; lx < groundW; lx += 34) {
      ctx.fillRect(groundX + lx, surfaceLineY - 4, 16, 1.5);
    }

    // Street lamps between buildings, with cached light pools
    for (const col of [8.1, 14.2, 17.2, 22.9, 29.3]) {
      const lx = col * TILE_SIZE - camX;
      if (lx < -60 || lx > viewW + 60) continue;
      ctx.drawImage(this.getGlowSprite('rgb(254, 240, 138)', 46, 0.22), lx - 46, surfaceLineY - 92);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(lx - 1, surfaceLineY - 70, 2.5, 62);
      ctx.fillRect(lx - 1, surfaceLineY - 70, 9, 2.5);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(lx + 4, surfaceLineY - 68, 5, 2);
    }

    // Drill pad where the rig starts (cols 15-17)
    {
      const px = 15 * TILE_SIZE - camX;
      const pw = 2 * TILE_SIZE;
      hazardStripeLive(ctx, px - 6, surfaceLineY - 8, 6, 8);
      hazardStripeLive(ctx, px + pw, surfaceLineY - 8, 6, 8);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.18)';
      ctx.fillRect(px, surfaceLineY - 8, pw, 8);
      const blink = Math.sin(now * 0.006) > 0;
      ctx.fillStyle = blink ? '#60a5fa' : '#1e3a8a';
      ctx.fillRect(px + 4, surfaceLineY - 6, 4, 3);
      ctx.fillRect(px + pw - 8, surfaceLineY - 6, 4, 3);
    }

    // Buildings: baked images + live details
    const rigCol = rig.getCol();
    const rigAtSurface = rig.getRow() < SURFACE_ROWS;
    for (const b of BUILDINGS) {
      const img = this.art.get(b);
      const dx = b.x - ART_PAD_X - camX;
      const artW = img.width / 2;
      const artH = img.height / 2;
      const dy = surfaceLineY - 8 - artH;
      if (dx > viewW || dx + artW < 0) continue;
      ctx.drawImage(img, dx, dy, artW, artH);
      this.drawBuildingLive(ctx, b, dx, dy, artH, discoveredRelics, now);

      const near = rigAtSurface && buildingZoneHas(b.id, rigCol);
      if (near) {
        const bob = Math.sin(now * 0.006) * 2;
        this.drawInteractBadge(ctx, b.x + b.w / 2 - camX, dy + ART_PAD_TOP - 30 + bob, 'E', b.accent);
      }
    }
  }

  /** Cheap animated bits drawn over the baked building art each frame. */
  private drawBuildingLive(
    ctx: CanvasRenderingContext2D,
    b: BuildingLayout,
    dx: number,
    dy: number,
    artH: number,
    discoveredRelics: number[],
    now: number
  ): void {
    const ground = dy + artH;
    const x = dx + ART_PAD_X;
    if (b.id === 'upgrades') {
      // blinking antenna beacon
      const on = Math.sin(now * 0.005) > 0.2;
      const ax = x + 48 + (b.w - 48) * 0.72;
      const ay = ground - b.h - 22;
      if (on) ctx.drawImage(this.getGlowSprite('rgb(239, 68, 68)', 10, 0.7), ax - 10, ay - 10);
      ctx.fillStyle = on ? '#f87171' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(ax, ay, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'sell') {
      // conveyor ore moving into the shop
      const t = (now * 0.0004) % 1;
      const tx = x + b.w - 56 + 22;
      const ty = ground - b.h + 30;
      const ex = x + b.w - 56 - 10;
      const ey = ground - b.h + 16;
      const colors = ['#f59e0b', '#38bdf8', '#94a3b8'];
      for (let i = 0; i < 3; i++) {
        const k = (t + i / 3) % 1;
        ctx.fillStyle = colors[i];
        ctx.fillRect(tx + (ex - tx) * k - 1.5, ty + (ey - ty) * k - 4, 3, 3);
      }
    } else if (b.id === 'fuel') {
      // pump screens cycle digits
      const canX = x - 6;
      const canW = b.w - 56 + 6;
      const pumpXs = [canX + canW / 2 - 34, canX + canW / 2 + 10];
      ctx.font = '700 6px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      pumpXs.forEach((px, i) => {
        const val = Math.floor(((now * 0.01 + i * 37) % 99) + 1);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(String(val).padStart(2, '0') + '.0', px + 12, ground - 44 + 14.5);
      });
    } else {
      // relic display slots
      const slots = museumSlotPositions(b);
      for (let i = 0; i < slots.length; i++) {
        const sx = dx + slots[i].x;
        const sy = dy + slots[i].y;
        if (discoveredRelics.includes(i)) {
          const color = RELICS[i].color;
          ctx.drawImage(this.getGlowSprite(hexToRgb(color), 11, 0.6), sx - 11, sy - 11);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(sx, sy - Math.sin(now * 0.003 + i) * 1.2, 3.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(214, 211, 209, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(sx, sy, 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  /** Screen-edge vignette, rendered at quarter size once per view size and stretched. */
  private vignettes = new Map<string, HTMLCanvasElement>();
  private getVignette(viewW: number, viewH: number, rgb: string, alpha: number): HTMLCanvasElement {
    const w = Math.max(1, Math.round(viewW / 4));
    const h = Math.max(1, Math.round(viewH / 4));
    const key = `${w}x${h}|${rgb}|${alpha}`;
    let c = this.vignettes.get(key);
    if (!c) {
      if (this.vignettes.size > 8) this.vignettes.clear();
      c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.78);
      grad.addColorStop(0, rgb.replace('rgb(', 'rgba(').replace(')', ', 0)'));
      grad.addColorStop(1, rgb.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`));
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      this.vignettes.set(key, c);
    }
    return c;
  }

  /** Radial glow images, built once per color/size and reused (gradients are slow to raster). */
  private glowSprites = new Map<string, HTMLCanvasElement>();
  private getGlowSprite(rgb: string, radius: number, alpha: number): HTMLCanvasElement {
    const key = `${rgb}|${radius}|${alpha}`;
    let c = this.glowSprites.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = radius * 2;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
      const rgba = (a: number) => rgb.replace('rgb(', 'rgba(').replace(')', `, ${a})`);
      grad.addColorStop(0, rgba(alpha));
      grad.addColorStop(0.5, rgba(alpha * 0.35));
      grad.addColorStop(1, rgba(0));
      g.fillStyle = grad;
      g.fillRect(0, 0, radius * 2, radius * 2);
      this.glowSprites.set(key, c);
    }
    return c;
  }

  /* ---------------------------------------------------------- tile chunks */
  private chunks = new Map<number, { canvas: HTMLCanvasElement; version: number }>();

  private getChunk(world: WorldGenerator, ci: number): HTMLCanvasElement {
    const version = world.chunkVersion[ci];
    let entry = this.chunks.get(ci);
    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = WORLD_COLS * TILE_SIZE;
      canvas.height = CHUNK_ROWS * TILE_SIZE;
      entry = { canvas, version: -1 };
      this.chunks.set(ci, entry);
    }
    if (entry.version !== version) {
      this.paintChunk(entry.canvas.getContext('2d')!, world, ci);
      entry.version = version;
    }
    return entry.canvas;
  }

  /** Drop cached chunks far from the view to keep memory small. */
  private evictChunks(first: number, last: number): void {
    if (this.chunks.size <= 10) return;
    for (const key of this.chunks.keys()) {
      if (key < first - 3 || key > last + 3) this.chunks.delete(key);
    }
  }

  private paintChunk(ctx: CanvasRenderingContext2D, world: WorldGenerator, ci: number): void {
    const r0 = ci * CHUNK_ROWS;
    ctx.clearRect(0, 0, WORLD_COLS * TILE_SIZE, CHUNK_ROWS * TILE_SIZE);
    for (let lr = 0; lr < CHUNK_ROWS; lr++) {
      const r = r0 + lr;
      if (r >= WORLD_ROWS) break;
      if (r < SURFACE_ROWS) continue; // sky rows stay transparent (surface is drawn live)
      const biome = getBiomeAtRow(r);
      const y = lr * TILE_SIZE;
      for (let c = 0; c < WORLD_COLS; c++) {
        const idx = r * WORLD_COLS + c;
        const tile = world.tiles[idx] as TileId;
        const rev = world.revealed[idx];
        const x = c * TILE_SIZE;

        if (tile === TileId.AIR) {
          if (rev !== 1) {
            ctx.fillStyle = '#09090b';
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            continue;
          }
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = this.getWallGradient(ctx, biome.bgTop, biome.bgBottom);
          ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
          ctx.restore();
          this.paintCaveDecor(ctx, world, biome.name, c, r, x, y);
          continue;
        }

        const meta = TILE_META[tile];
        const scanned = rev === 2 && (meta.isOre || meta.isHazard || tile === TileId.RELIC);
        if (rev === 0 || (rev === 2 && !scanned)) {
          ctx.fillStyle = '#09090b';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          continue;
        }

        const sprite = this.atlas.getTileSprite(tile);
        if (sprite) ctx.drawImage(sprite, x, y);
        else {
          ctx.fillStyle = meta.color;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        }

        if (scanned) {
          // radar view: dimmed tile (pulsing outline is drawn live)
          ctx.fillStyle = 'rgba(9, 9, 11, 0.5)';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          continue;
        }

        // Organic tunnel edges where rock meets open air
        if (r > SURFACE_ROWS && world.getTile(c, r - 1) === TileId.AIR) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fillRect(x, y, TILE_SIZE, 3);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          for (let k = 0; k < 4; k++) {
            const h = hashCell(c * 4 + k, r);
            ctx.fillRect(x + k * 12 + h * 6, y, 5, 2 + h * 3);
          }
        }
        if (world.getTile(c, r + 1) === TileId.AIR) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fillRect(x, y + TILE_SIZE - 4, TILE_SIZE, 4);
        }
        if (world.getTile(c - 1, r) === TileId.AIR) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
          ctx.fillRect(x, y, 2.5, TILE_SIZE);
        }
        if (world.getTile(c + 1, r) === TileId.AIR) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(x + TILE_SIZE - 3, y, 3, TILE_SIZE);
        }
      }
    }
  }

  /** Biome-specific cave dressing, baked into the chunk: roots, fossils, crystals, lava drips. */
  private paintCaveDecor(
    ctx: CanvasRenderingContext2D,
    world: WorldGenerator,
    biomeName: string,
    c: number,
    r: number,
    x: number,
    y: number
  ): void {
    const h = hashCell(c, r);
    const h2 = hashCell(r, c + 101);
    const ceiling = r > SURFACE_ROWS && TILE_META[world.getTile(c, r - 1)].isSolid;
    const floor = TILE_META[world.getTile(c, r + 1)].isSolid;

    // soft rock-wall texture blotches
    if (h > 0.6) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.arc(x + h * 30 + 8, y + (1 - h) * 30 + 8, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (biomeName === 'Topsoil & Clay') {
      if (ceiling && h < 0.55) {
        // dangling roots
        ctx.strokeStyle = 'rgba(146, 101, 63, 0.75)';
        ctx.lineWidth = 1.3;
        for (let k = 0; k < 2; k++) {
          const rx = x + 8 + ((h * 97 + k * 19) % 32);
          const len = 10 + ((h2 * 50 + k * 7) % 18);
          ctx.beginPath();
          ctx.moveTo(rx, y);
          ctx.quadraticCurveTo(rx + 5, y + len * 0.5, rx - 2, y + len);
          ctx.stroke();
        }
      }
      if (floor && h2 < 0.35) {
        // little glowing mushrooms
        const mx = x + 10 + h * 26;
        const my = y + TILE_SIZE;
        ctx.fillStyle = '#e7e5e4';
        ctx.fillRect(mx - 1, my - 7, 2, 7);
        ctx.fillStyle = h > 0.5 ? '#a3e635' : '#fb923c';
        ctx.beginPath();
        ctx.ellipse(mx, my - 7, 5, 3, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(190, 242, 100, 0.18)';
        ctx.beginPath();
        ctx.arc(mx, my - 6, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biomeName === 'Obsidian Shale') {
      if (ceiling && h < 0.5) {
        ctx.fillStyle = 'rgba(161, 161, 170, 0.35)';
        for (let k = 0; k < 3; k++) {
          const sx = x + 6 + k * 14 + h2 * 6;
          const len = 8 + ((h * 40 + k * 9) % 16);
          ctx.beginPath();
          ctx.moveTo(sx, y);
          ctx.lineTo(sx + 5, y);
          ctx.lineTo(sx + 2.5, y + len);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (floor && h2 < 0.25) {
        // fossil bones
        ctx.strokeStyle = 'rgba(231, 229, 228, 0.55)';
        ctx.lineWidth = 2;
        const bx = x + 10 + h * 20;
        const by = y + TILE_SIZE - 5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 16, by - 3);
        ctx.stroke();
        ctx.fillStyle = 'rgba(231, 229, 228, 0.55)';
        for (const [ex, ey] of [
          [bx, by],
          [bx + 16, by - 3],
        ]) {
          ctx.beginPath();
          ctx.arc(ex, ey - 1.5, 2, 0, Math.PI * 2);
          ctx.arc(ex, ey + 1.5, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (biomeName === 'Crystal Rift') {
      const drawCrystal = (cx: number, base: number, dir: 1 | -1, size: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx - size * 0.35, base);
        ctx.lineTo(cx, base - dir * size);
        ctx.lineTo(cx + size * 0.35, base);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.moveTo(cx - size * 0.1, base);
        ctx.lineTo(cx, base - dir * size * 0.85);
        ctx.lineTo(cx + size * 0.05, base);
        ctx.closePath();
        ctx.fill();
      };
      const color = h > 0.5 ? 'rgba(56, 189, 248, 0.75)' : 'rgba(167, 139, 250, 0.75)';
      if (floor && h2 < 0.55) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.beginPath();
        ctx.arc(x + 24, y + TILE_SIZE - 6, 18, 0, Math.PI * 2);
        ctx.fill();
        drawCrystal(x + 14 + h * 10, y + TILE_SIZE, 1, 14 + h2 * 10, color);
        drawCrystal(x + 30 + h2 * 8, y + TILE_SIZE, 1, 9 + h * 8, color);
      }
      if (ceiling && h < 0.4) drawCrystal(x + 12 + h2 * 24, y, -1, 10 + h * 10, color);
    } else {
      if (ceiling && h < 0.45) {
        // glowing lava drips
        const dx = x + 8 + h2 * 30;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
        ctx.beginPath();
        ctx.arc(dx, y + 6, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(dx - 3, y);
        ctx.lineTo(dx + 3, y);
        ctx.quadraticCurveTo(dx + 2, y + 9, dx, y + 12);
        ctx.quadraticCurveTo(dx - 2, y + 9, dx - 3, y);
        ctx.fill();
      }
      if (floor && h2 < 0.4) {
        // cracked glowing floor seam
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + TILE_SIZE - 2);
        ctx.lineTo(x + 16 + h * 6, y + TILE_SIZE - 5);
        ctx.lineTo(x + 28, y + TILE_SIZE - 2);
        ctx.lineTo(x + 42, y + TILE_SIZE - 4);
        ctx.stroke();
      }
    }
  }

  /* ---------------------------------------------------- lighting & ambience */
  private lightMask: HTMLCanvasElement | null = null;
  private static readonly LIGHT_R = 230;
  private static readonly DARK = 'rgba(3, 3, 7, 0.6)';

  /** Darken everything underground except a soft pool of light around the rig. */
  private renderLightMask(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    topY: number,
    viewW: number,
    viewH: number
  ): void {
    if (topY >= viewH) return;
    const R = WorldRenderer.LIGHT_R;
    if (!this.lightMask) {
      const c = document.createElement('canvas');
      c.width = c.height = R; // half resolution, stretched 2x
      const g = c.getContext('2d')!;
      const half = R / 2;
      const grad = g.createRadialGradient(half, half, half * 0.32, half, half, half);
      grad.addColorStop(0, 'rgba(3, 3, 7, 0)');
      grad.addColorStop(0.55, 'rgba(3, 3, 7, 0.22)');
      grad.addColorStop(1, WorldRenderer.DARK);
      g.fillStyle = grad;
      g.fillRect(0, 0, R, R);
      this.lightMask = c;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, topY, viewW, viewH - topY);
    ctx.clip();
    const left = sx - R;
    const top = sy - R;
    ctx.drawImage(this.lightMask, left, top, R * 2, R * 2);
    ctx.fillStyle = WorldRenderer.DARK;
    if (top > topY) ctx.fillRect(0, topY, viewW, top - topY);
    if (top + R * 2 < viewH) ctx.fillRect(0, top + R * 2, viewW, viewH - top - R * 2);
    if (left > 0) ctx.fillRect(0, top, left, R * 2);
    if (left + R * 2 < viewW) ctx.fillRect(left + R * 2, top, viewW - left - R * 2, R * 2);
    ctx.restore();
  }

  /** A few drifting motes in screen space: dust, ash, crystal sparkles or rising embers. */
  private renderAmbientMotes(ctx: CanvasRenderingContext2D, biome: string, viewW: number, viewH: number, now: number): void {
    const t = now * 0.001;
    const rising = biome === 'Magma Core';
    const color =
      biome === 'Magma Core'
        ? '251, 146, 60'
        : biome === 'Crystal Rift'
        ? '125, 211, 252'
        : biome === 'Obsidian Shale'
        ? '212, 212, 216'
        : '214, 188, 150';
    for (let i = 0; i < 28; i++) {
      const h1 = hashCell(i, 911);
      const h2 = hashCell(i, 577);
      const speed = 8 + h2 * 18;
      const x = (((h1 * viewW + Math.sin(t * 0.6 + i) * 24) % viewW) + viewW) % viewW;
      const travel = (t * speed + h2 * viewH) % viewH;
      const y = rising ? viewH - travel : travel;
      const a = (0.25 + 0.5 * Math.abs(Math.sin(t * 1.3 + i * 2.1))) * (rising ? 0.9 : 0.45);
      ctx.fillStyle = `rgba(${color}, ${a})`;
      const size = rising ? 2.2 : 1.6;
      ctx.fillRect(x, y, size, size);
    }
  }

  /** Small depth ruler on the left edge every 30m. */
  private renderDepthMarkers(ctx: CanvasRenderingContext2D, startRow: number, endRow: number, camY: number): void {
    ctx.save();
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let r = Math.max(startRow, SURFACE_ROWS + 1); r <= endRow; r++) {
      const m = rowToMeters(r);
      if (m === 0 || m % 30 !== 0) continue;
      const y = r * TILE_SIZE - camY;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.fillRect(0, y, 10, 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(12, y - 7, 40, 14);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
      ctx.fillText(`-${m}m`, 49, y);
    }
    ctx.restore();
  }

  /** Pulsing red screen edges when the hull is low or the rig was just hit. */
  public renderDangerVignette(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, intensity: number): void {
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.008);
    ctx.save();
    ctx.globalAlpha = Math.min(1, intensity * pulse);
    ctx.drawImage(this.getVignette(viewW, viewH, 'rgb(220, 38, 38)', 0.55), 0, 0, viewW, viewH);
    ctx.restore();
  }

  public getSurfaceBuildingAt(worldX: number, worldY: number): SurfaceBuilding | null {
    const surfaceY = SURFACE_ROWS * TILE_SIZE;
    for (const bld of BUILDINGS) {
      if (worldY > surfaceY || worldY < surfaceY - bld.h - 30) continue;
      if (worldX >= bld.x - 8 && worldX <= bld.x + bld.w + 8) return bld.id;
    }
    return null;
  }

  private drawInteractBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    keyLabel: string,
    accent: string
  ): void {
    ctx.save();
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 14, y - 14, 28, 28, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(keyLabel, x, y + 1);
    ctx.restore();
  }

  private renderHeadlamp(
    ctx: CanvasRenderingContext2D,
    rig: DrillRig,
    camX: number,
    camY: number
  ): void {
    const sx = rig.x - camX;
    const sy = rig.y - camY;

    ctx.drawImage(this.getGlowSprite('rgb(254, 240, 138)', 180, 0.17), sx - 180, sy - 180);

    let dirAngle = Math.PI / 2;
    if (rig.facing === 'left') dirAngle = Math.PI;
    else if (rig.facing === 'right') dirAngle = 0;
    else if (rig.facing === 'up') dirAngle = -Math.PI / 2;

    const beamLen = 200;
    const spread = 0.44;
    const beamGrad = ctx.createRadialGradient(sx, sy, 10, sx, sy, beamLen);
    beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.24)');
    beamGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, beamLen, dirAngle - spread, dirAngle + spread);
    ctx.closePath();
    ctx.fill();
  }
}
