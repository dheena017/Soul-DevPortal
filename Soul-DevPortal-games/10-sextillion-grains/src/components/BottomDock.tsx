import { ArrowRight, ArrowUpCircle, Lock, Rocket, Users, Utensils } from 'lucide-react';
import { formatRiceCompact } from '../game/engine/bigNumber.ts';
import { getToolTierConfig, STAGES, TOOLS, ToolId } from '../game/engine/config.ts';
import { HudSnapshot } from '../game/engine/GameEngine.ts';

interface BottomDockProps {
  snap: HudSnapshot;
  onSelectTool: (id: ToolId) => void;
  onUnlockTool: (id: ToolId) => void;
  onOpenUpgrade: () => void;
  onOpenAuto: () => void;
  onOpenCook: () => void;
  onNextStage: () => void;
}

export function BottomDock({
  snap,
  onSelectTool,
  onUnlockTool,
  onOpenUpgrade,
  onOpenAuto,
  onOpenCook,
  onNextStage,
}: BottomDockProps) {
  const isFinalStage = snap.stageIndex >= STAGES.length - 1;
  const hasCookable = snap.eligibleMonuments.length > 0;

  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 p-2 sm:p-3">
      <div className="bamboo-panel pointer-events-auto mx-auto flex w-full max-w-6xl flex-col gap-2 rounded-2xl p-2 sm:p-2.5">
        {/* Row 1: TOOLS */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="font-display hidden shrink-0 px-1.5 text-xs font-bold tracking-wider text-[#4d2f1e] uppercase sm:inline">
            Tools:
          </span>
          {TOOLS.map((tool) => {
            const unlocked = snap.unlockedTools.includes(tool.id);
            const active = snap.activeTool === tool.id;
            const tier = snap.toolTiers[tool.id] ?? 1;
            const tierCfg = getToolTierConfig(tier);
            const stageOk = snap.highestUnlockedStage >= tool.unlockStage;
            const canBuy = !unlocked && stageOk && snap.totalRice >= tool.unlockCost;

            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => (unlocked ? onSelectTool(tool.id) : onUnlockTool(tool.id))}
                disabled={!unlocked && !canBuy}
                title={
                  unlocked
                    ? `${tool.name} (${tierCfg.name})`
                    : stageOk
                      ? `Unlock for ${formatRiceCompact(tool.unlockCost)}`
                      : `Unlocks at Stage ${tool.unlockStage + 1}`
                }
                className={`bamboo-btn flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold sm:px-3 ${
                  active ? 'bamboo-btn-active' : canBuy ? 'bamboo-btn-emerald' : ''
                }`}
              >
                <span className="text-base leading-none">{unlocked ? tool.emoji : '🔒'}</span>
                <span className="font-display">{tool.shortName}</span>
                {unlocked ? (
                  <span
                    className="rounded px-1 py-0.5 text-[10px] font-black text-[#1e120a]"
                    style={{ backgroundColor: tierCfg.accentHex }}
                  >
                    {tierCfg.shortLabel}
                  </span>
                ) : !stageOk ? (
                  <span className="flex items-center gap-0.5 text-[10px] opacity-80">
                    <Lock className="h-3 w-3" />S{tool.unlockStage + 1}
                  </span>
                ) : (
                  <span className="text-[10px]">{formatRiceCompact(tool.unlockCost)}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Row 2: ACTIONS */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="font-display hidden px-1.5 text-xs font-bold tracking-wider text-[#4d2f1e] uppercase sm:inline">
              Actions:
            </span>
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="bamboo-btn font-display flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold sm:px-4 sm:text-sm"
            >
              <ArrowUpCircle className="h-4 w-4 text-[#6b3c00]" />
              Upgrade
            </button>

            <button
              type="button"
              onClick={onOpenAuto}
              className="bamboo-btn font-display flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold sm:px-4 sm:text-sm"
            >
              <Users className="h-4 w-4 text-[#1e5c8f]" />
              Hire Auto
              {snap.autoPerSecond > 0 && (
                <span className="rounded bg-[#3b261e]/20 px-1.5 text-[10px]">
                  +{formatRiceCompact(snap.autoPerSecond)}/s
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCook}
              className={`bamboo-btn font-display flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold sm:px-4 sm:text-sm ${
                hasCookable ? 'bamboo-btn-active' : ''
              }`}
            >
              <Utensils className="h-4 w-4 text-[#8c2d19]" />
              Cook Pile
              {snap.unlockedMonuments.length > 0 && (
                <span className="rounded bg-[#3b261e]/20 px-1.5 text-[10px]">
                  🏆 {snap.unlockedMonuments.length}/4
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onNextStage}
            disabled={!snap.stageReady || isFinalStage}
            className={`bamboo-btn font-display flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold sm:px-5 sm:text-sm ${
              snap.stageReady && !isFinalStage ? 'bamboo-btn-cyan' : ''
            }`}
          >
            <Rocket className="h-4 w-4" />
            {isFinalStage ? 'RICE MOON (MAX)' : 'NEXT STAGE'}
            {!isFinalStage && <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </footer>
  );
}
