import { CABINET_CATALOG, type CabinetSpec, type RarityTier } from '../data/CabinetCatalog';
import type { LocationDef } from '../data/Locations';

export type ItemCondition =
  | 'Intact PCB'
  | 'Fried Motherboard'
  | 'Water Damaged'
  | 'Bootleg Fake';

export interface LotItem {
  uid: string;
  spec: CabinetSpec;
  condition: ItemCondition;
  tarped: boolean;
  droneTaggedFake: boolean;
  xNorm: number; // 0..1 horizontal placement
  yNorm: number; // 0..1 vertical placement (floor plane)
  depthLayer: 0 | 1 | 2; // 0 = back, 1 = mid, 2 = front
  scale: number;
  tilt: number; // subtle -0.04..0.04 rad
  trueValue: number;
  restored: boolean;
  restoredValue: number;
  decision: 'pending' | 'sold' | 'museum';
}

export interface ClutterProp {
  kind: 'box' | 'crate' | 'barrel' | 'cable';
  xNorm: number;
  yNorm: number;
  width: number;
  height: number;
  depthLayer: 0 | 1 | 2;
}

export interface GeneratedLot {
  id: string;
  unitNumber: number;
  location: LocationDef;
  items: LotItem[];
  clutter: ClutterProp[];
  startingBid: number;
  totalTrueValue: number;
  perceivedValue: number;
  hasHiddenGrail: boolean;
}

function pickRarity(weights: Record<RarityTier, number>): RarityTier {
  const entries = Object.entries(weights) as [RarityTier, number][];
  const total = entries.reduce((acc, [, w]) => acc + w, 0);
  let roll = Math.random() * total;
  for (const [tier, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return tier;
  }
  return 'Common';
}

function pickCabinetByRarity(rarity: RarityTier): CabinetSpec {
  const pool = CABINET_CATALOG.filter((c) => c.rarity === rarity);
  if (pool.length === 0) return CABINET_CATALOG[0];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function computeItemValue(spec: CabinetSpec, condition: ItemCondition): number {
  switch (condition) {
    case 'Intact PCB':
      return spec.baseValue;
    case 'Fried Motherboard':
      return Math.round(spec.baseValue * 0.45);
    case 'Water Damaged':
      return Math.round(spec.baseValue * 0.5);
    case 'Bootleg Fake':
      return Math.max(25, Math.round(spec.baseValue * 0.1));
  }
}

export function generateLot(
  location: LocationDef,
  unitNumber: number,
  droneLevel: number
): GeneratedLot {
  const itemCount = 5 + Math.floor(Math.random() * 5); // 5 to 9 items
  const items: LotItem[] = [];

  // Distribute items across 3 depth layers so they never overlap awkwardly
  const slots: Array<{ xNorm: number; yNorm: number; depthLayer: 0 | 1 | 2; scale: number }> = [
    { xNorm: 0.18, yNorm: 0.58, depthLayer: 0, scale: 0.82 },
    { xNorm: 0.36, yNorm: 0.56, depthLayer: 0, scale: 0.82 },
    { xNorm: 0.55, yNorm: 0.57, depthLayer: 0, scale: 0.82 },
    { xNorm: 0.74, yNorm: 0.58, depthLayer: 0, scale: 0.82 },
    { xNorm: 0.25, yNorm: 0.68, depthLayer: 1, scale: 0.94 },
    { xNorm: 0.48, yNorm: 0.67, depthLayer: 1, scale: 0.94 },
    { xNorm: 0.71, yNorm: 0.69, depthLayer: 1, scale: 0.94 },
    { xNorm: 0.34, yNorm: 0.79, depthLayer: 2, scale: 1.06 },
    { xNorm: 0.62, yNorm: 0.80, depthLayer: 2, scale: 1.06 },
  ];

  // Shuffle slots and take itemCount
  const shuffledSlots = [...slots].sort(() => Math.random() - 0.5).slice(0, itemCount);

  for (let i = 0; i < shuffledSlots.length; i++) {
    const slot = shuffledSlots[i];
    const rarity = pickRarity(location.rarityWeights);
    const spec = pickCabinetByRarity(rarity);

    let condition: ItemCondition = 'Intact PCB';
    const roll = Math.random();
    if (roll < location.trapProbability) {
      condition = 'Bootleg Fake';
    } else if (roll < location.trapProbability + location.damageProbability) {
      condition = Math.random() < 0.5 ? 'Fried Motherboard' : 'Water Damaged';
    }

    const tarped = Math.random() < location.tarpProbability;
    const trueValue = computeItemValue(spec, condition);

    items.push({
      uid: `lot_${unitNumber}_item_${i}_${Math.random().toString(36).slice(2, 6)}`,
      spec,
      condition,
      tarped,
      droneTaggedFake: false,
      xNorm: slot.xNorm + (Math.random() - 0.5) * 0.04,
      yNorm: slot.yNorm + (Math.random() - 0.5) * 0.02,
      depthLayer: slot.depthLayer,
      scale: slot.scale,
      tilt: (Math.random() - 0.5) * 0.05,
      trueValue,
      restored: false,
      restoredValue: trueValue,
      decision: 'pending',
    });
  }

  // Drone auto-tags fakes
  if (droneLevel > 0) {
    const maxTags = droneLevel >= 2 ? 2 : 1;
    let tagged = 0;
    for (const item of items) {
      if (item.condition === 'Bootleg Fake' && tagged < maxTags) {
        item.droneTaggedFake = true;
        tagged++;
      }
    }
  }

  // Sort by depthLayer then yNorm for proper painter's order
  items.sort((a, b) => (a.depthLayer !== b.depthLayer ? a.depthLayer - b.depthLayer : a.yNorm - b.yNorm));

  // Generate 4–7 clutter props (cardboard boxes, crates, coiled cables)
  const clutterCount = 4 + Math.floor(Math.random() * 4);
  const clutter: ClutterProp[] = [];
  const kinds: ClutterProp['kind'][] = ['box', 'crate', 'barrel', 'cable'];
  for (let i = 0; i < clutterCount; i++) {
    const depthLayer = (Math.floor(Math.random() * 3) as 0 | 1 | 2);
    clutter.push({
      kind: kinds[Math.floor(Math.random() * kinds.length)],
      xNorm: 0.1 + Math.random() * 0.8,
      yNorm: 0.56 + depthLayer * 0.11 + Math.random() * 0.04,
      width: 34 + Math.random() * 30,
      height: 28 + Math.random() * 24,
      depthLayer,
    });
  }

  const totalTrueValue = items.reduce((sum, it) => sum + it.trueValue, 0);
  const perceivedValue = items.reduce((sum, it) => sum + it.spec.baseValue, 0);
  const hasHiddenGrail = items.some((it) => it.spec.rarity === 'Grail Prototype' && it.condition !== 'Bootleg Fake');

  // Starting bid is ~25% of perceived value, snapped to $100
  const rawStart = Math.max(200, Math.round((perceivedValue * 0.24) / 100) * 100);

  return {
    id: `unit_${unitNumber}_${Date.now()}`,
    unitNumber,
    location,
    items,
    clutter,
    startingBid: rawStart,
    totalTrueValue,
    perceivedValue,
    hasHiddenGrail,
  };
}
