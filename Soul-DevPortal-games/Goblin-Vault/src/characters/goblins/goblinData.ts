import type { FloorGoblinLevels, GoblinRoleDef, GoblinRoleId } from '../../types/characters';

export const GOBLIN_ROLES: Record<GoblinRoleId, GoblinRoleDef> = {
  mechanic: {
    id: 'mechanic',
    name: 'Goblin Mechanic',
    shortRole: 'Reload & Crit',
    description: 'Tinkers with traps on this floor, cutting reload time and boosting crit chance.',
    baseCost: 450,
    costGrowth: 1.42,
    effectPerLevel: 0.07, // +7% trap reload speed per level
    accentColor: '#F59E0B',
    hatColor: '#78350F',
  },
  scavenger: {
    id: 'scavenger',
    name: 'Goblin Scavenger',
    shortRole: 'Loot Yield',
    description: 'Sweeps up loose coins automatically and multiplies gold earned on this floor.',
    baseCost: 550,
    costGrowth: 1.44,
    effectPerLevel: 0.18, // +18% floor gold yield per level
    accentColor: '#2EA06B',
    hatColor: '#14532D',
  },
  enforcer: {
    id: 'enforcer',
    name: 'Goblin Enforcer',
    shortRole: 'Bash & Stun',
    description: 'Patrols the corridor with an iron club, bashing heroes for bonus damage and stun.',
    baseCost: 700,
    costGrowth: 1.45,
    effectPerLevel: 8, // base bash damage per level
    accentColor: '#E11D48',
    hatColor: '#4C0519',
  },
  alchemist: {
    id: 'alchemist',
    name: 'Goblin Alchemist',
    shortRole: 'Haste & Potency',
    description: 'Brews haste elixirs that speed trap reloads, extend Chill/Burn timers, and boost trap potency.',
    baseCost: 950,
    costGrowth: 1.47,
    effectPerLevel: 0.055, // +5.5% reload speed & +14% status duration per level
    accentColor: '#A855F7',
    hatColor: '#3B0764',
  },
  hauler: {
    id: 'hauler',
    name: 'Goblin Hauler',
    shortRole: 'Cart Sweep & Salvage',
    description: 'Rolls a wide-magnet gold cart across the floor, boosting coin GP and raising salvage recovery up to 95%.',
    baseCost: 1_200,
    costGrowth: 1.48,
    effectPerLevel: 0.14, // +14% coin collection bonus & +12% salvage efficiency per level
    accentColor: '#E5A93B',
    hatColor: '#713F12',
  },
  engineer: {
    id: 'engineer',
    name: 'Goblin Engineer',
    shortRole: 'Overdrive Reload',
    description: 'Fits steam-gears onto traps for major reload speed gains, bonus trap damage, and live cooldown tuning.',
    baseCost: 1_600,
    costGrowth: 1.5,
    effectPerLevel: 0.1, // +10% reload speed & +8% trap damage per level
    accentColor: '#38BDF8',
    hatColor: '#0C4A6E',
  },
};

export const GOBLIN_ROLE_LIST: GoblinRoleDef[] = [
  GOBLIN_ROLES.mechanic,
  GOBLIN_ROLES.scavenger,
  GOBLIN_ROLES.enforcer,
  GOBLIN_ROLES.alchemist,
  GOBLIN_ROLES.hauler,
  GOBLIN_ROLES.engineer,
];

export function createEmptyFloorGoblins(): FloorGoblinLevels {
  return {
    mechanic: 0,
    scavenger: 0,
    enforcer: 0,
    alchemist: 0,
    hauler: 0,
    engineer: 0,
  };
}

export function countFloorGoblins(goblins: FloorGoblinLevels): number {
  return (
    (goblins.mechanic ?? 0) +
    (goblins.scavenger ?? 0) +
    (goblins.enforcer ?? 0) +
    (goblins.alchemist ?? 0) +
    (goblins.hauler ?? 0) +
    (goblins.engineer ?? 0)
  );
}

