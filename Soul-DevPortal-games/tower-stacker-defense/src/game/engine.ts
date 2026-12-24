import {
  ABILITIES, CAMPAIGN_WAVES, DIFFS, ELITES, ENEMIES, FLOOR_H, GROUND, HALF, HERO, MAX_LEVEL, MAX_ROOMS, PERKS, ROOMS, START_GOLD, TX, W,
  floorCenter, floorTop, floorBottom, heroXpNext, soldiersFor,
  MODS, type Bounty, type ModId,
  type AbilityId, type DamageType, type DiffId, type EliteId, type EnemyDef, type EnemyId, type FloorType, type LootKind, type PerkDef, type RoomId,
} from './data';
import { buildWave, type Side, type Spawn, type WavePlan } from './waves';
import { sfx } from './audio';
import type { MetaSave } from './save';

let UID = 1;
const uid = () => UID++;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Floor {
  uid: number; type: FloorType; level: number; hp: number; maxHp: number; cd: number;
  ruined: boolean; invested: number; spawnT: number; flash: number; recoil: number; incomeAcc: number; built: number; dropT?: number;
  spec: string | null;
}
export interface Enemy {
  uid: number; def: EnemyDef; x: number; y: number; hp: number; maxHp: number; dir: 1 | -1;
  slowT: number; slowAmt: number; freezeT: number; atkCd: number; specialT: number;
  state: 'walk' | 'attack' | 'fight'; targetFloor: number; fightSoldier: number | null;
  flash: number; anim: number; standX: number; dead: boolean; goldMul: number;
  size: number; speedMul: number; armorAdd: number; dmgMul: number; elite: EliteId | null; shield: number; maxShield: number;
  burnT: number; burnDps: number; fleeing: boolean; climbing: boolean; loot: number; heroHit: boolean;
}
export interface Hero {
  x: number; hp: number; maxHp: number; level: number; xp: number; dir: 1 | -1; targetX: number; atkCd: number;
  anim: number; flash: number; moving: boolean; target: number | null; respawnT: number; whirlT: number; whirlTick: number; swing: number; commandT: number;
  swingKind: number; idleSeed: number;
}
export interface Loot { uid: number; x: number; y: number; vy: number; kind: LootKind; amount: number; life: number; t: number }
export interface Corpse { e: Enemy; t: number }
export interface Soldier {
  uid: number; floorUid: number; x: number; dir: 1 | -1; slot: number; hp: number; maxHp: number; dmg: number;
  atkCd: number; flash: number; anim: number; target: number | null; moving: boolean;
  face: 1 | -1; patrolX: number; patrolT: number; swings?: number;
}
export type ProjKind = 'arrow' | 'cannon' | 'bolt' | 'enemyArrow' | 'rock' | 'fireball' | 'meteor' | 'magic';
export interface Projectile {
  kind: ProjKind; x: number; y: number; vx: number; vy: number; t: number; tMax: number;
  target: number | null; tx: number; ty: number; dmg: number; dmgType: DamageType; splash: number;
  hits: number[]; owner: 'tower' | 'enemy'; floor: number; dead: boolean; crit: boolean; burn?: number;
}
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; grav: number; kind: 'spark' | 'smoke' | 'debris' | 'glow' | 'snow' | 'leaf' }
export interface FloatText { x: number; y: number; text: string; color: string; life: number; size: number }
export interface Bolt { pts: { x: number; y: number }[]; life: number; color: string }
export interface Ring { x: number; y: number; r: number; maxR: number; life: number; max: number; color: string }

export type GameState = 'build' | 'wave' | 'perk' | 'over' | 'victory';

export interface RunSnapshot {
  diff: DiffId; wave: number; gold: number; seed: number; endless: boolean;
  floors: { type: FloorType; level: number; hp: number; ruined: boolean; invested: number; spec?: string | null }[];
  hero?: { level: number; xp: number }; gems?: number;
  perks: Record<string, number>; kills: number; bossKills: number; goldEarned: number;
  cds: Record<string, number>;
  crownsPaid?: number;
}

export interface FloorStats {
  damage: number; rate: number; range: number; splash: number; chain: number; slow: number; income: number;
  soldiers: number; heal: number; maxHp: number; soldierHp: number; soldierDmg: number;
}

