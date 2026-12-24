import { BOSS_BY_WAVE, CAMPAIGN_WAVES, DIFFS, ENEMIES, type DiffId, type EnemyId, type ModId } from './data';

export type Side = -1 | 1; // -1 = comes from the left, 1 = comes from the right
export interface Spawn { t: number; id: EnemyId; side: Side }
export interface WavePlan { spawns: Spawn[]; pattern: string; boss: EnemyId | null; mod: ModId | null }

// Small seeded RNG so a wave's preview matches what actually spawns.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POOL: EnemyId[] = ['grunt', 'runner', 'goblinArcher', 'bat', 'brute', 'climber', 'bomber', 'shaman', 'siege', 'wyvern', 'knight'];

export function bossForWave(n: number): EnemyId | null {
  if (BOSS_BY_WAVE[n]) return BOSS_BY_WAVE[n];
  if (n > CAMPAIGN_WAVES && n % 10 === 0) {
    const list: EnemyId[] = ['ogre', 'dragon', 'lich'];
    return list[(n / 10) % 3];
  }
  return null;
}

export function buildWave(n: number, diff: DiffId, seed: number): WavePlan {
  const r = rng(seed * 7919 + n * 104729);
  const d = DIFFS[diff];
  let budget = (10 + n * 6.5 + n * n * 0.28) * d.budget;
  // wave event (never on boss waves, never in the first waves)
  const MOD_IDS: ModId[] = ['fog', 'gold', 'armored', 'swarm', 'bloodmoon', 'haste'];
  const modRoll = r();
  const modPick = MOD_IDS[Math.floor(r() * MOD_IDS.length)];
  const mod: ModId | null = n >= 4 && !bossForWave(n) && modRoll < 0.45 ? modPick : null;
  if (mod === 'swarm') budget *= 1.4;
  const avail = POOL.filter((id) => ENEMIES[id].unlockWave <= n);

  const patterns = n <= 2 ? ['both'] : ['both', 'both', 'left', 'right', 'alternate', 'pincer'];
  const pattern = n === 1 ? 'left' : patterns[Math.floor(r() * patterns.length)];

  const spawns: Spawn[] = [];
  let t = 0.5;
  const gap = Math.max(0.32, 1.15 - n * 0.025);
  let i = 0;
  while (budget > 0) {
    // Newer enemies get more weight as waves go up.
    let total = 0;
    const weights = avail.map((id) => {
      const e = ENEMIES[id];
      const age = n - e.unlockWave;
      const w = id === 'grunt' ? Math.max(1, 6 - n * 0.2) : 1 + Math.min(age, 6) * 0.5;
      total += w;
      return w;
    });
    let pick = r() * total;
    let id: EnemyId = avail[0];
    for (let k = 0; k < avail.length; k++) {
      pick -= weights[k];
      if (pick <= 0) { id = avail[k]; break; }
    }
    const cost = ENEMIES[id].cost;
    if (cost > budget && budget < 1) break;
    budget -= cost;

    let side: Side;
    switch (pattern) {
      case 'left': side = r() < 0.85 ? -1 : 1; break;
      case 'right': side = r() < 0.85 ? 1 : -1; break;
      case 'alternate': side = Math.floor(i / 4) % 2 === 0 ? -1 : 1; break;
      case 'pincer': side = i % 2 === 0 ? -1 : 1; break;
      default: side = r() < 0.5 ? -1 : 1;
    }
    // Clumps: occasionally send a burst.
    const burst = r() < 0.18;
    t += burst ? gap * 0.25 : gap * (0.6 + r() * 0.8);
    spawns.push({ t, id, side });
    i++;
  }

  // event: a gold thief sneaks in during some waves
  if (n >= 3 && r() < 0.3) spawns.push({ t: t * (0.3 + r() * 0.5), id: 'thief', side: r() < 0.5 ? -1 : 1 });

  const boss = bossForWave(n);
  if (boss) {
    const side: Side = r() < 0.5 ? -1 : 1;
    t += 2.5;
    spawns.push({ t, id: boss, side });
    for (let k = 0; k < 6; k++) spawns.push({ t: t + 0.6 + k * 0.5, id: avail[Math.min(avail.length - 1, 1 + (k % 3))], side: (k % 2 === 0 ? side : -side) as Side });
  }
  spawns.sort((a, b) => a.t - b.t);
  return { spawns, pattern, boss, mod };
}

export function previewCounts(plan: WavePlan) {
  const left: Partial<Record<EnemyId, number>> = {};
  const right: Partial<Record<EnemyId, number>> = {};
  for (const s of plan.spawns) {
    const m = s.side === -1 ? left : right;
    m[s.id] = (m[s.id] ?? 0) + 1;
  }
  return { left, right };
}
