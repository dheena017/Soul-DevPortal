import type { HeroArchetypeDef, HeroArchetypeId } from '../../types/characters';

export const HERO_ARCHETYPES: Record<HeroArchetypeId, HeroArchetypeDef> = {
  squire: {
    id: 'squire',
    name: 'Guild Squire',
    title: 'Eager Rookie',
    baseHp: 64,
    speed: 0.16,
    armor: 0.1,
    goldMultiplier: 1.0,
    minWave: 1,
    accentColor: '#9CA3AF',
    cloakColor: '#3B6E8C',
    weapon: 'sword',
  },
  rogue: {
    id: 'rogue',
    name: 'Shadow Rogue',
    title: 'Swift Cutpurse',
    baseHp: 50,
    speed: 0.245,
    armor: 0.04,
    goldMultiplier: 1.5,
    minWave: 2,
    accentColor: '#4ADE80',
    cloakColor: '#2B3A32',
    weapon: 'dagger',
  },
  knight: {
    id: 'knight',
    name: 'Iron Knight',
    title: 'Armored Vanguard',
    baseHp: 138,
    speed: 0.118,
    armor: 0.42,
    goldMultiplier: 1.95,
    minWave: 3,
    accentColor: '#D4D4D8',
    cloakColor: '#7F1D1D',
    weapon: 'halberd',
  },
  cleric: {
    id: 'cleric',
    name: 'Battle Cleric',
    title: 'Field Healer',
    baseHp: 104,
    speed: 0.145,
    armor: 0.22,
    goldMultiplier: 2.05,
    minWave: 5,
    accentColor: '#FDE68A',
    cloakColor: '#A16207',
    weapon: 'mace',
    healsAllies: true,
  },
  mage: {
    id: 'mage',
    name: 'Arcane Mage',
    title: 'High Bounty',
    baseHp: 90,
    speed: 0.18,
    armor: 0.12,
    goldMultiplier: 2.65,
    minWave: 7,
    accentColor: '#A78BFA',
    cloakColor: '#4C1D95',
    weapon: 'staff',
  },
};

export const HERO_ARCHETYPE_LIST = Object.values(HERO_ARCHETYPES);

export function pickHeroArchetype(waveNumber: number): HeroArchetypeDef {
  const eligible = HERO_ARCHETYPE_LIST.filter((h) => h.minWave <= waveNumber);
  const weights = eligible.map((_, idx) => 1 + idx * 0.55);
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < eligible.length; i++) {
    r -= weights[i];
    if (r <= 0) return eligible[i];
  }
  return eligible[0];
}

export interface WaveScalingProfile {
  waveNumber: number;
  tierIndex: number;
  tierName: string;
  hpMultiplier: number;
  armorBonus: number;
  speedMultiplier: number;
  eliteChance: number;
  goldMultiplier: number;
}

const WAVE_TIER_NAMES = [
  'Guild Raiders',
  'Iron Vanguard',
  'Royal Crusade',
  'Obsidian Legion',
  'Mythic Siege',
] as const;

/**
 * Strictly monotonic compounding wave-by-wave threat scaling:
 * - Every single wave compounds hero HP by +38% continuously (never resets on higher cycles)
 * - Every 5 waves unlocks a new Wave Tier adding a +50% HP milestone surge
 * - Armor (+2%/wave) and march speed (+2.5%/wave) rise alongside HP
 * - From Wave 3+, Veteran Elites spawn with 1.85x HP and 2.2x GP bounty
 */
export function getWaveScaling(waveNumber: number): WaveScalingProfile {
  const w = Math.max(1, Math.floor(waveNumber));
  const cycleIndex = Math.floor((w - 1) / 25);
  const cycleWave = ((w - 1) % 25) + 1;
  const localTierIndex = Math.floor((cycleWave - 1) / 5);
  const totalTierIndex = Math.floor((w - 1) / 5);
  const baseTierName =
    WAVE_TIER_NAMES[Math.min(localTierIndex, WAVE_TIER_NAMES.length - 1)];
  const tierName = cycleIndex > 0 ? `${baseTierName} (Cycle ${cycleIndex + 1})` : baseTierName;

  // Rookie grace: the first two waves are softer so a single starting Spike Pit
  // plus some tapping can hold the line while new players learn the controls.
  const rookieGrace = w === 1 ? 0.6 : w === 2 ? 0.8 : 1;
  const hpMultiplier = Math.pow(1.38, w - 1) * (1 + totalTierIndex * 0.5) * rookieGrace;
  const armorBonus = Math.min(0.55, (w - 1) * 0.02);
  const speedMultiplier = Math.min(1.75, 1 + (w - 1) * 0.025);
  const eliteChance = w < 3 ? 0 : Math.min(0.65, 0.15 + (w - 3) * 0.03);
  const goldMultiplier = Math.pow(1.28, w - 1) * (1 + totalTierIndex * 0.35);

  return {
    waveNumber: w,
    tierIndex: totalTierIndex,
    tierName,
    hpMultiplier,
    armorBonus,
    speedMultiplier,
    eliteChance,
    goldMultiplier,
  };
}

export function computeHeroHp(
  archetype: HeroArchetypeDef,
  waveNumber: number,
  floorCount: number,
  isElite = false
): number {
  const wave = getWaveScaling(waveNumber);
  const depthScale = 1 + (floorCount - 1) * 0.34;
  const eliteMult = isElite ? 1.85 : 1;
  return Math.round(archetype.baseHp * wave.hpMultiplier * depthScale * eliteMult);
}

export function computeHeroArmor(
  archetype: HeroArchetypeDef,
  waveNumber: number,
  isElite = false
): number {
  const wave = getWaveScaling(waveNumber);
  return Math.min(0.72, archetype.armor + wave.armorBonus + (isElite ? 0.06 : 0));
}

export function computeHeroSpeed(
  archetype: HeroArchetypeDef,
  waveNumber: number
): number {
  const wave = getWaveScaling(waveNumber);
  return archetype.speed * wave.speedMultiplier;
}

export function computeHeroBaseGold(
  archetype: HeroArchetypeDef,
  waveNumber: number,
  floorCount: number,
  isElite = false
): number {
  const wave = getWaveScaling(waveNumber);
  const depthBonus = 1 + (floorCount - 1) * 0.42;
  const eliteMult = isElite ? 2.2 : 1;
  return Math.round(
    13 * archetype.goldMultiplier * wave.goldMultiplier * depthBonus * eliteMult
  );
}
