export type Sound = 'soft' | 'clunk' | 'rattle' | 'slosh' | 'jingle';

export type ItemKind =
  | 'tshirt' | 'socks' | 'jeans' | 'book' | 'toiletry' | 'umbrella' | 'duck' | 'teddy' | 'sneakers'
  | 'headphones' | 'sunglasses' | 'perfume' | 'camera' | 'phone' | 'tablet'
  | 'laptop' | 'console' | 'drone' | 'handbag' | 'ring' | 'necklace'
  | 'watch' | 'goldbar' | 'prototype' | 'diamond' | 'vintagecam';

export type Tier = 0 | 1 | 2 | 3;

export interface ItemDef {
  kind: ItemKind;
  name: string;
  tier: Tier;
  min: number;
  max: number;
  weight: number;
  sound: Sound;
  luxury: boolean;
}

export interface LotItem {
  uid: string;
  kind: ItemKind;
  value: number;
  x: number;
  y: number;
  rot: number;
}

export type BagType = 'carry' | 'hardshell' | 'duffel' | 'trunk' | 'backpack' | 'designer';
export type TagClass = 'eco' | 'biz' | 'first';
export type StickerShape = 'plane' | 'palm' | 'star' | 'globe' | 'mountain' | 'heart';

export interface Sticker {
  shape: StickerShape;
  x: number;
  y: number;
  color: string;
  rot: number;
}

export interface Bag {
  type: BagType;
  color: string;
  accent: string;
  tag: TagClass;
  fragile: boolean;
  stickers: Sticker[];
  ribbon: string | null;
  emptyWeight: number;
}

export type Mood = 'thinking' | 'bored' | 'neutral' | 'interested' | 'excited' | 'sweat' | 'fold' | 'win';

export interface LotRival {
  id: string;
  estimate: number;
  max: number;
  mood: Mood;
}

export interface Lot {
  id: number;
  bag: Bag;
  items: LotItem[];
  trueValue: number;
  weight: number;
  rivals: LotRival[];
}

export type UpgradeId = 'xray' | 'dog' | 'scale' | 'tokens' | 'ears' | 'appraiser';

export interface SaveData {
  cash: number;
  day: number;
  airport: number;
  unlocked: number[];
  upgrades: Record<UpgradeId, number>;
  collection: Partial<Record<ItemKind, number>>;
  stats: { won: number; profit: number; bestFind: number; bestKind: ItemKind | null };
  muted: boolean;
}
