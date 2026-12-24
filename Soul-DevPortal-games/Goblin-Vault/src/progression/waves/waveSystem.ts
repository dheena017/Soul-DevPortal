import type { BossDef, HeroArchetypeId } from '../../types/characters';
import { BOSS_ROSTER, getBossForWave } from '../../characters/heroes/bossData';
import { HERO_ARCHETYPE_LIST, getWaveScaling } from '../../characters/heroes/heroData';
import { getVaultBonusHp } from '../vault/vaultUpgradeData';

export type WaveModifierId =
  | 'standard'
  | 'armored_phalanx'
  | 'swift_raiders'
  | 'treasure_caravan'
  | 'arcane_escort'
  | 'blood_moon';

export interface WaveModifierDef {
  id: WaveModifierId;
  name: string;
  shortLabel: string;
  description: string;
  accentColor: string;
  hpMult: number;
  armorBonus: number;
  speedMult: number;
  goldMult: number;
  eliteBonus: number;
  extraGems: number;
}

export const WAVE_MODIFIERS: Record<WaveModifierId, WaveModifierDef> = {
  standard: {
    id: 'standard',
    name: 'Standard Raid',
    shortLabel: 'Standard',
    description: 'Balanced guild raiding party testing your dungeon defenses.',
    accentColor: '#A89F91',
    hpMult: 1.0,
    armorBonus: 0,
    speedMult: 1.0,
    goldMult: 1.0,
    eliteBonus: 0,
    extraGems: 0,
  },
  armored_phalanx: {
    id: 'armored_phalanx',
    name: 'Iron Phalanx',
    shortLabel: 'Armored',
    description: 'Heavy-plated raiders (+10% Armor). Counter with Lightning Coils & Sawblade Shred.',
    accentColor: '#94A3B8',
    hpMult: 1.08,
    armorBonus: 0.1,
    speedMult: 0.94,
    goldMult: 1.15,
    eliteBonus: 0.04,
    extraGems: 0,
  },
  swift_raiders: {
    id: 'swift_raiders',
    name: 'Swift Raiders',
    shortLabel: 'Swift',
    description: 'Fast-marching vanguard (+16% Speed). Slow them with Frost Runes & Boulder Stuns.',
    accentColor: '#38BDF8',
    hpMult: 1.04,
    armorBonus: 0,
    speedMult: 1.16,
    goldMult: 1.12,
    eliteBonus: 0.03,
    extraGems: 0,
  },
  treasure_caravan: {
    id: 'treasure_caravan',
    name: 'Gilded Caravan',
    shortLabel: 'Bounty +45%',
    description: 'Gold-laden expedition (+45% GP yield, +12% HP). Ideal for sweeping coins!',
    accentColor: '#F5C768',
    hpMult: 1.12,
    armorBonus: 0.03,
    speedMult: 1.0,
    goldMult: 1.45,
    eliteBonus: 0.05,
    extraGems: 0,
  },
  arcane_escort: {
    id: 'arcane_escort',
    name: 'Arcane Escort',
    shortLabel: 'Arcane',
    description: 'Reinforced spellcasters (+15% HP, +25% GP). Watch for Battle Cleric heals.',
    accentColor: '#C084FC',
    hpMult: 1.15,
    armorBonus: 0.04,
    speedMult: 1.04,
    goldMult: 1.25,
    eliteBonus: 0.06,
    extraGems: 0,
  },
  blood_moon: {
    id: 'blood_moon',
    name: 'Milestone Siege',
    shortLabel: 'Siege Wave',
    description: 'Major 5-wave siege (+20% HP, high Elite chance) with guaranteed bonus Vault Gems!',
    accentColor: '#F87171',
    hpMult: 1.2,
    armorBonus: 0.06,
    speedMult: 1.06,
    goldMult: 1.5,
    eliteBonus: 0.12,
    extraGems: 2,
  },
};

export interface WaveBlueprint {
  waveNumber: number;
  tierIndex: number;
  tierName: string;
  modifier: WaveModifierDef;
  raiderCount: number;
  hpMultiplier: number;
  armorBonus: number;
  speedMultiplier: number;
  eliteChance: number;
  goldMultiplier: number;
  spawnInterval: number;
  clearGoldBonus: number;
  clearGemBonus: number;
  bossDef: BossDef;
  eligibleHeroIds: HeroArchetypeId[];
  isMilestoneWave: boolean;
}

