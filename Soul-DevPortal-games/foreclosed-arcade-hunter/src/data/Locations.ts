import type { RarityTier } from './CabinetCatalog';

export interface LocationDef {
  id: string;
  name: string;
  subtitle: string;
  entryFee: number;
  unlockCost: number;
  rarityWeights: Record<RarityTier, number>;
  trapProbability: number; // Probability an item is a Bootleg Fake
  damageProbability: number; // Probability an item is Fried or Water Damaged
  tarpProbability: number; // Probability an item is covered by a dust tarp
  baseBidMultiplier: number;
  backdropTheme: {
    wallTop: string;
    wallBottom: string;
    floorColor: string;
    stripeColor: string;
    ambientTint: string;
  };
}

export const LOCATIONS: LocationDef[] = [
  {
    id: 'suburban_basements',
    name: 'Suburban Basements',
    subtitle: 'Musty rec-rooms & estate garage cleanouts',
    entryFee: 0,
    unlockCost: 0,
    rarityWeights: {
      Common: 76,
      Rare: 21,
      Epic: 3,
      'Grail Prototype': 0,
    },
    trapProbability: 0.14,
    damageProbability: 0.35,
    tarpProbability: 0.25,
    baseBidMultiplier: 1.0,
    backdropTheme: {
      wallTop: '#18181b',
      wallBottom: '#111113',
      floorColor: '#0c0c0e',
      stripeColor: '#27272a',
      ambientTint: 'rgba(113, 113, 122, 0.08)',
    },
  },
  {
    id: 'bowling_alleys',
    name: 'Abandoned Bowling Alleys',
    subtitle: 'Waxed lanes & smoke-stained game alcoves',
    entryFee: 150,
    unlockCost: 1500,
    rarityWeights: {
      Common: 55,
      Rare: 36,
      Epic: 8,
      'Grail Prototype': 1,
    },
    trapProbability: 0.18,
    damageProbability: 0.38,
    tarpProbability: 0.32,
    baseBidMultiplier: 1.2,
    backdropTheme: {
      wallTop: '#1c1917',
      wallBottom: '#14110f',
      floorColor: '#1a120b',
      stripeColor: '#451a03',
      ambientTint: 'rgba(217, 119, 6, 0.08)',
    },
  },
  {
    id: 'dead_mall_arcades',
    name: 'Dead Mall Arcades',
    subtitle: 'Shuttered neon corridors & food-court corners',
    entryFee: 500,
    unlockCost: 6000,
    rarityWeights: {
      Common: 35,
      Rare: 45,
      Epic: 18,
      'Grail Prototype': 2,
    },
    trapProbability: 0.22,
    damageProbability: 0.35,
    tarpProbability: 0.38,
    baseBidMultiplier: 1.45,
    backdropTheme: {
      wallTop: '#17152b',
      wallBottom: '#0f0e1a',
      floorColor: '#0c0b14',
      stripeColor: '#312e81',
      ambientTint: 'rgba(99, 102, 241, 0.09)',
    },
  },
  {
    id: 'pier_boardwalk',
    name: 'Pier Boardwalk Locks',
    subtitle: 'Salt-air storage units beneath the wooden pier',
    entryFee: 1200,
    unlockCost: 18000,
    rarityWeights: {
      Common: 18,
      Rare: 46,
      Epic: 31,
      'Grail Prototype': 5,
    },
    trapProbability: 0.25,
    damageProbability: 0.44,
    tarpProbability: 0.42,
    baseBidMultiplier: 1.75,
    backdropTheme: {
      wallTop: '#0c1926',
      wallBottom: '#08121c',
      floorColor: '#070f17',
      stripeColor: '#1e3a8a',
      ambientTint: 'rgba(14, 165, 233, 0.09)',
    },
  },
  {
    id: 'akihabara_alleys',
    name: 'Akihabara Back-Alleys',
    subtitle: 'Hidden 4th-floor candy-cab & PCB warehouses',
    entryFee: 3000,
    unlockCost: 50000,
    rarityWeights: {
      Common: 8,
      Rare: 34,
      Epic: 46,
      'Grail Prototype': 12,
    },
    trapProbability: 0.28,
    damageProbability: 0.32,
    tarpProbability: 0.48,
    baseBidMultiplier: 2.1,
    backdropTheme: {
      wallTop: '#1f1024',
      wallBottom: '#130917',
      floorColor: '#0d0610',
      stripeColor: '#6b21a8',
      ambientTint: 'rgba(168, 85, 247, 0.1)',
    },
  },
  {
    id: 'lost_factory_vault',
    name: 'The Lost Factory Vault',
    subtitle: 'Sealed manufacturer R&D bunker from the golden era',
    entryFee: 8000,
    unlockCost: 150000,
    rarityWeights: {
      Common: 0,
      Rare: 20,
      Epic: 52,
      'Grail Prototype': 28,
    },
    trapProbability: 0.26,
    damageProbability: 0.28,
    tarpProbability: 0.55,
    baseBidMultiplier: 2.6,
    backdropTheme: {
      wallTop: '#1c1910',
      wallBottom: '#110f08',
      floorColor: '#0b0a05',
      stripeColor: '#854d0e',
      ambientTint: 'rgba(234, 179, 8, 0.1)',
    },
  },
];

export const LOCATION_MAP: Record<string, LocationDef> = Object.fromEntries(
  LOCATIONS.map((loc) => [loc.id, loc])
);
