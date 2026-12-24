import type { ActiveHero, BossAbilityType } from '../types/characters';
import type { PersistentGameState, SimulationRuntime, SpellId } from '../types/game';
import {
  createInitialSpellCooldowns,
  GOLD_RUSH_DURATION_SEC,
  SPELL_CATALOG,
  SPELL_ORDER,
} from '../progression/spells/spellData';
import {
  computeHeroArmor,
  computeHeroBaseGold,
  computeHeroHp,
  computeHeroSpeed,
  pickHeroArchetype,
} from '../characters/heroes/heroData';
import {
  computeBossArmor,
  computeBossGold,
  computeBossHp,
  computeBossSpeed,
} from '../characters/heroes/bossData';
import {
  getVaultMaxIntegrity,
  getWaveBlueprint,
  type WaveBlueprint,
} from '../progression/waves/waveSystem';
import {
  getBaseTapDamageForLevel,
  getTapCritChance,
  getVaultBreachShield,
} from '../progression/vault/vaultUpgradeData';
import { saveGameState } from './storage';
import {
  getAlchemistStatusDurationMult,
  getFloorGoldMultiplier,
  getFloorReloadMultiplier,
  getFloorTrapDamageMultiplier,
  getHaulerSalvageEfficiency,
  getMechanicCritBonus,
} from '../characters/goblins/goblinData';
import { syncGoblinVisuals, updateGoblinWorkers } from '../characters/goblins/goblinAi';
import {
  computeTrapCooldown,
  computeTrapDamage,
  TRAP_CATALOG,
  TRAP_SLOT_POSITIONS,
} from '../elements/traps/trapData';
import { hasFloorSynergy } from '../elements/traps/synergyRules';
import {
  FLOOR_BIOMES,
  getBiomeArmorShred,
  getBiomeCritBonus,
  getBiomeEffectiveGoldMultiplier,
  getBiomeHeroSpeedMultiplier,
  getBiomeReloadMultiplier,
  getBiomeTrapDamageMultiplier,
} from '../elements/floors/floorData';
import {
  spawnBurstParticles,
  spawnFloatingText,
  updateVfx,
} from '../elements/vfx/particleSystem';
import { computeGlobalMultipliers } from '../progression/prestige/prestigeLogic';
import { dungeonAudio } from './audio';
import { formatCurrency, formatGold, formatNumber, getCoinTier } from '../utils/format';

let entityCounter = 1;
function nextId(prefix: string): string {
  entityCounter += 1;
  return `${prefix}_${entityCounter}`;
}

export function createSimulationRuntime(state: PersistentGameState): SimulationRuntime {
  const blueprint = getWaveBlueprint(state.waveNumber, state.floors.length);
  return {
    heroes: [],
    fallenHeroes: [],
    goblinVisuals: syncGoblinVisuals(state.floors, []),
    trapRuntimes: {},
    coins: [],
    chests: [],
    particles: [],
    floatingTexts: [],
    spawnTimer: 0.45,
    screenShake: 0,
    elapsedTime: 0,
    recentGoldHistory: [],
    estimatedGps: 0,
    activeBoss: null,
    wavePhase: 'ACTIVE',
    waveSpawnedCount: 0,
    waveDefeatedCount: 0,
    waveTotalRaiders: blueprint.raiderCount,
    waveBreachesThisWave: 0,
    bossSpawnedForWave: false,
    intermissionRemaining: 0,
    lastWaveClear: null,
    lastBreachKillerName: null,
    spellCooldowns: createInitialSpellCooldowns(),
    caravanTimer: 55,
  };
}

/**
 * Starts (or restarts) a specific wave cleanly with fresh squad counters and modifier announcement.
 */
export function beginWave(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  targetWave: number,
  clearActiveHeroes = true
): void {
  const nextWave = Math.max(1, Math.floor(targetWave));
  state.waveNumber = nextWave;
  state.highestWaveReached = Math.max(state.highestWaveReached, nextWave);

  const prevMaxIntegrity = state.vaultMaxIntegrity;
  const maxIntegrity = getVaultMaxIntegrity(
    state.floors.length,
    state.highestWaveReached,
    state.vaultUpgradeLevel
  );
  state.vaultMaxIntegrity = maxIntegrity;
  if (state.vaultIntegrity <= 0) {
    state.vaultIntegrity = maxIntegrity;
  } else if (maxIntegrity > prevMaxIntegrity) {
    state.vaultIntegrity = Math.min(
      maxIntegrity,
      state.vaultIntegrity + (maxIntegrity - prevMaxIntegrity)
    );
  }

  const blueprint = getWaveBlueprint(nextWave, state.floors.length);
  state.heroesUntilBoss = blueprint.raiderCount;

  if (clearActiveHeroes) {
    runtime.heroes = [];
    runtime.activeBoss = null;
  }

  runtime.wavePhase = 'ACTIVE';
  runtime.waveSpawnedCount = 0;
  runtime.waveDefeatedCount = 0;
  runtime.waveTotalRaiders = blueprint.raiderCount;
  runtime.waveBreachesThisWave = 0;
  runtime.bossSpawnedForWave = false;
  runtime.intermissionRemaining = 0;
  runtime.spawnTimer = 0.45;
  runtime.lastBreachKillerName = null;

  const hpMultLabel =
    blueprint.hpMultiplier >= 100
      ? formatNumber(blueprint.hpMultiplier)
      : blueprint.hpMultiplier >= 10
        ? blueprint.hpMultiplier.toFixed(1)
        : blueprint.hpMultiplier.toFixed(2);

  spawnFloatingText(
    runtime.floatingTexts,
    0,
    0.5,
    56,
    `WAVE ${blueprint.waveNumber} · ${blueprint.modifier.shortLabel.toUpperCase()} (${hpMultLabel}x HP)`,
    blueprint.isMilestoneWave ? '#F87171' : '#FDE047',
    1.28
  );
}

export function getDefenseStreakBonus(streak: number): number {
  return Math.min(0.5, Math.floor(Math.max(0, streak) / 5) * 0.05);
}

export function computeTapPower(
  state: PersistentGameState,
  overrideTapLevel?: number
): number {
  const mults = computeGlobalMultipliers(state);
  const level = overrideTapLevel ?? state.tapUpgradeLevel ?? 0;
  const base = getBaseTapDamageForLevel(level);
  const overdriveMult = state.tapOverdriveRemaining > 0 ? 2 : 1;
  return Math.max(5, Math.round(base * mults.tapMultiplier * overdriveMult));
}

