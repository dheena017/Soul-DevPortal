import type { HeroArchetypeId } from '../../types/characters';
import type { TrapTypeId } from '../../types/elements';

export interface TrapWeaknessEntry {
  trapId: TrapTypeId;
  reason: string;
}

export interface LootTableEntry {
  item: string;
  chance: string;
  details: string;
}

export interface BestiaryEntry {
  id: string;
  kind: 'hero' | 'boss';
  name: string;
  title: string;
  unlockHint: string;
  lore: string;
  accentColor: string;
  cloakColor: string;
  stats: {
    baseHp: string;
    speedLabel: string;
    armorPct: number;
    goldMult: string;
    specialTrait: string;
  };
  weaknesses: TrapWeaknessEntry[];
  lootTable: LootTableEntry[];
}

export const HERO_BESTIARY_ENTRIES: Record<HeroArchetypeId, BestiaryEntry> = {
  squire: {
    id: 'squire',
    kind: 'hero',
    name: 'Guild Squire',
    title: 'Eager Rookie',
    unlockHint: 'Appears from Wave 1+',
    lore: 'Freshly sworn to the Adventurers Guild with a borrowed kite shield and an overly optimistic map. Squires march straight into the upper corridors believing every torchlit room holds a quest reward.',
    accentColor: '#9CA3AF',
    cloakColor: '#3B6E8C',
    stats: {
      baseHp: '64 Base (+28%/wave)',
      speedLabel: 'Steady',
      armorPct: 10,
      goldMult: '1.0x',
      specialTrait: 'Balanced vanguard · Gains +1.5% armor & +2% speed per wave',
    },
    weaknesses: [
      {
        trapId: 'spike_pit',
        reason: 'Low armor lets forged Iron Spike Pits shred squires cheaply on Floor 1.',
      },
      {
        trapId: 'sawblade',
        reason: 'Rapid Sawblade Pendulum swings clear dense squire packs before stairs.',
      },
    ],
    lootTable: [
      { item: 'Gold Coins (3 drops)', chance: '100%', details: '1.0x base wave bounty × floor multiplier' },
      { item: 'Torchlight Frenzy Charge', chance: '100%', details: '+4.5% Frenzy meter (+Obsidian Idol bonus)' },
      { item: 'Boss Wave Progress', chance: '100%', details: 'Advances Boss arrival counter by 1' },
    ],
  },
  rogue: {
    id: 'rogue',
    kind: 'hero',
    name: 'Shadow Rogue',
    title: 'Swift Cutpurse',
    unlockHint: 'Appears from Wave 2+',
    lore: 'Cloaked alley thieves hired to scout deeper vaults ahead of heavier knights. Though unarmored, their sprint speed can carry them past slow-reloading traps unless chilled or bashed.',
    accentColor: '#4ADE80',
    cloakColor: '#2B3A32',
    stats: {
      baseHp: '50 Base (+28%/wave)',
      speedLabel: 'Very Fast',
      armorPct: 4,
      goldMult: '1.5x',
      specialTrait: 'Sprints past slow traps · Steals 10% GP on Vault Breach',
    },
    weaknesses: [
      {
        trapId: 'frost_rune',
        reason: 'Chills rogues by 38% for 3.2s, pinning them inside kill zones and enabling Shatter.',
      },
      {
        trapId: 'sawblade',
        reason: 'Fastest reload cycle catches sprinting rogues reliably.',
      },
    ],
    lootTable: [
      { item: 'Pouch of Gold Coins (3 drops)', chance: '100%', details: '1.45x base wave bounty × floor multiplier' },
      { item: 'Torchlight Frenzy Charge', chance: '100%', details: '+4.5% Frenzy meter (+Obsidian Idol bonus)' },
      { item: 'Scavenger Sweeps', chance: '100%', details: 'Multiplied by floor Goblin Scavenger level' },
    ],
  },
  knight: {
    id: 'knight',
    kind: 'hero',
    name: 'Iron Knight',
    title: 'Armored Vanguard',
    unlockHint: 'Appears from Wave 4+',
    lore: 'Clad head-to-toe in riveted plate behind a broad tower shield, Iron Knights shrug off casual physical blows. Dungeon managers rely on Armor Shred combos or pure voltage to crack their shells.',
    accentColor: '#D4D4D8',
    cloakColor: '#7F1D1D',
    stats: {
      baseHp: '138 Base (+28%/wave)',
      speedLabel: 'Armored',
      armorPct: 42,
      goldMult: '1.95x',
      specialTrait: '42% Base Plate Reduction (scales with wave)',
    },
    weaknesses: [
      {
        trapId: 'lightning_coil',
        reason: 'High-voltage arcs completely bypass the Knight’s 34% plate armor.',
      },
      {
        trapId: 'sawblade',
        reason: 'Paired with Spike Pit activates Armor Shred, stripping 30% armor for 4 seconds.',
      },
      {
        trapId: 'flame_brazier',
        reason: 'Slow stride traps Knights inside lingering Burn DoT and primes Overcharge.',
      },
    ],
    lootTable: [
      { item: 'Heavy Gold Purse (3 drops)', chance: '100%', details: '1.85x base wave bounty × floor multiplier' },
      { item: 'Torchlight Frenzy Charge', chance: '100%', details: '+4.5% Frenzy meter (+Obsidian Idol bonus)' },
      { item: 'Boss Wave Progress', chance: '100%', details: 'Advances Boss arrival counter by 1' },
    ],
  },
  cleric: {
    id: 'cleric',
    kind: 'hero',
    name: 'Battle Cleric',
    title: 'Field Healer',
    unlockHint: 'Appears from Wave 6+',
    lore: 'Devout sanctuary wardens carrying gilded war maces. Every few seconds they pulse a mending aura that restores nearby allies—making high burst traps essential before a wave snowballs.',
    accentColor: '#FDE68A',
    cloakColor: '#A16207',
    stats: {
      baseHp: '104 Base (+28%/wave)',
      speedLabel: 'Steady',
      armorPct: 22,
      goldMult: '2.05x',
      specialTrait: 'Pulses +12% Max HP heal to nearby heroes every 3.0s',
    },
    weaknesses: [
      {
        trapId: 'boulder_chute',
        reason: 'Crushing AoE bursts down Clerics and their healed escorts simultaneously.',
      },
      {
        trapId: 'lightning_coil',
        reason: 'Pierces 15% mail armor for reliable single-target burst.',
      },
    ],
    lootTable: [
      { item: 'Tithe Gold Coins (3 drops)', chance: '100%', details: '1.9x base wave bounty × floor multiplier' },
      { item: 'Torchlight Frenzy Charge', chance: '100%', details: '+4.5% Frenzy meter (+Obsidian Idol bonus)' },
      { item: 'Boss Wave Progress', chance: '100%', details: 'Advances Boss arrival counter by 1' },
    ],
  },
  mage: {
    id: 'mage',
    kind: 'hero',
    name: 'Arcane Mage',
    title: 'High Bounty',
    unlockHint: 'Appears from Wave 8+',
    lore: 'Tower scholars drawn underground by rumors of obsidian runes and vault gems. Fragile beneath their star-trimmed robes, yet their coin purses carry the richest bounty of any standard invader.',
    accentColor: '#A78BFA',
    cloakColor: '#4C1D95',
    stats: {
      baseHp: '90 Base (+28%/wave)',
      speedLabel: 'Brisk',
      armorPct: 12,
      goldMult: '2.65x',
      specialTrait: 'Highest standard GP payout (2.65x) · Spawns Wave 7+',
    },
    weaknesses: [
      {
        trapId: 'frost_rune',
        reason: 'Slows their brisk pace so Shatter spikes and boulders land cleanly.',
      },
      {
        trapId: 'spike_pit',
        reason: 'Minimal 8% armor melts rapidly against upgraded Spike Pits and Shatter combos.',
      },
    ],
    lootTable: [
      { item: 'Scholar’s Gold Hoard (3 drops)', chance: '100%', details: '2.5x base wave bounty × floor multiplier' },
      { item: 'Torchlight Frenzy Charge', chance: '100%', details: '+4.5% Frenzy meter (+Obsidian Idol bonus)' },
      { item: 'Boss Wave Progress', chance: '100%', details: 'Advances Boss arrival counter by 1' },
    ],
  },
};

