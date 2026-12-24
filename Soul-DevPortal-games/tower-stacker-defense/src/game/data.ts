// ---------- World layout (logical pixels) ----------
export const W = 1600;
export const H = 900;
export const GROUND = 780;
export const TX = 800; // tower centre x
export const HALF = 78; // half tower width
export const KEEP_H = 92;
export const FLOOR_H = 52;
export const MAX_ROOMS = 12;
export const MAX_LEVEL = 5;
export const CAMPAIGN_WAVES = 30;

export function floorBottom(i: number): number {
  return i === 0 ? GROUND : GROUND - KEEP_H - (i - 1) * FLOOR_H;
}
export function floorTop(i: number): number {
  return floorBottom(i) - (i === 0 ? KEEP_H : FLOOR_H);
}
export function floorCenter(i: number): number {
  return (floorBottom(i) + floorTop(i)) / 2;
}

// ---------- Rooms ----------
export type RoomId = 'archer' | 'cannon' | 'wizard' | 'mint' | 'frost' | 'barracks' | 'chapel' | 'ballista';
export type FloorType = RoomId | 'keep';
export type DamageType = 'physical' | 'magic' | 'pierce';
export type TargetKind = 'ground' | 'air' | 'both';

export interface RoomDef {
  id: FloorType;
  name: string;
  icon: string;
  desc: string;
  cost: number;
  unlockWave: number;
  color: string; // wall tint
  accent: string; // banner colour
  hp: number;
  damage?: number;
  rate?: number; // attacks per second
  range?: number;
  dmgType?: DamageType;
  targets?: TargetKind;
  splash?: number;
  chain?: number;
  slow?: number;
  income?: number; // gold / sec while a wave is running
  soldiers?: number;
  heal?: number; // hp / sec to self and neighbours
}

export const ROOMS: Record<FloorType, RoomDef> = {
  keep: {
    id: 'keep', name: 'Royal Keep', icon: '🏰', desc: 'Your heart. If the Keep falls, the run ends. Has a small built-in bow.',
    cost: 0, unlockWave: 0, color: '#8b8f9c', accent: '#c9a227', hp: 600,
    damage: 6, rate: 1, range: 290, dmgType: 'physical', targets: 'both',
  },
  archer: {
    id: 'archer', name: 'Archer Floor', icon: '🏹', desc: 'Fast arrows at ground and air. Height adds range.',
    cost: 60, unlockWave: 1, color: '#7d8a6a', accent: '#3f8f3a', hp: 120,
    damage: 9, rate: 1.4, range: 330, dmgType: 'physical', targets: 'both',
  },
  mint: {
    id: 'mint', name: 'Coin Mint', icon: '🪙', desc: 'Makes gold while a wave runs. +10% for each Mint next to it.',
    cost: 80, unlockWave: 1, color: '#9c8a5e', accent: '#e0b020', hp: 90,
    income: 2.2,
  },
  cannon: {
    id: 'cannon', name: 'Cannon Floor', icon: '💣', desc: 'Slow, heavy shells that splash a crowd. Ground only.',
    cost: 110, unlockWave: 2, color: '#6e6a66', accent: '#2d2d2d', hp: 160,
    damage: 26, rate: 0.45, range: 380, dmgType: 'physical', targets: 'ground', splash: 70,
  },
  wizard: {
    id: 'wizard', name: 'Wizard Floor', icon: '🔮', desc: 'Chain lightning. Magic ignores armour. Hits ground and air.',
    cost: 140, unlockWave: 4, color: '#6a6088', accent: '#7b4fd6', hp: 110,
    damage: 16, rate: 0.8, range: 300, dmgType: 'magic', targets: 'both', chain: 3,
  },
  frost: {
    id: 'frost', name: 'Frost Floor', icon: '❄️', desc: 'Freezing pulses slow every enemy in range.',
    cost: 120, unlockWave: 6, color: '#6f8da0', accent: '#5ec8ff', hp: 130,
    damage: 3, rate: 1, range: 230, dmgType: 'magic', targets: 'both', slow: 0.4,
  },
  barracks: {
    id: 'barracks', name: 'Barracks', icon: '🛡️', desc: 'Sends soldiers out to block and fight ground enemies.',
    cost: 130, unlockWave: 8, color: '#8a6e5a', accent: '#b8342f', hp: 180,
    soldiers: 2,
  },
  chapel: {
    id: 'chapel', name: 'Chapel', icon: '✨', desc: 'Repairs itself and the floors next to it (and the Keep).',
    cost: 150, unlockWave: 10, color: '#a39a86', accent: '#f4e6a6', hp: 100,
    heal: 6,
  },
  ballista: {
    id: 'ballista', name: 'Ballista', icon: '🎯', desc: 'Long-range bolt that pierces every ground enemy in a line. Ignores armour.',
    cost: 170, unlockWave: 11, color: '#7a6a55', accent: '#a0672c', hp: 150,
    damage: 40, rate: 0.35, range: 520, dmgType: 'pierce', targets: 'ground',
  },
};

