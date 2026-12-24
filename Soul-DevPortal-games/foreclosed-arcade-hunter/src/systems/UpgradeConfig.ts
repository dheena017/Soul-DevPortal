export type ToolUpgradeId =
  | 'flashlight'
  | 'uvScanner'
  | 'xrayLens'
  | 'drone'
  | 'restorationBench';

export interface ToolUpgradeDef {
  id: ToolUpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  effectLabels: string[];
}

export interface HqTierDef {
  tier: number;
  name: string;
  subtitle: string;
  cost: number;
  passiveMultiplier: number;
  accentColor: string;
  bgGradient: string;
}

export const TOOL_UPGRADES: ToolUpgradeDef[] = [
  {
    id: 'flashlight',
    name: 'Wide-Beam Flashlight',
    description: 'Expands your standard halogen cone to sweep more cabinets at once.',
    maxLevel: 3,
    costs: [1200, 4500, 14000],
    effectLabels: ['145px Beam', '185px Beam', '225px Beam', '275px Beam'],
  },
  {
    id: 'uvScanner',
    name: 'UV Spectrum Scanner',
    description: 'Boosts ultraviolet beam radius and highlights hidden rarity signatures.',
    maxLevel: 3,
    costs: [1800, 6500, 18000],
    effectLabels: ['Standard UV', 'Wide UV + Tier Glow', 'Deep UV + Value Cue', 'Lab-Grade UV'],
  },
  {
    id: 'xrayLens',
    name: 'X-Ray Tarp Lens',
    description: 'Renders tarped mystery silhouettes as translucent cobalt wireframes.',
    maxLevel: 2,
    costs: [4500, 22000],
    effectLabels: ['Locked', 'Cobalt Wireframe', 'Deep Scan Wireframe'],
  },
  {
    id: 'drone',
    name: 'Inspection Drone',
    description: 'Extends shutter peek duration and auto-tags hidden bootleg fakes.',
    maxLevel: 2,
    costs: [7500, 32000],
    effectLabels: ['None', '+5s Peek & Tags 1 Fake', '+8s Peek & Tags 2 Fakes'],
  },
  {
    id: 'restorationBench',
    name: 'Restoration Bench',
    description: 'Upgrades soldering iron & CRT tools for easier, higher-value restores.',
    maxLevel: 3,
    costs: [2200, 8000, 24000],
    effectLabels: ['2.0x Restore', '2.15x Restore', '2.3x Restore', '2.5x Restore'],
  },
];

export const HQ_TIERS: HqTierDef[] = [
  {
    tier: 0,
    name: 'Dusty Garage',
    subtitle: 'Flickering fluorescent tube & folding table',
    cost: 0,
    passiveMultiplier: 1.0,
    accentColor: '#71717a',
    bgGradient: 'from-zinc-900 via-zinc-950 to-black',
  },
  {
    tier: 1,
    name: 'Strip-Mall Retro Shop',
    subtitle: 'Checkered linoleum & neon OPEN sign',
    cost: 12000,
    passiveMultiplier: 1.35,
    accentColor: '#2563eb',
    bgGradient: 'from-slate-900 via-zinc-950 to-blue-950/30',
  },
  {
    tier: 2,
    name: 'Neon Arcade Bar',
    subtitle: 'Synthwave marquee & glowing cocktail tables',
    cost: 48000,
    passiveMultiplier: 1.85,
    accentColor: '#a855f7',
    bgGradient: 'from-purple-950/40 via-zinc-950 to-indigo-950/40',
  },
  {
    tier: 3,
    name: 'Penthouse Collector Vault',
    subtitle: 'Climate-controlled glass & gold-trimmed pedestals',
    cost: 140000,
    passiveMultiplier: 2.6,
    accentColor: '#eab308',
    bgGradient: 'from-amber-950/30 via-zinc-950 to-slate-950',
  },
];

export function getFlashlightRadius(level: number): number {
  const radii = [145, 185, 225, 275];
  return radii[Math.min(Math.max(0, level), radii.length - 1)];
}

export function getUvRadius(level: number): number {
  const radii = [135, 175, 215, 260];
  return radii[Math.min(Math.max(0, level), radii.length - 1)];
}

export function getXrayRadius(level: number): number {
  const radii = [0, 165, 220];
  return radii[Math.min(Math.max(0, level), radii.length - 1)];
}

export function getRestoreMultiplier(level: number): number {
  const mults = [2.0, 2.15, 2.3, 2.5];
  return mults[Math.min(Math.max(0, level), mults.length - 1)];
}

export function getPeekDurationSeconds(droneLevel: number): number {
  if (droneLevel >= 2) return 20;
  if (droneLevel === 1) return 17;
  return 12;
}
