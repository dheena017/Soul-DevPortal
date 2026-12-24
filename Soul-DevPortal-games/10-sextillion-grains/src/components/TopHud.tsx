import { Flame, Settings, Sparkles, Zap } from 'lucide-react';
import { formatRice, GOAL_GRAINS } from '../game/engine/bigNumber.ts';
import { getVarietyConfig, STAGES } from '../game/engine/config.ts';
import { HudSnapshot } from '../game/engine/GameEngine.ts';

interface TopHudProps {
  snap: HudSnapshot;
  onOpenSettings: () => void;
  onCycleVariety: () => void;
  onJumpStage: (idx: number) => void;
}

export function TopHud({ snap, onOpenSettings, onCycleVariety, onJumpStage }: TopHudProps) {
  const mode = snap.settings.numberFormat;
  const riceStr = formatRice(snap.totalRice, mode);
  const goalStr = formatRice(GOAL_GRAINS, mode);
  const pct = Math.min(100, Math.round(snap.stageFillRatio * 100));
  const varietyCfg = getVarietyConfig(snap.activeVariety);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-1.5 p-2.5 sm:p-3">
      <div className="bamboo-panel pointer-events-auto mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4">
        {/* Left: Settings + Main Rice Counter */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="bamboo-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          >
            <Settings className="h-5 w-5 text-[#3b2113]" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-display text-xs font-bold tracking-wider text-[#522e18] uppercase">
                RICE:
              </span>
              <span className="font-mono-num truncate text-sm font-bold text-[#24130a] sm:text-base">
                {riceStr}
              </span>
              <span className="font-mono-num hidden text-xs font-semibold text-[#5d3a23] lg:inline">
                / {goalStr}
              </span>
            </div>

            {/* Stage progress bar */}
            <div className="mt-1 flex items-center gap-2">
              <div className="h-3.5 w-32 overflow-hidden rounded-full border-2 border-[#4d2f1e] bg-[#3b261e]/80 sm:w-52 md:w-64">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${pct}%`,
                    background: snap.stageReady
                      ? 'linear-gradient(90deg, #00e5ff, #7df4ff)'
                      : 'linear-gradient(90deg, #ffd700, #ffa500)',
                  }}
                />
              </div>
              <span className="font-display truncate text-xs font-bold text-[#3b2113] sm:text-sm">
                Stage {snap.stageIndex + 1}/8: {snap.stageName}
              </span>
              <span className="hidden rounded-md bg-[#4d2f1e]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#3b2113] sm:inline">
                {snap.zoomLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Active Variety + Combo + Rush badges */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onCycleVariety}
            title="Switch active rice variety"
            className="bamboo-btn hidden items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold md:flex"
          >
            <span
              className="h-3 w-3 rounded-full border border-[#3b2113]/60"
              style={{ backgroundColor: varietyCfg.primaryColor }}
            />
            {varietyCfg.shortName}
            <Sparkles className="h-3.5 w-3.5 text-[#7a4200]" />
          </button>

          <div
            className={`font-display flex items-center gap-1 rounded-xl border-2 px-2.5 py-1.5 text-xs font-bold shadow-md sm:text-sm ${
              snap.comboMultiplier > 1.5
                ? 'border-[#7a2800] bg-gradient-to-b from-[#ff9800] to-[#e65100] text-white'
                : 'border-[#5d4037] bg-[#3b261e]/85 text-[#f6e3c5]'
            }`}
          >
            <Flame className="h-4 w-4" />
            COMBO x{snap.comboMultiplier.toFixed(1)}
          </div>

          {snap.rushRemainingSec > 0 && (
            <div className="font-display flex animate-pulse items-center gap-1 rounded-xl border-2 border-[#785100] bg-gradient-to-b from-[#ffe966] to-[#ff9800] px-2.5 py-1.5 text-xs font-bold text-[#3a1f00] shadow-lg sm:text-sm">
              <Zap className="h-4 w-4 fill-current" />
              RUSH: {Math.ceil(snap.rushRemainingSec)}s
            </div>
          )}
        </div>
      </div>

      {/* Compact Stage Quick-Jump Ribbon (for unlocked stages) */}
      {snap.highestUnlockedStage > 0 && (
        <div className="pointer-events-auto mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto rounded-full border border-[#8d6e63]/60 bg-[#2a1a12]/70 px-2 py-1 backdrop-blur-sm">
          {STAGES.map((st) => {
            const unlocked = st.index <= snap.highestUnlockedStage;
            const active = st.index === snap.stageIndex;
            return (
              <button
                key={st.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onJumpStage(st.index)}
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition ${
                  active
                    ? 'bg-[#00e5ff] text-[#022b33]'
                    : unlocked
                      ? 'bg-[#c89b6e]/30 text-[#faf0dc] hover:bg-[#c89b6e]/60'
                      : 'cursor-not-allowed text-[#a89888]/45'
                }`}
              >
                {st.index + 1}. {st.shortName}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
