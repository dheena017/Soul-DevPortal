import type { FloatingText, Particle } from '../../types/elements';

const MAX_PARTICLES = 180;
const MAX_FLOATING_TEXTS = 42;

export function spawnBurstParticles(
  particles: Particle[],
  floorIndex: number,
  x: number,
  yOffset: number,
  color: string,
  count: number,
  reducedMotion: boolean
): void {
  const actualCount = reducedMotion ? Math.min(3, count) : count;
  for (let i = 0; i < actualCount; i++) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    const angle = -Math.PI * (0.15 + Math.random() * 0.7);
    const speed = 0.08 + Math.random() * 0.22;
    particles.push({
      floorIndex,
      x,
      yOffset,
      vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1),
      vy: 45 + Math.random() * 85,
      size: 2.2 + Math.random() * 2.8,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.75,
      gravity: 220,
    });
  }
}

export function spawnFloatingText(
  texts: FloatingText[],
  floorIndex: number,
  x: number,
  yOffset: number,
  text: string,
  color: string,
  scale = 1
): void {
  if (texts.length >= MAX_FLOATING_TEXTS) {
    texts.shift();
  }
  texts.push({
    floorIndex,
    x: x + (Math.random() - 0.5) * 0.025,
    yOffset,
    text,
    color,
    life: 0.85,
    maxLife: 0.85,
    scale,
  });
}

export function updateVfx(
  dt: number,
  particles: Particle[],
  texts: FloatingText[]
): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.vy -= p.gravity * dt;
    p.yOffset = Math.max(2, p.yOffset + p.vy * dt);
  }

  for (let i = texts.length - 1; i >= 0; i--) {
    const t = texts[i];
    t.life -= dt;
    if (t.life <= 0) {
      texts.splice(i, 1);
      continue;
    }
    t.yOffset += 28 * dt;
  }
}
