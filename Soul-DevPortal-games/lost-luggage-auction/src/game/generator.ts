import { AIRPORTS, BAGS, ITEMS, RIVALS, SOUNDS } from './data';
import type { Bag, Lot, LotItem, LotRival, Mood, Sound, StickerShape, TagClass } from './types';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const gauss = () => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

function weighted(weights: number[]): number {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

const STICKER_SHAPES: StickerShape[] = ['plane', 'palm', 'star', 'globe', 'mountain', 'heart'];
const STICKER_COLORS = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#fde047'];
const RIBBONS = ['#f43f5e', '#facc15', '#22d3ee', '#a3e635', '#c084fc'];

// Interior slots (in the 300x240 suitcase art space) for item placement
const SLOTS = [
  [85, 100], [130, 95], [175, 100], [220, 95],
  [85, 160], [130, 165], [175, 160], [220, 165],
];

let lotCounter = 1;

export function generateLot(airportIdx: number): Lot {
  const ap = AIRPORTS[airportIdx];
  const bagDef = BAGS[weighted(ap.bagWeights)];
  const [color, accent] = pick(bagDef.colors);
  const tag: TagClass = (['eco', 'biz', 'first'] as TagClass[])[weighted([6, 3 + airportIdx, 1 + airportIdx * 1.5])];
  const tagLuck = tag === 'first' ? 1.2 : tag === 'biz' ? 0.5 : 0;
  const luck = bagDef.luck + tagLuck;

  const stickerCount = randInt(0, 4);
  const bag: Bag = {
    type: bagDef.type,
    color,
    accent,
    tag,
    fragile: Math.random() < 0.25,
    stickers: Array.from({ length: stickerCount }, () => ({
      shape: pick(STICKER_SHAPES),
      x: rand(75, 225),
      y: rand(85, 185),
      color: pick(STICKER_COLORS),
      rot: rand(-25, 25),
    })),
    ribbon: Math.random() < 0.4 ? pick(RIBBONS) : null,
    emptyWeight: bagDef.emptyWeight,
  };

  const count = randInt(bagDef.items[0], bagDef.items[1]);
  const slots = [...SLOTS].sort(() => Math.random() - 0.5);
  const weights = ap.rarity.map((w, t) => w * Math.exp(luck * t * 0.35));
  const items: LotItem[] = [];
  for (let i = 0; i < count; i++) {
    const tier = weighted(weights);
    const pool = ITEMS.filter((it) => it.tier === tier);
    const def = pick(pool);
    const [sx, sy] = slots[i % slots.length];
    items.push({
      uid: `${lotCounter}-${i}`,
      kind: def.kind,
      value: Math.max(1, Math.round(rand(def.min, def.max) * ap.mult)),
      x: sx + rand(-8, 8),
      y: sy + rand(-6, 6),
      rot: rand(-30, 30),
    });
  }
  // fragile bags lean towards electronics/perfume
  const trueValue = items.reduce((s, it) => s + it.value, 0);
  const weight = bag.emptyWeight + items.reduce((s, it) => s + ITEMS.find((d) => d.kind === it.kind)!.weight, 0);

  const rivalPool = [...RIVALS].sort(() => Math.random() - 0.5).slice(0, 3);
  const rivals: LotRival[] = rivalPool.map((r) => {
    const estimate = Math.max(ap.minBid, trueValue * (1 + gauss() * r.accuracy));
    const wallet = ap.typical * 4 * r.wallet * rand(0.7, 1.3);
    const max = Math.min(wallet, estimate * r.aggression * rand(0.85, 1.1));
    let mood = moodFor(estimate / ap.typical);
    if (Math.random() < r.bluff) mood = invertMood(mood);
    return { id: r.id, estimate, max: Math.max(ap.minBid, Math.round(max)), mood };
  });

  return { id: lotCounter++, bag, items, trueValue, weight, rivals };
}

function moodFor(ratio: number): Mood {
  if (ratio > 2.5) return 'excited';
  if (ratio > 1.2) return 'interested';
  if (ratio > 0.55) return 'neutral';
  return 'bored';
}

function invertMood(m: Mood): Mood {
  if (m === 'excited') return 'bored';
  if (m === 'bored') return 'excited';
  if (m === 'interested') return 'neutral';
  return 'interested';
}

/** Sound profile heard when shaking: 0..4 per category, noisier without Sharp Ears */
export function shakeProfile(lot: Lot, ears: number): Record<Sound, number> {
  const raw: Record<Sound, number> = { soft: 0, clunk: 0, rattle: 0, slosh: 0, jingle: 0 };
  for (const it of lot.items) {
    const def = ITEMS.find((d) => d.kind === it.kind)!;
    raw[def.sound] += 1;
  }
  const noise = ears === 0 ? 1 : ears === 1 ? 0.5 : 0;
  const out = { ...raw };
  for (const s of SOUNDS) {
    out[s] = Math.max(0, Math.min(4, Math.round(raw[s] + (Math.random() * 2 - 1) * noise)));
  }
  if (ears === 0) {
    // only the two loudest categories are clear
    const top = [...SOUNDS].sort((a, b) => out[b] - out[a]).slice(0, 2);
    for (const s of SOUNDS) if (!top.includes(s)) out[s] = 0;
  }
  return out;
}

export function scaleReading(lot: Lot, level: number): number {
  const jitter = level === 0 ? 0.8 : level === 1 ? 0.3 : 0;
  const w = lot.weight + (Math.random() * 2 - 1) * jitter;
  return level === 0 ? Math.round(w * 2) / 2 : Math.round(w * 10) / 10;
}
