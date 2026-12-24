export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  glow: boolean;
  rotation: number;
  rotSpeed: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface SonarWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private sonarWaves: SonarWave[] = [];

  public spawnRockDebris(x: number, y: number, color: string, count = 8): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 140;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 3 + Math.random() * 5,
        color,
        alpha: 1,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        gravity: 380,
        glow: false,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
      });
    }
  }

  public spawnSparkBurst(x: number, y: number, color: string, count = 16): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 80 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.5 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 0.3 + Math.random() * 0.3,
        maxLife: 0.6,
        gravity: 110,
        glow: true,
        rotation: 0,
        rotSpeed: 0,
      });
    }
  }

  public spawnThrusterSmoke(x: number, y: number): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + 14,
      vx: (Math.random() - 0.5) * 30,
      vy: 60 + Math.random() * 60,
      size: 4 + Math.random() * 5,
      color: Math.random() > 0.4 ? '#fb923c' : '#71717a',
      alpha: 0.85,
      life: 0.25 + Math.random() * 0.2,
      maxLife: 0.45,
      gravity: -20,
      glow: true,
      rotation: 0,
      rotSpeed: 0,
    });
  }

  public spawnExplosion(x: number, y: number, color: string): void {
    this.spawnSparkBurst(x, y, color, 28);
    this.spawnRockDebris(x, y, '#27272a', 14);
  }

  public spawnSonarWave(x: number, y: number, maxRadiusPx: number): void {
    this.sonarWaves.push({
      x,
      y,
      radius: 12,
      maxRadius: maxRadiusPx,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  public spawnFloatingText(x: number, y: number, text: string, color = '#fbbf24', scale = 1): void {
    this.texts.push({
      x,
      y,
      vy: -48,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
      scale,
    });
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotSpeed * dt;
      p.alpha = Math.max(0, p.life / p.maxLife);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 0.95;
    }

    for (let i = this.sonarWaves.length - 1; i >= 0; i--) {
      const w = this.sonarWaves[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.sonarWaves.splice(i, 1);
        continue;
      }
      const progress = 1 - w.life / w.maxLife;
      w.radius = 12 + (w.maxRadius - 12) * (1 - Math.pow(1 - progress, 2));
    }
  }

  public render(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const p of this.particles) {
      const sx = p.x - camX;
      const sy = p.y - camY;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.rotation);
      if (p.glow) {
        ctx.globalAlpha = p.alpha * 0.35;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size, p.size * 2, p.size * 2);
      }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }

    for (const w of this.sonarWaves) {
      const alpha = Math.max(0, w.life / w.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(37, 99, 235, ${alpha * 0.9})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w.x - camX, w.y - camY, w.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(147, 197, 253, ${alpha * 0.45})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w.x - camX, w.y - camY, w.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const t of this.texts) {
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(14 * t.scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#09090b';
      ctx.fillText(t.text, t.x - camX + 1, t.y - camY + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x - camX, t.y - camY);
      ctx.restore();
    }
  }
}

