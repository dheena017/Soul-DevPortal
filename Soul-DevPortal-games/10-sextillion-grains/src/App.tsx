import { useCallback, useEffect, useRef, useState } from 'react';
import { AutoWorkerModal } from './components/AutoWorkerModal.tsx';
import { BottomDock } from './components/BottomDock.tsx';
import { CookTrophyModal } from './components/CookTrophyModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';
import { TopHud } from './components/TopHud.tsx';
import { UpgradeModal } from './components/UpgradeModal.tsx';
import { FloatingGainBadge, ViewportOverlays } from './components/ViewportOverlays.tsx';
import { SoundEngine } from './game/audio/SoundEngine.ts';
import { formatRiceCompact } from './game/engine/bigNumber.ts';
import { GraphicsQuality, HazardId, ToolId } from './game/engine/config.ts';
import { GameEngine, HudSnapshot, SAVE_STORAGE_KEY } from './game/engine/GameEngine.ts';
import { SceneManager } from './game/three/SceneManager.ts';

type ActiveModal = 'none' | 'upgrade' | 'auto' | 'cook' | 'settings';

function loadInitialEngine(): { engine: GameEngine; hasSave: boolean } {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      const eng = GameEngine.deserialize(raw);
      return { engine: eng, hasSave: eng.getState().lifetimeRice > 0 };
    }
  } catch {
    // ignore storage restrictions
  }
  return { engine: new GameEngine(), hasSave: false };
}

