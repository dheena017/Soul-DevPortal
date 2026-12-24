import type { ActiveHero } from '../../types/characters';
import type { FloorGeometry } from '../../elements/floors/renderFloor';

export function renderHero(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  geom: FloorGeometry,
  time = 0,
  showHud = true
): void {
  const x = geom.corridorLeft + hero.x * geom.corridorWidth;
  const dropY = hero.dropY ?? 0;
  const isStunned = hero.stunTimer > 0;
  const bob = dropY > 0 || isStunned ? 0 : Math.abs(Math.sin(hero.walkPhase)) * 3.4;
  const footY = geom.floorLineY - dropY;

  ctx.save();
  ctx.translate(x, footY - bob);

  // Soft ground contact shadow anchored to floorLineY (shrinks & fades while dropping from top)
  const shadowScale = Math.max(0.35, 1 - dropY / 160);
  const shadowAlpha = Math.max(0.14, 0.48 * shadowScale);
  ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(0, bob + dropY, 13.5 * shadowScale, 4.2 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden Caravan radiant gold aura & shimmering ground ring
  if (hero.isCaravan && dropY < 24) {
    const carPulse = 17 + Math.sin(time * 7) * 1.8;
    const carAura = ctx.createRadialGradient(0, -18, 2, 0, -18, 26);
    carAura.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    carAura.addColorStop(0.65, 'rgba(245, 158, 11, 0.16)');
    carAura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = carAura;
    ctx.beginPath();
    ctx.arc(0, -18, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, bob + dropY, carPulse, 5.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Sparkling coins orbiting caravan feet
    ctx.fillStyle = '#FEF08A';
    for (let i = 0; i < 6; i++) {
      const a = time * 3.2 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * carPulse, bob + dropY + Math.sin(a) * 5.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hero.isElite && dropY < 24) {
    const elitePulse = 15.5 + Math.sin(time * 5) * 1.2;
    const aura = ctx.createRadialGradient(0, -18, 2, 0, -18, 22);
    aura.addColorStop(0, 'rgba(245, 199, 104, 0.24)');
    aura.addColorStop(1, 'rgba(245, 199, 104, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -18, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(245, 199, 104, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, bob + dropY, elitePulse, 5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4 rotating corner ticks around elite ring
    ctx.fillStyle = '#FEF08A';
    for (let i = 0; i < 4; i++) {
      const a = time * 1.8 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * elitePulse, bob + dropY + Math.sin(a) * 5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Elemental floor ring for chilled or burning heroes
  if (hero.chillTimer > 0 && dropY < 24) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, bob + dropY, 14.5, 4.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hero.burnTimer > 0 && dropY < 24) {
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, bob + dropY, 14.5, 4.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cleric healing aura pulse when ready to heal allies
  if (hero.archetypeId === 'cleric' && hero.healCooldown < 0.7 && dropY < 10) {
    const healRing = 18 + (0.7 - hero.healCooldown) * 18;
    ctx.strokeStyle = `rgba(253, 224, 71, ${(hero.healCooldown / 0.7) * 0.65})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, bob + dropY, healRing, healRing * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.scale(hero.direction, 1);

  // Subtle recoil tilt when hit or hunched sprint for rogue
  const recoilTilt = hero.hitFlash > 0 ? -0.14 : hero.archetypeId === 'rogue' ? 0.11 : 0;
  if (recoilTilt !== 0) {
    ctx.rotate(recoilTilt);
  }

  const flash = hero.hitFlash > 0;
  const stride = isStunned ? 0 : Math.sin(hero.walkPhase) * 4.8;
  const armSwing = isStunned ? 0 : Math.sin(hero.walkPhase) * 0.16;
  const capeSway = Math.sin(time * 4.6 + hero.walkPhase * 0.4) * 3.0;

  // 1. Back flowing cloak / tattered rogue scarf (or bulging Golden Caravan treasure chest pack)
  if (hero.isCaravan) {
    drawCaravanTreasurePack(ctx, flash, time);
  } else {
    drawHeroCloak(ctx, hero, flash, capeSway);
  }

  // 2. Back arm (for dual-wielding rogue)
  if (hero.archetypeId === 'rogue') {
    ctx.save();
    ctx.translate(-3, -18);
    ctx.rotate(-0.35 - armSwing);
    ctx.strokeStyle = flash ? '#FFFFFF' : '#1F2937';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-6, 5);
    ctx.stroke();
    // Reverse-grip backhand dagger
    ctx.strokeStyle = flash ? '#FFFFFF' : '#CBD5E1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, 5);
    ctx.lineTo(-14, 2);
    ctx.stroke();
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-9, 3.8);
    ctx.lineTo(-14, 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Articulated legs with kneepads & boots (skipped beneath full mage robe, replaced by hem boots)
  drawHeroLegs(ctx, hero, flash, stride);

  // 4. Sculpted torso / armor / tabard / robe
  drawHeroTorso(ctx, hero, flash);

  // 5. Head, face details, and class headgear
  drawHeroHead(ctx, hero, flash, capeSway, time);

  // 6. Foreground arm, shield, and detailed class weapon
  drawHeroArmAndWeapon(ctx, hero, flash, armSwing, time);

  // 7. On-body elemental overlays (frost crystals / burning flames)
  if (hero.chillTimer > 0 && !flash) {
    drawFrostCrystals(ctx, 1);
  }
  if (hero.burnTimer > 0 && !flash) {
    drawFlameTongues(ctx, time, 1);
  }

  ctx.restore();

  // Shredded armor dashed warning ring + cracked shield icon glow
  if (hero.shredTimer > 0) {
    ctx.strokeStyle = '#F87171';
    ctx.setLineDash([3, 2.5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -19, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Orbiting stun stars above helm
  if (isStunned) {
    const starY = hero.archetypeId === 'mage' ? -46 : -40;
    for (let s = 0; s < 3; s++) {
      const a = time * 6.5 + (s * Math.PI * 2) / 3;
      const sx = Math.cos(a) * 10;
      const sy = starY + Math.sin(a) * 3;
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (showHud) {
    // Framed HP bar + live numeric HP label
    const hpRatio = Math.max(0, Math.min(1, hero.hp / hero.maxHp));
    const barW = hero.isCaravan ? 48 : hero.isElite ? 44 : 35;
    const barH = hero.isCaravan || hero.isElite ? 5.5 : 4.5;
    const barY = hero.archetypeId === 'mage' ? -54 : -48;

    ctx.fillStyle = 'rgba(12, 10, 9, 0.92)';
    ctx.fillRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2);

    if (hero.isCaravan || hero.isElite) {
      ctx.strokeStyle = hero.isCaravan ? '#FDE047' : '#F5C768';
      ctx.lineWidth = hero.isCaravan ? 1.4 : 1.1;
      ctx.strokeRect(-barW / 2 - 1.5, barY - 1.5, barW + 3, barH + 3);
    }

    ctx.fillStyle = hero.isCaravan
      ? '#FDE047'
      : hpRatio > 0.45
        ? hero.isElite
          ? '#F5C768'
          : '#2EA06B'
        : hpRatio > 0.22
          ? '#E5A93B'
          : '#D94A38';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, barH);

    // Subtle HP bar segment notches for high-health wave heroes
    if (hero.maxHp >= 200) {
      const segments = hero.maxHp >= 1500 ? 4 : 3;
      ctx.fillStyle = 'rgba(12, 10, 9, 0.6)';
      for (let s = 1; s < segments; s++) {
        const sx = -barW / 2 + (barW * s) / segments;
        ctx.fillRect(sx, barY, 1, barH);
      }
    }

  }

  ctx.restore();
}

function drawCaravanTreasurePack(
  ctx: CanvasRenderingContext2D,
  flash: boolean,
  time: number
): void {
  // Oversized gilded treasure chest backpack overflowing with coins
  ctx.save();
  ctx.fillStyle = flash ? '#FFFFFF' : '#78350F';
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-18, -32, 14, 17, 3);
  ctx.fill();
  ctx.stroke();

  if (!flash) {
    // Brass straps
    ctx.fillStyle = '#E5A93B';
    ctx.fillRect(-18, -26, 14, 2.2);
    ctx.fillRect(-12, -32, 2.4, 17);

    // Overflowing gold mound + twinkling gems on top of pack
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(-14, -33, 3.2, 0, Math.PI * 2);
    ctx.arc(-9.5, -34, 3.6, 0, Math.PI * 2);
    ctx.arc(-6, -32.5, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling ruby + diamond glint
    const glint = 0.7 + Math.sin(time * 9) * 0.3;
    ctx.fillStyle = `rgba(255, 255, 255, ${glint.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-10, -35.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(-13.5, -33.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeroCloak(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  flash: boolean,
  capeSway: number
): void {
  if (hero.archetypeId === 'rogue') {
    // Split twin shadow-scarf ribbons streaming behind
    ctx.fillStyle = flash ? '#FFFFFF' : '#1E2924';
    ctx.beginPath();
    ctx.moveTo(-2, -26);
    ctx.quadraticCurveTo(-12, -23 + capeSway * 0.5, -19, -15 + capeSway);
    ctx.lineTo(-14, -13 + capeSway * 0.8);
    ctx.quadraticCurveTo(-8, -19, -2, -22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = flash ? '#FFFFFF' : '#14532D';
    ctx.beginPath();
    ctx.moveTo(-3, -24);
    ctx.quadraticCurveTo(-11, -17 + capeSway * 0.4, -16, -9 + capeSway * 1.1);
    ctx.lineTo(-10, -10 + capeSway * 0.7);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Layered medieval cloak with dark fold + optional trim
  ctx.fillStyle = flash ? '#FFFFFF' : hero.cloakColor;
  ctx.beginPath();
  ctx.moveTo(-4, -25);
  ctx.quadraticCurveTo(-13, -15 + capeSway * 0.4, -17, -4 + capeSway);
  ctx.lineTo(-4, -6);
  ctx.closePath();
  ctx.fill();

  if (!flash) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.moveTo(-4, -25);
    ctx.quadraticCurveTo(-10, -15 + capeSway * 0.3, -11, -5 + capeSway * 0.7);
    ctx.lineTo(-4, -6);
    ctx.closePath();
    ctx.fill();

    if (hero.archetypeId === 'knight' || hero.archetypeId === 'cleric' || hero.isElite) {
      ctx.strokeStyle = '#E5A93B';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-17, -4 + capeSway);
      ctx.lineTo(-4, -6);
      ctx.stroke();
    }
  }
}

function drawHeroLegs(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  flash: boolean,
  stride: number
): void {
  const isArmored = hero.archetypeId === 'knight' || hero.archetypeId === 'cleric';
  const legColor = flash ? '#FFFFFF' : isArmored ? '#475569' : '#292524';
  const bootColor = flash ? '#FFFFFF' : isArmored ? '#94A3B8' : '#451A03';

  // Back leg
  ctx.strokeStyle = legColor;
  ctx.lineWidth = isArmored ? 3.8 : 3.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -11);
  ctx.lineTo(-2 - stride * 0.4, -5.5);
  ctx.lineTo(-2 - stride, -1.5);
  ctx.stroke();

  // Back boot toe
  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.ellipse(-0.8 - stride, -1.2, 2.8, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front leg
  ctx.strokeStyle = legColor;
  ctx.lineWidth = isArmored ? 3.8 : 3.1;
  ctx.beginPath();
  ctx.moveTo(2, -11);
  ctx.lineTo(2 + stride * 0.45, -5.5);
  ctx.lineTo(2 + stride, -1.5);
  ctx.stroke();

  // Front boot toe
  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.ellipse(3.3 + stride, -1.2, 3, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeroTorso(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  flash: boolean
): void {
  if (hero.archetypeId === 'mage') {
    // Layered midnight-violet arch-robe with glowing rune sash
    const robeGrad = ctx.createLinearGradient(-7, -25, 7, -3);
    robeGrad.addColorStop(0, flash ? '#FFFFFF' : '#6D28D9');
    robeGrad.addColorStop(0.55, flash ? '#FFFFFF' : '#4C1D95');
    robeGrad.addColorStop(1, flash ? '#FFFFFF' : '#2E1065');
    ctx.fillStyle = hero.chillTimer > 0 && !flash ? '#38BDF8' : robeGrad;
    ctx.beginPath();
    ctx.moveTo(-5.5, -25);
    ctx.lineTo(-9, -3);
    ctx.lineTo(9, -3);
    ctx.lineTo(5.5, -25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 12, 24, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!flash) {
      // Gold embroidered stole & hem trim
      ctx.fillStyle = '#E5A93B';
      ctx.fillRect(-1.5, -24, 3, 20.5);
      ctx.fillRect(-8.5, -5, 17, 1.8);
      // Glowing arcane glyph dots on stole
      ctx.fillStyle = '#E9D5FF';
      ctx.fillRect(-0.7, -21, 1.4, 2);
      ctx.fillRect(-0.7, -16, 1.4, 2);
      ctx.fillRect(-0.7, -11, 1.4, 2);
      // Mantle collar
      ctx.fillStyle = '#3B0764';
      ctx.beginPath();
      ctx.roundRect(-7, -26, 14, 5, 2.5);
      ctx.fill();
    }
    return;
  }

  if (hero.archetypeId === 'knight') {
    // Broad sculpted steel breastplate + crimson waist tassets
    const plateGrad = ctx.createLinearGradient(-8, -26, 8, -10);
    plateGrad.addColorStop(0, flash ? '#FFFFFF' : '#F1F5F9');
    plateGrad.addColorStop(0.45, flash ? '#FFFFFF' : '#94A3B8');
    plateGrad.addColorStop(1, flash ? '#FFFFFF' : '#475569');
    ctx.fillStyle = hero.chillTimer > 0 && !flash ? '#7DD3FC' : plateGrad;
    ctx.beginPath();
    ctx.roundRect(-7.8, -26, 15.6, 16.5, 3.5);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (!flash) {
      // Crimson surcoat strip & gold buckle
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(-2.5, -25, 5, 15);
      ctx.fillStyle = '#F5C768';
      ctx.fillRect(-7.5, -14, 15, 2.4);
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(-1.5, -14.4, 3, 3.2);
      // Steel shoulder pauldrons
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(-7.2, -23.5, 4.2, 0, Math.PI * 2);
      ctx.arc(6.8, -23.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    return;
  }

  if (hero.archetypeId === 'cleric') {
    // Ivory & gilded battle vestment with golden sun-cross
    ctx.fillStyle = flash ? '#FFFFFF' : hero.chillTimer > 0 ? '#7DD3FC' : '#FEF3C7';
    ctx.beginPath();
    ctx.roundRect(-7, -25.5, 14, 17, 3.5);
    ctx.fill();
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!flash) {
      // Gold vestment cross & mantle
      ctx.fillStyle = '#D97706';
      ctx.fillRect(-1.6, -24, 3.2, 14);
      ctx.fillRect(-5.2, -20.5, 10.4, 2.8);
      // Gilded pauldrons
      ctx.fillStyle = '#F5C768';
      ctx.beginPath();
      ctx.arc(-6.5, -23.5, 3.6, 0, Math.PI * 2);
      ctx.arc(6.5, -23.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (hero.archetypeId === 'rogue') {
    // Fitted charcoal leather jerkin + diagonal knife bandolier
    ctx.fillStyle = flash ? '#FFFFFF' : hero.chillTimer > 0 ? '#7DD3FC' : '#1F2937';
    ctx.beginPath();
    ctx.roundRect(-6, -24.5, 12, 15, 3);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!flash) {
      // Emerald trim & leather diagonal bandolier
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5, -23.5);
      ctx.lineTo(5, -13);
      ctx.stroke();
      // Glinting throwing knives on belt
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(-6, -13.5, 12, 2);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-2, -19, 2.5, 1.2);
      ctx.fillRect(1, -16.5, 2.5, 1.2);
    }
    return;
  }

  // Guild Squire: chainmail hauberk + cobalt guild tabard
  const mailGrad = ctx.createLinearGradient(-6.5, -25, 6.5, -10);
  mailGrad.addColorStop(0, flash ? '#FFFFFF' : '#CBD5E1');
  mailGrad.addColorStop(1, flash ? '#FFFFFF' : '#64748B');
  ctx.fillStyle = hero.chillTimer > 0 && !flash ? '#7DD3FC' : mailGrad;
  ctx.beginPath();
  ctx.roundRect(-6.8, -25, 13.6, 15.5, 3.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (!flash) {
    // Cobalt guild tabard + leather belt + brass buckle
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(-3.8, -24, 7.6, 14);
    ctx.fillStyle = '#451A03';
    ctx.fillRect(-6.8, -14, 13.6, 2.6);
    ctx.fillStyle = '#F5C768';
    ctx.fillRect(-1.4, -14.4, 2.8, 3.3);
    // Small iron shoulder guard
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(-6, -23, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeroHead(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  flash: boolean,
  capeSway: number,
  time: number
): void {
  // Base head
  ctx.fillStyle = flash ? '#FFFFFF' : '#ECCBB0';
  ctx.beginPath();
  ctx.arc(0, -30.5, 5.6, 0, Math.PI * 2);
  ctx.fill();

  if (hero.archetypeId === 'mage') {
    // Shadowed arcane face + glowing violet eyes + silver beard
    if (!flash) {
      ctx.fillStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.arc(0.5, -30.5, 5.1, 0, Math.PI * 2);
      ctx.fill();
      // Glowing arcane eyes
      ctx.fillStyle = '#C084FC';
      ctx.fillRect(1.5, -31.5, 2.1, 1.5);
      // Flowing wizard beard
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(-2, -27.5);
      ctx.lineTo(4.5, -27.5);
      ctx.lineTo(1.5, -21);
      ctx.closePath();
      ctx.fill();
    }
    // Wide-brimmed pointed wizard hat
    ctx.fillStyle = flash ? '#FFFFFF' : '#3B0764';
    ctx.beginPath();
    ctx.ellipse(0, -33.2, 11, 2.6, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7.5, -33.5);
    ctx.quadraticCurveTo(-2, -41, -3.5, -49);
    ctx.quadraticCurveTo(3, -43, 7, -33.5);
    ctx.closePath();
    ctx.fill();
    if (!flash) {
      ctx.fillStyle = '#E5A93B';
      ctx.fillRect(-6.5, -35.2, 13, 2.1);
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(1, -35.8, 3, 3.2);
    }
  } else if (hero.archetypeId === 'rogue') {
    // Shadow hood + half-mask + piercing glowing emerald eye
    ctx.fillStyle = flash ? '#FFFFFF' : '#1E2924';
    ctx.beginPath();
    ctx.arc(-0.5, -31, 6.5, Math.PI * 0.78, Math.PI * 2.18);
    ctx.fill();
    // Lower face mask
    ctx.fillStyle = flash ? '#FFFFFF' : '#111827';
    ctx.beginPath();
    ctx.roundRect(-4.5, -29.8, 10, 4.8, 2);
    ctx.fill();
    if (!flash) {
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(2, -32.2, 2.5, 1.6);
      // Hood peak tail
      ctx.fillStyle = '#1E2924';
      ctx.beginPath();
      ctx.moveTo(-5, -35);
      ctx.lineTo(-10, -32);
      ctx.lineTo(-5, -29);
      ctx.closePath();
      ctx.fill();
    }
  } else if (hero.archetypeId === 'knight') {
    // Polished steel greathelm with T-visor & dramatic crimson plume
    const helmGrad = ctx.createLinearGradient(-6, -37, 6, -25);
    helmGrad.addColorStop(0, flash ? '#FFFFFF' : '#F8FAFC');
    helmGrad.addColorStop(0.5, flash ? '#FFFFFF' : '#CBD5E1');
    helmGrad.addColorStop(1, flash ? '#FFFFFF' : '#64748B');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.roundRect(-6.4, -37.2, 12.8, 12.2, 3.2);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!flash) {
      // Gold helm cross trim
      ctx.fillStyle = '#E5A93B';
      ctx.fillRect(2.6, -36.5, 1.8, 11);
      // Dark T-visor slit
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0.2, -32.4, 6, 2);
      ctx.fillRect(2.7, -32.4, 1.6, 5.2);
      // Sweeping crimson horsehair plume
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(-0.5, -37.2);
      ctx.quadraticCurveTo(-9, -45 + capeSway * 0.4, -12.5, -34 + capeSway * 0.6);
      ctx.quadraticCurveTo(-7, -35, -3, -36.2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (hero.archetypeId === 'cleric') {
    // Rotating golden sun halo behind head
    if (!flash) {
      ctx.save();
      ctx.translate(-1, -33.5);
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let r = 0; r < 6; r++) {
        const a = (r * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5);
        ctx.lineTo(Math.cos(a) * 10.5, Math.sin(a) * 10.5);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Gilded hood & serene eye
    ctx.fillStyle = flash ? '#FFFFFF' : '#B45309';
    ctx.beginPath();
    ctx.arc(-0.4, -31.2, 6.4, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    if (!flash) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-0.4, -31.2, 6.2, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#1C1917';
      ctx.fillRect(2, -31.2, 1.8, 1.5);
    }
  } else {
    // Squire iron sallet cap with brow brim, determined eye, & cobalt crest
    ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
    ctx.beginPath();
    ctx.arc(0, -31.5, 6.2, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.fillStyle = flash ? '#FFFFFF' : '#CBD5E1';
    ctx.fillRect(-6.5, -32.2, 13.5, 1.8);
    if (!flash) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(2.1, -30.2, 1.7, 1.5);
      // Fluttering cobalt crest feather
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.moveTo(-1, -37.2);
      ctx.quadraticCurveTo(-5, -42 + capeSway * 0.3, -8, -36 + capeSway * 0.4);
      ctx.lineTo(-2, -35.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Veteran Elite golden crown chevron above helm
  if (hero.isElite && !flash) {
    const cy = hero.archetypeId === 'mage' ? -49 : -40.5;
    ctx.fillStyle = '#F5C768';
    ctx.beginPath();
    ctx.moveTo(-4, cy);
    ctx.lineTo(-2.5, cy - 4.5);
    ctx.lineTo(0, cy - 1.5);
    ctx.lineTo(2.5, cy - 4.5);
    ctx.lineTo(4, cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHeroArmAndWeapon(
  ctx: CanvasRenderingContext2D,
  hero: ActiveHero,
  flash: boolean,
  armSwing: number,
  time: number
): void {
  ctx.save();
  ctx.translate(4, -19);
  ctx.rotate(armSwing);

  if (hero.weapon === 'staff') {
    // Gnarled hardwood staff + floating crystalline orb + orbiting mana wisps
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 17);
    ctx.lineTo(7, -15);
    ctx.stroke();

    // Brass cradle prongs
    ctx.strokeStyle = '#E5A93B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(7.2, -16, 4.2, 0.25, Math.PI - 0.25);
    ctx.stroke();

    // Pulsing arcane crystal orb
    const orbPulse = 6.5 + Math.sin(time * 7) * 1.4;
    const orb = ctx.createRadialGradient(7.2, -18.5, 1, 7.2, -18.5, orbPulse + 3);
    orb.addColorStop(0, '#FFFFFF');
    orb.addColorStop(0.4, '#C084FC');
    orb.addColorStop(0.75, 'rgba(147, 51, 234, 0.5)');
    orb.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(7.2, -18.5, orbPulse + 3, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting mana mote
    const mx = 7.2 + Math.cos(time * 5.5) * 6;
    const my = -18.5 + Math.sin(time * 5.5) * 3.5;
    ctx.fillStyle = '#F5D0FE';
    ctx.beginPath();
    ctx.arc(mx, my, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (hero.weapon === 'halberd') {
    // Tall poleaxe with crimson tassel + heavy riveted tower shield
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(6, 16);
    ctx.lineTo(10, -19);
    ctx.stroke();

    // Halberd axe crescent & spear spike
    ctx.fillStyle = flash ? '#FFFFFF' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(9.5, -18);
    ctx.lineTo(18.5, -14.5);
    ctx.quadraticCurveTo(16, -9, 10, -8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // Top spear point
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(8.8, -18);
    ctx.lineTo(10.5, -24.5);
    ctx.lineTo(11.5, -18);
    ctx.closePath();
    ctx.fill();
    // Crimson tassel
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(8.5, -8.5, 2.5, 4);

    // Riveted steel tower shield with crimson chevron
    ctx.fillStyle = flash ? '#FFFFFF' : '#475569';
    ctx.strokeStyle = '#E5A93B';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-1, -4, 7.5, 16, 2);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(1.5, -1, 2.5, 10);
    }
  } else if (hero.weapon === 'mace') {
    // Gilded sun-flanged holy war mace
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(1, 3);
    ctx.lineTo(10, -8);
    ctx.stroke();

    // Radiant mace head glow
    const glow = ctx.createRadialGradient(11.5, -9.5, 1, 11.5, -9.5, 8);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.7)');
    glow.addColorStop(1, 'rgba(245, 199, 104, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(11.5, -9.5, 8, 0, Math.PI * 2);
    ctx.fill();

    // Flanged gold star head
    ctx.fillStyle = '#F5C768';
    ctx.beginPath();
    ctx.arc(11.5, -9.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(11.5 - Math.cos(a) * 5.2, -9.5 - Math.sin(a) * 5.2);
      ctx.lineTo(11.5 + Math.cos(a) * 5.2, -9.5 + Math.sin(a) * 5.2);
      ctx.stroke();
    }
  } else if (hero.weapon === 'dagger') {
    // Curved poison-glinting forehand rogue dagger
    ctx.fillStyle = flash ? '#FFFFFF' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(9, 1, 14, -4);
    ctx.quadraticCurveTo(8, -2, 3, -1);
    ctx.closePath();
    ctx.fill();
    // Venom edge highlight
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, 0.5);
    ctx.lineTo(13.5, -3.5);
    ctx.stroke();
  } else {
    // Squire kite shield + gleaming steel arming sword with crossguard
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 3);
    ctx.lineTo(14.5, -10);
    ctx.stroke();
    // Sword fuller highlight
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(5, 2);
    ctx.lineTo(13.5, -8.5);
    ctx.stroke();
    // Brass crossguard & pommel
    ctx.strokeStyle = '#E5A93B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2.5, 0.5);
    ctx.lineTo(7, 4.2);
    ctx.stroke();

    // Heater kite shield with cobalt face & silver cross
    ctx.fillStyle = flash ? '#FFFFFF' : '#2563EB';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1, -3);
    ctx.lineTo(6.5, -3);
    ctx.lineTo(6.5, 5);
    ctx.lineTo(2.8, 9.5);
    ctx.lineTo(-1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(2.1, -1.5, 1.4, 9);
      ctx.fillRect(0.2, 1.5, 5.2, 1.4);
    }
  }

  ctx.restore();
}

export function drawFrostCrystals(ctx: CanvasRenderingContext2D, scale: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 0.9;
  const spikes = [
    [-7 * scale, -6 * scale, -11 * scale, -12 * scale, -4 * scale, -10 * scale],
    [6 * scale, -5 * scale, 11 * scale, -10 * scale, 4 * scale, -9 * scale],
    [-6 * scale, -23 * scale, -10 * scale, -29 * scale, -3 * scale, -25 * scale],
  ];
  for (const [x1, y1, x2, y2, x3, y3] of spikes) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFlameTongues(
  ctx: CanvasRenderingContext2D,
  time: number,
  scale: number
): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = time * 11 + i * 2.1;
    const fx = (-5 + i * 5) * scale;
    const fy = (-14 - (i % 2) * 8) * scale;
    const h = (8 + Math.sin(phase) * 3.5) * scale;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
    ctx.beginPath();
    ctx.moveTo(fx - 2.6 * scale, fy);
    ctx.quadraticCurveTo(fx + Math.cos(phase) * 2.5, fy - h * 0.6, fx, fy - h);
    ctx.quadraticCurveTo(fx - Math.cos(phase) * 2, fy - h * 0.5, fx + 2.6 * scale, fy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.beginPath();
    ctx.arc(fx, fy - h * 0.25, 1.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
