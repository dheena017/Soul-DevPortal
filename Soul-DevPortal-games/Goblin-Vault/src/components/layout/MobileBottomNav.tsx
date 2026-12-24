import React from 'react';
import {
  Award,
  BookOpen,
  ChevronRight,
  Crosshair,
  LayoutGrid,
  Music,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HeroArchetypeId } from '../../types/characters';
import type { HudSnapshot } from '../../types/game';
import { ALL_BESTIARY_ENTRIES } from '../../characters/heroes/bestiaryData';
import { getMusicTrackById } from '../../engine/musicTracks';
import { formatNumber } from '../../utils/format';

export type MobileSection =
  | 'dungeon'
  | 'traps'
  | 'goblins'
  | 'vault'
  | 'contracts'
  | 'more';

interface MobileBottomNavProps {
  activeSection: MobileSection;
  claimableContractCount: number;
  pendingPrestigeGems: number;
  isDesktopPreview: boolean;
  onSelectSection: (section: MobileSection) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  claimableContractCount,
  pendingPrestigeGems,
  isDesktopPreview,
  onSelectSection,
}) => {
  const moreAlerts = claimableContractCount + (pendingPrestigeGems > 0 ? 1 : 0);

  const navItems: {
    id: MobileSection;
    label: string;
    icon: React.ReactNode;
    alertCount?: number;
  }[] = [
    { id: 'dungeon', label: 'Dungeon', icon: <Swords className="h-5 w-5" /> },
    { id: 'traps', label: 'Traps', icon: <Crosshair className="h-5 w-5" /> },
    { id: 'goblins', label: 'Goblins', icon: <Users className="h-5 w-5" /> },
    { id: 'vault', label: 'Vault', icon: <Shield className="h-5 w-5" /> },
    {
      id: 'more',
      label: 'More',
      icon: <LayoutGrid className="h-5 w-5" />,
      alertCount: moreAlerts,
    },
  ];

  const isMoreActive = activeSection === 'more' || activeSection === 'contracts';

  return (
    <nav
      aria-label="Mobile game navigation"
      className={`${
        isDesktopPreview ? 'sticky bottom-0' : 'fixed bottom-0 inset-x-0'
      } z-30 border-t border-[#3A332C] bg-[#181512]/95 backdrop-blur-md pb-safe`}
    >
      <div className="grid grid-cols-5 items-stretch h-[58px]">
        {navItems.map((item) => {
          const active =
            item.id === 'more' ? isMoreActive : activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors cursor-pointer ${
                active
                  ? 'text-[#F5C768]'
                  : 'text-[#A89F91] hover:text-[#F4EFE6]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[2px] bg-[#E5A93B]"
                />
              )}
              <span className="relative">
                {item.icon}
                {item.alertCount && item.alertCount > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 font-mono-nums text-[9px] font-bold text-[#141210] bg-[#2EA06B] rounded px-1 leading-tight">
                    {item.alertCount}
                  </span>
                ) : null}
              </span>
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

interface MobileMoreMenuProps {
  snapshot: HudSnapshot;
  onOpenContracts: () => void;
  onOpenWaveIntel: () => void;
  onOpenMusicPlayer: () => void;
  onOpenBestiary: () => void;
  onOpenPrestige: () => void;
  onToggleSound: () => void;
  onOpenSettings: () => void;
}

export const MobileMoreMenu: React.FC<MobileMoreMenuProps> = ({
  snapshot,
  onOpenContracts,
  onOpenWaveIntel,
  onOpenMusicPlayer,
  onOpenBestiary,
  onOpenPrestige,
  onToggleSound,
  onOpenSettings,
}) => {
  const { state, gps, claimableContractCount, pendingPrestigeGems } = snapshot;
  const activeTrack = getMusicTrackById(state.settings.musicTrackId);

  let discoveredBestiary = 0;
  for (const entry of ALL_BESTIARY_ENTRIES) {
    const kills =
      entry.kind === 'boss'
        ? state.defeatedBossCounts[entry.id] ?? 0
        : state.defeatedHeroCounts[entry.id as HeroArchetypeId] ?? 0;
    if (kills > 0) discoveredBestiary += 1;
  }

  return (
    <div className="space-y-3">
      {/* Summary Strip */}
      <div className="rounded-lg border border-[#3A332C] bg-[#1D1A17] p-3.5 grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-[10px] text-[#A89F91]">Wave</div>
          <div className="font-mono-nums text-sm font-bold text-[#F4EFE6]">
            {state.waveNumber}
          </div>
        </div>
        <div className="border-x border-[#332D27]">
          <div className="text-[10px] text-[#A89F91]">Income</div>
          <div className="font-mono-nums text-sm font-bold text-[#F5C768]">
            +{formatNumber(gps)}/s
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#A89F91]">Vault HP</div>
          <div className="font-mono-nums text-sm font-bold text-[#2EA06B]">
            {state.vaultIntegrity}/{state.vaultMaxIntegrity}
          </div>
        </div>
      </div>

      {/* Action List */}
      <div className="rounded-lg border border-[#3A332C] bg-[#1D1A17] divide-y divide-[#332D27] overflow-hidden">
        <button
          type="button"
          onClick={onOpenContracts}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Award className="h-5 w-5 text-[#2EA06B] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Milestone Contracts
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                {claimableContractCount > 0
                  ? `${claimableContractCount} reward${claimableContractCount > 1 ? 's' : ''} ready to claim`
                  : 'Complete dungeon goals for Gold & Gems'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {claimableContractCount > 0 && (
              <span className="font-mono-nums text-xs font-bold text-[#2EA06B]">
                {claimableContractCount} Ready
              </span>
            )}
            <ChevronRight className="h-4 w-4 text-[#7D7468]" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenPrestige}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="h-5 w-5 text-[#A78BFA] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Prestige &amp; Vault Gems
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                {pendingPrestigeGems > 0
                  ? `+${formatNumber(pendingPrestigeGems)} Gems ready on rebirth`
                  : 'Permanent upgrades & Vault multipliers'}
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#7D7468] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenMusicPlayer}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Music className="h-5 w-5 text-[#F5C768] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Dungeon Jukebox
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                {activeTrack.number}/10 · {activeTrack.title} (
                {state.settings.musicEnabled ? 'Playing' : 'Paused'})
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#7D7468] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenWaveIntel}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Shield className="h-5 w-5 text-[#F87171] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Wave Command
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                Select farm wave, inspect modifiers &amp; bosses
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#7D7468] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenBestiary}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen className="h-5 w-5 text-[#E5A93B] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Enemy Bestiary
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                {discoveredBestiary}/{ALL_BESTIARY_ENTRIES.length} raiders &amp; bosses logged
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#7D7468] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            {state.settings.soundEnabled ? (
              <Volume2 className="h-5 w-5 text-[#2EA06B] shrink-0" />
            ) : (
              <VolumeX className="h-5 w-5 text-[#8A8175] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Sound Effects
              </div>
              <div className="text-xs text-[#A89F91]">
                {state.settings.soundEnabled ? 'Enabled' : 'Muted'}
              </div>
            </div>
          </div>
          <span
            className={`font-mono-nums text-xs font-bold ${
              state.settings.soundEnabled ? 'text-[#2EA06B]' : 'text-[#8A8175]'
            }`}
          >
            {state.settings.soundEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#24201C] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Settings className="h-5 w-5 text-[#C8BFB2] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Settings &amp; Career Ledger
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                Manual save, motion preferences &amp; stats
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#7D7468] shrink-0" />
        </button>
      </div>
    </div>
  );
};
