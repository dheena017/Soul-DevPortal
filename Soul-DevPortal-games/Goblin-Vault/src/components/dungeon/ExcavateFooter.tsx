import React from 'react';
import { Flame, Pickaxe } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import { FLOOR_BIOMES, getExcavationCost } from '../../elements/floors/floorData';
import { formatCurrency, formatNumber } from '../../utils/format';

interface ExcavateFooterProps {
  state: PersistentGameState;
  isMobileView?: boolean;
  onExcavate: () => void;
  onActivateFrenzy: () => void;
}

export const ExcavateFooter: React.FC<ExcavateFooterProps> = ({
  state,
  isMobileView = false,
  onExcavate,
  onActivateFrenzy,
}) => {
  const nextIndex = state.floors.length;
  const nextBiome = FLOOR_BIOMES[nextIndex];
  const excavateCost = nextBiome
    ? getExcavationCost(nextIndex, state.prestigeUpgrades.cheap_dynamite ?? 0)
    : 0;
  const canExcavate = Boolean(nextBiome) && state.gold >= excavateCost;

  const frenzyActive = state.frenzyRemaining > 0;
  const frenzyReady = state.frenzyCharge >= 100 && !frenzyActive;

  return (
    <div
      className={`rounded-b-lg border-x border-b border-[#3A332C] bg-[#1D1A17] p-3 sm:p-4 grid gap-3 sm:gap-4 items-center ${
        isMobileView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]'
      }`}
    >
      {/* Torchlight Frenzy Overdrive */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-[#F4EFE6]">
              {frenzyActive ? 'Torchlight Frenzy Active' : 'Torchlight Frenzy'}
            </span>
            <span className="font-mono-nums text-[#E5A93B]">
              {frenzyActive
                ? `${Math.ceil(state.frenzyRemaining)}s · 2x Speed & Gold`
                : `${Math.floor(state.frenzyCharge)}%`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#141210]">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: frenzyActive
                  ? `${(state.frenzyRemaining / 20) * 100}%`
                  : `${state.frenzyCharge}%`,
                backgroundColor: frenzyActive ? '#D94A38' : '#E5A93B',
              }}
            />
          </div>
        </div>

        {(frenzyReady || frenzyActive) && (
          <button
            type="button"
            onClick={onActivateFrenzy}
            disabled={!frenzyReady}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              frenzyReady
                ? 'bg-[#D94A38] text-[#F4EFE6] hover:bg-[#EA5B49] cursor-pointer'
                : 'border border-[#3A332C] bg-[#26221E] text-[#A89F91] cursor-not-allowed'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {frenzyActive ? 'Active' : 'Ignite 2x'}
          </button>
        )}
      </div>

      {/* Excavate Deeper Floor (20 Unique Subterranean Biomes) */}
      <div
        className={`flex items-center justify-between gap-3 ${
          isMobileView
            ? 'border-t border-[#3A332C] pt-3'
            : 'border-t border-[#3A332C] pt-3 md:border-t-0 md:pt-0 md:border-l md:pl-4'
        }`}
      >
        {nextBiome ? (
          <>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F4EFE6]">
                F{nextIndex + 1}/{FLOOR_BIOMES.length}: {nextBiome.name}
              </div>
              <div className="text-[11px] text-[#A89F91] mt-0.5 leading-snug">
                {formatNumber(nextBiome.goldMultiplier)}x GP ·{' '}
                <span style={{ color: nextBiome.trait.accentColor }}>
                  {nextBiome.trait.name} ({nextBiome.trait.summary})
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onExcavate}
              disabled={!canExcavate}
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                canExcavate
                  ? 'bg-[#E5A93B] text-[#141210] hover:bg-[#F5C768] cursor-pointer'
                  : 'border border-[#3A332C] bg-[#26221E] text-[#A89F91] cursor-not-allowed'
              }`}
            >
              <Pickaxe className="h-3.5 w-3.5" />
              Excavate · <span className="font-mono-nums">{formatCurrency(excavateCost)}</span>
            </button>
          </>
        ) : (
          <div className="text-xs text-[#F5C768] font-medium">
            All {FLOOR_BIOMES.length} subterranean biomes excavated! Prestige to multiply Vault Gem yields.
          </div>
        )}
      </div>
    </div>
  );
};
