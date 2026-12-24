import type { ActiveHero } from '../../types/characters';
import type { FloorGeometry } from '../../elements/floors/renderFloor';
import { drawFlameTongues, drawFrostCrystals } from './renderHero';

export function renderBoss(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  geom: FloorGeometry,
  time: number,
  showHud = true
): void {
  const x = geom.corridorLeft + boss.x * geom.corridorWidth;
  const dropY = boss.dropY ?? 0;
  const isVespera = boss.bossDefId === 'vespera';
  const isStunned = boss.stunTimer > 0;
  const hoverOffset = isVespera ? 5.5 + Math.sin(time * 4.2) * 3.2 : 0;
  const bob =
    dropY > 0 || isStunned
      ? 0
      : isVespera
        ? hoverOffset
        : Math.abs(Math.sin(boss.walkPhase)) * 3.6;
  const footY = geom.floorLineY - dropY;

  ctx.save();
  ctx.translate(x, footY - bob);

  const isEnraged = boss.hp < boss.maxHp * 0.35;
  const shadowScale = Math.max(0.45, 1 - dropY / 160);

  // Rotating arcane/royal ground rune ring anchored beneath feet
  const pulse = (26 + Math.sin(time * (isEnraged ? 9.5 : 4.8)) * 3.2) * shadowScale;
  const ringColor = isEnraged
    ? 'rgba(239, 68, 68, 0.9)'
    : isVespera
      ? 'rgba(192, 132, 252, 0.78)'
      : boss.bossDefId === 'warlord_kragg'
        ? 'rgba(249, 115, 22, 0.78)'
        : boss.bossDefId === 'grand_paladin_solon'
          ? 'rgba(251, 113, 133, 0.82)'
          : 'rgba(245, 199, 104, 0.68)';

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = isEnraged ? 2.4 : 1.7;
  ctx.beginPath();
  ctx.ellipse(0, bob + dropY, pulse, 7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner spinning rune dashes on floor
  ctx.save();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = -time * 24;
  ctx.beginPath();
  ctx.ellipse(0, bob + dropY, pulse * 0.74, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Dramatic volumetric champion aura
  const aura = ctx.createRadialGradient(0, -28, 6, 0, -28, pulse + 26);
  aura.addColorStop(
    0,
    isEnraged
      ? 'rgba(239, 68, 68, 0.48)'
      : isVespera
        ? 'rgba(168, 85, 247, 0.38)'
        : boss.bossDefId === 'warlord_kragg'
          ? 'rgba(249, 115, 22, 0.36)'
          : boss.bossDefId === 'grand_paladin_solon'
            ? 'rgba(251, 113, 133, 0.4)'
            : 'rgba(245, 199, 104, 0.38)'
  );
  aura.addColorStop(0.55, 'rgba(217, 74, 56, 0.14)');
  aura.addColorStop(1, 'rgba(217, 74, 56, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -28, pulse + 26, 0, Math.PI * 2);
  ctx.fill();

  // Draw the Aegis as a soft curved barrier behind the boss instead of a filled polygon over it.
  if (boss.shieldHp && boss.shieldHp > 0) {
    const shieldPulse = 0.5 + Math.sin(time * 7) * 0.12;
    ctx.save();
    const domeGrad = ctx.createRadialGradient(0, -35, 12, 0, -35, 52);
    domeGrad.addColorStop(0, 'rgba(56, 189, 248, 0.01)');
    domeGrad.addColorStop(0.72, `rgba(56, 189, 248, ${(shieldPulse * 0.12).toFixed(2)})`);
    domeGrad.addColorStop(1, 'rgba(56, 189, 248, 0.01)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.ellipse(0, -35, 29, 47, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(56, 189, 248, ${(shieldPulse * 0.8).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -35, 29, 47, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Enraged rising ember sparks
  if (isEnraged) {
    for (let e = 0; e < 5; e++) {
      const ep = (time * 1.9 + e * 0.73) % 1;
      const ex = Math.sin(e * 4.1 + time * 3) * 18;
      const ey = -4 - ep * 52;
      ctx.fillStyle = `rgba(252, 165, 165, ${(1 - ep) * 0.9})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8 * (1 - ep * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Warlord Surge blazing speed streaks behind boss
  if (boss.bossSurgeTimer && boss.bossSurgeTimer > 0) {
    ctx.save();
    for (let s = 0; s < 4; s++) {
      const sy = -10 - s * 11;
      const len = 18 + Math.sin(time * 22 + s) * 7;
      ctx.strokeStyle = s % 2 === 0 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(249, 115, 22, 0.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-boss.direction * 14, sy);
      ctx.lineTo(-boss.direction * (14 + len), sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Boss special ability wind-up telegraph ring (1.6s clear warning before firing)
  if (boss.bossTelegraphTimer && boss.bossTelegraphTimer > 0 && boss.bossTelegraphType) {
    const progress = Math.max(0, Math.min(1, 1 - boss.bossTelegraphTimer / 1.6));
    const telegraphColor =
      boss.bossTelegraphType === 'aegis_shield'
        ? '#FDE047'
        : boss.bossTelegraphType === 'vanguard_summon'
          ? '#C084FC'
          : '#FB7185';
    const outerR = 46 - progress * 20;
    ctx.save();
    ctx.strokeStyle = telegraphColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -time * 36;
    ctx.beginPath();
    ctx.arc(0, -28, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Solid charge arc around boss
    ctx.strokeStyle = telegraphColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, -28, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
    ctx.restore();
  }

  // Heavy ground contact shadow
  ctx.fillStyle = `rgba(0, 0, 0, ${(0.58 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(0, bob + dropY, 21 * shadowScale, 5.8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(boss.direction, 1);

  if (boss.hitFlash > 0) {
    ctx.rotate(-0.08);
  }

  const flash = boss.hitFlash > 0;
  const stride = isStunned ? 0 : Math.sin(boss.walkPhase) * 5.6;
  const capeWave = Math.sin(time * 5.8) * 4.2;

  switch (boss.bossDefId) {
    case 'vespera':
      drawVespera(ctx, boss, flash, capeWave, time);
      break;
    case 'warlord_kragg':
      drawWarlordKragg(ctx, boss, flash, stride, capeWave, time);
      break;
    case 'inquisitor_aurelius':
      drawInquisitorAurelius(ctx, boss, flash, stride, capeWave, time);
      break;
    case 'grand_paladin_solon':
      drawGrandPaladinSolon(ctx, boss, flash, stride, capeWave, time);
      break;
    case 'sir_alistair':
    default:
      drawSirAlistair(ctx, boss, flash, stride, capeWave, time);
      break;
  }

  // Elemental overlays on bosses
  if (boss.chillTimer > 0 && !flash) {
    drawFrostCrystals(ctx, 1.45);
  }
  if (boss.burnTimer > 0 && !flash) {
    drawFlameTongues(ctx, time, 1.45);
  }

  ctx.restore();

  // Shredded armor ring
  if (boss.shredTimer > 0) {
    ctx.strokeStyle = '#F87171';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -28, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Orbiting stun stars
  if (isStunned) {
    for (let s = 0; s < 4; s++) {
      const a = time * 6 + (s * Math.PI) / 2;
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 14, -58 + Math.sin(a) * 3.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (showHud && dropY < 26) {
    // Gilded Boss HP Bar, Aegis Shield Bar, Segments & Name safely framed inside corridor bounds
    const hpRatio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    const hasShield = Boolean(boss.shieldHp && boss.shieldHp > 0 && boss.maxShieldHp && boss.maxShieldHp > 0);
    const shieldRatio = hasShield
      ? Math.max(0, Math.min(1, (boss.shieldHp ?? 0) / (boss.maxShieldHp ?? 1)))
      : 0;
    const barW = 82;
    const minLocalY = 22 - (footY - bob);
    const barY = Math.max(-74, minLocalY);
    ctx.fillStyle = 'rgba(12, 10, 9, 0.94)';
    ctx.fillRect(-barW / 2 - 2, barY - 2, barW + 4, hasShield ? 14.5 : 10.5);
    ctx.strokeStyle = hasShield ? '#38BDF8' : isEnraged ? '#F87171' : '#E5A93B';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-barW / 2 - 2, barY - 2, barW + 4, hasShield ? 14.5 : 10.5);

    const barGrad = ctx.createLinearGradient(-barW / 2, barY, barW / 2, barY);
    if (isEnraged) {
      barGrad.addColorStop(0, '#DC2626');
      barGrad.addColorStop(1, '#F87171');
    } else {
      barGrad.addColorStop(0, '#B91C1C');
      barGrad.addColorStop(1, '#EF4444');
    }
    ctx.fillStyle = barGrad;
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, 6.5);

    // Shield bar directly beneath HP bar
    if (hasShield) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-barW / 2, barY + 7.5, barW * shieldRatio, 3.2);
    }

    // 4-segment boss health notches
    ctx.fillStyle = 'rgba(12, 10, 9, 0.58)';
    for (let s = 1; s < 4; s++) {
      ctx.fillRect(-barW / 2 + (barW * s) / 4, barY, 1.2, 6.5);
    }

    ctx.font = '700 10.5px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.92)';
    ctx.strokeText(boss.name, 0, barY - 6);
    ctx.fillStyle = '#F5C768';
    ctx.fillText(boss.name, 0, barY - 6);
  }

  ctx.restore();
}

/**
 * 1. Sir Alistair — The Gilded Paladin
 * Royal gold-and-ivory plate, ermine-trimmed crimson mantle, winged crowned greathelm,
 * kite crest shield, and blazing rune greatsword.
 */
function drawSirAlistair(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  flash: boolean,
  stride: number,
  capeWave: number,
  time: number
): void {
  // Billowing crimson royal cape with gold border
  ctx.fillStyle = flash ? '#FFFFFF' : '#7F1D1D';
  ctx.beginPath();
  ctx.moveTo(-6, -39);
  ctx.quadraticCurveTo(-20, -22, -29, -5 + capeWave);
  ctx.lineTo(-5, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#E5A93B';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Armored greaves & gold sabatons
  drawBossLegs(ctx, flash, stride, '#334155', '#E5A93B');

  // Etched golden-ivory breastplate
  const plateGrad = ctx.createLinearGradient(-11, -40, 11, -13);
  plateGrad.addColorStop(0, flash ? '#FFFFFF' : '#FEF9C3');
  plateGrad.addColorStop(0.45, flash ? '#FFFFFF' : '#E5A93B');
  plateGrad.addColorStop(1, flash ? '#FFFFFF' : '#78350F');
  ctx.fillStyle = boss.chillTimer > 0 && !flash ? '#7DD3FC' : plateGrad;
  ctx.beginPath();
  ctx.roundRect(-11, -40, 22, 26.5, 4.5);
  ctx.fill();
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (!flash) {
    // Ivory surcoat cross & ruby chest jewel
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(-3, -38, 6, 23);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(-10, -25, 20, 3);
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, -31, 2.8, 0, Math.PI * 2);
    ctx.fill();
    // Ermine fur collar
    ctx.fillStyle = '#F5F5F4';
    ctx.beginPath();
    ctx.roundRect(-12, -42, 24, 5, 2.5);
    ctx.fill();
  }

  // Layered gilded pauldrons
  ctx.fillStyle = flash ? '#FFFFFF' : '#F5C768';
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-10.5, -36, 6, 0, Math.PI * 2);
  ctx.arc(10.5, -36, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Visored champion helm + sweeping crimson plume + royal crown
  ctx.fillStyle = flash ? '#FFFFFF' : '#F1F5F9';
  ctx.beginPath();
  ctx.arc(0, -47, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  if (!flash) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0.5, -48.5, 7, 2.5);
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(3.2, -48, 2.4, 1.4);

    // Sweeping crimson crest plume
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(-2, -54);
    ctx.quadraticCurveTo(-16, -61 + capeWave * 0.5, -21, -44 + capeWave * 0.6);
    ctx.lineTo(-8, -47);
    ctx.closePath();
    ctx.fill();

    // Jeweled Golden Crown
    ctx.fillStyle = '#F5C768';
    ctx.beginPath();
    ctx.moveTo(-8, -52);
    ctx.lineTo(-5.5, -60.5);
    ctx.lineTo(-1.5, -55);
    ctx.lineTo(0, -62);
    ctx.lineTo(1.5, -55);
    ctx.lineTo(5.5, -60.5);
    ctx.lineTo(8, -52);
    ctx.closePath();
    ctx.fill();
  }

  // Radiant Rune Greatsword (pulses softly)
  ctx.save();
  ctx.translate(10, -23);
  ctx.rotate(Math.sin(time * 3.5) * 0.05);
  ctx.shadowColor = '#F5C768';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#FEF9C3';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(22, -26);
  ctx.lineTo(25, -24);
  ctx.lineTo(3, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Ornate crossguard & heraldic shield
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(7, -26);
  ctx.lineTo(15, -19);
  ctx.stroke();

  // Gilded Paladin Shield
  ctx.fillStyle = flash ? '#FFFFFF' : '#7F1D1D';
  ctx.strokeStyle = '#F5C768';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(4, -30);
  ctx.lineTo(14.5, -30);
  ctx.lineTo(14.5, -19);
  ctx.lineTo(9.2, -13);
  ctx.lineTo(4, -19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!flash) {
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(8.4, -27.5, 1.8, 11);
    ctx.fillRect(6, -24, 6.5, 1.8);
  }
}

/**
 * 2. Archmage Vespera — The Ash-Witch
 * Levitating gothic witch-queen in tattered violet-ember robes, horned obsidian circlet,
 * orbiting eldritch embers, and a crackling amethyst-crystal staff.
 */
function drawVespera(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  flash: boolean,
  capeWave: number,
  time: number
): void {
  // Floating tattered shadow-violet cloak tendrils
  ctx.fillStyle = flash ? '#FFFFFF' : '#2E1065';
  ctx.beginPath();
  ctx.moveTo(-6, -38);
  ctx.quadraticCurveTo(-22, -20, -28, -2 + capeWave);
  ctx.lineTo(-16, -6 - capeWave * 0.4);
  ctx.lineTo(-20, 1 + capeWave * 0.5);
  ctx.lineTo(-5, -5);
  ctx.closePath();
  ctx.fill();

  // Flowing hourglass ash-witch robe (no heavy legs; hovers gracefully)
  const robeGrad = ctx.createLinearGradient(-10, -40, 10, -2);
  robeGrad.addColorStop(0, flash ? '#FFFFFF' : '#581C87');
  robeGrad.addColorStop(0.55, flash ? '#FFFFFF' : '#3B0764');
  robeGrad.addColorStop(1, flash ? '#FFFFFF' : '#1E1B4B');
  ctx.fillStyle = boss.chillTimer > 0 && !flash ? '#38BDF8' : robeGrad;
  ctx.beginPath();
  ctx.moveTo(-7.5, -39);
  ctx.quadraticCurveTo(-12, -20, -14, -2 + Math.sin(time * 5) * 2);
  ctx.lineTo(0, -5);
  ctx.lineTo(12, -2 - Math.sin(time * 5) * 2);
  ctx.quadraticCurveTo(10, -20, 7.5, -39);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (!flash) {
    // Glowing rune corset & ember hem sparks
    ctx.fillStyle = '#C084FC';
    ctx.fillRect(-1.8, -36, 3.6, 26);
    ctx.fillStyle = '#F5D0FE';
    ctx.beginPath();
    ctx.arc(0, -32, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // High spiked gothic collar
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.moveTo(-11, -39);
    ctx.lineTo(-14, -50);
    ctx.lineTo(-5, -42);
    ctx.lineTo(5, -42);
    ctx.lineTo(13, -49);
    ctx.lineTo(10, -39);
    ctx.closePath();
    ctx.fill();
  }

  // Pale shadowed face + glowing magenta-violet eyes
  ctx.fillStyle = flash ? '#FFFFFF' : '#E9D5FF';
  ctx.beginPath();
  ctx.arc(0, -46.5, 7.2, 0, Math.PI * 2);
  ctx.fill();

  if (!flash) {
    // Swept dark witch hair
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(-1, -47, 7.8, Math.PI * 0.72, Math.PI * 2.05);
    ctx.fill();
    // Piercing arcane eyes
    ctx.fillStyle = '#E879F9';
    ctx.fillRect(1.5, -47.8, 3.4, 2);
    // Horned obsidian witch-crown + tilted witch hat silhouette
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.moveTo(-13, -51);
    ctx.lineTo(13, -51);
    ctx.lineTo(-2, -67);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Curved obsidian crescent horns
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -55, 8.5, Math.PI * 0.12, Math.PI * 0.88, true);
    ctx.stroke();
  }

  // Orbiting ash-flame arcane crystals
  if (!flash) {
    for (let i = 0; i < 3; i++) {
      const a = time * 3.4 + (i * Math.PI * 2) / 3;
      const ox = Math.cos(a) * 18;
      const oy = -31 + Math.sin(a) * 7;
      ctx.fillStyle = i === 0 ? '#FB923C' : '#E879F9';
      ctx.beginPath();
      ctx.moveTo(ox, oy - 4);
      ctx.lineTo(ox + 2.8, oy);
      ctx.lineTo(ox, oy + 4);
      ctx.lineTo(ox - 2.8, oy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Towering Gnarled Ash-Witch Staff
  ctx.strokeStyle = '#3F3F46';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, -3);
  ctx.lineTo(17, -45);
  ctx.stroke();

  // Crescent staff head & crackling amethyst orb
  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(17.5, -49, 6.5, 0.4, Math.PI * 1.4);
  ctx.stroke();

  const orbPulse = 9 + Math.sin(time * 8) * 2;
  const orb = ctx.createRadialGradient(17.5, -49, 1, 17.5, -49, orbPulse);
  orb.addColorStop(0, '#FFFFFF');
  orb.addColorStop(0.35, '#E879F9');
  orb.addColorStop(0.7, 'rgba(147, 51, 234, 0.5)');
  orb.addColorStop(1, 'rgba(147, 51, 234, 0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(17.5, -49, orbPulse, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 3. Warlord Kragg — Ironbreaker Champion
 * Hulking juggernaut in molten-cracked forged obsidian iron, spiked bull-horned helm,
 * massive jagged pauldrons, and a colossal fiery two-handed Ironbreaker Warhammer.
 */
function drawWarlordKragg(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  flash: boolean,
  stride: number,
  capeWave: number,
  time: number
): void {
  // Tattered scorched war cloak
  ctx.fillStyle = flash ? '#FFFFFF' : '#451A03';
  ctx.beginPath();
  ctx.moveTo(-9, -40);
  ctx.quadraticCurveTo(-22, -23, -27, -5 + capeWave * 0.7);
  ctx.lineTo(-7, -8);
  ctx.closePath();
  ctx.fill();

  // Heavy stomping iron greaves
  drawBossLegs(ctx, flash, stride, '#1C1917', '#F97316');

  // Broad hulking dark-iron torso with glowing molten furnace seams
  const ironGrad = ctx.createLinearGradient(-14, -42, 14, -12);
  ironGrad.addColorStop(0, flash ? '#FFFFFF' : '#57534E');
  ironGrad.addColorStop(0.5, flash ? '#FFFFFF' : '#292524');
  ironGrad.addColorStop(1, flash ? '#FFFFFF' : '#0C0A09');
  ctx.fillStyle = boss.chillTimer > 0 && !flash ? '#7DD3FC' : ironGrad;
  ctx.beginPath();
  ctx.roundRect(-14, -42, 28, 29, 5);
  ctx.fill();
  ctx.strokeStyle = '#0C0A09';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (!flash) {
    // Glowing molten magma chest core & belt buckle
    const glowAlpha = 0.65 + Math.sin(time * 6) * 0.25;
    ctx.strokeStyle = `rgba(249, 115, 22, ${glowAlpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -36);
    ctx.lineTo(0, -28);
    ctx.lineTo(8, -36);
    ctx.moveTo(0, -28);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, -29, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enormous spiked iron shoulder pauldrons
  for (const sx of [-13.5, 13.5]) {
    ctx.fillStyle = flash ? '#FFFFFF' : '#44403C';
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx, -37.5, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Shoulder spike
    ctx.fillStyle = '#E7E5E4';
    ctx.beginPath();
    ctx.moveTo(sx - 2.5, -43);
    ctx.lineTo(sx + (sx < 0 ? -5 : 5), -50);
    ctx.lineTo(sx + 2.5, -43);
    ctx.closePath();
    ctx.fill();
  }

  // Spiked horned juggernaut iron helm
  ctx.fillStyle = flash ? '#FFFFFF' : '#292524';
  ctx.beginPath();
  ctx.roundRect(-8.5, -55, 17, 15, 4);
  ctx.fill();
  ctx.strokeStyle = '#78716C';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (!flash) {
    // Glowing furnace eyes inside visor grate
    ctx.fillStyle = '#F97316';
    ctx.fillRect(1, -49, 6, 2.4);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(2.5, -48.6, 3.5, 1.4);

    // Massive curved bull horns
    ctx.strokeStyle = '#D6D3D1';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5, -51);
    ctx.quadraticCurveTo(-16, -54, -14, -64);
    ctx.moveTo(7.5, -51);
    ctx.quadraticCurveTo(16, -54, 14, -64);
    ctx.stroke();
  }

  // Colossal Fiery Ironbreaker Warhammer
  ctx.save();
  ctx.translate(12, -26);
  ctx.rotate(Math.sin(time * 3) * 0.08);
  // Thick steel haft
  ctx.strokeStyle = '#57534E';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-3, 18);
  ctx.lineTo(14, -22);
  ctx.stroke();
  // Massive forged warhammer head with molten glowing edge
  ctx.save();
  ctx.translate(14, -22);
  ctx.rotate(0.4);
  ctx.shadowColor = '#F97316';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#292524';
  ctx.strokeStyle = '#F97316';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-10, -7, 20, 14, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FDBA74';
  ctx.fillRect(-8, -2, 16, 4);
  ctx.restore();
  ctx.restore();
}

/**
 * 4. High Inquisitor Aurelius — Sunblade Zealot
 * Austere golden-obsidian zealot plate, blazing rotating 8-ray solar halo behind mitre helm,
 * and dual burning Sunblades.
 */
function drawInquisitorAurelius(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  flash: boolean,
  stride: number,
  capeWave: number,
  time: number
): void {
  // Blazing rotating solar halo behind shoulders/helm
  if (!flash) {
    ctx.save();
    ctx.translate(-1, -46);
    ctx.rotate(time * 1.1);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const outer = i % 2 === 0 ? 23 : 19;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sunlit ochre-and-gold zealot cloak
  ctx.fillStyle = flash ? '#FFFFFF' : '#713F12';
  ctx.beginPath();
  ctx.moveTo(-6, -39);
  ctx.quadraticCurveTo(-20, -22, -26, -4 + capeWave);
  ctx.lineTo(-4, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Back Sunblade held angled low behind
  ctx.save();
  ctx.shadowColor = '#FDE047';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-7, -23);
  ctx.lineTo(-24, -12);
  ctx.stroke();
  ctx.restore();

  drawBossLegs(ctx, flash, stride, '#292524', '#FDE047');

  // Sculpted obsidian-and-gold inquisitor cuirass
  const plateGrad = ctx.createLinearGradient(-10, -40, 10, -13);
  plateGrad.addColorStop(0, flash ? '#FFFFFF' : '#FEF08A');
  plateGrad.addColorStop(0.5, flash ? '#FFFFFF' : '#CA8A04');
  plateGrad.addColorStop(1, flash ? '#FFFFFF' : '#422006');
  ctx.fillStyle = boss.chillTimer > 0 && !flash ? '#7DD3FC' : plateGrad;
  ctx.beginPath();
  ctx.roundRect(-10.5, -40, 21, 26.5, 4);
  ctx.fill();
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (!flash) {
    // Tall sun-tabard stripe
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(-3, -39, 6, 26);
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.arc(0, -30, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Angular golden shoulder wing-guards
  ctx.fillStyle = flash ? '#FFFFFF' : '#FACC15';
  ctx.beginPath();
  ctx.moveTo(-14, -34);
  ctx.lineTo(-10, -43);
  ctx.lineTo(-5, -36);
  ctx.closePath();
  ctx.moveTo(14, -34);
  ctx.lineTo(10, -43);
  ctx.lineTo(5, -36);
  ctx.closePath();
  ctx.fill();

  // Tall Inquisitor Mitre-Helm with glowing burning eyes
  ctx.fillStyle = flash ? '#FFFFFF' : '#FDE047';
  ctx.beginPath();
  ctx.moveTo(-7.5, -42);
  ctx.lineTo(-8, -51);
  ctx.lineTo(0, -62);
  ctx.lineTo(8, -51);
  ctx.lineTo(7.5, -42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#713F12';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (!flash) {
    ctx.fillStyle = '#1C1917';
    ctx.fillRect(0.5, -49.5, 6.5, 3);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(2.5, -48.8, 3, 1.6);
  }

  // Forward blazing Sunblade greatsword
  ctx.save();
  ctx.shadowColor = '#FDE047';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9, -22);
  ctx.lineTo(31, -42);
  ctx.stroke();
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * 5. Grand Paladin Solon — Vault Conqueror
 * Apex boss: rose-gold & obsidian imperial armor, unfurled ethereal crimson-gold wings,
 * sovereign horned-crown helm, towering conqueror shield, and crackling Ruby-Gold Relic Blade.
 */
function drawGrandPaladinSolon(
  ctx: CanvasRenderingContext2D,
  boss: ActiveHero,
  flash: boolean,
  stride: number,
  capeWave: number,
  time: number
): void {
  // Unfurled ethereal rose-gold & crimson conqueror wings
  if (!flash) {
    const wingFlap = Math.sin(time * 4.5) * 3.5;
    const wingGrad = ctx.createLinearGradient(-34, -56, -4, -22);
    wingGrad.addColorStop(0, 'rgba(251, 113, 133, 0.85)');
    wingGrad.addColorStop(0.6, 'rgba(245, 199, 104, 0.65)');
    wingGrad.addColorStop(1, 'rgba(251, 113, 133, 0.15)');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-5, -36);
    ctx.quadraticCurveTo(-24, -62 + wingFlap, -37, -46 + wingFlap);
    ctx.quadraticCurveTo(-26, -40, -32, -30 + wingFlap * 0.7);
    ctx.quadraticCurveTo(-20, -28, -24, -18 + wingFlap * 0.4);
    ctx.lineTo(-6, -24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Imperial burgundy velvet cape
  ctx.fillStyle = flash ? '#FFFFFF' : '#4C0519';
  ctx.beginPath();
  ctx.moveTo(-7, -40);
  ctx.quadraticCurveTo(-21, -22, -29, -4 + capeWave);
  ctx.lineTo(-5, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#FB7185';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawBossLegs(ctx, flash, stride, '#3F1D2B', '#F5C768');

  // Apex Rose-Gold & Obsidian Imperial Cuirass
  const apexGrad = ctx.createLinearGradient(-12, -41, 12, -13);
  apexGrad.addColorStop(0, flash ? '#FFFFFF' : '#FFE4E6');
  apexGrad.addColorStop(0.45, flash ? '#FFFFFF' : '#FB7185');
  apexGrad.addColorStop(1, flash ? '#FFFFFF' : '#881337');
  ctx.fillStyle = boss.chillTimer > 0 && !flash ? '#7DD3FC' : apexGrad;
  ctx.beginPath();
  ctx.roundRect(-12, -41, 24, 27.5, 5);
  ctx.fill();
  ctx.strokeStyle = '#F5C768';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (!flash) {
    // Imperial gold sternum filigree & glowing ruby heart
    ctx.fillStyle = '#F5C768';
    ctx.fillRect(-2.5, -39, 5, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -31, 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornate gilded lion-crest pauldrons
  ctx.fillStyle = flash ? '#FFFFFF' : '#F5C768';
  ctx.strokeStyle = '#881337';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-11.5, -37, 6.8, 0, Math.PI * 2);
  ctx.arc(11.5, -37, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sovereign Crowned Helm with glowing crimson-gold eyes
  ctx.fillStyle = flash ? '#FFFFFF' : '#F4F4F5';
  ctx.beginPath();
  ctx.arc(0, -48, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F5C768';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  if (!flash) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0.5, -49.5, 7.2, 2.8);
    ctx.fillStyle = '#FB7185';
    ctx.fillRect(2.5, -48.9, 3.6, 1.5);

    // Grand 5-point Imperial Crown + radiant halo crest
    ctx.fillStyle = '#F5C768';
    ctx.beginPath();
    ctx.moveTo(-9, -53);
    ctx.lineTo(-7, -63);
    ctx.lineTo(-3, -57);
    ctx.lineTo(0, -65.5);
    ctx.lineTo(3, -57);
    ctx.lineTo(7, -63);
    ctx.lineTo(9, -53);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(0, -56.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crackling Ruby-Gold Relic Greatsword
  ctx.save();
  ctx.shadowColor = '#FB7185';
  ctx.shadowBlur = 15;
  ctx.fillStyle = '#FFF1F2';
  ctx.beginPath();
  ctx.moveTo(9, -22);
  ctx.lineTo(31, -48);
  ctx.lineTo(34, -45);
  ctx.lineTo(13, -18.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#F5C768';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Towering Imperial Conqueror Shield
  ctx.fillStyle = flash ? '#FFFFFF' : '#4C0519';
  ctx.strokeStyle = '#F5C768';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(5, -31);
  ctx.lineTo(16, -31);
  ctx.lineTo(16, -18);
  ctx.lineTo(10.5, -11);
  ctx.lineTo(5, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!flash) {
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(10.5, -22.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBossLegs(
  ctx: CanvasRenderingContext2D,
  flash: boolean,
  stride: number,
  legColor: string,
  trimColor: string
): void {
  ctx.strokeStyle = flash ? '#FFFFFF' : legColor;
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4.5, -14);
  ctx.lineTo(-4.5 + stride, -2);
  ctx.moveTo(4.5, -14);
  ctx.lineTo(4.5 - stride, -2);
  ctx.stroke();

  if (!flash) {
    // Gilded armored sabatons + knee guards
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.ellipse(-3 + stride, -1.5, 4.2, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6 - stride, -1.5, 4.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
