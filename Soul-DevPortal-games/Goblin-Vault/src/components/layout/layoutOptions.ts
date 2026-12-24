import { Maximize2, PanelBottom, PanelLeft, PanelRight, type LucideIcon } from 'lucide-react';
import type { GameLayout } from '../../types/game';

export interface LayoutOption {
  id: GameLayout;
  label: string;
  hint: string;
  icon: LucideIcon;
}

export const LAYOUT_OPTIONS: LayoutOption[] = [
  { id: 'classic', label: 'Classic', hint: 'Dungeon left, management right', icon: PanelRight },
  { id: 'mirrored', label: 'Mirrored', hint: 'Management left, dungeon right', icon: PanelLeft },
  { id: 'stacked', label: 'Stacked', hint: 'Wide dungeon on top, panels below', icon: PanelBottom },
  { id: 'focus', label: 'Focus', hint: 'Full-screen dungeon, slide-out panel', icon: Maximize2 },
];

export function getLayoutOption(id: GameLayout): LayoutOption {
  return LAYOUT_OPTIONS.find((o) => o.id === id) ?? LAYOUT_OPTIONS[0];
}
