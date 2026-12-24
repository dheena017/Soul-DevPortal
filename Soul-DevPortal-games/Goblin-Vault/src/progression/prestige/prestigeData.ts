import type { PrestigeUpgradeDef, PrestigeUpgradeId } from '../../types/progression';

export const PRESTIGE_GOLD_THRESHOLD = 25_000;
export const UNSPENT_GEM_BONUS = 0.25; // +25% gold & damage per unspent Vault Gem

export const PRESTIGE_UPGRADES: Record<PrestigeUpgradeId, PrestigeUpgradeDef> = {
  starting_treasury: {
    id: 'starting_treasury',
    name: 'Starting Treasury',
    description: 'Begin every fresh dungeon run with extra gold in the vault.',
    baseGemCost: 2,
    costGrowth: 1.75,
    maxLevel: 12,
    effectPerLevel: 250,
    effectFormat: (lvl) => `+${(lvl * 250).toLocaleString()} Start Gold`,
  },
  obsidian_blueprints: {
    id: 'obsidian_blueprints',
    name: 'Obsidian Blueprints',
    description: 'Permanently amplifies damage dealt by all traps and manual taps.',
    baseGemCost: 3,
    costGrowth: 1.8,
    maxLevel: 15,
    effectPerLevel: 0.35,
    effectFormat: (lvl) => `+${Math.round(lvl * 35)}% Trap Damage`,
  },
  goblin_union: {
    id: 'goblin_union',
    name: 'Goblin Union Bonus',
    description: 'Boosts Mechanic reload perks, Scavenger gold bonus, and Enforcer bash power.',
    baseGemCost: 3,
    costGrowth: 1.85,
    maxLevel: 10,
    effectPerLevel: 0.25,
    effectFormat: (lvl) => `+${Math.round(lvl * 25)}% Goblin Power`,
  },
  gilded_bosses: {
    id: 'gilded_bosses',
    name: 'Gilded Bosses',
    description: 'Increases Boss Treasure Chest gold, gem drops, and Relic upgrade luck.',
    baseGemCost: 4,
    costGrowth: 1.9,
    maxLevel: 10,
    effectPerLevel: 0.25,
    effectFormat: (lvl) => `+${Math.round(lvl * 25)}% Chest Loot`,
  },
  cheap_dynamite: {
    id: 'cheap_dynamite',
    name: 'Cheap Dynamite',
    description: 'Cuts the gold cost to excavate deeper subterranean floors.',
    baseGemCost: 3,
    costGrowth: 1.9,
    maxLevel: 6,
    effectPerLevel: 0.1,
    effectFormat: (lvl) => `-${Math.round(lvl * 10)}% Floor Cost`,
  },
};

export const PRESTIGE_UPGRADE_LIST: PrestigeUpgradeDef[] = Object.values(PRESTIGE_UPGRADES);

export function createEmptyPrestigeUpgrades(): Record<PrestigeUpgradeId, number> {
  return {
    starting_treasury: 0,
    obsidian_blueprints: 0,
    goblin_union: 0,
    gilded_bosses: 0,
    cheap_dynamite: 0,
  };
}
