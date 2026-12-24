import { clamp, computeStageProgress, GOAL_GRAINS, safeNumber } from './bigNumber.ts';
import {
  getHazardConfig,
  getStageConfig,
  getToolConfig,
  getToolTierConfig,
  getVarietyConfig,
  GraphicsQuality,
  HazardId,
  MONUMENTS,
  MonumentId,
  RICE_VARIETIES,
  RiceVarietyId,
  STAGES,
  TOOL_TIERS,
  TOOLS,
  ToolId,
} from './config.ts';

export interface ActiveHazard {
  id: HazardId;
  remainingSec: number;
  totalSec: number;
  shielded: boolean;
  progress: number; // 0..1 visual mitigation progress
}

export interface GoldenGrainState {
  active: boolean;
  remainingSec: number;
  totalSec: number;
}

export interface GameSettings {
  muted: boolean;
  volume: number; // 0..1
  numberFormat: 'full' | 'compact';
  graphicsQuality: GraphicsQuality;
}

export interface GameStateData {
  version: number;
  stageIndex: number; // currently viewed stage 0..7
  highestUnlockedStage: number; // 0..7
  totalRice: number; // spendable + cumulative current run
  lifetimeRice: number; // max ever earned across cooks
  stageRice: number; // rice deposited into current stage container
  cookCount: number;
  activeTool: ToolId;
  unlockedTools: ToolId[];
  toolTiers: Record<ToolId, 1 | 2 | 3 | 4 | 5>;
  activeVariety: RiceVarietyId;
  unlockedVarieties: RiceVarietyId[];
  scoopCapacityLevel: number;
  dragSpeedLevel: number;
  autoScooperLevel: number;
  autoDropperLevel: number;
  comboMultiplier: number; // 1.0 .. 10.0
  comboTimerSec: number;
  rushRemainingSec: number;
  goldenGrain: GoldenGrainState;
  nextGoldenSpawnSec: number;
  activeHazard: ActiveHazard | null;
  nextHazardSpawnSec: number;
  shieldActive: boolean;
  unlockedMonuments: MonumentId[];
  reachedGoal: boolean;
  goalBannerDismissed: boolean;
  totalDrags: number;
  totalSpilled: number;
  hazardsCleared: number;
  lastSavedAt: number;
  settings: GameSettings;
}

export type EngineEvent =
  | { type: 'grainTransfer'; amount: number; spilled: number; variety: RiceVarietyId; isRush: boolean; isAuto: boolean; sourceRatio?: number }
  | { type: 'goldenSpawn' }
  | { type: 'goldenTriggered'; bonusAmount: number }
  | { type: 'hazardSpawn'; hazardId: HazardId }
  | { type: 'hazardCleared'; hazardId: HazardId; bonusAmount: number }
  | { type: 'stageReady'; stageIndex: number }
  | { type: 'stageAdvance'; fromStage: number; toStage: number }
  | { type: 'toolUpgraded'; toolId: ToolId; tier: number }
  | { type: 'cookMonument'; newlyUnlocked: MonumentId[]; totalMonuments: number }
  | { type: 'goalReached' }
  | { type: 'upgradePurchased'; label: string };

export interface HudSnapshot {
  stageIndex: number;
  highestUnlockedStage: number;
  stageName: string;
  containerName: string;
  zoomLabel: string;
  stageTarget: number;
  stageRice: number;
  stageFillRatio: number; // 0..1
  stageReady: boolean;
  totalRice: number;
  lifetimeRice: number;
  cookCount: number;
  permanentMultiplier: number;
  activeTool: ToolId;
  unlockedTools: ToolId[];
  toolTiers: Record<ToolId, 1 | 2 | 3 | 4 | 5>;
  activeVariety: RiceVarietyId;
  unlockedVarieties: RiceVarietyId[];
  scoopCapacityLevel: number;
  dragSpeedLevel: number;
  autoScooperLevel: number;
  autoDropperLevel: number;
  autoPerSecond: number;
  effectiveScoopValue: number;
  comboMultiplier: number;
  rushRemainingSec: number;
  goldenActive: boolean;
  activeHazard: ActiveHazard | null;
  shieldActive: boolean;
  unlockedMonuments: MonumentId[];
  eligibleMonuments: MonumentId[];
  reachedGoal: boolean;
  goalBannerDismissed: boolean;
  totalDrags: number;
  hazardsCleared: number;
  settings: GameSettings;
}

