import type { ActiveHero, GoblinWorkerVisual } from '../types/characters';
import type { FallenHero } from '../types/game';
import type { BossChestDrop, FloorState, LootCoin, TrapRuntimeState } from '../types/elements';
import { TRAP_CATALOG, TRAP_SLOT_POSITIONS } from '../elements/traps/trapData';
import type { FloorGeometry } from '../elements/floors/renderFloor';
import { renderHero } from '../characters/heroes/renderHero';
import { renderBoss } from '../characters/heroes/renderBoss';
import { renderGoblin } from '../characters/goblins/renderGoblin';
import { GOBLIN_ROLES } from '../characters/goblins/goblinData';

/**
 * Presentation layer on top of the hand-drawn character renderers:
 * bigger, more readable sprites, team-coloured light pools, a spawn pop-in,
 * a death fall-and-fade, and an ink outline applied to the whole layer.
 */

export const GOBLIN_SCALE = 1.42;
export const HERO_SCALE = 1.3;
export const BOSS_SCALE = 1.16;

/** Draw fn inside a uniform scale anchored at the character's feet. */
function withFootScale(
  ctx: CanvasRenderingContext2D,
  footX: number,
  footY: number,
  scale: number,
  draw: () => void
): void {
  ctx.save();
  ctx.translate(footX, footY);
  ctx.scale(scale, scale);
  ctx.translate(-footX, -footY);
  draw();
  ctx.restore();
}

/** Soft glow on the floor under a character (drawn with additive blending). */
function drawLightPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(x, y);
  ctx.scale(1, 0.32);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return '245, 199, 104';
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

/** Floor-level team lighting, drawn on the main canvas beneath the character layer. */
export function drawGoblinGround(
  ctx: CanvasRenderingContext2D,
  worker: GoblinWorkerVisual,
  geom: FloorGeometry,
  time: number
): void {
  const x = geom.corridorLeft + worker.x * geom.corridorWidth;
  const role = GOBLIN_ROLES[worker.role];
  const pulse = 0.2 + Math.sin(time * 3 + worker.x * 20) * 0.04;
  drawLightPool(ctx, x, geom.floorLineY, 30, hexToRgb(role.hatColor ?? '#84CC16'), pulse);
  drawLightPool(ctx, x, geom.floorLineY, 18, '132, 204, 22', 0.16);
}

