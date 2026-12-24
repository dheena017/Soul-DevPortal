import type { FloatingText, Particle } from '../../types/elements';
import type { FloorGeometry } from '../floors/renderFloor';

export function renderVfx(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  texts: FloatingText[],
  geoms: FloorGeometry[]
): void {
  // Glowing sparks, directional motion trails, fire embers, and frost shards
  for (const p of particles) {
    const geom = geoms[p.floorIndex];
    if (!geom) continue;
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    const px = geom.corridorLeft + p.x * geom.corridorWidth;
    const py = geom.floorLineY - p.yOffset;
    const radius = Math.max(1.1, p.size * (0.45 + alpha * 0.35));

    ctx.save();

    // Soft outer glow halo
    ctx.globalAlpha = alpha * 0.28;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, radius * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Directional velocity streak for dynamic high-speed sparks
    const velPxX = p.vx * geom.corridorWidth * 0.035;
    const velPxY = -p.vy * 0.035;
    const speedSq = velPxX * velPxX + velPxY * velPxY;
    if (speedSq > 4) {
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, radius * 0.9);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - velPxX, py - velPxY);
      ctx.stroke();
    }

    // Core colored spark body
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();

    // White-hot incandescent core center
    ctx.fillStyle = '#FEFCE8';
    ctx.globalAlpha = alpha * 0.82;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point star glint on larger energetic particles
    if (p.size >= 4 && alpha > 0.35) {
      const glintR = radius * 2.1;
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(px, py - glintR);
      ctx.quadraticCurveTo(px, py, px + glintR, py);
      ctx.quadraticCurveTo(px, py, px, py + glintR);
      ctx.quadraticCurveTo(px, py, px - glintR, py);
      ctx.quadraticCurveTo(px, py, px, py - glintR);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Crisp outlined combat damage, synergy & gold popups with snappy elastic pop-in
  const placedTexts: {
    floorIndex: number;
    x: number;
    y: number;
    width: number;
    fontSize: number;
  }[] = [];

  for (const t of texts) {
    const geom = geoms[t.floorIndex];
    if (!geom) continue;
    const progress = 1 - t.life / t.maxLife;
    const alpha = progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1;
    const popScale =
      progress < 0.12
        ? 0.75 + (progress / 0.12) * 0.48
        : progress < 0.24
          ? 1.23 - ((progress - 0.12) / 0.12) * 0.23
          : 1.0;

    const rawTx = geom.corridorLeft + t.x * geom.corridorWidth;
    let ty = geom.floorLineY - t.yOffset;
    const fontSize = Math.round(12 * t.scale * popScale);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const textWidth = ctx.measureText(t.text).width;

    // Keep popups clear of the side walls and the right-side Vault Door / HP label
    const minTx = geom.corridorLeft + textWidth / 2 + 8;
    const maxTx = geom.corridorLeft + geom.corridorWidth - textWidth / 2 - 52;
    const tx = maxTx > minTx ? Math.max(minTx, Math.min(maxTx, rawTx)) : rawTx;

    const minY = geom.y + fontSize + 10;
    const maxY = geom.floorLineY - 6;
    ty = Math.max(minY, Math.min(maxY, ty));

    for (const placed of placedTexts) {
      const horizontalOverlap =
        placed.floorIndex === t.floorIndex &&
        Math.abs(tx - placed.x) < (textWidth + placed.width) / 2 + 10;
      const minVerticalGap = Math.max(16, (fontSize + placed.fontSize) / 2 + 6);
      if (horizontalOverlap && Math.abs(ty - placed.y) < minVerticalGap) {
        const upY = placed.y - minVerticalGap;
        ty = upY >= minY ? upY : Math.min(maxY, placed.y + minVerticalGap);
      }
    }

    placedTexts.push({
      floorIndex: t.floorIndex,
      x: tx,
      y: ty,
      width: textWidth,
      fontSize,
    });

    // Crisp drop shadow for contrast over bright fire/lightning effects
    ctx.fillStyle = 'rgba(8, 6, 5, 0.78)';
    ctx.fillText(t.text, tx + 1.2, ty + 1.8);

    // Bold dark outline
    ctx.lineWidth = t.scale > 1.1 ? 3.8 : 3.2;
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.94)';
    ctx.strokeText(t.text, tx, ty);

    // Vibrant foreground text
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, tx, ty);
    ctx.restore();
  }
}
