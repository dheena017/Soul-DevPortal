export interface RegionDef { name: string; level: number; fee: number; profit: number; perk: string }
/** Reached regions keep paying: the highest one sets the profit multiplier. The perk belongs to where you are. */
export const REGIONS: readonly RegionDef[] = [
  { name: 'Green Fields', level: 1, fee: 0, profit: 1, perk: 'Tips are 50% bigger' },
  { name: 'Golden Plains', level: 50, fee: 20e12, profit: 2.5, perk: 'Fields grow 50% faster' },
  { name: 'Snowy Valley', level: 62, fee: 2e15, profit: 6, perk: 'Half as many bad boxes' },
  { name: 'Tropical Island', level: 71, fee: 500e15, profit: 15, perk: 'Twice as many guests' },
  { name: 'Rice Planet', level: 78, fee: 15e18, profit: 40, perk: 'All machines run 50% faster' },
];
export const PRESTIGE_AT = 1e12;

export interface DecorDef { id: string; name: string; cost: number; charm: number }
export const DECOR: readonly DecorDef[] = [
  { id: 'tree', name: 'Tree', cost: 5e3, charm: 1 },
  { id: 'flowers', name: 'Flower bed', cost: 8e3, charm: 1 },
  { id: 'bench', name: 'Bench', cost: 15e3, charm: 1 },
  { id: 'scarecrow', name: 'Scarecrow', cost: 40e3, charm: 2 },
  { id: 'cherry', name: 'Cherry tree', cost: 120e3, charm: 2 },
  { id: 'lantern', name: 'Stone lantern', cost: 400e3, charm: 3 },
  { id: 'pond', name: 'Koi pond', cost: 2e6, charm: 4 },
  { id: 'statue', name: 'Golden bowl', cost: 25e6, charm: 6 },
];
export const MAX_DECOR = 40;

export const SHOP = [
  { id: 'overdrive', name: 'Overdrive Refill', does: 'Ready to use right now', gems: 3 },
  { id: 'gold', name: 'Golden Shower', does: 'Everything made is golden for 45 seconds', gems: 10 },
  { id: 'warp', name: 'Time Warp', does: '30 minutes of income at once', gems: 15 },
  { id: 'rp', name: 'Lab Grant', does: 'A big pack of research points', gems: 15 },
  { id: 'slot', name: 'Second Arm', does: 'Machines grab 10% more, for good', gems: 120 },
] as const;
export type ShopId = (typeof SHOP)[number]['id'];

/** Computer rivals: starting empire value, growth per hour played, recipes, prestiges. */
export const RIVALS = [
  { name: 'RiceMaster', face: 1, value: 8e15, grow: 0.25, recipes: 43, prestige: 9 },
  { name: 'FarmKing', face: 2, value: 4e14, grow: 0.2, recipes: 36, prestige: 6 },
  { name: 'TycoonPro', face: 3, value: 2e13, grow: 0.18, recipes: 28, prestige: 3 },
  { name: 'PaddyQueen', face: 4, value: 1e12, grow: 0.15, recipes: 20, prestige: 1 },
  { name: 'AgroGamer', face: 5, value: 3e10, grow: 0.12, recipes: 11, prestige: 0 },
  { name: 'GrainSprout', face: 6, value: 5e8, grow: 0.1, recipes: 7, prestige: 0 },
  { name: 'LittleHusk', face: 7, value: 5e6, grow: 0.08, recipes: 3, prestige: 0 },
] as const;
