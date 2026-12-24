import React, { useState } from 'react';
import { Award, Check, CheckCircle2, Sparkles } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import { CONTRACT_CATALOG } from '../../progression/contracts/contractData';
import {
  countClaimableContracts,
  getContractProgress,
  isContractClaimable,
} from '../../progression/contracts/contractLogic';
import { formatCurrency, formatGold } from '../../utils/format';

interface ContractsPanelProps {
  state: PersistentGameState;
  onClaimContract: (contractId: string) => void;
  onClaimAllContracts?: () => void;
}

type FilterTab = 'all' | 'ready' | 'active' | 'completed';

export const ContractsPanel: React.FC<ContractsPanelProps> = ({
  state,
  onClaimContract,
  onClaimAllContracts,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const claimableCount = countClaimableContracts(state);

  const filteredContracts = CONTRACT_CATALOG.filter((contract) => {
    const claimed = state.claimedContractIds.includes(contract.id);
    const ready = isContractClaimable(state, contract);
    if (filter === 'ready') return ready;
    if (filter === 'active') return !claimed && !ready;
    if (filter === 'completed') return claimed;
    return true;
  });

  // Sort: claimable first, then active progress, then claimed
  const sortedContracts = [...filteredContracts].sort((a, b) => {
    const aClaimed = state.claimedContractIds.includes(a.id);
    const bClaimed = state.claimedContractIds.includes(b.id);
    const aReady = isContractClaimable(state, a);
    const bReady = isContractClaimable(state, b);
    if (aReady !== bReady) return aReady ? -1 : 1;
    if (aClaimed !== bClaimed) return aClaimed ? 1 : -1;
    return 0;
  });

  return (
    <div className="space-y-5">

      {/* Milestone Contracts Section */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4EFE6]">
            <Award className="h-3.5 w-3.5 text-[#E5A93B]" />
            Milestone Contracts ({state.claimedContractIds.length}/{CONTRACT_CATALOG.length})
          </div>

          {claimableCount > 0 && onClaimAllContracts && (
            <button
              type="button"
              onClick={onClaimAllContracts}
              className="inline-flex items-center gap-1 rounded bg-[#2EA06B] px-2.5 py-1 text-[11px] font-bold text-[#141210] hover:bg-[#38B87C] transition-colors cursor-pointer shadow-sm"
            >
              <Sparkles className="h-3 w-3" />
              Claim All ({claimableCount})
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="grid grid-cols-4 gap-1 mb-3 rounded-md bg-[#1C1814] p-1 border border-[#3A332C]">
          {(['all', 'ready', 'active', 'completed'] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`py-1 rounded text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                filter === tab
                  ? 'bg-[#E5A93B] text-[#141210]'
                  : 'text-[#A89F91] hover:text-[#F4EFE6]'
              }`}
            >
              {tab === 'ready' ? `Ready (${claimableCount})` : tab}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {sortedContracts.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#8A8175] border border-dashed border-[#3A332C] rounded-lg">
              No contracts found in this view.
            </div>
          ) : (
            sortedContracts.map((contract) => {
              const claimed = state.claimedContractIds.includes(contract.id);
              const progress = Math.min(contract.target, getContractProgress(state, contract));
              const pct = Math.min(100, (progress / contract.target) * 100);
              const ready = isContractClaimable(state, contract);

              return (
                <div
                  key={contract.id}
                  className={`rounded-md border p-3 transition-colors ${
                    ready
                      ? 'border-[#2EA06B] bg-[#1B2620] shadow-[0_4px_16px_rgba(46,160,107,0.15)]'
                      : 'border-[#3A332C] bg-[#26221E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F4EFE6] flex items-center gap-1.5">
                        {contract.title}
                        {ready && <CheckCircle2 className="h-3.5 w-3.5 text-[#2EA06B]" />}
                      </div>
                      <div className="text-[11px] text-[#A89F91] mt-0.5">
                        {contract.description}
                      </div>
                    </div>
                    <div className="text-right font-mono-nums text-[11px] shrink-0">
                      <div className="text-[#F5C768]">+{formatCurrency(contract.rewardGold)}</div>
                      {contract.rewardGems > 0 && (
                        <div className="text-[#C084FC]">+{contract.rewardGems} Gems</div>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141210]">
                        <div
                          className="h-full transition-all duration-150"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: claimed || ready ? '#2EA06B' : '#E5A93B',
                          }}
                        />
                      </div>
                      <div className="mt-1 font-mono-nums text-[10px] text-[#A89F91]">
                        {formatGold(progress)} / {formatGold(contract.target)}
                      </div>
                    </div>

                    {claimed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2EA06B] whitespace-nowrap">
                        <Check className="h-3.5 w-3.5" />
                        Claimed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onClaimContract(contract.id)}
                        disabled={!ready}
                        className={`rounded px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          ready
                            ? 'bg-[#2EA06B] text-[#141210] hover:bg-[#38B87C] cursor-pointer shadow-sm'
                            : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
                        }`}
                      >
                        Claim
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