export function stepSimulation(
  dtRaw: number,
  state: PersistentGameState,
  runtime: SimulationRuntime
): void {
  const dt = Math.min(0.08, dtRaw) * state.settings.simSpeed;
  runtime.elapsedTime += dt;
  if (!runtime.fallenHeroes) runtime.fallenHeroes = [];
  const mults = computeGlobalMultipliers(state);
  const frenzyActive = state.frenzyRemaining > 0;
  const blueprint = getWaveBlueprint(state.waveNumber, state.floors.length);

  // Sync max Vault Integrity with highest wave reached & manual Vault Fortification level
  const expectedMaxIntegrity = getVaultMaxIntegrity(
    state.floors.length,
    state.highestWaveReached,
    state.vaultUpgradeLevel
  );
  if (state.vaultMaxIntegrity !== expectedMaxIntegrity) {
    const delta = expectedMaxIntegrity - state.vaultMaxIntegrity;
    state.vaultMaxIntegrity = expectedMaxIntegrity;
    state.vaultIntegrity =
      delta > 0
        ? Math.min(expectedMaxIntegrity, state.vaultIntegrity + delta)
        : Math.min(expectedMaxIntegrity, state.vaultIntegrity);
  }

  if (state.frenzyRemaining > 0) {
    state.frenzyRemaining = Math.max(0, state.frenzyRemaining - dtRaw);
  }
  if (state.tapOverdriveRemaining > 0) {
    state.tapOverdriveRemaining = Math.max(0, state.tapOverdriveRemaining - dtRaw);
  }
  if (state.goldRushRemaining > 0) {
    state.goldRushRemaining = Math.max(0, state.goldRushRemaining - dtRaw);
  }
  for (const spellId of SPELL_ORDER) {
    if (runtime.spellCooldowns[spellId] > 0) {
      runtime.spellCooldowns[spellId] = Math.max(0, runtime.spellCooldowns[spellId] - dtRaw);
    }
  }
  if (runtime.screenShake > 0) {
    runtime.screenShake = Math.max(0, runtime.screenShake - dtRaw * 28);
  }

  // Periodic Golden Caravan bonus event during active combat
  if (runtime.wavePhase !== 'INTERMISSION') {
    runtime.caravanTimer -= dtRaw;
    if (runtime.caravanTimer <= 0) {
      runtime.caravanTimer = 75;
      spawnGoldenCaravan(state, runtime, 1);
    }
  }

  // Keep goblin worker sprites synced with hired roles
  runtime.goblinVisuals = syncGoblinVisuals(state.floors, runtime.goblinVisuals);


  // 1. Structured Wave Spawning & Phase Lifecycle (ACTIVE -> BOSS -> INTERMISSION -> NEXT WAVE)
  if (runtime.wavePhase === 'INTERMISSION') {
    runtime.intermissionRemaining = Math.max(0, runtime.intermissionRemaining - dtRaw);
    if (runtime.intermissionRemaining <= 0) {
      // Farm Mode repeats the current wave; Auto-Advance pushes to the next one
      const nextWave = state.autoAdvanceWave ? state.waveNumber + 1 : state.waveNumber;
      beginWave(state, runtime, nextWave, false);
    }
  } else if (runtime.wavePhase === 'ACTIVE') {
    runtime.waveTotalRaiders = blueprint.raiderCount;
    state.heroesUntilBoss = Math.max(0, runtime.waveTotalRaiders - runtime.waveDefeatedCount);

    runtime.spawnTimer -= dt;
    const maxConcurrent = Math.min(36, 4 + state.floors.length * 2);
    if (
      runtime.waveSpawnedCount < runtime.waveTotalRaiders &&
      runtime.spawnTimer <= 0 &&
      runtime.heroes.length < maxConcurrent
    ) {
      spawnStandardHero(state, runtime, blueprint);
      runtime.waveSpawnedCount += 1;
      runtime.spawnTimer = frenzyActive ? blueprint.spawnInterval * 0.72 : blueprint.spawnInterval;
    }

    // Once all wave raiders have spawned and at most 2 remain standing, summon the Wave Boss!
    if (
      runtime.waveSpawnedCount >= runtime.waveTotalRaiders &&
      runtime.heroes.filter((h) => !h.isBoss && !h.isCaravan).length <= 2
    ) {
      runtime.wavePhase = 'BOSS';
      runtime.bossSpawnedForWave = true;
      state.heroesUntilBoss = 0;
      spawnBossHero(state, runtime, blueprint);
    }
  } else if (runtime.wavePhase === 'BOSS') {
    state.heroesUntilBoss = 0;
    if (!runtime.bossSpawnedForWave) {
      runtime.bossSpawnedForWave = true;
      spawnBossHero(state, runtime, blueprint);
    } else if (runtime.heroes.filter((h) => !h.isCaravan).length === 0) {
      completeCurrentWave(state, runtime, mults.goldMultiplier);
    }
  }

  // 2. Update heroes movement, status effects, & Cleric heals
  for (let i = runtime.heroes.length - 1; i >= 0; i--) {
    const hero = runtime.heroes[i];
    if (hero.hitFlash > 0) hero.hitFlash = Math.max(0, hero.hitFlash - dt * 5);
    if (hero.chillTimer > 0) hero.chillTimer = Math.max(0, hero.chillTimer - dt);
    if (hero.shredTimer > 0) hero.shredTimer = Math.max(0, hero.shredTimer - dt);
    if (hero.stunTimer > 0) hero.stunTimer = Math.max(0, hero.stunTimer - dt);

    // Burn DoT tick
    if (hero.burnTimer > 0) {
      hero.burnTimer = Math.max(0, hero.burnTimer - dt);
      applyDamageToHero(hero, hero.burnDps * dt, state, runtime);
      if (Math.random() < dt * 4) {
        spawnBurstParticles(
          runtime.particles,
          hero.floorIndex,
          hero.x,
          18,
          '#FB923C',
          1,
          state.settings.reducedMotion
        );
      }
    }

    // Golden Caravan shimmering trail
    if (hero.isCaravan && Math.random() < dt * 7) {
      spawnBurstParticles(
        runtime.particles,
        hero.floorIndex,
        hero.x,
        20,
        '#FDE047',
        1,
        state.settings.reducedMotion
      );
    }

    // Boss special ability wind-up telegraph & execution
    if (hero.isBoss) {
      if (hero.bossSurgeTimer && hero.bossSurgeTimer > 0) {
        hero.bossSurgeTimer = Math.max(0, hero.bossSurgeTimer - dt);
        if (Math.random() < dt * 10) {
          spawnBurstParticles(
            runtime.particles,
            hero.floorIndex,
            hero.x,
            20,
            '#F97316',
            1,
            state.settings.reducedMotion
          );
        }
      }
      if (hero.dropY === 0 && hero.stunTimer <= 0) {
        if (hero.bossTelegraphTimer && hero.bossTelegraphTimer > 0 && hero.bossTelegraphType) {
          hero.bossTelegraphTimer = Math.max(0, hero.bossTelegraphTimer - dt);
          if (hero.bossTelegraphTimer === 0) {
            executeBossAbility(hero, hero.bossTelegraphType, state, runtime, blueprint);
            hero.bossTelegraphType = null;
            hero.bossAbilityCooldown = 9.5;
          }
        } else {
          const nextCd = (hero.bossAbilityCooldown ?? 5.5) - dt;
          if (nextCd <= 0) {
            const ability = pickBossAbility(hero);
            hero.bossTelegraphType = ability;
            hero.bossTelegraphTimer = 1.6;
            const warningLabel =
              ability === 'aegis_shield'
                ? 'CASTING AEGIS!'
                : ability === 'vanguard_summon'
                  ? 'SUMMONING ESCORTS!'
                  : 'CHARGING SURGE!';
            const warningColor =
              ability === 'aegis_shield'
                ? '#FDE047'
                : ability === 'vanguard_summon'
                  ? '#C084FC'
                  : '#FB7185';
            spawnFloatingText(
              runtime.floatingTexts,
              hero.floorIndex,
              hero.x,
              64,
              warningLabel,
              warningColor,
              1.12
            );
          } else {
            hero.bossAbilityCooldown = nextCd;
          }
        }
      }
    }

    // Cleric healing pulse (12% max HP every 3.0s)
    if (hero.archetypeId === 'cleric' && !hero.isBoss) {
      hero.healCooldown -= dt;
      if (hero.healCooldown <= 0) {
        hero.healCooldown = 3.0;
        for (const ally of runtime.heroes) {
          if (ally.floorIndex === hero.floorIndex && Math.abs(ally.x - hero.x) < 0.2) {
            const heal = ally.maxHp * 0.12;
            ally.hp = Math.min(ally.maxHp, ally.hp + heal);
          }
        }
        spawnFloatingText(
          runtime.floatingTexts,
          hero.floorIndex,
          hero.x,
          38,
          '+HEAL',
          '#FDE68A',
          0.85
        );
      }
    }

    if (hero.hp <= 0) {
      handleHeroDefeated(
        hero,
        state,
        runtime,
        mults.goldMultiplier,
        mults.goblinUnionMultiplier,
        mults.frenzyChargeMultiplier
      );
      runtime.heroes.splice(i, 1);
      continue;
    }

    // Descend from the top Surface Gate (or floor stairwell) before marching horizontally
    if (hero.dropY > 0) {
      const dropSpeed = hero.isBoss ? 145 : 195;
      hero.dropY = Math.max(0, hero.dropY - dropSpeed * dt);
      hero.walkPhase += dt * 4.2;
      if (hero.dropY === 0) {
        spawnBurstParticles(
          runtime.particles,
          hero.floorIndex,
          hero.x,
          4,
          hero.isBoss ? '#F5C768' : '#A89F91',
          hero.isBoss ? 10 : 4,
          state.settings.reducedMotion
        );
        if (hero.isBoss) {
          runtime.screenShake = Math.max(runtime.screenShake, 4.5);
        }
      }
      continue;
    }

    // Walk along corridor unless briefly stunned; apply biome terrain slow, boss enrage, telegraph slow & Warlord Surge
    const heroBiome = FLOOR_BIOMES[hero.floorIndex] ?? FLOOR_BIOMES[0];
    const biomeSpeedMult = getBiomeHeroSpeedMultiplier(heroBiome);
    const slowMult = hero.chillTimer > 0 ? 0.62 : 1;
    const stunMult = hero.stunTimer > 0 ? 0.15 : 1;
    const telegraphMult = hero.bossTelegraphTimer && hero.bossTelegraphTimer > 0 ? 0.35 : 1;
    const surgeMult = hero.bossSurgeTimer && hero.bossSurgeTimer > 0 ? 1.45 : 1;
    const enrageMult = hero.isBoss && hero.hp < hero.maxHp * 0.35 ? 1.18 : 1;
    const effectiveSpeed =
      hero.speed * biomeSpeedMult * slowMult * stunMult * telegraphMult * surgeMult * enrageMult;
    hero.x += hero.direction * effectiveSpeed * dt;
    hero.walkPhase +=
      dt * (hero.isBoss ? 5.6 : 8.8) * biomeSpeedMult * slowMult * surgeMult * enrageMult;

    // Descend stairs when reaching corridor end, or breach the vault at the bottom floor
    if (hero.direction === 1 && hero.x >= 0.94) {
      if (hero.floorIndex + 1 < state.floors.length) {
        hero.floorIndex += 1;
        hero.direction = -1;
        hero.x = 0.93;
        hero.dropY = 64;
      } else {
        runtime.heroes.splice(i, 1);
        if (handleVaultBreach(hero, state, runtime)) break;
      }
    } else if (hero.direction === -1 && hero.x <= 0.06) {
      if (hero.floorIndex + 1 < state.floors.length) {
        hero.floorIndex += 1;
        hero.direction = 1;
        hero.x = 0.07;
        hero.dropY = 64;
      } else {
        runtime.heroes.splice(i, 1);
        if (handleVaultBreach(hero, state, runtime)) break;
      }
    }
  }

  // 3. Update & fire traps on every floor (incorporating unique Biome Traits)
  for (const floor of state.floors) {
    const biome = FLOOR_BIOMES[floor.depthIndex] ?? FLOOR_BIOMES[0];
    const biomeReloadMult = getBiomeReloadMultiplier(biome);
    const biomeCritBonus = getBiomeCritBonus(biome);
    const biomeArmorShred = getBiomeArmorShred(biome);
    const floorReloadMult =
      getFloorReloadMultiplier(floor.goblins, mults.goblinUnionMultiplier) * biomeReloadMult;
    const floorTrapDmgMult = getFloorTrapDamageMultiplier(
      floor.goblins,
      mults.goblinUnionMultiplier
    );
    const alchStatusMult = getAlchemistStatusDurationMult(
      floor.goblins.alchemist ?? 0,
      mults.goblinUnionMultiplier
    );
    const mechCrit = getMechanicCritBonus(floor.goblins.mechanic, mults.goblinUnionMultiplier);
    const hasShatter = hasFloorSynergy(floor, 'shatter');
    const hasOvercharge = hasFloorSynergy(floor, 'overcharge');
    const hasShred = hasFloorSynergy(floor, 'armor_shred');

    for (const slot of floor.trapSlots) {
      if (!slot.trapId) continue;
      const key = `${floor.depthIndex}-${slot.slotIndex}`;
      const def = TRAP_CATALOG[slot.trapId];
      const maxCd = computeTrapCooldown(
        def,
        slot.level,
        floorReloadMult,
        mults.relicCooldownMultiplier,
        frenzyActive
      );

      let tr = runtime.trapRuntimes[key];
      if (!tr) {
        tr = {
          cooldownRemaining: 0.2,
          maxCooldown: maxCd,
          fireAnim: 0,
          totalDamageDealt: 0,
        };
        runtime.trapRuntimes[key] = tr;
      }
      tr.maxCooldown = maxCd;
      const animDecay =
        def.id === 'sawblade'
          ? 4.8
          : def.id === 'spike_pit'
            ? 4.2
            : def.id === 'lightning_coil'
              ? 3.6
              : def.id === 'boulder_chute'
                ? 1.9
                : 2.3;
      if (tr.fireAnim > 0) tr.fireAnim = Math.max(0, tr.fireAnim - dt * animDecay);
      if (tr.cooldownRemaining > 0) {
        tr.cooldownRemaining = Math.max(0, tr.cooldownRemaining - dt);
        continue;
      }

      const slotX = TRAP_SLOT_POSITIONS[slot.slotIndex];
      const targets = runtime.heroes.filter(
        (h) =>
          h.hp > 0 &&
          h.dropY <= 8 &&
          h.floorIndex === floor.depthIndex &&
          Math.abs(h.x - slotX) <= def.range
      );

      if (targets.length === 0) continue;

      let hitList: ActiveHero[];
      if (def.aoe) {
        hitList = targets;
      } else if (def.id === 'lightning_coil') {
        // Smart-target highest armor invader (or boss) in range so armor pierce shines
        const bestTarget = targets.reduce((best, cur) =>
          cur.armor > best.armor || (cur.armor === best.armor && cur.hp > best.hp) ? cur : best
        );
        hitList = [bestTarget];
      } else {
        hitList = [targets[0]];
      }

      const biomeDmgMult = getBiomeTrapDamageMultiplier(biome, def.damageType);
      const rawDamage = computeTrapDamage(
        def,
        slot.level,
        floor.depthIndex,
        mults.damageMultiplier * floorTrapDmgMult * biomeDmgMult
      );
      const isCrit =
        Math.random() < Math.min(0.9, 0.06 + mechCrit + biomeCritBonus + mults.masteryCritBonus);
      const effectiveStatusMult = alchStatusMult * mults.statusDurationMultiplier;

      for (const target of hitList) {
        let dmg = rawDamage * (isCrit ? 1.5 : 1);
        let synergyLabel: string | null = null;

        // Armor reduction (lightning bypasses armor completely; biome shred & sawblade shred reduce armor)
        if (def.damageType !== 'lightning') {
          const totalShred = (target.shredTimer > 0 ? 0.3 : 0) + biomeArmorShred;
          const effArmor = Math.max(0, target.armor - totalShred);
          dmg *= 1 - effArmor;
        }

        // Apply trap-specific status & synergy checks (extended by Goblin Alchemists & Frost Mastery)
        if (def.id === 'frost_rune') {
          target.chillTimer = Math.max(target.chillTimer, 3.4 * effectiveStatusMult);
        } else if (def.id === 'flame_brazier') {
          target.burnTimer = Math.max(target.burnTimer, 3.5 * effectiveStatusMult);
          target.burnDps = Math.max(target.burnDps, rawDamage * 0.25);
        } else if (def.id === 'boulder_chute') {
          target.stunTimer = Math.max(target.stunTimer, 0.45 * mults.statusDurationMultiplier);
        } else if (def.id === 'sawblade' && hasShred) {
          target.shredTimer = Math.max(target.shredTimer, 4.0 * effectiveStatusMult);
          state.synergiesTriggered += 1;
          synergyLabel = 'SHRED!';
        }

        // Shatter Combo: chilled + spike_pit or boulder_chute
        if (
          hasShatter &&
          target.chillTimer > 0 &&
          (def.id === 'spike_pit' || def.id === 'boulder_chute')
        ) {
          dmg *= 1 + 0.35 * mults.synergyPowerMultiplier;
          state.synergiesTriggered += 1;
          synergyLabel = 'SHATTER!';
        }

        // Overcharge Inferno: burning + lightning_coil
        if (hasOvercharge && target.burnTimer > 0 && def.id === 'lightning_coil') {
          const blast = dmg * 0.42 * mults.synergyPowerMultiplier;
          for (const nearby of runtime.heroes) {
            if (nearby.floorIndex === floor.depthIndex && Math.abs(nearby.x - target.x) < 0.22) {
              applyDamageToHero(nearby, blast, state, runtime);
              nearby.hitFlash = 0.6;
            }
          }
          state.synergiesTriggered += 1;
          synergyLabel = 'OVERCHARGE!';
          spawnBurstParticles(
            runtime.particles,
            floor.depthIndex,
            target.x,
            22,
            '#C084FC',
            9,
            state.settings.reducedMotion
          );
        }

        const finalDmg = Math.max(1, Math.round(dmg));
        applyDamageToHero(target, finalDmg, state, runtime);
        target.hitFlash = 0.7;
        tr.totalDamageDealt += finalDmg;

        spawnFloatingText(
          runtime.floatingTexts,
          floor.depthIndex,
          target.x,
          36,
          synergyLabel ? `${synergyLabel} -${formatGold(finalDmg)}` : isCrit ? `CRIT -${formatGold(finalDmg)}` : `-${formatGold(finalDmg)}`,
          synergyLabel ? '#C084FC' : isCrit ? '#F5C768' : def.accentColor,
          synergyLabel || isCrit ? 1.15 : 0.95
        );
        spawnBurstParticles(
          runtime.particles,
          floor.depthIndex,
          target.x,
          18,
          def.accentColor,
          isCrit ? 7 : 4,
          state.settings.reducedMotion
        );
      }

      if (def.id === 'boulder_chute') {
        runtime.screenShake = Math.max(runtime.screenShake, 2.2);
      }

      tr.cooldownRemaining = maxCd;
      tr.fireAnim = 1;
      dungeonAudio.play(
        def.damageType === 'fire'
          ? 'trap_fire'
          : def.damageType === 'frost'
            ? 'trap_frost'
            : def.damageType === 'lightning'
              ? 'trap_lightning'
              : 'trap_physical'
      );
    }
  }

  // 4. Update goblin workers AI (scavenger sweeping & enforcer bashes)
  updateGoblinWorkers(
    dt,
    state.floors,
    runtime.goblinVisuals,
    runtime.heroes,
    runtime.coins,
    mults.goblinSpeedMultiplier,
    mults.goblinUnionMultiplier,
    mults.damageMultiplier,
    {
      onEnforcerBash: (hero, damage, floorIndex) => {
        applyDamageToHero(hero, damage, state, runtime);
        hero.hitFlash = 0.75;
        hero.stunTimer = Math.max(hero.stunTimer, 0.55);
        spawnFloatingText(
          runtime.floatingTexts,
          floorIndex,
          hero.x,
          34,
          `BASH -${formatGold(damage)}`,
          '#FB7185',
          1.0
        );
        spawnBurstParticles(
          runtime.particles,
          floorIndex,
          hero.x,
          16,
          '#FB7185',
          5,
          state.settings.reducedMotion
        );
        dungeonAudio.play('tap');
      },
      onScavengerCollectCoin: (coin) => {
        collectCoin(coin, state, runtime);
      },
      onHaulerCollectCoin: (coin) => {
        collectCoin(coin, state, runtime, 1);
        spawnBurstParticles(
          runtime.particles,
          coin.floorIndex,
          coin.x,
          12,
          '#F5C768',
          3,
          state.settings.reducedMotion
        );
      },
      onEngineerTuneTrap: (floorIndex, slotIndex, secondsSaved, x) => {
        const tr = runtime.trapRuntimes[`${floorIndex}-${slotIndex}`];
        if (tr && tr.cooldownRemaining > 0.05) {
          tr.cooldownRemaining = Math.max(0, tr.cooldownRemaining - secondsSaved);
          spawnBurstParticles(
            runtime.particles,
            floorIndex,
            x,
            18,
            '#38BDF8',
            4,
            state.settings.reducedMotion
          );
        }
      },
      onAlchemistHasteFloor: (floorIndex, secondsSaved, x) => {
        let boostedAny = false;
        for (let s = 0; s < 3; s++) {
          const tr = runtime.trapRuntimes[`${floorIndex}-${s}`];
          if (tr && tr.cooldownRemaining > 0.05) {
            tr.cooldownRemaining = Math.max(0, tr.cooldownRemaining - secondsSaved);
            boostedAny = true;
          }
        }
        if (boostedAny) {
          spawnBurstParticles(
            runtime.particles,
            floorIndex,
            x,
            22,
            '#C084FC',
            4,
            state.settings.reducedMotion
          );
        }
      },
    }
  );

  // 5. Update bouncing loot coins (6.5s active pickup window; Hauler boosts salvage efficiency up to 95%)
  for (let i = runtime.coins.length - 1; i >= 0; i--) {
    const c = runtime.coins[i];
    if (c.collected) {
      runtime.coins.splice(i, 1);
      continue;
    }
    c.age += dt;
    c.x = Math.max(0.05, Math.min(0.95, c.x + c.vx * dt));
    c.vy -= 260 * dt;
    c.yOffset += c.vy * dt;
    if (c.yOffset < 0) {
      c.yOffset = 0;
      c.vy = Math.abs(c.vy) * 0.42;
      c.vx *= 0.6;
    }
    if (c.age > 6.5) {
      const coinFloor = state.floors[c.floorIndex];
      const salvageEff = getHaulerSalvageEfficiency(
        coinFloor?.goblins.hauler ?? 0,
        mults.goblinUnionMultiplier
      );
      collectCoin(c, state, runtime, salvageEff);
      runtime.coins.splice(i, 1);
    }
  }

  // 6. Update chests age, death animations & VFX
  for (let i = runtime.fallenHeroes.length - 1; i >= 0; i--) {
    runtime.fallenHeroes[i].age += dt;
    if (runtime.fallenHeroes[i].age > 0.65) runtime.fallenHeroes.splice(i, 1);
  }
  for (const ch of runtime.chests) {
    ch.age += dt;
  }
  updateVfx(dt, runtime.particles, runtime.floatingTexts);

  // 7. Maintain rolling 12-second GPS rate & active boss pointer
  const cutoff = runtime.elapsedTime - 12;
  while (runtime.recentGoldHistory.length > 0 && runtime.recentGoldHistory[0].time < cutoff) {
    runtime.recentGoldHistory.shift();
  }
  const recentSum = runtime.recentGoldHistory.reduce((s, e) => s + e.amount, 0);
  const span = Math.max(3, Math.min(12, runtime.elapsedTime));
  runtime.estimatedGps = Math.round((recentSum / span) * 10) / 10;
  runtime.activeBoss = runtime.heroes.find((h) => h.isBoss) ?? null;
}

