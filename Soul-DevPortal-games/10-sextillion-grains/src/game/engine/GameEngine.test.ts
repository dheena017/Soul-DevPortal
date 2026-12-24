import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GOAL_GRAINS } from './bigNumber.ts';
import { MONUMENTS, STAGES } from './config.ts';
import { GameEngine } from './GameEngine.ts';

describe('GameEngine simulation', () => {
  it('transfers rice, increases combo, and computes stage progress', () => {
    const engine = new GameEngine(undefined, () => 0.5);
    const first = engine.performDragTransfer(1, 0.5);
    assert.ok(first.gained >= 4);
    assert.equal(first.spilled, 0);
    assert.ok(engine.getState().comboMultiplier > 1.0);

    const second = engine.performDragTransfer(1, 0.5);
    assert.ok(second.gained >= first.gained);
    assert.ok(engine.getSnapshot().stageFillRatio > 0);
  });

  it('spills non-sticky rice on fast drag but protects Sticky Sushi Rice', () => {
    const normal = new GameEngine(undefined, () => 0.5);
    const fastRes = normal.performDragTransfer(1, 2.0);
    assert.ok(fastRes.spilled > 0, 'Expected fast drag with white rice to spill some grains');

    const sticky = new GameEngine(
      {
        unlockedVarieties: ['white', 'sticky'],
        activeVariety: 'sticky',
        highestUnlockedStage: 2,
      },
      () => 0.5,
    );
    const stickyRes = sticky.performDragTransfer(1, 2.0);
    assert.equal(stickyRes.spilled, 0, 'Sticky Sushi Rice must have zero spill');
  });

  it('applies Basmati speed bonus and Black/Jade multipliers', () => {
    const base = new GameEngine();
    const basmati = new GameEngine({
      unlockedVarieties: ['white', 'basmati'],
      activeVariety: 'basmati',
    });
    assert.equal(Number((basmati.getSpeedMultiplier() / base.getSpeedMultiplier()).toFixed(2)), 1.25);

    const black = new GameEngine({
      unlockedVarieties: ['white', 'black'],
      activeVariety: 'black',
    });
    assert.equal(black.getEffectiveScoopValue(), base.getEffectiveScoopValue() * 5);

    const jade = new GameEngine({
      unlockedVarieties: ['white', 'jade'],
      activeVariety: 'jade',
    });
    assert.equal(jade.getEffectiveScoopValue(), base.getEffectiveScoopValue() * 8);
  });

  it('auto-floats Starlight Rice passively during step()', () => {
    const engine = new GameEngine({
      stageIndex: 6,
      highestUnlockedStage: 6,
      unlockedVarieties: ['white', 'starlight'],
      activeVariety: 'starlight',
    });
    const before = engine.getState().totalRice;
    for (let i = 0; i < 10; i++) {
      engine.step(0.2);
    }
    assert.ok(engine.getState().totalRice > before, 'Starlight Rice should auto-float into target pile');
  });

  it('triggers 15s Golden Rice Rush with 5x multiplier', () => {
    const engine = new GameEngine();
    const normalScoop = engine.getEffectiveScoopValue();
    engine.spawnGoldenGrain();
    assert.equal(engine.getState().goldenGrain.active, true);

    engine.triggerGoldenGrain();
    assert.equal(engine.getState().goldenGrain.active, false);
    assert.equal(engine.getState().rushRemainingSec, 15);
    assert.equal(engine.getEffectiveScoopValue(), normalScoop * 5);

    engine.step(0.2);
    assert.ok(engine.getState().rushRemainingSec < 15);
  });

  it('unlocks and upgrades tools through all 5 visual tiers', () => {
    const engine = new GameEngine({
      totalRice: 1e10,
      lifetimeRice: 1e10,
      highestUnlockedStage: 2,
    });
    assert.equal(engine.unlockTool('spoon'), true);
    assert.equal(engine.getState().activeTool, 'spoon');

    for (let tier = 2; tier <= 5; tier++) {
      assert.equal(engine.upgradeToolTier('spoon'), true);
      assert.equal(engine.getState().toolTiers.spoon, tier);
    }
    assert.equal(engine.upgradeToolTier('spoon'), false, 'Tier 5 is max');
  });

  it('runs auto-scoopers and auto-droppers passively', () => {
    const engine = new GameEngine({ totalRice: 1000 });
    assert.equal(engine.buyAutoWorker('scooper'), true);
    assert.equal(engine.buyAutoWorker('dropper'), true);
    const rate = engine.getAutoWorkerThroughput();
    assert.ok(rate > 0);
    const before = engine.getState().totalRice;
    engine.step(0.2);
    assert.ok(engine.getState().totalRice > before);
  });

  it('spawns and mitigates hazards with bonus rewards', () => {
    const engine = new GameEngine({ stageIndex: 0, totalRice: 500 });
    engine.spawnHazard('ants');
    assert.equal(engine.getState().activeHazard?.id, 'ants');
    assert.equal(engine.mitigateHazard('ants'), true);
    assert.equal(engine.getState().activeHazard, null);
    assert.equal(engine.getState().hazardsCleared, 1);
    assert.ok(engine.getState().totalRice > 500);

    engine.spawnHazard('rain');
    assert.equal(engine.getSpeedMultiplier(), 0.5);
    engine.setShieldActive(true);
    assert.equal(engine.getSpeedMultiplier(), 1.0);
  });

  it('advances across all 8 stages up to 10^22 goal and cooks monuments', () => {
    const engine = new GameEngine({
      stageIndex: 0,
      highestUnlockedStage: 0,
      stageRice: STAGES[0].targetRice,
      totalRice: STAGES[0].targetRice,
      lifetimeRice: STAGES[0].targetRice,
    });
    assert.equal(engine.canAdvanceStage(), true);
    assert.equal(engine.advanceStage(), true);
    assert.equal(engine.getState().stageIndex, 1);

    const endGame = new GameEngine({
      stageIndex: 7,
      highestUnlockedStage: 7,
      stageRice: GOAL_GRAINS,
      totalRice: GOAL_GRAINS,
      lifetimeRice: GOAL_GRAINS,
      reachedGoal: true,
    });
    const eligible = endGame.getEligibleMonuments();
    assert.equal(eligible.length, MONUMENTS.length);

    const cooked = endGame.cookPile();
    assert.equal(cooked.length, 4);
    assert.equal(endGame.getState().unlockedMonuments.length, 4);
    assert.ok(endGame.getPermanentMultiplier() > 13);
    assert.equal(endGame.getState().cookCount, 1);
  });

  it('serializes and deserializes state cleanly', () => {
    const original = new GameEngine({
      stageIndex: 3,
      highestUnlockedStage: 4,
      totalRice: 123_456_789,
      lifetimeRice: 999_999_999,
      unlockedTools: ['fingers', 'spoon', 'bucket'],
      activeTool: 'bucket',
      toolTiers: { fingers: 2, spoon: 3, bucket: 4, loader: 1, drone: 1, laser: 1 },
      unlockedMonuments: ['onigiri_shrine', 'biryani_cauldron'],
    });
    const json = original.serialize();
    const restored = GameEngine.deserialize(json);
    assert.equal(restored.getState().stageIndex, 3);
    assert.equal(restored.getState().activeTool, 'bucket');
    assert.equal(restored.getState().toolTiers.bucket, 4);
    assert.deepEqual(restored.getState().unlockedMonuments, ['onigiri_shrine', 'biryani_cauldron']);
  });
});
