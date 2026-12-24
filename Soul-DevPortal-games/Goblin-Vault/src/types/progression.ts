export type PrestigeUpgradeId =
  | 'starting_treasury'
  | 'obsidian_blueprints'
  | 'goblin_union'
  | 'gilded_bosses'
  | 'cheap_dynamite';

export interface PrestigeUpgradeDef {
  id: PrestigeUpgradeId;
  name: string;
  description: string;
  baseGemCost: number;
  costGrowth: number;
  maxLevel: number;
  effectPerLevel: number;
  effectFormat: (level: number) => string;
}

export type RelicId =
  | 'greed_chalice'
  | 'whetstone_of_spite'
  | 'goblin_whistle'
  | 'clockwork_gear'
  | 'obsidian_idol';

export interface RelicDef {
  id: RelicId;
  name: string;
  description: string;
  bonusPerRank: number;
  accentColor: string;
  formatBonus: (rank: number) => string;
}

export type ContractMetric =
  | 'heroes_defeated'
  | 'bosses_defeated'
  | 'floors_unlocked'
  | 'lifetime_gold'
  | 'synergies_triggered'
  | 'traps_built'
  | 'goblins_hired'
  | 'prestige_count';

export interface ContractDef {
  id: string;
  title: string;
  description: string;
  metric: ContractMetric;
  target: number;
  rewardGold: number;
  rewardGems: number;
}

export interface ChestRelicUpgradeEntry {
  relicId: RelicId;
  newRank: number;
  levelsGained: number;
}

export interface ChestRewardSummary {
  bossName: string;
  waveNumber: number;
  goldAwarded: number;
  gemsAwarded: number;
  relicId: RelicId | null;
  relicNewRank: number;
  chestCount?: number;
  relicUpgrades?: ChestRelicUpgradeEntry[];
}