function spawnStandardHero(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  blueprint: WaveBlueprint
): void {
  const arch = pickHeroArchetype(state.waveNumber);
  const isElite = Math.random() < blueprint.eliteChance;
  const maxHp = Math.max(
    1,
    Math.round(
      computeHeroHp(arch, state.waveNumber, state.floors.length, isElite) *
        blueprint.modifier.hpMult
    )
  );
  const armor = Math.min(
    0.76,
    computeHeroArmor(arch, state.waveNumber, isElite) + blueprint.modifier.armorBonus
  );
  const speed = computeHeroSpeed(arch, state.waveNumber) * blueprint.modifier.speedMult;
  const baseGold = Math.max(
    1,
    Math.round(
      computeHeroBaseGold(arch, state.waveNumber, state.floors.length, isElite) *
        blueprint.modifier.goldMult
    )
  );
  runtime.heroes.push({
    id: nextId('hero'),
    archetypeId: arch.id,
    name: isElite ? `Veteran ${arch.name}` : arch.name,
    isBoss: false,
    isElite,
    waveLevel: state.waveNumber,
    floorIndex: 0,
    x: 0.07,
    direction: 1,
    hp: maxHp,
    maxHp,
    speed,
    armor,
    goldReward: baseGold,
    accentColor: arch.accentColor,
    cloakColor: arch.cloakColor,
    weapon: arch.weapon,
    walkPhase: Math.random() * 6,
    chillTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    shredTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    healCooldown: 2.6,
    dropY: 112,
  });
}

