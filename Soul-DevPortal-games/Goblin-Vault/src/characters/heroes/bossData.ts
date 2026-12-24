import type { BossDef } from '../../types/characters';
import { getWaveScaling } from './heroData';

export const BOSS_ROSTER: BossDef[] = [
  {
    id: 'sir_alistair',
    name: 'Sir Alistair',
    title: 'The Gilded Paladin',
    hpMultiplier: 7.8,
    speed: 0.098,
    armor: 0.38,
    goldMultiplier: 10.0,
    accentColor: '#F5C768',
    cloakColor: '#8B1E1E',
    auraColor: 'rgba(245, 199, 104, 0.35)',
    traitLabel: 'Heavy Plate · High Bounty',
  },
  {
    id: 'vespera',
    name: 'Archmage Vespera',
    title: 'The Ash-Witch',
    hpMultiplier: 7.2,
    speed: 0.122,
    armor: 0.2,
    goldMultiplier: 11.5,
    accentColor: '#C084FC',
    cloakColor: '#3B0764',
    auraColor: 'rgba(155, 107, 255, 0.35)',
    traitLabel: 'Swift Stride · Gem Hoarder',
  },
  {
    id: 'warlord_kragg',
    name: 'Warlord Kragg',
    title: 'Ironbreaker Champion',
    hpMultiplier: 9.2,
    speed: 0.092,
    armor: 0.45,
    goldMultiplier: 13.0,
    accentColor: '#F97316',
    cloakColor: '#451A03',
    auraColor: 'rgba(249, 115, 22, 0.35)',
    traitLabel: 'Fortified Bulk · Massive Chest',
  },
  {
    id: 'inquisitor_aurelius',
    name: 'High Inquisitor Aurelius',
    title: 'Sunblade Zealot',
    hpMultiplier: 8.6,
    speed: 0.106,
    armor: 0.35,
    goldMultiplier: 14.0,
    accentColor: '#FDE047',
    cloakColor: '#713F12',
    auraColor: 'rgba(253, 224, 71, 0.35)',
    traitLabel: 'Relentless Pace · Royal Treasury',
  },
  {
    id: 'grand_paladin_solon',
    name: 'Grand Paladin Solon',
    title: 'Vault Conqueror',
    hpMultiplier: 10.5,
    speed: 0.102,
    armor: 0.44,
    goldMultiplier: 16.5,
    accentColor: '#FB7185',
    cloakColor: '#4C0519',
    auraColor: 'rgba(251, 113, 133, 0.38)',
    traitLabel: 'Apex Boss · Guaranteed Relic Roll',
  },
];

export const HEROES_PER_BOSS_WAVE = 8;

export function getBossForWave(waveNumber: number): BossDef {
  const bossIndex = Math.max(0, waveNumber - 1) % BOSS_ROSTER.length;
  return BOSS_ROSTER[bossIndex];
}

export function computeBossHp(boss: BossDef, waveNumber: number, floorCount: number): number {
  const wave = getWaveScaling(waveNumber);
  const depthScale = 1 + (floorCount - 1) * 0.38;
  // Exponential +14% compounding boss fortitude per wave on top of standard wave HP scaling
  const bossWaveBonus = Math.pow(1.14, Math.max(0, Math.floor(waveNumber) - 1));
  return Math.round(70 * wave.hpMultiplier * depthScale * bossWaveBonus * boss.hpMultiplier);
}

export function computeBossArmor(boss: BossDef, waveNumber: number): number {
  const wave = getWaveScaling(waveNumber);
  return Math.min(0.75, boss.armor + wave.armorBonus * 0.85);
}

export function computeBossSpeed(boss: BossDef, waveNumber: number): number {
  const wave = getWaveScaling(waveNumber);
  return boss.speed * Math.min(1.3, 1 + (wave.speedMultiplier - 1) * 0.7);
}

export function computeBossGold(boss: BossDef, waveNumber: number, floorCount: number): number {
  const wave = getWaveScaling(waveNumber);
  const depthScale = 1 + (floorCount - 1) * 0.44;
  return Math.round(15 * wave.goldMultiplier * depthScale * boss.goldMultiplier);
}
