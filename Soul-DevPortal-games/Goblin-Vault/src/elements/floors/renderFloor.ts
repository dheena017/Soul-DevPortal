import type { FloorBiomeDef, FloorState } from '../../types/elements';
import { getActiveFloorSynergies } from '../traps/synergyRules';
import { formatNumber } from '../../utils/format';
import { renderBiomeProps } from './renderBiomeProps';

export interface FloorGeometry {
  y: number;
  height: number;
  floorLineY: number;
  corridorLeft: number;
  corridorWidth: number;
}

export function renderFloor(
  ctx: CanvasRenderingContext2D,
  biome: FloorBiomeDef,
  floorState: FloorState,
  geom: FloorGeometry,
  width: number,
  isSelected: boolean,
  hasNextFloor: boolean,
  time: number,
  frenzyActive: boolean,
  vaultIntegrity: number,
  vaultMaxIntegrity: number,
  staffCount: number
): void {
  const { y, height, floorLineY, corridorLeft, corridorWidth } = geom;

  // 1. Base carved cavern wall gradient
  const wallGrad = ctx.createLinearGradient(0, y, 0, y + height);
  wallGrad.addColorStop(0, biome.wallTop);
  wallGrad.addColorStop(0.76, biome.wallBottom);
  wallGrad.addColorStop(1, '#110E0C');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, y, width, height);

  // 2. Hand-shaded individual ashlar masonry stones (deterministic subtle tonal variation)
  const rowH = 21;
  const brickW = 46;
  const numRows = Math.ceil((floorLineY - y) / rowH);
  for (let row = 0; row < numRows; row++) {
    const by = y + row * rowH;
    const bh = Math.min(rowH, floorLineY - by);
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col <= Math.ceil(width / brickW) + 1; col++) {
      const bx = col * brickW + offset;
      const hash = Math.abs((row * 31 + col * 17 + biome.depthIndex * 13) % 11);
      if (hash <= 2) {
        ctx.fillStyle = 'rgba(255, 240, 214, 0.032)';
        ctx.fillRect(bx + 1, by + 1, brickW - 2, bh - 2);
      } else if (hash >= 9) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
        ctx.fillRect(bx + 1, by + 1, brickW - 2, bh - 2);
      }
      // Subtle top stone bevel gleam on select blocks
      if (hash === 4) {
        ctx.fillStyle = 'rgba(255, 236, 200, 0.055)';
        ctx.fillRect(bx + 2, by + 1, brickW - 4, 1.2);
      }
    }
  }

  // Mortar brick seams
  ctx.strokeStyle = biome.brickStroke;
  ctx.lineWidth = 1;
  for (let row = 0; row < numRows; row++) {
    const by = y + row * rowH;
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(width, by);
    ctx.stroke();

    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let bx = offset; bx < width; bx += brickW) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, Math.min(floorLineY, by + rowH));
      ctx.stroke();
    }
  }

  // 3. Vaulted background stone archways with carved capitals & fluted pilasters
  const archCount = 4;
  const archSpan = corridorWidth / archCount;
  for (let i = 0; i < archCount; i++) {
    const ax = corridorLeft + i * archSpan + 8;
    const aw = archSpan - 16;
    const ay = y + 20;
    const ah = floorLineY - ay;

    // Deep recessed arch bay gradient
    const recessGrad = ctx.createLinearGradient(ax, ay, ax, floorLineY);
    recessGrad.addColorStop(0, 'rgba(6, 5, 4, 0.52)');
    recessGrad.addColorStop(0.75, 'rgba(10, 8, 7, 0.28)');
    recessGrad.addColorStop(1, 'rgba(12, 10, 9, 0.18)');
    ctx.fillStyle = recessGrad;
    ctx.beginPath();
    ctx.roundRect(ax, ay, aw, ah, [aw * 0.44, aw * 0.44, 0, 0]);
    ctx.fill();

    // Inner stone arch molding rib
    ctx.strokeStyle = biome.brickStroke;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Subtle highlighted inner rim along arch apex
    ctx.strokeStyle = 'rgba(245, 224, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(ax + 2, ay + 2, aw - 4, ah - 2, [aw * 0.42, aw * 0.42, 0, 0]);
    ctx.stroke();

    // Fluted stone pilaster pillar with capital & plinth base between arches
    if (i > 0) {
      const px = corridorLeft + i * archSpan - 6;
      const pillarGrad = ctx.createLinearGradient(px, y, px + 12, y);
      pillarGrad.addColorStop(0, 'rgba(0,0,0,0.44)');
      pillarGrad.addColorStop(0.35, 'rgba(255,240,214,0.08)');
      pillarGrad.addColorStop(0.65, 'rgba(255,240,214,0.03)');
      pillarGrad.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(px, y + 10, 12, floorLineY - y - 10);

      // Carved stone capital & plinth base
      ctx.fillStyle = 'rgba(255, 236, 200, 0.09)';
      ctx.fillRect(px - 2, y + 14, 16, 4);
      ctx.fillRect(px - 2, floorLineY - 5, 16, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(px - 2, y + 18, 16, 1.5);
    }
  }

  // 4. Rich biome-specific environmental props
  renderBiomeProps(ctx, biome, y, width, floorLineY, time);

  // 5. Flickering wrought-iron wall torches with volumetric wall glow, floor light puddle & rising embers
  const torchPositions = [0.13, 0.36, 0.64, 0.87];
  for (let i = 0; i < torchPositions.length; i++) {
    const tx = corridorLeft + corridorWidth * torchPositions[i];
    const ty = y + Math.round((floorLineY - y) * 0.42);
    const flicker = Math.sin(time * 11.5 + i * 2.4 + biome.depthIndex * 1.9) * 3;
    const radius = (frenzyActive ? 78 : 60) + flicker;

    // Warm radial wall illumination
    const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, radius);
    glow.addColorStop(
      0,
      frenzyActive ? 'rgba(255, 115, 45, 0.48)' : 'rgba(245, 169, 59, 0.33)'
    );
    glow.addColorStop(0.45, frenzyActive ? 'rgba(217, 74, 56, 0.16)' : 'rgba(229, 169, 59, 0.10)');
    glow.addColorStop(1, 'rgba(245, 169, 59, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty, radius, 0, Math.PI * 2);
    ctx.fill();

    // Reflected warm torchlight puddle on stone floor below
    const floorLight = ctx.createRadialGradient(tx, floorLineY, 2, tx, floorLineY, 44);
    floorLight.addColorStop(
      0,
      frenzyActive ? 'rgba(251, 146, 60, 0.22)' : 'rgba(245, 199, 104, 0.14)'
    );
    floorLight.addColorStop(1, 'rgba(245, 199, 104, 0)');
    ctx.fillStyle = floorLight;
    ctx.beginPath();
    ctx.ellipse(tx, floorLineY, 44, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ornate curved wrought-iron wall bracket sconce
    ctx.fillStyle = '#29231E';
    ctx.fillRect(tx - 2.5, ty + 2, 5, 15);
    ctx.fillStyle = '#52463B';
    ctx.beginPath();
    ctx.roundRect(tx - 6, ty + 0.5, 12, 3.8, 1.2);
    ctx.fill();
    ctx.fillStyle = '#3B322A';
    ctx.fillRect(tx - 4, ty + 4.3, 8, 2.2);
    ctx.fillStyle = '#78695B';
    ctx.fillRect(tx - 1, ty + 14, 2, 3);

    // Multi-layered dancing flame
    ctx.fillStyle = frenzyActive ? '#EF4444' : '#EA580C';
    ctx.beginPath();
    ctx.ellipse(tx, ty - 3.5, 4.4, 7.8 + flicker * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = frenzyActive ? '#FB923C' : biome.torchColor;
    ctx.beginPath();
    ctx.ellipse(tx + flicker * 0.14, ty - 2.4, 2.9, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEFCE8';
    ctx.beginPath();
    ctx.arc(tx, ty - 1, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Rising torch ember spark
    const ePhase = (time * 1.45 + i * 0.37 + biome.depthIndex * 0.21) % 1;
    const ex = tx + Math.sin(time * 5.2 + i * 2) * 4;
    const ey = ty - 7 - ePhase * 19;
    ctx.fillStyle = `rgba(254, 240, 138, ${(1 - ePhase) * 0.78})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Floating ambient dust motes tinted per biome
  ctx.fillStyle = frenzyActive ? 'rgba(255, 145, 77, 0.55)' : biome.torchColor;
  ctx.globalAlpha = frenzyActive ? 0.62 : 0.36;
  for (let m = 0; m < 8; m++) {
    const mx = (m * 149 + time * (9 + m * 1.7) + biome.depthIndex * 53) % Math.max(100, width);
    const my = y + 24 + ((m * 37 + Math.sin(time * 1.4 + m) * 14 + 60) % (floorLineY - y - 32));
    ctx.beginPath();
    ctx.arc(mx, my, frenzyActive ? 1.65 : 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 7. Overhead ceiling shadow, side cavern bedrock framing & ambient vignette
  const ceilShadow = ctx.createLinearGradient(0, y, 0, y + 24);
  ceilShadow.addColorStop(0, 'rgba(6, 5, 4, 0.72)');
  ceilShadow.addColorStop(1, 'rgba(6, 5, 4, 0)');
  ctx.fillStyle = ceilShadow;
  ctx.fillRect(0, y, width, 24);

  // Side carved bedrock frames with inner rim highlight
  const leftWallGrad = ctx.createLinearGradient(0, y, 16, y);
  leftWallGrad.addColorStop(0, '#0C0A09');
  leftWallGrad.addColorStop(1, '#1C1714');
  ctx.fillStyle = leftWallGrad;
  ctx.fillRect(0, y, 13, height);

  const rightWallGrad = ctx.createLinearGradient(width - 16, y, width, y);
  rightWallGrad.addColorStop(0, '#1C1714');
  rightWallGrad.addColorStop(1, '#0C0A09');
  ctx.fillStyle = rightWallGrad;
  ctx.fillRect(width - 13, y, 13, height);

  ctx.fillStyle = 'rgba(255, 232, 198, 0.08)';
  ctx.fillRect(13, y, 1.5, floorLineY - y);
  ctx.fillRect(width - 14.5, y, 1.5, floorLineY - y);

  // 7b. Floor 1 top-entry descent shaft connecting straight from the Surface Gate
  if (biome.depthIndex === 0) {
    const entryX = Math.round(corridorLeft + corridorWidth * 0.07);
    const shaftW = 54;
    const shaftLeft = entryX - shaftW / 2;

    // Dark recessed shaft opening at top ceiling
    ctx.fillStyle = '#080706';
    ctx.fillRect(shaftLeft, y, shaftW, 24);

    // Volumetric moonlit / torchlit beam pouring from the Surface Gate onto Floor 1
    const beamGrad = ctx.createLinearGradient(entryX, y, entryX, floorLineY);
    beamGrad.addColorStop(
      0,
      frenzyActive ? 'rgba(249, 115, 22, 0.28)' : 'rgba(186, 210, 245, 0.20)'
    );
    beamGrad.addColorStop(
      0.68,
      frenzyActive ? 'rgba(249, 115, 22, 0.09)' : 'rgba(186, 210, 245, 0.06)'
    );
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(shaftLeft + 2, y);
    ctx.lineTo(shaftLeft + shaftW - 2, y);
    ctx.lineTo(shaftLeft + shaftW + 18, floorLineY);
    ctx.lineTo(shaftLeft - 18, floorLineY);
    ctx.closePath();
    ctx.fill();

    // Heavy iron-bound timber descent ladder
    ctx.strokeStyle = '#5C432D';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(entryX - 11, y);
    ctx.lineTo(entryX - 11, floorLineY - 2);
    ctx.moveTo(entryX + 11, y);
    ctx.lineTo(entryX + 11, floorLineY - 2);
    ctx.stroke();

    ctx.strokeStyle = '#856547';
    ctx.lineWidth = 2.1;
    for (let ry = y + 10; ry < floorLineY - 6; ry += 13) {
      ctx.beginPath();
      ctx.moveTo(entryX - 11, ry);
      ctx.lineTo(entryX + 11, ry);
      ctx.stroke();
    }

    // Carved stone arch rim flanking the shaft
    ctx.fillStyle = '#52463B';
    ctx.fillRect(shaftLeft - 3.5, y, 4.5, 24);
    ctx.fillRect(shaftLeft + shaftW - 1, y, 4.5, 24);
  }

  // 8. Connecting carved staircase to deeper floor — OR Ornate Gilded Goblin Vault Door
  const stairOnRight = biome.depthIndex % 2 === 0;
  if (hasNextFloor) {
    const stairW = 32;
    const sx = stairOnRight ? corridorLeft + corridorWidth - stairW + 2 : corridorLeft - 2;

    // Carved stairwell archway housing
    ctx.fillStyle = 'rgba(8, 7, 6, 0.6)';
    ctx.beginPath();
    ctx.roundRect(sx - 2, floorLineY - 28, stairW + 4, 30, [14, 14, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = '#52463B';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Stairwell pit opening
    ctx.fillStyle = '#080706';
    ctx.fillRect(sx, floorLineY - 2, stairW, y + height - floorLineY + 2);

    // Stepped stone treads with bevel highlight
    for (let step = 0; step < 5; step++) {
      const stepW = stairW - step * 3;
      const stepX = stairOnRight ? sx + step * 3 : sx;
      ctx.fillStyle = '#6B5642';
      ctx.fillRect(stepX, floorLineY - 1 + step * 4.5, stepW, 2.8);
      ctx.fillStyle = 'rgba(245, 224, 184, 0.18)';
      ctx.fillRect(stepX, floorLineY - 1 + step * 4.5, stepW, 0.8);
      ctx.fillStyle = '#30251C';
      ctx.fillRect(stepX, floorLineY + 1.8 + step * 4.5, stepW, 1.4);
    }

    // Hanging warm stairwell lantern
    const lanternX = sx + stairW / 2;
    const lanternY = floorLineY - 20;
    const lGlow = ctx.createRadialGradient(lanternX, lanternY, 1, lanternX, lanternY, 14);
    lGlow.addColorStop(0, 'rgba(245, 199, 104, 0.55)');
    lGlow.addColorStop(1, 'rgba(245, 199, 104, 0)');
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Ornate Gilded Goblin Vault Door guarded at the end of the deepest floor
    const vaultW = 38;
    const vaultH = 56;
    const vx = stairOnRight ? corridorLeft + corridorWidth - vaultW + 5 : corridorLeft - 5;
    const vy = floorLineY - vaultH;
    const integrityRatio = Math.max(
      0,
      Math.min(1, vaultIntegrity / Math.max(1, vaultMaxIntegrity))
    );
    const sealColor =
      integrityRatio <= 0.3
        ? '#EF4444'
        : integrityRatio <= 0.6
          ? '#F59E0B'
          : '#2EA06B';
    const sealPulse = 0.58 + 0.35 * Math.sin(time * (integrityRatio <= 0.3 ? 8 : 3.2));

    // Radial enchanted vault aura
    const aura = ctx.createRadialGradient(
      vx + vaultW / 2,
      vy + vaultH / 2,
      4,
      vx + vaultW / 2,
      vy + vaultH / 2,
      48
    );
    aura.addColorStop(
      0,
      integrityRatio <= 0.3
        ? `rgba(239, 68, 68, ${0.34 * sealPulse})`
        : `rgba(245, 199, 104, ${0.26 * sealPulse})`
    );
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(vx + vaultW / 2, vy + vaultH / 2, 48, 0, Math.PI * 2);
    ctx.fill();

    // Heavy gilded stone vault arch frame
    const frameGrad = ctx.createLinearGradient(vx, vy, vx + vaultW, vy + vaultH);
    frameGrad.addColorStop(0, '#463C32');
    frameGrad.addColorStop(1, '#231E1A');
    ctx.fillStyle = frameGrad;
    ctx.strokeStyle = '#E5A93B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(vx, vy, vaultW, vaultH, [18, 18, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // Forged steel double-leaf vault door
    const doorGrad = ctx.createLinearGradient(vx + 4, vy + 5, vx + vaultW - 4, vy + vaultH);
    doorGrad.addColorStop(0, '#2A2521');
    doorGrad.addColorStop(0.5, '#1D1916');
    doorGrad.addColorStop(1, '#14110F');
    ctx.fillStyle = doorGrad;
    ctx.beginPath();
    ctx.roundRect(vx + 4, vy + 5, vaultW - 8, vaultH - 5, [14, 14, 0, 0]);
    ctx.fill();

    // Center seam + riveted iron cross-bands
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(vx + vaultW / 2, vy + 7);
    ctx.lineTo(vx + vaultW / 2, floorLineY);
    ctx.stroke();

    ctx.fillStyle = '#52463B';
    ctx.fillRect(vx + 4, vy + 18, vaultW - 8, 3.2);
    ctx.fillRect(vx + 4, vy + 39, vaultW - 8, 3.2);

    // Brass rivets along iron bands
    ctx.fillStyle = '#F5C768';
    for (const rx of [vx + 8, vx + vaultW - 8]) {
      ctx.beginPath();
      ctx.arc(rx, vy + 19.6, 1.1, 0, Math.PI * 2);
      ctx.arc(rx, vy + 40.6, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Central rotating brass locking wheel with spokes & glowing integrity rune core
    const wheelX = vx + vaultW / 2;
    const wheelY = vy + 30;
    ctx.save();
    ctx.translate(wheelX, wheelY);
    ctx.rotate(time * 0.45);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.6;
    for (let sp = 0; sp < 4; sp++) {
      const a = (sp * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -8.5, Math.sin(a) * -8.5);
      ctx.lineTo(Math.cos(a) * 8.5, Math.sin(a) * 8.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#F5C768';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = sealColor;
    ctx.globalAlpha = sealPulse;
    ctx.beginPath();
    ctx.arc(wheelX, wheelY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEFCE8';
    ctx.globalAlpha = sealPulse * 0.75;
    ctx.beginPath();
    ctx.arc(wheelX - 1, wheelY - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Gleaming spilled gold coins nestled at the base of the Vault Door
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.ellipse(vx + 8, floorLineY - 1, 6, 3, 0, Math.PI, Math.PI * 2);
    ctx.ellipse(vx + vaultW - 8, floorLineY - 1, 5.5, 2.8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5C768';
    ctx.beginPath();
    ctx.arc(vx + 7, floorLineY - 2, 1.6, 0, Math.PI * 2);
    ctx.arc(vx + 10.5, floorLineY - 1.5, 1.4, 0, Math.PI * 2);
    ctx.arc(vx + vaultW - 7.5, floorLineY - 2, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Crisp "VAULT" & HP label directly above door
    ctx.save();
    ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12, 10, 9, 0.85)';
    ctx.fillText(`VAULT ${vaultIntegrity}/${vaultMaxIntegrity}`, wheelX + 0.8, vy - 3.2);
    ctx.fillStyle = sealColor;
    ctx.fillText(`VAULT ${vaultIntegrity}/${vaultMaxIntegrity}`, wheelX, vy - 4);
    ctx.restore();
  }

  // 9. Thick carved 3D flagstone walkway slab with mortar joints & subtle wear cracks
  const slabH = y + height - floorLineY;
  const slabGrad = ctx.createLinearGradient(0, floorLineY, 0, y + height);
  slabGrad.addColorStop(0, biome.floorTrim);
  slabGrad.addColorStop(0.28, '#26211C');
  slabGrad.addColorStop(1, '#110E0C');
  ctx.fillStyle = slabGrad;
  ctx.fillRect(0, floorLineY, width, slabH);

  // Flagstone joints & subtle stone tone variation along floor walkway
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.lineWidth = 1;
  for (let fx = 18; fx < width - 18; fx += 44) {
    ctx.beginPath();
    ctx.moveTo(fx, floorLineY);
    ctx.lineTo(fx, y + height);
    ctx.stroke();

    // Specular edge bevel beside every flagstone joint
    ctx.fillStyle = 'rgba(245, 224, 184, 0.08)';
    ctx.fillRect(fx + 1, floorLineY + 2, 1.2, slabH - 4);
  }
  ctx.fillStyle = '#090807';
  ctx.fillRect(0, y + height - 2, width, 2);

  // 10. Selected floor crisp gilded brass framing with corner flourishes
  if (isSelected) {
    ctx.strokeStyle = 'rgba(245, 199, 104, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, y + 1, width - 2, height - 2);

    ctx.fillStyle = '#F5C768';
    const b = 9;
    ctx.fillRect(1, y + 1, b, 2.5);
    ctx.fillRect(1, y + 1, 2.5, b);
    ctx.fillRect(width - b - 1, y + 1, b, 2.5);
    ctx.fillRect(width - 3.5, y + 1, 2.5, b);
    ctx.fillRect(1, y + height - 3.5, b, 2.5);
    ctx.fillRect(width - b - 1, y + height - 3.5, b, 2.5);
  }

  // 11. Engraved floor title, crew/loot micro-stats, unique biome trait & active synergy banner
  // On Floor 1, offset title to the right of the descent shaft so descending heroes never overlap it
  ctx.save();
  const titleX =
    biome.depthIndex === 0
      ? Math.round(corridorLeft + corridorWidth * 0.07) + 42
      : 18;
  ctx.font = '700 11px "Cinzel", Georgia, serif';
  ctx.textAlign = 'left';
  const titleText = `F${biome.depthIndex + 1} · ${biome.name}`;
  ctx.fillStyle = 'rgba(10, 8, 7, 0.8)';
  ctx.fillText(titleText, titleX + 1, y + 18);
  ctx.fillStyle = isSelected ? '#F5C768' : '#CFC4B2';
  ctx.fillText(titleText, titleX, y + 17);

  const titleWidth = ctx.measureText(titleText).width;
  const gpText = `${formatNumber(biome.goldMultiplier)}x GP${staffCount > 0 ? ` · ${staffCount} Crew` : ''}`;
  ctx.fillStyle = 'rgba(176, 167, 152, 0.92)';
  ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(gpText, titleX + titleWidth + 10, y + 16.5);

  const gpWidth = ctx.measureText(gpText).width;
  const traitX = titleX + titleWidth + 10 + gpWidth + 10;
  if (traitX < width - 170) {
    ctx.fillStyle = biome.trait.accentColor;
    ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`· ${biome.trait.name} (${biome.trait.summary})`, traitX, y + 16.5);
  }

  const activeSynergies = getActiveFloorSynergies(floorState);
  if (activeSynergies.length > 0) {
    const labels = activeSynergies.map((s) => s.name).join(' · ');
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
    ctx.fillText(`✦ ${labels}`, width - 17, y + 17);
    ctx.fillStyle = '#F5C768';
    ctx.fillText(`✦ ${labels}`, width - 18, y + 16);
  }
  ctx.restore();
}