function spawnBossHero(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  blueprint: WaveBlueprint
): void {
  const bossDef = blueprint.bossDef;
  const maxHp = Math.max(
    1,
    Math.round(
      computeBossHp(bossDef, state.waveNumber, state.floors.length) *
        blueprint.modifier.hpMult
    )
  );
  const armor = Math.min(
    0.78,
    computeBossArmor(bossDef, state.waveNumber) + blueprint.modifier.armorBonus * 0.75
  );
  const speed =
    computeBossSpeed(bossDef, state.waveNumber) *
    Math.min(1.18, blueprint.modifier.speedMult);
  const baseGold = Math.max(
    1,
    Math.round(
      computeBossGold(bossDef, state.waveNumber, state.floors.length) *
        blueprint.modifier.goldMult
    )
  );
  runtime.heroes.push({
    id: nextId('boss'),
    archetypeId: 'knight',
    name: bossDef.name,
    isBoss: true,
    waveLevel: state.waveNumber,
    bossDefId: bossDef.id,
    bossTitle: bossDef.title,
    floorIndex: 0,
    x: 0.07,
    direction: 1,
    hp: maxHp,
    maxHp,
    shieldHp: 0,
    maxShieldHp: 0,
    speed,
    armor,
    goldReward: baseGold,
    accentColor: bossDef.accentColor,
    cloakColor: bossDef.cloakColor,
    weapon: 'sword',
    walkPhase: 0,
    chillTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    shredTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    healCooldown: 99,
    bossAbilityCooldown: 4.8,
    bossTelegraphTimer: 0,
    bossTelegraphType: null,
    bossSurgeTimer: 0,
    dropY: 112,
  });
  dungeonAudio.play('boss_horn');
}

