import { Shield, Sparkles } from 'lucide-react';
import { formatRiceCompact } from '../game/engine/bigNumber.ts';
import { getHazardConfig } from '../game/engine/config.ts';
import { HudSnapshot } from '../game/engine/GameEngine.ts';

export interface FloatingGainBadge {
  id: number;
  text: string;
  xPercent: number;
  yPercent: number;
  color: string;
}

interface ViewportOverlaysProps {
  snap: HudSnapshot;
  floatingBadges: FloatingGainBadge[];
  stageFlash: boolean;
  onMitigateHazard: () => void;
  onSetShield: (active: boolean) => void;
  onTriggerGolden: () => void;
  onDismissGoal: () => void;
  onOpenCook: () => void;
}

export function ViewportOverlays({
  snap,
  floatingBadges,
  stageFlash,
  onMitigateHazard,
  onSetShield,
  onTriggerGolden,
  onDismissGoal,
  onOpenCook,
}: ViewportOverlaysProps) {
  const heightPct = Math.min(100, Math.round(snap.stageFillRatio * 100));
  const hazardCfg = snap.activeHazard ? getHazardConfig(snap.activeHazard.id) : null;
  const isShieldHazard =
    snap.activeHazard?.id === 'wind' || snap.activeHazard?.id === 'rain';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Stage Clear Cyan Shockwave Overlay Ring */}
      {stageFlash && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="stage-flash-ring h-64 w-64 rounded-full border-8 border-[#00e5ff] shadow-[0_0_80px_#00e5ff]" />
        </div>
      )}

      {/* Floating +Grains Pop Feedback */}
      {floatingBadges.map((b) => (
        <div
          key={b.id}
          className="float-pop font-display fixed text-lg font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] sm:text-xl"
          style={{ left: `${b.xPercent}%`, top: `${b.yPercent}%`, color: b.color }}
        >
          {b.text}
        </div>
      ))}

      {/* Golden Grain Alert Pill (clickable fallback for mobile/easy grab) */}
      {snap.goldenActive && (
        <div className="pointer-events-auto fixed top-24 left-1/2 -translate-x-1/2 sm:top-28">
          <button
            type="button"
            onClick={onTriggerGolden}
            className="bamboo-btn bamboo-btn-active font-display flex animate-bounce items-center gap-2 rounded-full px-5 py-2 text-sm font-bold text-[#3a1f00]"
          >
            <Sparkles className="h-4 w-4" />
            Golden Grain Spawned! Tap for 15s RUSH (5×)
          </button>
        </div>
      )}

      {/* Stage 1 subtle drag guide until first few drags */}
      {snap.totalDrags < 3 && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#ffe8b3]/60 bg-[#2a1910]/65 px-5 py-2 text-center text-sm font-bold text-[#fff4d8] backdrop-blur-sm">
          Drag or tap from Source Pile → {snap.containerName}!
        </div>
      )}

      {/* Right Side: Target Pile Height Gauge */}
      <div className="bamboo-panel-dark fixed right-3 bottom-32 flex flex-col items-center gap-1.5 rounded-2xl px-3 py-2.5 sm:right-5 sm:bottom-36">
        <span className="font-display text-[11px] font-bold tracking-wider text-[#f3d7b3] uppercase">
          {snap.containerName}
        </span>
        <div className="relative h-24 w-5 overflow-hidden rounded-full border-2 border-[#a87c52] bg-[#1f130d] sm:h-28">
          <div
            className="absolute inset-x-0 bottom-0 rounded-full transition-all duration-150"
            style={{
              height: `${heightPct}%`,
              background: snap.stageReady
                ? 'linear-gradient(180deg, #7df4ff, #00e5ff)'
                : 'linear-gradient(180deg, #fffdf2, #e6dec8)',
            }}
          />
        </div>
        <span className="font-mono-num text-xs font-bold text-[#fff8ee]">
          Height: {heightPct}%
        </span>
      </div>

      {/* Left Side: Interactive Hazard Alert & Action */}
      {snap.activeHazard && hazardCfg && (
        <div className="pointer-events-auto bamboo-panel-dark fixed bottom-32 left-3 flex flex-col gap-2 rounded-2xl border-2 border-[#ff6b4a] p-3 shadow-[0_0_24px_rgba(255,107,74,0.45)] sm:bottom-36 sm:left-5">
          <div className="flex items-center gap-2">
            <span className="text-xl">{hazardCfg.emoji}</span>
            <div>
              <div className="font-display text-sm font-bold text-[#ffcfbf]">
                {hazardCfg.alertLabel}
              </div>
              <div className="text-[11px] font-bold text-[#f3d7b3]/85">
                {Math.ceil(snap.activeHazard.remainingSec)}s left
              </div>
            </div>
          </div>

          {isShieldHazard ? (
            <button
              type="button"
              onPointerDown={() => onSetShield(true)}
              onPointerUp={() => onSetShield(false)}
              onPointerLeave={() => onSetShield(false)}
              onClick={onMitigateHazard}
              className="bamboo-btn bamboo-btn-cyan font-display flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Shield className="h-4 w-4" />
              {hazardCfg.actionLabel}
            </button>
          ) : (
            <button
              type="button"
              onClick={onMitigateHazard}
              className="bamboo-btn bamboo-btn-active font-display flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              {hazardCfg.emoji} {hazardCfg.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Goal Reached Celebration Banner (10^22 Rice Moon!) */}
      {snap.reachedGoal && !snap.goalBannerDismissed && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="bamboo-panel flex max-w-md flex-col items-center gap-4 rounded-3xl p-6 text-center">
            <div className="text-5xl">🌕✨</div>
            <h2 className="font-display text-2xl font-bold text-[#2f1b12]">
              10 SEXTILLION GRAINS!
            </h2>
            <p className="text-sm font-bold text-[#4a2b18]">
              You forged <strong>The Cosmic Rice Moon (10²²)</strong>! Cook your pile to claim the
              Planetary Rice Moon Monument and a permanent <strong>+1,000%</strong> cosmic bonus.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onDismissGoal();
                  onOpenCook();
                }}
                className="bamboo-btn bamboo-btn-cyan font-display rounded-xl px-5 py-2.5 text-sm font-bold"
              >
                🍚 Cook & Claim Trophy
              </button>
              <button
                type="button"
                onClick={onDismissGoal}
                className="bamboo-btn font-display rounded-xl px-5 py-2.5 text-sm font-bold"
              >
                Keep Playing ({formatRiceCompact(snap.totalRice)})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
