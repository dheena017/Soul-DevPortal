import type { PersistentGameState } from '../../types/game';
import type { ContractDef } from '../../types/progression';
import { countFloorGoblins } from '../../characters/goblins/goblinData';
import { CONTRACT_CATALOG } from './contractData';

export function getContractProgress(state: PersistentGameState, contract: ContractDef): number {
  switch (contract.metric) {
    case 'heroes_defeated':
      return state.heroesDefeated;
    case 'bosses_defeated':
      return state.bossesDefeated;
    case 'floors_unlocked':
      return state.floors.length;
    case 'lifetime_gold':
      return Math.floor(state.lifetimeGold);
    case 'synergies_triggered':
      return state.synergiesTriggered;
    case 'traps_built':
      return state.trapsBuiltTotal;
    case 'goblins_hired':
      return state.floors.reduce((sum, f) => sum + countFloorGoblins(f.goblins), 0);
    case 'prestige_count':
      return state.prestigeCount;
    default:
      return 0;
  }
}

export function isContractClaimable(state: PersistentGameState, contract: ContractDef): boolean {
  if (state.claimedContractIds.includes(contract.id)) return false;
  return getContractProgress(state, contract) >= contract.target;
}

export function countClaimableContracts(state: PersistentGameState): number {
  let count = 0;
  for (const c of CONTRACT_CATALOG) {
    if (isContractClaimable(state, c)) count++;
  }
  return count;
}