function applyDamageToHero(
  hero: ActiveHero,
  amount: number,
  state: PersistentGameState,
  runtime: SimulationRuntime
): void {
  if (amount <= 0) return;
  if (hero.shieldHp && hero.shieldHp > 0) {
    const absorbed = Math.min(hero.shieldHp, amount);
    hero.shieldHp = Math.max(0, hero.shieldHp - absorbed);
    const overflow = amount - absorbed;
    if (hero.shieldHp <= 0) {
      hero.maxShieldHp = 0;
      hero.stunTimer = Math.max(hero.stunTimer, 0.75);
      spawnBurstParticles(
        runtime.particles,
        hero.floorIndex,
        hero.x,
        28,
        '#38BDF8',
        14,
        state.settings.reducedMotion
      );
      spawnFloatingText(
        runtime.floatingTexts,
        hero.floorIndex,
        hero.x,
        56,
        'AEGIS BROKEN!',
        '#38BDF8',
        1.22
      );
    }
    if (overflow > 0) {
      hero.hp -= overflow;
    }
    return;
  }
  hero.hp -= amount;
}

function pickBossAbility(hero: ActiveHero): BossAbilityType {
  switch (hero.bossDefId) {
    case 'vespera':
      return 'vanguard_summon';
    case 'warlord_kragg':
      return 'warlord_surge';
    case 'inquisitor_aurelius':
      return Math.random() < 0.55 ? 'aegis_shield' : 'warlord_surge';
    case 'grand_paladin_solon':
      return Math.random() < 0.5 ? 'aegis_shield' : 'vanguard_summon';
    case 'sir_alistair':
    default:
      return 'aegis_shield';
  }
}