const ROTATING_MODIFIERS: WaveModifierId[] = [
  'swift_raiders',
  'armored_phalanx',
  'treasure_caravan',
  'arcane_escort',
];

export function getWaveModifier(waveNumber: number): WaveModifierDef {
  const w = Math.max(1, Math.floor(waveNumber));
  if (w === 1) return WAVE_MODIFIERS.standard;
  if (w % 5 === 0) return WAVE_MODIFIERS.blood_moon;
  const idx = (w - 2) % ROTATING_MODIFIERS.length;
  return WAVE_MODIFIERS[ROTATING_MODIFIERS[idx]];
}

export function getVaultMaxIntegrity(
  _floorCount: number,
  waveNumber = 1,
  vaultUpgradeLevel = 0
): number {
  return (
    10 +
    Math.max(0, Math.floor(waveNumber) - 1) * 2 +
    getVaultBonusHp(vaultUpgradeLevel)
  );
}

/**
 * Computes the complete tactical blueprint for any dungeon wave.
 */
export function getWaveBlueprint(waveNumber: number, floorCount: number): WaveBlueprint {
  const w = Math.max(1, Math.floor(waveNumber));
  const base = getWaveScaling(w);
  const modifier = getWaveModifier(w);
  const isMilestoneWave = w % 5 === 0;

  // Squad size starts at 6 on Wave 1 and scales up cleanly to 16 raiders + Boss
  const raiderCount = Math.min(16, 6 + Math.floor((w - 1) * 0.75));
  const hpMultiplier = base.hpMultiplier * modifier.hpMult;
  const armorBonus = Math.min(0.32, base.armorBonus + modifier.armorBonus);
  const speedMultiplier = Math.min(1.52, base.speedMultiplier * modifier.speedMult);
  const eliteChance = w < 3 ? 0 : Math.min(0.45, base.eliteChance + modifier.eliteBonus);
  const goldMultiplier = base.goldMultiplier * modifier.goldMult;

  // Tighter spawn pacing as waves and floor depth increase
  const spawnInterval = Math.max(
    0.72,
    1.85 - Math.min(0.65, (w - 1) * 0.04) - Math.min(0.38, (floorCount - 1) * 0.08)
  );

  // Substantial Wave Clear treasury bounty
  const depthFactor = 1 + Math.max(0, floorCount - 1) * 0.45;
  const clearGoldBonus = Math.round(55 * goldMultiplier * depthFactor);
  const clearGemBonus = isMilestoneWave ? Math.max(2, Math.floor(w / 5) + 1) : 0;

  const bossDef = getBossForWave(w);
  const eligibleHeroIds = HERO_ARCHETYPE_LIST.filter((h) => h.minWave <= w).map((h) => h.id);

  return {
    waveNumber: w,
    tierIndex: base.tierIndex,
    tierName: base.tierName,
    modifier,
    raiderCount,
    hpMultiplier,
    armorBonus,
    speedMultiplier,
    eliteChance,
    goldMultiplier,
    spawnInterval,
    clearGoldBonus,
    clearGemBonus,
    bossDef,
    eligibleHeroIds,
    isMilestoneWave,
  };
}

/**
 * Generates an upcoming multi-wave forecast for the Wave Intel modal.
 */
export function getUpcomingWaveForecast(
  startWave: number,
  floorCount: number,
  count = 5
): WaveBlueprint[] {
  const list: WaveBlueprint[] = [];
  for (let i = 0; i < count; i++) {
    list.push(getWaveBlueprint(startWave + i, floorCount));
  }
  return list;
}

export function getNextMilestoneWave(waveNumber: number): {
  wave: number;
  bossName: string;
} {
  const nextFive = Math.ceil((waveNumber + 0.1) / 5) * 5;
  const boss = BOSS_ROSTER[(nextFive - 1) % BOSS_ROSTER.length];
  return { wave: nextFive, bossName: boss.name };
}
