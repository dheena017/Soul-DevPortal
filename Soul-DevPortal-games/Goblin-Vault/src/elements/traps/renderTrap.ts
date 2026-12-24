import type { TrapRuntimeState, TrapSlotState } from '../../types/elements';
import { TRAP_CATALOG, TRAP_SLOT_POSITIONS } from './trapData';
import type { FloorGeometry } from '../floors/renderFloor';

function drawFourPointGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.quadraticCurveTo(x, y, x, y + radius);
  ctx.quadraticCurveTo(x, y, x - radius, y);
  ctx.quadraticCurveTo(x, y, x, y - radius);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderFloorTraps(
  ctx: CanvasRenderingContext2D,
  floorIndex: number,
  slots: TrapSlotState[],
  runtimes: Record<string, TrapRuntimeState>,
  geom: FloorGeometry,
  time: number,
  selectedSlotIndex: number | null = null
): void {
  const { corridorLeft, corridorWidth, floorLineY, y } = geom;

  for (const slot of slots) {
    const cx = corridorLeft + corridorWidth * TRAP_SLOT_POSITIONS[slot.slotIndex];
    const key = `${floorIndex}-${slot.slotIndex}`;
    const runtime = runtimes[key];
    const isSlotSelected = selectedSlotIndex === slot.slotIndex;

    if (!slot.trapId) {
      // Recessed forged-iron socket with subtle grate lines & corner bolts
      ctx.save();
      const socketW = 58;
      const socketH = 13;
      const sx = cx - socketW / 2;
      const sy = floorLineY - socketH;

      const pitGrad = ctx.createLinearGradient(0, sy, 0, floorLineY);
      pitGrad.addColorStop(
        0,
        isSlotSelected
          ? 'rgba(229, 169, 59, 0.14)'
          : 'rgba(18, 15, 13, 0.72)'
      );
      pitGrad.addColorStop(1, 'rgba(8, 6, 5, 0.85)');

      ctx.fillStyle = pitGrad;
      ctx.beginPath();
      ctx.roundRect(sx, sy, socketW, socketH, [4, 4, 0, 0]);
      ctx.fill();

      // Subtle iron grate bars inside empty socket
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.16)';
      ctx.lineWidth = 1;
      for (let gx = sx + 10; gx < sx + socketW - 6; gx += 10) {
        ctx.beginPath();
        ctx.moveTo(gx, sy + 2);
        ctx.lineTo(gx, floorLineY - 1);
        ctx.stroke();
      }

      // Socket perimeter frame
      ctx.strokeStyle = isSlotSelected
        ? 'rgba(229, 169, 59, 0.7)'
        : 'rgba(229, 169, 59, 0.32)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.setLineDash([]);

      // Corner rivets
      ctx.fillStyle = 'rgba(168, 159, 145, 0.45)';
      for (const rx of [sx + 4, sx + socketW - 4]) {
        ctx.beginPath();
        ctx.arc(rx, sy + 4, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      continue;
    }

    const def = TRAP_CATALOG[slot.trapId];
    const fire = runtime ? runtime.fireAnim : 0;
    const readyRatio =
      runtime && runtime.maxCooldown > 0
        ? Math.max(0, Math.min(1, 1 - runtime.cooldownRemaining / runtime.maxCooldown))
        : 1;

    // Visual upgrade tier: 0 = Forged Iron (Lv.1-4), 1 = Gilded Brass (Lv.5-9), 2 = Runic Masterwork (Lv.10+)
    const tier = slot.level >= 10 ? 2 : slot.level >= 5 ? 1 : 0;
    const trimColor = tier === 2 ? '#F5C768' : tier === 1 ? '#D97706' : '#64748B';
    const trimHighlight = tier === 2 ? '#FEF08A' : tier === 1 ? '#FCD34D' : '#94A3B8';

    // Show exact trigger-range coverage band when hovering or selecting this trap slot
    if (isSlotSelected) {
      const rangePx = Math.max(26, def.range * corridorWidth);
      const rxLeft = Math.max(corridorLeft, cx - rangePx);
      const rxRight = Math.min(corridorLeft + corridorWidth, cx + rangePx);
      ctx.save();
      const rangeGrad = ctx.createLinearGradient(0, floorLineY - 50, 0, floorLineY);
      rangeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      rangeGrad.addColorStop(1, def.accentColor);
      ctx.fillStyle = rangeGrad;
      ctx.globalAlpha = 0.09;
      ctx.fillRect(rxLeft, floorLineY - 50, rxRight - rxLeft, 50);

      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(rxLeft, floorLineY - 50);
      ctx.lineTo(rxLeft, floorLineY);
      ctx.moveTo(rxRight, floorLineY - 50);
      ctx.lineTo(rxRight, floorLineY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground coverage bar highlight
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = def.accentColor;
      ctx.fillRect(rxLeft, floorLineY - 2, rxRight - rxLeft, 2.2);
      ctx.restore();
    }

    // Subtle masterwork ground rune glow for Lv.10+ traps
    if (tier === 2) {
      ctx.save();
      const auraPulse = 0.22 + 0.1 * Math.sin(time * 4 + slot.slotIndex);
      const aura = ctx.createRadialGradient(cx, floorLineY - 4, 2, cx, floorLineY - 4, 30);
      aura.addColorStop(0, `rgba(245, 199, 104, ${auraPulse})`);
      aura.addColorStop(0.6, `rgba(192, 132, 252, ${auraPulse * 0.55})`);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(cx, floorLineY - 3, 30, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    switch (slot.trapId) {
      case 'spike_pit': {
        // Recessed dark pit cavity under grate
        ctx.fillStyle = '#09090B';
        ctx.fillRect(cx - 28, floorLineY - 6, 56, 6);

        // Forged metallic housing plate with beveled edge
        const baseGrad = ctx.createLinearGradient(cx - 29, floorLineY - 7, cx - 29, floorLineY);
        baseGrad.addColorStop(0, tier >= 1 ? '#57534E' : '#334155');
        baseGrad.addColorStop(1, '#0F172A');
        ctx.fillStyle = baseGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 29, floorLineY - 7, 58, 7, [2, 2, 0, 0]);
        ctx.fill();

        // Top metallic lip + tier trim
        ctx.fillStyle = trimColor;
        ctx.fillRect(cx - 28, floorLineY - 6.5, 56, 1.8);
        ctx.fillStyle = trimHighlight;
        ctx.fillRect(cx - 27, floorLineY - 6.5, 54, 0.7);

        // Corner housing rivets
        ctx.fillStyle = '#E2E8F0';
        for (const rx of [cx - 25, cx + 25]) {
          ctx.beginPath();
          ctx.arc(rx, floorLineY - 3, 1.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Gleaming double-beveled barbed steel spikes erupting upward
        const spikeH = 8 + Math.sin(fire * Math.PI) * 30;
        for (let i = -2; i <= 2; i++) {
          const sx = cx + i * 10.5;
          const h = spikeH * (i % 2 === 0 ? 1 : 0.84);
          const tipY = floorLineY - 5 - h;

          // Dark spike socket hole
          ctx.fillStyle = '#020617';
          ctx.fillRect(sx - 4.5, floorLineY - 5.5, 9, 2.2);

          // Left specular metallic face
          const leftGrad = ctx.createLinearGradient(sx, tipY, sx, floorLineY - 5);
          leftGrad.addColorStop(0, fire > 0.2 ? '#FFFFFF' : tier === 2 ? '#FEF08A' : '#F1F5F9');
          leftGrad.addColorStop(0.45, tier === 2 ? '#E5A93B' : '#CBD5E1');
          leftGrad.addColorStop(1, '#64748B');
          ctx.fillStyle = leftGrad;
          ctx.beginPath();
          ctx.moveTo(sx - 4.2, floorLineY - 5);
          ctx.lineTo(sx - 2.6, floorLineY - 5 - h * 0.48);
          ctx.lineTo(sx, tipY);
          ctx.lineTo(sx, floorLineY - 5);
          ctx.closePath();
          ctx.fill();

          // Right shaded metallic face
          ctx.fillStyle = fire > 0.2 ? '#94A3B8' : tier === 2 ? '#92400E' : '#475569';
          ctx.beginPath();
          ctx.moveTo(sx, tipY);
          ctx.lineTo(sx + 2.6, floorLineY - 5 - h * 0.48);
          ctx.lineTo(sx + 4.2, floorLineY - 5);
          ctx.lineTo(sx, floorLineY - 5);
          ctx.closePath();
          ctx.fill();

          // Crimson / gold tempered tip accent on higher tiers or firing
          if (tier >= 1 || fire > 0.25) {
            ctx.fillStyle = fire > 0.25 ? '#FCA5A5' : '#EF4444';
            ctx.beginPath();
            ctx.moveTo(sx - 1.4, tipY + Math.min(5, h * 0.28));
            ctx.lineTo(sx, tipY);
            ctx.lineTo(sx + 1.4, tipY + Math.min(5, h * 0.28));
            ctx.closePath();
            ctx.fill();
          }
        }

        if (fire > 0.35) {
          // Metallic horizontal & vertical thrust slash glints
          ctx.strokeStyle = `rgba(248, 250, 252, ${fire * 0.8})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 26, floorLineY - 25);
          ctx.lineTo(cx + 26, floorLineY - 25);
          ctx.stroke();
          drawFourPointGlint(ctx, cx, floorLineY - 5 - spikeH, 7 * fire, '#FFFFFF', fire * 0.9);
        }
        break;
      }

      case 'sawblade': {
        // Ceiling cast-iron gearbox with rotating brass cogwheel
        const pivotY = y + 20;
        const boxGrad = ctx.createLinearGradient(cx - 14, pivotY - 7, cx + 14, pivotY + 3);
        boxGrad.addColorStop(0, '#57534E');
        boxGrad.addColorStop(1, '#1C1917');
        ctx.fillStyle = boxGrad;
        ctx.beginPath();
        ctx.roundRect(cx - 14, pivotY - 7, 28, 10, [0, 0, 3, 3]);
        ctx.fill();
        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Spinning mini drive gear inside ceiling mount
        ctx.save();
        ctx.translate(cx, pivotY - 1);
        ctx.rotate(-time * (fire > 0.1 ? 10 : 3.5));
        ctx.fillStyle = tier >= 1 ? '#F5C768' : '#A8A29E';
        for (let g = 0; g < 6; g++) {
          const ga = (g * Math.PI) / 3;
          ctx.fillRect(Math.cos(ga) * 4 - 1, Math.sin(ga) * 4 - 1, 2, 2);
        }
        ctx.fillStyle = '#292524';
        ctx.beginPath();
        ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const swingAngle = Math.sin(time * (fire > 0.1 ? 14 : 4.2) + slot.slotIndex) * 0.48;
        const armLen = floorLineY - pivotY - 20;
        const bx = cx + Math.sin(swingAngle) * armLen;
        const by = pivotY + Math.cos(swingAngle) * armLen;

        // Motion-blur crimson & gold slicing arc while firing
        if (fire > 0.12) {
          ctx.strokeStyle = `rgba(248, 113, 113, ${fire * 0.48})`;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.arc(cx, pivotY, armLen, Math.PI * 0.33, Math.PI * 0.67);
          ctx.stroke();

          ctx.strokeStyle = `rgba(254, 240, 138, ${fire * 0.65})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, pivotY, armLen + 7, Math.PI * 0.36, Math.PI * 0.64);
          ctx.stroke();
        }

        // Reinforced double-flange pendulum arm
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx, pivotY + 1);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = tier >= 1 ? '#B45309' : '#78716C';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx, pivotY + 1);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = trimHighlight;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(cx, pivotY + 1);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Spinning 12-tooth serrated steel disc with cooling slots
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(time * (fire > 0.1 ? 28 : 8.5));

        const bladeGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 16);
        bladeGrad.addColorStop(0, '#F8FAFC');
        bladeGrad.addColorStop(0.65, fire > 0.15 ? '#FECACA' : '#CBD5E1');
        bladeGrad.addColorStop(1, '#64748B');
        ctx.fillStyle = bladeGrad;
        ctx.beginPath();
        const teeth = 12;
        for (let i = 0; i < teeth * 2; i++) {
          const r = i % 2 === 0 ? 16 : 10.5;
          const a = (i * Math.PI) / teeth + (i % 2 === 0 ? 0.08 : 0);
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = fire > 0.15 ? '#EF4444' : '#475569';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Inner beveled groove & 3 dark cooling slots
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#1E293B';
        for (let s = 0; s < 3; s++) {
          const sa = (s * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(Math.cos(sa) * 7.2, Math.sin(sa) * 7.2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Riveted brass hub center
        ctx.fillStyle = tier === 2 ? '#E5A93B' : '#B45309';
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (fire > 0.35) {
          drawFourPointGlint(ctx, bx + Math.cos(time * 22) * 14, by + 10, 6 * fire, '#FEF08A', fire);
        }
        break;
      }

      case 'frost_rune': {
        // Radiant cryo aura bloom
        const pulse = 0.48 + 0.2 * Math.sin(time * 4.5) + fire * 0.42;
        const glow = ctx.createRadialGradient(cx, floorLineY - 10, 3, cx, floorLineY - 10, 40 + fire * 24);
        glow.addColorStop(0, `rgba(186, 230, 253, ${Math.min(0.88, pulse)})`);
        glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.26)');
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, floorLineY - 10, 40 + fire * 24, 0, Math.PI * 2);
        ctx.fill();

        // Glowing inscribed rune floor circle
        ctx.save();
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.4 + fire * 0.5})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx, floorLineY - 2, 26 + fire * 10, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Stepped carved octagonal cryo plinth
        const plinthGrad = ctx.createLinearGradient(cx - 25, floorLineY - 8, cx + 25, floorLineY);
        plinthGrad.addColorStop(0, '#082F49');
        plinthGrad.addColorStop(0.5, '#0C4A6E');
        plinthGrad.addColorStop(1, '#082F49');
        ctx.fillStyle = plinthGrad;
        ctx.beginPath();
        ctx.moveTo(cx - 25, floorLineY);
        ctx.lineTo(cx - 21, floorLineY - 7);
        ctx.lineTo(cx + 21, floorLineY - 7);
        ctx.lineTo(cx + 25, floorLineY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = tier >= 1 ? trimColor : '#38BDF8';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Glowing horizontal cryo rune strip
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(cx - 16, floorLineY - 5, 32, 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(cx - 11, floorLineY - 2.5, 22, 1.2);

        // Orbiting tiny crystal ice shards
        const hoverY = floorLineY - 20 + Math.sin(time * 4) * 3;
        for (let s = 0; s < 3; s++) {
          const sa = time * 2.6 + (s * Math.PI * 2) / 3;
          const ox = cx + Math.cos(sa) * 14;
          const oy = hoverY + Math.sin(sa) * 4.5;
          ctx.fillStyle = s === 0 ? '#F0F9FF' : '#7DD3FC';
          ctx.beginPath();
          ctx.moveTo(ox, oy - 3.2);
          ctx.lineTo(ox + 2, oy);
          ctx.lineTo(ox, oy + 3.2);
          ctx.lineTo(ox - 2, oy);
          ctx.closePath();
          ctx.fill();
        }

        // Hovering faceted 3D diamond frost crystal
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - 10);
        ctx.lineTo(cx + 7.5, hoverY);
        ctx.lineTo(cx, hoverY + 10);
        ctx.lineTo(cx - 7.5, hoverY);
        ctx.closePath();
        ctx.fill();

        // Left bright facet
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - 10);
        ctx.lineTo(cx - 7.5, hoverY);
        ctx.lineTo(cx, hoverY + 2);
        ctx.closePath();
        ctx.fill();

        // Right mid facet
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - 10);
        ctx.lineTo(cx + 7.5, hoverY);
        ctx.lineTo(cx, hoverY + 2);
        ctx.closePath();
        ctx.fill();

        // Core specular diamond glint
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - 6);
        ctx.lineTo(cx + 2.4, hoverY - 0.5);
        ctx.lineTo(cx, hoverY + 2.5);
        ctx.lineTo(cx - 2.4, hoverY - 0.5);
        ctx.closePath();
        ctx.fill();

        // Multi-faceted glacial stalagmites & frost shockwave when triggered
        if (fire > 0.08) {
          for (let i = -2; i <= 2; i++) {
            const sx = cx + i * 11.5;
            const sh = (26 + (2 - Math.abs(i)) * 10) * fire;
            const tipX = sx + i * 2.5;
            const tipY = floorLineY - 5 - sh;

            ctx.fillStyle = `rgba(186, 230, 253, ${fire * 0.9})`;
            ctx.beginPath();
            ctx.moveTo(sx - 4.5, floorLineY - 5);
            ctx.lineTo(tipX, tipY);
            ctx.lineTo(sx, floorLineY - 5);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = `rgba(56, 189, 248, ${fire * 0.78})`;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(sx + 4.5, floorLineY - 5);
            ctx.lineTo(sx, floorLineY - 5);
            ctx.closePath();
            ctx.fill();
          }

          // Expanding glacial ring
          ctx.strokeStyle = `rgba(224, 242, 254, ${fire * 0.75})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, floorLineY - 3, 24 + (1 - fire) * 28, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }

      case 'flame_brazier': {
        // Warm molten ground reflection puddle beneath brazier
        const heatRadius = 32 + fire * 24 + Math.sin(time * 9) * 3;
        const heatGlow = ctx.createRadialGradient(cx, floorLineY - 6, 2, cx, floorLineY - 6, heatRadius);
        heatGlow.addColorStop(0, `rgba(251, 146, 60, ${0.42 + fire * 0.4})`);
        heatGlow.addColorStop(0.55, `rgba(220, 38, 38, ${0.18 + fire * 0.2})`);
        heatGlow.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = heatGlow;
        ctx.beginPath();
        ctx.arc(cx, floorLineY - 6, heatRadius, 0, Math.PI * 2);
        ctx.fill();

        // Sculpted horned bronze brazier pedestal & footed base
        const bowlGrad = ctx.createLinearGradient(cx - 20, floorLineY - 15, cx + 20, floorLineY);
        bowlGrad.addColorStop(0, '#5C2B18');
        bowlGrad.addColorStop(0.5, '#3B1D14');
        bowlGrad.addColorStop(1, '#1C0D08');
        ctx.fillStyle = bowlGrad;
        ctx.strokeStyle = tier >= 1 ? trimColor : '#92400E';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - 18, floorLineY);
        ctx.lineTo(cx - 12, floorLineY - 6);
        ctx.lineTo(cx - 19, floorLineY - 15);
        ctx.lineTo(cx + 19, floorLineY - 15);
        ctx.lineTo(cx + 12, floorLineY - 6);
        ctx.lineTo(cx + 18, floorLineY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Horned rim lip & glowing grate vent slits
        ctx.fillStyle = trimColor;
        ctx.fillRect(cx - 20, floorLineY - 16, 40, 2.4);
        ctx.fillStyle = '#F97316';
        for (let v = -1; v <= 1; v++) {
          ctx.fillRect(cx + v * 7 - 2, floorLineY - 11.5, 4, 3.2);
        }

        // Glowing magma coal bed
        ctx.fillStyle = '#FB923C';
        ctx.beginPath();
        ctx.ellipse(cx, floorLineY - 15.5, 14, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(cx, floorLineY - 15.8, 9, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Multi-tongue roaring fire plume with lively horizontal sway
        const flicker = Math.sin(time * 16 + slot.slotIndex * 2.1);
        const flameH = 14 + Math.abs(flicker) * 4 + fire * 54;
        const flameW = 10 + fire * 13;

        const outerGrad = ctx.createLinearGradient(cx, floorLineY - 14, cx, floorLineY - 14 - flameH);
        outerGrad.addColorStop(0, '#FEF08A');
        outerGrad.addColorStop(0.35, '#F97316');
        outerGrad.addColorStop(0.78, '#DC2626');
        outerGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');

        // Main central roaring flame tongue
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.moveTo(cx - flameW, floorLineY - 15);
        ctx.quadraticCurveTo(
          cx - flameW * 1.05,
          floorLineY - 15 - flameH * 0.55,
          cx + flicker * 3.5,
          floorLineY - 15 - flameH
        );
        ctx.quadraticCurveTo(
          cx + flameW * 1.05,
          floorLineY - 15 - flameH * 0.55,
          cx + flameW,
          floorLineY - 15
        );
        ctx.closePath();
        ctx.fill();

        // Secondary licking side flame tongues
        for (const side of [-1, 1]) {
          const sideH = flameH * (0.62 + 0.1 * Math.cos(time * 13 + side));
          ctx.beginPath();
          ctx.moveTo(cx + side * 4, floorLineY - 15);
          ctx.quadraticCurveTo(
            cx + side * (flameW * 0.9),
            floorLineY - 15 - sideH * 0.5,
            cx + side * (flameW * 0.65) - flicker * 2,
            floorLineY - 15 - sideH
          );
          ctx.quadraticCurveTo(
            cx + side * 3,
            floorLineY - 15 - sideH * 0.3,
            cx + side * 1,
            floorLineY - 15
          );
          ctx.closePath();
          ctx.fill();
        }

        // White-hot inner flame core
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.ellipse(
          cx + flicker * 1.2,
          floorLineY - 16 - flameH * 0.22,
          flameW * 0.42,
          flameH * 0.3,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Rising incandescent ember sparks
        for (let e = 0; e < 3; e++) {
          const ep = (time * (1.2 + fire * 1.5) + e * 0.33 + slot.slotIndex * 0.2) % 1;
          const ex = cx + Math.sin(time * 5 + e * 2.5) * (6 + ep * 8);
          const ey = floorLineY - 18 - ep * (26 + fire * 36);
          ctx.fillStyle = `rgba(254, 240, 138, ${(1 - ep) * 0.9})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'lightning_coil': {
        // Stepped obsidian & brass Tesla pylon base
        const baseGrad = ctx.createLinearGradient(cx - 15, floorLineY - 8, cx + 15, floorLineY);
        baseGrad.addColorStop(0, '#3B0764');
        baseGrad.addColorStop(0.5, '#1E1B4B');
        baseGrad.addColorStop(1, '#0F172A');
        ctx.fillStyle = baseGrad;
        ctx.beginPath();
        ctx.moveTo(cx - 16, floorLineY);
        ctx.lineTo(cx - 12, floorLineY - 8);
        ctx.lineTo(cx + 12, floorLineY - 8);
        ctx.lineTo(cx + 16, floorLineY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Tapered central spire with glowing violet glass energy channel
        ctx.fillStyle = '#312E81';
        ctx.beginPath();
        ctx.moveTo(cx - 7.5, floorLineY - 8);
        ctx.lineTo(cx - 5, floorLineY - 32);
        ctx.lineTo(cx + 5, floorLineY - 32);
        ctx.lineTo(cx + 7.5, floorLineY - 8);
        ctx.closePath();
        ctx.fill();

        // Inner pulsing arcane glass conduit
        ctx.fillStyle = `rgba(216, 180, 254, ${0.55 + 0.3 * Math.sin(time * 9) + fire * 0.3})`;
        ctx.fillRect(cx - 1.8, floorLineY - 30, 3.6, 21);

        // Triple gleaming copper induction rings with specular shine
        const ringYs = [floorLineY - 14, floorLineY - 21, floorLineY - 27.5];
        const ringWs = [22, 20, 17];
        for (let r = 0; r < ringYs.length; r++) {
          const rw = ringWs[r];
          const ry = ringYs[r];
          ctx.fillStyle = tier === 2 ? '#E5A93B' : '#B45309';
          ctx.beginPath();
          ctx.roundRect(cx - rw / 2, ry, rw, 3.4, 1.6);
          ctx.fill();
          ctx.fillStyle = '#FDE68A';
          ctx.fillRect(cx - rw / 2 + 2, ry + 0.6, rw - 4, 1);
        }

        // Glowing plasma orb atop spire
        const orbY = floorLineY - 37;
        const orbGlow = ctx.createRadialGradient(cx, orbY, 2, cx, orbY, 22 + fire * 22);
        orbGlow.addColorStop(0, '#FFFFFF');
        orbGlow.addColorStop(0.32, 'rgba(216, 180, 254, 0.85)');
        orbGlow.addColorStop(0.7, 'rgba(139, 92, 246, 0.32)');
        orbGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.fillStyle = orbGlow;
        ctx.beginPath();
        ctx.arc(cx, orbY, 22 + fire * 22, 0, Math.PI * 2);
        ctx.fill();

        // Rotating dual electric corona rings around plasma orb
        ctx.save();
        ctx.translate(cx, orbY);
        ctx.strokeStyle = `rgba(192, 132, 252, ${0.55 + fire * 0.4})`;
        ctx.lineWidth = 1.1;
        ctx.save();
        ctx.rotate(time * 3.2);
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5, 3.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.rotate(-time * 2.6 + 1.1);
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5, 3.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // Bright plasma core sphere
        ctx.fillStyle = '#F5F3FF';
        ctx.beginPath();
        ctx.arc(cx, orbY, 5.4 + fire * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Dual-layer forked jagged lightning bolts on discharge
        if (fire > 0.08) {
          for (const dir of [-1, 1]) {
            const p1x = cx + dir * 15;
            const p1y = orbY - 7 + Math.sin(time * 47 + dir) * 4;
            const p2x = cx + dir * 32;
            const p2y = orbY + 7 + Math.cos(time * 53 + dir) * 5;
            const p3x = cx + dir * 52;
            const p3y = floorLineY - 16;

            // Outer purple plasma halo stroke
            ctx.strokeStyle = `rgba(168, 85, 247, ${fire * 0.72})`;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(cx, orbY);
            ctx.lineTo(p1x, p1y);
            ctx.lineTo(p2x, p2y);
            ctx.lineTo(p3x, p3y);
            ctx.stroke();

            // Crisp white-cyan inner lightning core
            ctx.strokeStyle = `rgba(240, 249, 255, ${fire})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(cx, orbY);
            ctx.lineTo(p1x, p1y);
            ctx.lineTo(p2x, p2y);
            ctx.lineTo(p3x, p3y);
            ctx.stroke();

            // Secondary micro-fork branch
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(p1x, p1y);
            ctx.lineTo(p1x + dir * 11, p1y - 9);
            ctx.stroke();
          }
        }
        break;
      }

      case 'boulder_chute': {
        // Heavy iron-strapped overhead timber chute
        const dropProgress = fire > 0 ? Math.min(1, (1 - fire) * 1.65) : 0;
        const chuteY = y + 16;

        const woodGrad = ctx.createLinearGradient(cx - 24, chuteY, cx + 24, chuteY + 12);
        woodGrad.addColorStop(0, '#5C3D28');
        woodGrad.addColorStop(0.5, '#3E271A');
        woodGrad.addColorStop(1, '#26170E');
        ctx.fillStyle = woodGrad;
        ctx.fillRect(cx - 24, chuteY, 48, 12);
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - 24, chuteY, 48, 12);

        // Reinforced vertical iron straps & gold/iron rivets
        ctx.fillStyle = '#44403C';
        ctx.fillRect(cx - 21, chuteY, 4.5, 12);
        ctx.fillRect(cx + 16.5, chuteY, 4.5, 12);
        ctx.fillStyle = trimColor;
        ctx.fillRect(cx - 24, chuteY + 9.5, 48, 2.5);
        for (const rx of [cx - 18.8, cx + 18.8]) {
          ctx.fillStyle = trimHighlight;
          ctx.beginPath();
          ctx.arc(rx, chuteY + 3.5, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // Hinged twin trapdoor flaps swinging downward on release
        const flapAngle = fire > 0.08 ? Math.min(1.15, dropProgress * 2.2) : 0;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(cx + side * 16, chuteY + 12);
          ctx.rotate(-side * flapAngle);
          ctx.fillStyle = '#785A3D';
          ctx.fillRect(side === -1 ? 0 : -15, -1, 15, 3);
          ctx.restore();
        }

        // Faceted rune-carved granite boulder dropping & slamming
        const boulderY =
          fire > 0.05
            ? y + 32 + dropProgress * (floorLineY - y - 47)
            : y + 32;

        // Motion speed streaks during high-velocity fall
        if (fire > 0.08 && dropProgress > 0.08 && dropProgress < 0.85) {
          ctx.strokeStyle = `rgba(214, 211, 209, ${fire * 0.45})`;
          ctx.lineWidth = 1.4;
          for (const ox of [-9, 0, 9]) {
            ctx.beginPath();
            ctx.moveTo(cx + ox, boulderY - 14);
            ctx.lineTo(cx + ox, boulderY - 28);
            ctx.stroke();
          }
        }

        ctx.save();
        ctx.translate(cx, boulderY);
        ctx.rotate(dropProgress * Math.PI * 1.5);

        // Chiseled octagonal granite polygon for faceted silhouette
        const rockGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, 16);
        rockGrad.addColorStop(0, '#D6D3D1');
        rockGrad.addColorStop(0.55, '#78716C');
        rockGrad.addColorStop(1, '#292524');
        ctx.fillStyle = rockGrad;
        ctx.beginPath();
        const sides = 9;
        for (let i = 0; i < sides; i++) {
          const a = (i * Math.PI * 2) / sides;
          const rad = i % 2 === 0 ? 15.2 : 13.6;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Granite fissure lines
        ctx.strokeStyle = 'rgba(28, 25, 23, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-10, -4);
        ctx.lineTo(-4, 2);
        ctx.lineTo(6, 9);
        ctx.stroke();

        // Glowing carved gold impact rune on boulder face
        ctx.strokeStyle = tier === 2 ? '#FEF08A' : '#E5A93B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-5.5, -1.5);
        ctx.lineTo(0, -7.5);
        ctx.lineTo(5.5, -1.5);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Seismic impact shockwave ring & dust puffs on slam
        if (fire > 0.05 && dropProgress > 0.72) {
          const slamSpread = (1 - fire) * 24;
          ctx.strokeStyle = `rgba(245, 199, 104, ${fire * 0.8})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(cx, floorLineY - 2, 24 + slamSpread, 5.5, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Billowing stone dust clouds on both sides
          ctx.fillStyle = `rgba(168, 162, 158, ${fire * 0.42})`;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(cx + side * (16 + slamSpread * 0.7), floorLineY - 5, 7 * fire + 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
    }
    ctx.restore();

    // Recessed metallic reload meter + crisp level & live reload countdown on floor trim
    const barW = 50;
    const isReloading = runtime && runtime.cooldownRemaining > 0.05;
    ctx.save();
    ctx.fillStyle = '#090706';
    ctx.beginPath();
    ctx.roundRect(cx - barW / 2 - 1.5, floorLineY + 2.5, barW + 3, 6.5, 2);
    ctx.fill();
    ctx.strokeStyle = tier >= 1 ? 'rgba(229, 169, 59, 0.42)' : 'rgba(120, 113, 108, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    const fillW = Math.max(0, barW * readyRatio);
    if (fillW > 0.5) {
      ctx.fillStyle = isReloading ? def.accentColor : '#2EA06B';
      ctx.beginPath();
      ctx.roundRect(cx - barW / 2, floorLineY + 3.7, fillW, 4.1, 1.2);
      ctx.fill();
      // Subtle top gloss strip on bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(cx - barW / 2 + 0.5, floorLineY + 3.9, Math.max(0, fillW - 1), 1.2);
    }

    ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    const statusText = isReloading
      ? `Lv.${slot.level} · ${runtime.cooldownRemaining.toFixed(1)}s`
      : `Lv.${slot.level} · READY`;
    ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
    ctx.fillText(statusText, cx + 0.6, floorLineY + 18.2);
    ctx.fillStyle = isReloading
      ? '#A89F91'
      : tier === 2
        ? '#FEF08A'
        : '#F5C768';
    ctx.fillText(statusText, cx, floorLineY + 17.5);
    ctx.restore();
  }
}
