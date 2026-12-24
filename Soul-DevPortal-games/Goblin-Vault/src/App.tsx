import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { PanelRightOpen, X } from 'lucide-react';
import type { DockTab, GameLayout, ScreenMode } from './types/game';
import { GAME_LAYOUTS } from './types/game';
import { DungeonHeaderBar } from './components/dungeon/DungeonHeaderBar';
import { QuickStartHint } from './components/dungeon/QuickStartHint';
import { hasSavedGame } from './engine/storage';
import { useGameEngine } from './hooks/useGameEngine';
import { TitleScreen } from './components/layout/TitleScreen';
import { TopHudBar } from './components/layout/TopHudBar';
import {
  MobileBottomNav,
  MobileMoreMenu,
  type MobileSection,
} from './components/layout/MobileBottomNav';
import { SpellActionBar } from './components/dungeon/SpellActionBar';
import { ExcavateFooter } from './components/dungeon/ExcavateFooter';
import { DungeonCanvas } from './canvas/DungeonCanvas';
import { ManagementDock } from './components/dock/ManagementDock';
import { OfflineEarningsModal } from './components/modals/OfflineEarningsModal';
import { PrestigeModal } from './components/modals/PrestigeModal';
import { ChestRewardModal } from './components/modals/ChestRewardModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { EnemyBestiaryModal } from './components/modals/EnemyBestiaryModal';
import { WaveIntelModal } from './components/modals/WaveIntelModal';
import { MusicPlayerModal } from './components/modals/MusicPlayerModal';

