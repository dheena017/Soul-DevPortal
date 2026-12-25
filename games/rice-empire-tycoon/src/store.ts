import { useSyncExternalStore } from 'react';
import { Game } from './systems/game';

export const game = new Game();
/** Redraws the component whenever the game changes, about seven times a second. */
export function useGame(): Game { useSyncExternalStore(game.subscribe, game.snapshot); return game; }
export type Panel = 'shop' | 'research' | 'upgrades' | 'recipes' | 'menu' | 'unlocks' | 'boxes' | 'map' | 'prestige' | 'rivals' | 'trophies' | 'gift' | 'settings' | 'machines';