export const BOSS_BESTIARY_ENTRIES: Record<string, BestiaryEntry> = {
  sir_alistair: {
    id: 'sir_alistair',
    kind: 'boss',
    name: 'Sir Alistair',
    title: 'The Gilded Paladin',
    unlockHint: 'Boss Wave · Spawns every 10 heroes defeated',
    lore: 'Champion of the Golden Order who swore to cleanse the goblin vaults in a single afternoon. His ornate sun-etched plate deflects glancing blows, but his chest overflows with royal coinage.',
    accentColor: '#F5C768',
    cloakColor: '#8B1E1E',
    stats: {
      baseHp: '7.8x Boss Scale',
      speedLabel: 'Measured',
      armorPct: 38,
      goldMult: '10.0x',
      specialTrait: 'Enrages below 35% HP (+18% speed) · Steals 22% GP on Breach',
    },
    weaknesses: [
      {
        trapId: 'lightning_coil',
        reason: 'Ignores Sir Alistair’s 32% gilded plate armor completely.',
      },
      {
        trapId: 'sawblade',
        reason: 'Combine with Spike Pit to keep Armor Shred active across multiple floors.',
      },
    ],
    lootTable: [
      { item: 'Boss Gold Shower (7 coins)', chance: '100%', details: '9.5x wave bounty × floor & global multipliers' },
      { item: 'Interactive Boss Treasure Chest', chance: '100%', details: '2.8x bonus burst gold + Vault Gems' },
      { item: 'Permanent Boss Relic Upgrade', chance: '78%+', details: 'Boosted further by Gilded Bosses prestige upgrade' },
      { item: 'Torchlight Frenzy Surge', chance: '100%', details: '+25% Frenzy meter immediately' },
    ],
  },
  vespera: {
    id: 'vespera',
    kind: 'boss',
    name: 'Archmage Vespera',
    title: 'The Ash-Witch',
    unlockHint: 'Boss Wave · Appears in deeper boss rotations',
    lore: 'An exiled pyromancer who raids underground vaults for raw amethyst gems. Faster than armored paladins and lightly protected, she must be chilled early before escaping the lower stairs.',
    accentColor: '#C084FC',
    cloakColor: '#3B0764',
    stats: {
      baseHp: '7.2x Boss Scale',
      speedLabel: 'Swift Boss',
      armorPct: 20,
      goldMult: '11.5x',
      specialTrait: 'Enrages below 35% HP (+18% speed) · Rich Gem Hoarder',
    },
    weaknesses: [
      {
        trapId: 'frost_rune',
        reason: 'Crucial 38% slow halts Vespera’s swift stride and triggers Shatter bonus.',
      },
      {
        trapId: 'boulder_chute',
        reason: 'Huge crushing damage exploits her lower 14% armor rating.',
      },
    ],
    lootTable: [
      { item: 'Boss Gold Shower (7 coins)', chance: '100%', details: '11.0x wave bounty × floor & global multipliers' },
      { item: 'Interactive Boss Treasure Chest', chance: '100%', details: '2.8x bonus burst gold + Vault Gems' },
      { item: 'Permanent Boss Relic Upgrade', chance: '78%+', details: 'Ranks up one of 5 permanent Dungeon Relics' },
      { item: 'Torchlight Frenzy Surge', chance: '100%', details: '+25% Frenzy meter immediately' },
    ],
  },
  warlord_kragg: {
    id: 'warlord_kragg',
    kind: 'boss',
    name: 'Warlord Kragg',
    title: 'Ironbreaker Champion',
    unlockHint: 'Boss Wave · Appears in mid-to-late rotations',
    lore: 'A siege-breaker renowned for smashing fortress gates with bare gauntlets. Kragg boasts the thickest armor of any invader, demanding Overcharge blasts and armor-piercing coils.',
    accentColor: '#F97316',
    cloakColor: '#451A03',
    stats: {
      baseHp: '9.2x Boss Scale',
      speedLabel: 'Heavy',
      armorPct: 45,
      goldMult: '13.0x',
      specialTrait: '45% Siege Armor · Enrages below 35% HP (+18% speed)',
    },
    weaknesses: [
      {
        trapId: 'lightning_coil',
        reason: 'Bypasses 38% siege armor and detonates Flame Brazier burns via Overcharge.',
      },
      {
        trapId: 'flame_brazier',
        reason: 'Sustained burn ticks chew through Kragg’s massive HP pool as he marches.',
      },
    ],
    lootTable: [
      { item: 'Boss Gold Shower (7 coins)', chance: '100%', details: '12.5x wave bounty × floor & global multipliers' },
      { item: 'Interactive Boss Treasure Chest', chance: '100%', details: '2.8x bonus burst gold + Vault Gems' },
      { item: 'Permanent Boss Relic Upgrade', chance: '78%+', details: 'Ranks up one of 5 permanent Dungeon Relics' },
      { item: 'Torchlight Frenzy Surge', chance: '100%', details: '+25% Frenzy meter immediately' },
    ],
  },
  inquisitor_aurelius: {
    id: 'inquisitor_aurelius',
    kind: 'boss',
    name: 'High Inquisitor Aurelius',
    title: 'Sunblade Zealot',
    unlockHint: 'Boss Wave · Appears in high wave rotations',
    lore: 'Commander of the Citadel Inquisition who brings a royal war chest underground to fund his crusade. Steady, armored, and lucrative for well-staffed Foundry and Sanctum floors.',
    accentColor: '#FDE047',
    cloakColor: '#713F12',
    stats: {
      baseHp: '8.6x Boss Scale',
      speedLabel: 'Steady',
      armorPct: 35,
      goldMult: '14.0x',
      specialTrait: 'Royal War Chest · Enrages below 35% HP (+18% speed)',
    },
    weaknesses: [
      {
        trapId: 'lightning_coil',
        reason: 'Cleanly pierces 28% blessed armor across wide coil range.',
      },
      {
        trapId: 'frost_rune',
        reason: 'Extends time spent under Goblin Enforcer bashes and Boulder Chutes.',
      },
    ],
    lootTable: [
      { item: 'Boss Gold Shower (7 coins)', chance: '100%', details: '13.5x wave bounty × floor & global multipliers' },
      { item: 'Interactive Boss Treasure Chest', chance: '100%', details: '2.8x bonus burst gold + Vault Gems' },
      { item: 'Permanent Boss Relic Upgrade', chance: '78%+', details: 'Ranks up one of 5 permanent Dungeon Relics' },
      { item: 'Torchlight Frenzy Surge', chance: '100%', details: '+25% Frenzy meter immediately' },
    ],
  },
  grand_paladin_solon: {
    id: 'grand_paladin_solon',
    kind: 'boss',
    name: 'Grand Paladin Solon',
    title: 'Vault Conqueror',
    unlockHint: 'Apex Boss · Appears at peak wave rotations',
    lore: 'The realm’s most celebrated dungeon-delver, wearing crowned runic plate forged to survive dragonfire. Bringing down Solon is the ultimate proof of a master goblin architect.',
    accentColor: '#FB7185',
    cloakColor: '#4C0519',
    stats: {
      baseHp: '10.5x Boss Scale',
      speedLabel: 'Relentless',
      armorPct: 44,
      goldMult: '16.5x',
      specialTrait: 'Apex Boss · Enrages below 35% HP · Highest GP & Gem Yield',
    },
    weaknesses: [
      {
        trapId: 'lightning_coil',
        reason: 'Essential armor-pierce paired with Flame Brazier for Overcharge bursts.',
      },
      {
        trapId: 'boulder_chute',
        reason: 'Paired with Frost Rune triggers massive +40% Shatter crits.',
      },
      {
        trapId: 'sawblade',
        reason: 'Armor Shred reduces Solon’s 36% runic plate down to 6% for all traps.',
      },
    ],
    lootTable: [
      { item: 'Boss Gold Shower (7 coins)', chance: '100%', details: '15.5x wave bounty × floor & global multipliers' },
      { item: 'Apex Boss Treasure Chest', chance: '100%', details: '2.8x bonus burst gold + scaled Vault Gems' },
      { item: 'Permanent Boss Relic Upgrade', chance: '78%+', details: 'Boosted up to 100% with Gilded Bosses' },
      { item: 'Torchlight Frenzy Surge', chance: '100%', details: '+25% Frenzy meter immediately' },
    ],
  },
};

export const ALL_BESTIARY_ENTRIES: BestiaryEntry[] = [
  ...Object.values(HERO_BESTIARY_ENTRIES),
  ...Object.values(BOSS_BESTIARY_ENTRIES),
];
