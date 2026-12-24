import { useCallback, useEffect, useRef, useState } from 'react';
import type { GoblinRoleId } from '../types/characters';
import type { TrapTypeId } from '../types/elements';
import type {
  BuyMultiplier,
  GameLayout,
  HudSnapshot,
  MusicPlayMode,
  OfflineEarningsReport,
  PersistentGameState,
  SimulationRuntime,
  SpellId,
} from '../types/game';
import type {
  ChestRelicUpgradeEntry,
  ChestRewardSummary,
  PrestigeUpgradeId,
  RelicId,
} from '../types/progression';
import {
  clearSavedGame,
  createDefaultState,
  estimateBaselineGps,
  loadGameState,
  saveGameState,
} from '../engine/storage';
import {
  beginWave,
  castDungeonSpell,
  collectCoin,
  createSimulationRuntime,
  resetAllSpellCooldowns,
  spawnGoldenCaravan,
  stepSimulation,
  strikeHeroManually,
} from '../engine/simulation';
import { getVaultMaxIntegrity } from '../progression/waves/waveSystem';
import {
  TAP_UPGRADE_CONFIG,
  VAULT_UPGRADE_CONFIG,
} from '../progression/vault/vaultUpgradeData';
import { dungeonAudio } from '../engine/audio';
import { dungeonMusic } from '../engine/musicPlayer';
import { cgHappytime } from '../engine/crazyGamesSdk';
import {
  FLOOR_BIOMES,
  createInitialFloor,
  getExcavationCost,
} from '../elements/floors/floorData';
import {
  TRAP_CATALOG,
  TRAP_SLOT_POSITIONS,
  getTrapBuildCost,
  getTrapUpgradeBaseCost,
} from '../elements/traps/trapData';
import {
  getTrapBestLevel,
  getUnlockedMasteryTiersInRange,
} from '../elements/traps/trapMastery';
import { planBlueprintApply } from '../elements/traps/trapBlueprints';
import {
  GOBLIN_ROLES,
  countFloorGoblins,
  getFloorGoblinBaseCost,
} from '../characters/goblins/goblinData';
import { rollBossChestReward } from '../elements/loot/chestLoot';
import { RELIC_LIST } from '../elements/loot/relicData';
import { CONTRACT_CATALOG } from '../progression/contracts/contractData';
import {
  countClaimableContracts,
  isContractClaimable,
} from '../progression/contracts/contractLogic';
import { PRESTIGE_UPGRADES } from '../progression/prestige/prestigeData';
import {
  applyPrestigeRebirth,
  computePendingPrestigeGems,
} from '../progression/prestige/prestigeLogic';
import { geometricSeriesCost, resolveBulkPurchase } from '../utils/math';
import { spawnBurstParticles, spawnFloatingText } from '../elements/vfx/particleSystem';

function cloneStateForHud(state: PersistentGameState): PersistentGameState {
  return {
    ...state,
    floors: state.floors.map((f) => ({
      ...f,
      trapSlots: f.trapSlots.map((s) => ({ ...s })),
      goblins: { ...f.goblins },
    })),
    prestigeUpgrades: { ...state.prestigeUpgrades },
    relics: { ...state.relics },
    trapMasteryBestLevels: { ...state.trapMasteryBestLevels },
    defeatedHeroCounts: { ...state.defeatedHeroCounts },
    defeatedBossCounts: { ...state.defeatedBossCounts },
    claimedContractIds: [...state.claimedContractIds],
    savedTrapBlueprint: state.savedTrapBlueprint ? [...state.savedTrapBlueprint] : null,
    settings: { ...state.settings },
  };
}

function buildSnapshot(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  offlineReport: OfflineEarningsReport | null,
  chestReward: ChestRewardSummary | null
): HudSnapshot {
  const activeBoss = runtime.activeBoss
    ? {
        name: runtime.activeBoss.name,
        title: runtime.activeBoss.bossTitle ?? 'Boss Hero',
        hp: Math.max(0, Math.ceil(runtime.activeBoss.hp)),
        maxHp: Math.ceil(runtime.activeBoss.maxHp),
        shieldHp: Math.max(0, Math.ceil(runtime.activeBoss.shieldHp ?? 0)),
        maxShieldHp: Math.ceil(runtime.activeBoss.maxShieldHp ?? 0),
        floorIndex: runtime.activeBoss.floorIndex,
      }
    : null;

  const gps =
    runtime.estimatedGps > 0.2 ? runtime.estimatedGps : estimateBaselineGps(state);

  return {
    state: cloneStateForHud(state),
    gps,
    activeHeroCount: runtime.heroes.length,
    activeBoss,
    waveStatus: {
      phase: runtime.wavePhase,
      spawnedRaiders: runtime.waveSpawnedCount,
      defeatedRaiders: runtime.waveDefeatedCount,
      totalRaiders: runtime.waveTotalRaiders,
      breachesThisWave: runtime.waveBreachesThisWave,
      bossSpawned: runtime.bossSpawnedForWave,
      intermissionRemaining: runtime.intermissionRemaining,
      lastWaveClear: runtime.lastWaveClear ? { ...runtime.lastWaveClear } : null,
      lastBreachKillerName: runtime.lastBreachKillerName,
    },
    spellCooldowns: { ...runtime.spellCooldowns },
    caravanNextIn: Math.max(0, Math.ceil(runtime.caravanTimer)),
    activeCaravanCount: runtime.heroes.filter((h) => h.isCaravan).length,
    unopenedChestCount: runtime.chests.length,
    pendingPrestigeGems: computePendingPrestigeGems(
      state.runGold,
      state.prestigeUpgrades.gilded_bosses ?? 0
    ),
    claimableContractCount: countClaimableContracts(state),
    offlineReport,
    chestReward,
  };
}