export function drawHeroGround(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  geom: FloorGeometry,
  time: number
): void {
  const dropY = hero.dropY ?? 0;
  if (dropY > 40) return;
  const fade = 1 - dropY / 40;
  const x = geom.corridorLeft + hero.x * geom.corridorWidth;

  // Kicked-up dust trailing behind marching feet
  if (dropY === 0 && hero.stunTimer <= 0) {
    const step = Math.abs(Math.sin(hero.walkPhase));
    const puffs = hero.isBoss ? 3 : 2;
    ctx.save();
    for (let i = 0; i < puffs; i++) {
      const age = (hero.walkPhase * 0.5 + i / puffs) % 1;
      const px = x - hero.direction * (8 + age * 16) * (hero.isBoss ? 1.4 : 1);
      const py = geom.floorLineY - 2 - age * 5;
      ctx.globalAlpha = (1 - age) * 0.22 * (0.6 + step * 0.4);
      ctx.fillStyle = '#C8B9A0';
      ctx.beginPath();
      ctx.arc(px, py, 1.6 + age * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (hero.isBoss) {
    const enraged = hero.hp < hero.maxHp * 0.35;
    const pulse = (enraged ? 0.42 : 0.3) + Math.sin(time * (enraged ? 9 : 4)) * 0.06;
    drawLightPool(ctx, x, geom.floorLineY, 62, enraged ? '239, 68, 68' : '245, 158, 11', pulse * fade);
  } else if (hero.isCaravan) {
    drawLightPool(ctx, x, geom.floorLineY, 46, '253, 224, 71', 0.34 * fade);
  } else {
    const rgb = hero.chillTimer > 0
      ? '125, 211, 252'
      : hero.burnTimer > 0
        ? '251, 146, 60'
        : hero.isElite
          ? '245, 199, 104'
          : '220, 38, 38';
    drawLightPool(ctx, x, geom.floorLineY, hero.isElite ? 40 : 32, rgb, (hero.isElite ? 0.24 : 0.16) * fade);
  }
}

/** Characters on the (outlined) character layer. */
export function drawGoblinSprite(
  ctx: CanvasRenderingContext2D,
  worker: GoblinWorkerVisual,
  geom: FloorGeometry
): void {
  const x = geom.corridorLeft + worker.x * geom.corridorWidth;
  withFootScale(ctx, x, geom.floorLineY, GOBLIN_SCALE, () => renderGoblin(ctx, worker, geom));
}

export function drawHeroSprite(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  geom: FloorGeometry,
  time: number
): void {
  const x = geom.corridorLeft + hero.x * geom.corridorWidth;
  const baseScale = hero.isBoss ? BOSS_SCALE : HERO_SCALE;

  // Landing squash: a quick squash-and-stretch right after touching down from a drop
  const dropY = hero.dropY ?? 0;
  let sx = 1;
  let sy = 1;
  if (dropY > 0) {
    sx = 0.92;
    sy = 1.08; // stretched while falling
  }
  // Hit squash: brief compression when struck
  if (hero.hitFlash > 0.35) {
    const k = (hero.hitFlash - 0.35) * 0.18;
    sx *= 1 + k;
    sy *= 1 - k;
  }

  ctx.save();
  ctx.translate(x, geom.floorLineY);
  ctx.scale(baseScale * sx, baseScale * sy);
  ctx.translate(-x, -geom.floorLineY);
  if (hero.isBoss) renderBoss(ctx, hero, geom, time);
  else renderHero(ctx, hero, geom, time);
  ctx.restore();
}

export const FALLEN_DURATION = 0.65;

/** Defeated heroes tip over, flash white, sink and fade instead of vanishing. */
export function drawFallenHero(
  ctx: CanvasRenderingContext2D,
  fallen: FallenHero,
  geom: FloorGeometry,
  time: number
): void {
  const hero = fallen.hero;
  const t = Math.min(1, fallen.age / FALLEN_DURATION);
  const x = geom.corridorLeft + hero.x * geom.corridorWidth;
  const footY = geom.floorLineY;
  const scale = hero.isBoss ? BOSS_SCALE : HERO_SCALE;
  const ease = 1 - Math.pow(1 - t, 3);

  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - t * t);
  ctx.translate(x, footY + ease * 4);
  // Topple backwards (away from walking direction)
  ctx.rotate(-hero.direction * ease * 1.35);
  ctx.scale(scale * (1 - ease * 0.15), scale * (1 - ease * 0.25));
  ctx.translate(-x, -footY);
  const ghost: ActiveHero = {
    ...hero,
    hitFlash: t < 0.3 ? 1 : 0,
    walkPhase: hero.walkPhase,
    stunTimer: 1, // freeze limbs
    chillTimer: 0,
    burnTimer: 0,
    shredTimer: 0,
    dropY: 0,
  };
  if (hero.isBoss) renderBoss(ctx, ghost, geom, time, false);
  else renderHero(ctx, ghost, geom, time, false);
  ctx.restore();

  // Rising soul wisp
  if (t > 0.15) {
    const wt = (t - 0.15) / 0.85;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - wt) * 0.7;
    const wy = footY - 20 - wt * 46;
    const g = ctx.createRadialGradient(x, wy, 0, x, wy, hero.isBoss ? 20 : 12);
    g.addColorStop(0, 'rgba(254, 243, 199, 0.9)');
    g.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, wy, hero.isBoss ? 20 : 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** CSS filter that gives every sprite on the character layer a crisp ink outline + drop shadow. */
export function characterLayerFilter(dpr: number): string {
  const o = (1.1 * dpr).toFixed(2);
  const s = (2.5 * dpr).toFixed(2);
  return `drop-shadow(0 0 ${o}px rgba(8,6,4,0.95)) drop-shadow(0 ${s}px ${s}px rgba(0,0,0,0.45))`;
}

/** Additive light from traps: a flash when they fire and a slow breathing glow while ready. */
export function drawTrapLights(
  ctx: CanvasRenderingContext2D,
  floors: FloorState[],
  trapRuntimes: Record<string, TrapRuntimeState>,
  geoms: FloorGeometry[],
  time: number
): void {
  for (const floor of floors) {
    const geom = geoms[floor.depthIndex];
    if (!geom) continue;
    for (const slot of floor.trapSlots) {
      if (!slot.trapId) continue;
      const def = TRAP_CATALOG[slot.trapId];
      const tr = trapRuntimes[`${floor.depthIndex}-${slot.slotIndex}`];
      const x = geom.corridorLeft + geom.corridorWidth * TRAP_SLOT_POSITIONS[slot.slotIndex];
      const rgb = hexToRgb(def.accentColor);
      const fire = tr ? tr.fireAnim : 0;
      const ready = !tr || tr.cooldownRemaining <= 0;
      const breathe = ready ? 0.1 + Math.sin(time * 3.2 + slot.slotIndex) * 0.04 : 0.04;
      drawLightPool(ctx, x, geom.floorLineY - 2, 44 + fire * 30, rgb, breathe + fire * 0.55);
      if (fire > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = 16 + fire * 22;
        const g = ctx.createRadialGradient(x, geom.floorLineY - 14, 0, x, geom.floorLineY - 14, r);
        g.addColorStop(0, `rgba(${rgb}, ${(fire * 0.55).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, geom.floorLineY - 14, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/** Golden glow under loose coins and unopened boss chests so loot pops off the stone. */
export function drawLootLights(
  ctx: CanvasRenderingContext2D,
  coins: LootCoin[],
  chests: BossChestDrop[],
  geoms: FloorGeometry[],
  time: number
): void {
  for (const coin of coins) {
    const geom = geoms[coin.floorIndex];
    if (!geom || coin.collected) continue;
    const x = geom.corridorLeft + coin.x * geom.corridorWidth;
    const fadeOut = coin.age > 5 ? Math.max(0, (6.5 - coin.age) / 1.5) : 1;
    drawLightPool(ctx, x, geom.floorLineY, coin.tier === 'royal' ? 22 : 14, '253, 224, 71', 0.22 * fadeOut);
  }
  for (const chest of chests) {
    const geom = geoms[chest.floorIndex];
    if (!geom) continue;
    const x = geom.corridorLeft + chest.x * geom.corridorWidth;
    const pulse = 0.34 + Math.sin(time * 4) * 0.1;
    drawLightPool(ctx, x, geom.floorLineY, 56, '192, 132, 252', pulse);
    drawLightPool(ctx, x, geom.floorLineY, 26, '253, 224, 71', pulse * 0.7);
  }
}