export const ROOM_ORDER: RoomId[] = ['archer', 'mint', 'cannon', 'wizard', 'frost', 'barracks', 'chapel', 'ballista'];

export function soldiersFor(level: number): number {
  return [0, 2, 2, 3, 3, 4][level] ?? 4;
}

// ---------- Enemies ----------
export type EnemyId =
  | 'grunt' | 'runner' | 'goblinArcher' | 'bat' | 'brute' | 'bomber' | 'shaman' | 'siege' | 'wyvern' | 'knight'
  | 'skeleton' | 'ogre' | 'dragon' | 'lich' | 'climber' | 'thief';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  attackRate: number;
  gold: number;
  armor: number;
  size: number;
  color: string;
  flying?: boolean;
  ranged?: number;
  special?: 'bomber' | 'shaman' | 'siege' | 'ogre' | 'dragon' | 'lich' | 'climber' | 'thief';
  boss?: boolean;
  unlockWave: number;
  cost: number; // wave budget cost
  desc: string;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  grunt: { id: 'grunt', name: 'Grunt', hp: 30, speed: 42, damage: 6, attackRate: 1, gold: 4, armor: 0, size: 14, color: '#5f9e3a', unlockWave: 1, cost: 1, desc: 'Basic foot soldier.' },
  runner: { id: 'runner', name: 'Runner', hp: 18, speed: 88, damage: 4, attackRate: 1.3, gold: 4, armor: 0, size: 11, color: '#d18a2e', unlockWave: 2, cost: 1, desc: 'Fast and fragile.' },
  goblinArcher: { id: 'goblinArcher', name: 'Goblin Archer', hp: 24, speed: 38, damage: 5, attackRate: 0.7, gold: 6, armor: 0, size: 12, color: '#7a9e3a', ranged: 250, unlockWave: 3, cost: 1.5, desc: 'Shoots your lower floors from range.' },
  bat: { id: 'bat', name: 'Bat Swarm', hp: 26, speed: 62, damage: 5, attackRate: 1.2, gold: 6, armor: 0, size: 12, color: '#5b3f7a', flying: true, unlockWave: 4, cost: 1.5, desc: 'Flies straight at upper floors.' },
  brute: { id: 'brute', name: 'Brute', hp: 110, speed: 28, damage: 14, attackRate: 0.8, gold: 12, armor: 0.45, size: 19, color: '#8a5a3a', unlockWave: 5, cost: 3.5, desc: 'Armoured. Shrugs off arrows.' },
  bomber: { id: 'bomber', name: 'Bomber', hp: 40, speed: 52, damage: 60, attackRate: 1, gold: 8, armor: 0, size: 13, color: '#c23b2e', special: 'bomber', unlockWave: 7, cost: 2.5, desc: 'Explodes against your walls.' },
  shaman: { id: 'shaman', name: 'Shaman', hp: 50, speed: 34, damage: 5, attackRate: 1, gold: 12, armor: 0, size: 14, color: '#3aa09e', special: 'shaman', unlockWave: 9, cost: 3, desc: 'Heals nearby enemies.' },
  siege: { id: 'siege', name: 'Catapult', hp: 220, speed: 18, damage: 30, attackRate: 0.25, gold: 30, armor: 0.3, size: 24, color: '#7a5a3a', ranged: 310, special: 'siege', unlockWave: 12, cost: 9, desc: 'Lobs rocks at any floor from far away.' },
  wyvern: { id: 'wyvern', name: 'Wyvern', hp: 140, speed: 48, damage: 12, attackRate: 1, gold: 18, armor: 0.2, size: 20, color: '#3a7a5a', flying: true, unlockWave: 12, cost: 5, desc: 'Tough flyer.' },
  knight: { id: 'knight', name: 'Dark Knight', hp: 260, speed: 30, damage: 20, attackRate: 0.9, gold: 24, armor: 0.6, size: 20, color: '#3a3f55', unlockWave: 15, cost: 7, desc: 'Heavy armour. Use magic or ballista.' },
  climber: { id: 'climber', name: 'Wall Climber', hp: 34, speed: 50, damage: 4, attackRate: 1, gold: 9, armor: 0, size: 12, color: '#6a9a3a', special: 'climber', unlockWave: 6, cost: 2.5, desc: 'Climbs your wall and jams a floor until killed. Click it to knock it off!' },
  thief: { id: 'thief', name: 'Gold Thief', hp: 70, speed: 92, damage: 0, attackRate: 1, gold: 0, armor: 0, size: 13, color: '#d4a017', special: 'thief', unlockWave: 999, cost: 0, desc: 'Steals from your vault and runs. Catch him for a big reward!' },
  skeleton: { id: 'skeleton', name: 'Skeleton', hp: 22, speed: 46, damage: 5, attackRate: 1, gold: 1, armor: 0, size: 12, color: '#d8d4c0', unlockWave: 999, cost: 1, desc: 'Raised by the Lich.' },
  ogre: { id: 'ogre', name: 'Ogre King', hp: 2600, speed: 20, damage: 45, attackRate: 0.6, gold: 220, armor: 0.3, size: 40, color: '#6f8a3a', special: 'ogre', boss: true, unlockWave: 999, cost: 0, desc: 'Stomps your soldiers flat.' },
  dragon: { id: 'dragon', name: 'Ember Dragon', hp: 3300, speed: 34, damage: 24, attackRate: 0.4, gold: 400, armor: 0.25, size: 42, color: '#b03a2a', flying: true, special: 'dragon', boss: true, unlockWave: 999, cost: 0, desc: 'Burns two floors at once.' },
  lich: { id: 'lich', name: 'Lich Lord', hp: 6500, speed: 16, damage: 28, attackRate: 0.5, gold: 700, armor: 0.2, size: 36, color: '#6a4aa0', ranged: 320, special: 'lich', boss: true, unlockWave: 999, cost: 0, desc: 'Raises the dead and casts at your tower.' },
};