const SAVE_VERSION = 1;
const COMBO_WINDOW_SEC = 2.6;
const RUSH_DURATION_SEC = 15;
const RUSH_MULTIPLIER = 5;

function createInitialToolTiers(): Record<ToolId, 1 | 2 | 3 | 4 | 5> {
  return {
    fingers: 1,
    spoon: 1,
    bucket: 1,
    loader: 1,
    drone: 1,
    laser: 1,
  };
}

export function createInitialState(): GameStateData {
  return {
    version: SAVE_VERSION,
    stageIndex: 0,
    highestUnlockedStage: 0,
    totalRice: 0,
    lifetimeRice: 0,
    stageRice: 0,
    cookCount: 0,
    activeTool: 'fingers',
    unlockedTools: ['fingers'],
    toolTiers: createInitialToolTiers(),
    activeVariety: 'white',
    unlockedVarieties: ['white'],
    scoopCapacityLevel: 1,
    dragSpeedLevel: 1,
    autoScooperLevel: 0,
    autoDropperLevel: 0,
    comboMultiplier: 1.0,
    comboTimerSec: 0,
    rushRemainingSec: 0,
    goldenGrain: {
      active: false,
      remainingSec: 0,
      totalSec: 12,
    },
    nextGoldenSpawnSec: 18,
    activeHazard: null,
    nextHazardSpawnSec: 22,
    shieldActive: false,
    unlockedMonuments: [],
    reachedGoal: false,
    goalBannerDismissed: false,
    totalDrags: 0,
    totalSpilled: 0,
    hazardsCleared: 0,
    lastSavedAt: Date.now(),
    settings: {
      muted: false,
      volume: 0.7,
      numberFormat: 'full',
      graphicsQuality: 'high',
    },
  };
}

export class GameEngine {
  private state: GameStateData;
  private listeners: Set<(event: EngineEvent) => void> = new Set();
  private autoAccumSec = 0;
  private starlightAccumSec = 0;
  private stageReadyEmitted = false;
  private rng: () => number;

  constructor(initial?: Partial<GameStateData>, rng: () => number = Math.random) {
    this.rng = rng;
    this.state = {
      ...createInitialState(),
      ...initial,
      toolTiers: {
        ...createInitialToolTiers(),
        ...(initial?.toolTiers ?? {}),
      },
      goldenGrain: {
        ...createInitialState().goldenGrain,
        ...(initial?.goldenGrain ?? {}),
      },
      settings: {
        ...createInitialState().settings,
        ...(initial?.settings ?? {}),
      },
    };
    const stage = getStageConfig(this.state.stageIndex);
    this.stageReadyEmitted = this.state.stageRice >= stage.targetRice;
  }

