import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Coins,
  Eye,
  Flashlight,
  Landmark,
  MapPin,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScanEye,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type GamePhase, InspectionCanvas } from './canvas/InspectionCanvas';
import { CABINET_CATALOG } from './data/CabinetCatalog';
import { LOCATION_MAP } from './data/Locations';
import { AudioSynth } from './engine/AudioSynth';
import { InputManager, type LensMode } from './engine/InputManager';
import { AuctionEngine, type AuctionSnapshot } from './systems/AuctionEngine';
import { type GeneratedLot, generateLot } from './systems/LotGenerator';
import { PortalAdapter } from './systems/PortalAdapter';
import { SaveManager, type SaveState } from './systems/SaveManager';
import { HQ_TIERS, type ToolUpgradeId, getPeekDurationSeconds } from './systems/UpgradeConfig';
import { BiddingHud } from './ui/BiddingHud';
import { MuseumModal } from './ui/MuseumModal';
import { RevealModal } from './ui/RevealModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { UpgradeShop } from './ui/UpgradeShop';

export function App() {
  const [save, setSave] = useState<SaveState>(() => {
    const loaded = SaveManager.load();
    AudioSynth.setMuted(loaded.muted);
    return loaded;
  });

  const [phase, setPhase] = useState<GamePhase>('title');
  const [lensMode, setLensMode] = useState<LensMode>('flashlight');
  const [paused, setPaused] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showMuseum, setShowMuseum] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [lot, setLot] = useState<GeneratedLot | null>(null);
  const [peekTimeLeft, setPeekTimeLeft] = useState(12);
  const [peekMaxTime, setPeekMaxTime] = useState(12);
  const [extraPeekUsed, setExtraPeekUsed] = useState(false);
  const [adLoading, setAdLoading] = useState(false);

  const auctionRef = useRef<AuctionEngine | null>(null);
  const [auctionSnap, setAuctionSnap] = useState<AuctionSnapshot | null>(null);
  const [paidPrice, setPaidPrice] = useState(0);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const currentLocation = LOCATION_MAP[save.currentLocationId] ?? LOCATION_MAP['suburban_basements'];
  const currentHq = HQ_TIERS[save.hqTier] ?? HQ_TIERS[0];

  // Persist save changes
  useEffect(() => {
    SaveManager.save(save);
  }, [save]);

  // Passive coins clock
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const pendingPassiveCoins = useMemo(() => {
    if (save.museumIds.length === 0) return 0;
    const elapsedMins = Math.max(0, (nowTick - save.lastCoinClaimAt) / 60000);
    const basePerMin = CABINET_CATALOG.filter((c) => save.museumIds.includes(c.id)).reduce(
      (sum, c) => sum + c.passiveIncomePerMin,
      0
    );
    return Math.floor(elapsedMins * basePerMin * currentHq.passiveMultiplier);
  }, [save.museumIds, save.lastCoinClaimAt, currentHq.passiveMultiplier, nowTick]);

  // Sync InputManager window listeners & callbacks
  useEffect(() => {
    InputManager.attachWindow();
    InputManager.setXrayUnlocked(save.upgrades.xrayLens > 0);
    InputManager.setCallbacks({
      onLensChange: (mode) => setLensMode(mode),
      onPauseToggle: () => {
        setPaused((prev) => !prev);
      },
    });
    return () => {
      InputManager.detachWindow();
    };
  }, [save.upgrades.xrayLens]);

  const startNewUnit = useCallback(
    (overrideLocId?: string) => {
      const loc = LOCATION_MAP[overrideLocId ?? save.currentLocationId] ?? currentLocation;
      // Deduct entry fee if affordable; otherwise fallback to Suburban Basements
      let activeLoc = loc;
      let fee = loc.entryFee;
      if (save.cash < fee) {
        activeLoc = LOCATION_MAP['suburban_basements'];
        fee = 0;
        setSave((prev) => ({ ...prev, currentLocationId: activeLoc.id }));
        setStatusBanner('Low funds for entry fee — moved to Suburban Basements (Free).');
      } else {
        setStatusBanner(null);
      }

      if (fee > 0) {
        setSave((prev) => ({ ...prev, cash: prev.cash - fee }));
      }

      const nextUnitNum = save.totalLotsWon + 1 + Math.floor(Math.random() * 3);
      const generated = generateLot(activeLoc, nextUnitNum, save.upgrades.drone);
      const duration = getPeekDurationSeconds(save.upgrades.drone);

      setLot(generated);
      setPeekTimeLeft(duration);
      setPeekMaxTime(duration);
      setExtraPeekUsed(false);
      setAuctionSnap(null);
      auctionRef.current = null;
      InputManager.setLensMode('flashlight', false);
      setLensMode('flashlight');
      setPhase('shutter_open');
      AudioSynth.shutterRollUp();
      PortalAdapter.gameplayStart();
    },
    [save.currentLocationId, save.cash, save.totalLotsWon, save.upgrades.drone, currentLocation]
  );

  // Phase transitions: shutter_open -> inspecting -> shutter_close -> bidding
  useEffect(() => {
    if (paused || showShop || showMuseum) return;

    if (phase === 'shutter_open') {
      const t = setTimeout(() => setPhase('inspecting'), 550);
      return () => clearTimeout(t);
    }

    if (phase === 'shutter_close') {
      const t = setTimeout(() => {
        if (lot) {
          const engine = new AuctionEngine(lot);
          auctionRef.current = engine;
          setAuctionSnap(engine.getSnapshot());
          setPhase('bidding');
        }
      }, 480);
      return () => clearTimeout(t);
    }
  }, [phase, paused, showShop, showMuseum, lot]);

  // Inspection countdown timer
  useEffect(() => {
    if (phase !== 'inspecting' || paused || showShop || showMuseum) return;
    const interval = setInterval(() => {
      setPeekTimeLeft((prev) => {
        if (prev <= 0.1) {
          clearInterval(interval);
          AudioSynth.shutterSlam();
          setPhase('shutter_close');
          return 0;
        }
        return Math.max(0, prev - 0.1);
      });
    }, 100);
    return () => clearInterval(interval);
  }, [phase, paused, showShop, showMuseum]);

  // Auction tick loop
  useEffect(() => {
    if (phase !== 'bidding' || paused || showShop || showMuseum) return;
    let last = performance.now();
    const interval = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const engine = auctionRef.current;
      if (!engine) return;
      const snap = engine.update(dt, now);
      setAuctionSnap(snap);

      if (snap.ended) {
        clearInterval(interval);
        if (snap.playerWon) {
          setConfettiTrigger((c) => c + 1);
          setPaidPrice(snap.currentBid);
          setSave((prev) => ({
            ...prev,
            cash: Math.max(0, prev.cash - snap.currentBid),
            totalLotsWon: prev.totalLotsWon + 1,
          }));
          setTimeout(() => {
            setPhase('reveal');
          }, 700);
        }
      }
    }, 80);
    return () => clearInterval(interval);
  }, [phase, paused, showShop, showMuseum]);

  const handleStartFromTitle = () => {
    AudioSynth.unlock();
    startNewUnit();
  };

  const handleExtraPeekAd = async () => {
    if (extraPeekUsed || adLoading || phase !== 'inspecting') return;
    setAdLoading(true);
    const ok = await PortalAdapter.requestRewardedAd('extra_peek_time');
    setAdLoading(false);
    if (ok) {
      setExtraPeekUsed(true);
      setPeekTimeLeft((t) => t + 8);
      setPeekMaxTime((m) => m + 8);
      AudioSynth.upgradeChime();
    }
  };

  const handleBid = (increment: number) => {
    const engine = auctionRef.current;
    if (!engine) return;
    const placed = engine.placePlayerBid(increment, save.cash);
    if (placed) {
      setAuctionSnap(engine.getSnapshot());
    }
  };

  const handlePass = () => {
    const engine = auctionRef.current;
    if (!engine) return;
    engine.passPlayer();
    setAuctionSnap(engine.getSnapshot());
  };

  const handleRestoreItem = (uid: string, restoredValue: number) => {
    setLot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) =>
          it.uid === uid ? { ...it, restored: true, restoredValue } : it
        ),
      };
    });
  };

  const handleResolveItem = (uid: string, decision: 'sold' | 'museum', finalValue: number) => {
    let targetSpecId: string | null = null;
    setLot((prev) => {
      if (!prev) return prev;
      const found = prev.items.find((i) => i.uid === uid);
      if (found) targetSpecId = found.spec.id;
      return {
        ...prev,
        items: prev.items.map((it) => (it.uid === uid ? { ...it, decision } : it)),
      };
    });

    if (decision === 'sold') {
      setSave((prev) => ({
        ...prev,
        cash: prev.cash + finalValue,
        totalProfit: prev.totalProfit + finalValue,
      }));
    } else if (decision === 'museum' && targetSpecId) {
      const specId = targetSpecId;
      setSave((prev) => ({
        ...prev,
        museumIds: prev.museumIds.includes(specId)
          ? prev.museumIds
          : [...prev.museumIds, specId],
      }));
    }
  };

  const handleFinishLot = (doubleBonusAmount: number) => {
    if (doubleBonusAmount > 0) {
      setSave((prev) => ({
        ...prev,
        cash: prev.cash + doubleBonusAmount,
        totalProfit: prev.totalProfit + doubleBonusAmount,
      }));
    }
    startNewUnit();
  };

  const handleToggleMute = () => {
    AudioSynth.unlock();
    const nextMuted = AudioSynth.toggleMute();
    setSave((prev) => ({ ...prev, muted: nextMuted }));
  };

  const handleCollectCoins = () => {
    if (pendingPassiveCoins <= 0) return;
    setSave((prev) => ({
      ...prev,
      cash: prev.cash + pendingPassiveCoins,
      lastCoinClaimAt: Date.now(),
    }));
  };

  const handleBuyUpgrade = (id: ToolUpgradeId, cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost) return prev;
      return {
        ...prev,
        cash: prev.cash - cost,
        upgrades: {
          ...prev.upgrades,
          [id]: (prev.upgrades[id] ?? 0) + 1,
        },
      };
    });
  };

  const handleBuyHqTier = (tier: number, cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost) return prev;
      return {
        ...prev,
        cash: prev.cash - cost,
        hqTier: tier,
      };
    });
  };

  const handleUnlockLocation = (locId: string, cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost || prev.unlockedLocationIds.includes(locId)) return prev;
      return {
        ...prev,
        cash: prev.cash - cost,
        unlockedLocationIds: [...prev.unlockedLocationIds, locId],
        currentLocationId: locId,
      };
    });
  };

  const handleSelectLocation = (locId: string) => {
    setSave((prev) => ({ ...prev, currentLocationId: locId }));
    setShowShop(false);
    if (phase !== 'title') {
      startNewUnit(locId);
    }
  };

  const handleResetSave = () => {
    const fresh = SaveManager.reset();
    setSave(fresh);
    setConfirmReset(false);
    setPaused(false);
    setPhase('title');
  };

  const peekPct = peekMaxTime > 0 ? Math.max(0, Math.min(100, (peekTimeLeft / peekMaxTime) * 100)) : 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#09090b] text-zinc-100">
      {/* 2D Canvas Stage */}
      <InspectionCanvas
        lot={lot}
        phase={phase}
        lensMode={lensMode}
        flashlightLevel={save.upgrades.flashlight}
        uvLevel={save.upgrades.uvScanner}
        xrayLevel={save.upgrades.xrayLens}
        paused={paused || showShop || showMuseum}
        confettiTrigger={confettiTrigger}
      />

      {/* Top HUD Bar */}
      <header className="absolute top-0 inset-x-0 z-30 p-3 sm:px-5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Location & HQ */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setShowShop(true)}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-blue-500/60 transition cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">{currentLocation.name}</span>
            <span className="sm:hidden">{currentLocation.name.split(' ')[0]}</span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-zinc-300">
            <Building2 className="w-3.5 h-3.5 text-amber-400" />
            <span>{currentHq.name}</span>
          </div>
        </div>

        {/* Right: Cash, Museum, Quick Buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="rounded-xl border border-emerald-500/30 bg-[#121212]/90 backdrop-blur-md px-3 py-1.5 text-xs sm:text-sm font-black text-emerald-400 tabular-nums">
            ${save.cash.toLocaleString()}
          </div>

          <button
            onClick={() => setShowMuseum(true)}
            className="relative flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-blue-500/60 transition cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5 text-blue-400" />
            <span>{save.museumIds.length}/60</span>
            {pendingPassiveCoins > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-black animate-pulse">
                +${pendingPassiveCoins}
              </span>
            )}
          </button>

          <button
            onClick={() => setShowShop(true)}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-blue-500/60 transition cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Shop</span>
          </button>

          <button
            onClick={handleToggleMute}
            title={save.muted ? 'Unmute' : 'Mute'}
            className="p-2 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md text-zinc-300 hover:text-white transition cursor-pointer"
          >
            {save.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {phase !== 'title' && (
            <button
              onClick={() => setPaused((p) => !p)}
              title="Pause (P / Esc)"
              className="p-2 rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md text-zinc-300 hover:text-white transition cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Status Toast */}
      {statusBanner && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-amber-500/40 bg-amber-950/90 px-4 py-2 text-xs font-semibold text-amber-200 shadow-lg">
          {statusBanner}
        </div>
      )}

      {/* Inspection Overlay (Timer + Tool Selector) */}
      {(phase === 'inspecting' || phase === 'shutter_open') && (
        <>
          {/* Top-center countdown bar */}
          <div className="absolute top-16 sm:top-4 left-1/2 -translate-x-1/2 z-30 w-64 sm:w-80 pointer-events-auto">
            <div className="rounded-xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md px-3.5 py-2 shadow-xl">
              <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                <span className="text-zinc-300 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-blue-400" />
                  UNIT #{lot?.unitNumber} PEEK
                </span>
                <span className={peekTimeLeft <= 3.5 ? 'text-red-400' : 'text-blue-400'}>
                  {peekTimeLeft.toFixed(1)}s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    peekTimeLeft <= 3.5
                      ? 'bg-red-500'
                      : lensMode === 'uv'
                      ? 'bg-purple-500'
                      : 'bg-blue-500'
                  }`}
                  style={{ width: `${peekPct}%` }}
                />
              </div>

              {!extraPeekUsed && phase === 'inspecting' && (
                <button
                  disabled={adLoading}
                  onClick={handleExtraPeekAd}
                  className="mt-2 w-full py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold text-blue-300 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {adLoading ? 'Unlocking...' : '+8s Extra Peek Time'}
                </button>
              )}
            </div>
          </div>

          {/* Bottom-center Tool Switcher */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-2 rounded-2xl border border-zinc-800 bg-[#121212]/90 backdrop-blur-md p-1.5 shadow-2xl">
              <button
                onClick={() => InputManager.setLensMode('flashlight', true)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  lensMode === 'flashlight'
                    ? 'bg-amber-500/20 border border-amber-400/60 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Flashlight className="w-3.5 h-3.5" />
                [1] Flashlight
              </button>

              <button
                onClick={() => InputManager.setLensMode('uv', true)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  lensMode === 'uv'
                    ? 'bg-purple-500/25 border border-purple-400/70 text-purple-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                [2] UV Light
              </button>

              {save.upgrades.xrayLens > 0 && (
                <button
                  onClick={() => InputManager.setLensMode('xray', true)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    lensMode === 'xray'
                      ? 'bg-blue-500/25 border border-blue-400/70 text-blue-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <ScanEye className="w-3.5 h-3.5" />
                  [3] X-Ray
                </button>
              )}
            </div>
            <div className="text-[10px] text-zinc-400 bg-black/60 px-2.5 py-0.5 rounded-full">
              Press <strong className="text-zinc-200">Space</strong> or{' '}
              <strong className="text-zinc-200">Right-Click</strong> to toggle lens
            </div>
          </div>
        </>
      )}

      {/* Phase 2: Bidding War HUD */}
      {phase === 'bidding' && auctionSnap && !auctionSnap.ended && lot && (
        <BiddingHud
          snapshot={auctionSnap}
          playerCash={save.cash}
          unitNumber={lot.unitNumber}
          onBid={handleBid}
          onPass={handlePass}
        />
      )}

      {/* Auction Ended Without Player Win */}
      {phase === 'bidding' && auctionSnap && auctionSnap.ended && !auctionSnap.playerWon && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#121212]/95 p-6 text-center shadow-2xl">
            <h3 className="text-xl font-black text-white mb-1">
              {auctionSnap.highestBidder ? 'Unit Sold to Rival' : 'Unit Passed'}
            </h3>
            <p className="text-xs text-zinc-400 mb-5">
              {auctionSnap.highestBidder
                ? `${auctionSnap.highestBidderName} took Unit #${lot?.unitNumber} for $${auctionSnap.currentBid.toLocaleString()}.`
                : 'No bids placed. Moving on to the next storage unit.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {pendingPassiveCoins > 0 && (
                <button
                  onClick={() => {
                    AudioSynth.cashRegisterChime();
                    handleCollectCoins();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Coins className="w-4 h-4" />
                  Claim +${pendingPassiveCoins}
                </button>
              )}
              <button
                onClick={() => startNewUnit()}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition cursor-pointer"
              >
                NEXT UNIT →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Phase 3: Reveal & Quick Restoration Modal */}
      {phase === 'reveal' && lot && (
        <RevealModal
          items={lot.items}
          paidPrice={paidPrice}
          museumIds={save.museumIds}
          restorationBenchLevel={save.upgrades.restorationBench}
          onResolveItem={handleResolveItem}
          onRestoreItem={handleRestoreItem}
          onFinishLot={handleFinishLot}
        />
      )}

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleOverlay
          onStart={handleStartFromTitle}
          hasSave={save.totalLotsWon > 0 || save.museumIds.length > 0}
          cash={save.cash}
          museumCount={save.museumIds.length}
        />
      )}

      {/* Shop Modal */}
      {showShop && (
        <UpgradeShop
          cash={save.cash}
          upgrades={save.upgrades}
          hqTier={save.hqTier}
          unlockedLocationIds={save.unlockedLocationIds}
          currentLocationId={save.currentLocationId}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyHqTier={handleBuyHqTier}
          onUnlockLocation={handleUnlockLocation}
          onSelectLocation={handleSelectLocation}
          onClose={() => setShowShop(false)}
        />
      )}

      {/* Museum Modal */}
      {showMuseum && (
        <MuseumModal
          museumIds={save.museumIds}
          hqTier={save.hqTier}
          pendingCoins={pendingPassiveCoins}
          onCollectCoins={handleCollectCoins}
          onClose={() => setShowMuseum(false)}
        />
      )}

      {/* Pause Overlay */}
      {paused && phase !== 'title' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#121212]/95 p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black text-white mb-1">Game Paused</h2>
            <p className="text-xs text-zinc-400 mb-5">
              Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">P</kbd> or{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">Esc</kbd> to resume
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => setPaused(false)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume Hunt
              </button>

              {!confirmReset ? (
                <button
                  onClick={() => setConfirmReset(true)}
                  className="w-full py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Progress
                </button>
              ) : (
                <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-3">
                  <div className="text-xs text-red-300 font-semibold mb-2">
                    Erase all cash, upgrades &amp; museum items?
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleResetSave}
                      className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Yes, Reset
                    </button>
                    <button
                      onClick={() => setConfirmReset(false)}
                      className="flex-1 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