export const BOSS_BY_WAVE: Record<number, EnemyId> = { 10: 'ogre', 20: 'dragon', 30: 'lich' };

// ---------- Perks (pick one every 5 waves) ----------
export interface PerkDef { id: string; name: string; icon: string; desc: string; max: number }
export const PERKS: PerkDef[] = [
  { id: 'sharp', name: 'Steel Arrowheads', icon: '🏹', desc: 'Archer floors and the Keep deal +30% damage.', max: 1 },
  { id: 'powder', name: 'Black Powder', icon: '💥', desc: 'Cannons deal +25% damage with +25% splash.', max: 1 },
  { id: 'arc', name: 'Arc Conduits', icon: '⚡', desc: 'Wizard lightning chains to 2 more enemies.', max: 1 },
  { id: 'vault', name: 'Royal Vault', icon: '💰', desc: 'Coin Mints make +30% gold.', max: 1 },
  { id: 'glacier', name: 'Glacier Heart', icon: '🧊', desc: 'Frost slows 15% more. Slowed enemies take +15% damage.', max: 1 },
  { id: 'drill', name: 'Drill Sergeant', icon: '⚔️', desc: 'Soldiers get +50% health and damage.', max: 1 },
  { id: 'masonry', name: 'Masonry', icon: '🧱', desc: 'All floors and the Keep get +25% max health.', max: 3 },
  { id: 'bounty', name: 'Bounty Hunters', icon: '💀', desc: 'Kills give +20% gold.', max: 3 },
  { id: 'crit', name: 'Eagle Eye', icon: '🦅', desc: '+10% chance for attacks to deal double damage.', max: 3 },
  { id: 'quick', name: 'Quick Hands', icon: '⏱️', desc: 'All floors attack 12% faster.', max: 3 },
  { id: 'sage', name: 'Sage Wisdom', icon: '📜', desc: 'Powers recharge 20% faster.', max: 1 },
  { id: 'regen', name: 'Living Stone', icon: '🌿', desc: 'The Keep repairs 1% of its health every second.', max: 1 },
  { id: 'longbow', name: 'Longbows', icon: '🔭', desc: 'All floors get +15% range.', max: 1 },
  { id: 'engineers', name: 'Siege Engineers', icon: '🎯', desc: 'Ballista deals +40% damage and fires faster.', max: 1 },
  { id: 'holy', name: 'Holy Light', icon: '🕊️', desc: 'Chapels heal +50% and also heal soldiers.', max: 1 },
  { id: 'interest', name: 'Investments', icon: '📈', desc: 'Earn 8% interest on banked gold after each wave (max 200).', max: 3 },
];

