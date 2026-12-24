/**
 * Detailed surface buildings, pre-rendered once into offscreen canvases.
 *
 * Drawing all of this every frame was a large part of the game's lag, so each building
 * is baked into an image at 2x resolution and blitted. Only small animated bits
 * (blinking lights, neon flicker, relic slots, E badges) are drawn live on top.
 */
import { TILE_SIZE } from './WorldGenerator';

export type SurfaceBuilding = 'upgrades' | 'sell' | 'fuel' | 'museum';

export interface BuildingLayout {
  id: SurfaceBuilding;
  /** World x of the building's left wall. */
  x: number;
  /** Width of the building body. */
  w: number;
  /** Height of the building body above the ground line. */
  h: number;
  accent: string;
}

/** Footprints stay inside the E-key zones used by the game (cols 2-7, 8-13, 17-22, 23-28). */
export const BUILDINGS: BuildingLayout[] = [
  { id: 'upgrades', x: 2.75 * TILE_SIZE, w: 216, h: 118, accent: '#3b82f6' },
  { id: 'sell', x: 8.6 * TILE_SIZE, w: 212, h: 104, accent: '#10b981' },
  { id: 'fuel', x: 17.5 * TILE_SIZE, w: 228, h: 100, accent: '#f59e0b' },
  { id: 'museum', x: 23.3 * TILE_SIZE, w: 236, h: 112, accent: '#eab308' },
];

/** Extra room around each building in its baked canvas (roof overhangs, props, signs). */
export const ART_PAD_X = 34;
export const ART_PAD_TOP = 46;
const SCALE = 2;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * SCALE);
  canvas.height = Math.ceil(h * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  return { canvas, ctx };
}

