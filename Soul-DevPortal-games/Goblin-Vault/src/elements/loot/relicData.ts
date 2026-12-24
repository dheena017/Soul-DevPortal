import type { RelicDef, RelicId } from '../../types/progression';

export const RELIC_CATALOG: Record<RelicId, RelicDef> = {
  greed_chalice: {
    id: 'greed_chalice',
    name: 'Greed Chalice',
    description: 'Increases gold dropped by all heroes across every floor.',
    bonusPerRank: 0.18,
    accentColor: '#E5A93B',
    formatBonus: (rank) => `+${Math.round(rank * 18)}% Gold`,
  },
  whetstone_of_spite: {
    id: 'whetstone_of_spite',
    name: 'Whetstone of Spite',
    description: 'Sharpens all trap blades for higher critical hit chance and trap damage.',
    bonusPerRank: 0.15,
    accentColor: '#F87171',
    formatBonus: (rank) => `+${Math.round(rank * 15)}% Trap DMG`,
  },
  goblin_whistle: {
    id: 'goblin_whistle',
    name: 'Brass Goblin Whistle',
    description: 'Inspires goblin workers to move faster and amplify their floor perks.',
    bonusPerRank: 0.14,
    accentColor: '#2EA06B',
    formatBonus: (rank) => `+${Math.round(rank * 14)}% Goblin Speed`,
  },
  clockwork_gear: {
    id: 'clockwork_gear',
    name: 'Clockwork Gear',
    description: 'Reduces reload cooldown on every installed trap permanently.',
    bonusPerRank: 0.06,
    accentColor: '#38BDF8',
    formatBonus: (rank) => `-${Math.min(45, Math.round(rank * 6))}% Cooldown`,
  },
  obsidian_idol: {
    id: 'obsidian_idol',
    name: 'Obsidian Idol',
    description: 'Boosts manual tap strike power and Torchlight Frenzy charge gain.',
    bonusPerRank: 0.25,
    accentColor: '#9B6BFF',
    formatBonus: (rank) => `+${Math.round(rank * 25)}% Tap & Frenzy`,
  },
};

export const RELIC_LIST: RelicDef[] = Object.values(RELIC_CATALOG);

export function createEmptyRelics(): Record<RelicId, number> {
  return {
    greed_chalice: 0,
    whetstone_of_spite: 0,
    goblin_whistle: 0,
    clockwork_gear: 0,
    obsidian_idol: 0,
  };
}
