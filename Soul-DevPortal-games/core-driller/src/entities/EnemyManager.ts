import { AudioSynth } from '../engine/AudioSynth';
import { Camera } from '../engine/Camera';
import { TILE_META, TileId } from '../world/TileTypes';
import {
  SURFACE_ROWS,
  TILE_SIZE,
  WORLD_COLS,
  WORLD_ROWS,
  WorldGenerator,
  rowToMeters,
} from '../world/WorldGenerator';
import { DrillRig } from './DrillRig';
import { ParticleSystem } from './ParticleSystem';

export type EnemyKind = 'beetle' | 'wisp' | 'lurker';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  reward: number;
  radius: number;
  hitFlash: number;
  attackCooldown: number;
  radarRevealTimer: number;
  animPhase: number;
}

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  fromPlayer: boolean;
  life: number;
  color: string;
}

export interface EnemyKillEvent {
  reward: number;
  fuelBonus: number;
}

export class EnemyManager {
  private enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private nextId = 1;

  public populateFromWorld(world: WorldGenerator): void {
    this.enemies = [];
    this.bolts = [];

    for (let r = SURFACE_ROWS + 14; r < WORLD_ROWS - 4; r += 3) {
      const m = rowToMeters(r);
      for (let c = 2; c < WORLD_COLS - 2; c += 2) {
        const tile = world.getTile(c, r);
        if (tile !== TileId.AIR) continue;

        // Spawn in open caverns with ~22% density
        if (Math.random() > 0.22) continue;

        let kind: EnemyKind = 'beetle';
        let hp = 24;
        let damage = 14;
        let reward = 45;
        let radius = 14;

        if (m >= 420) {
          kind = 'lurker';
          hp = 85;
          damage = 28;
          reward = 320;
          radius = 16;
        } else if (m >= 260) {
          kind = 'wisp';
          hp = 48;
          damage = 20;
          reward = 140;
          radius = 14;
        }

        this.enemies.push({
          id: this.nextId++,
          kind,
          x: c * TILE_SIZE + TILE_SIZE / 2,
          y: r * TILE_SIZE + TILE_SIZE / 2,
          vx: (Math.random() > 0.5 ? 1 : -1) * 45,
          vy: 0,
          hp,
          maxHp: hp,
          damage,
          reward,
          radius,
          hitFlash: 0,
          attackCooldown: 1 + Math.random(),
          radarRevealTimer: 0,
          animPhase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  public revealInRadius(x: number, y: number, radiusPx: number): void {
    const rSq = radiusPx * radiusPx;
    for (const e of this.enemies) {
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) {
        e.radarRevealTimer = 5.5;
      }
    }
  }

  public firePlayerBolt(x: number, y: number, dirX: number, dirY: number, damage: number): void {
    const len = Math.hypot(dirX, dirY) || 1;
    const speed = 560;
    this.bolts.push({
      x,
      y,
      vx: (dirX / len) * speed,
      vy: (dirY / len) * speed,
      damage,
      fromPlayer: true,
      life: 0.9,
      color: '#60a5fa',
    });
  }

  public update(
    dt: number,
    world: WorldGenerator,
    rig: DrillRig,
    particles: ParticleSystem,
    audio: AudioSynth,
    camera: Camera,
    hazardResist: number,
    onEnemyKilled: (ev: EnemyKillEvent) => void
  ): void {
    // Update enemies near the rig
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      if (e.radarRevealTimer > 0) e.radarRevealTimer -= dt;
      e.animPhase += dt * 6;

      const dx = rig.x - e.x;
      const dy = rig.y - e.y;
      const dist = Math.hypot(dx, dy);

      // Skip simulation for very distant enemies
      if (dist > 900) continue;

      const rigAboveGround = rig.getRow() < SURFACE_ROWS;

      if (e.kind === 'beetle') {
        const speed = !rigAboveGround && dist < 210 ? 85 : 42;
        if (!rigAboveGround && dist < 210 && Math.abs(dx) > 8) {
          e.vx = Math.sign(dx) * speed;
        }
        const nextX = e.x + e.vx * dt;
        const checkCol = Math.floor((nextX + Math.sign(e.vx) * e.radius) / TILE_SIZE);
        const curRow = Math.floor(e.y / TILE_SIZE);
        if (TILE_META[world.getTile(checkCol, curRow)].isSolid) {
          e.vx = -e.vx;
        } else {
          e.x = nextX;
        }
      } else {
        // Wisp & Lurker float and pursue when rig is underground & nearby
        if (!rigAboveGround && dist < 260) {
          const chaseSpeed = e.kind === 'lurker' ? 95 : 58;
          const desiredDist = e.kind === 'wisp' ? 120 : 10;
          if (dist > desiredDist) {
            e.vx = (dx / dist) * chaseSpeed;
            e.vy = (dy / dist) * chaseSpeed;
          } else {
            e.vx *= 0.9;
            e.vy *= 0.9;
          }

          // Crystal Wisp shoots telegraphed shard bolt
          if (e.kind === 'wisp' && e.attackCooldown <= 0 && dist < 240) {
            e.attackCooldown = 2.1;
            this.bolts.push({
              x: e.x,
              y: e.y,
              vx: (dx / dist) * 260,
              vy: (dy / dist) * 260,
              damage: 14,
              fromPlayer: false,
              life: 1.4,
              color: '#f43f5e',
            });
          }
        } else {
          e.vx = Math.cos(e.animPhase * 0.4) * 24;
          e.vy = Math.sin(e.animPhase * 0.5) * 18;
        }

        const nx = e.x + e.vx * dt;
        const ny = e.y + e.vy * dt;
        if (!TILE_META[world.getTile(Math.floor(nx / TILE_SIZE), Math.floor(e.y / TILE_SIZE))].isSolid) {
          e.x = nx;
        }
        if (!TILE_META[world.getTile(Math.floor(e.x / TILE_SIZE), Math.floor(ny / TILE_SIZE))].isSolid) {
          e.y = ny;
        }
      }

      // Contact damage to rig
      if (!rigAboveGround && dist < e.radius + 16 && e.attackCooldown <= 0) {
        e.attackCooldown = 0.85;
        const dmg = Math.max(2, Math.round(e.damage * (1 - hazardResist)));
        rig.hull = Math.max(0, rig.hull - dmg);
        rig.damageFlash = 0.22;
        audio.playExplosion();
        camera.addTrauma(0.35);
        particles.spawnFloatingText(rig.x, rig.y - 22, `-${dmg} HIT`, '#ef4444');
      }
    }

    // Update bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bolts.splice(i, 1);
        continue;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const tile = world.getTile(Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE));
      if (TILE_META[tile].isSolid) {
        particles.spawnSparkBurst(b.x, b.y, b.color, 5);
        this.bolts.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        let hit = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (Math.hypot(b.x - e.x, b.y - e.y) <= e.radius + 6) {
            e.hp -= b.damage;
            e.hitFlash = 0.12;
            e.x += Math.sign(b.vx) * 6;
            particles.spawnSparkBurst(b.x, b.y, '#60a5fa', 8);
            audio.playEnemyHit();
            hit = true;

            if (e.hp <= 0) {
              particles.spawnExplosion(e.x, e.y, e.kind === 'wisp' ? '#38bdf8' : '#fb923c');
              particles.spawnFloatingText(e.x, e.y - 12, `+$${e.reward} +6L`, '#fbbf24', 1.05);
              audio.playOreCollect(e.reward);
              camera.addTrauma(0.2);
              onEnemyKilled({ reward: e.reward, fuelBonus: 6 });
              this.enemies.splice(j, 1);
            }
            break;
          }
        }
        if (hit) {
          this.bolts.splice(i, 1);
        }
      } else {
        // Enemy bolt vs Rig
        if (rig.getRow() >= SURFACE_ROWS && Math.hypot(b.x - rig.x, b.y - rig.y) <= 18) {
          const dmg = Math.max(2, Math.round(b.damage * (1 - hazardResist)));
          rig.hull = Math.max(0, rig.hull - dmg);
          rig.damageFlash = 0.2;
          particles.spawnSparkBurst(b.x, b.y, '#f43f5e', 8);
          particles.spawnFloatingText(rig.x, rig.y - 22, `-${dmg} SHOT`, '#ef4444');
          audio.playEnemyHit();
          this.bolts.splice(i, 1);
        }
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    world: WorldGenerator,
    rig: DrillRig,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    const rigCol = rig.getCol();
    const rigRow = rig.getRow();

    for (const e of this.enemies) {
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) continue;

      const ec = Math.floor(e.x / TILE_SIZE);
      const er = Math.floor(e.y / TILE_SIZE);
      const distTiles = Math.hypot(ec - rigCol, er - rigRow);
      const lit = distTiles <= 3.6 || world.revealed[er * WORLD_COLS + ec] === 1;
      const radar = e.radarRevealTimer > 0;

      if (!lit && !radar) continue;

      ctx.save();
      ctx.translate(sx, sy);

      if (!lit && radar) {
        // Radar enemy blip through solid rock
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + Math.sin(e.animPhase) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (e.kind === 'beetle') {
        // Armored Tunnel Beetle
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#78350f';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 2, 13, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing eyes
        const eyeX = e.vx >= 0 ? 6 : -6;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(eyeX - 2, -2, 4, 3);
      } else if (e.kind === 'wisp') {
        // Floating Crystal Wisp
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(e.animPhase * 0.35);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#0284c7';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(11, 0);
        ctx.lineTo(0, 13);
        ctx.lineTo(-11, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Magma Lurker
        ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#991b1b';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-6, -3, 4, 3);
        ctx.fillRect(2, -3, 4, 3);
      }

      // Health bar if damaged
      if (e.hp < e.maxHp) {
        const pct = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-12, -20, 24, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-12, -20, 24 * pct, 4);
      }

      ctx.restore();
    }

    // Bolts
    for (const b of this.bolts) {
      const sx = b.x - camX;
      const sy = b.y - camY;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(sx, sy, b.fromPlayer ? 4.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
