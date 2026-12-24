import type { ActiveHero, GoblinWorkerVisual, HeroArchetypeId } from './characters';
import type {
  BossChestDrop,
  FloorState,
  FloatingText,
  LootCoin,
  Particle,
  TrapRuntimeState,
  TrapTypeId,
} from './elements';
import type { ChestRewardSummary, PrestigeUpgradeId, RelicId } from './progression';

export type ScreenMode = 'TITLE_MENU' | 'PLAYING';
export type DockTab = 'traps' | 'goblins' | 'vault' | 'contracts';
export type BuyMultiplier = 1 | 10 | 'MAX';
export type WavePhase = 'ACTIVE' | 'BOSS' | 'INTERMISSION';
export type SpellId = 'meteor_shower' | 'deep_freeze' | 'gold_rush';

export type MusicPlayMode = 'playlist' | 'loop_one' | 'shuffle';

/** Desktop screen arrangements (phones always use the mobile layout). */
export type GameLayout = 'classic' | 'mirrored' | 'stacked' | 'focus';
export const GAME_LAYOUTS: GameLayout[] = ['classic', 'mirrored', 'stacked', 'focus'];

export interface GameSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  vocalsEnabled: boolean;
  musicVolume: number; // 0..1
  musicTrackId: string;
  musicMode: MusicPlayMode;
  simSpeed: 1 | 2;
  buyMultiplier: BuyMultiplier;
  reducedMotion: boolean;
  layout: GameLayout;
}

export interface PersistentGameState {
  version: number;
  gold: number;
  runGold: number;
  lifetimeGold: number;
  vaultGems: number;
  totalGemsEarned: number;
  prestigeCount: number;
  waveNumber: number;
  highestWaveReached: number;
  wavesClearedTotal: number;
  vaultIntegrity: number;
  vaultMaxIntegrity: number;
  vaultUpgradeLevel: number;
  tapUpgradeLevel: number;
  tapOverdriveRemaining: number; // seconds of 2x Tap Strike Overdrive
  autoAdvanceWave: boolean;
  heroesDefeated: number;
  runHeroesDefeated: number;
  bossesDefeated: number;
  heroesEscaped: number;
  defenseStreak: number;
  bestStreak: number;
  heroesUntilBoss: number;
  synergiesTriggered: number;
  trapsBuiltTotal: number;
  selectedFloorIndex: number;
  floors: FloorState[];
  prestigeUpgrades: Record<PrestigeUpgradeId, number>;
  relics: Record<RelicId, number>;
  trapMasteryBestLevels: Record<TrapTypeId, number>;
  defeatedHeroCounts: Record<HeroArchetypeId, number>;
  defeatedBossCounts: Record<string, number>;
  claimedContractIds: string[];
  dungeonTheme: 'torchlit' | 'magma' | 'frozen' | 'emerald';
  frenzyCharge: number; // 0..100
  frenzyRemaining: number; // seconds
  goldRushRemaining: number; // seconds of 2.5x Gold Rush spell
  savedTrapBlueprint: (TrapTypeId | null)[] | null;
  settings: GameSettings;
  lastSavedAt: number;
}

export interface OfflineEarningsReport {
  elapsedSeconds: number;
  goldEarned: number;
  estimatedHeroes: number;
  gpsRate: number;
}

export interface WaveClearSummary {
  waveCleared: number;
  goldBonus: number;
  gemBonus: number;
  perfectDefense: boolean;
  integrityRestored: number;
}

/** A defeated hero kept briefly for its fall-and-fade death animation (visual only). */
export interface FallenHero {
  hero: ActiveHero;
  age: number;
}

export interface SimulationRuntime {
  heroes: ActiveHero[];
  fallenHeroes: FallenHero[];
  goblinVisuals: GoblinWorkerVisual[];
  trapRuntimes: Record<string, TrapRuntimeState>; // key: `${floorIndex}-${slotIndex}`
  coins: LootCoin[];
  chests: BossChestDrop[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  spawnTimer: number;
  screenShake: number;
  elapsedTime: number;
  recentGoldHistory: { time: number; amount: number }[];
  estimatedGps: number;
  activeBoss: ActiveHero | null;
  wavePhase: WavePhase;
  waveSpawnedCount: number;
  waveDefeatedCount: number;
  waveTotalRaiders: number;
  waveBreachesThisWave: number;
  bossSpawnedForWave: boolean;
  intermissionRemaining: number;
  lastWaveClear: WaveClearSummary | null;
  lastBreachKillerName: string | null;
  spellCooldowns: Record<SpellId, number>;
  caravanTimer: number;
}

export interface WaveStatusSnapshot {
  phase: WavePhase;
  spawnedRaiders: number;
  defeatedRaiders: number;
  totalRaiders: number;
  breachesThisWave: number;
  bossSpawned: boolean;
  intermissionRemaining: number;
  lastWaveClear: WaveClearSummary | null;
  lastBreachKillerName: string | null;
}

export interface HudSnapshot {
  state: PersistentGameState;
  gps: number;
  activeHeroCount: number;
  activeBoss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    shieldHp: number;
    maxShieldHp: number;
    floorIndex: number;
  } | null;
  waveStatus: WaveStatusSnapshot;
  spellCooldowns: Record<SpellId, number>;
  caravanNextIn: number;
  activeCaravanCount: number;
  unopenedChestCount: number;
  pendingPrestigeGems: number;
  claimableContractCount: number;
  offlineReport: OfflineEarningsReport | null;
  chestReward: ChestRewardSummary | null;
}
