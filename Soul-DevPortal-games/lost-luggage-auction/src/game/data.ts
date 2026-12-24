import type { BagType, ItemDef, ItemKind, Sound, UpgradeId } from './types';

const d = (kind: ItemKind, name: string, tier: 0 | 1 | 2 | 3, min: number, max: number, weight: number, sound: Sound, luxury = false): ItemDef =>
  ({ kind, name, tier, min, max, weight, sound, luxury });

export const ITEMS: ItemDef[] = [
  d('tshirt', 'T-Shirt', 0, 2, 8, 0.2, 'soft'),
  d('socks', 'Socks', 0, 1, 3, 0.1, 'soft'),
  d('jeans', 'Jeans', 0, 6, 18, 0.7, 'soft'),
  d('book', 'Novel', 0, 3, 12, 0.6, 'clunk'),
  d('toiletry', 'Toiletries', 0, 2, 6, 0.5, 'slosh'),
  d('umbrella', 'Umbrella', 0, 4, 12, 0.5, 'clunk'),
  d('duck', 'Rubber Duck', 0, 1, 4, 0.05, 'soft'),
  d('teddy', 'Teddy', 0, 4, 15, 0.3, 'soft'),
  d('sneakers', 'Sneakers', 0, 10, 45, 0.9, 'soft'),
  d('headphones', 'Headphones', 1, 40, 150, 0.3, 'clunk'),
  d('sunglasses', 'Shades', 1, 30, 160, 0.05, 'rattle'),
  d('perfume', 'Perfume', 1, 40, 140, 0.25, 'slosh'),
  d('camera', 'Camera', 1, 120, 400, 0.8, 'clunk'),
  d('phone', 'Phone', 1, 120, 450, 0.2, 'clunk'),
  d('tablet', 'Tablet', 1, 100, 350, 0.5, 'clunk'),
  d('laptop', 'Laptop', 2, 400, 1100, 2.0, 'clunk'),
  d('console', 'Console', 2, 250, 550, 2.2, 'clunk'),
  d('drone', 'Drone', 2, 300, 900, 1.3, 'clunk'),
  d('handbag', 'Designer Bag', 2, 500, 1600, 0.9, 'soft', true),
  d('ring', 'Gold Ring', 2, 300, 1200, 0.01, 'jingle', true),
  d('necklace', 'Necklace', 2, 400, 1500, 0.05, 'jingle', true),
  d('watch', 'Luxury Watch', 3, 3000, 12000, 0.15, 'rattle', true),
  d('goldbar', 'Gold Bar', 3, 6000, 9000, 1.0, 'clunk', true),
  d('prototype', 'Prototype Phone', 3, 3500, 9000, 0.2, 'clunk', true),
  d('diamond', 'Diamond', 3, 5000, 15000, 0.01, 'jingle', true),
  d('vintagecam', 'Vintage Camera', 3, 2000, 6000, 1.1, 'clunk', true),
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((i) => [i.kind, i])) as Record<ItemKind, ItemDef>;

export const TIER_COLORS = ['#94a3b8', '#34d399', '#a78bfa', '#fbbf24'];

export const SOUND_COLORS: Record<Sound, string> = {
  soft: '#60a5fa',
  clunk: '#fb923c',
  rattle: '#facc15',
  slosh: '#2dd4bf',
  jingle: '#f472b6',
};
export const SOUNDS: Sound[] = ['soft', 'clunk', 'rattle', 'slosh', 'jingle'];

export interface BagDef {
  type: BagType;
  luck: number;
  emptyWeight: number;
  colors: [string, string][];
  items: [number, number];
}

export const BAGS: BagDef[] = [
  { type: 'carry', luck: 0, emptyWeight: 2.4, items: [3, 6], colors: [['#334155', '#64748b'], ['#7f1d1d', '#ef4444'], ['#1e3a8a', '#60a5fa'], ['#14532d', '#4ade80']] },
  { type: 'hardshell', luck: 0.3, emptyWeight: 3.6, items: [4, 7], colors: [['#a1a1aa', '#e4e4e7'], ['#9a3412', '#fdba74'], ['#0e7490', '#67e8f9'], ['#4c1d95', '#c4b5fd']] },
  { type: 'duffel', luck: -0.3, emptyWeight: 1.2, items: [3, 6], colors: [['#3f6212', '#a3e635'], ['#78350f', '#f59e0b'], ['#1f2937', '#9ca3af']] },
  { type: 'trunk', luck: 0.8, emptyWeight: 6.5, items: [4, 7], colors: [['#713f12', '#d4a373'], ['#3b2416', '#b45309']] },
  { type: 'backpack', luck: 0.1, emptyWeight: 0.9, items: [3, 5], colors: [['#be123c', '#fda4af'], ['#0f766e', '#5eead4'], ['#4338ca', '#a5b4fc']] },
  { type: 'designer', luck: 1.3, emptyWeight: 3.0, items: [3, 6], colors: [['#57381e', '#e9c46a'], ['#111827', '#d4af37']] },
];

