export type HeroArchetypeId = 'squire' | 'rogue' | 'knight' | 'cleric' | 'mage';

export interface HeroArchetypeDef {
  id: HeroArchetypeId;
  name: string;
  title: string;
  baseHp: number;
  speed: number; // normalized corridor units per second (0..1 width)
  armor: number; // 0..0.5 physical reduction
  goldMultiplier: number;
  minWave: number;
  accentColor: string;
  cloakColor: string;
  weapon: 'sword' | 'dagger' | 'halberd' | 'mace' | 'staff';
  healsAllies?: boolean;
}

export interface BossDef {
  id: string;
  name: string;
  title: string;
  hpMultiplier: number;
  speed: number;
  armor: number;
  goldMultiplier: number;
  accentColor: string;
  cloakColor: string;
  auraColor: string;
  traitLabel: string;
}

export type BossAbilityType = 'aegis_shield' | 'vanguard_summon' | 'warlord_surge';

export interface ActiveHero {
  id: string;
  archetypeId: HeroArchetypeId;
  name: string;
  isBoss: boolean;
  isElite?: boolean;
  isCaravan?: boolean;
  waveLevel: number;
  bossDefId?: string;
  bossTitle?: string;
  floorIndex: number;
  /** Normalized horizontal progress 0..1 across corridor */
  x: number;
  /** +1 moving right, -1 moving left */
  direction: 1 | -1;
  hp: number;
  maxHp: number;
  shieldHp?: number;
  maxShieldHp?: number;
  speed: number;
  armor: number;
  goldReward: number;
  accentColor: string;
  cloakColor: string;
  weapon: 'sword' | 'dagger' | 'halberd' | 'mace' | 'staff';
  walkPhase: number;
  /** Status effect timers in seconds */
  chillTimer: number;
  burnTimer: number;
  burnDps: number;
  shredTimer: number;
  stunTimer: number;
  hitFlash: number;
  healCooldown: number;
  /** Boss special ability timers and telegraphs */
  bossAbilityCooldown?: number;
  bossTelegraphTimer?: number;
  bossTelegraphType?: BossAbilityType | null;
  bossSurgeTimer?: number;
  /** Vertical offset above floorLineY while descending from the top gate or stairs */
  dropY: number;
  escaped?: boolean;
}

export type GoblinRoleId =
  | 'mechanic'
  | 'scavenger'
  | 'enforcer'
  | 'alchemist'
  | 'hauler'
  | 'engineer';

export interface GoblinRoleDef {
  id: GoblinRoleId;
  name: string;
  shortRole: string;
  description: string;
  baseCost: number;
  costGrowth: number;
  effectPerLevel: number;
  accentColor: string;
  hatColor: string;
}

export interface FloorGoblinLevels {
  mechanic: number;
  scavenger: number;
  enforcer: number;
  alchemist: number;
  hauler: number;
  engineer: number;
}

export interface GoblinWorkerVisual {
  role: GoblinRoleId;
  floorIndex: number;
  x: number;
  direction: 1 | -1;
  phase: number;
  actionTimer: number;
  bashCooldown: number;
}
