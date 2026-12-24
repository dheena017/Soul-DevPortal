import type { SpellId } from '../../types/game';

export interface SpellDef {
  id: SpellId;
  name: string;
  shortName: string;
  description: string;
  cooldownSec: number;
  durationSec?: number;
  accentColor: string;
}

export const GOLD_RUSH_MULTIPLIER = 2.5;
export const GOLD_RUSH_DURATION_SEC = 12;

export const SPELL_CATALOG: Record<SpellId, SpellDef> = {
  meteor_shower: {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    shortName: 'Meteor',
    description: 'Rains molten boulders across every floor, scorching and burning all active raiders.',
    cooldownSec: 25,
    accentColor: '#fb7185',
  },
  deep_freeze: {
    id: 'deep_freeze',
    name: 'Deep Freeze',
    shortName: 'Freeze',
    description: 'Flash-freezes every raider in the dungeon (2.2s stun + 7s heavy chill).',
    cooldownSec: 30,
    accentColor: '#38bdf8',
  },
  gold_rush: {
    id: 'gold_rush',
    name: 'Gold Rush',
    shortName: 'Gold 2.5×',
    description: 'Activates 12s of 2.5× GP from all raider kills, caravans, and wave payouts.',
    cooldownSec: 45,
    durationSec: GOLD_RUSH_DURATION_SEC,
    accentColor: '#fbbf24',
  },
};

export const SPELL_ORDER: SpellId[] = ['meteor_shower', 'deep_freeze', 'gold_rush'];

export function createInitialSpellCooldowns(): Record<SpellId, number> {
  return {
    meteor_shower: 0,
    deep_freeze: 0,
    gold_rush: 0,
  };
}
