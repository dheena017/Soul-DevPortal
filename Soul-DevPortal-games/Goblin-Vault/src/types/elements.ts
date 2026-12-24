import type { FloorGoblinLevels } from './characters';

export type TrapTypeId =
  | 'spike_pit'
  | 'sawblade'
  | 'flame_brazier'
  | 'frost_rune'
  | 'lightning_coil'
  | 'boulder_chute';

export type TrapDamageType = 'physical' | 'fire' | 'frost' | 'lightning';

export interface TrapDef {
  id: TrapTypeId;
  name: string;
  shortTag: string;
  description: string;
  damageType: TrapDamageType;
  baseCost: number;
  upgradeBaseCost: number;
  costGrowth: number;
  baseDamage: number;
  damageGrowth: number;
  baseCooldown: number; // seconds
  minCooldown: number;
  range: number; // normalized corridor radius (0..1)
  aoe: boolean;
  unlockFloorIndex: number;
  accentColor: string;
}

export interface TrapSlotState {
  slotIndex: number; // 0, 1, 2
  trapId: TrapTypeId | null;
  level: number;
}

export interface TrapRuntimeState {
  cooldownRemaining: number;
  maxCooldown: number;
  fireAnim: number; // 1 -> 0 decay for canvas firing animation
  totalDamageDealt: number;
}

export type SynergyId = 'shatter' | 'overcharge' | 'armor_shred';

export interface SynergyDef {
  id: SynergyId;
  name: string;
  description: string;
  requiredGroups: [TrapTypeId[], TrapTypeId[]];
  accentColor: string;
}

export type BiomePropStyle =
  | 'cobble'
  | 'moss'
  | 'foundry'
  | 'obsidian'
  | 'magma'
  | 'vault'
  | 'glacier'
  | 'fungal'
  | 'clockwork'
  | 'aqueduct'
  | 'amber'
  | 'ossuary'
  | 'crystal'
  | 'sulfur'
  | 'tempest'
  | 'bloodstone'
  | 'jade'
  | 'astral'
  | 'void'
  | 'dragonhoard';

export type BiomeStratum =
  | 'Upper Caverns'
  | 'Deep Depths'
  | 'Industrial Rift'
  | 'Elemental Abyss'
  | 'Mythic Core';

export interface BiomeTrait {
  name: string;
  summary: string;
  accentColor: string;
  allDamageMult?: number;
  preferredDamageType?: TrapDamageType;
  preferredDamageMult?: number;
  reloadMult?: number; // < 1 means faster trap reload
  heroSpeedMult?: number; // < 1 slows heroes walking this floor
  armorShred?: number; // flat armor reduction on this floor (e.g. 0.12 = -12% armor)
  critBonus?: number; // bonus trap crit chance
  goldBonusMult?: number; // extra gold multiplier on top of biome.goldMultiplier
}

export interface FloorBiomeDef {
  depthIndex: number; // 0..19
  name: string;
  subtitle: string;
  stratum: BiomeStratum;
  excavateCost: number;
  goldMultiplier: number;
  wallTop: string;
  wallBottom: string;
  brickStroke: string;
  floorTrim: string;
  torchColor: string;
  ambientTint: string;
  propStyle: BiomePropStyle;
  trait: BiomeTrait;
}

export interface FloorState {
  depthIndex: number;
  trapSlots: TrapSlotState[];
  goblins: FloorGoblinLevels;
}

export interface LootCoin {
  id: string;
  floorIndex: number;
  x: number; // normalized 0..1
  yOffset: number; // px above floor
  vx: number;
  vy: number;
  value: number;
  tier: 'copper' | 'silver' | 'gold' | 'royal';
  age: number;
  collected: boolean;
}

export interface BossChestDrop {
  id: string;
  floorIndex: number;
  x: number; // normalized 0..1
  bossName: string;
  waveNumber: number;
  goldBonus: number;
  gemBonus: number;
  age: number;
}

export interface Particle {
  floorIndex: number;
  x: number; // normalized 0..1
  yOffset: number; // px above floor
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  floorIndex: number;
  x: number;
  yOffset: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}
