import React, { useState } from 'react';
import {
  Check,
  FastForward,
  Home,
  LayoutTemplate,
  Music,
  Pause,
  Play,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GameLayout, PersistentGameState } from '../../types/game';
import { LAYOUT_OPTIONS } from '../layout/layoutOptions';
import { getMusicTrackById } from '../../engine/musicTracks';
import { formatCurrency, formatGold } from '../../utils/format';

interface SettingsModalProps {
  state: PersistentGameState;
  isOnTitleScreen?: boolean;
  isPaused: boolean;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onSetMusicVolume: (volume: number) => void;
  onOpenMusicPlayer: () => void;
  onToggleReducedMotion: () => void;
  onSetLayout?: (layout: GameLayout) => void;
  onSaveNow: () => void;
  onReturnToTitle: () => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  state,
  isOnTitleScreen = false,
  isPaused,
  onTogglePause,
  onToggleSpeed,
  onToggleSound,
  onToggleMusic,
  onSetMusicVolume,
  onOpenMusicPlayer,
  onToggleReducedMotion,
  onSetLayout,
  onSaveNow,
  onReturnToTitle,
  onResetSave,
  onClose,
}) => {
  const volumePct = Math.round(state.settings.musicVolume * 100);
  const activeTrack = getMusicTrackById(state.settings.musicTrackId);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = () => {
    onSaveNow();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg border border-[#3A332C] bg-[#1D1A17] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3A332C] pb-3">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-bold text-[#F4EFE6]"
          >
            Dungeon Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded p-1 text-[#A89F91] hover:bg-[#26221E] hover:text-[#F4EFE6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Career Stats Ledger */}
        <div className="mt-4 rounded-md border border-[#3A332C] bg-[#141210] p-3.5 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
          <div>
            <div className="text-[#A89F91]">Lifetime Treasury</div>
            <div className="font-mono-nums font-semibold text-[#F5C768]">
              {formatCurrency(state.lifetimeGold)}
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Heroes Defeated</div>
            <div className="font-mono-nums font-semibold text-[#F4EFE6]">
              {formatGold(state.heroesDefeated)}
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Bosses Slain</div>
            <div className="font-mono-nums font-semibold text-[#F4EFE6]">
              {state.bossesDefeated}
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Prestige Rebirths</div>
            <div className="font-mono-nums font-semibold text-[#C084FC]">
              {state.prestigeCount}
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Best Defense Streak</div>
            <div className="font-mono-nums font-semibold text-[#2EA06B]">
              {state.bestStreak}
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Vault Breaches</div>
            <div className="font-mono-nums font-semibold text-[#F87171]">
              {state.heroesEscaped}
            </div>
          </div>
        </div>

        {/* Preferences */}
        <div className="mt-4 space-y-2.5 text-xs">
          {!isOnTitleScreen && (
            <div className="flex items-center justify-between rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5">
              <span className="font-medium text-[#F4EFE6]">Simulation</span>
              <button
                type="button"
                onClick={onTogglePause}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 font-semibold cursor-pointer ${
                  isPaused
                    ? 'bg-[#E5A93B] text-[#141210]'
                    : 'bg-[#2EA06B] text-[#141210]'
                }`}
              >
                {isPaused ? (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    Paused
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" />
                    Running
                  </>
                )}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#F4EFE6]">
              <FastForward className="h-3.5 w-3.5 text-[#E5A93B]" />
              Simulation Speed
            </span>
            <div
              className="inline-flex rounded border border-[#3A332C] bg-[#141210] p-0.5 gap-0.5"
              role="group"
              aria-label="Simulation speed"
            >
              {[1, 2].map((speed) => {
                const active = state.settings.simSpeed === speed;
                return (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => {
                      if (!active) onToggleSpeed();
                    }}
                    className={`rounded px-2.5 py-1 font-mono-nums font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E5A93B] text-[#141210]'
                        : 'text-[#A89F91] hover:text-[#F4EFE6]'
                    }`}
                  >
                    {speed}x
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#F4EFE6]">
              {state.settings.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#E5A93B]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#8A8175]" />
              )}
              Sound Effects
            </span>
            <button
              type="button"
              onClick={onToggleSound}
              className={`rounded px-3 py-1 font-semibold cursor-pointer ${
                state.settings.soundEnabled
                  ? 'bg-[#2EA06B] text-[#141210]'
                  : 'bg-[#171412] text-[#A89F91] border border-[#3A332C]'
              }`}
            >
              {state.settings.soundEnabled ? 'On' : 'Muted'}
            </button>
          </div>

          <div className="rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 font-medium text-[#F4EFE6]">
                  <Music className="h-3.5 w-3.5 text-[#E5A93B] shrink-0" />
                  <span>Dungeon Music</span>
                  <span className="font-mono-nums text-[11px] text-[#F5C768]">
                    {activeTrack.number}/10
                  </span>
                </div>
                <div className="text-[11px] text-[#A89F91] truncate mt-0.5">
                  {activeTrack.title}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMusicPlayer();
                  }}
                  className="rounded border border-[#E5A93B]/60 bg-[#171412] px-2.5 py-1 font-semibold text-[#F5C768] hover:bg-[#2E2822] cursor-pointer"
                >
                  Jukebox
                </button>
                <button
                  type="button"
                  onClick={onToggleMusic}
                  className={`rounded px-3 py-1 font-semibold cursor-pointer ${
                    state.settings.musicEnabled
                      ? 'bg-[#2EA06B] text-[#141210]'
                      : 'bg-[#171412] text-[#A89F91] border border-[#3A332C]'
                  }`}
                >
                  {state.settings.musicEnabled ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSetMusicVolume(state.settings.musicVolume > 0 ? 0 : 0.45)}
                aria-label={state.settings.musicVolume > 0 ? 'Mute music volume' : 'Restore music volume'}
                className="text-[#A89F91] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                {state.settings.musicVolume > 0 && state.settings.musicEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#E5A93B]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#7D7468]" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={volumePct}
                onChange={(e) => onSetMusicVolume(Number(e.target.value) / 100)}
                aria-label="Music volume"
                className="flex-1 accent-[#E5A93B] h-1.5 bg-[#141210] rounded-lg cursor-pointer"
              />
              <span className="w-8 text-right font-mono-nums text-[11px] font-semibold text-[#D6CEC2]">
                {volumePct}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5">
            <span className="font-medium text-[#F4EFE6]">Reduced Motion & Particles</span>
            <button
              type="button"
              onClick={onToggleReducedMotion}
              className={`rounded px-3 py-1 font-semibold cursor-pointer ${
                state.settings.reducedMotion
                  ? 'bg-[#E5A93B] text-[#141210]'
                  : 'bg-[#171412] text-[#A89F91] border border-[#3A332C]'
              }`}
            >
              {state.settings.reducedMotion ? 'Reduced' : 'Full'}
            </button>
          </div>

          {onSetLayout && (
            <div className="rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F4EFE6]">
                  <LayoutTemplate className="h-3.5 w-3.5 text-[#E5A93B]" />
                  Screen Layout
                </span>
                <span className="text-[10px] text-[#8A8175]">Press L to cycle · desktop only</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Screen layout">
                {LAYOUT_OPTIONS.map((opt) => {
                  const active = state.settings.layout === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSetLayout(opt.id)}
                      className={`flex items-start gap-2 rounded border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#E5A93B] bg-[#E5A93B]/15'
                          : 'border-[#3A332C] bg-[#171412] hover:border-[#E5A93B]/50'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 mt-0.5 shrink-0 ${active ? 'text-[#F5C768]' : 'text-[#A89F91]'}`}
                      />
                      <span className="min-w-0">
                        <span
                          className={`block font-semibold ${active ? 'text-[#F5C768]' : 'text-[#F4EFE6]'}`}
                        >
                          {opt.label}
                        </span>
                        <span className="block text-[10px] leading-snug text-[#A89F91]">
                          {opt.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 space-y-2.5">
          <div className={isOnTitleScreen ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#3A332C] bg-[#26221E] px-3 py-2 text-xs font-semibold text-[#F4EFE6] hover:border-[#E5A93B]/60 cursor-pointer"
            >
              {savedFeedback ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#2EA06B]" />
                  Saved
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Now
                </>
              )}
            </button>

            {isOnTitleScreen ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#3A332C] bg-[#26221E] px-3 py-2 text-xs font-semibold text-[#F4EFE6] hover:border-[#52473D] cursor-pointer"
              >
                Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSaveNow();
                  onClose();
                  onReturnToTitle();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#3A332C] bg-[#26221E] px-3 py-2 text-xs font-semibold text-[#F4EFE6] hover:border-[#52473D] cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                Title Screen
              </button>
            )}
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D94A38]/40 bg-[#261816] px-3 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#331E1B] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Progress
            </button>
          ) : (
            <div className="rounded-md border border-[#D94A38] bg-[#261816] p-3 text-center space-y-2">
              <p className="text-xs text-[#FCA5A5]">
                Erase all gold, floors, Relics, and Vault Gems permanently?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded bg-[#26221E] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="rounded bg-[#D94A38] px-3 py-1.5 text-xs font-bold text-[#F4EFE6] cursor-pointer"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