function executeBossAbility(
  boss: ActiveHero,
  ability: BossAbilityType,
  state: PersistentGameState,
  runtime: SimulationRuntime,
  blueprint: WaveBlueprint
): void {
  if (ability === 'aegis_shield') {
    const shieldAmt = Math.max(20, Math.round(boss.maxHp * 0.22));
    boss.shieldHp = shieldAmt;
    boss.maxShieldHp = shieldAmt;
    spawnBurstParticles(
      runtime.particles,
      boss.floorIndex,
      boss.x,
      26,
      '#FDE047',
      16,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      boss.floorIndex,
      boss.x,
      58,
      `AEGIS SHIELD +${formatGold(shieldAmt)}`,
      '#FDE047',
      1.18
    );
    dungeonAudio.play('upgrade');
  } else if (ability === 'vanguard_summon') {
    const escortCount = 2;
    for (let k = 0; k < escortCount; k++) {
      const arch = pickHeroArchetype(state.waveNumber);
      const escortHp = Math.max(
        1,
        Math.round(computeHeroHp(arch, state.waveNumber, state.floors.length, false) * 0.72)
      );
      const escortGold = Math.max(
        1,
        Math.round(computeHeroBaseGold(arch, state.waveNumber, state.floors.length, false) * 0.9)
      );
      const offset = (k === 0 ? -0.045 : 0.045) * boss.direction;
      runtime.heroes.push({
        id: nextId('escort'),
        archetypeId: arch.id,
        name: `Vanguard ${arch.name}`,
        isBoss: false,
        isElite: true,
        waveLevel: state.waveNumber,
        floorIndex: boss.floorIndex,
        x: Math.max(0.08, Math.min(0.92, boss.x + offset)),
        direction: boss.direction,
        hp: escortHp,
        maxHp: escortHp,
        speed: computeHeroSpeed(arch, state.waveNumber) * blueprint.modifier.speedMult,
        armor: computeHeroArmor(arch, state.waveNumber, false),
        goldReward: escortGold,
        accentColor: '#C084FC',
        cloakColor: '#3B0764',
        weapon: arch.weapon,
        walkPhase: Math.random() * 6,
        chillTimer: 0,
        burnTimer: 0,
        burnDps: 0,
        shredTimer: 0,
        stunTimer: 0,
        hitFlash: 0.4,
        healCooldown: 2.8,
        dropY: 0,
      });
    }
    spawnBurstParticles(
      runtime.particles,
      boss.floorIndex,
      boss.x,
      26,
      '#C084FC',
      18,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      boss.floorIndex,
      boss.x,
      58,
      'VANGUARD SUMMONED!',
      '#C084FC',
      1.18
    );
    dungeonAudio.play('boss_horn');
  } else if (ability === 'warlord_surge') {
    boss.bossSurgeTimer = 3.5;
    boss.chillTimer = 0;
    runtime.screenShake = Math.max(runtime.screenShake, 4.5);
    spawnBurstParticles(
      runtime.particles,
      boss.floorIndex,
      boss.x,
      24,
      '#F97316',
      18,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      boss.floorIndex,
      boss.x,
      58,
      'WARLORD SURGE!',
      '#FB7185',
      1.22
    );
    dungeonAudio.play('frenzy');
  }
}

export function spawnGoldenCaravan(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  count = 1
): void {
  const blueprint = getWaveBlueprint(state.waveNumber, state.floors.length);
  const arch = pickHeroArchetype(Math.max(1, state.waveNumber));
  const baseHp = Math.max(
    18,
    Math.round(
      computeHeroHp(arch, state.waveNumber, state.floors.length, true) *
        blueprint.modifier.hpMult *
        1.15
    )
  );
  const baseGold = Math.max(
    45,
    Math.round(
      computeHeroBaseGold(arch, state.waveNumber, state.floors.length, true) *
        blueprint.modifier.goldMult *
        6.5
    )
  );

  for (let i = 0; i < count; i++) {
    runtime.heroes.push({
      id: nextId('caravan'),
      archetypeId: 'rogue',
      name: count > 1 ? `Golden Caravan #${i + 1}` : 'Golden Caravan',
      isBoss: false,
      isElite: false,
      isCaravan: true,
      waveLevel: state.waveNumber,
      floorIndex: 0,
      x: 0.07 + i * 0.04,
      direction: 1,
      hp: baseHp,
      maxHp: baseHp,
      speed: 0.128,
      armor: 0.08,
      goldReward: baseGold,
      accentColor: '#FDE047',
      cloakColor: '#92400E',
      weapon: 'dagger',
      walkPhase: i * 1.4,
      chillTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      shredTimer: 0,
      stunTimer: 0,
      hitFlash: 0,
      healCooldown: 99,
      dropY: 112 + i * 24,
    });
  }

  spawnBurstParticles(
    runtime.particles,
    0,
    0.1,
    24,
    '#FDE047',
    16,
    state.settings.reducedMotion
  );
  spawnFloatingText(
    runtime.floatingTexts,
    0,
    0.5,
    56,
    count > 1 ? `GOLDEN CARAVAN CONVOY (×${count})!` : 'GOLDEN CARAVAN SPOTTED!',
    '#FDE047',
    1.32
  );
  dungeonAudio.play('chest_open');
}

export function castDungeonSpell(
  spellId: SpellId,
  state: PersistentGameState,
  runtime: SimulationRuntime
): boolean {
  if ((runtime.spellCooldowns[spellId] ?? 0) > 0) return false;
  const def = SPELL_CATALOG[spellId];
  runtime.spellCooldowns[spellId] = def.cooldownSec;
  const mults = computeGlobalMultipliers(state);

  if (spellId === 'meteor_shower') {
    const tapBase = computeTapPower(state);
    // Scale meteor burst with both tap strength and dungeon depth/trap output
    const waveScaledFloor = Math.round(
      45 * Math.pow(1.22, Math.max(0, state.waveNumber - 1)) * mults.damageMultiplier
    );
    const meteorDmg = Math.max(tapBase * 5, waveScaledFloor);
    runtime.screenShake = Math.max(runtime.screenShake, 9);

    for (let i = runtime.heroes.length - 1; i >= 0; i--) {
      const hero = runtime.heroes[i];
      if (hero.dropY > 55) continue;
      applyDamageToHero(hero, meteorDmg, state, runtime);
      hero.hitFlash = 1;
      hero.burnTimer = Math.max(hero.burnTimer, 5 * mults.statusDurationMultiplier);
      hero.burnDps = Math.max(hero.burnDps, meteorDmg * 0.22);
      spawnBurstParticles(
        runtime.particles,
        hero.floorIndex,
        hero.x,
        24,
        '#FB7185',
        10,
        state.settings.reducedMotion
      );
      spawnFloatingText(
        runtime.floatingTexts,
        hero.floorIndex,
        hero.x,
        44,
        `METEOR -${formatGold(meteorDmg)}`,
        '#FB7185',
        1.15
      );
      if (hero.hp <= 0) {
        handleHeroDefeated(
          hero,
          state,
          runtime,
          mults.goldMultiplier,
          mults.goblinUnionMultiplier,
          mults.frenzyChargeMultiplier
        );
        runtime.heroes.splice(i, 1);
      }
    }

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      58,
      'METEOR SHOWER!',
      '#FB7185',
      1.35
    );
    dungeonAudio.play('trap_fire');
    return true;
  }

  if (spellId === 'deep_freeze') {
    const stunDuration = 2.2 * mults.statusDurationMultiplier;
    const chillDuration = 7.0 * mults.statusDurationMultiplier;
    runtime.screenShake = Math.max(runtime.screenShake, 4.5);

    for (const hero of runtime.heroes) {
      hero.stunTimer = Math.max(hero.stunTimer, stunDuration);
      hero.chillTimer = Math.max(hero.chillTimer, chillDuration);
      hero.hitFlash = 0.6;
      // Interrupt any boss special wind-up telegraph!
      if (hero.isBoss && hero.bossTelegraphTimer && hero.bossTelegraphTimer > 0) {
        hero.bossTelegraphTimer = 0;
        hero.bossTelegraphType = null;
        hero.bossAbilityCooldown = 7.5;
        spawnFloatingText(
          runtime.floatingTexts,
          hero.floorIndex,
          hero.x,
          62,
          'INTERRUPTED!',
          '#38BDF8',
          1.22
        );
      }
      spawnBurstParticles(
        runtime.particles,
        hero.floorIndex,
        hero.x,
        22,
        '#38BDF8',
        9,
        state.settings.reducedMotion
      );
    }

    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      58,
      'DEEP FREEZE!',
      '#38BDF8',
      1.35
    );
    dungeonAudio.play('trap_frost');
    return true;
  }

  if (spellId === 'gold_rush') {
    state.goldRushRemaining = Math.max(state.goldRushRemaining, GOLD_RUSH_DURATION_SEC);
    const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
    spawnBurstParticles(
      runtime.particles,
      floorIdx,
      0.5,
      28,
      '#FDE047',
      22,
      state.settings.reducedMotion
    );
    spawnFloatingText(
      runtime.floatingTexts,
      floorIdx,
      0.5,
      58,
      `GOLD RUSH · 2.5× GP (${GOLD_RUSH_DURATION_SEC}s)!`,
      '#FDE047',
      1.35
    );
    dungeonAudio.play('frenzy');
    return true;
  }

  return false;
}