export interface AirportDef {
  name: string;
  code: string;
  cost: number;
  minBid: number;
  inc: [number, number, number];
  mult: number;
  rarity: [number, number, number, number];
  bagWeights: number[];
  typical: number;
  sky: [string, string];
}

export const AIRPORTS: AirportDef[] = [
  { name: 'Regional', code: 'RGN', cost: 0, minBid: 10, inc: [5, 25, 100], mult: 0.5, rarity: [0.7, 0.25, 0.045, 0.005], bagWeights: [5, 2, 4, 0.5, 4, 0.3], typical: 160, sky: ['#1e3a5f', '#0b1020'] },
  { name: 'International', code: 'INT', cost: 3000, minBid: 100, inc: [25, 100, 500], mult: 1.2, rarity: [0.5, 0.33, 0.14, 0.03], bagWeights: [4, 4, 2, 1, 2, 1], typical: 1400, sky: ['#3b1f5f', '#0b1020'] },
  { name: 'Luxury Hub', code: 'LUX', cost: 25000, minBid: 500, inc: [100, 500, 2500], mult: 3, rarity: [0.3, 0.37, 0.25, 0.08], bagWeights: [2, 4, 1, 2, 1, 3], typical: 8000, sky: ['#5f3a1f', '#0b1020'] },
  { name: 'Private Jets', code: 'JET', cost: 150000, minBid: 2000, inc: [500, 2500, 10000], mult: 7, rarity: [0.15, 0.3, 0.37, 0.18], bagWeights: [1, 3, 1, 3, 0.5, 5], typical: 45000, sky: ['#1f5f4a', '#0b1020'] },
];

export interface RivalDef {
  id: string;
  name: string;
  accuracy: number;
  aggression: number;
  bluff: number;
  wallet: number;
  skin: string;
  hair: string;
  shirt: string;
}

export const RIVALS: RivalDef[] = [
  { id: 'mae', name: 'Mae', accuracy: 0.25, aggression: 0.72, bluff: 0.05, wallet: 0.8, skin: '#f2c9a5', hair: '#d4d4d8', shirt: '#a78bfa' },
  { id: 'tony', name: 'Tony', accuracy: 0.5, aggression: 0.95, bluff: 0.1, wallet: 1.4, skin: '#d6a07a', hair: '#292524', shirt: '#ef4444' },
  { id: 'quill', name: 'Quill', accuracy: 0.12, aggression: 0.78, bluff: 0, wallet: 1.1, skin: '#f5d0b5', hair: '#78716c', shirt: '#0ea5e9' },
  { id: 'chip', name: 'Chip', accuracy: 0.6, aggression: 1.05, bluff: 0.35, wallet: 0.7, skin: '#a86f4c', hair: '#111827', shirt: '#22c55e' },
  { id: 'rosa', name: 'Rosa', accuracy: 0.3, aggression: 0.86, bluff: 0.2, wallet: 1.2, skin: '#c58c62', hair: '#7c2d12', shirt: '#f59e0b' },
];
export const RIVAL_MAP = Object.fromEntries(RIVALS.map((r) => [r.id, r])) as Record<string, RivalDef>;

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  costs: number[];
  color: string;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'xray', name: 'X-Ray Wand', costs: [600, 2500, 8000], color: '#22d3ee' },
  { id: 'dog', name: 'Sniffer Dog', costs: [1500, 6000], color: '#f59e0b' },
  { id: 'scale', name: 'Pro Scale', costs: [200, 1200], color: '#a3e635' },
  { id: 'ears', name: 'Sharp Ears', costs: [250, 1500], color: '#60a5fa' },
  { id: 'tokens', name: 'More Peeks', costs: [300, 1500, 5000], color: '#f472b6' },
  { id: 'appraiser', name: 'Appraiser', costs: [800, 3000, 10000], color: '#fbbf24' },
];

export const LOTS_PER_DAY = 6;
export const BASE_TOKENS = 2;
