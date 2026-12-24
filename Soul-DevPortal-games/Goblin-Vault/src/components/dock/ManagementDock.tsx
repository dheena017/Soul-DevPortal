import React from 'react';
import type { GoblinRoleId } from '../../types/characters';
import type { TrapTypeId } from '../../types/elements';
import type { BuyMultiplier, DockTab, HudSnapshot } from '../../types/game';
import { FLOOR_BIOMES } from '../../elements/floors/floorData';
import { formatNumber } from '../../utils/format';
import { TrapsPanel } from './TrapsPanel';
import { GoblinsPanel } from './GoblinsPanel';
import { VaultPanel } from './VaultPanel';
import { ContractsPanel } from './ContractsPanel';

interface ManagementDockProps {
  snapshot: HudSnapshot;
  activeTab: DockTab;
  selectedSlotIndex: number;
  isMobileView?: boolean;
  onChangeTab: (tab: DockTab) => void;
  onSelectFloor: (floorIndex: number) => void;
  onSelectSlot: (slotIndex: number) => void;
  onSetBuyMultiplier: (mode: BuyMultiplier) => void;
  onBuildTrap: (floorIndex: number, slotIndex: number, trapId: TrapTypeId) => void;
  onUpgradeTrap: (floorIndex: number, slotIndex: number) => void;
  onRemoveTrap: (floorIndex: number, slotIndex: number) => void;
  onHireGoblin: (floorIndex: number, role: GoblinRoleId) => void;
  onUpgradeVault: () => void;
  onUpgradeTapPower: () => void;
  onClaimContract: (contractId: string) => void;
  onClaimAllContracts?: () => void;
}

const BUY_MODES: BuyMultiplier[] = [1, 10, 'MAX'];

export const ManagementDock: React.FC<ManagementDockProps> = ({
  snapshot,
  activeTab,
  selectedSlotIndex,
  isMobileView = false,
  onChangeTab,
  onSelectFloor,
  onSelectSlot,
  onSetBuyMultiplier,
  onBuildTrap,
  onUpgradeTrap,
  onRemoveTrap,
  onHireGoblin,
  onUpgradeVault,
  onUpgradeTapPower,
  onClaimContract,
  onClaimAllContracts,
}) => {
  const { state, claimableContractCount } = snapshot;
  const selectedFloor = state.floors[state.selectedFloorIndex] ?? state.floors[0];
  const biome = FLOOR_BIOMES[selectedFloor.depthIndex] ?? FLOOR_BIOMES[0];

  return (
    <aside className="flex flex-col rounded-lg border border-[#3A332C] bg-[#1D1A17] overflow-hidden h-full">
      {/* Floor Selector & Bulk-Buy Row */}
      <div className="border-b border-[#3A332C] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-[#F4EFE6] truncate">
              F{selectedFloor.depthIndex + 1} · {biome.name}
            </h2>
            <p className="text-[11px] text-[#A89F91] mt-0.5 truncate">
              {biome.stratum} · {formatNumber(biome.goldMultiplier)}x GP
            </p>
            <p
              className="text-[11px] font-medium mt-0.5 truncate"
              style={{ color: biome.trait.accentColor }}
            >
              {biome.trait.name}: {biome.trait.summary}
            </p>
          </div>

          {/* Bulk Buy Segmented Control */}
          <div
            className="flex items-center rounded-md bg-[#141210] p-0.5 border border-[#3A332C] shrink-0"
            role="group"
            aria-label="Bulk purchase amount"
          >
            {BUY_MODES.map((mode) => {
              const active = state.settings.buyMultiplier === mode;
              return (
                <button
                  key={String(mode)}
                  type="button"
                  onClick={() => onSetBuyMultiplier(mode)}
                  className={`px-2 py-1 text-[11px] font-mono-nums font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#E5A93B] text-[#141210]'
                      : 'text-[#A89F91] hover:text-[#F4EFE6]'
                  }`}
                >
                  {mode === 'MAX' ? 'Max' : `x${mode}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Floor Switcher (wraps cleanly across all 20 subterranean biomes) */}
        {state.floors.length > 1 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1 max-h-[64px] overflow-y-auto pr-0.5">
            {state.floors.map((f) => {
              const fBiome = FLOOR_BIOMES[f.depthIndex] ?? FLOOR_BIOMES[0];
              const isSelected = f.depthIndex === selectedFloor.depthIndex;
              return (
                <button
                  key={f.depthIndex}
                  type="button"
                  onClick={() => onSelectFloor(f.depthIndex)}
                  title={`Floor ${f.depthIndex + 1}: ${fBiome.name} (${fBiome.trait.name} — ${fBiome.trait.summary})`}
                  className={`px-2 py-0.5 text-[11px] font-mono-nums font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-[#E5A93B] bg-[#E5A93B]/15 text-[#F5C768]'
                      : 'border-[#3A332C] bg-[#26221E] text-[#A89F91] hover:text-[#F4EFE6]'
                  }`}
                >
                  F{f.depthIndex + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Dock Navigation Tabs (Desktop only — mobile uses fixed Bottom Nav) */}
      {!isMobileView && (
        <div className="grid grid-cols-4 border-b border-[#3A332C] bg-[#171412] p-1 gap-1">
          <button
            type="button"
            onClick={() => onChangeTab('traps')}
            className={`rounded py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'traps'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            Traps
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('goblins')}
            className={`rounded py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'goblins'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            Goblins
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('vault')}
            className={`rounded py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'vault'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            Vault
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('contracts')}
            className={`rounded py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'contracts'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            Contracts
            {claimableContractCount > 0 && (
              <span className="ml-1 font-mono-nums text-[#2EA06B]">
                ({claimableContractCount})
              </span>
            )}
          </button>
        </div>
      )}

      {/* Tab Body */}
      <div
        className={
          activeTab === 'traps' && !isMobileView
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 overflow-y-auto p-4'
        }
      >
        {activeTab === 'traps' && (
          <TrapsPanel
            state={state}
            floor={selectedFloor}
            selectedSlotIndex={selectedSlotIndex}
            pinControls={!isMobileView}
            onSelectSlot={onSelectSlot}
            onBuildTrap={onBuildTrap}
            onUpgradeTrap={onUpgradeTrap}
            onRemoveTrap={onRemoveTrap}
          />
        )}
        {activeTab === 'goblins' && (
          <GoblinsPanel
            state={state}
            floor={selectedFloor}
            onHireGoblin={onHireGoblin}
          />
        )}
        {activeTab === 'vault' && (
          <VaultPanel
            state={state}
            onUpgradeVault={onUpgradeVault}
            onUpgradeTapPower={onUpgradeTapPower}
          />
        )}
        {activeTab === 'contracts' && (
          <ContractsPanel
            state={state}
            onClaimContract={onClaimContract}
            onClaimAllContracts={onClaimAllContracts}
          />
        )}
      </div>
    </aside>
  );
};