// ---------- Powers ----------
export type AbilityId = 'meteor' | 'repair' | 'goldrush' | 'nova' | 'whirl';
export interface AbilityDef { id: AbilityId; name: string; icon: string; key: string; cd: number; desc: string; targeted?: boolean; unlockWave: number }
export const ABILITIES: AbilityDef[] = [
  { id: 'meteor', name: 'Meteor', icon: '☄️', key: '1', cd: 35, targeted: true, unlockWave: 1, desc: 'Click the ground to crush enemies in a big area.' },
  { id: 'repair', name: 'Mass Repair', icon: '🔧', key: '2', cd: 55, unlockWave: 1, desc: 'Heals every floor by 30% and the Keep by 15%.' },
  { id: 'goldrush', name: 'Gold Rush', icon: '💰', key: '3', cd: 70, unlockWave: 3, desc: 'Instantly gain gold that grows with the wave.' },
  { id: 'nova', name: 'Frost Nova', icon: '❄️', key: '4', cd: 65, unlockWave: 8, desc: 'Freezes every enemy for 3.5 seconds.' },
  { id: 'whirl', name: 'Whirlwind', icon: '🌀', key: '5', cd: 18, unlockWave: 1, desc: 'Your Champion spins for 2.5s, slashing every enemy around him.' },
];

// ---------- Floor specialisations (picked at level 3) ----------
export interface SpecDef { id: string; name: string; icon: string; desc: string }
export const SPECS: Partial<Record<RoomId, [SpecDef, SpecDef]>> = {
  archer: [
    { id: 'volley', name: 'Volley', icon: '🏹', desc: 'Shoots 3 arrows at 3 different enemies (70% damage each).' },
    { id: 'fire', name: 'Fire Arrows', icon: '🔥', desc: 'Arrows set enemies on fire, burning for extra damage over 3s.' },
  ],
  cannon: [
    { id: 'mortar', name: 'Mortar', icon: '🎇', desc: '+40% range and +35% splash size.' },
    { id: 'grape', name: 'Rapid Battery', icon: '💥', desc: 'Fires 70% faster.' },
  ],
  wizard: [
    { id: 'storm', name: 'Storm Caller', icon: '⛈️', desc: 'Lightning chains to 3 more enemies.' },
    { id: 'arcane', name: 'Arcane Lance', icon: '🔮', desc: '+90% damage and breaks magic shields twice as fast.' },
  ],
  frost: [
    { id: 'blizzard', name: 'Blizzard', icon: '🌨️', desc: '+35% range.' },
    { id: 'shatter', name: 'Shatter', icon: '🧊', desc: 'Pulses briefly freeze enemies solid. Frozen enemies take +30% damage.' },
  ],
  mint: [
    { id: 'bank', name: 'Royal Bank', icon: '🏦', desc: 'This Mint makes +60% gold.' },
    { id: 'bounty', name: 'Bounty Office', icon: '💀', desc: 'Every kill gives +12% more gold.' },
  ],
  barracks: [
    { id: 'knights', name: 'Knights', icon: '🐴', desc: 'Soldiers get +70% health and damage.' },
    { id: 'pikemen', name: 'Pikemen', icon: '🔱', desc: '+2 extra soldiers.' },
  ],
  chapel: [
    { id: 'sanctuary', name: 'Sanctuary', icon: '⛪', desc: 'Heals 2 floors above and below, and twice as strong on the Keep.' },
    { id: 'blessing', name: 'Battle Hymn', icon: '🎺', desc: 'Floors next to this Chapel attack 30% faster.' },
  ],
  ballista: [
    { id: 'heavy', name: 'Siege Bolt', icon: '🪨', desc: '+70% damage.' },
    { id: 'repeater', name: 'Repeater', icon: '⚙️', desc: 'Fires twice as fast with 30% less damage.' },
  ],
};

// ---------- Elite enemies ----------
export type EliteId = 'giant' | 'swift' | 'armored' | 'regen' | 'shielded';
export interface EliteDef { id: EliteId; name: string; color: string; desc: string }
export const ELITES: Record<EliteId, EliteDef> = {
  giant: { id: 'giant', name: 'Giant', color: '#ff8a3d', desc: 'Huge, with 2.5× health.' },
  swift: { id: 'swift', name: 'Swift', color: '#ffe14d', desc: 'Moves 70% faster.' },
  armored: { id: 'armored', name: 'Ironclad', color: '#9fb4d0', desc: 'Extra armour against physical damage.' },
  regen: { id: 'regen', name: 'Troll-blooded', color: '#6bff8a', desc: 'Regenerates health quickly.' },
  shielded: { id: 'shielded', name: 'Warded', color: '#7ad8ff', desc: 'A magic shield soaks damage first.' },
};