export class Game {
  diff: DiffId;
  meta: MetaSave;
  state: GameState = 'build';
  floors: Floor[] = [];
  enemies: Enemy[] = [];
  soldiers: Soldier[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  texts: FloatText[] = [];
  bolts: Bolt[] = [];
  rings: Ring[] = [];
  coinFx: { x: number; y: number; t: number; big: boolean }[] = [];
  gold = START_GOLD;
  wave = 0; // last wave started
  seed = Math.floor(Math.random() * 1e9);
  endless = false;
  time = 0; // seconds of game time
  waveTime = 0;
  speed = 1;
  paused = false;
  shake = 0;
  perks: Record<string, number> = {};
  perkChoices: PerkDef[] = [];
  rerollsLeft = 0;
  cds: Record<AbilityId, number> = { meteor: 0, repair: 0, goldrush: 0, nova: 0, whirl: 0 };
  hero: Hero = { x: TX + HALF + 40, hp: HERO.hp, maxHp: HERO.hp, level: 1, xp: 0, dir: 1, targetX: TX + HALF + 40, atkCd: 0, anim: 0, flash: 0, moving: false, target: null, respawnT: 0, whirlT: 0, whirlTick: 0, swing: 0, commandT: 0, swingKind: 0, idleSeed: Math.random() * 7 };
  loot: Loot[] = [];
  corpses: Corpse[] = [];
  moveMarker: { x: number; t: number } | null = null;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  rageT = 0;
  gems = 0;
  crossCd = 0;
  keepHit = false;
  shatterActive = false;
  jammed = new Set<number>();
  bounty: Bounty | null = null;
  hitSource: 'hero' | 'cross' | null = null;
  waveElites = 0;
  spawnQueue: Spawn[] = [];
  plan: WavePlan | null = null;
  nextPlan: WavePlan;
  kills = 0;
  bossKills = 0;
  goldEarned = 0;
  banner: { text: string; sub: string; life: number; color: string } | null = null;
  lastWaveBonus = 0;
  crownsPaid = 0;
  autoStart = false;
  autoTimer = 0;
  onChange: (() => void) | null = null;
  onEnd: ((victory: boolean) => void) | null = null;
  onCheckpoint: ((s: RunSnapshot) => void) | null = null;

  constructor(diff: DiffId, meta: MetaSave, snap?: RunSnapshot | null) {
    this.diff = diff;
    this.meta = meta;
    this.floors.push(this.makeFloor('keep', 1));
    if (snap) {
      this.wave = snap.wave;
      this.gold = snap.gold;
      this.seed = snap.seed;
      this.endless = snap.endless;
      this.perks = { ...snap.perks };
      this.kills = snap.kills;
      this.bossKills = snap.bossKills;
      this.goldEarned = snap.goldEarned;
      this.crownsPaid = snap.crownsPaid ?? 0;
      this.floors = snap.floors.map((f) => {
        const fl = this.makeFloor(f.type, f.level);
        fl.invested = f.invested;
        fl.ruined = f.ruined;
        fl.hp = f.ruined ? 0 : Math.min(f.hp, fl.maxHp);
        fl.spec = f.spec ?? null;
        return fl;
      });
      for (const a of ABILITIES) this.cds[a.id] = snap.cds[a.id] ?? 0;
      if (snap.hero) { this.hero.level = snap.hero.level; this.hero.xp = snap.hero.xp; }
      this.gems = snap.gems ?? 0;
    } else {
      this.gold = START_GOLD + 40 * this.metaLv('startGold');
      const hs = this.metaLv('headStart');
      const free: RoomId[] = ['archer', 'mint', 'cannon'];
      for (let i = 0; i < hs; i++) {
        const f = this.makeFloor(free[i], 1);
        f.invested = ROOMS[free[i]].cost;
        this.floors.push(f);
      }
    }
    this.hero.maxHp = this.heroMaxHp();
    this.hero.hp = this.hero.maxHp;
    this.nextPlan = buildWave(this.wave + 1, this.diff, this.seed);
    this.banner = snap
      ? { text: `Wave ${this.wave} cleared`, sub: 'Run restored. Build, then start the next wave.', life: 3, color: '#ffd86b' }
      : { text: 'Build your tower', sub: 'Stack floors, then press Start Wave', life: 4, color: '#ffd86b' };
  }

  // ---------- helpers ----------
  metaLv(id: string) { return this.meta.upgrades[id] ?? 0; }
  perk(id: string) { return this.perks[id] ?? 0; }
  get keep() { return this.floors[0]; }
  get rooms() { return this.floors.length - 1; }
  goldMul() { return DIFFS[this.diff].gold * (1 + 0.06 * this.metaLv('income')); }
  cdMul() { return (1 - 0.07 * this.metaLv('cooldown')) * (this.perk('sage') ? 0.8 : 1); }
  hpScale(n: number) { return (1 + 0.1 * (n - 1) + 0.003 * (n - 1) * (n - 1)) * DIFFS[this.diff].hp; }
  get mod(): ModId | null { return this.state === 'wave' ? this.plan?.mod ?? null : null; }

  heroMaxHp() { return HERO.hp * (1 + 0.25 * (this.hero.level - 1)) * (1 + 0.25 * this.perk('masonry') * 0.5); }
  heroDmg() { return HERO.dmg * (1 + 0.32 * (this.hero.level - 1)); }

  stats(type: FloorType, level: number, spec: string | null = null): FloorStats {
    const d = ROOMS[type];
    const lv = level - 1;
    let damage = (d.damage ?? 0) * (1 + 0.55 * lv);
    let rate = (d.rate ?? 0) * (1 + 0.08 * lv) * (1 + 0.12 * this.perk('quick'));
    let range = (d.range ?? 0) * (1 + 0.04 * lv) * (this.perk('longbow') ? 1.15 : 1);
    let splash = (d.splash ?? 0) * (1 + 0.08 * lv);
    let chain = (d.chain ?? 0) + Math.floor(lv / 2);
    let slow = d.slow ? Math.min(0.75, d.slow + 0.05 * lv + (this.perk('glacier') ? 0.15 : 0)) : 0;
    let income = (d.income ?? 0) * (1 + 0.5 * lv) * (this.perk('vault') ? 1.3 : 1);
    let heal = (d.heal ?? 0) * (1 + 0.5 * lv) * (this.perk('holy') ? 1.5 : 1);
    let maxHp = d.hp * (1 + 0.35 * lv) * (1 + 0.25 * this.perk('masonry'));
    if (type === 'keep') {
      maxHp = d.hp * (1 + 0.3 * lv) * (1 + 0.12 * this.metaLv('keepHp')) * (1 + 0.25 * this.perk('masonry'));
      damage = (d.damage ?? 0) * (1 + 0.7 * lv);
    }
    if ((type === 'archer' || type === 'keep') && this.perk('sharp')) damage *= 1.3;
    if (type === 'cannon' && this.perk('powder')) { damage *= 1.25; splash *= 1.25; }
    if (type === 'wizard' && this.perk('arc')) chain += 2;
    if (type === 'ballista' && this.perk('engineers')) { damage *= 1.4; rate *= 1.2; }
    const drill = this.perk('drill') ? 1.5 : 1;
    const out: FloorStats = {
      damage, rate, range, splash, chain, slow, income, heal, maxHp,
      soldiers: type === 'barracks' ? soldiersFor(level) : 0,
      soldierHp: 70 * (1 + 0.35 * lv) * drill,
      soldierDmg: 7 * (1 + 0.45 * lv) * drill,
    };
    switch (spec) {
      case 'mortar': out.range *= 1.4; out.splash *= 1.35; break;
      case 'grape': out.rate *= 1.7; break;
      case 'storm': out.chain += 3; break;
      case 'arcane': out.damage *= 1.9; break;
      case 'blizzard': out.range *= 1.35; break;
      case 'bank': out.income *= 1.6; break;
      case 'knights': out.soldierHp *= 1.7; out.soldierDmg *= 1.7; break;
      case 'pikemen': out.soldiers += 2; break;
      case 'heavy': out.damage *= 1.7; break;
      case 'repeater': out.rate *= 2; out.damage *= 0.7; break;
    }
    return out;
  }

  chooseSpec(i: number, id: string) {
    const f = this.floors[i];
    if (!f || f.level < 3 || f.spec) return;
    f.spec = id;
    const cy = floorCenter(i);
    for (let k = 0; k < 30; k++) this.spawnParticle(TX + rand(-HALF, HALF), cy + rand(-20, 20), rand(-60, 60), rand(-180, -40), 'glow', '#bde0ff', rand(2, 4), 0.9, 60);
    this.addText(TX, floorTop(i) - 6, 'New path chosen!', '#bde0ff', 18);
    sfx('perk');
    this.changed();
  }

  makeFloor(type: FloorType, level: number): Floor {
    const s = this.stats(type, level);
    return { uid: uid(), type, level, hp: s.maxHp, maxHp: s.maxHp, cd: rand(0, 0.5), ruined: false, invested: 0, spawnT: 1, flash: 0, recoil: 0, incomeAcc: 0, built: 0.6, dropT: type === 'keep' ? 0 : 1, spec: null };
  }

  refreshMaxHp() {
    for (const f of this.floors) {
      const m = this.stats(f.type, f.level).maxHp;
      if (Math.abs(m - f.maxHp) > 0.01) {
        const frac = f.maxHp > 0 ? f.hp / f.maxHp : 1;
        f.maxHp = m;
        if (!f.ruined) f.hp = m * frac;
      }
    }
  }

  buildCost(type: RoomId) { return Math.round(ROOMS[type].cost * (1 + 0.1 * this.rooms)); }
  upgradeCost(f: Floor) {
    if (f.level >= MAX_LEVEL) return 0;
    if (f.type === 'keep') return 150 * f.level;
    return Math.round(ROOMS[f.type].cost * (0.8 + 0.6 * f.level));
  }
  repairCost(f: Floor) {
    if (f.ruined) return Math.max(10, Math.round(f.invested * 0.45));
    const missing = 1 - f.hp / f.maxHp;
    if (missing < 0.01) return 0;
    const base = f.type === 'keep' ? 300 + 150 * f.level : f.invested;
    return Math.max(5, Math.round(base * 0.35 * missing));
  }
  sellValue(f: Floor) { return Math.round(f.invested * (this.state === 'build' && f.built > 0 ? 1 : 0.6) * (f.ruined ? 0.5 : 1)); }
  isUnlocked(type: RoomId) { return ROOMS[type].unlockWave <= Math.max(1, this.wave + 1); }

  // ---------- player actions ----------
  build(type: RoomId): boolean {
    const cost = this.buildCost(type);
    if (this.rooms >= MAX_ROOMS || !this.isUnlocked(type) || this.gold < cost || this.state === 'over' || this.state === 'victory') { sfx('error'); return false; }
    this.gold -= cost;
    const f = this.makeFloor(type, 1);
    f.invested = cost;
    this.floors.push(f);
    const i = this.floors.length - 1;
    for (let k = 0; k < 18; k++) this.spawnParticle(TX + rand(-HALF, HALF), floorBottom(i) - rand(0, 10), rand(-60, 60), rand(-140, -20), 'smoke', '#cbbfa8', rand(4, 9), 0.9, -30);
    this.addText(TX, floorTop(i) - 8, `${ROOMS[type].icon} ${ROOMS[type].name}`, '#ffe9a8', 16);
    sfx('build');
    this.changed();
    return true;
  }

  upgrade(i: number): boolean {
    const f = this.floors[i];
    if (!f || f.ruined || f.level >= MAX_LEVEL) { sfx('error'); return false; }
    const cost = this.upgradeCost(f);
    if (this.gold < cost) { sfx('error'); return false; }
    this.gold -= cost;
    f.invested += cost;
    const frac = f.hp / f.maxHp;
    f.level++;
    f.maxHp = this.stats(f.type, f.level).maxHp;
    f.hp = Math.min(f.maxHp, f.maxHp * frac + f.maxHp * 0.2);
    const cy = floorCenter(i);
    for (let k = 0; k < 24; k++) this.spawnParticle(TX + rand(-HALF, HALF), cy + rand(-20, 20), rand(-40, 40), rand(-160, -40), 'glow', '#ffe27a', rand(2, 4), 0.8, 60);
    this.addText(TX, floorTop(i) - 6, `Level ${f.level}!`, '#ffe27a', 18);
    sfx('upgrade');
    this.changed();
    return true;
  }

  repair(i: number): boolean {
    const f = this.floors[i];
    const cost = f ? this.repairCost(f) : 0;
    if (!f || cost === 0 || this.gold < cost) { sfx('error'); return false; }
    this.gold -= cost;
    f.ruined = false;
    f.hp = f.maxHp;
    f.spawnT = 1;
    this.addText(TX, floorTop(i) - 6, 'Repaired', '#8cff9a', 16);
    for (let k = 0; k < 14; k++) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(i), rand(-30, 30), rand(-90, -20), 'glow', '#8cff9a', 3, 0.7, 0);
    sfx('build');
    this.changed();
    return true;
  }

  sell(i: number): boolean {
    if (i <= 0 || !this.floors[i]) { sfx('error'); return false; }
    const f = this.floors[i];
    const v = this.sellValue(f);
    this.gold += v;
    this.removeFloor(i);
    this.addText(TX, floorTop(Math.min(i, this.floors.length - 1)) - 6, `+${v}g`, '#ffd34d', 16);
    sfx('sell');
    this.changed();
    return true;
  }

  removeFloor(i: number) {
    const f = this.floors[i];
    this.soldiers = this.soldiers.filter((s) => s.floorUid !== f.uid);
    this.floors.splice(i, 1);
    for (const e of this.enemies) {
      if (e.targetFloor === i) e.targetFloor = this.retarget(e);
      else if (e.targetFloor > i) e.targetFloor--;
      if (e.def.flying) e.y = clamp(e.y, floorTop(e.targetFloor) + 6, floorBottom(e.targetFloor) - 6);
    }
  }

  move(i: number, d: -1 | 1): boolean {
    const j = i + d;
    if (i <= 0 || j <= 0 || j >= this.floors.length || this.state !== 'build') { sfx('error'); return false; }
    [this.floors[i], this.floors[j]] = [this.floors[j], this.floors[i]];
    sfx('click');
    this.changed();
    return true;
  }

  canUse(id: AbilityId) {
    const a = ABILITIES.find((x) => x.id === id)!;
    if (id === 'whirl' && this.hero.hp <= 0) return false;
    return this.state === 'wave' && this.cds[id] <= 0 && this.wave >= a.unlockWave;
  }