const HINT_DISMISSED_KEY = 'goblin_vault_quickstart_dismissed_v1';

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('TITLE_MENU');
  const [activeTab, setActiveTab] = useState<DockTab>('traps');
  const [mobileSection, setMobileSection] = useState<MobileSection>('dungeon');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState(false);

  const [showWaveIntel, setShowWaveIntel] = useState(false);
  const [showBestiary, setShowBestiary] = useState(false);
  const [showMusicPlayer, setShowMusicPlayer] = useState(false);
  const [showPrestige, setShowPrestige] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [focusDrawerOpen, setFocusDrawerOpen] = useState(false);
  const [hintDismissed, setHintDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HINT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const isMobileView = isCompactViewport;

  const isPlaying = screen === 'PLAYING' && !isPaused;
  const { snapshot, stateRef, runtimeRef, actions } = useGameEngine(isPlaying);

  useEffect(() => {
    const handleResize = () => {
      setIsCompactViewport(window.innerWidth < 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const removeNativeTitleTooltips = (root: ParentNode = document) => {
      root.querySelectorAll('[title]').forEach((element) => {
        element.removeAttribute('title');
      });
    };

    removeNativeTitleTooltips();

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node instanceof HTMLElement) {
            removeNativeTitleTooltips(node);
            if (node.hasAttribute('title')) node.removeAttribute('title');
          }
        }
        if (mutation.type === 'attributes' && mutation.target instanceof HTMLElement) {
          mutation.target.removeAttribute('title');
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['title'],
    });

    return () => observer.disconnect();
  }, []);

  const handleSelectMobileSection = useCallback((section: MobileSection) => {
    setMobileSection(section);
    if (
      section === 'traps' ||
      section === 'goblins' ||
      section === 'vault' ||
      section === 'contracts'
    ) {
      setActiveTab(section);
    }
  }, []);

  const handleTriggerPrestigeRebirth = useCallback(() => {
    actions.triggerPrestigeRebirth(1);
    setShowPrestige(false);
  }, [actions]);

  // Dev-only console hooks for testing (e.g. __goblinVault.grantTestBoost()); stripped from production builds
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__goblinVault = actions;
    }
  }, [actions]);

  const layout: GameLayout = snapshot.state.settings.layout ?? 'classic';
  const { setLayout } = actions;
  const cycleLayout = useCallback(() => {
    const idx = GAME_LAYOUTS.indexOf(layout);
    setLayout(GAME_LAYOUTS[(idx + 1) % GAME_LAYOUTS.length]);
  }, [layout, setLayout]);

  // Desktop keyboard shortcuts: L = cycle layout, M = toggle panel (Focus), Esc = close panel
  useEffect(() => {
    if (screen !== 'PLAYING' || isMobileView) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'l' || e.key === 'L') {
        cycleLayout();
      } else if ((e.key === 'm' || e.key === 'M') && layout === 'focus') {
        setFocusDrawerOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setFocusDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, isMobileView, cycleLayout, layout]);

  const openDockTab = useCallback(
    (tab: DockTab) => {
      setActiveTab(tab);
      if (isMobileView) setMobileSection(tab);
      else if (layout === 'focus') setFocusDrawerOpen(true);
    },
    [isMobileView, layout]
  );

  const combatGlow =
    snapshot.state.frenzyRemaining > 0
      ? 'shadow-[0_0_28px_rgba(217,74,56,0.32)] ring-1 ring-[#D94A38]/70'
      : snapshot.state.goldRushRemaining > 0
        ? 'shadow-[0_0_28px_rgba(253,224,71,0.28)] ring-1 ring-[#FDE047]/65'
        : '';

  const headerBar = (
    <DungeonHeaderBar
      snapshot={snapshot}
      onOpenWaveIntel={() => setShowWaveIntel(true)}
      onOpenVaultTab={() => openDockTab('vault')}
      onToggleAutoAdvance={actions.toggleAutoAdvanceWave}
      onStartNextWaveNow={actions.startNextWaveNow}
    />
  );

  const quickStartHint = !hintDismissed ? (
    <QuickStartHint
      state={snapshot.state}
      onJumpToTrapSlot={() => {
        const firstEmpty = snapshot.state.floors[0]?.trapSlots.findIndex((s) => !s.trapId) ?? -1;
        actions.selectFloor(0);
        if (firstEmpty >= 0) setSelectedSlotIndex(firstEmpty);
        openDockTab('traps');
      }}
      onJumpToGoblins={() => openDockTab('goblins')}
      onDismiss={() => {
        setHintDismissed(true);
        try {
          localStorage.setItem(HINT_DISMISSED_KEY, '1');
        } catch {
          // ignore storage errors
        }
      }}
    />
  ) : null;

  const renderCanvas = () => (
    <DungeonCanvas
      stateRef={stateRef}
      runtimeRef={runtimeRef}
      floorCount={snapshot.state.floors.length}
      expandToFill
      selectedFloorIndex={snapshot.state.selectedFloorIndex}
      selectedSlotIndex={selectedSlotIndex}
      onSelectFloor={actions.selectFloor}
      onSelectTrapSlot={(floorIdx, slotIdx) => {
        actions.selectFloor(floorIdx);
        setSelectedSlotIndex(slotIdx);
        openDockTab('traps');
      }}
      onTapHero={actions.tapHeroById}
      onCollectCoin={actions.collectCoinById}
      onOpenChest={actions.openChestById}
    />
  );

  const renderDock = () => (
    <ManagementDock
      snapshot={snapshot}
      activeTab={activeTab}
      selectedSlotIndex={selectedSlotIndex}
      onChangeTab={setActiveTab}
      onSelectFloor={actions.selectFloor}
      onSelectSlot={setSelectedSlotIndex}
      onSetBuyMultiplier={actions.setBuyMultiplier}
      onBuildTrap={actions.buildTrap}
      onUpgradeTrap={actions.upgradeTrap}
      onRemoveTrap={actions.removeTrap}
      onHireGoblin={actions.hireGoblin}
      onUpgradeVault={actions.upgradeVault}
      onUpgradeTapPower={actions.upgradeTapPower}
      onClaimContract={actions.claimContract}
      onClaimAllContracts={actions.claimAllContracts}
    />
  );

  /** Header + canvas + spell bar + excavate footer, used by classic/mirrored/focus. */
  const renderDungeonColumn = (extraCanvasOverlay?: React.ReactNode) => (
    <section className="flex flex-col min-w-0 min-h-0 h-full">
      {headerBar}
      {quickStartHint}
      <div className="relative flex-1 min-h-0 flex flex-col rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <div
          className={`flex-1 min-h-0 overflow-y-auto rounded-t-lg border-x border-t border-[#3A332C] bg-[#0D0B09] transition-shadow duration-300 ${combatGlow}`}
        >
          {renderCanvas()}
        </div>
        {extraCanvasOverlay}
        <SpellActionBar snapshot={snapshot} onCastSpell={actions.castSpell} />
        <ExcavateFooter
          state={snapshot.state}
          onExcavate={actions.excavateNextFloor}
          onActivateFrenzy={actions.activateFrenzy}
        />
      </div>
    </section>
  );

  const renderDesktopLayout = () => {
    if (layout === 'stacked') {
      return (
        <main className="w-full flex-1 min-h-0 px-3 lg:px-4 py-3 grid grid-rows-[minmax(0,1.25fr)_minmax(0,1fr)] gap-3">
          <section className="flex flex-col min-w-0 min-h-0">
            {headerBar}
            {quickStartHint}
            <div
              className={`flex-1 min-h-0 overflow-y-auto rounded-lg border border-[#3A332C] bg-[#0D0B09] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-shadow duration-300 ${combatGlow}`}
            >
              {renderCanvas()}
            </div>
          </section>
          <section className="min-h-0 grid grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-3">
            <div className="min-h-0 overflow-y-auto flex flex-col rounded-lg border-t border-[#3A332C] shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
              <div className="rounded-t-lg border-x border-[#3A332C] bg-[#171412] px-4 py-2 font-display text-xs font-bold tracking-wide text-[#F5C768]">
                Command Post
              </div>
              <SpellActionBar snapshot={snapshot} onCastSpell={actions.castSpell} />
              <ExcavateFooter
                state={snapshot.state}
                isMobileView
                onExcavate={actions.excavateNextFloor}
                onActivateFrenzy={actions.activateFrenzy}
              />
            </div>
            <div className="min-h-0 min-w-0">{renderDock()}</div>
          </section>
        </main>
      );
    }

    if (layout === 'focus') {
      return (
        <main className="relative w-full flex-1 min-h-0 px-3 lg:px-4 py-3 flex">
          <div className="flex-1 min-w-0 min-h-0">
            {renderDungeonColumn(
              <button
                type="button"
                onClick={() => setFocusDrawerOpen((open) => !open)}
                aria-expanded={focusDrawerOpen}
                className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-md border border-[#E5A93B]/60 bg-[#1D1A17]/90 px-3 py-1.5 text-xs font-bold text-[#F5C768] shadow-lg backdrop-blur hover:bg-[#26221E] transition-colors cursor-pointer"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
                {focusDrawerOpen ? 'Hide Panel' : 'Manage'}
                <kbd className="ml-1 rounded border border-[#3A332C] px-1 font-mono-nums text-[10px] text-[#A89F91]">M</kbd>
              </button>
            )}
          </div>

          {/* Slide-out management drawer */}
          <div
            className={`fixed inset-0 z-30 bg-black/40 transition-opacity duration-200 ${
              focusDrawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            onClick={() => setFocusDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            className={`fixed right-0 top-0 bottom-0 z-40 w-[400px] max-w-[92vw] p-3 transition-transform duration-300 ease-out ${
              focusDrawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
            aria-hidden={!focusDrawerOpen}
            inert={!focusDrawerOpen}
          >
            <div className="relative h-full flex flex-col [&>aside]:flex-1 [&>aside]:min-h-0">
              {focusDrawerOpen && (
                <button
                  type="button"
                  onClick={() => setFocusDrawerOpen(false)}
                  aria-label="Close management panel"
                  className="absolute -left-10 top-2 rounded-md border border-[#3A332C] bg-[#1D1A17] p-1.5 text-[#A89F91] hover:text-[#F4EFE6] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {renderDock()}
            </div>
          </div>
        </main>
      );
    }

    const mirrored = layout === 'mirrored';
    return (
      <main
        className={`w-full flex-1 min-h-0 px-3 lg:px-4 py-3 grid gap-4 items-stretch ${
          mirrored
            ? 'grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]'
            : 'grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]'
        }`}
      >
        {mirrored ? (
          <>
            <section className="min-w-0 min-h-0 h-full">{renderDock()}</section>
            {renderDungeonColumn()}
          </>
        ) : (
          <>
            {renderDungeonColumn()}
            <section className="min-w-0 min-h-0 h-full">{renderDock()}</section>
          </>
        )}
      </main>
    );
  };

  return (
    <>
      {screen === 'TITLE_MENU' ? (
        <TitleScreen
          hasSave={hasSavedGame()}
          onStartGame={() => {
            setIsPaused(false);
            setScreen('PLAYING');
          }}
          onOpenSettings={() => setShowSettings(true)}
        />
      ) : (
    <div
      className={`min-h-screen flex flex-col bg-[#141210] text-[#F4EFE6] ${
        isMobileView ? '' : 'h-dvh overflow-hidden'
      }`}
    >
      <div className="flex flex-1 flex-col min-h-0">
        <TopHudBar
          snapshot={snapshot}
          isMobileView={isMobileView}
          onOpenWaveIntel={() => setShowWaveIntel(true)}
          onOpenBestiary={() => setShowBestiary(true)}
          onOpenPrestige={() => setShowPrestige(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenContracts={() => openDockTab('contracts')}
          onOpenAllChests={actions.openAllChests}
          onCycleLayout={isMobileView ? undefined : cycleLayout}
        />

        {isMobileView ? (
          <main className="flex-1 w-full px-3 pt-2.5 pb-[74px]">
            {mobileSection === 'dungeon' && (
              <section className="flex flex-col min-w-0">
                {headerBar}
                {quickStartHint}
                <div
                  className={`max-h-[52dvh] overflow-y-auto rounded-t-lg border-x border-t border-[#3A332C] bg-[#141210] transition-shadow duration-300 ${
                    snapshot.state.frenzyRemaining > 0
                      ? 'shadow-[0_0_24px_rgba(217,74,56,0.32)] ring-1 ring-[#D94A38]/70'
                      : snapshot.state.goldRushRemaining > 0
                        ? 'shadow-[0_0_24px_rgba(253,224,71,0.28)] ring-1 ring-[#FDE047]/65'
                        : 'shadow-[0_10px_28px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <DungeonCanvas
                    stateRef={stateRef}
                    runtimeRef={runtimeRef}
                    floorCount={snapshot.state.floors.length}
                    selectedFloorIndex={snapshot.state.selectedFloorIndex}
                    selectedSlotIndex={selectedSlotIndex}
                    onSelectFloor={actions.selectFloor}
                    onSelectTrapSlot={(floorIdx, slotIdx) => {
                      actions.selectFloor(floorIdx);
                      setSelectedSlotIndex(slotIdx);
                      handleSelectMobileSection('traps');
                    }}
                    onTapHero={actions.tapHeroById}
                    onCollectCoin={actions.collectCoinById}
                    onOpenChest={actions.openChestById}
                  />
                </div>

                <SpellActionBar
                  snapshot={snapshot}
                  onCastSpell={actions.castSpell}
                />

                <ExcavateFooter
                  state={snapshot.state}
                  isMobileView
                  onExcavate={actions.excavateNextFloor}
                  onActivateFrenzy={actions.activateFrenzy}
                />
              </section>
            )}

            {(mobileSection === 'traps' ||
              mobileSection === 'goblins' ||
              mobileSection === 'vault' ||
              mobileSection === 'contracts') && (
              <section className="flex flex-col min-w-0">
                <ManagementDock
                  snapshot={snapshot}
                  activeTab={mobileSection}
                  selectedSlotIndex={selectedSlotIndex}
                  isMobileView
                  onChangeTab={(tab) => handleSelectMobileSection(tab)}
                  onSelectFloor={actions.selectFloor}
                  onSelectSlot={setSelectedSlotIndex}
                  onSetBuyMultiplier={actions.setBuyMultiplier}
                  onBuildTrap={actions.buildTrap}
                  onUpgradeTrap={actions.upgradeTrap}
                  onRemoveTrap={actions.removeTrap}
                  onHireGoblin={actions.hireGoblin}
                  onUpgradeVault={actions.upgradeVault}
                  onUpgradeTapPower={actions.upgradeTapPower}
                  onClaimContract={actions.claimContract}
                  onClaimAllContracts={actions.claimAllContracts}
                />
              </section>
            )}

            {mobileSection === 'more' && (
              <MobileMoreMenu
                snapshot={snapshot}
                onOpenContracts={() => handleSelectMobileSection('contracts')}
                onOpenWaveIntel={() => setShowWaveIntel(true)}
                onOpenMusicPlayer={() => setShowMusicPlayer(true)}
                onOpenBestiary={() => setShowBestiary(true)}
                onOpenPrestige={() => setShowPrestige(true)}
                onToggleSound={actions.toggleSound}
                onOpenSettings={() => setShowSettings(true)}
              />
            )}
          </main>
        ) : (
          renderDesktopLayout()
        )}

        {isMobileView && (
          <MobileBottomNav
            activeSection={mobileSection}
            claimableContractCount={snapshot.claimableContractCount}
            pendingPrestigeGems={snapshot.pendingPrestigeGems}
            isDesktopPreview={false}
            onSelectSection={handleSelectMobileSection}
          />
        )}
      </div>

      {/* Modals */}
      {snapshot.offlineReport && (
        <OfflineEarningsModal
          report={snapshot.offlineReport}
          onCollect={() => {
            actions.collectOfflineEarnings(1);
          }}
        />
      )}

      {snapshot.chestReward && (
        <ChestRewardModal
          reward={snapshot.chestReward}
          onClose={() => {
            actions.dismissChestReward();
          }}
        />
      )}

      {showWaveIntel && (
        <WaveIntelModal
          snapshot={snapshot}
          onSelectWave={actions.selectWave}
          onToggleAutoAdvance={actions.toggleAutoAdvanceWave}
          onStartNextWaveNow={actions.startNextWaveNow}
          onClose={() => setShowWaveIntel(false)}
        />
      )}

      {showBestiary && (
        <EnemyBestiaryModal
          state={snapshot.state}
          onClose={() => setShowBestiary(false)}
        />
      )}

      {showPrestige && (
        <PrestigeModal
          state={snapshot.state}
          onBuyUpgrade={actions.buyPrestigeUpgrade}
          onTriggerRebirth={handleTriggerPrestigeRebirth}
          onClose={() => setShowPrestige(false)}
        />
      )}
    </div>
      )}

      {showMusicPlayer && (
        <MusicPlayerModal
          state={snapshot.state}
          onToggleMusic={actions.toggleMusic}
          onToggleVocals={actions.toggleVocals}
          onSelectTrack={actions.selectMusicTrack}
          onNextTrack={actions.nextMusicTrack}
          onPrevTrack={actions.prevMusicTrack}
          onSetVolume={actions.setMusicVolume}
          onSetMode={actions.setMusicMode}
          onClose={() => setShowMusicPlayer(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          state={snapshot.state}
          isOnTitleScreen={screen === 'TITLE_MENU'}
          isPaused={isPaused}
          onTogglePause={() => setIsPaused((p) => !p)}
          onToggleSpeed={actions.toggleSimSpeed}
          onToggleSound={actions.toggleSound}
          onToggleMusic={actions.toggleMusic}
          onSetMusicVolume={actions.setMusicVolume}
          onOpenMusicPlayer={() => setShowMusicPlayer(true)}
          onToggleReducedMotion={actions.toggleReducedMotion}
          onSetLayout={isMobileView ? undefined : actions.setLayout}
          onSaveNow={actions.saveNow}
          onReturnToTitle={() => setScreen('TITLE_MENU')}
          onResetSave={actions.resetSave}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
}
