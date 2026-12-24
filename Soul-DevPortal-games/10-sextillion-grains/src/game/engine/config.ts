export type StageId =
  | 'table'
  | 'kitchen'
  | 'market'
  | 'farm'
  | 'megaport'
  | 'continent'
  | 'orbit'
  | 'deep_space';

export type RiceVarietyId =
  | 'white'
  | 'basmati'
  | 'sticky'
  | 'black'
  | 'jade'
  | 'golden'
  | 'starlight';

export type ToolId = 'fingers' | 'spoon' | 'bucket' | 'loader' | 'drone' | 'laser';

export type HazardId = 'ants' | 'pigeons' | 'wind' | 'rain' | 'solar_flare';

export type MonumentId =
  | 'onigiri_shrine'
  | 'biryani_cauldron'
  | 'rice_cake_wall'
  | 'rice_moon_crown';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface StageConfig {
  index: number; // 0..7
  id: StageId;
  name: string;
  shortName: string;
  containerName: string;
  targetRice: number;
  baseScoopScale: number;
  zoomLabel: string;
  hazards: HazardId[];
  accentColor: string;
  ambientHint: string;
}

export interface RiceVarietyConfig {
  id: RiceVarietyId;
  name: string;
  shortName: string;
  unlockStage: number; // 0..7
  unlockCost: number;
  valueMultiplier: number;
  speedBonus: number; // additive fraction (0.25 = +25%)
  spillMultiplier: number; // 0 = zero spill
  autoFloat: boolean;
  selectable: boolean;
  primaryColor: string;
  secondaryColor: string;
  emissiveColor: string;
  fxLabel: string;
  description: string;
}

export interface ToolTierConfig {
  tier: 1 | 2 | 3 | 4 | 5;
  name: string;
  shortLabel: string;
  multiplier: number;
  costMultiplier: number;
  accentHex: string;
}

export interface ToolConfig {
  id: ToolId;
  name: string;
  shortName: string;
  emoji: string;
  unlockStage: number; // 0..7
  unlockCost: number;
  baseCapacity: number;
  spillResistance: number; // 0..1
  baseUpgradeCost: number;
  description: string;
}

export interface HazardConfig {
  id: HazardId;
  name: string;
  alertLabel: string;
  actionLabel: string;
  emoji: string;
  durationSec: number;
  minStage: number;
  maxStage: number;
  drainRateFraction: number; // fraction of base scoop/sec
}

export interface MonumentConfig {
  id: MonumentId;
  name: string;
  emoji: string;
  milestoneRice: number;
  permanentBonus: number; // additive multiplier (0.25 = +25%)
  accentHex: string;
  description: string;
}

export const STAGES: ReadonlyArray<StageConfig> = [
  {
    index: 0,
    id: 'table',
    name: 'Table',
    shortName: 'Table',
    containerName: 'Teacup',
    targetRice: 1_000,
    baseScoopScale: 4,
    zoomLabel: '1×',
    hazards: ['ants'],
    accentColor: '#d99a5b',
    ambientHint: 'Macro 45° · Oak Grain · Teacup',
  },
  {
    index: 1,
    id: 'kitchen',
    name: 'Kitchen',
    shortName: 'Kitchen',
    containerName: 'Giant Copper Pot',
    targetRice: 100_000,
    baseScoopScale: 180,
    zoomLabel: '100×',
    hazards: ['ants'],
    accentColor: '#e07a3d',
    ambientHint: 'Warm Light · Tile Counter · Copper Pot',
  },
  {
    index: 2,
    id: 'market',
    name: 'Market',
    shortName: 'Market',
    containerName: 'Wooden Cart',
    targetRice: 10_000_000,
    baseScoopScale: 14_000,
    zoomLabel: '10,000×',
    hazards: ['pigeons', 'wind'],
    accentColor: '#e6b84c',
    ambientHint: 'Sunny Plaza · Cobblestone · Burlap Sacks',
  },
  {
    index: 3,
    id: 'farm',
    name: 'Farm',
    shortName: 'Farm',
    containerName: 'Steel Silos',
    targetRice: 10_000_000_000,
    baseScoopScale: 11_000_000,
    zoomLabel: '10M×',
    hazards: ['pigeons', 'wind', 'rain'],
    accentColor: '#4caf50',
    ambientHint: 'Drone View · Green Fields · Silo Conveyors',
  },
  {
    index: 4,
    id: 'megaport',
    name: 'Megaport',
    shortName: 'Megaport',
    containerName: 'Cargo Ships',
    targetRice: 10_000_000_000_000,
    baseScoopScale: 9_000_000_000,
    zoomLabel: '10B×',
    hazards: ['wind', 'rain'],
    accentColor: '#29b6f6',
    ambientHint: 'Harbor Aerial · Cranes · Cargo Ships',
  },
  {
    index: 5,
    id: 'continent',
    name: 'Continent',
    shortName: 'Continent',
    containerName: 'Tectonic Basin',
    targetRice: 10_000_000_000_000_000,
    baseScoopScale: 8_000_000_000_000,
    zoomLabel: '10T×',
    hazards: ['wind', 'rain'],
    accentColor: '#26a69a',
    ambientHint: 'Satellite View · Mountains · Tectonic Basin',
  },
  {
    index: 6,
    id: 'orbit',
    name: 'Orbit',
    shortName: 'Orbit',
    containerName: 'Space Elevator',
    targetRice: 10_000_000_000_000_000_000,
    baseScoopScale: 7_000_000_000_000_000,
    zoomLabel: '10Qa×',
    hazards: ['solar_flare'],
    accentColor: '#00e5ff',
    ambientHint: 'Earth Curvature · Atmosphere · Space Elevator',
  },
  {
    index: 7,
    id: 'deep_space',
    name: 'Deep Space',
    shortName: 'Space',
    containerName: 'The Rice Moon',
    targetRice: 1e22,
    baseScoopScale: 6e18,
    zoomLabel: '10Qi×',
    hazards: ['solar_flare'],
    accentColor: '#b388ff',
    ambientHint: 'Nebula Starfield · THE RICE MOON (10²²)',
  },
];

