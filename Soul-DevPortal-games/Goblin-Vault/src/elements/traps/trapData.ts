import type { TrapDef, TrapTypeId } from '../../types/elements';

export const TRAP_CATALOG: Record<TrapTypeId, TrapDef> = {
  spike_pit: {
    id: 'spike_pit',
    name: 'Iron Spike Pit',
    shortTag: 'Physical · Single Burst',
    description: 'Fast spring-loaded spikes that impale a single invader. Triggers Shatter & Armor Shred.',
    damageType: 'physical',
    baseCost: 250,
    upgradeBaseCost: 180,
    costGrowth: 1.37,
    baseDamage: 12,
    damageGrowth: 1.17,
    baseCooldown: 1.4,
    minCooldown: 0.55,
    range: 0.12,
    aoe: false,
    unlockFloorIndex: 0,
    accentColor: '#CBD5E1',
  },
  sawblade: {
    id: 'sawblade',
    name: 'Sawblade Pendulum',
    shortTag: 'Physical · Rapid Cleave',
    description: 'Fastest swinging blade in the vault. Rapid low-damage AoE swings that shred armor with Spikes.',
    damageType: 'physical',
    baseCost: 550,
    upgradeBaseCost: 380,
    costGrowth: 1.39,
    baseDamage: 9,
    damageGrowth: 1.16,
    baseCooldown: 0.85,
    minCooldown: 0.38,
    range: 0.14,
    aoe: true,
    unlockFloorIndex: 0,
    accentColor: '#F87171',
  },
  frost_rune: {
    id: 'frost_rune',
    name: 'Frost Rune',
    shortTag: 'Frost · AoE Slow',
    description: 'Chills all nearby heroes by 38% for 3.4s, priming them for +35% Shatter burst.',
    damageType: 'frost',
    baseCost: 950,
    upgradeBaseCost: 680,
    costGrowth: 1.4,
    baseDamage: 8,
    damageGrowth: 1.15,
    baseCooldown: 2.2,
    minCooldown: 0.85,
    range: 0.17,
    aoe: true,
    unlockFloorIndex: 0,
    accentColor: '#38BDF8',
  },
  flame_brazier: {
    id: 'flame_brazier',
    name: 'Flame Brazier',
    shortTag: 'Fire · AoE Burn DoT',
    description: 'Erupts in molten fire that ignites packs for 3.5s of lingering burn damage.',
    damageType: 'fire',
    baseCost: 1_800,
    upgradeBaseCost: 1_300,
    costGrowth: 1.41,
    baseDamage: 18,
    damageGrowth: 1.18,
    baseCooldown: 2.4,
    minCooldown: 0.9,
    range: 0.17,
    aoe: true,
    unlockFloorIndex: 1,
    accentColor: '#FB923C',
  },
  lightning_coil: {
    id: 'lightning_coil',
    name: 'Lightning Coil',
    shortTag: 'Lightning · Armor Pierce',
    description: 'Targets the most armored hero in range with pure voltage that ignores 100% armor.',
    damageType: 'lightning',
    baseCost: 4_200,
    upgradeBaseCost: 3_000,
    costGrowth: 1.42,
    baseDamage: 34,
    damageGrowth: 1.19,
    baseCooldown: 2.1,
    minCooldown: 0.78,
    range: 0.21,
    aoe: false,
    unlockFloorIndex: 2,
    accentColor: '#C084FC',
  },
  boulder_chute: {
    id: 'boulder_chute',
    name: 'Boulder Chute',
    shortTag: 'Physical · Siege AoE + Stun',
    description: 'Slow heavy granite drop that crushes all invaders beneath it and stuns for 0.45s.',
    damageType: 'physical',
    baseCost: 10_500,
    upgradeBaseCost: 7_500,
    costGrowth: 1.43,
    baseDamage: 88,
    damageGrowth: 1.2,
    baseCooldown: 3.6,
    minCooldown: 1.35,
    range: 0.22,
    aoe: true,
    unlockFloorIndex: 3,
    accentColor: '#E5A93B',
  },
};

export const TRAP_LIST: TrapDef[] = [
  TRAP_CATALOG.spike_pit,
  TRAP_CATALOG.sawblade,
  TRAP_CATALOG.frost_rune,
  TRAP_CATALOG.flame_brazier,
  TRAP_CATALOG.lightning_coil,
  TRAP_CATALOG.boulder_chute,
];

export const TRAP_SLOT_POSITIONS = [0.22, 0.5, 0.78] as const;

export function getTrapBuildCost(trap: TrapDef, floorIndex: number): number {
  return Math.round(trap.baseCost * Math.pow(1.65, floorIndex));
}

export function getTrapUpgradeBaseCost(trap: TrapDef, floorIndex: number): number {
  return Math.round(trap.upgradeBaseCost * Math.pow(1.65, floorIndex));
}

export function computeTrapDamage(
  trap: TrapDef,
  level: number,
  floorIndex: number,
  globalDamageMultiplier: number
): number {
  const depthScale = 1 + floorIndex * 0.28;
  return Math.round(
    trap.baseDamage *
      Math.pow(trap.damageGrowth, Math.max(0, level - 1)) *
      depthScale *
      globalDamageMultiplier
  );
}

export function computeTrapCooldown(
  trap: TrapDef,
  level: number,
  mechanicMult: number,
  relicCooldownMult: number,
  frenzyActive: boolean
): number {
  const levelBonus = 1 / (1 + Math.max(0, level - 1) * 0.02);
  const frenzyMult = frenzyActive ? 0.55 : 1;
  return Math.max(
    trap.minCooldown * (frenzyActive ? 0.65 : 1),
    trap.baseCooldown * levelBonus * mechanicMult * relicCooldownMult * frenzyMult
  );
}

export function computeTrapDps(damage: number, cooldown: number): number {
  return Math.round((damage / Math.max(0.2, cooldown)) * 10) / 10;
}
