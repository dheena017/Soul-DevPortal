import { X } from 'lucide-react';
import { formatRiceCompact } from '../game/engine/bigNumber.ts';
import {
  getToolTierConfig,
  RICE_VARIETIES,
  RiceVarietyId,
  TOOL_TIERS,
  TOOLS,
  ToolId,
} from '../game/engine/config.ts';
import { GameEngine, HudSnapshot } from '../game/engine/GameEngine.ts';

interface UpgradeModalProps {
  engine: GameEngine;
  snap: HudSnapshot;
  onClose: () => void;
  onChanged: () => void;
}

export function UpgradeModal({ engine, snap, onClose, onChanged }: UpgradeModalProps) {
  const capCost = engine.getScoopCapacityUpgradeCost();
  const speedCost = engine.getDragSpeedUpgradeCost();

  const handleUpgradeTier = (id: ToolId) => {
    if (engine.upgradeToolTier(id)) onChanged();
  };
  const handleUnlockTool = (id: ToolId) => {
    if (engine.unlockTool(id)) onChanged();
  };
  const handleSelectVariety = (id: RiceVarietyId) => {
    if (snap.unlockedVarieties.includes(id)) {
      if (engine.selectRiceVariety(id)) onChanged();
    } else if (engine.unlockRiceVariety(id)) {
      onChanged();
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
      <div className="bamboo-panel flex max-h-[86dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b-2 border-[#5d4037]/50 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#2b170d]">
              ⬆️ Upgrades & Rice Varieties
            </h2>
            <p className="text-xs font-bold text-[#5d3a23]">
              Available: {formatRiceCompact(snap.totalRice)} grains · Scoop: +{formatRiceCompact(snap.effectiveScoopValue)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bamboo-btn flex h-9 w-9 items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="bamboo-scroll flex flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          {/* Core Scoop & Speed */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/80 p-3">
              <div>
                <div className="font-display text-sm font-bold text-[#2b170d]">
                  Scoop Capacity · Lv.{snap.scoopCapacityLevel}
                </div>
                <div className="text-xs font-semibold text-[#5d3a23]">
                  +45% grains per drag
                </div>
              </div>
              <button
                type="button"
                disabled={snap.totalRice < capCost}
                onClick={() => {
                  if (engine.upgradeScoopCapacity()) onChanged();
                }}
                className="bamboo-btn bamboo-btn-emerald rounded-xl px-3 py-1.5 text-xs font-extrabold"
              >
                {formatRiceCompact(capCost)}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/80 p-3">
              <div>
                <div className="font-display text-sm font-bold text-[#2b170d]">
                  Flow Speed · Lv.{snap.dragSpeedLevel}
                </div>
                <div className="text-xs font-semibold text-[#5d3a23]">
                  +14% scoop smoothness & speed
                </div>
              </div>
              <button
                type="button"
                disabled={snap.totalRice < speedCost}
                onClick={() => {
                  if (engine.upgradeDragSpeed()) onChanged();
                }}
                className="bamboo-btn bamboo-btn-emerald rounded-xl px-3 py-1.5 text-xs font-extrabold"
              >
                {formatRiceCompact(speedCost)}
              </button>
            </div>
          </section>

          {/* Tools 5 Visual Tiers */}
          <section>
            <h3 className="font-display mb-2 text-sm font-bold tracking-wider text-[#3b2113] uppercase">
              Harvesting Tools (5 Visual Tiers Each)
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {TOOLS.map((tool) => {
                const unlocked = snap.unlockedTools.includes(tool.id);
                const tier = snap.toolTiers[tool.id] ?? 1;
                const tierCfg = getToolTierConfig(tier);
                const upgradeCost = engine.getToolTierUpgradeCost(tool.id);
                const stageOk = snap.highestUnlockedStage >= tool.unlockStage;
                return (
                  <div
                    key={tool.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display flex items-center gap-1.5 text-sm font-bold text-[#2b170d]">
                          <span className="text-lg">{tool.emoji}</span>
                          {tool.name}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[#5d3a23]">
                          {unlocked ? `Tier ${tier}: ${tierCfg.name}` : `Unlocks Stage ${tool.unlockStage + 1}`}
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        {TOOL_TIERS.map((t) => (
                          <span
                            key={t.tier}
                            className="h-2.5 w-2.5 rounded-full border border-[#3b2113]/50"
                            style={{
                              backgroundColor: unlocked && tier >= t.tier ? t.accentHex : 'rgba(60,40,25,0.2)',
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#5d3a23]">
                        Spill Resist: {Math.round(tool.spillResistance * 100)}%
                      </span>
                      {!unlocked ? (
                        <button
                          type="button"
                          disabled={!stageOk || snap.totalRice < tool.unlockCost}
                          onClick={() => handleUnlockTool(tool.id)}
                          className="bamboo-btn bamboo-btn-emerald rounded-xl px-3 py-1 text-xs font-extrabold"
                        >
                          Unlock {formatRiceCompact(tool.unlockCost)}
                        </button>
                      ) : upgradeCost === null ? (
                        <span className="rounded-lg bg-[#8e44ad] px-2.5 py-1 text-[11px] font-bold text-white">
                          MAX COSMIC
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={snap.totalRice < upgradeCost}
                          onClick={() => handleUpgradeTier(tool.id)}
                          className="bamboo-btn bamboo-btn-active rounded-xl px-3 py-1 text-xs font-extrabold"
                        >
                          Tier {tier + 1}: {formatRiceCompact(upgradeCost)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Rice Varieties */}
          <section>
            <h3 className="font-display mb-2 text-sm font-bold tracking-wider text-[#3b2113] uppercase">
              Rice Varieties & Visual FX
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {RICE_VARIETIES.filter((v) => v.selectable).map((v) => {
                const unlocked = snap.unlockedVarieties.includes(v.id);
                const active = snap.activeVariety === v.id;
                const stageOk = snap.highestUnlockedStage >= v.unlockStage;
                return (
                  <div
                    key={v.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border-2 p-3 ${
                      active
                        ? 'border-[#7a4200] bg-[#ffe7a3]'
                        : 'border-[#6e4931] bg-[#f5e3c6]/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-7 w-7 shrink-0 rounded-full border-2 border-[#3b2113]/50 shadow-inner"
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${v.primaryColor}, ${v.secondaryColor})`,
                        }}
                      />
                      <div>
                        <div className="font-display text-sm font-bold text-[#2b170d]">
                          {v.name}
                        </div>
                        <div className="text-[11px] font-semibold text-[#5d3a23]">
                          {v.fxLabel} · {v.valueMultiplier}× value
                        </div>
                      </div>
                    </div>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleSelectVariety(v.id)}
                        className={`bamboo-btn rounded-xl px-3 py-1 text-xs font-extrabold ${
                          active ? 'bamboo-btn-active' : ''
                        }`}
                      >
                        {active ? 'Equipped' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!stageOk || snap.totalRice < v.unlockCost}
                        onClick={() => handleSelectVariety(v.id)}
                        className="bamboo-btn bamboo-btn-emerald rounded-xl px-3 py-1 text-xs font-extrabold"
                      >
                        {stageOk ? formatRiceCompact(v.unlockCost) : `Stage ${v.unlockStage + 1}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