export const RICE_VARIETIES: ReadonlyArray<RiceVarietyConfig> = [
  {
    id: 'white',
    name: 'White Short-Grain',
    shortName: 'White',
    unlockStage: 0,
    unlockCost: 0,
    valueMultiplier: 1,
    speedBonus: 0,
    spillMultiplier: 1,
    autoFloat: false,
    selectable: true,
    primaryColor: '#FAF8F0',
    secondaryColor: '#E6DEC8',
    emissiveColor: '#3a3529',
    fxLabel: 'Soft Dust Puff',
    description: 'Plump, pearly classic grain. Base 1× value.',
  },
  {
    id: 'basmati',
    name: 'Long Basmati',
    shortName: 'Basmati',
    unlockStage: 1,
    unlockCost: 3_500,
    valueMultiplier: 1.8,
    speedBonus: 0.25,
    spillMultiplier: 0.85,
    autoFloat: false,
    selectable: true,
    primaryColor: '#FBF2D5',
    secondaryColor: '#DFC58B',
    emissiveColor: '#5c481c',
    fxLabel: '+25% Drag Speed',
    description: 'Slim ivory-gold grains. Aerodynamic (+25% drag speed, 1.8× value).',
  },
  {
    id: 'sticky',
    name: 'Sticky Sushi Rice',
    shortName: 'Sticky',
    unlockStage: 2,
    unlockCost: 250_000,
    valueMultiplier: 3,
    speedBonus: 0.05,
    spillMultiplier: 0,
    autoFloat: false,
    selectable: true,
    primaryColor: '#FFFFFF',
    secondaryColor: '#E8E3D5',
    emissiveColor: '#474338',
    fxLabel: 'Zero Spill!',
    description: 'Glossy clumped clusters. Zero spill even when dragging fast (3× value).',
  },
  {
    id: 'black',
    name: 'Black Forbidden Rice',
    shortName: 'Forbidden',
    unlockStage: 3,
    unlockCost: 60_000_000,
    valueMultiplier: 5,
    speedBonus: 0.1,
    spillMultiplier: 0.5,
    autoFloat: false,
    selectable: true,
    primaryColor: '#35224D',
    secondaryColor: '#190F26',
    emissiveColor: '#6d30a6',
    fxLabel: 'Violet Sheen · 5×',
    description: 'Deep purple-black sheen. Massive 5× pile points value.',
  },
  {
    id: 'jade',
    name: 'Jade Mist Rice',
    shortName: 'Jade',
    unlockStage: 4,
    unlockCost: 80_000_000_000,
    valueMultiplier: 8,
    speedBonus: 0.15,
    spillMultiplier: 0.35,
    autoFloat: false,
    selectable: true,
    primaryColor: '#49E38B',
    secondaryColor: '#A3E4D7',
    emissiveColor: '#2ECC71',
    fxLabel: 'Green Mist · 8×',
    description: 'Glowing emerald rice that sends healing ripples across the pile (8× value).',
  },
  {
    id: 'golden',
    name: 'Golden Saffron Rice',
    shortName: 'Golden',
    unlockStage: 0,
    unlockCost: 0,
    valueMultiplier: 5,
    speedBonus: 0.35,
    spillMultiplier: 0,
    autoFloat: false,
    selectable: false, // Random spawn triggers 15s Rice Rush
    primaryColor: '#FFD700',
    secondaryColor: '#FFA500',
    emissiveColor: '#ffaa00',
    fxLabel: '15s Rush (5×)',
    description: 'Spawns randomly! Scoop or tap it to trigger 15s Golden Rice Rush.',
  },
  {
    id: 'starlight',
    name: 'Cosmic Starlight Rice',
    shortName: 'Starlight',
    unlockStage: 6,
    unlockCost: 5e16,
    valueMultiplier: 12,
    speedBonus: 0.3,
    spillMultiplier: 0,
    autoFloat: true,
    selectable: true,
    primaryColor: '#4CF3FF',
    secondaryColor: '#8E44AD',
    emissiveColor: '#00E5FF',
    fxLabel: 'Zero-G Auto Float',
    description: 'Translucent cyan grains that auto-float into the Target Pile (12× value).',
  },
];