export function useGameEngine(isPlaying: boolean) {
  const initialLoaded = useRef<{
    state: PersistentGameState;
    offlineReport: OfflineEarningsReport | null;
  } | null>(null);

  if (!initialLoaded.current) {
    initialLoaded.current = loadGameState();
  }

  const stateRef = useRef<PersistentGameState>(initialLoaded.current.state);
  const runtimeRef = useRef<SimulationRuntime>(
    createSimulationRuntime(initialLoaded.current.state)
  );
  const offlineRef = useRef<OfflineEarningsReport | null>(
    initialLoaded.current.offlineReport
  );
  const chestRewardRef = useRef<ChestRewardSummary | null>(null);

  const [snapshot, setSnapshot] = useState<HudSnapshot>(() =>
    buildSnapshot(
      stateRef.current,
      runtimeRef.current,
      offlineRef.current,
      chestRewardRef.current
    )
  );

  const pushSnapshot = useCallback(() => {
    setSnapshot(
      buildSnapshot(
        stateRef.current,
        runtimeRef.current,
        offlineRef.current,
        chestRewardRef.current
      )
    );
  }, []);

  // Sync audio & music player settings on mount + stay synced when tracks auto-advance
  useEffect(() => {
    const s = stateRef.current.settings;
    dungeonAudio.setEnabled(s.soundEnabled);
    dungeonMusic.configure({
      enabled: s.musicEnabled,
      vocalsEnabled: s.vocalsEnabled,
      volume: s.musicVolume,
      trackId: s.musicTrackId,
      mode: s.musicMode,
    });
    const unsub = dungeonMusic.subscribe((mSnap) => {
      if (stateRef.current.settings.musicTrackId !== mSnap.trackId) {
        stateRef.current.settings.musicTrackId = mSnap.trackId;
        pushSnapshot();
      }
    });
    return unsub;
  }, [pushSnapshot]);

  // Main 60 FPS simulation tick + 10Hz HUD snapshot sync + procedural ambience & music lifecycle
  useEffect(() => {
    if (!isPlaying) {
      dungeonAudio.stopAmbience();
      dungeonMusic.setSessionActive(false);
      return;
    }

    dungeonAudio.startAmbience();
    dungeonMusic.setSessionActive(true);

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;
    let saveAccumulator = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      stepSimulation(dt, stateRef.current, runtimeRef.current);

      hudAccumulator += dt;
      if (hudAccumulator >= 0.1) {
        hudAccumulator = 0;
        const st = stateRef.current;
        const hasGoblins = st.floors.some((f) => countFloorGoblins(f.goblins) > 0);
        dungeonAudio.updateAmbienceContext({
          hasGoblins,
          frenzyActive: st.frenzyRemaining > 0,
        });
        pushSnapshot();
      }

      saveAccumulator += dt;
      if (saveAccumulator >= 5) {
        saveAccumulator = 0;
        saveGameState(stateRef.current);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const onPersist = () => saveGameState(stateRef.current);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        saveGameState(stateRef.current);
      }
    };
    window.addEventListener('beforeunload', onPersist);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('beforeunload', onPersist);
      document.removeEventListener('visibilitychange', onVisibility);
      dungeonAudio.stopAmbience();
      dungeonMusic.setSessionActive(false);
      saveGameState(stateRef.current);
    };
  }, [isPlaying, pushSnapshot]);

  // --- Player Actions ---

  const selectFloor = useCallback(
    (floorIndex: number) => {
      if (floorIndex < 0 || floorIndex >= stateRef.current.floors.length) return;
      stateRef.current.selectedFloorIndex = floorIndex;
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const buildTrap = useCallback(
    (floorIndex: number, slotIndex: number, trapId: TrapTypeId) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;
      const slot = floor.trapSlots[slotIndex];
      if (!slot) return;
      const def = TRAP_CATALOG[trapId];
      if (floorIndex < def.unlockFloorIndex && state.floors.length - 1 < def.unlockFloorIndex) {
        return;
      }

      const cost = getTrapBuildCost(def, floorIndex);
      if (state.gold < cost) return;

      state.gold -= cost;
      slot.trapId = trapId;
      slot.level = 1;
      state.trapsBuiltTotal += 1;
      state.trapMasteryBestLevels[trapId] = Math.max(
        state.trapMasteryBestLevels[trapId] ?? 0,
        slot.level
      );

      const key = `${floorIndex}-${slotIndex}`;
      delete runtimeRef.current.trapRuntimes[key];

      dungeonAudio.play('upgrade');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const upgradeTrap = useCallback(
    (floorIndex: number, slotIndex: number) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;
      const slot = floor.trapSlots[slotIndex];
      if (!slot || !slot.trapId) return;

      const trapId = slot.trapId;
      const def = TRAP_CATALOG[trapId];
      const baseCost = getTrapUpgradeBaseCost(def, floorIndex);
      const plan = resolveBulkPurchase(
        baseCost,
        def.costGrowth,
        slot.level,
        state.gold,
        state.settings.buyMultiplier
      );
      if (!plan.canAfford || plan.levelsToBuy <= 0) return;

      const prevBest = getTrapBestLevel(state, trapId);
      state.gold -= plan.totalCost;
      slot.level += plan.levelsToBuy;

      const nextBest = Math.max(prevBest, slot.level);
      state.trapMasteryBestLevels[trapId] = nextBest;
      const newlyUnlocked = getUnlockedMasteryTiersInRange(trapId, prevBest, nextBest);

      if (newlyUnlocked.length > 0) {
        const highestTier = newlyUnlocked[newlyUnlocked.length - 1];
        const runtime = runtimeRef.current;
        const slotX = TRAP_SLOT_POSITIONS[slotIndex] ?? 0.5;
        spawnBurstParticles(
          runtime.particles,
          floorIndex,
          slotX,
          28,
          '#F5C768',
          18,
          state.settings.reducedMotion
        );
        spawnFloatingText(
          runtime.floatingTexts,
          floorIndex,
          slotX,
          50,
          `MASTERY LV.${highestTier.level} · ${highestTier.title.toUpperCase()}!`,
          '#F5C768',
          1.22
        );
        dungeonAudio.play('chest_open');
      } else {
        dungeonAudio.play('upgrade');
      }

      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const removeTrap = useCallback(
    (floorIndex: number, slotIndex: number) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;
      const slot = floor.trapSlots[slotIndex];
      if (!slot || !slot.trapId) return;

      // Refund 40% of base build cost when dismantling to test synergies freely
      const refund = Math.round(getTrapBuildCost(TRAP_CATALOG[slot.trapId], floorIndex) * 0.4);
      state.gold += refund;
      slot.trapId = null;
      slot.level = 0;
      delete runtimeRef.current.trapRuntimes[`${floorIndex}-${slotIndex}`];
      dungeonAudio.play('coin');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const saveFloorBlueprint = useCallback(
    (floorIndex: number) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;
      const slots = floor.trapSlots.map((s) => s.trapId ?? null);
      if (slots.every((s) => s === null)) return;
      state.savedTrapBlueprint = slots;
      spawnFloatingText(
        runtimeRef.current.floatingTexts,
        floorIndex,
        0.5,
        46,
        'FLOOR BLUEPRINT SAVED!',
        '#F5C768',
        1.12
      );
      dungeonAudio.play('coin');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const applyTrapBlueprint = useCallback(
    (floorIndex: number, slots: (TrapTypeId | null)[]) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;
      const plan = planBlueprintApply(floor, slots, state.floors.length);
      if (plan.placements.length === 0) return;

      let builtCount = 0;
      for (const p of plan.placements) {
        if (state.gold < p.cost) continue;
        const slot = floor.trapSlots[p.slotIndex];
        if (!slot || slot.trapId) continue;
        state.gold -= p.cost;
        slot.trapId = p.trapId;
        slot.level = 1;
        state.trapsBuiltTotal += 1;
        state.trapMasteryBestLevels[p.trapId] = Math.max(
          state.trapMasteryBestLevels[p.trapId] ?? 0,
          1
        );
        delete runtimeRef.current.trapRuntimes[`${floorIndex}-${p.slotIndex}`];
        builtCount += 1;
      }

      if (builtCount > 0) {
        spawnBurstParticles(
          runtimeRef.current.particles,
          floorIndex,
          0.5,
          26,
          '#F5C768',
          14,
          state.settings.reducedMotion
        );
        spawnFloatingText(
          runtimeRef.current.floatingTexts,
          floorIndex,
          0.5,
          48,
          `BLUEPRINT APPLIED (${builtCount} TRAP${builtCount > 1 ? 'S' : ''})!`,
          '#F5C768',
          1.16
        );
        dungeonAudio.play('upgrade');
        saveGameState(state);
        pushSnapshot();
      }
    },
    [pushSnapshot]
  );

  const hireGoblin = useCallback(
    (floorIndex: number, role: GoblinRoleId) => {
      const state = stateRef.current;
      const floor = state.floors[floorIndex];
      if (!floor) return;

      const def = GOBLIN_ROLES[role];
      const baseCost = getFloorGoblinBaseCost(def, floorIndex);
      const currentLevel = floor.goblins[role];
      const plan = resolveBulkPurchase(
        baseCost,
        def.costGrowth,
        currentLevel,
        state.gold,
        state.settings.buyMultiplier
      );
      if (!plan.canAfford || plan.levelsToBuy <= 0) return;

      state.gold -= plan.totalCost;
      floor.goblins[role] += plan.levelsToBuy;

      dungeonAudio.play('upgrade');
      dungeonAudio.play('goblin_chatter');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const excavateNextFloor = useCallback(() => {
    const state = stateRef.current;
    const nextIndex = state.floors.length;
    if (nextIndex >= FLOOR_BIOMES.length) return;

    const cost = getExcavationCost(nextIndex, state.prestigeUpgrades.cheap_dynamite ?? 0);
    if (state.gold < cost) return;

    state.gold -= cost;
    state.floors.push(createInitialFloor(nextIndex, false));
    state.selectedFloorIndex = nextIndex;
    const newMax = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    state.vaultMaxIntegrity = newMax;
    state.vaultIntegrity = Math.min(newMax, state.vaultIntegrity + 3);
    runtimeRef.current.screenShake = 6;
    dungeonAudio.play('frenzy');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const upgradeVault = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const plan = resolveBulkPurchase(
      VAULT_UPGRADE_CONFIG.baseCost,
      VAULT_UPGRADE_CONFIG.costGrowth,
      state.vaultUpgradeLevel,
      state.gold,
      state.settings.buyMultiplier
    );
    if (!plan.canAfford || plan.levelsToBuy <= 0) return;

    const prevMax = state.vaultMaxIntegrity;
    state.gold -= plan.totalCost;
    state.vaultUpgradeLevel += plan.levelsToBuy;
    const nextMax = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    const hpGain = Math.max(0, nextMax - prevMax);
    state.vaultMaxIntegrity = nextMax;
    state.vaultIntegrity = Math.min(nextMax, state.vaultIntegrity + hpGain);

    spawnBurstParticles(
      runtime.particles,
      0,
      0.5,
      26,
      '#2EA06B',
      14,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      46,
      `VAULT LV.${state.vaultUpgradeLevel} (+${hpGain} HP)`,
      '#4ADE80',
      1.16
    );
    dungeonAudio.play('upgrade');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const upgradeTapPower = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const plan = resolveBulkPurchase(
      TAP_UPGRADE_CONFIG.baseCost,
      TAP_UPGRADE_CONFIG.costGrowth,
      state.tapUpgradeLevel,
      state.gold,
      state.settings.buyMultiplier
    );
    if (!plan.canAfford || plan.levelsToBuy <= 0) return;

    state.gold -= plan.totalCost;
    state.tapUpgradeLevel += plan.levelsToBuy;

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      26,
      '#F5C768',
      14,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      46,
      `TAP STRIKE LV.${state.tapUpgradeLevel}!`,
      '#F5C768',
      1.16
    );
    dungeonAudio.play('upgrade');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdVaultUpgrade = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    state.vaultUpgradeLevel += VAULT_UPGRADE_CONFIG.adBonusLevels;
    const nextMax = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    state.vaultMaxIntegrity = nextMax;
    state.vaultIntegrity = nextMax;

    spawnBurstParticles(
      runtime.particles,
      0,
      0.5,
      30,
      '#4ADE80',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      48,
      `AD BOOST: +${VAULT_UPGRADE_CONFIG.adBonusLevels} VAULT LV & FULL HP!`,
      '#4ADE80',
      1.26
    );
    dungeonAudio.play('chest_open');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdTapUpgrade = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    state.tapUpgradeLevel += TAP_UPGRADE_CONFIG.adBonusLevels;
    state.tapOverdriveRemaining = Math.max(
      state.tapOverdriveRemaining,
      TAP_UPGRADE_CONFIG.adOverdriveSeconds
    );

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      30,
      '#F5C768',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      48,
      `AD BOOST: +${TAP_UPGRADE_CONFIG.adBonusLevels} TAP LV & 2x OVERDRIVE!`,
      '#F5C768',
      1.26
    );
    dungeonAudio.play('frenzy');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdVaultTapCombo = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    state.vaultUpgradeLevel += 1;
    state.tapUpgradeLevel += 1;
    const nextMax = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    state.vaultMaxIntegrity = nextMax;
    state.vaultIntegrity = nextMax;
    state.tapOverdriveRemaining = Math.max(
      state.tapOverdriveRemaining,
      TAP_UPGRADE_CONFIG.adOverdriveSeconds
    );
    state.frenzyCharge = 100;

    spawnBurstParticles(
      runtime.particles,
      0,
      0.5,
      30,
      '#C084FC',
      24,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      50,
      'VAULT & TAP COMBO BOOST!',
      '#F5C768',
      1.3
    );
    dungeonAudio.play('frenzy');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const toggleAutoAdvanceWave = useCallback(() => {
    const state = stateRef.current;
    state.autoAdvanceWave = !state.autoAdvanceWave;
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const startNextWaveNow = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    if (runtime.wavePhase === 'INTERMISSION') {
      // Skip the countdown: Auto-Advance goes forward, Farm Mode repeats this wave
      const target = state.autoAdvanceWave ? state.waveNumber + 1 : state.waveNumber;
      beginWave(state, runtime, target, false);
    } else {
      // Mid-wave skipping is only allowed into waves already unlocked (no free progress)
      const target = state.waveNumber + 1;
      if (target > state.highestWaveReached) return;
      beginWave(state, runtime, target, true);
    }
    dungeonAudio.play('upgrade');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const selectWave = useCallback(
    (targetWave: number) => {
      const state = stateRef.current;
      const runtime = runtimeRef.current;
      const clamped = Math.max(1, Math.min(state.highestWaveReached, Math.floor(targetWave)));
      if (clamped === state.waveNumber) return;

      // Selecting an earlier wave defaults to Farm Mode so it doesn't auto-push back up immediately
      state.autoAdvanceWave = clamped >= state.highestWaveReached;
      if (state.vaultIntegrity <= 0) {
        state.vaultIntegrity = state.vaultMaxIntegrity;
      }
      beginWave(state, runtime, clamped, true);
      dungeonAudio.play('upgrade');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const retryCurrentWave = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    state.vaultIntegrity = state.vaultMaxIntegrity;
    beginWave(state, runtime, state.waveNumber, true);
    dungeonAudio.play('frenzy');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const retreatWave = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    state.vaultIntegrity = state.vaultMaxIntegrity;
    state.autoAdvanceWave = false;
    const saferWave = Math.max(1, state.waveNumber - 1);
    beginWave(state, runtime, saferWave, true);
    dungeonAudio.play('upgrade');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const activateFrenzy = useCallback(() => {
    const state = stateRef.current;
    if (state.frenzyCharge < 100 || state.frenzyRemaining > 0) return;
    state.frenzyCharge = 0;
    state.frenzyRemaining = 20;
    runtimeRef.current.screenShake = 7;
    dungeonAudio.play('frenzy');
    pushSnapshot();
  }, [pushSnapshot]);

  const castSpell = useCallback(
    (spellId: SpellId) => {
      const cast = castDungeonSpell(spellId, stateRef.current, runtimeRef.current);
      if (!cast) return;
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const claimAdResetSpells = useCallback(() => {
    resetAllSpellCooldowns(stateRef.current, runtimeRef.current);
    cgHappytime();
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdSummonCaravan = useCallback(() => {
    spawnGoldenCaravan(stateRef.current, runtimeRef.current, 2);
    cgHappytime();
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const activateAdFrenzyBoost = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const gps = Math.max(runtime.estimatedGps, estimateBaselineGps(state));
    const bonusGold = Math.max(150, Math.round(gps * 45));

    state.gold += bonusGold;
    state.runGold += bonusGold;
    state.lifetimeGold += bonusGold;
    state.frenzyCharge = 0;
    state.frenzyRemaining = Math.max(state.frenzyRemaining, 20);
    runtime.screenShake = 8;

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      30,
      '#F5C768',
      20,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      46,
      '2x FRENZY + GOLD!',
      '#F5C768',
      1.3
    );

    dungeonAudio.play('frenzy');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const tapHeroById = useCallback(
    (heroId: string) => {
      const hero = runtimeRef.current.heroes.find((h) => h.id === heroId);
      if (!hero) return;
      strikeHeroManually(hero, stateRef.current, runtimeRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const collectCoinById = useCallback(
    (coinId: string) => {
      const coin = runtimeRef.current.coins.find((c) => c.id === coinId);
      if (!coin || coin.collected) return;
      collectCoin(coin, stateRef.current, runtimeRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const openChestById = useCallback(
    (chestId: string) => {
      const runtime = runtimeRef.current;
      const state = stateRef.current;
      const idx = runtime.chests.findIndex((c) => c.id === chestId);
      if (idx === -1) return;

      const chest = runtime.chests[idx];
      runtime.chests.splice(idx, 1);

      const reward = rollBossChestReward(
        chest,
        state.relics,
        state.prestigeUpgrades.gilded_bosses ?? 0
      );

      state.gold += reward.goldAwarded;
      state.runGold += reward.goldAwarded;
      state.lifetimeGold += reward.goldAwarded;
      state.vaultGems += reward.gemsAwarded;
      state.totalGemsEarned += reward.gemsAwarded;
      if (reward.relicId) {
        state.relics[reward.relicId] = reward.relicNewRank;
      }

      spawnBurstParticles(
        runtime.particles,
        chest.floorIndex,
        chest.x,
        24,
        '#9B6BFF',
        18,
        state.settings.reducedMotion
      );
      spawnFloatingText(
        runtime.floatingTexts,
        chest.floorIndex,
        chest.x,
        42,
        `+${reward.gemsAwarded} GEMS`,
        '#C084FC',
        1.25
      );

      chestRewardRef.current = reward;
      dungeonAudio.play('chest_open');
      cgHappytime();
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const openFirstChest = useCallback(() => {
    const first = runtimeRef.current.chests[0];
    if (!first) return;
    openChestById(first.id);
  }, [openChestById]);

  const openAllChests = useCallback(() => {
    const runtime = runtimeRef.current;
    const state = stateRef.current;
    if (runtime.chests.length === 0) return;

    if (runtime.chests.length === 1) {
      openChestById(runtime.chests[0].id);
      return;
    }

    const chests = runtime.chests.splice(0, runtime.chests.length);
    let totalGold = 0;
    let totalGems = 0;
    let maxWave = 1;
    const relicGains: Partial<Record<RelicId, ChestRelicUpgradeEntry>> = {};

    for (const chest of chests) {
      const reward = rollBossChestReward(
        chest,
        state.relics,
        state.prestigeUpgrades.gilded_bosses ?? 0
      );
      totalGold += reward.goldAwarded;
      totalGems += reward.gemsAwarded;
      maxWave = Math.max(maxWave, chest.waveNumber);

      if (reward.relicId) {
        state.relics[reward.relicId] = reward.relicNewRank;
        const prev = relicGains[reward.relicId];
        relicGains[reward.relicId] = {
          relicId: reward.relicId,
          newRank: reward.relicNewRank,
          levelsGained: (prev?.levelsGained ?? 0) + 1,
        };
      }

      spawnBurstParticles(
        runtime.particles,
        chest.floorIndex,
        chest.x,
        24,
        '#9B6BFF',
        12,
        state.settings.reducedMotion
      );
      spawnFloatingText(
        runtime.floatingTexts,
        chest.floorIndex,
        chest.x,
        42,
        `+${reward.gemsAwarded} GEMS`,
        '#C084FC',
        1.15
      );
    }

    state.gold += totalGold;
    state.runGold += totalGold;
    state.lifetimeGold += totalGold;
    state.vaultGems += totalGems;
    state.totalGemsEarned += totalGems;

    const relicUpgrades = Object.values(relicGains).filter(
      (entry): entry is ChestRelicUpgradeEntry => Boolean(entry)
    );
    const primaryRelic = relicUpgrades[0] ?? null;

    chestRewardRef.current = {
      bossName: `${chests.length} Boss Chests`,
      waveNumber: maxWave,
      goldAwarded: totalGold,
      gemsAwarded: totalGems,
      relicId: primaryRelic ? primaryRelic.relicId : null,
      relicNewRank: primaryRelic ? primaryRelic.newRank : 0,
      chestCount: chests.length,
      relicUpgrades,
    };

    dungeonAudio.play('chest_open');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [openChestById, pushSnapshot]);

  const dismissChestReward = useCallback(() => {
    chestRewardRef.current = null;
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdDoubleChestReward = useCallback(() => {
    const reward = chestRewardRef.current;
    if (!reward) return;
    const state = stateRef.current;
    const runtime = runtimeRef.current;

    state.gold += reward.goldAwarded;
    state.runGold += reward.goldAwarded;
    state.lifetimeGold += reward.goldAwarded;
    state.vaultGems += reward.gemsAwarded;
    state.totalGemsEarned += reward.gemsAwarded;

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      30,
      '#C084FC',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      46,
      '2x CHEST BONUS!',
      '#F5C768',
      1.3
    );

    chestRewardRef.current = null;
    dungeonAudio.play('chest_open');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimContract = useCallback(
    (contractId: string) => {
      const state = stateRef.current;
      const def = CONTRACT_CATALOG.find((c) => c.id === contractId);
      if (!def || !isContractClaimable(state, def)) return;

      state.claimedContractIds.push(def.id);
      state.gold += def.rewardGold;
      state.runGold += def.rewardGold;
      state.lifetimeGold += def.rewardGold;
      if (def.rewardGems > 0) {
        state.vaultGems += def.rewardGems;
        state.totalGemsEarned += def.rewardGems;
      }

      dungeonAudio.play('chest_open');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const claimAllContracts = useCallback(() => {
    const state = stateRef.current;
    let claimedAny = false;

    for (const def of CONTRACT_CATALOG) {
      if (isContractClaimable(state, def)) {
        state.claimedContractIds.push(def.id);
        state.gold += def.rewardGold;
        state.runGold += def.rewardGold;
        state.lifetimeGold += def.rewardGold;
        if (def.rewardGems > 0) {
          state.vaultGems += def.rewardGems;
          state.totalGemsEarned += def.rewardGems;
        }
        claimedAny = true;
      }
    }

    if (claimedAny) {
      dungeonAudio.play('chest_open');
      saveGameState(state);
      pushSnapshot();
    }
  }, [pushSnapshot]);


  const setDungeonTheme = useCallback(
    (theme: 'torchlit' | 'magma' | 'frozen' | 'emerald') => {
      const state = stateRef.current;
      state.dungeonTheme = theme;
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const buyPrestigeUpgrade = useCallback(
    (upgradeId: PrestigeUpgradeId) => {
      const state = stateRef.current;
      const def = PRESTIGE_UPGRADES[upgradeId];
      const currentLevel = state.prestigeUpgrades[upgradeId] ?? 0;
      if (currentLevel >= def.maxLevel) return;

      const cost = geometricSeriesCost(def.baseGemCost, def.costGrowth, currentLevel, 1);
      if (state.vaultGems < cost) return;

      state.vaultGems -= cost;
      state.prestigeUpgrades[upgradeId] = currentLevel + 1;
      dungeonAudio.play('upgrade');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const triggerPrestigeRebirth = useCallback(
    (gemMultiplier = 1) => {
      const nextState = applyPrestigeRebirth(stateRef.current, gemMultiplier);
      if (nextState === stateRef.current) return;

      stateRef.current = nextState;
      runtimeRef.current = createSimulationRuntime(nextState);
      chestRewardRef.current = null;
      dungeonAudio.play('prestige');
      cgHappytime();
      saveGameState(nextState);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const claimAdSupplyDrop = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const gps = Math.max(runtime.estimatedGps, estimateBaselineGps(state));
    const bonusGold = Math.max(600, Math.round(gps * 120));
    const bonusGems = 3;

    state.gold += bonusGold;
    state.runGold += bonusGold;
    state.lifetimeGold += bonusGold;
    state.vaultGems += bonusGems;
    state.totalGemsEarned += bonusGems;

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      30,
      '#F5C768',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      46,
      'SUPPLY DROP +3 GEMS!',
      '#F5C768',
      1.3
    );

    dungeonAudio.play('chest_open');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdVaultRepair = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const maxHp = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    state.vaultMaxIntegrity = maxHp;
    state.vaultIntegrity = maxHp;

    spawnBurstParticles(
      runtime.particles,
      0,
      0.5,
      30,
      '#2EA06B',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      48,
      'VAULT FULLY REPAIRED!',
      '#4ADE80',
      1.3
    );

    dungeonAudio.play('frenzy');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const claimAdBonusGems = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const bonusGems = 5;

    state.vaultGems += bonusGems;
    state.totalGemsEarned += bonusGems;

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      30,
      '#C084FC',
      20,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      46,
      '+5 VAULT GEMS!',
      '#C084FC',
      1.3
    );

    dungeonAudio.play('chest_open');
    cgHappytime();
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const collectOfflineEarnings = useCallback(
    (multiplier = 1) => {
      const report = offlineRef.current;
      if (!report) return;
      const state = stateRef.current;
      const safeMultiplier = multiplier > 1 ? multiplier : 1;
      const payout = Math.round(report.goldEarned * safeMultiplier);
      state.gold += payout;
      state.runGold += payout;
      state.lifetimeGold += payout;
      offlineRef.current = null;
      dungeonAudio.play('chest_open');
      if (safeMultiplier > 1) {
        cgHappytime();
      }
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const toggleSound = useCallback(() => {
    const next = !stateRef.current.settings.soundEnabled;
    stateRef.current.settings.soundEnabled = next;
    dungeonAudio.setEnabled(next);
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const toggleMusic = useCallback(() => {
    const next = !stateRef.current.settings.musicEnabled;
    stateRef.current.settings.musicEnabled = next;
    if (next) {
      dungeonMusic.play();
    } else {
      dungeonMusic.pause();
    }
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const toggleVocals = useCallback(() => {
    const next = !stateRef.current.settings.vocalsEnabled;
    stateRef.current.settings.vocalsEnabled = next;
    dungeonMusic.setVocalsEnabled(next);
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const selectMusicTrack = useCallback(
    (trackId: string) => {
      const resolvedId = dungeonMusic.selectTrack(trackId, true);
      stateRef.current.settings.musicTrackId = resolvedId;
      stateRef.current.settings.musicEnabled = true;
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const nextMusicTrack = useCallback(() => {
    const nextId = dungeonMusic.nextTrack(true);
    stateRef.current.settings.musicTrackId = nextId;
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const prevMusicTrack = useCallback(() => {
    const prevId = dungeonMusic.prevTrack();
    stateRef.current.settings.musicTrackId = prevId;
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const setMusicVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      stateRef.current.settings.musicVolume = clamped;
      dungeonMusic.setVolume(clamped);
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const setMusicMode = useCallback(
    (mode: MusicPlayMode) => {
      stateRef.current.settings.musicMode = mode;
      dungeonMusic.setMode(mode);
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const toggleSimSpeed = useCallback(() => {
    stateRef.current.settings.simSpeed = stateRef.current.settings.simSpeed === 1 ? 2 : 1;
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const setBuyMultiplier = useCallback(
    (mode: BuyMultiplier) => {
      stateRef.current.settings.buyMultiplier = mode;
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const toggleReducedMotion = useCallback(() => {
    stateRef.current.settings.reducedMotion = !stateRef.current.settings.reducedMotion;
    saveGameState(stateRef.current);
    pushSnapshot();
  }, [pushSnapshot]);

  const setLayout = useCallback(
    (layout: GameLayout) => {
      stateRef.current.settings.layout = layout;
      saveGameState(stateRef.current);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const saveNow = useCallback(() => {
    saveGameState(stateRef.current);
    dungeonAudio.play('coin');
  }, []);

  const resetSave = useCallback(() => {
    clearSavedGame();
    const fresh = createDefaultState();
    stateRef.current = fresh;
    runtimeRef.current = createSimulationRuntime(fresh);
    offlineRef.current = null;
    chestRewardRef.current = null;
    dungeonAudio.setEnabled(fresh.settings.soundEnabled);
    saveGameState(fresh);
    pushSnapshot();
  }, [pushSnapshot]);

  const grantTestBoost = useCallback(() => {
    const state = stateRef.current;
    const bonusGold = 1_000_000_000_000_000;
    const bonusGems = 50_000;
    state.gold += bonusGold;
    state.runGold += bonusGold;
    state.lifetimeGold += bonusGold;
    state.vaultGems += bonusGems;
    state.totalGemsEarned += bonusGems;
    state.frenzyCharge = 100;
    state.vaultIntegrity = state.vaultMaxIntegrity;

    for (const c of CONTRACT_CATALOG) {
      if (!state.claimedContractIds.includes(c.id)) {
        state.claimedContractIds.push(c.id);
      }
    }

    dungeonAudio.play('chest_open');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const unlockAllForTesting = useCallback(() => {
    const state = stateRef.current;
    while (state.floors.length < FLOOR_BIOMES.length) {
      state.floors.push(createInitialFloor(state.floors.length, false));
    }
    state.highestWaveReached = Math.max(state.highestWaveReached, 25);
    const newMax = getVaultMaxIntegrity(
      state.floors.length,
      state.highestWaveReached,
      state.vaultUpgradeLevel
    );
    state.vaultMaxIntegrity = newMax;
    state.vaultIntegrity = newMax;

    const bonusGold = 1_000_000_000_000_000;
    const bonusGems = 50_000;
    state.gold += bonusGold;
    state.runGold += bonusGold;
    state.lifetimeGold += bonusGold;
    state.vaultGems += bonusGems;
    state.totalGemsEarned += bonusGems;
    state.frenzyCharge = 100;

    for (const relic of RELIC_LIST) {
      state.relics[relic.id] = (state.relics[relic.id] ?? 0) + 2;
    }

    runtimeRef.current.screenShake = 6;
    dungeonAudio.play('frenzy');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  const skipTestWaves = useCallback(
    (delta: number) => {
      const state = stateRef.current;
      const runtime = runtimeRef.current;
      const targetWave = Math.max(1, state.waveNumber + delta);
      state.highestWaveReached = Math.max(state.highestWaveReached, targetWave);
      state.vaultIntegrity = state.vaultMaxIntegrity;
      beginWave(state, runtime, targetWave, true);
      dungeonAudio.play('upgrade');
      saveGameState(state);
      pushSnapshot();
    },
    [pushSnapshot]
  );

  const spawnTestBossChest = useCallback(() => {
    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    runtime.chests.push({
      id: `test-chest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      floorIndex: floorIdx,
      x: 0.35 + Math.random() * 0.3,
      bossName: 'Vault Audit Champion',
      waveNumber: state.waveNumber,
      goldBonus: 250_000,
      gemBonus: 150,
      age: 0,
    });
    state.frenzyCharge = 100;
    dungeonAudio.play('chest_open');
    saveGameState(state);
    pushSnapshot();
  }, [pushSnapshot]);

  return {
    snapshot,
    stateRef,
    runtimeRef,
    actions: {
      selectFloor,
      buildTrap,
      upgradeTrap,
      removeTrap,
      saveFloorBlueprint,
      applyTrapBlueprint,
      hireGoblin,
      excavateNextFloor,
      upgradeVault,
      upgradeTapPower,
      claimAdVaultUpgrade,
      claimAdTapUpgrade,
      claimAdVaultTapCombo,
      toggleAutoAdvanceWave,
      startNextWaveNow,
      selectWave,
      retryCurrentWave,
      retreatWave,
      activateFrenzy,
      activateAdFrenzyBoost,
      castSpell,
      claimAdResetSpells,
      claimAdSummonCaravan,
      claimAdSupplyDrop,
      claimAdVaultRepair,
      claimAdBonusGems,
      tapHeroById,
      collectCoinById,
      openChestById,
      openFirstChest,
      openAllChests,
      dismissChestReward,
      claimAdDoubleChestReward,
      claimContract,
      claimAllContracts,
      setDungeonTheme,
      buyPrestigeUpgrade,
      triggerPrestigeRebirth,
      collectOfflineEarnings,
      toggleSound,
      toggleMusic,
      toggleVocals,
      selectMusicTrack,
      nextMusicTrack,
      prevMusicTrack,
      setMusicVolume,
      setMusicMode,
      toggleSimSpeed,
      setBuyMultiplier,
      toggleReducedMotion,
      setLayout,
      saveNow,
      resetSave,
      grantTestBoost,
      unlockAllForTesting,
      skipTestWaves,
      spawnTestBossChest,
    },
  };
}
