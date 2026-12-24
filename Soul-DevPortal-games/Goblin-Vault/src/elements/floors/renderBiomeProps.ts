import type { FloorBiomeDef } from '../../types/elements';

/**
 * Renders rich, animated, biome-specific subterranean architecture & props
 * for all 20 unique dungeon floors.
 */
export function renderBiomeProps(
  ctx: CanvasRenderingContext2D,
  biome: FloorBiomeDef,
  y: number,
  width: number,
  floorLineY: number,
  time: number
): void {
  ctx.save();

  switch (biome.propStyle) {
    case 'cobble': {
      // Hanging iron chains, tattered goblin banners & wooden crates
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.38)';
      ctx.lineWidth = 1.5;
      for (let x = 70; x < width - 70; x += 185) {
        ctx.beginPath();
        ctx.moveTo(x, y + 2);
        ctx.lineTo(x, y + 38);
        ctx.stroke();

        // Small crimson goblin pennant
        ctx.fillStyle = 'rgba(153, 27, 27, 0.42)';
        ctx.beginPath();
        ctx.moveTo(x + 28, y + 18);
        ctx.lineTo(x + 42, y + 18);
        ctx.lineTo(x + 42, y + 42);
        ctx.lineTo(x + 35, y + 36);
        ctx.lineTo(x + 28, y + 42);
        ctx.closePath();
        ctx.fill();
      }
      // Stacked wooden crates near edges
      ctx.fillStyle = '#3B2B1E';
      ctx.strokeStyle = '#573F2C';
      ctx.lineWidth = 1;
      ctx.fillRect(26, floorLineY - 16, 16, 16);
      ctx.strokeRect(26, floorLineY - 16, 16, 16);
      ctx.fillRect(42, floorLineY - 11, 12, 11);
      ctx.strokeRect(42, floorLineY - 11, 12, 11);
      break;
    }

    case 'moss': {
      // Draped mossy vines + bioluminescent turquoise spores
      for (let x = 44; x < width - 40; x += 92) {
        ctx.fillStyle = 'rgba(34, 139, 90, 0.34)';
        ctx.beginPath();
        ctx.arc(x, y + 4, 18, 0, Math.PI);
        ctx.fill();
        const sway = Math.sin(time * 1.8 + x * 0.05) * 2.5;
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 4, y + 12);
        ctx.quadraticCurveTo(x - 8 + sway, y + 26, x - 3 + sway, y + 40);
        ctx.stroke();

        const glow = 0.35 + 0.3 * Math.sin(time * 3 + x);
        ctx.fillStyle = `rgba(110, 231, 183, ${glow})`;
        ctx.beginPath();
        ctx.arc(x - 3 + sway, y + 40, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'foundry': {
      // Glowing molten furnace grates & pouring embers
      const pulse = 0.36 + 0.16 * Math.sin(time * 4.5);
      for (let x = 86; x < width - 70; x += 165) {
        const fGrad = ctx.createLinearGradient(x, floorLineY - 36, x, floorLineY);
        fGrad.addColorStop(0, `rgba(251, 146, 60, ${pulse})`);
        fGrad.addColorStop(1, `rgba(220, 38, 38, ${pulse * 0.72})`);
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.roundRect(x, floorLineY - 36, 36, 36, [15, 15, 0, 0]);
        ctx.fill();
        ctx.strokeStyle = '#291A14';
        ctx.lineWidth = 2.2;
        for (let b = 6; b <= 30; b += 6) {
          ctx.beginPath();
          ctx.moveTo(x + b, floorLineY - 34);
          ctx.lineTo(x + b, floorLineY);
          ctx.stroke();
        }
      }
      break;
    }

    case 'obsidian': {
      // Floating glowing violet diamond runes & dark obelisk silhouettes
      for (let x = 76; x < width - 60; x += 140) {
        const hover = Math.sin(time * 2.8 + x) * 3.5;
        const pulse = 0.42 + 0.26 * Math.sin(time * 3.5 + x);
        ctx.strokeStyle = `rgba(168, 85, 247, ${pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y + 48 + hover);
        ctx.lineTo(x + 9, y + 34 + hover);
        ctx.lineTo(x + 18, y + 48 + hover);
        ctx.lineTo(x + 9, y + 62 + hover);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = `rgba(192, 132, 252, ${pulse * 0.45})`;
        ctx.fill();
      }
      break;
    }

    case 'magma': {
      // Glowing volcanic lava channel pulsing under floor flagstones + basalt vents
      const glow = 0.55 + 0.25 * Math.sin(time * 5.2);
      const lavaGrad = ctx.createLinearGradient(0, floorLineY + 5, 0, floorLineY + 15);
      lavaGrad.addColorStop(0, `rgba(251, 146, 60, ${glow})`);
      lavaGrad.addColorStop(1, `rgba(220, 38, 38, ${glow * 0.85})`);
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(14, floorLineY + 6, width - 28, 7);

      // Rising magma sparks from cracks
      for (let x = 60; x < width - 50; x += 110) {
        const lift = ((time * 24 + x) % 36);
        const alpha = Math.max(0, 1 - lift / 36) * 0.65;
        ctx.fillStyle = `rgba(251, 146, 60, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x + Math.sin(time * 4 + x) * 3, floorLineY - lift, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'vault': {
      // Gleaming gilded treasure mounds & sparkling glints
      for (let x = 74; x < width - 60; x += 155) {
        const moundGrad = ctx.createLinearGradient(x, floorLineY - 24, x, floorLineY);
        moundGrad.addColorStop(0, 'rgba(245, 199, 104, 0.38)');
        moundGrad.addColorStop(1, 'rgba(180, 120, 30, 0.14)');
        ctx.fillStyle = moundGrad;
        ctx.beginPath();
        ctx.moveTo(x - 32, floorLineY);
        ctx.quadraticCurveTo(x, floorLineY - 30, x + 32, floorLineY);
        ctx.closePath();
        ctx.fill();

        const glint = Math.max(0, Math.sin(time * 4 + x));
        if (glint > 0.55) {
          ctx.fillStyle = '#FEF9C3';
          ctx.fillRect(x - 4, floorLineY - 14, 2.5, 2.5);
        }
      }
      break;
    }

    case 'glacier': {
      // Hanging crystalline icicles & drifting frosty floor mist
      for (let x = 36; x < width - 30; x += 58) {
        const len = 14 + ((x * 7) % 18);
        const iceGrad = ctx.createLinearGradient(x, y, x, y + len);
        iceGrad.addColorStop(0, 'rgba(186, 230, 253, 0.55)');
        iceGrad.addColorStop(1, 'rgba(56, 189, 248, 0.15)');
        ctx.fillStyle = iceGrad;
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + len);
        ctx.closePath();
        ctx.fill();
      }
      // Subtle floor frost mist band
      const mistGrad = ctx.createLinearGradient(0, floorLineY - 22, 0, floorLineY);
      mistGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      mistGrad.addColorStop(1, 'rgba(125, 211, 252, 0.16)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(14, floorLineY - 22, width - 28, 22);
      break;
    }

    case 'fungal': {
      // Bioluminescent giant mushroom caps & glowing drifting spores
      for (let x = 68; x < width - 50; x += 135) {
        const stemH = 22 + ((x * 3) % 12);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
        ctx.fillRect(x - 3, floorLineY - stemH, 6, stemH);

        const capGlow = 0.45 + 0.2 * Math.sin(time * 2.6 + x);
        const capColor = x % 2 === 0 ? `rgba(45, 212, 191, ${capGlow})` : `rgba(217, 70, 239, ${capGlow * 0.85})`;
        ctx.fillStyle = capColor;
        ctx.beginPath();
        ctx.ellipse(x, floorLineY - stemH, 18, 9, 0, Math.PI, Math.PI * 2);
        ctx.fill();

        // Floating spore
        const sy = floorLineY - stemH - 8 - ((time * 12 + x) % 28);
        ctx.fillStyle = 'rgba(94, 234, 212, 0.65)';
        ctx.beginPath();
        ctx.arc(x + Math.sin(time * 2 + x) * 8, sy, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'clockwork': {
      // Rotating brass cogwheels embedded in walls + copper steam pipes
      ctx.strokeStyle = 'rgba(180, 125, 58, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, y + 26);
      ctx.lineTo(width - 14, y + 26);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const cx = 90 + i * ((width - 180) / 3);
        const cy = y + 58;
        const r = i % 2 === 0 ? 18 : 13;
        const rot = time * (i % 2 === 0 ? 0.65 : -0.95);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.strokeStyle = 'rgba(217, 159, 67, 0.32)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        // Gear teeth
        for (let t = 0; t < 8; t++) {
          const a = (t / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
          ctx.lineTo(Math.cos(a) * (r + 4.5), Math.sin(a) * (r + 4.5));
          ctx.stroke();
        }
        // Spokes
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.moveTo(0, -r);
        ctx.lineTo(0, r);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'aqueduct': {
      // Cascading waterfall curtains & shimmering sub-floor cistern water
      for (let x = 95; x < width - 70; x += 180) {
        const wfGrad = ctx.createLinearGradient(x, y + 22, x, floorLineY);
        wfGrad.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
        wfGrad.addColorStop(1, 'rgba(14, 165, 233, 0.08)');
        ctx.fillStyle = wfGrad;
        ctx.fillRect(x - 10, y + 22, 20, floorLineY - y - 22);

        // Falling water streaks
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 1.2;
        for (let s = 0; s < 3; s++) {
          const sy = y + 24 + ((time * 68 + s * 24 + x) % Math.max(20, floorLineY - y - 34));
          ctx.beginPath();
          ctx.moveTo(x - 6 + s * 6, sy);
          ctx.lineTo(x - 6 + s * 6, Math.min(floorLineY, sy + 10));
          ctx.stroke();
        }
      }
      // Sub-floor water sheen
      const sheen = 0.4 + 0.2 * Math.sin(time * 3.8);
      ctx.fillStyle = `rgba(34, 211, 238, ${sheen * 0.45})`;
      ctx.fillRect(14, floorLineY + 7, width - 28, 6);
      break;
    }

    case 'amber': {
      // Golden hexagonal honeycomb backdrop + slow dripping resin stalactites
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
      ctx.lineWidth = 1.2;
      const hexR = 11;
      for (let x = 56; x < width - 50; x += 94) {
        for (let row = 0; row < 2; row++) {
          const hx = x + (row % 2) * 10;
          const hy = y + 40 + row * 17;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            const px = hx + Math.cos(a) * hexR;
            const py = hy + Math.sin(a) * hexR;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
          ctx.fill();
          ctx.stroke();
        }
        // Dripping amber drop
        const dropY = y + 8 + ((time * 18 + x) % Math.max(24, floorLineY - y - 12));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.beginPath();
        ctx.arc(x + 24, dropY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'ossuary': {
      // Gothic bone rib curves & flickering spectral lime candles
      for (let x = 78; x < width - 60; x += 145) {
        // Pale bone rib silhouette
        ctx.strokeStyle = 'rgba(226, 222, 209, 0.2)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, floorLineY, 24, Math.PI, Math.PI * 2);
        ctx.stroke();

        // Spectral candle sconce
        ctx.fillStyle = 'rgba(226, 222, 209, 0.45)';
        ctx.fillRect(x - 2, floorLineY - 12, 4, 12);
        const flicker = 0.5 + 0.3 * Math.sin(time * 7 + x);
        ctx.fillStyle = `rgba(163, 230, 53, ${flicker})`;
        ctx.beginPath();
        ctx.ellipse(x, floorLineY - 16, 2.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'crystal': {
      // Faceted magenta & cyan quartz crystal clusters with prismatic glints
      for (let x = 60; x < width - 50; x += 120) {
        const pulse = 0.32 + 0.2 * Math.sin(time * 3.2 + x);
        ctx.fillStyle = x % 240 === 0 ? `rgba(232, 121, 249, ${pulse})` : `rgba(56, 189, 248, ${pulse})`;
        // Main spire
        ctx.beginPath();
        ctx.moveTo(x - 7, floorLineY);
        ctx.lineTo(x, floorLineY - 28);
        ctx.lineTo(x + 7, floorLineY);
        ctx.closePath();
        ctx.fill();
        // Side crystal shard
        ctx.beginPath();
        ctx.moveTo(x + 4, floorLineY);
        ctx.lineTo(x + 15, floorLineY - 18);
        ctx.lineTo(x + 14, floorLineY);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'sulfur': {
      // Bubbling neon-lime alchemical vats + caustic floor channel
      for (let x = 80; x < width - 60; x += 155) {
        ctx.fillStyle = 'rgba(20, 28, 16, 0.7)';
        ctx.strokeStyle = 'rgba(132, 204, 22, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x - 14, floorLineY - 30, 28, 30, [6, 6, 0, 0]);
        ctx.fill();
        ctx.stroke();

        // Glowing green liquid inside vat
        ctx.fillStyle = 'rgba(163, 230, 53, 0.35)';
        ctx.fillRect(x - 12, floorLineY - 20, 24, 19);

        // Rising bubbles
        const bY = floorLineY - 4 - ((time * 22 + x) % 22);
        ctx.fillStyle = 'rgba(217, 249, 157, 0.7)';
        ctx.beginPath();
        ctx.arc(x + Math.sin(time * 5 + x) * 5, bY, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(132, 204, 22, 0.32)';
      ctx.fillRect(14, floorLineY + 7, width - 28, 5);
      break;
    }

    case 'tempest': {
      // Crackling indigo Tesla arcs jumping along upper corridor conduits
      const arcActive = Math.sin(time * 9) > 0.15;
      for (let x = 84; x < width - 84; x += 170) {
        // Wall insulator pylon
        ctx.fillStyle = '#312E81';
        ctx.fillRect(x - 4, y + 18, 8, 22);
        ctx.fillStyle = '#A5B4FC';
        ctx.beginPath();
        ctx.arc(x, y + 40, 4, 0, Math.PI * 2);
        ctx.fill();

        // Electric arc to next pylon
        if (arcActive && x + 170 < width - 50) {
          ctx.strokeStyle = 'rgba(165, 180, 252, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y + 40);
          const midX = x + 85;
          const jitter = Math.sin(time * 42 + x) * 7;
          ctx.lineTo(midX - 24, y + 36 + jitter);
          ctx.lineTo(midX + 20, y + 44 - jitter);
          ctx.lineTo(x + 170, y + 40);
          ctx.stroke();
        }
      }
      break;
    }

    case 'bloodstone': {
      // Pulsing crimson fissure veins + jagged ruby floor crystals
      const pulse = 0.4 + 0.28 * Math.sin(time * 4.2);
      ctx.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
      ctx.lineWidth = 1.6;
      for (let x = 70; x < width - 60; x += 145) {
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.lineTo(x + 12, y + 32);
        ctx.lineTo(x - 6, y + 58);
        ctx.lineTo(x + 14, floorLineY - 6);
        ctx.stroke();

        // Ruby crystal cluster at floor base
        ctx.fillStyle = `rgba(251, 113, 133, ${pulse * 0.7})`;
        ctx.beginPath();
        ctx.moveTo(x + 8, floorLineY);
        ctx.lineTo(x + 15, floorLineY - 20);
        ctx.lineTo(x + 22, floorLineY);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'jade': {
      // Carved emerald jade columns & swaying gold-jade imperial lanterns
      for (let x = 88; x < width - 70; x += 165) {
        // Jade pillar
        ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.fillRect(x - 8, y + 10, 16, floorLineY - y - 10);
        ctx.fillStyle = 'rgba(245, 199, 104, 0.35)';
        ctx.fillRect(x - 10, y + 10, 20, 4);
        ctx.fillRect(x - 10, floorLineY - 5, 20, 5);

        // Hanging imperial lantern
        const sway = Math.sin(time * 2.2 + x) * 2.5;
        ctx.strokeStyle = 'rgba(245, 199, 104, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 42, y + 4);
        ctx.lineTo(x + 42 + sway, y + 26);
        ctx.stroke();

        ctx.fillStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.beginPath();
        ctx.roundRect(x + 36 + sway, y + 26, 12, 16, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 199, 104, 0.65)';
        ctx.stroke();
      }
      break;
    }

    case 'astral': {
      // Twinkling starfield ceiling + rotating golden armillary rings
      for (let s = 0; s < 16; s++) {
        const sx = 24 + ((s * 97 + biome.depthIndex * 31) % Math.max(100, width - 48));
        const sy = y + 14 + ((s * 29) % Math.max(20, floorLineY - y - 26));
        const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(time * 2.4 + s * 1.7));
        ctx.fillStyle = `rgba(254, 240, 138, ${twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s % 3 === 0 ? 1.7 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let x = 110; x < width - 90; x += 210) {
        const cy = y + 54;
        ctx.save();
        ctx.translate(x, cy);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 10, time * 0.55 + x, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 16, -time * 0.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'void': {
      // Swirling dark-matter singularity vortexes & orbiting violet shards
      for (let x = 105; x < width - 85; x += 195) {
        const cy = y + 54;
        const grad = ctx.createRadialGradient(x, cy, 2, x, cy, 26);
        grad.addColorStop(0, 'rgba(6, 4, 12, 0.95)');
        grad.addColorStop(0.55, 'rgba(139, 92, 246, 0.35)');
        grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, cy, 26, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(196, 181, 253, 0.5)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, cy, 13, time * 2.1, time * 2.1 + Math.PI * 1.4);
        ctx.stroke();

        // Orbiting accretion shard
        const ox = x + Math.cos(time * 2.8 + x) * 19;
        const oy = cy + Math.sin(time * 2.8 + x) * 11;
        ctx.fillStyle = '#E9D5FF';
        ctx.beginPath();
        ctx.arc(ox, oy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'dragonhoard': {
      // Towering royal gold mountains, ruby gems & blazing sovereign crown braziers
      for (let x = 68; x < width - 55; x += 130) {
        const hillGrad = ctx.createLinearGradient(x, floorLineY - 34, x, floorLineY);
        hillGrad.addColorStop(0, 'rgba(253, 224, 71, 0.52)');
        hillGrad.addColorStop(0.55, 'rgba(217, 119, 6, 0.32)');
        hillGrad.addColorStop(1, 'rgba(120, 53, 15, 0.14)');
        ctx.fillStyle = hillGrad;
        ctx.beginPath();
        ctx.moveTo(x - 42, floorLineY);
        ctx.quadraticCurveTo(x, floorLineY - 42, x + 42, floorLineY);
        ctx.closePath();
        ctx.fill();

        // Embedded sovereign ruby & emerald glints
        ctx.fillStyle = 'rgba(244, 63, 94, 0.78)';
        ctx.beginPath();
        ctx.moveTo(x - 6, floorLineY - 14);
        ctx.lineTo(x - 3, floorLineY - 19);
        ctx.lineTo(x, floorLineY - 14);
        ctx.lineTo(x - 3, floorLineY - 9);
        ctx.closePath();
        ctx.fill();

        const sparkle = Math.max(0, Math.sin(time * 5.5 + x));
        if (sparkle > 0.45) {
          ctx.fillStyle = '#FEF9C3';
          ctx.fillRect(x + 7, floorLineY - 22, 3, 3);
        }
      }
      // Molten gold sheen beneath the sovereign flagstones
      const royalPulse = 0.55 + 0.25 * Math.sin(time * 3.8);
      ctx.fillStyle = `rgba(251, 191, 36, ${royalPulse * 0.55})`;
      ctx.fillRect(14, floorLineY + 6, width - 28, 6);
      break;
    }
  }

  ctx.restore();
}
