import type { BossChestDrop, LootCoin } from '../../types/elements';
import type { FloorGeometry } from '../floors/renderFloor';

const COIN_STYLES = {
  copper: {
    rim: '#7C2D12',
    face: '#D97745',
    inner: '#B45309',
    highlight: '#FDBA74',
    halo: 'rgba(217, 119, 69, 0.36)',
    radius: 4.7,
  },
  silver: {
    rim: '#475569',
    face: '#CBD5E1',
    inner: '#94A3B8',
    highlight: '#F8FAFC',
    halo: 'rgba(203, 213, 225, 0.44)',
    radius: 5.2,
  },
  gold: {
    rim: '#B45309',
    face: '#F5C768',
    inner: '#D97706',
    highlight: '#FEF9C3',
    halo: 'rgba(245, 199, 104, 0.5)',
    radius: 5.8,
  },
  royal: {
    rim: '#881337',
    face: '#F5C768',
    inner: '#B45309',
    highlight: '#FEF08A',
    halo: 'rgba(251, 113, 133, 0.54)',
    radius: 6.5,
  },
} as const;

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderLootCoins(
  ctx: CanvasRenderingContext2D,
  coins: LootCoin[],
  geoms: FloorGeometry[],
  time: number
): void {
  for (const coin of coins) {
    if (coin.collected) continue;
    const geom = geoms[coin.floorIndex];
    if (!geom) continue;

    // Soft blink warning in the final 1.5s before uncollected coin loses full value
    if (coin.age > 5.0 && Math.floor(coin.age * 10) % 2 === 0) {
      continue;
    }

    const style = COIN_STYLES[coin.tier ?? 'gold'];
    const x = geom.corridorLeft + coin.x * geom.corridorWidth;
    const y = geom.floorLineY - coin.yOffset - style.radius;
    const spin = Math.max(0.32, Math.abs(Math.cos(time * 7.5 + coin.age * 4.2)));

    // Grounded contact shadow shrinking as coin bounces upward
    const heightFactor = Math.max(0.35, 1 - coin.yOffset / 54);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.46 * heightFactor})`;
    ctx.beginPath();
    ctx.ellipse(
      x,
      geom.floorLineY - 0.8,
      style.radius * 1.05 * heightFactor,
      2.1 * heightFactor,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);

    // Metallic glow halo
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, style.radius * 2.25);
    glow.addColorStop(0, style.halo);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, style.radius * 2.25, 0, Math.PI * 2);
    ctx.fill();

    if (coin.tier === 'royal') {
      // Chamfered royal gold bullion bar with faceted ruby inlay
      ctx.fillStyle = style.rim;
      ctx.beginPath();
      ctx.roundRect(-7.5 * spin, -4.8, 15 * spin, 9.6, 2.2);
      ctx.fill();

      const barGrad = ctx.createLinearGradient(0, -4, 0, 4);
      barGrad.addColorStop(0, '#FEF08A');
      barGrad.addColorStop(0.5, '#F5C768');
      barGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(-6.4 * spin, -3.7, 12.8 * spin, 7.4, 1.6);
      ctx.fill();

      // Faceted ruby centerpiece
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.moveTo(0, -2.8);
      ctx.lineTo(2.8 * spin, 0);
      ctx.lineTo(0, 2.8);
      ctx.lineTo(-2.8 * spin, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FDA4AF';
      ctx.beginPath();
      ctx.arc(-0.5 * spin, -0.8, 0.9 * spin, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 3D-milled rim edge
      ctx.fillStyle = style.rim;
      ctx.beginPath();
      ctx.ellipse(1.1, 0.8, style.radius * spin, style.radius, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main coin disc face
      ctx.fillStyle = style.face;
      ctx.beginPath();
      ctx.ellipse(0, 0, style.radius * spin, style.radius, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stamped recessed inner ring
      ctx.strokeStyle = style.inner;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, style.radius * 0.7 * spin, style.radius * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Embossed tiny vault diamond crest
      ctx.fillStyle = style.inner;
      ctx.beginPath();
      ctx.moveTo(0, -style.radius * 0.42);
      ctx.lineTo(style.radius * 0.34 * spin, 0);
      ctx.lineTo(0, style.radius * 0.42);
      ctx.lineTo(-style.radius * 0.34 * spin, 0);
      ctx.closePath();
      ctx.fill();

      // Specular metallic glint
      ctx.fillStyle = style.highlight;
      ctx.beginPath();
      ctx.ellipse(
        -style.radius * 0.24 * spin,
        -style.radius * 0.28,
        style.radius * 0.32 * spin,
        style.radius * 0.28,
        -0.3,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Periodic 4-point metallic glint on gold and royal coins
    if (coin.tier === 'gold' || coin.tier === 'royal') {
      const glintWave = Math.sin(time * 6.2 + coin.x * 19 + coin.age * 3);
      if (glintWave > 0.78) {
        const gAlpha = (glintWave - 0.78) / 0.22;
        drawSparkleStar(ctx, -style.radius * 0.45, -style.radius * 0.55, 4.4, '#FFFFFF', gAlpha);
      }
    }

    ctx.restore();
  }
}

export function renderBossChests(
  ctx: CanvasRenderingContext2D,
  chests: BossChestDrop[],
  geoms: FloorGeometry[],
  time: number
): void {
  for (const chest of chests) {
    const geom = geoms[chest.floorIndex];
    if (!geom) continue;
    const x = geom.corridorLeft + chest.x * geom.corridorWidth;
    const y = geom.floorLineY;
    const pulse = 1 + Math.sin(time * 5.2) * 0.055;

    ctx.save();
    ctx.translate(x, y);

    // Vertical celestial treasure light shaft
    const beamGrad = ctx.createLinearGradient(0, -76, 0, 0);
    beamGrad.addColorStop(0, 'rgba(155, 107, 255, 0)');
    beamGrad.addColorStop(0.5, 'rgba(245, 199, 104, 0.18)');
    beamGrad.addColorStop(1, 'rgba(245, 199, 104, 0.48)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-10, -76);
    ctx.lineTo(10, -76);
    ctx.lineTo(26, 0);
    ctx.lineTo(-26, 0);
    ctx.closePath();
    ctx.fill();

    // Rotating golden starburst rays behind chest
    ctx.save();
    ctx.translate(0, -15);
    ctx.rotate(time * 0.55);
    for (let r = 0; r < 8; r++) {
      ctx.rotate(Math.PI / 4);
      const rayGrad = ctx.createLinearGradient(0, 0, 34, 0);
      rayGrad.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
      rayGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(0, -1.5);
      ctx.lineTo(34, -4.5);
      ctx.lineTo(34, 4.5);
      ctx.lineTo(0, 1.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Radial amethyst + gold bloom
    const glow = ctx.createRadialGradient(0, -14, 4, 0, -14, 40 * pulse);
    glow.addColorStop(0, 'rgba(245, 199, 104, 0.72)');
    glow.addColorStop(0.55, 'rgba(155, 107, 255, 0.36)');
    glow.addColorStop(1, 'rgba(155, 107, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -14, 40 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 21, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(pulse, pulse);

    // Arched dark-oak chest body
    const woodGrad = ctx.createLinearGradient(0, -28, 0, 0);
    woodGrad.addColorStop(0, '#8A522B');
    woodGrad.addColorStop(0.42, '#5C3318');
    woodGrad.addColorStop(1, '#321B0D');
    ctx.fillStyle = woodGrad;
    ctx.strokeStyle = '#F5C768';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -27, 36, 26, [10, 10, 3, 3]);
    ctx.fill();
    ctx.stroke();

    // Horizontal wood plank grooves
    ctx.strokeStyle = 'rgba(26, 14, 8, 0.55)';
    ctx.lineWidth = 1;
    for (const py of [-21, -9, -4]) {
      ctx.beginPath();
      ctx.moveTo(-16, py);
      ctx.lineTo(16, py);
      ctx.stroke();
    }

    // Glowing gold-treasure seam peeking from under the lid
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(-16.5, -15.5, 33, 2);

    // Forged gilded iron vertical straps & rivets
    for (const sx of [-13, 9]) {
      const strapGrad = ctx.createLinearGradient(sx, -26, sx + 4, -1);
      strapGrad.addColorStop(0, '#F5C768');
      strapGrad.addColorStop(0.5, '#D97706');
      strapGrad.addColorStop(1, '#92400E');
      ctx.fillStyle = strapGrad;
      ctx.fillRect(sx, -26, 4, 25);

      ctx.fillStyle = '#FEF9C3';
      for (const ry of [-22, -7]) {
        ctx.beginPath();
        ctx.arc(sx + 2, ry, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Horizontal gilded center band
    ctx.fillStyle = '#F5C768';
    ctx.fillRect(-18, -14.5, 36, 3.2);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(-17, -14.2, 34, 0.9);

    // Ornate lock escutcheon with faceted amethyst gem
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.roundRect(-5.5, -18.5, 11, 10.5, 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Faceted amethyst centerpiece
    ctx.fillStyle = '#A855F7';
    ctx.beginPath();
    ctx.moveTo(0, -16.8);
    ctx.lineTo(3.4, -13.2);
    ctx.lineTo(0, -9.6);
    ctx.lineTo(-3.4, -13.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F3E8FF';
    ctx.beginPath();
    ctx.arc(-0.8, -14.2, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // 4 orbiting 4-point gem sparkles
    for (let s = 0; s < 4; s++) {
      const a = time * 2.6 + (s * Math.PI * 2) / 4;
      const sx = Math.cos(a) * 24;
      const sy = -15 + Math.sin(a * 1.35) * 10;
      const sparkAlpha = 0.55 + 0.45 * Math.sin(time * 5 + s * 1.7);
      drawSparkleStar(ctx, sx, sy, s % 2 === 0 ? 4.2 : 3.2, s % 2 === 0 ? '#FEF08A' : '#E9D5FF', sparkAlpha);
    }

    ctx.restore();

    // Framed floating callout plaque
    const bob = Math.sin(time * 5.5) * 3;
    const labelY = y - 38 - bob;
    ctx.save();
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const label = 'CLICK CHEST';
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(15, 11, 9, 0.88)';
    ctx.strokeStyle = 'rgba(245, 199, 104, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, labelY - 10.5, tw, 14.5, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF08A';
    ctx.fillText(label, x, labelY);
    ctx.restore();
  }
}