  useAbility(id: AbilityId, x = TX): boolean {
    if (!this.canUse(id)) { sfx('error'); return false; }
    const a = ABILITIES.find((q) => q.id === id)!;
    this.cds[id] = a.cd * this.cdMul();
    if (id === 'meteor') {
      const tx = clamp(x, 40, W - 40);
      this.projectiles.push({ kind: 'meteor', x: tx - 260, y: -80, vx: 260 / 0.9, vy: (GROUND + 80) / 0.9, t: 0, tMax: 0.9, target: null, tx, ty: GROUND, dmg: 120 + this.wave * 10, dmgType: 'magic', splash: 140, hits: [], owner: 'tower', floor: 0, dead: false, crit: false });
      sfx('meteor');
    } else if (id === 'repair') {
      for (const f of this.floors) if (!f.ruined) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * (f.type === 'keep' ? 0.15 : 0.3));
      for (let i = 0; i < this.floors.length; i++) for (let k = 0; k < 6; k++) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(i), rand(-20, 20), rand(-80, -20), 'glow', '#8cff9a', 3, 0.8, 0);
      this.addText(TX, floorTop(this.floors.length - 1) - 20, 'Mass Repair!', '#8cff9a', 20);
      sfx('heal');
    } else if (id === 'goldrush') {
      const g = Math.round((50 + this.wave * 10) * this.goldMul());
      this.earn(g);
      this.addText(TX, floorTop(this.floors.length - 1) - 20, `Gold Rush +${g}g`, '#ffd34d', 22);
      for (let k = 0; k < 40; k++) this.spawnParticle(TX + rand(-HALF, HALF), floorTop(this.floors.length - 1), rand(-200, 200), rand(-300, -100), 'spark', '#ffd34d', 3, 1.2, 500);
      sfx('coin');
    } else if (id === 'whirl') {
      this.hero.whirlT = 2.5;
      this.hero.whirlTick = 0;
      this.addText(this.hero.x, GROUND - 70, 'Whirlwind!', '#bde0ff', 18);
      sfx('bolt');
    } else if (id === 'nova') {
      for (const e of this.enemies) e.freezeT = e.def.boss ? 1.5 : 3.5;
      this.rings.push({ x: TX, y: GROUND - 200, r: 0, maxR: 1100, life: 0.8, max: 0.8, color: '#9be7ff' });
      sfx('frost');
    }
    this.changed();
    return true;
  }

  startWave() {
    if (this.state !== 'build') return;
    this.wave++;
    this.plan = this.nextPlan;
    this.spawnQueue = this.plan.spawns.map((s) => ({ ...s }));
    this.state = 'wave';
    this.waveTime = 0;
    this.keepHit = false;
    for (const f of this.floors) f.built = 0;
    this.waveElites = 0;
    this.bounty = this.rollBounty();
    if (this.plan.boss) {
      this.banner = { text: `⚠ ${ENEMIES[this.plan.boss].name} approaches!`, sub: `Wave ${this.wave}`, life: 3.5, color: '#ff6b5b' };
      sfx('boss');
    } else {
      const season = this.wave > 1 && this.wave % 10 === 1 ? ['🌸 Spring returns', '🍂 Autumn falls', '❄️ Winter has come'][Math.floor((this.wave - 1) / 10) % 3] + ' · ' : '';
      const sideTxt = season + (this.plan.pattern === 'left' ? 'Mostly from the LEFT' : this.plan.pattern === 'right' ? 'Mostly from the RIGHT' : this.plan.pattern === 'pincer' ? 'Pincer attack!' : 'From both sides');
      const md = this.plan.mod ? MODS[this.plan.mod] : null;
      this.banner = md
        ? { text: `${md.icon} ${md.name}`, sub: `Wave ${this.wave} · ${md.desc}`, life: 3.2, color: md.color }
        : { text: `Wave ${this.wave}`, sub: sideTxt, life: 2.5, color: '#ffd86b' };
      sfx('wave');
    }
    this.changed();
  }

  private rollBounty(): Bounty | null {
    const n = this.wave;
    if (n < 2) return null;
    const reward = Math.round((35 + n * 7) * this.goldMul());
    const opts: Bounty[] = [
      { id: 'hero', text: '', goal: Math.round(6 + n * 0.6), progress: 0, reward, done: false, failed: false },
      { id: 'cross', text: '', goal: Math.round(3 + n * 0.25), progress: 0, reward, done: false, failed: false },
      { id: 'combo', text: '', goal: Math.min(40, 10 + Math.floor(n / 2)), progress: 0, reward, done: false, failed: false },
      { id: 'speed', text: '', goal: Math.round(Math.max(0, ...(this.plan?.spawns.map((q) => q.t) ?? [0])) + 22), progress: 0, reward, done: false, failed: false },
    ];
    if (n >= 6) opts.push({ id: 'elites', text: '', goal: 2 + Math.floor(n / 10), progress: 0, reward: Math.round(reward * 1.2), done: false, failed: false });
    const b = opts[Math.floor(Math.random() * opts.length)];
    b.text = b.id === 'hero' ? `Champion: slay ${b.goal} enemies`
      : b.id === 'cross' ? `Crossbow: finish off ${b.goal} enemies`
      : b.id === 'combo' ? `Reach a ${b.goal}-kill combo`
      : b.id === 'speed' ? `Clear the wave within ${b.goal}s`
      : `Slay ${b.goal} elite enemies`;
    return b;
  }

  private bountyStep(kind: 'hero' | 'cross' | 'combo' | 'elites', value: number) {
    const b = this.bounty;
    if (!b || b.done || b.failed || b.id !== kind) return;
    b.progress = kind === 'combo' ? Math.max(b.progress, value) : b.progress + value;
    if (b.progress >= b.goal) {
      b.progress = b.goal;
      b.done = true;
      this.earn(b.reward);
      this.addText(TX, GROUND - 200, `Bounty complete! +${b.reward}g`, '#ffd34d', 20);
      for (let k = 0; k < 6; k++) this.coinFx.push({ x: TX, y: GROUND - 200, t: -k * 0.05, big: true });
      sfx('perk');
    }
  }

  choosePerk(id: string) {
    if (this.state !== 'perk') return;
    this.perks[id] = (this.perks[id] ?? 0) + 1;
    this.refreshMaxHp();
    this.perkChoices = [];
    this.state = 'build';
    sfx('perk');
    this.checkpoint();
    this.changed();
  }

  rollPerks() {
    const n = 3 + this.metaLv('scholars');
    const pool = PERKS.filter((p) => this.perk(p.id) < p.max);
    const out: PerkDef[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    this.perkChoices = out;
  }

  reroll() {
    if (this.rerollsLeft <= 0) return;
    this.rerollsLeft--;
    this.rollPerks();
    sfx('click');
    this.changed();
  }

  continueEndless() {
    this.endless = true;
    this.state = 'build';
    this.nextPlan = buildWave(this.wave + 1, this.diff, this.seed);
    this.checkpoint();
    this.changed();
  }

  snapshot(): RunSnapshot {
    return {
      diff: this.diff, wave: this.wave, gold: Math.floor(this.gold), seed: this.seed, endless: this.endless,
      floors: this.floors.map((f) => ({ type: f.type, level: f.level, hp: f.hp, ruined: f.ruined, invested: f.invested, spec: f.spec })),
      hero: { level: this.hero.level, xp: this.hero.xp }, gems: this.gems,
      perks: { ...this.perks }, kills: this.kills, bossKills: this.bossKills, goldEarned: this.goldEarned,
      cds: { ...this.cds }, crownsPaid: this.crownsPaid,
    };
  }

  crownsEarned(victory: boolean) {
    const cleared = victory ? this.wave : Math.max(0, this.wave - 1);
    const base = cleared + this.bossKills * 4 + (victory ? 20 : 0);
    return Math.max(0, Math.floor(base * DIFFS[this.diff].crowns)) + this.gems;
  }

  // ---------- simulation ----------
  update(realDt: number) {
    if (this.paused || this.state === 'over') return;
    const steps = this.state === 'wave' ? this.speed : 1;
    const dt = Math.min(realDt, 0.05);
    for (let s = 0; s < steps; s++) this.step(dt);
  }

  private step(dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 30);
    if (this.banner) { this.banner.life -= dt; if (this.banner.life <= 0) this.banner = null; }
    for (const f of this.floors) { f.flash = Math.max(0, f.flash - dt * 4); f.recoil = Math.max(0, f.recoil - dt * 6); }

    if (this.state === 'wave') {
      this.waveTime += dt;
      if (this.bounty && this.bounty.id === 'speed' && !this.bounty.done && !this.bounty.failed) {
        this.bounty.progress = Math.floor(this.waveTime);
        if (this.waveTime > this.bounty.goal) this.bounty.failed = true;
      }
      while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTime) {
        const s = this.spawnQueue.shift()!;
        this.spawnEnemy(s.id, s.side);
      }
      for (const a of ABILITIES) this.cds[a.id] = Math.max(0, this.cds[a.id] - dt);
      this.rageT = Math.max(0, this.rageT - dt);
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
      this.updateFloors(dt);
      this.updateSoldiers(dt);
      this.updateHero(dt);
      this.updateEnemies(dt);
      if (this.perk('regen') && this.keep.hp > 0) this.keep.hp = Math.min(this.keep.maxHp, this.keep.hp + this.keep.maxHp * 0.01 * dt);
      if (this.keep.hp <= 0) { this.lose(); return; }
      if (!this.spawnQueue.length && !this.enemies.length) this.endWave();
    } else if (this.state === 'build' && this.autoStart && this.wave > 0) {
      this.autoTimer += dt;
      if (this.autoTimer > 6) { this.autoTimer = 0; this.startWave(); }
    }
    if (this.state !== 'wave') { this.updateHero(dt); this.updateSoldiers(dt); }
    this.crossCd = Math.max(0, this.crossCd - dt);
    this.updateLoot(dt);
    this.updateProjectiles(dt);
    this.updateFx(dt);
  }

  private endWave() {
    const cleared = this.wave;
    const bonus = Math.round((25 + cleared * 6) * this.goldMul());
    let interest = 0;
    if (this.perk('interest')) interest = Math.min(200, Math.round(this.gold * 0.08 * this.perk('interest')));
    const flawless = !this.keepHit ? Math.round(bonus * 0.5) : 0;
    const b = this.bounty;
    if (b && b.id === 'speed' && !b.failed && !b.done) {
      b.done = true;
      b.progress = b.goal;
      this.earn(b.reward);
      this.addText(TX, GROUND - 200, `Bounty complete! +${b.reward}g`, '#ffd34d', 20);
    }
    this.earn(bonus + interest + flawless);
    this.lastWaveBonus = bonus + interest + flawless;
    this.loot.forEach((l) => this.collect(l));
    this.loot = [];
    this.projectiles = this.projectiles.filter((p) => p.owner === 'tower' && p.kind !== 'enemyArrow');
    sfx('waveEnd');
    this.banner = { text: flawless ? `Flawless wave ${cleared}!` : `Wave ${cleared} cleared!`, sub: `+${bonus}g bonus${interest ? ` · +${interest}g interest` : ''}${flawless ? ` · +${flawless}g flawless` : ''}`, life: 3, color: flawless ? '#ffd86b' : '#8cff9a' };
    this.nextPlan = buildWave(cleared + 1, this.diff, this.seed);
    this.autoTimer = 0;
    if (cleared >= CAMPAIGN_WAVES && !this.endless) {
      this.state = 'victory';
      sfx('win');
      this.onEnd?.(true);
    } else if (cleared % 5 === 0) {
      this.state = 'perk';
      this.rerollsLeft = this.metaLv('fortune');
      this.rollPerks();
      this.checkpoint();
    } else {
      this.state = 'build';
      this.checkpoint();
    }
    this.changed();
  }

  private lose() {
    this.state = 'over';
    this.keep.hp = 0;
    this.shake = 20;
    for (let k = 0; k < 60; k++) this.spawnParticle(TX + rand(-HALF, HALF), GROUND - rand(0, 90), rand(-200, 200), rand(-300, -50), 'debris', '#777', rand(3, 7), 2, 700);
    sfx('lose');
    this.onEnd?.(false);
    this.changed();
  }

  private checkpoint() { this.onCheckpoint?.(this.snapshot()); }
  private changed() { this.onChange?.(); }

  earn(g: number) { this.gold += g; this.goldEarned += g; }

  spawnEnemy(id: EnemyId, side: Side, x?: number) {
    const def = ENEMIES[id];
    const n = Math.max(1, this.wave);
    let hp = def.hp * this.hpScale(n);
    if (def.boss) hp = def.hp * DIFFS[this.diff].hp * (1 + 0.15 * Math.max(0, n - 10) / 10 * 3);
    const dir: 1 | -1 = side === -1 ? 1 : -1;
    const sx = x ?? (side === -1 ? -40 : W + 40);
    let targetFloor = 0;
    let y = GROUND;
    if (def.flying) {
      const top = this.floors.length - 1;
      targetFloor = top === 0 ? 0 : clamp(Math.floor(rand(Math.max(1, top - 3), top + 1)), 0, top);
      if (id === 'dragon') targetFloor = top;
      y = floorCenter(targetFloor) + rand(-8, 8);
    }
    const standX = def.ranged ? def.ranged * rand(0.85, 1) : 0;
    const e: Enemy = {
      uid: uid(), def, x: sx, y, hp, maxHp: hp, dir, slowT: 0, slowAmt: 0, freezeT: 0, atkCd: rand(0.2, 1), specialT: rand(1, 3),
      state: 'walk', targetFloor, fightSoldier: null, flash: 0, anim: rand(0, 10), standX, dead: false,
      goldMul: id === 'skeleton' ? 0.5 : 1,
      size: def.size, speedMul: 1, armorAdd: 0, dmgMul: 1, elite: null, shield: 0, maxShield: 0,
      burnT: 0, burnDps: 0, fleeing: false, climbing: false, loot: 0, heroHit: false,
    };
    const mod = this.plan?.mod;
    const eliteChance = Math.min(0.22, 0.012 * n + (this.diff === 'hard' ? 0.03 : 0)) * (mod === 'bloodmoon' ? 3 : 1);
    if (!def.boss && id !== 'skeleton' && id !== 'thief' && n >= 4 && Math.random() < eliteChance) {
      const kinds = Object.keys(ELITES) as EliteId[];
      const k = kinds[Math.floor(Math.random() * kinds.length)];
      e.elite = k;
      e.hp *= 1.5;
      e.goldMul *= 3;
      if (k === 'giant') { e.hp *= 2.5; e.size *= 1.45; e.dmgMul = 1.6; e.speedMul = 0.85; }
      if (k === 'swift') e.speedMul = 1.7;
      if (k === 'armored') e.armorAdd = 0.35;
      if (k === 'shielded') { e.maxShield = e.hp * 0.6; e.shield = e.maxShield; }
      e.maxHp = e.hp;
    }
    if (mod === 'swarm' && !def.boss) { e.hp *= 0.7; e.maxHp = e.hp; }
    if (mod === 'armored') e.armorAdd += 0.15;
    if (mod === 'haste') e.speedMul *= 1.2;
    this.enemies.push(e);
    if (def.boss) this.shake = 8;
  }

  retarget(e: Enemy): number {
    if (!e.def.flying) return 0;
    let best = 0;
    let bestD = 999;
    for (let i = 1; i < this.floors.length; i++) {
      if (this.floors[i].ruined) continue;
      const d = Math.abs(i - e.targetFloor);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  private nearWallDist(e: Enemy) { return Math.max(0, Math.abs(e.x - TX) - HALF); }

  private findTarget(i: number, range: number, kind: 'ground' | 'air' | 'both', exclude?: number[]): Enemy | null {
    const cy = floorCenter(i);
    let best: Enemy | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.x < -20 || e.x > W + 20) continue;
      if (kind === 'ground' && e.def.flying) continue;
      if (kind === 'air' && !e.def.flying) continue;
      if (exclude && exclude.includes(e.uid)) continue;
      const dx = this.nearWallDist(e);
      const dy = e.y - cy;
      if (dx * dx + dy * dy > range * range) continue;
      const score = dx - (e.def.boss ? 30 : 0);
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  private updateFloors(dt: number) {
    const n = this.floors.length;
    this.jammed.clear();
    for (const e of this.enemies) if (e.climbing && e.state === 'attack' && !e.dead) this.jammed.add(e.targetFloor);
    this.shatterActive = this.floors.some((f) => f.spec === 'shatter' && !f.ruined);
    for (let i = 0; i < n; i++) {
      const f = this.floors[i];
      if (f.ruined) {
        if (Math.random() < dt * 3) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(i), rand(-10, 10), rand(-40, -20), 'smoke', '#444', rand(5, 10), 1.6, -10);
        continue;
      }
      if (this.jammed.has(i)) {
        if (Math.random() < dt * 5) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(i) + rand(-15, 15), rand(-40, 40), rand(-60, -10), 'spark', '#ffd27a', 2, 0.4, 200);
        continue;
      }
      const s = this.stats(f.type, f.level, f.spec);
      let rm = this.rageT > 0 ? 1.5 : 1;
      for (const j of [i - 1, i + 1]) { const c = this.floors[j]; if (c && c.type === 'chapel' && c.spec === 'blessing' && !c.ruined) rm *= 1.3; }
      const heightBonus = i * 10;
      const range = (s.range + heightBonus) * (this.plan?.mod === 'fog' && this.state === 'wave' ? 0.8 : 1);
      const cy = floorCenter(i);
      switch (f.type) {
        case 'keep':
        case 'archer': {
          f.cd -= dt;
          if (f.cd <= 0) {
            const t = this.findTarget(i, range, 'both');
            if (t) {
              f.cd = 1 / (s.rate * rm);
              const side = t.x < TX ? -1 : 1;
              const ox = TX + side * HALF;
              const oy = cy - 6;
              const vol = f.spec === 'volley';
              this.shoot('arrow', ox, oy, t, s.damage * (vol ? 0.7 : 1), 'physical', 0, 720, i, f.spec === 'fire');
              if (vol) {
                const ex = [t.uid];
                for (let k = 0; k < 2; k++) {
                  const t2 = this.findTarget(i, range, 'both', ex);
                  if (!t2) break;
                  ex.push(t2.uid);
                  this.shoot('arrow', ox, oy - 4 + k * 8, t2, s.damage * 0.7, 'physical', 0, 720, i);
                }
              }
              this.spawnParticle(ox, oy, side * 40, -10, 'glow', 'rgba(255,240,200,0.7)', 3, 0.12, 0);
              f.recoil = 1;
              sfx('arrow');
            }
          }
          break;
        }
        case 'cannon': {
          f.cd -= dt;
          if (f.cd <= 0) {
            const t = this.findTarget(i, range, 'ground');
            if (t) {
              f.cd = 1 / (s.rate * rm);
              const side = t.x < TX ? -1 : 1;
              const ox = TX + side * (HALF + 8);
              const oy = cy;
              const flight = clamp(Math.abs(t.x - ox) / 420, 0.45, 1.3);
              const tx = t.x + t.dir * this.enemySpeed(t) * flight;
              const ty = GROUND - 4;
              const g = 900;
              this.projectiles.push({ kind: 'cannon', x: ox, y: oy, vx: (tx - ox) / flight, vy: (ty - oy - 0.5 * g * flight * flight) / flight, t: 0, tMax: flight, target: null, tx, ty, dmg: s.damage, dmgType: 'physical', splash: s.splash, hits: [], owner: 'tower', floor: i, dead: false, crit: this.rollCrit() });
              f.recoil = 1;
              this.spawnParticle(ox + side * 10, oy, side * 60, -20, 'smoke', '#ddd', 8, 0.6, -20);
              this.spawnParticle(ox + side * 22, oy, side * 30, 0, 'glow', '#ffd27a', 11, 0.12, 0);
              for (let k = 0; k < 5; k++) this.spawnParticle(ox + side * 22, oy, side * rand(80, 200), rand(-60, 60), 'spark', '#ffb347', 2, 0.25, 0);
              sfx('cannon');
            }
          }
          break;
        }
        case 'wizard': {
          f.cd -= dt;
          if (f.cd <= 0) {
            const t = this.findTarget(i, range, 'both');
            if (t) {
              f.cd = 1 / (s.rate * rm);
              f.recoil = 1;
              const side = t.x < TX ? -1 : 1;
              let from = { x: TX + side * HALF, y: cy };
              const hit: number[] = [];
              let cur: Enemy | null = t;
              let dmg = s.damage;
              const pts = [from];
              for (let c = 0; c <= s.chain && cur; c++) {
                hit.push(cur.uid);
                pts.push({ x: cur.x, y: cur.y - cur.size * 0.6 });
                this.damage(cur, dmg, 'magic', this.rollCrit(), f.spec === 'arcane' ? 2 : 1);
                from = { x: cur.x, y: cur.y };
                dmg *= 0.82;
                let next: Enemy | null = null;
                let nd = 140 * 140;
                for (const e of this.enemies) {
                  if (e.dead || hit.includes(e.uid)) continue;
                  const d2 = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
                  if (d2 < nd) { nd = d2; next = e; }
                }
                cur = next;
              }
              this.bolts.push({ pts: jagged(pts), life: 0.18, color: '#c9a6ff' });
              sfx('zap');
            }
          }
          break;
        }
        case 'frost': {
          f.cd -= dt;
          if (f.cd <= 0) {
            f.cd = 1 / (s.rate * rm);
            let any = false;
            for (const e of this.enemies) {
              const dx = this.nearWallDist(e);
              const dy = e.y - cy;
              if (dx * dx + dy * dy <= range * range) {
                any = true;
                e.slowAmt = Math.max(e.def.boss ? s.slow * 0.5 : s.slow, e.slowT > 0 ? e.slowAmt : 0);
                e.slowT = 1.4;
                if (f.spec === 'shatter' && !e.def.boss) e.freezeT = Math.max(e.freezeT, 0.45);
                this.damage(e, s.damage, 'magic', false);
                if (Math.random() < 0.5) this.spawnParticle(e.x, e.y - e.size, rand(-20, 20), rand(-30, 10), 'snow', '#dff6ff', 2.5, 0.8, 20);
              }
            }
            if (any) {
              this.rings.push({ x: TX, y: cy, r: HALF, maxR: range + HALF, life: 0.6, max: 0.6, color: '#7fd6ff' });
              f.recoil = 1;
              sfx('frost');
            }
          }
          break;
        }
        case 'ballista': {
          f.cd -= dt;
          if (f.cd <= 0) {
            const t = this.findTarget(i, range, 'ground');
            if (t) {
              f.cd = 1 / (s.rate * rm);
              const side = t.x < TX ? -1 : 1;
              const ox = TX + side * HALF;
              const oy = cy;
              const ty = t.y - t.size * 0.5;
              const ang = Math.atan2(ty - oy, t.x - ox);
              const sp = 950;
              this.projectiles.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t: 0, tMax: (range + 200) / sp, target: null, tx: 0, ty: 0, dmg: s.damage, dmgType: 'pierce', splash: 0, hits: [], owner: 'tower', floor: i, dead: false, crit: this.rollCrit() });
              f.recoil = 1;
              this.spawnParticle(ox + side * 26, oy, side * 30, 0, 'glow', 'rgba(255,230,180,0.8)', 7, 0.12, 0);
              sfx('bolt');
            }
          }
          break;
        }
        case 'mint': {
          let mul = 1;
          if (this.floors[i - 1]?.type === 'mint' && !this.floors[i - 1].ruined) mul += 0.1;
          if (this.floors[i + 1]?.type === 'mint' && !this.floors[i + 1].ruined) mul += 0.1;
          f.incomeAcc += s.income * mul * this.goldMul() * dt;
          f.cd -= dt;
          if (f.cd <= 0) {
            f.cd = 2;
            const g = Math.floor(f.incomeAcc);
            if (g > 0) {
              f.incomeAcc -= g;
              this.earn(g);
              this.addText(TX + rand(-30, 30), cy - 10, `+${g}`, '#ffd34d', 13);
              for (let k = 0; k < 4; k++) this.spawnParticle(TX + rand(-40, 40), cy, rand(-30, 30), rand(-120, -60), 'spark', '#ffd34d', 2.5, 0.7, 300);
              sfx('coin');
            }
          }
          break;
        }
        case 'chapel': {
          const heal = s.heal * dt;
          for (const j of f.spec === 'sanctuary' ? [i - 2, i - 1, i, i + 1, i + 2] : [i - 1, i, i + 1]) {
            const g = this.floors[j];
            if (!g || g.ruined) continue;
            const amt = j === 0 ? heal * (f.spec === 'sanctuary' ? 4 : 2) : heal;
            if (g.hp < g.maxHp) {
              g.hp = Math.min(g.maxHp, g.hp + amt);
              if (Math.random() < dt * 4) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(j), 0, -30, 'glow', '#fff3b0', 2, 0.8, 0);
            }
          }
          if (this.perk('holy')) {
            for (const so of this.soldiers) so.hp = Math.min(so.maxHp, so.hp + heal * 0.6);
          }
          break;
        }
        case 'barracks': {
          const mine = this.soldiers.filter((x) => x.floorUid === f.uid);
          if (mine.length < s.soldiers) {
            f.spawnT -= dt;
            if (f.spawnT <= 0) {
              f.spawnT = 5;
              // pick the side + slot that is free
              const used = new Set(mine.map((m) => `${m.dir}:${m.slot}`));
              let dir: 1 | -1 = 1;
              let slot = 0;
              outer: for (let sl = 0; sl < 3; sl++) for (const d of [-1, 1] as const) {
                if (!used.has(`${d}:${sl}`)) { dir = d; slot = sl; break outer; }
              }
              this.soldiers.push({ uid: uid(), floorUid: f.uid, x: TX + dir * (HALF - 10), dir, slot, hp: s.soldierHp, maxHp: s.soldierHp, dmg: s.soldierDmg, atkCd: 0.5, flash: 0, anim: Math.random() * 10, target: null, moving: false, face: dir, patrolX: 0, patrolT: rand(0.5, 2) });
            }
          }
          break;
        }
      }
    }
  }

  private shoot(kind: ProjKind, x: number, y: number, t: Enemy, dmg: number, dmgType: DamageType, splash: number, speed: number, floor: number, burn = false) {
    const dx = t.x - x;
    const dy = t.y - t.size * 0.6 - y;
    const d = Math.hypot(dx, dy) || 1;
    this.projectiles.push({ kind, x, y, vx: (dx / d) * speed, vy: (dy / d) * speed, t: 0, tMax: 3, target: t.uid, tx: t.x, ty: t.y, dmg, dmgType, splash, hits: [], owner: 'tower', floor, dead: false, crit: this.rollCrit(), burn: burn ? 1 : 0 });
  }

  private rollCrit() { return Math.random() < 0.1 * this.perk('crit'); }

  enemySpeed(e: Enemy) {
    if (e.freezeT > 0) return 0;
    return e.def.speed * e.speedMul * (e.slowT > 0 ? 1 - e.slowAmt : 1);
  }

  damage(e: Enemy, amount: number, type: DamageType, crit: boolean, shieldMul = 1) {
    if (e.dead) return;
    let dmg = amount * (crit ? 2 : 1);
    if (type === 'physical') dmg *= 1 - Math.min(0.85, e.def.armor + e.armorAdd);
    if (this.perk('glacier') && (e.slowT > 0 || e.freezeT > 0)) dmg *= 1.15;
    if (this.shatterActive && e.freezeT > 0) dmg *= 1.3;
    if (e.shield > 0) {
      const absorbed = Math.min(e.shield, dmg * shieldMul);
      e.shield -= absorbed;
      dmg -= absorbed / shieldMul;
      if (e.shield <= 0) { this.rings.push({ x: e.x, y: e.y - e.size, r: 5, maxR: e.size * 3, life: 0.4, max: 0.4, color: '#7ad8ff' }); this.addText(e.x, e.y - e.size * 3, 'Shield broken!', '#7ad8ff', 13); }
    }
    e.hp -= dmg;
    e.flash = 1;
    if (crit) this.addText(e.x, e.y - e.size * 2, `${Math.round(dmg)}!`, '#ff9a3d', 17);
    else if (dmg >= 4 && this.texts.length < 50) this.texts.push({ x: e.x + rand(-8, 8), y: e.y - e.size * 2, text: `${Math.round(dmg)}`, color: type === 'magic' ? '#d9c2ff' : type === 'pierce' ? '#ffd9a8' : '#ffffff', life: 0.6, size: 11 });
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy) {
    e.dead = true;
    this.kills++;
    const n = Math.max(1, this.wave);
    // kill combo
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 2.5;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.combo === 10 || this.combo === 25 || this.combo === 50 || this.combo === 100) {
      const cb = Math.round((10 + this.combo * 2) * this.goldMul());
      this.earn(cb);
      this.addText(TX, GROUND - 160, `${this.combo} KILL COMBO! +${cb}g`, '#ff9a3d', 22);
      sfx('perk');
    }
    const bountyMints = this.floors.filter((f) => f.spec === 'bounty' && !f.ruined).length;
    const comboMul = 1 + Math.min(this.combo, 50) * 0.01;
    let g = Math.max(1, Math.round(e.def.gold * (1 + 0.04 * (n - 1)) * this.goldMul() * (1 + 0.2 * this.perk('bounty') + 0.12 * bountyMints) * e.goldMul * comboMul));
    if (e.def.special === 'thief') {
      g = e.loot + Math.round((40 + n * 8) * this.goldMul());
      this.banner = { text: 'Thief caught!', sub: `+${g} gold recovered`, life: 2.5, color: '#ffd34d' };
      this.spawnLoot(e.x, e.y - 20, Math.random() < 0.3 ? 'gem' : 'rage', 0);
    }
    if (this.plan?.mod === 'gold') g = Math.round(g * 1.6);
    this.earn(g);
    if (this.hitSource === 'hero') this.bountyStep('hero', 1);
    if (this.hitSource === 'cross') this.bountyStep('cross', 1);
    this.bountyStep('combo', this.combo);
    if (e.elite) this.bountyStep('elites', 1);
    // champion experience
    const h = this.hero;
    if (h.level < HERO.maxLevel) {
      h.xp += Math.max(1, e.def.gold * (e.def.boss ? 0.5 : 1) * (e.heroHit ? 1 : 0.3) * (e.elite ? 2 : 1));
      while (h.level < HERO.maxLevel && h.xp >= heroXpNext(h.level)) {
        h.xp -= heroXpNext(h.level);
        h.level++;
        h.maxHp = this.heroMaxHp();
        if (h.hp > 0) h.hp = h.maxHp;
        this.addText(h.x, GROUND - 80, `Champion level ${h.level}!`, '#ffe27a', 18);
        this.rings.push({ x: h.x, y: GROUND - 20, r: 5, maxR: 80, life: 0.6, max: 0.6, color: '#ffe27a' });
        sfx('upgrade');
      }
    }
    // loot drops
    if (e.def.boss) { this.spawnLoot(e.x, e.y - 30, 'gem', 0); this.spawnLoot(e.x + 20, e.y - 30, 'gold', Math.round(80 * this.goldMul())); }
    else if (e.elite && (this.plan?.mod === 'bloodmoon' || Math.random() < 0.6)) this.spawnLoot(e.x, e.y - e.size, this.rollLoot(), 0);
    else if (Math.random() < 0.02) this.spawnLoot(e.x, e.y - e.size, 'gold', 0);
    if (this.corpses.length < 40) this.corpses.push({ e, t: 0 });
    this.addText(e.x, e.y - e.size * 2 - 6, `+${g}`, '#ffd34d', e.def.boss ? 24 : 13);
    const coins = e.def.boss ? 14 : 1;
    for (let k = 0; k < coins && this.coinFx.length < 50; k++) this.coinFx.push({ x: e.x + rand(-20, 20), y: e.y - e.size, t: -k * 0.05, big: !!e.def.boss });
    this.spawnParticle(e.x, e.y - e.size, rand(-8, 8), -45, 'glow', 'rgba(230,240,255,0.8)', e.def.boss ? 10 : 4, 1.1, -10);
    for (let k = 0; k < 5; k++) this.spawnParticle(e.x, e.y - 4, rand(-60, 60), rand(-30, -5), 'smoke', '#d8cbb0', rand(4, 7), 0.6, 0);
    const cnt = e.def.boss ? 60 : 10;
    for (let k = 0; k < cnt; k++) this.spawnParticle(e.x, e.y - e.size * 0.5, rand(-120, 120), rand(-220, -40), 'debris', e.def.color, rand(2, e.def.boss ? 7 : 4), rand(0.5, 1), 600);
    if (e.def.boss) {
      this.bossKills++;
      this.shake = 18;
      this.banner = { text: `${e.def.name} defeated!`, sub: `+${g} gold`, life: 3, color: '#ffd86b' };
      sfx('boom');
    } else sfx('death');
    if (e.def.special === 'bomber') this.explode(e.x, e.y - 10, 70, e.def.damage * 0.5 * this.hpScale(n) ** 0.5, 'enemy');
  }

  // splash damage to enemies (owner tower) or to soldiers (owner enemy bomb on death)
  private explode(x: number, y: number, r: number, dmg: number, owner: 'tower' | 'enemy', crit = false, type: DamageType = 'physical') {
    this.rings.push({ x, y, r: 4, maxR: r, life: 0.35, max: 0.35, color: owner === 'tower' ? '#ffb347' : '#ff5b3b' });
    for (let k = 0; k < 16; k++) this.spawnParticle(x, y, rand(-160, 160), rand(-200, -20), 'spark', k % 2 ? '#ffcf5b' : '#ff7a3b', rand(2, 4), rand(0.3, 0.6), 400);
    for (let k = 0; k < 6; k++) this.spawnParticle(x + rand(-r / 2, r / 2), y, rand(-30, 30), rand(-60, -20), 'smoke', '#666', rand(8, 14), 1.1, -20);
    if (owner === 'tower') {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - x, (e.y - e.size * 0.5) - y);
        if (d <= r + e.size) this.damage(e, dmg * (d < r * 0.4 ? 1 : 0.7), type, crit);
      }
    } else {
      for (const s of this.soldiers) if (Math.abs(s.x - x) < r) this.hurtSoldier(s, dmg);
      if (this.hero.hp > 0 && Math.abs(this.hero.x - x) < r && y > GROUND - 120) this.hurtHero(dmg);
    }
  }

  private hurtFloor(i: number, dmg: number) {
    const f = this.floors[i];
    if (!f || f.ruined) return;
    f.hp -= dmg;
    f.flash = 1;
    if (i === 0 && dmg > 0) this.keepHit = true;
    if (i === 0) this.shake = Math.max(this.shake, Math.min(10, 2 + dmg / 10));
    for (let k = 0; k < 3; k++) this.spawnParticle(TX + (Math.random() < 0.5 ? -HALF : HALF), floorCenter(i) + rand(-15, 15), rand(-60, 60), rand(-80, 0), 'debris', '#9a958a', rand(2, 4), 0.7, 500);
    sfx('wall');
    if (f.hp <= 0) {
      if (i === 0) { f.hp = 0; return; }
      f.hp = 0;
      f.ruined = true;
      this.soldiers = this.soldiers.filter((s) => s.floorUid !== f.uid || s.hp > 0);
      this.shake = Math.max(this.shake, 10);
      for (let k = 0; k < 30; k++) this.spawnParticle(TX + rand(-HALF, HALF), floorCenter(i), rand(-200, 200), rand(-250, 0), 'debris', '#8a857a', rand(3, 7), 1.4, 700);
      this.addText(TX, floorCenter(i), `${ROOMS[f.type].name} destroyed!`, '#ff6b5b', 16);
      sfx('ruin');
      for (const e of this.enemies) if (e.def.flying && e.targetFloor === i) e.targetFloor = this.retarget(e);
    }
  }

  private hurtSoldier(s: Soldier, dmg: number) {
    s.hp -= dmg;
    s.flash = 1;
  }

  private updateSoldiers(dt: number) {
    for (const s of this.soldiers) {
      s.flash = Math.max(0, s.flash - dt * 5);
      s.anim += dt;
      const homeX = TX + s.dir * (HALF + 46 + s.slot * 30);
      // find an enemy to fight on my side
      let target: Enemy | null = null;
      let bestD = 9999;
      for (const e of this.enemies) {
        if (e.dead || e.def.flying || Math.sign(e.x - TX) !== s.dir) continue;
        const d = Math.abs(e.x - s.x);
        const reach = Math.abs(e.x - homeX) < 110;
        if ((d < 30 + e.size || reach) && d < bestD) { bestD = d; target = e; }
      }
      s.target = target ? target.uid : null;
      s.moving = false;
      if (target) {
        s.face = (target.x >= s.x ? 1 : -1);
        if (bestD > 18 + target.size) {
          s.x += Math.sign(target.x - s.x) * 70 * dt;
          s.moving = true;
        } else {
          s.atkCd -= dt;
          if (s.atkCd <= 0) {
            s.atkCd = 0.9;
            s.swings = (s.swings ?? 0) + 1;
            this.damage(target, s.dmg, 'physical', this.rollCrit());
            sfx('hit');
            this.spawnParticle(target.x, target.y - target.size * 0.6, rand(-40, 40), rand(-60, -10), 'spark', '#fff', 2, 0.25, 0);
          }
        }
      } else {
        // on guard: patrol around the post and look about
        s.patrolT -= dt;
        if (s.patrolT <= 0) {
          s.patrolT = rand(1.8, 4.5);
          s.patrolX = Math.random() < 0.3 ? 0 : rand(-26, 26);
        }
        const goal = homeX + s.patrolX;
        const far = Math.abs(goal - s.x);
        if (far > 2) {
          const step = Math.sign(goal - s.x);
          s.x += step * (far > 50 ? 60 : 32) * dt;
          s.moving = true;
          s.face = step as 1 | -1;
        } else {
          s.face = s.dir; // stand facing the enemy's side
        }
      }
      s.x = s.dir === -1 ? Math.min(s.x, TX - HALF - 10) : Math.max(s.x, TX + HALF + 10);
    }
    const before = this.soldiers.length;
    this.soldiers = this.soldiers.filter((s) => {
      if (s.hp > 0) return true;
      for (let k = 0; k < 8; k++) this.spawnParticle(s.x, GROUND - 10, rand(-60, 60), rand(-120, -20), 'debris', '#b8342f', 2.5, 0.6, 500);
      return false;
    });
    if (this.soldiers.length < before) sfx('death');
  }

  private updateEnemies(dt: number) {
    const n = Math.max(1, this.wave);
    const dmgScale = 1 + 0.06 * (n - 1);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt * 6);
      e.slowT = Math.max(0, e.slowT - dt);
      if (e.elite === 'regen' && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.03 * dt);
      if (e.burnT > 0) {
        e.burnT -= dt;
        this.damage(e, e.burnDps * dt, 'magic', false);
        if (e.dead) continue;
        if (Math.random() < dt * 10) this.spawnParticle(e.x + rand(-6, 6), e.y - e.size * rand(0.4, 1.8), rand(-10, 10), -50, 'spark', Math.random() < 0.5 ? '#ff8a2e' : '#ffd34d', 3, 0.4, -40);
      }
      if (e.freezeT > 0) { e.freezeT -= dt; continue; }
      const spd = this.enemySpeed(e);
      e.anim += dt * (spd / 30 + 0.5);
      if (e.def.special === 'thief' && e.fleeing) {
        e.state = 'walk';
        e.x += e.dir * spd * dt;
        if (Math.random() < dt * 6) this.spawnParticle(e.x, e.y - 20, rand(-20, 20), -30, 'spark', '#ffd34d', 2.5, 0.5, 100);
        if (e.x < -60 || e.x > W + 60) {
          e.dead = true;
          this.banner = { text: 'The thief escaped!', sub: `${e.loot} gold lost`, life: 2.5, color: '#ff8a6b' };
        }
        continue;
      }
      if (e.climbing) {
        e.x = TX - e.dir * (HALF + e.size * 0.45);
        const fl = this.floors[e.targetFloor];
        if (!fl || fl.ruined || e.targetFloor === 0) {
          e.targetFloor = this.pickClimbFloor();
          if (e.targetFloor === 0) { e.climbing = false; e.y = GROUND; continue; }
        }
        const ty = floorCenter(e.targetFloor) + 14;
        if (e.y > ty + 1) { e.state = 'walk'; e.y -= 42 * (spd / e.def.speed) * dt; }
        else if (e.y < ty - 1) { e.state = 'walk'; e.y += 70 * dt; }
        else {
          e.state = 'attack';
          e.atkCd -= dt;
          if (e.atkCd <= 0) { e.atkCd = 1 / e.def.attackRate; this.hurtFloor(e.targetFloor, e.def.damage * dmgScale * 0.6); }
        }
        continue;
      }

      // specials
      if (e.def.special === 'shaman') {
        e.specialT -= dt;
        if (e.specialT <= 0) {
          e.specialT = 1.5;
          let healed = false;
          for (const o of this.enemies) {
            if (o === e || o.dead || o.hp >= o.maxHp) continue;
            if (Math.hypot(o.x - e.x, o.y - e.y) < 140) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.08); healed = true; }
          }
          if (healed) this.rings.push({ x: e.x, y: e.y - 10, r: 5, maxR: 140, life: 0.5, max: 0.5, color: '#5bffb0' });
        }
      }
      if (e.def.special === 'lich') {
        e.specialT -= dt;
        if (e.specialT <= 0) {
          e.specialT = 5;
          for (let k = 0; k < 3; k++) this.spawnEnemy('skeleton', (e.dir === 1 ? -1 : 1) as Side, e.x - e.dir * (20 + k * 18));
          this.rings.push({ x: e.x, y: e.y - 20, r: 5, maxR: 90, life: 0.6, max: 0.6, color: '#b48bff' });
        }
      }
      if (e.def.special === 'ogre') {
        e.specialT -= dt;
        if (e.specialT <= 0 && this.soldiers.some((s) => Math.abs(s.x - e.x) < 130)) {
          e.specialT = 6;
          this.shake = 10;
          this.rings.push({ x: e.x, y: GROUND, r: 10, maxR: 130, life: 0.5, max: 0.5, color: '#c9a36b' });
          for (const s of this.soldiers) if (Math.abs(s.x - e.x) < 130) this.hurtSoldier(s, 80 * dmgScale);
          sfx('boom');
        }
      }

      const wallX = TX - e.dir * (HALF + e.size * 0.7);
      const distToWall = (wallX - e.x) * e.dir; // positive = still approaching
      // soldier blocking (ground non-boss)
      let blocker: Soldier | null = null;
      if (!e.def.flying) {
        for (const s of this.soldiers) {
          if (Math.sign(s.x - TX) !== Math.sign(e.x - TX)) continue;
          const gap = (s.x - e.x) * e.dir;
          if (gap > -6 && gap < e.size + 12) { blocker = s; break; }
        }
      }
      if (blocker && e.def.boss) {
        // bosses trample soldiers
        this.hurtSoldier(blocker, 40 * dt * dmgScale);
        blocker = null;
      }
      const hero = this.hero;
      let heroBlock = false;
      if (!blocker && !e.def.flying && hero.hp > 0 && Math.sign(hero.x - TX) === Math.sign(e.x - TX)) {
        const gap = (hero.x - e.x) * e.dir;
        if (gap > -8 && gap < e.size + 16) heroBlock = true;
      }
      const stopAt = e.def.ranged ? e.standX : 0;
      if (blocker || heroBlock) {
        e.state = 'fight';
        e.atkCd -= dt;
        if (e.atkCd <= 0) {
          e.atkCd = 1 / e.def.attackRate;
          if (e.def.special === 'bomber') {
            this.kill(e);
            continue;
          }
          if (blocker) this.hurtSoldier(blocker, e.def.damage * dmgScale * e.dmgMul);
          else this.hurtHero(e.def.damage * dmgScale * e.dmgMul);
          sfx('hit');
        }
      } else if (distToWall > stopAt) {
        e.state = 'walk';
        e.x += e.dir * spd * dt;
        if (e.def.flying) {
          const ty = floorCenter(e.targetFloor);
          e.y += (ty - e.y) * Math.min(1, dt * 1.5) + Math.sin(e.anim * 3) * 0.4;
        }
      } else {
        e.state = 'attack';
        e.atkCd -= dt;
        if (e.atkCd <= 0) {
          e.atkCd = 1 / e.def.attackRate;
          this.enemyAttack(e, dmgScale);
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  pickClimbFloor() {
    const opts: number[] = [];
    for (let i = 1; i < this.floors.length; i++) if (!this.floors[i].ruined) opts.push(i);
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : 0;
  }

  hurtHero(dmg: number) {
    const h = this.hero;
    if (h.hp <= 0 || dmg <= 0) return;
    h.hp -= dmg;
    h.flash = 1;
    if (h.hp <= 0) {
      h.hp = 0;
      h.respawnT = HERO.respawn;
      h.whirlT = 0;
      this.addText(h.x, GROUND - 60, 'Champion has fallen!', '#ff6b5b', 16);
      for (let k = 0; k < 20; k++) this.spawnParticle(h.x, GROUND - 20, rand(-120, 120), rand(-200, -40), 'debris', '#c9a227', 3, 0.9, 600);
      sfx('ruin');
    }
  }

  moveHero(x: number) {
    const h = this.hero;
    if (h.hp <= 0) return;
    h.targetX = clamp(x, 30, W - 30);
    h.commandT = 0.7;
    this.moveMarker = { x: h.targetX, t: 0.8 };
  }

  private updateHero(dt: number) {
    const h = this.hero;
    h.flash = Math.max(0, h.flash - dt * 5);
    h.swing = Math.max(0, h.swing - dt * 3);
    h.commandT = Math.max(0, h.commandT - dt);
    if (this.moveMarker) { this.moveMarker.t -= dt; if (this.moveMarker.t <= 0) this.moveMarker = null; }
    if (h.hp <= 0) {
      h.respawnT -= dt;
      if (h.respawnT <= 0) {
        h.hp = h.maxHp;
        h.x = TX + h.dir * (HALF + 30);
        h.targetX = h.x;
        this.addText(h.x, GROUND - 60, 'Champion returns!', '#ffe27a', 16);
      }
      return;
    }
    h.anim += dt;
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * (this.state === 'wave' ? 0.01 : 0.2) * dt);
    if (h.whirlT > 0) {
      h.whirlT -= dt;
      h.whirlTick -= dt;
      if (h.whirlTick <= 0) {
        h.whirlTick = 0.25;
        for (const e of this.enemies) {
          if (e.dead || Math.abs(e.x - h.x) > 95 || e.y < GROUND - 120) continue;
          e.heroHit = true;
          this.hitSource = 'hero';
          this.damage(e, this.heroDmg() * 0.8, 'physical', this.rollCrit());
          this.hitSource = null;
        }
        this.rings.push({ x: h.x, y: GROUND - 20, r: 20, maxR: 95, life: 0.25, max: 0.25, color: '#bde0ff' });
        sfx('hit');
      }
    }
    let target: Enemy | null = null;
    let bestD = 1e9;
    for (const e of this.enemies) {
      if (e.dead || e.def.flying || e.y < GROUND - 70) continue;
      const d = Math.abs(e.x - h.x) - e.size;
      if (d < bestD) { bestD = d; target = e; }
    }
    const inReach = !!target && bestD <= HERO.reach;
    const dx = h.targetX - h.x;
    h.moving = false;
    if (Math.abs(dx) > 4 && (h.commandT > 0 || !inReach)) {
      h.dir = dx > 0 ? 1 : -1;
      h.x += Math.sign(dx) * Math.min(Math.abs(dx), HERO.speed * dt);
      h.moving = true;
    } else if (!inReach && target && bestD < 130 && Math.abs(target.x - h.targetX) < 160) {
      h.dir = target.x > h.x ? 1 : -1;
      h.x += h.dir * HERO.speed * 0.8 * dt;
      h.moving = true;
    }
    h.target = inReach && target ? target.uid : null;
    if (inReach && target) {
      h.dir = target.x > h.x ? 1 : -1;
      h.atkCd -= dt;
      if (h.atkCd <= 0) {
        h.atkCd = 1 / (HERO.rate * (this.rageT > 0 ? 1.4 : 1));
        h.swing = 1;
        h.swingKind = (h.swingKind + 1 + (Math.random() < 0.35 ? 1 : 0)) % 3;
        const dmg = this.heroDmg();
        target.heroHit = true;
        this.hitSource = 'hero';
        this.damage(target, dmg, 'physical', this.rollCrit());
        for (const o of this.enemies) {
          if (o === target || o.dead || o.def.flying || Math.abs(o.x - target.x) > 40) continue;
          o.heroHit = true;
          this.damage(o, dmg * 0.4, 'physical', false);
        }
        this.hitSource = null;
        for (let k = 0; k < 5; k++) this.spawnParticle(target.x, target.y - target.size, rand(-80, 80), rand(-90, -20), 'spark', '#fff6c0', 2.5, 0.3, 300);
        sfx('hit');
      }
    }
    h.x = clamp(h.x, 20, W - 20);
  }

  rollLoot(): LootKind {
    const r = Math.random();
    return r < 0.53 ? 'gold' : r < 0.76 ? 'rage' : r < 0.985 ? 'heal' : 'gem';
  }

  spawnLoot(x: number, y: number, kind: LootKind, amount: number) {
    const n = Math.max(1, this.wave);
    const amt = amount || (kind === 'gold' ? Math.round((25 + n * 6) * this.goldMul()) : 0);
    this.loot.push({ uid: uid(), x: clamp(x, 30, W - 30), y, vy: -260, kind, amount: amt, life: 14, t: 0 });
  }

  private updateLoot(dt: number) {
    const h = this.hero;
    for (const l of this.loot) {
      l.t += dt;
      l.life -= dt;
      l.vy += 700 * dt;
      l.y += l.vy * dt;
      if (l.y > GROUND - 10) { l.y = GROUND - 10; l.vy = Math.abs(l.vy) > 80 ? -l.vy * 0.4 : 0; }
      if (h.hp > 0 && Math.abs(h.x - l.x) < 24 && l.t > 0.4 && l.life > 0) this.collect(l);
    }
    this.loot = this.loot.filter((l) => l.life > 0);
  }

  collect(l: Loot) {
    l.life = 0;
    switch (l.kind) {
      case 'gold':
        this.earn(l.amount);
        this.addText(l.x, l.y - 20, `+${l.amount}g`, '#ffd34d', 16);
        for (let k = 0; k < 3; k++) this.coinFx.push({ x: l.x, y: l.y, t: -k * 0.05, big: true });
        sfx('coin');
        break;
      case 'rage':
        this.rageT = 12;
        this.addText(l.x, l.y - 20, 'RAGE! Floors fire 50% faster', '#ff6b5b', 16);
        sfx('perk');
        break;
      case 'heal':
        for (const f of this.floors) if (!f.ruined) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.15);
        if (this.hero.hp > 0) this.hero.hp = this.hero.maxHp;
        this.addText(l.x, l.y - 20, 'Healing potion!', '#8cff9a', 16);
        sfx('heal');
        break;
      case 'gem':
        this.gems++;
        this.addText(l.x, l.y - 20, '+1 Crown gem', '#c9a6ff', 16);
        sfx('upgrade');
        break;
    }
    const col = l.kind === 'gold' ? '#ffd34d' : l.kind === 'rage' ? '#ff6b5b' : l.kind === 'heal' ? '#8cff9a' : '#c9a6ff';
    for (let k = 0; k < 12; k++) this.spawnParticle(l.x, l.y, rand(-100, 100), rand(-160, -30), 'glow', col, 2.5, 0.6, 200);
    this.changed();
  }

  /** Player click on the battlefield: grab loot or fire the royal crossbow. */
  clickAt(x: number, y: number): 'loot' | 'shot' | 'cooldown' | null {
    for (const l of this.loot) {
      if (Math.hypot(l.x - x, l.y - y) < 34) { this.collect(l); this.loot = this.loot.filter((q) => q.life > 0); return 'loot'; }
    }
    let best: Enemy | null = null;
    let bd = 36;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const lane = !e.def.flying && !e.climbing && e.y >= GROUND - 1 ? ((e.uid * 0.618034) % 1) * 18 : 0; // matches the renderer's depth lanes
      const d = Math.hypot(e.x - x, e.y + lane - e.size * 1.2 - y) - e.size;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) return null;
    if (this.crossCd > 0) return 'cooldown';
    this.crossCd = 0.45;
    const n = Math.max(1, this.wave);
    const top = floorTop(this.floors.length - 1) - 30;
    this.bolts.push({ pts: [{ x: TX, y: top }, { x: best.x, y: best.y - best.size }], life: 0.12, color: '#ffe9b0' });
    this.hitSource = 'cross';
    this.damage(best, 10 + n * 2.2, 'pierce', this.rollCrit());
    this.hitSource = null;
    for (let k = 0; k < 6; k++) this.spawnParticle(best.x, best.y - best.size, rand(-90, 90), rand(-90, 10), 'spark', '#ffe9b0', 2.5, 0.3, 200);
    if (best.climbing && best.dead) this.addText(best.x, best.y - 20, 'Knocked off!', '#ffe27a', 14);
    sfx('bolt');
    return 'shot';
  }

  private pickFloor(maxIndex: number) {
    const opts: number[] = [];
    for (let i = 0; i <= Math.min(maxIndex, this.floors.length - 1); i++) if (!this.floors[i].ruined) opts.push(i);
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : 0;
  }

  private enemyAttack(e: Enemy, dmgScale: number) {
    const d = e.def;
    const dmg = d.damage * dmgScale * e.dmgMul;
    const wallSideX = TX - e.dir * HALF;
    if (d.special === 'thief') {
      const n = Math.max(1, this.wave);
      const st = Math.min(Math.floor(this.gold), Math.round((30 + n * 6) * this.goldMul()));
      this.gold -= st;
      e.loot = st;
      e.fleeing = true;
      e.dir = (e.dir * -1) as 1 | -1;
      this.addText(e.x, e.y - 40, `-${st}g stolen!`, '#ff8a6b', 16);
      sfx('error');
      return;
    }
    if (d.special === 'climber') {
      const fi = this.pickClimbFloor();
      if (fi > 0) { e.climbing = true; e.targetFloor = fi; return; }
    }
    if (d.special === 'bomber') {
      this.hurtFloor(0, dmg);
      e.dead = true;
      this.explode(e.x, e.y - 10, 70, 0, 'enemy');
      this.shake = 8;
      sfx('boom');
      return;
    }
    if (d.special === 'siege') {
      const fi = this.pickFloor(99);
      const ty = floorCenter(fi);
      const flight = 1.4;
      const g = 700;
      const ox = e.x;
      const oy = e.y - 30;
      this.projectiles.push({ kind: 'rock', x: ox, y: oy, vx: (wallSideX - ox) / flight, vy: (ty - oy - 0.5 * g * flight * flight) / flight, t: 0, tMax: flight, target: null, tx: wallSideX, ty, dmg, dmgType: 'physical', splash: 0, hits: [], owner: 'enemy', floor: fi, dead: false, crit: false });
      return;
    }
    if (d.special === 'dragon') {
      const fi = e.targetFloor;
      const ty = floorCenter(fi);
      const dx = wallSideX - e.x;
      const t = 0.5;
      this.projectiles.push({ kind: 'fireball', x: e.x, y: e.y, vx: dx / t, vy: (ty - e.y) / t, t: 0, tMax: t, target: null, tx: wallSideX, ty, dmg, dmgType: 'magic', splash: 1, hits: [], owner: 'enemy', floor: fi, dead: false, crit: false });
      return;
    }
    if (d.ranged) {
      const fi = d.special === 'lich' ? this.pickFloor(99) : this.pickFloor(3);
      const ty = floorCenter(fi) + rand(-10, 10);
      const sp = d.special === 'lich' ? 380 : 520;
      const ox = e.x;
      const oy = e.y - d.size;
      const dist = Math.hypot(wallSideX - ox, ty - oy);
      this.projectiles.push({ kind: d.special === 'lich' ? 'magic' : 'enemyArrow', x: ox, y: oy, vx: ((wallSideX - ox) / dist) * sp, vy: ((ty - oy) / dist) * sp, t: 0, tMax: dist / sp, target: null, tx: wallSideX, ty, dmg, dmgType: 'physical', splash: 0, hits: [], owner: 'enemy', floor: fi, dead: false, crit: false });
      return;
    }
    // melee
    const fi = d.flying ? e.targetFloor : 0;
    if (this.floors[fi]?.ruined) { e.targetFloor = this.retarget(e); return; }
    this.hurtFloor(fi, dmg);
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.t += dt;
      switch (p.kind) {
        case 'arrow': {
          const t = p.target !== null ? this.enemies.find((e) => e.uid === p.target && !e.dead) : undefined;
          if (t) { p.tx = t.x; p.ty = t.y - t.size * 0.6; }
          const dx = p.tx - p.x;
          const dy = p.ty - p.y;
          const d = Math.hypot(dx, dy);
          const sp = 720;
          if (d < 12 || p.t > p.tMax) {
            p.dead = true;
            if (t) {
              if (p.burn) { t.burnT = 3; t.burnDps = Math.max(t.burnDps, p.dmg * 0.5); }
              this.damage(t, p.dmg, p.dmgType, p.crit);
              sfx('hit');
            }
            break;
          }
          p.vx = (dx / d) * sp;
          p.vy = (dy / d) * sp;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          break;
        }
        case 'cannon':
        case 'meteor': {
          if (p.kind === 'cannon') p.vy += 900 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.kind === 'meteor' && Math.random() < 0.8) this.spawnParticle(p.x, p.y, rand(-20, 20), rand(-20, 20), 'spark', '#ff9a3d', rand(3, 6), 0.4, 0);
          if (p.t >= p.tMax || p.y >= GROUND - 2) {
            p.dead = true;
            this.explode(p.x, Math.min(p.y, GROUND - 4), p.splash, p.dmg, 'tower', p.crit, p.dmgType);
            if (p.kind === 'meteor') { this.shake = 16; sfx('meteor'); } else { this.shake = Math.max(this.shake, 3); sfx('boom'); }
          }
          break;
        }
        case 'bolt': {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > GROUND - 4) { p.y = GROUND - 4; p.vy = 0; }
          for (const e of this.enemies) {
            if (e.dead || e.def.flying || p.hits.includes(e.uid)) continue;
            if (Math.abs(e.x - p.x) < e.size + 8 && Math.abs((e.y - e.size * 0.5) - p.y) < e.size + 14) {
              p.hits.push(e.uid);
              this.damage(e, p.dmg * Math.pow(0.9, p.hits.length - 1), 'pierce', p.crit);
              sfx('hit');
            }
          }
          if (p.t > p.tMax || p.x < -50 || p.x > W + 50) p.dead = true;
          break;
        }
        case 'rock':
        case 'enemyArrow':
        case 'fireball':
        case 'magic': {
          if (p.kind === 'rock') p.vy += 700 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.kind === 'fireball' && Math.random() < 0.9) this.spawnParticle(p.x, p.y, rand(-30, 30), rand(-30, 30), 'spark', '#ff7a2e', rand(3, 6), 0.35, 0);
          if (p.kind === 'magic' && Math.random() < 0.7) this.spawnParticle(p.x, p.y, 0, 0, 'glow', '#b48bff', 3, 0.3, 0);
          if (p.t >= p.tMax) {
            p.dead = true;
            const fi = Math.min(p.floor, this.floors.length - 1);
            this.hurtFloor(fi, p.dmg);
            if (p.kind === 'rock' || p.kind === 'fireball') {
              this.hurtFloor(fi + 1, p.dmg * 0.5);
              if (fi > 0) this.hurtFloor(fi - 1, p.dmg * 0.5);
              this.explode(p.x, p.y, 40, 0, 'enemy');
            }
          }
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  private updateFx(dt: number) {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'debris' && p.y > GROUND) { p.y = GROUND; p.vy *= -0.3; p.vx *= 0.6; }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.particles.length > 450) this.particles.splice(0, this.particles.length - 450);
    for (const t of this.texts) { t.life -= dt; t.y -= 34 * dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const c of this.corpses) c.t += dt;
    this.corpses = this.corpses.filter((c) => c.t < 1.2);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const c of this.coinFx) c.t += dt * 1.4;
    this.coinFx = this.coinFx.filter((c) => c.t < 1);
    for (const r of this.rings) { r.life -= dt; r.r = r.maxR * (1 - r.life / r.max); }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const f of this.floors) {
      f.built = Math.max(f.built - dt * (this.state === 'build' ? 0 : 1), 0);
      if (f.dropT) f.dropT = Math.max(0, f.dropT - dt * 4); // drop-in animation, independent of the refund flag
    }
  }

  spawnParticle(x: number, y: number, vx: number, vy: number, kind: Particle['kind'], color: string, size: number, life: number, grav: number) {
    this.particles.push({ x, y, vx, vy, kind, color, size, life, max: life, grav });
  }
  addText(x: number, y: number, text: string, color: string, size: number) {
    this.texts.push({ x, y, text, color, life: 1.2, size });
  }

  /** Which floor index sits under a world point, or -1. */
  floorAt(x: number, y: number) {
    if (Math.abs(x - TX) > HALF + 6) return -1;
    for (let i = 0; i < this.floors.length; i++) if (y <= floorBottom(i) && y >= floorTop(i)) return i;
    return -1;
  }

  ghostTop() { return floorTop(this.floors.length - 1) - FLOOR_H; }
}

function jagged(pts: { x: number; y: number }[]) {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    out.push(a);
    const segs = 4;
    for (let k = 1; k < segs; k++) {
      const t = k / segs;
      out.push({ x: a.x + (b.x - a.x) * t + rand(-10, 10), y: a.y + (b.y - a.y) * t + rand(-10, 10) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