function vGrad(ctx: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace(')', `, ${alpha})`).replace('rgb(', 'rgba('));
  g.addColorStop(1, color.replace(')', ', 0)').replace('rgb(', 'rgba('));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function neonText(ctx: Ctx, text: string, x: number, y: number, color: string, size: number): void {
  ctx.save();
  ctx.font = `800 ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function hazardStripe(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#18181b';
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + 4, y + h);
    ctx.lineTo(x + i + 4 + h, y);
    ctx.lineTo(x + i + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function brickWall(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, mortar: string): void {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = mortar;
  ctx.lineWidth = 0.7;
  let row = 0;
  for (let by = y; by < y + h; by += 6, row++) {
    ctx.beginPath();
    ctx.moveTo(x, by);
    ctx.lineTo(x + w, by);
    ctx.stroke();
    for (let bx = x + (row % 2 ? 6 : 0); bx < x + w; bx += 12) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, Math.min(by + 6, y + h));
      ctx.stroke();
    }
  }
}

function warmWindow(ctx: Ctx, x: number, y: number, w: number, h: number, tint = '#fbbf24'): void {
  ctx.fillStyle = '#0c0a09';
  ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  ctx.fillStyle = vGrad(ctx, y, y + h, [
    [0, tint],
    [1, '#7c2d12'],
  ]);
  ctx.globalAlpha = 0.85;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(12,10,9,0.8)';
  ctx.fillRect(x + w / 2 - 0.6, y, 1.2, h);
  ctx.fillRect(x, y + h / 2 - 0.6, w, 1.2);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 1, y + 1, w / 2 - 2, 2);
}

/* ------------------------------------------------------------------ GARAGE */
function drawGarage(b: BuildingLayout): HTMLCanvasElement {
  const cw = b.w + ART_PAD_X * 2;
  const ch = b.h + ART_PAD_TOP;
  const { canvas, ctx } = makeCanvas(cw, ch);
  const x = ART_PAD_X;
  const g = ch; // ground line
  const top = g - b.h;

  // Side office block (left)
  const offW = 52;
  brickWall(ctx, x, top + 44, offW, b.h - 44, '#3f2a24', '#2a1b17');
  ctx.fillStyle = '#27272a';
  ctx.fillRect(x - 3, top + 40, offW + 6, 5);
  warmWindow(ctx, x + 9, top + 56, 34, 20);
  // office door
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x + 16, g - 30, 18, 30);
  ctx.fillStyle = '#93c5fd';
  ctx.fillRect(x + 19, g - 26, 12, 8);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x + 30, g - 15, 2, 2);

  // Quonset hangar: arched corrugated roof
  const hx = x + offW - 4;
  const hw = b.w - offW + 4;
  const archTop = top + 6;
  const wallTop = top + 52;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hx, g);
  ctx.lineTo(hx, wallTop);
  ctx.bezierCurveTo(hx, archTop - 8, hx + hw, archTop - 8, hx + hw, wallTop);
  ctx.lineTo(hx + hw, g);
  ctx.closePath();
  const roofGrad = ctx.createLinearGradient(hx, 0, hx + hw, 0);
  roofGrad.addColorStop(0, '#52525b');
  roofGrad.addColorStop(0.35, '#a1a1aa');
  roofGrad.addColorStop(0.55, '#71717a');
  roofGrad.addColorStop(1, '#3f3f46');
  ctx.fillStyle = roofGrad;
  ctx.fill();
  ctx.clip();
  // corrugation ribs
  ctx.strokeStyle = 'rgba(24,24,27,0.35)';
  ctx.lineWidth = 1;
  for (let rx = hx + 4; rx < hx + hw; rx += 5) {
    ctx.beginPath();
    ctx.moveTo(rx, archTop - 10);
    ctx.lineTo(rx, g);
    ctx.stroke();
  }
  // arch seams
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(hx, wallTop + k * 2);
    ctx.bezierCurveTo(hx, archTop - 8 + k * 14, hx + hw, archTop - 8 + k * 14, hx + hw, wallTop + k * 2);
    ctx.stroke();
  }
  ctx.restore();
  // arch outline
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hx, g);
  ctx.lineTo(hx, wallTop);
  ctx.bezierCurveTo(hx, archTop - 8, hx + hw, archTop - 8, hx + hw, wallTop);
  ctx.lineTo(hx + hw, g);
  ctx.stroke();

  // Blue facade band with lit sign
  const signW = 96;
  const signX = hx + hw / 2 - signW / 2;
  const signY = wallTop - 12;
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.roundRect(signX, signY, signW, 18, 4);
  ctx.fill();
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  neonText(ctx, 'GARAGE', signX + signW / 2 + 7, signY + 9.5, '#60a5fa', 10);
  // wrench icon
  ctx.save();
  ctx.translate(signX + 14, signY + 9);
  ctx.rotate(-0.7);
  ctx.fillStyle = '#93c5fd';
  ctx.fillRect(-1.2, -1, 2.4, 9);
  ctx.beginPath();
  ctx.arc(0, -2.5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(-1, -6, 2, 3.5);
  ctx.restore();

  // Big bay: half-raised roller door showing lit workshop
  const bayX = hx + 18;
  const bayW = hw - 36;
  const bayY = wallTop + 14;
  const bayH = g - bayY;
  // frame with hazard stripes
  hazardStripe(ctx, bayX - 5, bayY - 4, 5, bayH + 4);
  hazardStripe(ctx, bayX + bayW, bayY - 4, 5, bayH + 4);
  hazardStripe(ctx, bayX - 5, bayY - 5, bayW + 10, 4);
  // interior
  ctx.fillStyle = vGrad(ctx, bayY, g, [
    [0, '#0f172a'],
    [0.5, '#1e3a8a'],
    [1, '#172554'],
  ]);
  ctx.fillRect(bayX, bayY, bayW, bayH);
  // tool pegboard + tools
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bayX + 6, bayY + 20, 34, 18);
  ctx.fillStyle = '#94a3b8';
  for (let t = 0; t < 5; t++) ctx.fillRect(bayX + 9 + t * 6.5, bayY + 23, 2, 10 - (t % 2) * 3);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(bayX + bayW - 26, g - 16, 18, 16); // toolbox
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(bayX + bayW - 26, g - 11, 18, 1.2);
  ctx.fillRect(bayX + bayW - 26, g - 6, 18, 1.2);
  // hydraulic lift with a drill rig silhouette
  ctx.fillStyle = '#facc15';
  ctx.fillRect(bayX + bayW / 2 - 22, g - 6, 44, 3);
  ctx.fillStyle = '#a1a1aa';
  ctx.fillRect(bayX + bayW / 2 - 2, g - 6, 4, 6);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(bayX + bayW / 2 - 14, g - 22, 28, 15, 3);
  ctx.fill();
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(bayX + bayW / 2 - 7, g - 19, 14, 5);
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(bayX + bayW / 2 + 14, g - 18);
  ctx.lineTo(bayX + bayW / 2 + 24, g - 14);
  ctx.lineTo(bayX + bayW / 2 + 14, g - 10);
  ctx.fill();
  // ceiling work light glow
  glow(ctx, bayX + bayW / 2, bayY + 16, 40, 'rgb(147, 197, 253)', 0.35);
  // roller door (raised ~40%)
  const doorH = bayH * 0.4;
  ctx.fillStyle = vGrad(ctx, bayY, bayY + doorH, [
    [0, '#71717a'],
    [1, '#52525b'],
  ]);
  ctx.fillRect(bayX, bayY, bayW, doorH);
  ctx.strokeStyle = 'rgba(24,24,27,0.6)';
  ctx.lineWidth = 1;
  for (let sy = bayY + 3.5; sy < bayY + doorH; sy += 3.5) {
    ctx.beginPath();
    ctx.moveTo(bayX, sy);
    ctx.lineTo(bayX + bayW, sy);
    ctx.stroke();
  }
  ctx.fillStyle = '#27272a';
  ctx.fillRect(bayX + bayW / 2 - 6, bayY + doorH - 3, 12, 2.5); // handle

  // floodlight above bay
  ctx.fillStyle = '#27272a';
  ctx.fillRect(hx + hw - 18, wallTop - 2, 10, 5);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(hx + hw - 17, wallTop + 2, 8, 2);

  // roof antenna (blinking light drawn live)
  ctx.strokeStyle = '#a1a1aa';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hx + hw * 0.72, archTop + 6);
  ctx.lineTo(hx + hw * 0.72, archTop - 26);
  ctx.moveTo(hx + hw * 0.72 - 6, archTop - 16);
  ctx.lineTo(hx + hw * 0.72 + 6, archTop - 16);
  ctx.moveTo(hx + hw * 0.72 - 4, archTop - 21);
  ctx.lineTo(hx + hw * 0.72 + 4, archTop - 21);
  ctx.stroke();

  // props: tire stack + oil barrels
  const px = x + b.w + 4;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(px + 10, g - 4 - i * 7, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (const [ox, col] of [
    [-24, '#2563eb'],
    [-12, '#1d4ed8'],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(x + ox, g - 18, 10, 18, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x + ox, g - 13, 10, 1.5);
    ctx.fillRect(x + ox, g - 6, 10, 1.5);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + ox + 2, g - 16, 1.5, 14);
  }
  return canvas;
}

/* -------------------------------------------------------------- SELL SHOP */
function drawSellShop(b: BuildingLayout): HTMLCanvasElement {
  const cw = b.w + ART_PAD_X * 2;
  const ch = b.h + ART_PAD_TOP;
  const { canvas, ctx } = makeCanvas(cw, ch);
  const x = ART_PAD_X;
  const g = ch;
  const top = g - b.h;
  const mainW = b.w - 56;

  // Ore hopper tower + conveyor (right)
  const tx = x + mainW + 8;
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(tx + 8, top + 24, 6, b.h - 24);
  ctx.fillRect(tx + 34, top + 24, 6, b.h - 24);
  ctx.strokeStyle = '#52525b';
  ctx.lineWidth = 1.5;
  for (let ly = top + 30; ly < g - 6; ly += 14) {
    ctx.beginPath();
    ctx.moveTo(tx + 11, ly);
    ctx.lineTo(tx + 37, ly + 12);
    ctx.moveTo(tx + 37, ly);
    ctx.lineTo(tx + 11, ly + 12);
    ctx.stroke();
  }
  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.moveTo(tx, top + 2);
  ctx.lineTo(tx + 48, top + 2);
  ctx.lineTo(tx + 34, top + 28);
  ctx.lineTo(tx + 14, top + 28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // ore chunks peeking out of the hopper
  const ores = ['#f59e0b', '#94a3b8', '#b45309', '#38bdf8', '#a3a3a3', '#fbbf24'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ores[i];
    ctx.beginPath();
    ctx.arc(tx + 8 + i * 6.5, top + 2 - (i % 2) * 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // conveyor belt from hopper into the shop roof
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(tx + 14, top + 30);
  ctx.lineTo(x + mainW - 10, top + 16);
  ctx.stroke();
  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Main brick building
  brickWall(ctx, x, top + 16, mainW, b.h - 16, '#3b2a20', '#24170f');
  // stone trim + flat roof with parapet
  ctx.fillStyle = '#27272a';
  ctx.fillRect(x - 4, top + 10, mainW + 8, 8);
  ctx.fillStyle = '#52525b';
  ctx.fillRect(x - 4, top + 10, mainW + 8, 2);
  // big sign board on the roof
  const sx = x + mainW / 2 - 62;
  ctx.fillStyle = '#022c22';
  ctx.beginPath();
  ctx.roundRect(sx, top - 12, 124, 22, 4);
  ctx.fill();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(sx + 14, top + 10, 3, 2);
  ctx.fillRect(sx + 107, top + 10, 3, 2);
  neonText(ctx, 'ORE EXCHANGE', sx + 62, top - 1, '#34d399', 10);

  // Scalloped striped awning
  const awY = top + 30;
  const stripes = 10;
  const sw = (mainW + 12) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#ecfdf5' : '#059669';
    ctx.beginPath();
    ctx.moveTo(x - 6 + i * sw, awY);
    ctx.lineTo(x - 6 + (i + 1) * sw, awY);
    ctx.lineTo(x - 6 + (i + 1) * sw, awY + 10);
    ctx.arc(x - 6 + i * sw + sw / 2, awY + 10, sw / 2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x, awY + 14, mainW, 4); // awning shadow

  // Shop window with gem display
  const wx = x + 10;
  const wy = awY + 20;
  const ww = mainW - 62;
  const wh = g - wy - 10;
  ctx.fillStyle = '#0c0a09';
  ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
  ctx.fillStyle = vGrad(ctx, wy, wy + wh, [
    [0, '#065f46'],
    [1, '#022c22'],
  ]);
  ctx.fillRect(wx, wy, ww, wh);
  glow(ctx, wx + ww / 2, wy + wh / 2, ww * 0.6, 'rgb(52, 211, 153)', 0.3);
  // shelves with gems
  ctx.fillStyle = '#78350f';
  ctx.fillRect(wx + 3, wy + wh * 0.45, ww - 6, 2);
  ctx.fillRect(wx + 3, wy + wh - 4, ww - 6, 2);
  const gems = ['#ef4444', '#38bdf8', '#22c55e', '#facc15', '#a855f7', '#f97316'];
  for (let i = 0; i < 6; i++) {
    const gx = wx + 9 + i * ((ww - 18) / 5);
    const gy = i % 2 ? wy + wh - 8 : wy + wh * 0.45 - 4;
    ctx.fillStyle = gems[i];
    ctx.beginPath();
    ctx.moveTo(gx, gy - 4);
    ctx.lineTo(gx + 3.5, gy);
    ctx.lineTo(gx, gy + 3);
    ctx.lineTo(gx - 3.5, gy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(wx + 4, wy);
  ctx.lineTo(wx + 14, wy);
  ctx.lineTo(wx + 4, wy + wh);
  ctx.closePath();
  ctx.fill();

  // Door with $ plate
  const dx = x + mainW - 44;
  ctx.fillStyle = '#14532d';
  ctx.fillRect(dx, g - 36, 28, 36);
  ctx.fillStyle = '#0c0a09';
  ctx.fillRect(dx + 4, g - 32, 20, 14);
  ctx.fillStyle = 'rgba(52,211,153,0.55)';
  ctx.fillRect(dx + 5, g - 31, 18, 12);
  neonText(ctx, '$', dx + 14, g - 25, '#6ee7b7', 10);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(dx + 22, g - 14, 2, 3);

  // Mine cart full of ore on rails
  const cx = x - 26;
  ctx.fillStyle = '#52525b';
  ctx.fillRect(cx - 6, g - 2, 34, 2);
  ctx.fillStyle = '#44403c';
  ctx.beginPath();
  ctx.moveTo(cx, g - 18);
  ctx.lineTo(cx + 22, g - 18);
  ctx.lineTo(cx + 19, g - 6);
  ctx.lineTo(cx + 3, g - 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ores[i + 1];
    ctx.beginPath();
    ctx.arc(cx + 5 + i * 4.2, g - 19 - (i % 2) * 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#18181b';
  for (const wxx of [cx + 6, cx + 16]) {
    ctx.beginPath();
    ctx.arc(wxx, g - 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

/* ----------------------------------------------------------- FUEL STATION */
function drawFuelStation(b: BuildingLayout): HTMLCanvasElement {
  const cw = b.w + ART_PAD_X * 2;
  const ch = b.h + ART_PAD_TOP;
  const { canvas, ctx } = makeCanvas(cw, ch);
  const x = ART_PAD_X;
  const g = ch;
  const top = g - b.h;

  // Storage tank (right side) with ladder and gauge
  const tankX = x + b.w - 58;
  const tankW = 56;
  const tankY = top + 22;
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(tankX + 6, g - 14, 6, 14);
  ctx.fillRect(tankX + tankW - 12, g - 14, 6, 14);
  const tg = ctx.createLinearGradient(tankX, 0, tankX + tankW, 0);
  tg.addColorStop(0, '#78716c');
  tg.addColorStop(0.35, '#e7e5e4');
  tg.addColorStop(1, '#57534e');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.roundRect(tankX, tankY, tankW, g - 14 - tankY, 14);
  ctx.fill();
  ctx.fillStyle = '#d97706';
  ctx.fillRect(tankX, tankY + 22, tankW, 7);
  ctx.fillStyle = '#18181b';
  ctx.font = '800 6px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FUEL', tankX + tankW / 2, tankY + 27.5);
  // gauge
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(tankX + tankW / 2, tankY + 44, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(tankX + tankW / 2, tankY + 44, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tankX + tankW / 2, tankY + 44);
  ctx.lineTo(tankX + tankW / 2 + 3, tankY + 41);
  ctx.stroke();
  // ladder
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tankX + tankW - 6, tankY - 2);
  ctx.lineTo(tankX + tankW - 6, g);
  ctx.moveTo(tankX + tankW - 1, tankY - 2);
  ctx.lineTo(tankX + tankW - 1, g);
  for (let ly = tankY; ly < g; ly += 5) {
    ctx.moveTo(tankX + tankW - 6, ly);
    ctx.lineTo(tankX + tankW - 1, ly);
  }
  ctx.stroke();

  // Price pylon (left)
  const py = top - 22;
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(x - 18, py + 30, 5, g - py - 30);
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.roundRect(x - 30, py, 30, 32, 3);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x - 28, py + 2, 26, 9);
  ctx.fillStyle = '#18181b';
  ctx.font = '800 6.5px ui-monospace, monospace';
  ctx.fillText('FUEL', x - 15, py + 9);
  neonText(ctx, '$0.5', x - 15, py + 17, '#fde68a', 7);
  ctx.font = '700 5px ui-monospace, monospace';
  ctx.fillStyle = '#a8a29e';
  ctx.fillText('PER LITER', x - 15, py + 26);

  // Canopy roof
  const canX = x - 6;
  const canW = b.w - tankW + 6;
  const canY = top + 6;
  // pillars
  for (const pxx of [canX + 18, canX + canW - 22]) {
    ctx.fillStyle = vGrad(ctx, canY, g, [
      [0, '#e7e5e4'],
      [1, '#78716c'],
    ]);
    ctx.fillRect(pxx, canY + 16, 7, g - canY - 16);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(pxx, g - 10, 7, 3);
  }
  // canopy body
  ctx.fillStyle = vGrad(ctx, canY, canY + 18, [
    [0, '#fbbf24'],
    [1, '#b45309'],
  ]);
  ctx.beginPath();
  ctx.roundRect(canX, canY, canW, 18, 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.fillRect(canX + 4, canY + 4, canW - 8, 10);
  neonText(ctx, 'FUEL STATION', canX + canW / 2, canY + 9.5, '#fcd34d', 8.5);
  // underside light strip + light pools on the ground
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(canX + 10, canY + 18, canW - 20, 1.6);
  const pool = ctx.createLinearGradient(0, canY + 18, 0, g);
  pool.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
  pool.addColorStop(1, 'rgba(254, 240, 138, 0.04)');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.moveTo(canX + 10, canY + 19);
  ctx.lineTo(canX + canW - 10, canY + 19);
  ctx.lineTo(canX + canW + 4, g);
  ctx.lineTo(canX - 4, g);
  ctx.closePath();
  ctx.fill();

  // pump island + two pumps
  ctx.fillStyle = '#44403c';
  ctx.fillRect(canX + 30, g - 4, canW - 60, 4);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(canX + 30, g - 4, canW - 60, 1);
  const pumpXs = [canX + canW / 2 - 34, canX + canW / 2 + 10];
  for (const px of pumpXs) {
    const pTop = g - 44;
    ctx.fillStyle = vGrad(ctx, pTop, g, [
      [0, '#dc2626'],
      [1, '#7f1d1d'],
    ]);
    ctx.beginPath();
    ctx.roundRect(px, pTop, 24, 40, 3);
    ctx.fill();
    ctx.fillStyle = '#f5f5f4';
    ctx.fillRect(px, pTop + 4, 24, 3);
    // screen (digits drawn live)
    ctx.fillStyle = '#052e16';
    ctx.fillRect(px + 4, pTop + 10, 16, 9);
    // buttons
    ctx.fillStyle = '#a8a29e';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 5 + i * 5, pTop + 23, 3, 2);
    // nozzle + hose
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 20, pTop + 26, 6, 4);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 24, pTop + 30);
    ctx.quadraticCurveTo(px + 32, pTop + 40, px + 24, g - 6);
    ctx.stroke();
  }

  // small kiosk with window
  const kx = canX + canW - 4;
  brickWall(ctx, kx - 34, g - 30, 30, 30, '#44403c', '#292524');
  warmWindow(ctx, kx - 29, g - 24, 20, 12);
  return canvas;
}

/* ----------------------------------------------------------------- MUSEUM */
/** Positions of the 8 relic display slots, relative to the building canvas. */
export function museumSlotPositions(b: BuildingLayout): { x: number; y: number }[] {
  const x = ART_PAD_X;
  const g = b.h + ART_PAD_TOP;
  const winX = x + 34;
  const winW = b.w - 68;
  const slots: { x: number; y: number }[] = [];
  for (let i = 0; i < 8; i++) {
    slots.push({
      x: winX + (winW / 4) * (i % 4) + winW / 8,
      y: g - 52 + (i < 4 ? 0 : 20),
    });
  }
  return slots;
}

function drawMuseum(b: BuildingLayout): HTMLCanvasElement {
  const cw = b.w + ART_PAD_X * 2;
  const ch = b.h + ART_PAD_TOP;
  const { canvas, ctx } = makeCanvas(cw, ch);
  const x = ART_PAD_X;
  const g = ch;
  const top = g - b.h;

  // Stepped marble stairs
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#a8a29e' : '#d6d3d1';
    ctx.fillRect(x - 10 + i * 5, g - 4 - i * 4, b.w + 20 - i * 10, 4);
  }
  const floor = g - 12;

  // Main hall body (marble)
  const hallTop = top + 38;
  ctx.fillStyle = vGrad(ctx, hallTop, floor, [
    [0, '#e7e5e4'],
    [1, '#a8a29e'],
  ]);
  ctx.fillRect(x, hallTop, b.w, floor - hallTop);
  // stone block joints
  ctx.strokeStyle = 'rgba(87,83,78,0.25)';
  ctx.lineWidth = 0.6;
  for (let by = hallTop + 8; by < floor; by += 8) {
    ctx.beginPath();
    ctx.moveTo(x, by);
    ctx.lineTo(x + b.w, by);
    ctx.stroke();
  }

  // Display gallery window (relic slots drawn live)
  const winX = x + 34;
  const winW = b.w - 68;
  const winY = g - 64;
  const winH = 44;
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(winX - 3, winY - 3, winW + 6, winH + 6);
  ctx.fillStyle = vGrad(ctx, winY, winY + winH, [
    [0, '#451a03'],
    [1, '#1c1917'],
  ]);
  ctx.fillRect(winX, winY, winW, winH);
  glow(ctx, winX + winW / 2, winY + winH / 2, winW * 0.55, 'rgb(251, 191, 36)', 0.22);
  ctx.fillStyle = '#57534e';
  for (const sy of [winY + 17, winY + 37]) ctx.fillRect(winX + 3, sy, winW - 6, 1.5);

  // Fluted columns
  const colXs = [x + 6, x + 22, x + b.w - 32, x + b.w - 16];
  for (const cx of colXs) {
    const cg = ctx.createLinearGradient(cx, 0, cx + 10, 0);
    cg.addColorStop(0, '#a8a29e');
    cg.addColorStop(0.45, '#fafaf9');
    cg.addColorStop(1, '#78716c');
    ctx.fillStyle = cg;
    ctx.fillRect(cx, hallTop + 4, 10, floor - hallTop - 4);
    ctx.strokeStyle = 'rgba(87,83,78,0.35)';
    ctx.lineWidth = 0.6;
    for (let f = 2.5; f < 10; f += 2.5) {
      ctx.beginPath();
      ctx.moveTo(cx + f, hallTop + 6);
      ctx.lineTo(cx + f, floor - 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(cx - 2, hallTop + 2, 14, 3); // capital
    ctx.fillRect(cx - 2, floor - 3, 14, 3); // base
  }

  // Entablature with gold frieze lettering
  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(x - 8, hallTop - 12, b.w + 16, 13);
  ctx.fillStyle = '#a8a29e';
  ctx.fillRect(x - 8, hallTop - 1, b.w + 16, 2);
  ctx.save();
  ctx.font = '800 9px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#92400e';
  ctx.fillText('M U S E U M', x + b.w / 2, hallTop - 5.5);
  ctx.restore();

  // Triangular pediment with emblem
  const pedY = hallTop - 12;
  ctx.fillStyle = vGrad(ctx, top, pedY, [
    [0, '#f5f5f4'],
    [1, '#d6d3d1'],
  ]);
  ctx.beginPath();
  ctx.moveTo(x - 12, pedY);
  ctx.lineTo(x + b.w / 2, top + 4);
  ctx.lineTo(x + b.w + 12, pedY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // inner tympanum
  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.moveTo(x + 14, pedY - 3);
  ctx.lineTo(x + b.w / 2, top + 11);
  ctx.lineTo(x + b.w - 14, pedY - 3);
  ctx.closePath();
  ctx.fill();
  // golden gem emblem
  const ex = x + b.w / 2;
  const ey = pedY - 10;
  glow(ctx, ex, ey, 14, 'rgb(250, 204, 21)', 0.45);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 7);
  ctx.lineTo(ex + 7, ey);
  ctx.lineTo(ex, ey + 7);
  ctx.lineTo(ex - 7, ey);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 3.5);
  ctx.lineTo(ex + 3.5, ey);
  ctx.lineTo(ex, ey + 3.5);
  ctx.lineTo(ex - 3.5, ey);
  ctx.closePath();
  ctx.fill();

  // Hanging banners between the columns
  for (const bx of [x + 16, x + b.w - 22]) {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(bx, hallTop + 6);
    ctx.lineTo(bx + 6, hallTop + 6);
    ctx.lineTo(bx + 6, hallTop + 30);
    ctx.lineTo(bx + 3, hallTop + 26);
    ctx.lineTo(bx, hallTop + 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx + 2, hallTop + 12, 2, 2);
  }

  // Lamps flanking the stairs
  for (const lx of [x - 16, x + b.w + 12]) {
    ctx.fillStyle = '#292524';
    ctx.fillRect(lx + 1.5, g - 30, 2, 30);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(lx + 2.5, g - 32, 3, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, lx + 2.5, g - 32, 16, 'rgb(253, 230, 138)', 0.4);
  }
  return canvas;
}

/** Baked building images; built lazily on first use. */
export class SurfaceArt {
  private cache = new Map<SurfaceBuilding, HTMLCanvasElement>();

  public get(b: BuildingLayout): HTMLCanvasElement {
    let c = this.cache.get(b.id);
    if (!c) {
      c =
        b.id === 'upgrades'
          ? drawGarage(b)
          : b.id === 'sell'
          ? drawSellShop(b)
          : b.id === 'fuel'
          ? drawFuelStation(b)
          : drawMuseum(b);
      this.cache.set(b.id, c);
    }
    return c;
  }
}