export function resetAllSpellCooldowns(
  state: PersistentGameState,
  runtime: SimulationRuntime
): void {
  runtime.spellCooldowns = createInitialSpellCooldowns();
  const floorIdx = Math.min(state.selectedFloorIndex, state.floors.length - 1);
  spawnBurstParticles(
    runtime.particles,
    floorIdx,
    0.5,
    28,
    '#C084FC',
    20,
    state.settings.reducedMotion
  );
  spawnFloatingText(
    runtime.floatingTexts,
    floorIdx,
    0.5,
    54,
    'ALL SPELLS RECHARGED!',
    '#C084FC',
    1.3
  );
  dungeonAudio.play('frenzy');
}

function completeCurrentWave(
  state: PersistentGameState,
  runtime: SimulationRuntime,
  globalGoldMult: number
): void {
  const blueprint = getWaveBlueprint(state.waveNumber, state.floors.length);
  const perfectDefense = runtime.waveBreachesThisWave === 0;
  const perfectMult = perfectDefense ? 1.25 : 1;

  const goldBonus = Math.max(
    10,
    Math.round(blueprint.clearGoldBonus * perfectMult * globalGoldMult)
  );
  const gemBonus = blueprint.clearGemBonus;

  state.gold += goldBonus;
  state.runGold += goldBonus;
  state.lifetimeGold += goldBonus;
  runtime.recentGoldHistory.push({ time: runtime.elapsedTime, amount: goldBonus });

  if (gemBonus > 0) {
    state.vaultGems += gemBonus;
    state.totalGemsEarned += gemBonus;
  }

  state.wavesClearedTotal += 1;
  state.highestWaveReached = Math.max(state.highestWaveReached, state.waveNumber + 1);

  const prevMaxIntegrity = state.vaultMaxIntegrity;
  const maxIntegrity = getVaultMaxIntegrity(
    state.floors.length,
    state.highestWaveReached,
    state.vaultUpgradeLevel
  );
  state.vaultMaxIntegrity = maxIntegrity;
  const maxGain = Math.max(0, maxIntegrity - prevMaxIntegrity);
  const integrityRestored = Math.min(maxIntegrity - state.vaultIntegrity, 2 + maxGain);
  state.vaultIntegrity = Math.min(maxIntegrity, state.vaultIntegrity + integrityRestored);

  runtime.wavePhase = 'INTERMISSION';
  runtime.intermissionRemaining = 3.5;
  runtime.lastWaveClear = {
    waveCleared: state.waveNumber,
    goldBonus,
    gemBonus,
    perfectDefense,
    integrityRestored,
  };

  spawnFloatingText(
    runtime.floatingTexts,
    0,
    0.5,
    56,
    `WAVE ${state.waveNumber} CLEARED! +${formatCurrency(goldBonus)}${gemBonus > 0 ? ` · +${gemBonus} GEMS` : ''}${perfectDefense ? ' · PERFECT!' : ''}`,
    '#2EA06B',
    1.32
  );
}

function handleVaultBreach(
  hero: ActiveHero,
  state: PersistentGameState,
  runtime: SimulationRuntime
): boolean {
  // Golden Caravans are bonus loot events—if they slip past, no Vault damage or gold theft occurs
  if (hero.isCaravan) {
    spawnFloatingText(
      runtime.floatingTexts,
      hero.floorIndex,
      hero.x,
      40,
      'CARAVAN ESCAPED!',
      '#FBBF24',
      1.05
    );
    return false;
  }

  state.heroesEscaped += 1;
  state.defenseStreak = 0;
  runtime.waveBreachesThisWave += 1;

  const breachDamage = hero.isBoss ? 3 : hero.isElite ? 2 : 1;
  state.vaultIntegrity = Math.max(0, state.vaultIntegrity - breachDamage);

  const baseStealRate = hero.isBoss ? 0.22 : 0.1;
  const breachShield = getVaultBreachShield(state.vaultUpgradeLevel);
  // Rookie grace: no gold theft on the first two waves while players learn the ropes
  const stealRate = state.waveNumber <= 2 ? 0 : baseStealRate * (1 - breachShield);
  const protectedReserve = 25;
  const stealable = Math.max(0, Math.floor(state.gold - protectedReserve));
  const stolen = Math.min(stealable, Math.round(state.gold * stealRate));
  if (stolen > 0) {
    state.gold = Math.max(protectedReserve, state.gold - stolen);
  }

  runtime.screenShake = Math.max(runtime.screenShake, hero.isBoss ? 11 : 5.5);
  spawnBurstParticles(
    runtime.particles,
    hero.floorIndex,
    hero.x,
    22,
    '#EF4444',
    hero.isBoss ? 16 : 7,
    state.settings.reducedMotion
  );
  spawnFloatingText(
    runtime.floatingTexts,
    hero.floorIndex,
    hero.x,
    42,
    stolen > 0
      ? `BREACH -${breachDamage} HP · -${formatCurrency(stolen)}`
      : `VAULT BREACH -${breachDamage} HP!`,
    '#F87171',
    hero.isBoss ? 1.3 : 1.08
  );
  dungeonAudio.play(hero.isBoss ? 'boss_horn' : 'tap');

  // Vault Overrun: the goblins fall back a few waves and lose part of their gold.
  // Floors, traps, crews, gems, relics and prestige progress are always kept.
  if (state.vaultIntegrity <= 0) {
    const fallbackWave = Math.max(1, state.waveNumber - 3);
    const goldLost = Math.floor(state.gold * 0.25);
    state.gold = Math.max(0, state.gold - goldLost);
    state.frenzyCharge = 0;
    state.autoAdvanceWave = false; // farm the safer wave until the player pushes again
    runtime.screenShake = 18;
    runtime.coins = [];

    beginWave(state, runtime, fallbackWave, true); // refills integrity because it hit 0
    runtime.lastBreachKillerName = hero.name;
    saveGameState(state);

    dungeonAudio.play('boss_horn');
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      64,
      `VAULT OVERRUN BY ${hero.name.toUpperCase()}! FELL BACK TO WAVE ${fallbackWave}${
        goldLost > 0 ? ` · -${formatCurrency(goldLost)}` : ''
      }`,
      '#EF4444',
      1.5
    );
    return true;
  }

  // If the Wave Boss breached while Vault still holds, the wave is not cleared—retry cleanly!
  if (hero.isBoss) {
    spawnFloatingText(
      runtime.floatingTexts,
      0,
      0.5,
      54,
      `BOSS ESCAPED! RETRYING WAVE ${state.waveNumber}`,
      '#F87171',
      1.26
    );
    beginWave(state, runtime, state.waveNumber, false);
  }
  return false;
}