  public onEvent(listener: (event: EngineEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: EngineEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public getState(): Readonly<GameStateData> {
    return this.state;
  }

  public getPermanentMultiplier(): number {
    let bonus = 0;
    for (const id of this.state.unlockedMonuments) {
      const m = MONUMENTS.find((x) => x.id === id);
      if (m) bonus += m.permanentBonus;
    }
    return 1 + bonus;
  }

  public getEligibleMonuments(): MonumentId[] {
    const peak = Math.max(this.state.lifetimeRice, this.state.totalRice);
    return MONUMENTS.filter(
      (m) => peak >= m.milestoneRice && !this.state.unlockedMonuments.includes(m.id),
    ).map((m) => m.id);
  }

  public getToolCapacityMultiplier(toolId: ToolId = this.state.activeTool): number {
    const tool = getToolConfig(toolId);
    const tierCfg = getToolTierConfig(this.state.toolTiers[toolId] ?? 1);
    return tool.baseCapacity * tierCfg.multiplier;
  }

  public getEffectiveScoopValue(): number {
    const stage = getStageConfig(this.state.stageIndex);
    const variety = getVarietyConfig(this.state.activeVariety);
    const toolMult = this.getToolCapacityMultiplier(this.state.activeTool);
    const capLevelMult = 1 + (this.state.scoopCapacityLevel - 1) * 0.45;
    const rushMult = this.state.rushRemainingSec > 0 ? RUSH_MULTIPLIER : 1;
    const permMult = this.getPermanentMultiplier();
    const raw =
      stage.baseScoopScale *
      toolMult *
      capLevelMult *
      variety.valueMultiplier *
      this.state.comboMultiplier *
      rushMult *
      permMult;
    return Math.max(1, Math.round(raw));
  }

  public getAutoWorkerThroughput(): number {
    const scooper = this.state.autoScooperLevel;
    const dropper = this.state.autoDropperLevel;
    if (scooper <= 0 && dropper <= 0) return 0;

    const stage = getStageConfig(this.state.stageIndex);
    const variety = getVarietyConfig(this.state.activeVariety);
    const rushMult = this.state.rushRemainingSec > 0 ? RUSH_MULTIPLIER : 1;
    const permMult = this.getPermanentMultiplier();
    const baseTripsPerSec = 0.45 + dropper * 0.28;
    const loadPerTrip =
      stage.baseScoopScale * (0.65 + scooper * 0.85) * Math.max(1, this.getToolCapacityMultiplier() * 0.4);
    return Math.max(0, loadPerTrip * baseTripsPerSec * variety.valueMultiplier * rushMult * permMult);
  }

  public getScoopCapacityUpgradeCost(): number {
    const stage = getStageConfig(this.state.stageIndex);
    return Math.round(stage.baseScoopScale * 18 * Math.pow(1.62, this.state.scoopCapacityLevel - 1));
  }

  public getDragSpeedUpgradeCost(): number {
    const stage = getStageConfig(this.state.stageIndex);
    return Math.round(stage.baseScoopScale * 22 * Math.pow(1.68, this.state.dragSpeedLevel - 1));
  }

  public getAutoScooperCost(): number {
    const stage = getStageConfig(this.state.stageIndex);
    return Math.round(Math.max(40, stage.baseScoopScale * 24) * Math.pow(1.65, this.state.autoScooperLevel));
  }

  public getAutoDropperCost(): number {
    const stage = getStageConfig(this.state.stageIndex);
    return Math.round(Math.max(55, stage.baseScoopScale * 30) * Math.pow(1.72, this.state.autoDropperLevel));
  }

  public getToolTierUpgradeCost(toolId: ToolId): number | null {
    const tool = getToolConfig(toolId);
    const currentTier = this.state.toolTiers[toolId] ?? 1;
    if (currentTier >= 5) return null;
    const nextTierCfg = getToolTierConfig(currentTier + 1);
    return Math.round(tool.baseUpgradeCost * nextTierCfg.costMultiplier);
  }

  public getSpeedMultiplier(): number {
    const variety = getVarietyConfig(this.state.activeVariety);
    const levelBonus = (this.state.dragSpeedLevel - 1) * 0.14;
    const rainPenalty =
      this.state.activeHazard?.id === 'rain' && !this.state.shieldActive ? 0.5 : 1.0;
    return (1 + variety.speedBonus + levelBonus) * rainPenalty;
  }

  /**
   * Executes a single scoop-and-pour transfer caused by dragging or clicking.
   * @param dragAmount 0.2..2.0 normalized load amount
   * @param dragSpeedNorm 0..2.0 normalized pointer velocity (high speed spills non-sticky rice)
   */
  public performDragTransfer(dragAmount = 1, dragSpeedNorm = 0.6): { gained: number; spilled: number } {
    const amountFactor = clamp(safeNumber(dragAmount, 1), 0.15, 2.5);
    const speedNorm = clamp(safeNumber(dragSpeedNorm, 0.5), 0, 2.5);

    const variety = getVarietyConfig(this.state.activeVariety);
    const tool = getToolConfig(this.state.activeTool);
    const rainSpeedFactor =
      this.state.activeHazard?.id === 'rain' && !this.state.shieldActive ? 0.58 : 1.0;

    // Bump combo
    this.state.comboTimerSec = COMBO_WINDOW_SEC;
    this.state.comboMultiplier = clamp(
      Number((this.state.comboMultiplier + 0.15 * amountFactor).toFixed(2)),
      1.0,
      10.0,
    );

    const gross = this.getEffectiveScoopValue() * amountFactor * rainSpeedFactor;

    // Calculate spill fraction
    let spillRate = 0;
    if (variety.spillMultiplier > 0) {
      const fastExcess = Math.max(0, speedNorm - 1.05);
      spillRate += fastExcess * 0.22 * (1 - tool.spillResistance) * variety.spillMultiplier;
      if (this.state.activeHazard?.id === 'wind' && !this.state.shieldActive) {
        spillRate += 0.28 * variety.spillMultiplier * (1 - tool.spillResistance * 0.5);
      }
    }
    spillRate = clamp(spillRate, 0, 0.55);

    const rawSpill = gross * spillRate;
    const spilled = spillRate > 0.08 && gross >= 3 ? Math.max(1, Math.floor(rawSpill)) : Math.floor(rawSpill);
    const gained = Math.max(1, Math.round(gross - spilled));

    this.addRice(gained);
    this.state.totalDrags += 1;
    this.state.totalSpilled += spilled;

    this.emit({
      type: 'grainTransfer',
      amount: gained,
      spilled,
      variety: this.state.activeVariety,
      isRush: this.state.rushRemainingSec > 0,
      isAuto: false,
      sourceRatio: clamp(speedNorm / 1.5, 0.2, 1),
    });

    return { gained, spilled };
  }

  private addRice(amount: number): void {
    const clean = Math.max(0, safeNumber(amount, 0));
    if (clean <= 0) return;

    this.state.totalRice += clean;
    this.state.stageRice += clean;
    if (this.state.totalRice > this.state.lifetimeRice) {
      this.state.lifetimeRice = this.state.totalRice;
    }

    const stage = getStageConfig(this.state.stageIndex);
    if (!this.stageReadyEmitted && this.state.stageRice >= stage.targetRice) {
      this.stageReadyEmitted = true;
      if (this.state.stageIndex < STAGES.length - 1) {
        this.state.highestUnlockedStage = Math.max(
          this.state.highestUnlockedStage,
          this.state.stageIndex + 1,
        );
      }
      this.emit({ type: 'stageReady', stageIndex: this.state.stageIndex });
    }

    if (!this.state.reachedGoal && this.state.lifetimeRice >= GOAL_GRAINS) {
      this.state.reachedGoal = true;
      this.emit({ type: 'goalReached' });
    }
  }

  /**
   * Triggers the Golden Saffron Grain pickup for 15s of 5x Rice Rush.
   */
  public triggerGoldenGrain(): number {
    this.state.goldenGrain.active = false;
    this.state.goldenGrain.remainingSec = 0;
    this.state.nextGoldenSpawnSec = 24 + this.rng() * 14;
    this.state.rushRemainingSec = RUSH_DURATION_SEC;

    const bonus = Math.max(25, Math.round(this.getEffectiveScoopValue() * 4));
    this.addRice(bonus);
    this.emit({ type: 'goldenTriggered', bonusAmount: bonus });
    return bonus;
  }

  public selectTool(id: ToolId): boolean {
    if (!this.state.unlockedTools.includes(id)) return false;
    this.state.activeTool = id;
    return true;
  }

  public unlockTool(id: ToolId): boolean {
    if (this.state.unlockedTools.includes(id)) {
      this.state.activeTool = id;
      return true;
    }
    const cfg = getToolConfig(id);
    if (this.state.highestUnlockedStage < cfg.unlockStage) return false;
    if (this.state.totalRice < cfg.unlockCost) return false;

    this.state.totalRice -= cfg.unlockCost;
    this.state.unlockedTools = [...this.state.unlockedTools, id];
    this.state.activeTool = id;
    this.emit({ type: 'upgradePurchased', label: `Unlocked ${cfg.name}` });
    return true;
  }

  public upgradeToolTier(id: ToolId): boolean {
    if (!this.state.unlockedTools.includes(id)) return false;
    const cost = this.getToolTierUpgradeCost(id);
    if (cost === null || this.state.totalRice < cost) return false;

    this.state.totalRice -= cost;
    const nextTier = Math.min(5, (this.state.toolTiers[id] ?? 1) + 1) as 1 | 2 | 3 | 4 | 5;
    this.state.toolTiers = {
      ...this.state.toolTiers,
      [id]: nextTier,
    };
    this.emit({ type: 'toolUpgraded', toolId: id, tier: nextTier });
    return true;
  }

  public upgradeScoopCapacity(): boolean {
    const cost = this.getScoopCapacityUpgradeCost();
    if (this.state.totalRice < cost) return false;
    this.state.totalRice -= cost;
    this.state.scoopCapacityLevel += 1;
    this.emit({ type: 'upgradePurchased', label: `Scoop Capacity Lv.${this.state.scoopCapacityLevel}` });
    return true;
  }

  public upgradeDragSpeed(): boolean {
    const cost = this.getDragSpeedUpgradeCost();
    if (this.state.totalRice < cost) return false;
    this.state.totalRice -= cost;
    this.state.dragSpeedLevel += 1;
    this.emit({ type: 'upgradePurchased', label: `Drag Speed Lv.${this.state.dragSpeedLevel}` });
    return true;
  }

  public selectRiceVariety(id: RiceVarietyId): boolean {
    const cfg = getVarietyConfig(id);
    if (!cfg.selectable) return false;
    if (!this.state.unlockedVarieties.includes(id)) return false;
    this.state.activeVariety = id;
    return true;
  }

  public unlockRiceVariety(id: RiceVarietyId): boolean {
    const cfg = getVarietyConfig(id);
    if (!cfg.selectable) return false;
    if (this.state.unlockedVarieties.includes(id)) {
      this.state.activeVariety = id;
      return true;
    }
    if (this.state.highestUnlockedStage < cfg.unlockStage) return false;
    if (this.state.totalRice < cfg.unlockCost) return false;

    this.state.totalRice -= cfg.unlockCost;
    this.state.unlockedVarieties = [...this.state.unlockedVarieties, id];
    this.state.activeVariety = id;
    this.emit({ type: 'upgradePurchased', label: `Unlocked ${cfg.name}` });
    return true;
  }

  public buyAutoWorker(kind: 'scooper' | 'dropper'): boolean {
    const cost = kind === 'scooper' ? this.getAutoScooperCost() : this.getAutoDropperCost();
    if (this.state.totalRice < cost) return false;
    this.state.totalRice -= cost;
    if (kind === 'scooper') {
      this.state.autoScooperLevel += 1;
      this.emit({ type: 'upgradePurchased', label: `Auto-Scooper Lv.${this.state.autoScooperLevel}` });
    } else {
      this.state.autoDropperLevel += 1;
      this.emit({ type: 'upgradePurchased', label: `Auto-Dropper Lv.${this.state.autoDropperLevel}` });
    }
    return true;
  }

  public setShieldActive(active: boolean): void {
    this.state.shieldActive = active;
    if (this.state.activeHazard) {
      if (this.state.activeHazard.id === 'wind' || this.state.activeHazard.id === 'rain') {
        this.state.activeHazard = {
          ...this.state.activeHazard,
          shielded: active,
        };
      }
    }
  }

  /**
   * Resolves or mitigates the currently active hazard (tap ants, swipe pigeons, shield wind/rain, reroute solar flare).
   */
  public mitigateHazard(targetId?: HazardId): boolean {
    const active = this.state.activeHazard;
    if (!active) return false;
    if (targetId && active.id !== targetId) return false;

    if (active.id === 'wind' || active.id === 'rain') {
      this.setShieldActive(true);
      const nextProgress = active.progress + 0.5;
      if (nextProgress >= 1) {
        return this.clearHazard(active.id, true);
      }
      this.state.activeHazard = { ...active, progress: nextProgress, shielded: true };
      return true;
    }

    return this.clearHazard(active.id, true);
  }

  public spawnHazard(id: HazardId): void {
    const cfg = getHazardConfig(id);
    this.state.activeHazard = {
      id,
      remainingSec: cfg.durationSec,
      totalSec: cfg.durationSec,
      shielded: this.state.shieldActive && (id === 'wind' || id === 'rain'),
      progress: 0,
    };
    this.emit({ type: 'hazardSpawn', hazardId: id });
  }

  public spawnGoldenGrain(): void {
    this.state.goldenGrain = {
      active: true,
      remainingSec: 12,
      totalSec: 12,
    };
    this.emit({ type: 'goldenSpawn' });
  }

  private clearHazard(id: HazardId, rewarded: boolean): boolean {
    this.state.activeHazard = null;
    this.state.shieldActive = false;
    this.state.nextHazardSpawnSec = 24 + this.rng() * 18;
    let bonus = 0;
    if (rewarded) {
      bonus = Math.max(15, Math.round(this.getEffectiveScoopValue() * 2.5));
      this.addRice(bonus);
      this.state.hazardsCleared += 1;
    }
    this.emit({ type: 'hazardCleared', hazardId: id, bonusAmount: bonus });
    return true;
  }

  public canAdvanceStage(): boolean {
    const stage = getStageConfig(this.state.stageIndex);
    return (
      this.state.stageIndex < STAGES.length - 1 &&
      (this.state.stageRice >= stage.targetRice ||
        this.state.stageIndex < this.state.highestUnlockedStage)
    );
  }

  public advanceStage(): boolean {
    if (!this.canAdvanceStage()) return false;
    const from = this.state.stageIndex;
    const to = from + 1;
    this.state.stageIndex = to;
    this.state.highestUnlockedStage = Math.max(this.state.highestUnlockedStage, to);
    this.state.stageRice = Math.min(this.state.totalRice, getStageConfig(to).targetRice * 0.02);
    this.state.activeHazard = null;
    this.state.shieldActive = false;
    this.state.nextHazardSpawnSec = 18 + this.rng() * 14;
    this.stageReadyEmitted = false;
    this.emit({ type: 'stageAdvance', fromStage: from, toStage: to });
    return true;
  }

  public jumpToStage(targetIndex: number): boolean {
    if (targetIndex < 0 || targetIndex >= STAGES.length) return false;
    if (targetIndex > this.state.highestUnlockedStage) return false;
    const from = this.state.stageIndex;
    if (from === targetIndex) return true;
    this.state.stageIndex = targetIndex;
    this.state.activeHazard = null;
    this.state.shieldActive = false;
    this.stageReadyEmitted = this.state.stageRice >= getStageConfig(targetIndex).targetRice;
    this.emit({ type: 'stageAdvance', fromStage: from, toStage: targetIndex });
    return true;
  }

  /**
   * "Cook the Pile" prestige reset: unlocks eligible Monument Trophies & permanent bonuses.
   */
  public cookPile(): MonumentId[] {
    const newlyUnlocked = this.getEligibleMonuments();
    if (newlyUnlocked.length === 0 && this.state.totalRice < 10_000) {
      return [];
    }

    const updatedMonuments = Array.from(
      new Set([...this.state.unlockedMonuments, ...newlyUnlocked]),
    );
    const savedSettings = this.state.settings;
    const savedLifetime = Math.max(this.state.lifetimeRice, this.state.totalRice);
    const savedGoal = this.state.reachedGoal || savedLifetime >= GOAL_GRAINS;
    const savedCookCount = this.state.cookCount + 1;
    const savedHighest = this.state.highestUnlockedStage;

    this.state = {
      ...createInitialState(),
      cookCount: savedCookCount,
      lifetimeRice: savedLifetime,
      highestUnlockedStage: Math.min(savedHighest, 1), // quick restart boost keeping Kitchen accessible
      unlockedMonuments: updatedMonuments,
      reachedGoal: savedGoal,
      goalBannerDismissed: savedGoal,
      settings: savedSettings,
    };
    this.stageReadyEmitted = false;

    this.emit({
      type: 'cookMonument',
      newlyUnlocked,
      totalMonuments: updatedMonuments.length,
    });
    return newlyUnlocked;
  }

  public updateSettings(patch: Partial<GameSettings>): void {
    this.state.settings = {
      ...this.state.settings,
      ...patch,
    };
  }

  public dismissGoalBanner(): void {
    this.state.goalBannerDismissed = true;
  }

  public step(rawDt: number): void {
    const dt = clamp(safeNumber(rawDt, 0), 0, 0.25);
    if (dt <= 0) return;

    // 1. Combo decay
    if (this.state.comboTimerSec > 0) {
      this.state.comboTimerSec = Math.max(0, this.state.comboTimerSec - dt);
      if (this.state.comboTimerSec === 0) {
        this.state.comboMultiplier = 1.0;
      }
    } else if (this.state.comboMultiplier > 1.0) {
      this.state.comboMultiplier = Math.max(1.0, this.state.comboMultiplier - dt * 1.4);
    }

    // 2. Rush timer
    if (this.state.rushRemainingSec > 0) {
      this.state.rushRemainingSec = Math.max(0, this.state.rushRemainingSec - dt);
    }

    // 3. Golden grain spawning / expiration
    if (this.state.goldenGrain.active) {
      this.state.goldenGrain.remainingSec -= dt;
      if (this.state.goldenGrain.remainingSec <= 0) {
        this.state.goldenGrain.active = false;
        this.state.goldenGrain.remainingSec = 0;
        this.state.nextGoldenSpawnSec = 22 + this.rng() * 14;
      }
    } else {
      this.state.nextGoldenSpawnSec -= dt;
      if (this.state.nextGoldenSpawnSec <= 0) {
        this.spawnGoldenGrain();
      }
    }

    // 4. Auto-Scooper & Auto-Dropper passive flow
    const autoRate = this.getAutoWorkerThroughput();
    if (autoRate > 0) {
      this.autoAccumSec += dt;
      const tickGain = autoRate * dt;
      this.addRice(tickGain);
      if (this.autoAccumSec >= 0.8) {
        this.autoAccumSec = 0;
        this.emit({
          type: 'grainTransfer',
          amount: Math.max(1, Math.round(autoRate * 0.8)),
          spilled: 0,
          variety: this.state.activeVariety,
          isRush: this.state.rushRemainingSec > 0,
          isAuto: true,
        });
      }
    }

    // 5. Starlight zero-G auto-float bonus stream
    const activeVarietyCfg = getVarietyConfig(this.state.activeVariety);
    if (activeVarietyCfg.autoFloat) {
      const floatRate = this.getEffectiveScoopValue() * 0.75;
      this.addRice(floatRate * dt);
      this.starlightAccumSec += dt;
      if (this.starlightAccumSec >= 0.6) {
        this.starlightAccumSec = 0;
        this.emit({
          type: 'grainTransfer',
          amount: Math.max(1, Math.round(floatRate * 0.6)),
          spilled: 0,
          variety: 'starlight',
          isRush: this.state.rushRemainingSec > 0,
          isAuto: true,
        });
      }
    }

    // 6. Hazards lifecycle & drain
    if (this.state.activeHazard) {
      const haz = this.state.activeHazard;
      const cfg = getHazardConfig(haz.id);
      const isMitigated = haz.shielded && (haz.id === 'wind' || haz.id === 'rain');
      if (!isMitigated && cfg.drainRateFraction > 0) {
        const stage = getStageConfig(this.state.stageIndex);
        const drain = stage.baseScoopScale * cfg.drainRateFraction * dt * 0.5;
        this.state.totalRice = Math.max(0, this.state.totalRice - drain);
      }
      haz.remainingSec -= dt;
      if (haz.remainingSec <= 0) {
        this.clearHazard(haz.id, false);
      }
    } else {
      this.state.nextHazardSpawnSec -= dt;
      if (this.state.nextHazardSpawnSec <= 0) {
        const stage = getStageConfig(this.state.stageIndex);
        if (stage.hazards.length > 0) {
          const picked = stage.hazards[Math.floor(this.rng() * stage.hazards.length)];
          this.spawnHazard(picked);
        } else {
          this.state.nextHazardSpawnSec = 25;
        }
      }
    }
  }

  public getSnapshot(): HudSnapshot {
    const stage = getStageConfig(this.state.stageIndex);
    const fillRatio = computeStageProgress(this.state.stageRice, stage.targetRice);
    return {
      stageIndex: this.state.stageIndex,
      highestUnlockedStage: this.state.highestUnlockedStage,
      stageName: stage.name,
      containerName: stage.containerName,
      zoomLabel: stage.zoomLabel,
      stageTarget: stage.targetRice,
      stageRice: this.state.stageRice,
      stageFillRatio: fillRatio,
      stageReady: this.canAdvanceStage(),
      totalRice: this.state.totalRice,
      lifetimeRice: this.state.lifetimeRice,
      cookCount: this.state.cookCount,
      permanentMultiplier: this.getPermanentMultiplier(),
      activeTool: this.state.activeTool,
      unlockedTools: [...this.state.unlockedTools],
      toolTiers: { ...this.state.toolTiers },
      activeVariety: this.state.activeVariety,
      unlockedVarieties: [...this.state.unlockedVarieties],
      scoopCapacityLevel: this.state.scoopCapacityLevel,
      dragSpeedLevel: this.state.dragSpeedLevel,
      autoScooperLevel: this.state.autoScooperLevel,
      autoDropperLevel: this.state.autoDropperLevel,
      autoPerSecond: this.getAutoWorkerThroughput(),
      effectiveScoopValue: this.getEffectiveScoopValue(),
      comboMultiplier: this.state.comboMultiplier,
      rushRemainingSec: this.state.rushRemainingSec,
      goldenActive: this.state.goldenGrain.active,
      activeHazard: this.state.activeHazard ? { ...this.state.activeHazard } : null,
      shieldActive: this.state.shieldActive,
      unlockedMonuments: [...this.state.unlockedMonuments],
      eligibleMonuments: this.getEligibleMonuments(),
      reachedGoal: this.state.reachedGoal,
      goalBannerDismissed: this.state.goalBannerDismissed,
      totalDrags: this.state.totalDrags,
      hazardsCleared: this.state.hazardsCleared,
      settings: { ...this.state.settings },
    };
  }

  public serialize(): string {
    this.state.lastSavedAt = Date.now();
    return JSON.stringify(this.state);
  }

  public static deserialize(raw: string): GameEngine {
    try {
      const parsed = JSON.parse(raw) as Partial<GameStateData>;
      if (!parsed || typeof parsed !== 'object') {
        return new GameEngine();
      }
      // Sanitize unlocked tool/variety arrays against known configs
      const validToolIds = new Set(TOOLS.map((t) => t.id));
      const validVarietyIds = new Set(RICE_VARIETIES.map((v) => v.id));
      const unlockedTools = Array.isArray(parsed.unlockedTools)
        ? parsed.unlockedTools.filter((id): id is ToolId => validToolIds.has(id))
        : ['fingers' as ToolId];
      if (!unlockedTools.includes('fingers')) unlockedTools.unshift('fingers');

      const unlockedVarieties = Array.isArray(parsed.unlockedVarieties)
        ? parsed.unlockedVarieties.filter((id): id is RiceVarietyId => validVarietyIds.has(id))
        : ['white' as RiceVarietyId];
      if (!unlockedVarieties.includes('white')) unlockedVarieties.unshift('white');

      const stageIndex = clamp(Math.floor(safeNumber(parsed.stageIndex ?? 0, 0)), 0, STAGES.length - 1);
      const highestUnlockedStage = clamp(
        Math.floor(safeNumber(parsed.highestUnlockedStage ?? stageIndex, stageIndex)),
        stageIndex,
        STAGES.length - 1,
      );

      const mergedTiers = createInitialToolTiers();
      if (parsed.toolTiers && typeof parsed.toolTiers === 'object') {
        for (const t of TOOLS) {
          const val = parsed.toolTiers[t.id];
          if (typeof val === 'number' && val >= 1 && val <= TOOL_TIERS.length) {
            mergedTiers[t.id] = Math.floor(val) as 1 | 2 | 3 | 4 | 5;
          }
        }
      }

      return new GameEngine({
        ...parsed,
        stageIndex,
        highestUnlockedStage,
        unlockedTools,
        unlockedVarieties,
        toolTiers: mergedTiers,
        totalRice: Math.max(0, safeNumber(parsed.totalRice ?? 0, 0)),
        lifetimeRice: Math.max(0, safeNumber(parsed.lifetimeRice ?? 0, 0)),
        stageRice: Math.max(0, safeNumber(parsed.stageRice ?? 0, 0)),
        activeHazard: null,
        shieldActive: false,
      });
    } catch {
      return new GameEngine();
    }
  }
}

export const SAVE_STORAGE_KEY = 'ten-sextillion-grains-save-v1';