export const TOOL_TIERS: ReadonlyArray<ToolTierConfig> = [
  { tier: 1, name: 'Wood / Rusty', shortLabel: 'T1', multiplier: 1, costMultiplier: 1, accentHex: '#a87c52' },
  { tier: 2, name: 'Polished Steel', shortLabel: 'T2', multiplier: 2.2, costMultiplier: 4, accentHex: '#cbd5e1' },
  { tier: 3, name: 'Luxury Gold', shortLabel: 'T3', multiplier: 5, costMultiplier: 18, accentHex: '#ffd700' },
  { tier: 4, name: 'Neon Cyber', shortLabel: 'T4', multiplier: 12, costMultiplier: 90, accentHex: '#00e5ff' },
  { tier: 5, name: 'Cosmic Gravity', shortLabel: 'T5', multiplier: 30, costMultiplier: 450, accentHex: '#b388ff' },
];

export const TOOLS: ReadonlyArray<ToolConfig> = [
  {
    id: 'fingers',
    name: 'Fingers & Tweezers',
    shortName: 'Fingers',
    emoji: '👌',
    unlockStage: 0,
    unlockCost: 0,
    baseCapacity: 1.0,
    spillResistance: 0.25,
    baseUpgradeCost: 60,
    description: 'Precise starter pinchers for careful macro grain picking.',
  },
  {
    id: 'spoon',
    name: 'Wooden Spoon',
    shortName: 'Spoon',
    emoji: '🥄',
    unlockStage: 0,
    unlockCost: 120,
    baseCapacity: 2.2,
    spillResistance: 0.4,
    baseUpgradeCost: 220,
    description: 'Wide carved bowl doubles each scoop across the table.',
  },
  {
    id: 'bucket',
    name: 'Shovel & Bucket',
    shortName: 'Bucket',
    emoji: '🪣',
    unlockStage: 1,
    unlockCost: 4_500,
    baseCapacity: 4.5,
    spillResistance: 0.55,
    baseUpgradeCost: 9_000,
    description: 'Steel-rimmed scoop & bucket haul massive kitchen loads.',
  },
  {
    id: 'loader',
    name: 'Excavator Loader',
    shortName: 'Loader',
    emoji: '🚜',
    unlockStage: 3,
    unlockCost: 120_000_000,
    baseCapacity: 9.0,
    spillResistance: 0.72,
    baseUpgradeCost: 280_000_000,
    description: 'Tracked hydraulic loader built for silos and cargo ships.',
  },
  {
    id: 'drone',
    name: 'Vacuum Drone',
    shortName: 'Drone',
    emoji: '🛸',
    unlockStage: 4,
    unlockCost: 150_000_000_000,
    baseCapacity: 16.0,
    spillResistance: 0.85,
    baseUpgradeCost: 380_000_000_000,
    description: 'Quad-rotor hover-suction fleet sweeping whole valleys clean.',
  },
  {
    id: 'laser',
    name: 'Cosmic Gravity Funnel',
    shortName: 'Laser',
    emoji: '🌌',
    unlockStage: 6,
    unlockCost: 2e17,
    baseCapacity: 28.0,
    spillResistance: 1.0,
    baseUpgradeCost: 6e17,
    description: 'Zero-spill vortex tractor beam feeding the Rice Moon.',
  },
];