function handleHeroDefeated(
  hero: ActiveHero,
  state: PersistentGameState,
  runtime: SimulationRuntime,
  globalGoldMult: number,
  goblinUnionMult: number,
  frenzyChargeMult = 1
): void {
  const floor = state.floors[hero.floorIndex] ?? state.floors[0];
  const biome = FLOOR_BIOMES[hero.floorIndex] ?? FLOOR_BIOMES[0];
  const floorGoldMult = getFloorGoldMultiplier(floor.goblins, goblinUnionMult);

  state.defenseStreak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.defenseStreak);
  const streakMult = 1 + getDefenseStreakBonus(state.defenseStreak);

  const effectiveBiomeGoldMult = getBiomeEffectiveGoldMultiplier(biome);
  const totalGold = Math.max(
    1,
    Math.round(
      hero.goldReward * effectiveBiomeGoldMult * floorGoldMult * globalGoldMult * streakMult
    )
  );

  state.heroesDefeated += 1;
  state.runHeroesDefeated += 1;

  // Keep a visual copy for the death animation
  if (!state.settings.reducedMotion) {
    runtime.fallenHeroes.push({ hero: { ...hero }, age: 0 });
    if (runtime.fallenHeroes.length > 24) runtime.fallenHeroes.shift();
  }

  // Charge Torchlight Frenzy meter
  const idolBonus = 1 + (state.relics.obsidian_idol ?? 0) * 0.25;
  if (state.frenzyRemaining <= 0) {
    const frenzyGain = hero.isBoss ? 25 : hero.isCaravan ? 14 : hero.isElite ? 8.5 : 4.2;
    state.frenzyCharge = Math.min(
      100,
      state.frenzyCharge + frenzyGain * idolBonus * frenzyChargeMult
    );
  }

  // Spawn bouncing multi-tier GP coins
  const coinCount = hero.isCaravan ? 9 : hero.isBoss ? 7 : hero.isElite ? 4 : 3;
  const valuePerCoin = totalGold / coinCount;
  const coinTier = hero.isBoss || hero.isCaravan ? 'royal' : getCoinTier(valuePerCoin);
  for (let i = 0; i < coinCount; i++) {
    runtime.coins.push({
      id: nextId('coin'),
      floorIndex: hero.floorIndex,
      x: hero.x,
      yOffset: 16,
      vx: (Math.random() - 0.5) * 0.22,
      vy: 75 + Math.random() * 65,
      value: valuePerCoin,
      tier: coinTier,
      age: 0,
      collected: false,
    });
  }

  spawnBurstParticles(
    runtime.particles,
    hero.floorIndex,
    hero.x,
    20,
    '#F5C768',
    hero.isBoss ? 18 : hero.isElite ? 12 : 8,
    state.settings.reducedMotion
  );

  if (hero.isBoss) {
    state.bossesDefeated += 1;
    if (hero.bossDefId) {
      state.defeatedBossCounts[hero.bossDefId] =
        (state.defeatedBossCounts[hero.bossDefId] ?? 0) + 1;
    }
    runtime.screenShake = 8;
    // Drop interactive Boss Treasure Chest right where the Boss fell
    runtime.chests.push({
      id: nextId('chest'),
      floorIndex: hero.floorIndex,
      x: Math.max(0.14, Math.min(0.86, hero.x)),
      bossName: hero.name,
      waveNumber: state.waveNumber,
      goldBonus: Math.round(totalGold * 16.0),
      gemBonus: Math.max(3, Math.floor(2 + state.waveNumber * 0.6)),
      age: 0,
    });
    spawnFloatingText(
      runtime.floatingTexts,
      hero.floorIndex,
      hero.x,
      48,
      'BOSS SLAIN!',
      '#F5C768',
      1.35
    );
    dungeonAudio.play('chest_open');
    completeCurrentWave(state, runtime, globalGoldMult);
  } else if (hero.isCaravan) {
    runtime.screenShake = Math.max(runtime.screenShake, 5);
    spawnFloatingText(
      runtime.floatingTexts,
      hero.floorIndex,
      hero.x,
      50,
      `CARAVAN PLUNDERED! +${formatCurrency(totalGold)}`,
      '#FDE047',
      1.32
    );
    dungeonAudio.play('chest_open');
  } else {
    state.defeatedHeroCounts[hero.archetypeId] =
      (state.defeatedHeroCounts[hero.archetypeId] ?? 0) + 1;
    // Boss-summoned Vanguard escorts are bonus foes, not part of the wave's raider squad
    if (!hero.id.startsWith('escort_')) runtime.waveDefeatedCount += 1;
    state.heroesUntilBoss = Math.max(0, runtime.waveTotalRaiders - runtime.waveDefeatedCount);
  }
}

export function collectCoin(
  coin: { floorIndex: number; x: number; value: number; collected: boolean },
  state: PersistentGameState,
  runtime: SimulationRuntime,
  efficiency = 1
): void {
  if (coin.collected) return;
  coin.collected = true;
  const amount = Math.max(1, Math.round(coin.value * efficiency));
  state.gold += amount;
  state.runGold += amount;
  state.lifetimeGold += amount;
  runtime.recentGoldHistory.push({ time: runtime.elapsedTime, amount });
  const isSalvage = efficiency < 0.99;
  const salvagePct = Math.round(efficiency * 100);
  spawnFloatingText(
    runtime.floatingTexts,
    coin.floorIndex,
    coin.x,
    22,
    isSalvage ? `+${formatCurrency(amount)} (${salvagePct}%)` : `+${formatCurrency(amount)}`,
    isSalvage ? '#A89F91' : '#F5C768',
    isSalvage ? 0.8 : 0.94
  );
  dungeonAudio.play('coin');
}

export function strikeHeroManually(
  hero: ActiveHero,
  state: PersistentGameState,
  runtime: SimulationRuntime
): void {
  const mults = computeGlobalMultipliers(state);
  const basePower = computeTapPower(state);
  const isTapCrit = Math.random() < getTapCritChance(state.tapUpgradeLevel);
  const power = isTapCrit ? basePower * 2 : basePower;
  applyDamageToHero(hero, power, state, runtime);
  hero.hitFlash = 0.85;
  const idolBonus = 1 + (state.relics.obsidian_idol ?? 0) * 0.25;
  if (state.frenzyRemaining <= 0) {
    state.frenzyCharge = Math.min(
      100,
      state.frenzyCharge + 2.5 * idolBonus * mults.frenzyChargeMultiplier
    );
  }
  spawnFloatingText(
    runtime.floatingTexts,
    hero.floorIndex,
    hero.x,
    40,
    isTapCrit ? `CRIT -${formatGold(power)}` : `-${formatGold(power)}`,
    isTapCrit ? '#F5C768' : '#FEF08A',
    isTapCrit ? 1.28 : 1.1
  );
  spawnBurstParticles(
    runtime.particles,
    hero.floorIndex,
    hero.x,
    22,
    isTapCrit ? '#F97316' : '#F5C768',
    isTapCrit ? 10 : 6,
    state.settings.reducedMotion
  );
  dungeonAudio.play('tap');

  if (hero.hp <= 0) {
    handleHeroDefeated(
      hero,
      state,
      runtime,
      mults.goldMultiplier,
      mults.goblinUnionMultiplier,
      mults.frenzyChargeMultiplier
    );
    const idx = runtime.heroes.findIndex((h) => h.id === hero.id);
    if (idx !== -1) runtime.heroes.splice(idx, 1);
  }
}
