export type UpgradeKey = 'drill' | 'fuel' | 'cargo' | 'hull' | 'radar' | 'weapon';

export interface UpgradeLevels {
  drill: number;
  fuel: number;
  cargo: number;
  hull: number;
  radar: number;
  weapon: number;
}

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costGrowth: number;
  formatStat: (level: number) => string;
}

export interface ComputedStats {
  drillSpeed: number;
  drillTier: number;
  maxFuel: number;
  thrusterBurnMult: number;
  maxCargo: number;
  maxHull: number;
  hazardResist: number;
  radarRadius: number;
  radarCooldown: number;
  weaponDamage: number;
  weaponCooldown: number;
}

export const MAX_UPGRADE_LEVEL = 8;

const CARGO_CAPACITIES = [25, 40, 60, 85, 115, 150, 190, 240];
const DRILL_TIERS = [1, 1, 2, 2, 3, 3, 4, 4];

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    key: 'drill',
    name: 'Drill Bit',
    description: 'Increases dig speed and unlocks harder rock tiers.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 120,
    costGrowth: 2.15,
    formatStat: (lvl) => `Tier ${DRILL_TIERS[lvl - 1]} • ${(1 + (lvl - 1) * 0.42).toFixed(1)}x Spd`,
  },
  {
    key: 'fuel',
    name: 'Fuel Tank',
    description: 'Expands fuel reserve and improves thruster efficiency.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 100,
    costGrowth: 2.05,
    formatStat: (lvl) => `${100 + (lvl - 1) * 45}L`,
  },
  {
    key: 'cargo',
    name: 'Cargo Bay',
    description: 'Increases maximum ore capacity per expedition.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 110,
    costGrowth: 2.1,
    formatStat: (lvl) => `${CARGO_CAPACITIES[lvl - 1]} Slots`,
  },
  {
    key: 'hull',
    name: 'Hull Armor',
    description: 'Boosts max hull HP and reduces hazard & fall damage.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 130,
    costGrowth: 2.1,
    formatStat: (lvl) => `${100 + (lvl - 1) * 40} HP`,
  },
  {
    key: 'radar',
    name: 'Radar Scanner',
    description: 'Widens sonar ore-scan radius and reduces cooldown.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 95,
    costGrowth: 1.95,
    formatStat: (lvl) => `${6 + (lvl - 1) * 2}m • ${(10 - (lvl - 1) * 0.85).toFixed(1)}s`,
  },
  {
    key: 'weapon',
    name: 'Plasma Cannon',
    description: 'Boosts bolt damage and fire rate against underground enemies.',
    maxLevel: MAX_UPGRADE_LEVEL,
    baseCost: 115,
    costGrowth: 2.05,
    formatStat: (lvl) => `${12 + (lvl - 1) * 8} Dmg • ${(0.42 - (lvl - 1) * 0.035).toFixed(2)}s`,
  },
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((d) => d.key === key)!;
  if (currentLevel >= def.maxLevel) return Infinity;
  return Math.round((def.baseCost * Math.pow(def.costGrowth, currentLevel - 1)) / 5) * 5;
}

export function computeStats(levels: UpgradeLevels): ComputedStats {
  const d = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.drill));
  const f = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.fuel));
  const c = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.cargo));
  const h = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.hull));
  const r = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.radar));
  const w = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, levels.weapon ?? 1));

  return {
    drillSpeed: 1 + (d - 1) * 0.42,
    drillTier: DRILL_TIERS[d - 1],
    maxFuel: 100 + (f - 1) * 45,
    thrusterBurnMult: Math.max(0.45, 1 - (f - 1) * 0.075),
    maxCargo: CARGO_CAPACITIES[c - 1],
    maxHull: 100 + (h - 1) * 40,
    hazardResist: Math.min(0.6, (h - 1) * 0.08),
    radarRadius: 5.5 + (r - 1) * 1.4,
    radarCooldown: Math.max(3.5, 10 - (r - 1) * 0.85),
    weaponDamage: 12 + (w - 1) * 8,
    weaponCooldown: Math.max(0.16, 0.42 - (w - 1) * 0.035),
  };
}

export interface RelicDefinition {
  id: number;
  name: string;
  depthHint: string;
  lore: string;
  color: string;
}

export const RELICS: RelicDefinition[] = [
  {
    id: 0,
    name: 'Ancient Gear',
    depthHint: '~60m',
    lore: 'Precision-milled brass cog from a forgotten subterranean automaton.',
    color: '#fbbf24',
  },
  {
    id: 1,
    name: 'Fossilized Ammonite',
    depthHint: '~115m',
    lore: 'Iridescent spiral shell preserved in compressed clay.',
    color: '#38bdf8',
  },
  {
    id: 2,
    name: 'Obsidian Idol',
    depthHint: '~175m',
    lore: 'Carved volcanic glass totem humming with faint static.',
    color: '#a855f7',
  },
  {
    id: 3,
    name: 'Amber Chronometer',
    depthHint: '~240m',
    lore: 'Prehistoric resin encasing a still-ticking quartz mechanism.',
    color: '#f59e0b',
  },
  {
    id: 4,
    name: 'Crystalline Core',
    depthHint: '~310m',
    lore: 'A self-luminous prism that refracts headlamp beams into cobalt.',
    color: '#22d3ee',
  },
  {
    id: 5,
    name: 'Void Compass',
    depthHint: '~385m',
    lore: 'Its needle points straight down toward the planet’s center.',
    color: '#34d399',
  },
  {
    id: 6,
    name: 'Magma Astrolabe',
    depthHint: '~470m',
    lore: 'Forged from heat-proof alloy that glows in extreme pressure.',
    color: '#fb7185',
  },
  {
    id: 7,
    name: 'Heart of the Earth',
    depthHint: '~565m',
    lore: 'A pulsing mineral singularity from the deepest magma shelf.',
    color: '#fde047',
  },
];

export function getRelicMultiplier(discoveredRelics: number[]): number {
  return 1 + discoveredRelics.length * 0.1;
}