export const HAZARDS: ReadonlyArray<HazardConfig> = [
  {
    id: 'ants',
    name: 'Tiny Ants',
    alertLabel: 'Ant Alert!',
    actionLabel: 'Shoo Ants',
    emoji: '🐜',
    durationSec: 18,
    minStage: 0,
    maxStage: 1,
    drainRateFraction: 0.45,
  },
  {
    id: 'pigeons',
    name: 'Hungry Pigeons',
    alertLabel: 'Pigeon Swoop!',
    actionLabel: 'Scare Birds',
    emoji: '🐦',
    durationSec: 16,
    minStage: 2,
    maxStage: 3,
    drainRateFraction: 0.75,
  },
  {
    id: 'wind',
    name: 'Wind Gust',
    alertLabel: 'Wind Gust!',
    actionLabel: 'Hold Shield',
    emoji: '💨',
    durationSec: 12,
    minStage: 2,
    maxStage: 5,
    drainRateFraction: 0.15,
  },
  {
    id: 'rain',
    name: 'Rainstorm',
    alertLabel: 'Rainstorm!',
    actionLabel: 'Dome Shield',
    emoji: '🌧️',
    durationSec: 14,
    minStage: 3,
    maxStage: 5,
    drainRateFraction: 0.25,
  },
  {
    id: 'solar_flare',
    name: 'Solar Flare',
    alertLabel: 'Solar Flare!',
    actionLabel: 'Reroute Beam',
    emoji: '☀️',
    durationSec: 12,
    minStage: 6,
    maxStage: 7,
    drainRateFraction: 1.1,
  },
];

export const MONUMENTS: ReadonlyArray<MonumentConfig> = [
  {
    id: 'onigiri_shrine',
    name: 'Steaming Onigiri Shrine',
    emoji: '🍙',
    milestoneRice: 10_000,
    permanentBonus: 0.25,
    accentHex: '#faf8f0',
    description: 'Sacred torii altar crowning a steaming nori-wrapped rice ball. +25% global rice.',
  },
  {
    id: 'biryani_cauldron',
    name: 'Giant Golden Biryani Cauldron',
    emoji: '🍲',
    milestoneRice: 10_000_000,
    permanentBonus: 0.75,
    accentHex: '#ffd700',
    description: 'Ornate saffron-lit hammered gold handi overflowing with golden grains. +75% global rice.',
  },
  {
    id: 'rice_cake_wall',
    name: 'Great Wall of Rice Cakes',
    emoji: '🧱',
    milestoneRice: 10_000_000_000,
    permanentBonus: 2.0,
    accentHex: '#e6c38d',
    description: 'Fortified watchtower rampart baked from crispy toasted rice cakes. +200% global rice.',
  },
  {
    id: 'rice_moon_crown',
    name: 'Glowing Planetary Rice Moon',
    emoji: '🌕',
    milestoneRice: 1e22,
    permanentBonus: 10.0,
    accentHex: '#00e5ff',
    description: 'A luminous ringed celestial world built from 10 Sextillion grains. +1,000% global rice.',
  },
];

export function getStageConfig(index: number): StageConfig {
  const clamped = Math.max(0, Math.min(STAGES.length - 1, Math.floor(index)));
  return STAGES[clamped];
}

export function getVarietyConfig(id: RiceVarietyId): RiceVarietyConfig {
  return RICE_VARIETIES.find((v) => v.id === id) ?? RICE_VARIETIES[0];
}

export function getToolConfig(id: ToolId): ToolConfig {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export function getToolTierConfig(tier: number): ToolTierConfig {
  const idx = Math.max(0, Math.min(TOOL_TIERS.length - 1, Math.floor(tier) - 1));
  return TOOL_TIERS[idx];
}

export function getHazardConfig(id: HazardId): HazardConfig {
  return HAZARDS.find((h) => h.id === id) ?? HAZARDS[0];
}

export function getMonumentConfig(id: MonumentId): MonumentConfig {
  return MONUMENTS.find((m) => m.id === id) ?? MONUMENTS[0];
}
