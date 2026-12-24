import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class TextureLibraryImpl {
  private cache = new Map<string, PbrTextureSet | THREE.CanvasTexture>();

  private getOrCreate<T extends PbrTextureSet | THREE.CanvasTexture>(
    key: string,
    factory: () => T,
  ): T {
    const existing = this.cache.get(key);
    if (existing) return existing as T;
    const created = factory();
    this.cache.set(key, created);
    return created;
  }

  /**
   * High-relief plump granular rice PBR suite so mounds look fluffy and detailed up close.
   */
  public getRicePbr(repeatX = 3, repeatY = 3): PbrTextureSet {
    return this.getOrCreate(`rice_${repeatX}_${repeatY}`, () => {
      const size = 512;
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = size;
      diffCanvas.height = size;
      const dCtx = diffCanvas.getContext('2d')!;

      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = size;
      bumpCanvas.height = size;
      const bCtx = bumpCanvas.getContext('2d')!;

      const roughCanvas = document.createElement('canvas');
      roughCanvas.width = size;
      roughCanvas.height = size;
      const rCtx = roughCanvas.getContext('2d')!;

      // Base crevice colors
      dCtx.fillStyle = '#c8beaa';
      dCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#dcdcdc';
      rCtx.fillRect(0, 0, size, size);

      const rand = seededRandom(1013904);
      const count = 2100;

      for (let i = 0; i < count; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const angle = rand() * Math.PI * 2;
        const rx = 10 + rand() * 5.5;
        const ry = 4.2 + rand() * 1.8;
        const shade = Math.floor(236 + rand() * 19);
        const warmShift = Math.floor(rand() * 10);
        const r = Math.min(255, shade);
        const g = Math.min(255, shade - 3 - Math.floor(warmShift * 0.4));
        const b = Math.min(255, shade - 10 - warmShift);

        // Tile-wrap copies across edges
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const x = cx + ox;
            const y = cy + oy;
            if (x < -rx * 2 || x > size + rx * 2 || y < -rx * 2 || y > size + rx * 2) continue;

            // Shadow crevice
            dCtx.save();
            dCtx.translate(x + 1.4, y + 1.8);
            dCtx.rotate(angle);
            dCtx.fillStyle = 'rgba(130, 114, 92, 0.34)';
            dCtx.beginPath();
            dCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            dCtx.fill();
            dCtx.restore();

            // Grain body gradient
            dCtx.save();
            dCtx.translate(x, y);
            dCtx.rotate(angle);
            const grad = dCtx.createLinearGradient(0, -ry, 0, ry);
            grad.addColorStop(0, `rgb(${Math.min(255, r + 8)}, ${Math.min(255, g + 8)}, ${Math.min(255, b + 8)})`);
            grad.addColorStop(0.55, `rgb(${r}, ${g}, ${b})`);
            grad.addColorStop(1, `rgb(${Math.max(180, r - 30)}, ${Math.max(170, g - 32)}, ${Math.max(150, b - 34)})`);
            dCtx.fillStyle = grad;
            dCtx.beginPath();
            dCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            dCtx.fill();
            // Tiny pearly specular highlight streak
            dCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            dCtx.beginPath();
            dCtx.ellipse(-rx * 0.12, -ry * 0.32, rx * 0.5, ry * 0.2, 0, 0, Math.PI * 2);
            dCtx.fill();
            dCtx.restore();

            // Bump height dome
            bCtx.save();
            bCtx.translate(x, y);
            bCtx.rotate(angle);
            const bGrad = bCtx.createRadialGradient(0, -ry * 0.15, ry * 0.1, 0, 0, rx);
            bGrad.addColorStop(0, '#ffffff');
            bGrad.addColorStop(0.55, '#c8c8c8');
            bGrad.addColorStop(1, '#323232');
            bCtx.fillStyle = bGrad;
            bCtx.beginPath();
            bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            bCtx.fill();
            bCtx.restore();

            // Glossy center, rough crevices
            rCtx.save();
            rCtx.translate(x, y);
            rCtx.rotate(angle);
            const rGrad = rCtx.createRadialGradient(0, -ry * 0.1, 0.5, 0, 0, rx);
            const gloss = rand() > 0.72 ? '#5a5a5a' : '#858585';
            rGrad.addColorStop(0, gloss);
            rGrad.addColorStop(1, '#e8e8e8');
            rCtx.fillStyle = rGrad;
            rCtx.beginPath();
            rCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            rCtx.fill();
            rCtx.restore();
          }
        }
      }

      return {
        map: finalizeTexture(diffCanvas, true, repeatX, repeatY),
        bumpMap: finalizeTexture(bumpCanvas, false, repeatX, repeatY),
        roughnessMap: finalizeTexture(roughCanvas, false, repeatX, repeatY),
      };
    });
  }

  /**
   * Warm oak plank wood grain texture for Stage 1 table & wooden cart props.
   */
  public getWoodPbr(tone: 'oak' | 'bamboo' | 'dark' = 'oak'): PbrTextureSet {
    return this.getOrCreate(`wood_${tone}`, () => {
      const size = 512;
      const diff = document.createElement('canvas');
      diff.width = size;
      diff.height = size;
      const dCtx = diff.getContext('2d')!;

      const bump = document.createElement('canvas');
      bump.width = size;
      bump.height = size;
      const bCtx = bump.getContext('2d')!;

      const rough = document.createElement('canvas');
      rough.width = size;
      rough.height = size;
      const rCtx = rough.getContext('2d')!;

      const palette =
        tone === 'bamboo'
          ? ['#cf9f68', '#ba8a54', '#9e6f3d']
          : tone === 'dark'
            ? ['#6d4833', '#5a3a28', '#462b1c']
            : ['#b8834d', '#a26f3c', '#8b5b2e'];

      dCtx.fillStyle = palette[0];
      dCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = '#909090';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#9e9e9e';
      rCtx.fillRect(0, 0, size, size);

      const rand = seededRandom(tone === 'oak' ? 42 : tone === 'bamboo' ? 99 : 177);
      const planks = 4;
      const plankH = size / planks;

      for (let p = 0; p < planks; p++) {
        const y0 = p * plankH;
        const baseColor = palette[p % palette.length];
        dCtx.fillStyle = baseColor;
        dCtx.fillRect(0, y0, size, plankH);

        // Subtle longitudinal wood grain fibers
        for (let s = 0; s < 95; s++) {
          const gy = y0 + rand() * plankH;
          const alpha = 0.08 + rand() * 0.14;
          const dark = rand() > 0.4;
          dCtx.strokeStyle = dark
            ? `rgba(54, 30, 12, ${alpha})`
            : `rgba(255, 224, 178, ${alpha * 0.65})`;
          dCtx.lineWidth = 1 + rand() * 2.5;
          dCtx.beginPath();
          dCtx.moveTo(0, gy);
          for (let x = 0; x <= size; x += 64) {
            const wave = Math.sin((x / size) * Math.PI * 2 + s * 0.7) * (2 + rand() * 3.5);
            dCtx.lineTo(x, gy + wave);
          }
          dCtx.stroke();

          bCtx.strokeStyle = dark ? 'rgba(60,60,60,0.35)' : 'rgba(200,200,200,0.28)';
          bCtx.lineWidth = 1.2;
          bCtx.stroke();
        }

        // Plank bevel seam
        dCtx.fillStyle = 'rgba(42, 22, 8, 0.55)';
        dCtx.fillRect(0, y0, size, 3);
        dCtx.fillStyle = 'rgba(255, 232, 195, 0.18)';
        dCtx.fillRect(0, y0 + 3, size, 2);
        bCtx.fillStyle = '#181818';
        bCtx.fillRect(0, y0, size, 4);
        rCtx.fillStyle = '#e5e5e5';
        rCtx.fillRect(0, y0, size, 5);
      }

      return {
        map: finalizeTexture(diff, true, 1, 1),
        bumpMap: finalizeTexture(bump, false, 1, 1),
        roughnessMap: finalizeTexture(rough, false, 1, 1),
      };
    });
  }

  /**
   * Warm cream ceramic kitchen tiles (Stage 2).
   */
  public getTilePbr(repeatX = 4, repeatY = 3): PbrTextureSet {
    return this.getOrCreate(`tile_${repeatX}_${repeatY}`, () => {
      const size = 512;
      const diff = document.createElement('canvas');
      diff.width = size;
      diff.height = size;
      const dCtx = diff.getContext('2d')!;

      const bump = document.createElement('canvas');
      bump.width = size;
      bump.height = size;
      const bCtx = bump.getContext('2d')!;

      const rough = document.createElement('canvas');
      rough.width = size;
      rough.height = size;
      const rCtx = rough.getContext('2d')!;

      dCtx.fillStyle = '#cfc5b4';
      dCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = '#303030';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#dcdcdc';
      rCtx.fillRect(0, 0, size, size);

      const cols = 4;
      const rows = 4;
      const tw = size / cols;
      const th = size / rows;
      const rand = seededRandom(551);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * tw + 4;
          const y = r * th + 4;
          const w = tw - 8;
          const h = th - 8;
          const tint = (r + c) % 2 === 0 ? 0 : -6;
          dCtx.fillStyle = `rgb(${245 + tint + Math.floor(rand() * 5)}, ${236 + tint + Math.floor(rand() * 5)}, ${220 + tint})`;
          dCtx.fillRect(x, y, w, h);

          // Soft inner highlight
          const g = dCtx.createLinearGradient(x, y, x + w, y + h);
          g.addColorStop(0, 'rgba(255,255,255,0.28)');
          g.addColorStop(1, 'rgba(180,160,130,0.12)');
          dCtx.fillStyle = g;
          dCtx.fillRect(x, y, w, h);

          bCtx.fillStyle = '#ececec';
          bCtx.fillRect(x, y, w, h);
          rCtx.fillStyle = '#363636'; // glossy glazed ceramic
          rCtx.fillRect(x, y, w, h);
        }
      }

      return {
        map: finalizeTexture(diff, true, repeatX, repeatY),
        bumpMap: finalizeTexture(bump, false, repeatX, repeatY),
        roughnessMap: finalizeTexture(rough, false, repeatX, repeatY),
      };
    });
  }

  /**
   * Hand-painted blue floral rim pattern for Stage 1 Porcelain Teacup.
   */
  public getPorcelainTexture(): THREE.CanvasTexture {
    return this.getOrCreate('porcelain_cup', () => {
      const w = 512;
      const h = 256;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#f8f5ef';
      ctx.fillRect(0, 0, w, h);

      // Subtle ivory gradient near base
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fcfaf5');
      g.addColorStop(0.8, '#efe9dd');
      g.addColorStop(1, '#e1d7c5');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Classic blue cobalt rim stripes & scalloped diamond motif
      ctx.fillStyle = '#355c9c';
      ctx.fillRect(0, 26, w, 9);
      ctx.fillRect(0, 74, w, 6);
      ctx.strokeStyle = '#4772b8';
      ctx.lineWidth = 4;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 54);
        ctx.lineTo(x + 16, 38);
        ctx.lineTo(x + 32, 54);
        ctx.lineTo(x + 16, 70);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#7398d1';
        ctx.beginPath();
        ctx.arc(x + 16, 54, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#b9935a';
      ctx.fillRect(0, 0, w, 7);

      const tex = finalizeTexture(canvas, true, 1, 1);
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return tex;
    });
  }

  /**
   * Sunny cobblestone street texture (Stage 3 Market).
   */
  public getCobblestonePbr(repeatX = 3, repeatY = 3): PbrTextureSet {
    return this.getOrCreate(`cobble_${repeatX}_${repeatY}`, () => {
      const size = 512;
      const diff = document.createElement('canvas');
      diff.width = size;
      diff.height = size;
      const dCtx = diff.getContext('2d')!;

      const bump = document.createElement('canvas');
      bump.width = size;
      bump.height = size;
      const bCtx = bump.getContext('2d')!;

      const rough = document.createElement('canvas');
      rough.width = size;
      rough.height = size;
      const rCtx = rough.getContext('2d')!;

      dCtx.fillStyle = '#7b7162';
      dCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = '#252525';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#efefef';
      rCtx.fillRect(0, 0, size, size);

      const rand = seededRandom(773);
      const rows = 8;
      const cols = 6;
      const rh = size / rows;
      const cw = size / cols;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset + 4;
          const y = r * rh + 4;
          const w = cw - 8;
          const h = rh - 8;
          const base = 158 + Math.floor(rand() * 44);
          const warm = Math.floor(rand() * 14);
          dCtx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.5) - 4}, ${base - 14})`;
          dCtx.beginPath();
          dCtx.roundRect(x, y, w, h, 10);
          dCtx.fill();

          const g = dCtx.createLinearGradient(x, y, x, y + h);
          g.addColorStop(0, 'rgba(255,248,235,0.22)');
          g.addColorStop(1, 'rgba(65,55,40,0.24)');
          dCtx.fillStyle = g;
          dCtx.fill();

          bCtx.fillStyle = `rgb(${180 + Math.floor(rand() * 60)},${180 + Math.floor(rand() * 60)},${180 + Math.floor(rand() * 60)})`;
          bCtx.beginPath();
          bCtx.roundRect(x, y, w, h, 10);
          bCtx.fill();

          rCtx.fillStyle = '#b4b4b4';
          rCtx.beginPath();
          rCtx.roundRect(x, y, w, h, 10);
          rCtx.fill();
        }
      }

      return {
        map: finalizeTexture(diff, true, repeatX, repeatY),
        bumpMap: finalizeTexture(bump, false, repeatX, repeatY),
        roughnessMap: finalizeTexture(rough, false, repeatX, repeatY),
      };
    });
  }

  /**
   * Woven burlap fabric for Stage 3 Market sacks.
   */
  public getBurlapPbr(): PbrTextureSet {
    return this.getOrCreate('burlap', () => {
      const size = 256;
      const diff = document.createElement('canvas');
      diff.width = size;
      diff.height = size;
      const dCtx = diff.getContext('2d')!;

      const bump = document.createElement('canvas');
      bump.width = size;
      bump.height = size;
      const bCtx = bump.getContext('2d')!;

      const rough = document.createElement('canvas');
      rough.width = size;
      rough.height = size;
      const rCtx = rough.getContext('2d')!;

      dCtx.fillStyle = '#b79263';
      dCtx.fillRect(0, 0, size, size);
      bCtx.fillStyle = '#555555';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#e5e5e5';
      rCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < size; i += 8) {
        dCtx.fillStyle = i % 16 === 0 ? 'rgba(92, 66, 36, 0.32)' : 'rgba(232, 200, 148, 0.25)';
        dCtx.fillRect(0, i, size, 4);
        dCtx.fillStyle = i % 16 === 0 ? 'rgba(232, 200, 148, 0.22)' : 'rgba(92, 66, 36, 0.35)';
        dCtx.fillRect(i, 0, 4, size);

        bCtx.fillStyle = i % 16 === 0 ? '#bdbdbd' : '#858585';
        bCtx.fillRect(0, i, size, 4);
        bCtx.fillRect(i, 0, 4, size);
      }

      return {
        map: finalizeTexture(diff, true, 2, 2),
        bumpMap: finalizeTexture(bump, false, 2, 2),
        roughnessMap: finalizeTexture(rough, false, 2, 2),
      };
    });
  }

  /**
   * Corrugated steel ridges for Stage 4 Farm Silos.
   */
  public getCorrugatedSteelPbr(): PbrTextureSet {
    return this.getOrCreate('corrugated_steel', () => {
      const size = 256;
      const diff = document.createElement('canvas');
      diff.width = size;
      diff.height = size;
      const dCtx = diff.getContext('2d')!;
      const bump = document.createElement('canvas');
      bump.width = size;
      bump.height = size;
      const bCtx = bump.getContext('2d')!;
      const rough = document.createElement('canvas');
      rough.width = size;
      rough.height = size;
      const rCtx = rough.getContext('2d')!;

      for (let y = 0; y < size; y++) {
        const wave = Math.sin((y / size) * Math.PI * 24) * 0.5 + 0.5;
        const c = Math.floor(155 + wave * 58);
        dCtx.fillStyle = `rgb(${c}, ${c + 6}, ${c + 12})`;
        dCtx.fillRect(0, y, size, 1);

        const b = Math.floor(wave * 255);
        bCtx.fillStyle = `rgb(${b},${b},${b})`;
        bCtx.fillRect(0, y, size, 1);

        const r = Math.floor(75 + (1 - wave) * 65);
        rCtx.fillStyle = `rgb(${r},${r},${r})`;
        rCtx.fillRect(0, y, size, 1);
      }

      return {
        map: finalizeTexture(diff, true, 2, 3),
        bumpMap: finalizeTexture(bump, false, 2, 3),
        roughnessMap: finalizeTexture(rough, false, 2, 3),
      };
    });
  }

  /**
   * Stylized Earth continents texture for Stage 7 Orbit.
   */
  public getEarthTexture(): THREE.CanvasTexture {
    return this.getOrCreate('earth_color', () => {
      const w = 1024;
      const h = 512;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      const oGrad = ctx.createLinearGradient(0, 0, 0, h);
      oGrad.addColorStop(0, '#4ca3d9');
      oGrad.addColorStop(0.5, '#196fb0');
      oGrad.addColorStop(1, '#124f82');
      ctx.fillStyle = oGrad;
      ctx.fillRect(0, 0, w, h);

      // Stylized painterly continents
      const rand = seededRandom(2026);
      ctx.fillStyle = '#5fa157';
      const blobs = [
        { x: 220, y: 170, rx: 110, ry: 72 },
        { x: 290, y: 310, rx: 62, ry: 95 },
        { x: 540, y: 185, rx: 150, ry: 80 },
        { x: 520, y: 300, rx: 75, ry: 92 },
        { x: 760, y: 190, rx: 140, ry: 75 },
        { x: 830, y: 340, rx: 68, ry: 48 },
      ];
      for (const b of blobs) {
        for (let k = 0; k < 14; k++) {
          const ox = (rand() - 0.5) * b.rx * 1.1;
          const oy = (rand() - 0.5) * b.ry * 0.9;
          const r1 = b.rx * (0.28 + rand() * 0.35);
          const r2 = b.ry * (0.28 + rand() * 0.35);
          ctx.fillStyle = rand() > 0.32 ? '#61a656' : '#c9b47b';
          ctx.beginPath();
          ctx.ellipse(b.x + ox, b.y + oy, r1, r2, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft swirling white clouds
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      for (let i = 0; i < 65; i++) {
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 26 + rand() * 75, 8 + rand() * 20, rand() * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Polar ice caps
      ctx.fillStyle = 'rgba(242, 249, 255, 0.85)';
      ctx.fillRect(0, 0, w, 34);
      ctx.fillRect(0, h - 34, w, 34);

      return finalizeTexture(canvas, true, 1, 1);
    });
  }

  /**
   * Deep Space purple/gold cosmic nebula skybox texture (Stage 8).
   */
  public getNebulaSkyTexture(): THREE.CanvasTexture {
    return this.getOrCreate('nebula_sky', () => {
      const w = 1024;
      const h = 512;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#09061a');
      bg.addColorStop(0.45, '#190f38');
      bg.addColorStop(0.75, '#101b3d');
      bg.addColorStop(1, '#070512');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const rand = seededRandom(998877);
      // Purple, cyan & gold nebula clouds
      const nebulaColors = [
        'rgba(142, 68, 173, 0.28)',
        'rgba(0, 229, 255, 0.16)',
        'rgba(255, 196, 70, 0.18)',
        'rgba(186, 85, 211, 0.20)',
      ];
      for (let i = 0; i < 28; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 70 + rand() * 170;
        const g = ctx.createRadialGradient(x, y, 5, x, y, r);
        g.addColorStop(0, nebulaColors[i % nebulaColors.length]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }

      // Crisp stars
      for (let s = 0; s < 1400; s++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = rand() > 0.94 ? 1.8 + rand() * 1.4 : 0.6 + rand() * 0.9;
        const tint = rand();
        ctx.fillStyle =
          tint > 0.85
            ? 'rgba(190, 240, 255, 0.95)'
            : tint > 0.72
              ? 'rgba(255, 228, 165, 0.95)'
              : 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      return finalizeTexture(canvas, true, 1, 1);
    });
  }

  /**
   * Soft glowing circular particle sprite for twinkling sparkles & mist.
   */
  public getSparkleSprite(): THREE.CanvasTexture {
    return this.getOrCreate('sparkle_sprite', () => {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const c = size / 2;

      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.28, 'rgba(255,250,235,0.8)');
      g.addColorStop(0.65, 'rgba(255,240,200,0.18)');
      g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);

      // Subtle 4-point star cross for twinkle
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c, 4);
      ctx.lineTo(c, size - 4);
      ctx.moveTo(4, c);
      ctx.lineTo(size - 4, c);
      ctx.stroke();

      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    });
  }

  public disposeAll(): void {
    for (const val of this.cache.values()) {
      if (val instanceof THREE.Texture) {
        val.dispose();
      } else {
        val.map.dispose();
        val.bumpMap.dispose();
        val.roughnessMap.dispose();
      }
    }
    this.cache.clear();
  }
}

export const TextureLibrary = new TextureLibraryImpl();
