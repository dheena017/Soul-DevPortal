// Procedural stone textures, generated once and reused as canvas patterns.

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeStone(width: number, rowH: number, rows: number, minW: number, maxW: number, seed: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = rowH * rows;
  const x = c.getContext('2d')!;
  const r = seeded(seed);
  // mortar
  x.fillStyle = '#4a4540';
  x.fillRect(0, 0, c.width, c.height);
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    // widths that add up to exactly `width` so the pattern tiles
    const widths: number[] = [];
    let left = width;
    while (left > 0) {
      let w = Math.round(minW + r() * (maxW - minW));
      if (left - w < minW) w = left;
      widths.push(w);
      left -= w;
    }
    let bx = Math.floor(r() * width);
    for (const w of widths) {
      const l = 150 + r() * 70; // lightness of this block
      const tint = (r() - 0.5) * 18;
      for (const wrap of [0, -width]) {
        const px = bx + wrap;
        if (px + w < 0 || px > width) continue;
        const g = x.createLinearGradient(0, y, 0, y + rowH);
        g.addColorStop(0, `rgb(${l + 30 + tint},${l + 28},${l + 24 - tint})`);
        g.addColorStop(0.25, `rgb(${l + tint},${l - 2},${l - 6 - tint})`);
        g.addColorStop(1, `rgb(${l - 45 + tint},${l - 48},${l - 52 - tint})`);
        x.fillStyle = g;
        roundRect(x, px + 1, y + 1, w - 2, rowH - 2, 2.5);
        x.fill();
        // speckles and pits
        for (let k = 0; k < w / 3; k++) {
          const sx = px + 2 + r() * (w - 4);
          const sy = y + 2 + r() * (rowH - 4);
          x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.10)';
          x.fillRect(sx, sy, 1 + r() * 1.5, 1 + r() * 1.5);
        }
        // occasional crack
        if (r() < 0.12) {
          x.strokeStyle = 'rgba(30,25,20,0.45)';
          x.lineWidth = 0.8;
          x.beginPath();
          let cx = px + w * (0.2 + r() * 0.6);
          let cy = y + 1;
          x.moveTo(cx, cy);
          while (cy < y + rowH - 1) { cx += (r() - 0.5) * 4; cy += 2 + r() * 2; x.lineTo(cx, cy); }
          x.stroke();
        }
        // chipped corner
        if (r() < 0.15) {
          x.fillStyle = '#4a4540';
          x.beginPath();
          x.moveTo(px + 1, y + 1);
          x.lineTo(px + 4 + r() * 4, y + 1);
          x.lineTo(px + 1, y + 4 + r() * 3);
          x.fill();
        }
      }
      bx = (bx + w) % width;
    }
  }
  return c;
}

function roundRect(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}

function makeWood(width: number, height: number, seed: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const x = c.getContext('2d')!;
  const r = seeded(seed);
  x.fillStyle = '#6b4526';
  x.fillRect(0, 0, width, height);
  const plank = 10;
  for (let px = 0; px < width; px += plank) {
    const l = r() * 20 - 10;
    x.fillStyle = `rgb(${110 + l},${72 + l * 0.7},${40 + l * 0.5})`;
    x.fillRect(px + 0.5, 0, plank - 1, height);
    x.strokeStyle = 'rgba(40,22,10,0.35)';
    x.lineWidth = 0.7;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      const gx = px + 2 + r() * (plank - 4);
      x.moveTo(gx, 0);
      for (let y = 0; y <= height; y += 6) x.lineTo(gx + Math.sin(y * 0.15 + k) * 0.8, y);
      x.stroke();
    }
    x.fillStyle = 'rgba(30,15,5,0.5)';
    x.fillRect(px, 0, 1, height);
  }
  return c;
}

const cache: Record<string, CanvasPattern | null> = {};

function pattern(ctx: CanvasRenderingContext2D, key: string, make: () => HTMLCanvasElement) {
  if (!(key in cache)) cache[key] = ctx.createPattern(make(), 'repeat');
  return cache[key]!;
}

export const stoneSmall = (ctx: CanvasRenderingContext2D) => pattern(ctx, 'stoneS', () => makeStone(240, 13, 16, 18, 34, 7));
export const stoneBig = (ctx: CanvasRenderingContext2D) => pattern(ctx, 'stoneB', () => makeStone(300, 18, 12, 30, 56, 11));
export const wood = (ctx: CanvasRenderingContext2D) => pattern(ctx, 'wood', () => makeWood(120, 120, 3));