export function App() {
  const initialRef = useRef<{ engine: GameEngine; hasSave: boolean } | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialEngine();
  }
  const engineRef = useRef<GameEngine>(initialRef.current.engine);
  const soundRef = useRef<SoundEngine>(new SoundEngine());
  const sceneContainerRef = useRef<HTMLDivElement>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);

  const [showTitle, setShowTitle] = useState(true);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [snap, setSnap] = useState<HudSnapshot>(() => engineRef.current.getSnapshot());
  const [floatingBadges, setFloatingBadges] = useState<FloatingGainBadge[]>([]);
  const [stageFlash, setStageFlash] = useState(false);
  const badgeIdRef = useRef(0);

  const pushFloating = useCallback((text: string, color = '#fff6c2') => {
    const id = ++badgeIdRef.current;
    const xPercent = 44 + Math.random() * 14;
    const yPercent = 38 + Math.random() * 14;
    setFloatingBadges((prev) => [...prev.slice(-8), { id, text, xPercent, yPercent, color }]);
    window.setTimeout(() => {
      setFloatingBadges((prev) => prev.filter((b) => b.id !== id));
    }, 900);
  }, []);

  const syncAll = useCallback(() => {
    const next = engineRef.current.getSnapshot();
    setSnap(next);
    soundRef.current.setConfig(next.settings.muted, next.settings.volume);
    sceneManagerRef.current?.syncState({
      stageIndex: next.stageIndex,
      fillRatio: next.stageFillRatio,
      variety: next.activeVariety,
      isRush: next.rushRemainingSec > 0,
      goldenActive: next.goldenActive,
      activeHazard: next.activeHazard?.id ?? null,
      shieldActive: next.shieldActive,
      autoScooperLevel: next.autoScooperLevel,
      autoDropperLevel: next.autoDropperLevel,
      toolId: next.activeTool,
      toolTier: next.toolTiers[next.activeTool] ?? 1,
    });
  }, []);

  const persistSave = useCallback(() => {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, engineRef.current.serialize());
    } catch {
      // ignore quota errors
    }
  }, []);

  // Subscribe to simulation events for 3D VFX, Audio, and Toast pops
  useEffect(() => {
    const engine = engineRef.current;
    const unsubscribe = engine.onEvent((evt) => {
      const sm = sceneManagerRef.current;
      const sfx = soundRef.current;
      if (evt.type === 'grainTransfer') {
        sm?.triggerTransferFX(evt.spilled, evt.variety, evt.isRush, evt.isAuto);
        if (!evt.isAuto) {
          sfx.playScoop(engine.getState().comboMultiplier, evt.isRush);
          pushFloating(
            `+${formatRiceCompact(evt.amount)}`,
            evt.isRush ? '#ffd700' : evt.variety === 'jade' ? '#6dffad' : '#fff8dc',
          );
        }
      } else if (evt.type === 'goldenTriggered') {
        sfx.playGoldenRush();
        sm?.triggerGoldenBurst();
        pushFloating(`⚡ RUSH! +${formatRiceCompact(evt.bonusAmount)}`, '#ffd700');
      } else if (evt.type === 'hazardCleared') {
        sfx.playHazardClear();
        pushFloating(`Cleared! +${formatRiceCompact(evt.bonusAmount)}`, '#00e5ff');
      } else if (evt.type === 'stageAdvance') {
        sfx.playStageZoom();
        sm?.triggerStageShockwave();
        setStageFlash(true);
        window.setTimeout(() => setStageFlash(false), 950);
        persistSave();
      } else if (evt.type === 'toolUpgraded' || evt.type === 'upgradePurchased') {
        sfx.playUpgrade();
        persistSave();
      } else if (evt.type === 'cookMonument') {
        sfx.playGoldenRush();
        sm?.triggerStageShockwave();
        persistSave();
      }
    });
    return unsubscribe;
  }, [persistSave, pushFloating]);

  // Mount Three.js WebGL world & main 60fps loop
  useEffect(() => {
    const container = sceneContainerRef.current;
    if (!container) return;

    const engine = engineRef.current;
    const sm = new SceneManager(
      container,
      {
        onUserInteract: () => {
          soundRef.current.unlock();
        },
        onDragTransfer: (amount, speedNorm) => {
          return engine.performDragTransfer(amount, speedNorm);
        },
        onGoldenClick: () => {
          engine.triggerGoldenGrain();
          syncAll();
        },
        onHazardTap: (id: HazardId) => {
          engine.mitigateHazard(id);
          syncAll();
        },
      },
      engine.getState().settings.graphicsQuality,
    );
    sceneManagerRef.current = sm;
    syncAll();

    let rafId = 0;
    let lastTime = performance.now();
    let uiAccum = 0;
    let saveAccum = 0;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      engine.step(dt);
      sm.renderFrame(dt);

      uiAccum += dt;
      if (uiAccum >= 0.08) {
        uiAccum = 0;
        syncAll();
      }

      saveAccum += dt;
      if (saveAccum >= 10) {
        saveAccum = 0;
        persistSave();
      }
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      persistSave();
      sm.dispose();
      sceneManagerRef.current = null;
    };
  }, [persistSave, syncAll]);

  const handleSelectTool = (id: ToolId) => {
    soundRef.current.unlock();
    if (engineRef.current.selectTool(id)) syncAll();
  };

  const handleUnlockTool = (id: ToolId) => {
    soundRef.current.unlock();
    if (engineRef.current.unlockTool(id)) syncAll();
  };

  const handleCycleVariety = () => {
    const unlocked = snap.unlockedVarieties;
    if (unlocked.length <= 1) {
      setModal('upgrade');
      return;
    }
    const idx = unlocked.indexOf(snap.activeVariety);
    const next = unlocked[(idx + 1) % unlocked.length];
    engineRef.current.selectRiceVariety(next);
    syncAll();
  };

  const handleUpdateSettings = (patch: {
    muted?: boolean;
    volume?: number;
    numberFormat?: 'full' | 'compact';
    graphicsQuality?: GraphicsQuality;
  }) => {
    engineRef.current.updateSettings(patch);
    if (patch.graphicsQuality) {
      sceneManagerRef.current?.setQuality(patch.graphicsQuality);
    }
    syncAll();
    persistSave();
  };

  const handleResetSave = () => {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#1e1510]">
      {/* Live 3D WebGL Viewport */}
      <div ref={sceneContainerRef} className="fixed inset-0 z-0 cursor-pointer" />

      {/* Title Screen */}
      {showTitle && (
        <TitleScreen
          hasSave={initialRef.current.hasSave}
          monumentsCount={snap.unlockedMonuments.length}
          onStart={() => {
            soundRef.current.unlock();
            setShowTitle(false);
          }}
          onOpenTrophies={() => {
            soundRef.current.unlock();
            setShowTitle(false);
            setModal('cook');
          }}
        />
      )}

      {/* Active In-Game HUD */}
      {!showTitle && (
        <>
          <TopHud
            snap={snap}
            onOpenSettings={() => setModal('settings')}
            onCycleVariety={handleCycleVariety}
            onJumpStage={(idx) => {
              engineRef.current.jumpToStage(idx);
              syncAll();
            }}
          />

          <ViewportOverlays
            snap={snap}
            floatingBadges={floatingBadges}
            stageFlash={stageFlash}
            onMitigateHazard={() => {
              soundRef.current.unlock();
              engineRef.current.mitigateHazard();
              syncAll();
            }}
            onSetShield={(active) => {
              engineRef.current.setShieldActive(active);
              syncAll();
            }}
            onTriggerGolden={() => {
              soundRef.current.unlock();
              engineRef.current.triggerGoldenGrain();
              syncAll();
            }}
            onDismissGoal={() => {
              engineRef.current.dismissGoalBanner();
              syncAll();
            }}
            onOpenCook={() => setModal('cook')}
          />

          <BottomDock
            snap={snap}
            onSelectTool={handleSelectTool}
            onUnlockTool={handleUnlockTool}
            onOpenUpgrade={() => setModal('upgrade')}
            onOpenAuto={() => setModal('auto')}
            onOpenCook={() => setModal('cook')}
            onNextStage={() => {
              soundRef.current.unlock();
              engineRef.current.advanceStage();
              syncAll();
            }}
          />
        </>
      )}

      {/* Modals */}
      {modal === 'upgrade' && (
        <UpgradeModal
          engine={engineRef.current}
          snap={snap}
          onClose={() => setModal('none')}
          onChanged={syncAll}
        />
      )}
      {modal === 'auto' && (
        <AutoWorkerModal
          engine={engineRef.current}
          snap={snap}
          onClose={() => setModal('none')}
          onChanged={syncAll}
        />
      )}
      {modal === 'cook' && (
        <CookTrophyModal
          engine={engineRef.current}
          snap={snap}
          onClose={() => setModal('none')}
          onCooked={() => {
            syncAll();
            setModal('cook');
          }}
        />
      )}
      {modal === 'settings' && (
        <SettingsModal
          snap={snap}
          onUpdate={handleUpdateSettings}
          onResetSave={handleResetSave}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  );
}
