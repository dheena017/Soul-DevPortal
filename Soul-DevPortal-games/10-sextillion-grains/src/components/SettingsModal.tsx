import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { GraphicsQuality } from '../game/engine/config.ts';
import { HudSnapshot } from '../game/engine/GameEngine.ts';

interface SettingsModalProps {
  snap: HudSnapshot;
  onUpdate: (patch: {
    muted?: boolean;
    volume?: number;
    numberFormat?: 'full' | 'compact';
    graphicsQuality?: GraphicsQuality;
  }) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({ snap, onUpdate, onResetSave, onClose }: SettingsModalProps) {
  const { settings } = snap;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
      <div className="bamboo-panel flex w-full max-w-md flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b-2 border-[#5d4037]/50 px-5 py-3.5">
          <h2 className="font-display text-xl font-bold text-[#2b170d]">⚙ Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bamboo-btn flex h-9 w-9 items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5">
          {/* Audio */}
          <div className="rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-[#2b170d]">Audio SFX</span>
              <button
                type="button"
                onClick={() => onUpdate({ muted: !settings.muted })}
                className="bamboo-btn flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold"
              >
                {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {settings.muted ? 'Muted' : 'On'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => onUpdate({ volume: Number(e.target.value) })}
              className="w-full accent-[#8d6e63]"
            />
          </div>

          {/* Graphics Quality */}
          <div className="rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-3.5">
            <div className="font-display mb-2 text-sm font-bold text-[#2b170d]">
              3D Graphics Quality
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'medium', 'low'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdate({ graphicsQuality: q })}
                  className={`bamboo-btn rounded-xl py-1.5 text-xs font-extrabold uppercase ${
                    settings.graphicsQuality === q ? 'bamboo-btn-active' : ''
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Number Format */}
          <div className="rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-3.5">
            <div className="font-display mb-2 text-sm font-bold text-[#2b170d]">
              Rice Counter Display
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['full', 'compact'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onUpdate({ numberFormat: fmt })}
                  className={`bamboo-btn rounded-xl py-1.5 text-xs font-extrabold uppercase ${
                    settings.numberFormat === fmt ? 'bamboo-btn-active' : ''
                  }`}
                >
                  {fmt === 'full' ? 'Full Digits' : 'Compact (10Sx)'}
                </button>
              ))}
            </div>
          </div>

          {/* Reset Save */}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset all rice progress and monuments?')) {
                onResetSave();
              }
            }}
            className="bamboo-btn flex items-center justify-center gap-2 rounded-xl bg-red-200 py-2.5 text-xs font-extrabold text-red-900"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Save Data
          </button>
        </div>
      </div>
    </div>
  );
}