// ---------- Wave events ----------
export type ModId = 'fog' | 'gold' | 'armored' | 'swarm' | 'bloodmoon' | 'haste';
export interface ModDef { id: ModId; name: string; icon: string; desc: string; color: string }
export const MODS: Record<ModId, ModDef> = {
  fog: { id: 'fog', name: 'Thick Fog', icon: '☁️', desc: 'Your floors have 20% less range.', color: '#b8c4d0' },
  gold: { id: 'gold', name: 'Treasure Wave', icon: '💰', desc: 'Enemies drop 60% more gold.', color: '#ffd34d' },
  armored: { id: 'armored', name: 'Iron Horde', icon: '🛡️', desc: 'Enemies have +15% armour. Magic and ballista bolts ignore it.', color: '#9fb4d0' },
  swarm: { id: 'swarm', name: 'Swarm', icon: '🐜', desc: '40% more enemies, each with 30% less health.', color: '#c8a060' },
  bloodmoon: { id: 'bloodmoon', name: 'Blood Moon', icon: '🌕', desc: 'Elites are 3× as common and always drop treasure.', color: '#ff6b5b' },
  haste: { id: 'haste', name: 'Forced March', icon: '💨', desc: 'Enemies move 20% faster.', color: '#bde0ff' },
};

// ---------- Wave bounties (optional goals) ----------
export type BountyId = 'hero' | 'cross' | 'combo' | 'elites' | 'speed';
export interface Bounty { id: BountyId; text: string; goal: number; progress: number; reward: number; done: boolean; failed: boolean }

// ---------- Champion ----------
export const HERO = { hp: 240, dmg: 18, rate: 1.4, speed: 170, reach: 30, maxLevel: 10, respawn: 10 };
export function heroXpNext(level: number) { return Math.round(40 * Math.pow(level, 1.6)); }

// ---------- Loot ----------
export type LootKind = 'gold' | 'rage' | 'heal' | 'gem';

// ---------- Permanent upgrades (bought with Crowns) ----------
export interface MetaDef { id: string; name: string; icon: string; desc: string; costs: number[] }
export const META: MetaDef[] = [
  { id: 'startGold', name: 'War Chest', icon: '💰', desc: '+40 starting gold per level.', costs: [2, 4, 6, 9, 12] },
  { id: 'keepHp', name: 'Fortified Keep', icon: '🏰', desc: '+12% Keep health per level.', costs: [2, 4, 6, 9, 12] },
  { id: 'income', name: 'Tax Collectors', icon: '🪙', desc: '+6% all gold earned per level.', costs: [3, 5, 8, 11, 15] },
  { id: 'cooldown', name: 'Battle Mages', icon: '🔮', desc: 'Powers recharge 7% faster per level.', costs: [3, 5, 8, 11, 15] },
  { id: 'headStart', name: 'Head Start', icon: '🏗️', desc: 'Start with free floors: Archer, then +Mint, then +Cannon.', costs: [4, 8, 14] },
  { id: 'scholars', name: 'Royal Scholars', icon: '📚', desc: 'Perk picks show 4 choices instead of 3.', costs: [10] },
  { id: 'fortune', name: 'Fortune Teller', icon: '🎲', desc: 'One free reroll of perk choices per pick (per level).', costs: [6, 12] },
];

// ---------- Difficulty ----------
export type DiffId = 'easy' | 'normal' | 'hard';
export interface DiffDef { id: DiffId; name: string; hp: number; budget: number; gold: number; crowns: number; desc: string }
export const DIFFS: Record<DiffId, DiffDef> = {
  easy: { id: 'easy', name: 'Squire', hp: 0.75, budget: 0.85, gold: 1.15, crowns: 0.7, desc: 'Weaker enemies, more gold.' },
  normal: { id: 'normal', name: 'Knight', hp: 1, budget: 1, gold: 1, crowns: 1, desc: 'The intended challenge.' },
  hard: { id: 'hard', name: 'Warlord', hp: 1.35, budget: 1.2, gold: 0.9, crowns: 1.6, desc: 'Brutal hordes. More Crowns.' },
};

export const START_GOLD = 220;