export function getFloorGoblinBaseCost(role: GoblinRoleDef, floorIndex: number): number {
  return Math.round(role.baseCost * Math.pow(2.4, floorIndex));
}

export function getMechanicCooldownMultiplier(level: number, unionMultiplier: number): number {
  if (level <= 0) return 1;
  const speedBonus = level * GOBLIN_ROLES.mechanic.effectPerLevel * unionMultiplier;
  return 1 / (1 + speedBonus);
}

export function getAlchemistReloadBonus(level: number, unionMultiplier: number): number {
  if (level <= 0) return 0;
  return level * GOBLIN_ROLES.alchemist.effectPerLevel * unionMultiplier;
}

export function getAlchemistStatusDurationMult(level: number, unionMultiplier: number): number {
  if (level <= 0) return 1;
  return 1 + level * 0.14 * unionMultiplier;
}

export function getEngineerReloadBonus(level: number, unionMultiplier: number): number {
  if (level <= 0) return 0;
  return level * GOBLIN_ROLES.engineer.effectPerLevel * unionMultiplier;
}

/**
 * Combined floor trap reload multiplier from Mechanics, Alchemists, and Engineers.
 */
export function getFloorReloadMultiplier(
  goblins: FloorGoblinLevels,
  unionMultiplier: number
): number {
  const mechBonus = (goblins.mechanic ?? 0) * GOBLIN_ROLES.mechanic.effectPerLevel * unionMultiplier;
  const alchBonus = getAlchemistReloadBonus(goblins.alchemist ?? 0, unionMultiplier);
  const engBonus = getEngineerReloadBonus(goblins.engineer ?? 0, unionMultiplier);
  const totalSpeedBonus = mechBonus + alchBonus + engBonus;
  if (totalSpeedBonus <= 0) return 1;
  return 1 / (1 + totalSpeedBonus);
}

/**
 * Combined floor trap damage multiplier from Engineers (+8%/lv) and Alchemists (+6%/lv).
 */
export function getFloorTrapDamageMultiplier(
  goblins: FloorGoblinLevels,
  unionMultiplier: number
): number {
  const engDmg = (goblins.engineer ?? 0) * 0.08 * unionMultiplier;
  const alchDmg = (goblins.alchemist ?? 0) * 0.06 * unionMultiplier;
  return 1 + engDmg + alchDmg;
}

export function getMechanicCritBonus(level: number, unionMultiplier: number): number {
  return Math.min(0.45, level * 0.018 * unionMultiplier);
}

export function getScavengerGoldMultiplier(level: number, unionMultiplier: number): number {
  return 1 + level * GOBLIN_ROLES.scavenger.effectPerLevel * unionMultiplier;
}

export function getHaulerGoldMultiplier(level: number, unionMultiplier: number): number {
  return 1 + level * GOBLIN_ROLES.hauler.effectPerLevel * unionMultiplier;
}

export function getHaulerSalvageEfficiency(level: number, unionMultiplier: number): number {
  return Math.min(0.95, 0.4 + level * 0.12 * unionMultiplier);
}

/**
 * Combined floor gold yield multiplier from Scavengers and Haulers.
 */
export function getFloorGoldMultiplier(
  goblins: FloorGoblinLevels,
  unionMultiplier: number
): number {
  return (
    getScavengerGoldMultiplier(goblins.scavenger ?? 0, unionMultiplier) *
    getHaulerGoldMultiplier(goblins.hauler ?? 0, unionMultiplier)
  );
}

export function getEnforcerBashDamage(
  level: number,
  floorIndex: number,
  unionMultiplier: number,
  globalDamageMult: number
): number {
  if (level <= 0) return 0;
  return Math.round(
    level *
      GOBLIN_ROLES.enforcer.effectPerLevel *
      Math.pow(1.85, floorIndex) *
      unionMultiplier *
      globalDamageMult
  );
}
