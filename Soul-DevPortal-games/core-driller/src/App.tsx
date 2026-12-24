import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, Tv } from 'lucide-react';
import { Panel, StatTile } from './ui/Panel';
import { AudioSynth } from './engine/AudioSynth';
import { Camera } from './engine/Camera';
import { GameLoop } from './engine/GameLoop';
import { InputManager } from './engine/InputManager';
import { DrillRig } from './entities/DrillRig';
import { EnemyManager } from './entities/EnemyManager';
import { ParticleSystem } from './entities/ParticleSystem';
import { PickupManager } from './entities/PickupManager';
import { PortalAdapter } from './systems/PortalAdapter';
import { SaveData, SaveManager } from './systems/SaveManager';
import {
  UpgradeKey,
  computeStats,
  getRelicMultiplier,
  getUpgradeCost,
  RELICS,
} from './systems/UpgradeConfig';
import { HudOverlay } from './ui/HudOverlay';
import { InventoryModal } from './ui/InventoryModal';
import { PauseModal } from './ui/PauseModal';
import { SurfaceModal } from './ui/SurfaceModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { TILE_META, TileId } from './world/TileTypes';
import {
  SURFACE_ROWS,
  TILE_SIZE,
  WORLD_COLS,
  WORLD_ROWS,
  WorldGenerator,
  getBiomeAtRow,
  rowToMeters,
} from './world/WorldGenerator';
import { WorldRenderer } from './world/WorldRenderer';

type SurfacePanel = 'upgrades' | 'sell' | 'fuel' | 'museum';

/** Which building the rig is parked in front of on the surface. */
function buildingAtCol(col: number): SurfacePanel | null {
  if (col >= 23 && col <= 28) return 'museum';
  if (col >= 17 && col <= 22) return 'fuel';
  if (col >= 8 && col <= 13) return 'sell';
  if (col >= 2 && col <= 7) return 'upgrades';
  return null;
}

/** Rough liters needed to thrust straight back up to the surface from a row. */
function fuelToSurface(row: number, burnMult: number): number {
  const rowsDown = Math.max(0, row - SURFACE_ROWS + 1);
  const secondsUp = (rowsDown * TILE_SIZE) / 270;
  return secondsUp * 6.5 * burnMult;
}

interface HudSnapshot {
  depth: number;
  biomeName: string;
  fuel: number;
  maxFuel: number;
  hull: number;
  maxHull: number;
  cargoCount: number;
  maxCargo: number;
  radarCooldownRemaining: number;
  radarCooldownTotal: number;
  atSurface: boolean;
  nearBuilding: SurfacePanel | null;
  cargoValue: number;
  fuelWarning: boolean;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const saveManagerRef = useRef(new SaveManager());
  const portalRef = useRef(new PortalAdapter());
  const audioRef = useRef(new AudioSynth());
  const inputRef = useRef(new InputManager());
  const cameraRef = useRef(new Camera());
  const worldRef = useRef(new WorldGenerator());
  const worldRendererRef = useRef(new WorldRenderer());
  const enemiesRef = useRef(new EnemyManager());
  const particlesRef = useRef(new ParticleSystem());
  const pickupsRef = useRef(new PickupManager());
  const rigRef = useRef<DrillRig | null>(null);
  const loopRef = useRef<GameLoop | null>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => saveManagerRef.current.load());
  const saveDataRef = useRef<SaveData>(saveData);
  saveDataRef.current = saveData;

  const [displayCash, setDisplayCash] = useState<number>(saveData.cash);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [surfaceModalTab, setSurfaceModalTab] = useState<SurfacePanel | null>(null);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState<'fuel' | 'hull' | null>(null);
  const [adLoading, setAdLoading] = useState(false);
  const [biomeBanner, setBiomeBanner] = useState<{ name: string; key: number } | null>(null);
  const [inspectedTile, setInspectedTile] = useState<{ name: string; tag: string; color: string } | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const stats = computeStats(saveData.upgradeLevels);
    return {
      depth: 0,
      biomeName: 'Topsoil & Clay',
      fuel: stats.maxFuel,
      maxFuel: stats.maxFuel,
      hull: stats.maxHull,
      maxHull: stats.maxHull,
      cargoCount: 0,
      maxCargo: stats.maxCargo,
      radarCooldownRemaining: 0,
      radarCooldownTotal: stats.radarCooldown,
      atSurface: true,
      nearBuilding: null,
      cargoValue: 0,
      fuelWarning: false,
    };
  });

  const radarCooldownRef = useRef(0);
  const weaponCooldownRef = useRef(0);
  const radarHighlightTimerRef = useRef(0);
  const padPromptCooldownRef = useRef(0);
  const coinCascadeTimerRef = useRef(0);
  const coinCascadeStepRef = useRef(0);
  const pausedRef = useRef(false);
  const fuelWarnedRef = useRef(false);
  const lastBiomeRef = useRef('');
  const wasUndergroundRef = useRef(false);
  const runStatsRef = useRef({ ore: 0, kills: 0, deepest: 0 });

  useEffect(() => {
    pausedRef.current = !started || paused || surfaceModalTab !== null || inventoryOpen || emergencyReason !== null;
    // Keys pressed inside menus (Esc, E, Space, Enter) must not leak into gameplay on resume.
    inputRef.current.clearQueued();
    loopRef.current?.setPaused(pausedRef.current);
  }, [started, paused, surfaceModalTab, inventoryOpen, emergencyReason]);

  useEffect(() => {
    audioRef.current.setMuted(saveData.muted);
  }, [saveData.muted]);

  // Allow Escape to close active modals, and I to toggle Inventory
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (surfaceModalTab && /^Digit[1-4]$/.test(e.code)) {
        const tabs: SurfacePanel[] = ['upgrades', 'sell', 'fuel', 'museum'];
        setSurfaceModalTab(tabs[Number(e.code.slice(5)) - 1]);
        return;
      }
      if (e.code === 'Escape') {
        if (surfaceModalTab) {
          e.preventDefault();
          setSurfaceModalTab(null);
        } else if (inventoryOpen) {
          e.preventDefault();
          setInventoryOpen(false);
        } else if (paused) {
          e.preventDefault();
          setPaused(false);
        }
      } else if (e.code === 'KeyP' && !e.repeat && paused) {
        e.preventDefault();
        setPaused(false);
      } else if (
        (e.code === 'KeyQ' || e.code === 'KeyI') &&
        !e.repeat &&
        started &&
        !paused &&
        !surfaceModalTab &&
        !emergencyReason
      ) {
        e.preventDefault();
        setInventoryOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [surfaceModalTab, inventoryOpen, paused, started, emergencyReason]);

  // Rapid coin-counting animation toward saveData.cash
  useEffect(() => {
    if (displayCash === saveData.cash) return;
    let raf = 0;
    const step = () => {
      setDisplayCash((prev) => {
        const diff = saveData.cash - prev;
        if (Math.abs(diff) <= 3) return saveData.cash;
        return prev + Math.ceil(diff * 0.22);
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [saveData.cash, displayCash]);

  const persistSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      saveManagerRef.current.save(next);
      return next;
    });
  }, []);

  const triggerRadar = useCallback(() => {
    const rig = rigRef.current;
    if (!rig || radarCooldownRef.current > 0 || pausedRef.current) return;
    audioRef.current.unlock();
    const stats = computeStats(saveDataRef.current.upgradeLevels);
    radarCooldownRef.current = stats.radarCooldown;
    radarHighlightTimerRef.current = 5.5;
    worldRef.current.revealAround(rig.getCol(), rig.getRow(), stats.radarRadius, 2);
    enemiesRef.current.revealInRadius(rig.x, rig.y, stats.radarRadius * TILE_SIZE);
    particlesRef.current.spawnSonarWave(rig.x, rig.y, stats.radarRadius * TILE_SIZE);
    audioRef.current.playSonarPing();
  }, []);

  const handleContinue = useCallback(() => {
    audioRef.current.unlock();
    const saved = saveDataRef.current;
    if (rigRef.current) {
      const stats = computeStats(saved.upgradeLevels);
      rigRef.current.cargo = [...saved.cargo];
      rigRef.current.fuel = saved.fuel !== null ? Math.min(stats.maxFuel, saved.fuel) : stats.maxFuel;
    }
    setStarted(true);
    portalRef.current.gameplayStart();
  }, []);

  const handleNewGame = useCallback(() => {
    audioRef.current.unlock();
    const fresh = saveManagerRef.current.reset();
    setSaveData(fresh);
    setDisplayCash(0);
    const stats = computeStats(fresh.upgradeLevels);
    worldRef.current.generate();
    enemiesRef.current.populateFromWorld(worldRef.current);
    pickupsRef.current.populate(worldRef.current);
    rigRef.current?.resetToSurface(stats.maxFuel, stats.maxHull, true);
    setHud((prev) => ({
      ...prev,
      fuel: stats.maxFuel,
      maxFuel: stats.maxFuel,
      hull: stats.maxHull,
      maxHull: stats.maxHull,
      cargoCount: 0,
      maxCargo: stats.maxCargo,
    }));
    setStarted(true);
    portalRef.current.gameplayStart();
  }, []);

  const handleToggleMute = useCallback(() => {
    audioRef.current.unlock();
    persistSave((prev) => ({ ...prev, muted: !prev.muted }));
  }, [persistSave]);

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      audioRef.current.unlock();
      const current = saveDataRef.current;
      const lvl = current.upgradeLevels[key];
      const cost = getUpgradeCost(key, lvl);
      if (current.cash < cost) return;

      const nextLevels = { ...current.upgradeLevels, [key]: lvl + 1 };
      const prevStats = computeStats(current.upgradeLevels);
      const nextStats = computeStats(nextLevels);
      if (rigRef.current) {
        // Upgrading the tank adds the extra capacity, it is not a free refill.
        rigRef.current.fuel = Math.min(
          nextStats.maxFuel,
          rigRef.current.fuel + Math.max(0, nextStats.maxFuel - prevStats.maxFuel)
        );
        rigRef.current.hull = nextStats.maxHull;
        setHud((prev) => ({
          ...prev,
          fuel: rigRef.current!.fuel,
          maxFuel: nextStats.maxFuel,
          hull: nextStats.maxHull,
          maxHull: nextStats.maxHull,
          maxCargo: nextStats.maxCargo,
          radarCooldownTotal: nextStats.radarCooldown,
        }));
      }
      audioRef.current.playUpgradeChime();
      persistSave((prev) => ({
        ...prev,
        cash: prev.cash - cost,
        upgradeLevels: nextLevels,
        fuel: rigRef.current ? rigRef.current.fuel : prev.fuel,
      }));
    },
    [persistSave]
  );

  const handleBuyFuel = useCallback(
    (liters: number, cost: number) => {
      const rig = rigRef.current;
      if (!rig || saveDataRef.current.cash < cost) return;
      audioRef.current.unlock();
      const stats = computeStats(saveDataRef.current.upgradeLevels);
      rig.fuel = Math.min(stats.maxFuel, rig.fuel + liters);
      audioRef.current.playUpgradeChime();
      particlesRef.current.spawnFloatingText(rig.x, rig.y - 24, `+${Math.ceil(liters)}L FUEL`, '#fbbf24', 1.1);
      if (cost > 0) {
        persistSave((prev) => ({ ...prev, cash: prev.cash - cost, fuel: rig.fuel }));
      } else {
        persistSave((prev) => ({ ...prev, fuel: rig.fuel }));
      }
      setHud((prev) => ({ ...prev, fuel: rig.fuel }));
    },
    [persistSave]
  );

  const handleResetSave = useCallback(() => {
    const fresh = saveManagerRef.current.reset();
    setSaveData(fresh);
    setDisplayCash(0);
    const stats = computeStats(fresh.upgradeLevels);
    worldRef.current.generate();
    enemiesRef.current.populateFromWorld(worldRef.current);
    pickupsRef.current.populate(worldRef.current);
    rigRef.current?.resetToSurface(stats.maxFuel, stats.maxHull, true);
    setSurfaceModalTab(null);
  }, []);

  const handleTowWithPenalty = useCallback(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const stats = computeStats(saveDataRef.current.upgradeLevels);
    const keepCount = Math.floor(rig.cargo.length * 0.7);
    const lost = rig.cargo.length - keepCount;
    rig.cargo = rig.cargo.slice(0, keepCount);
    rig.resetToSurface(stats.maxFuel, stats.maxHull, false);
    radarHighlightTimerRef.current = 0;
    cameraRef.current.snapTo(
      rig.x,
      rig.y,
      window.innerWidth,
      window.innerHeight,
      WORLD_COLS * TILE_SIZE,
      WORLD_ROWS * TILE_SIZE
    );
    if (lost > 0) {
      particlesRef.current.spawnFloatingText(rig.x, rig.y - 30, `TOWED: -${lost} ORE`, '#f87171', 1.1);
    }
    persistSave((prev) => ({ ...prev, cargo: [...rig.cargo], fuel: rig.fuel }));
    setHud((prev) => ({ ...prev, cargoCount: rig.cargo.length, fuel: rig.fuel, hull: rig.hull, atSurface: true, depth: 0 }));
    setEmergencyReason(null);
  }, [persistSave]);

  const handleSellCargo = useCallback(
    (bonusMultiplier = 1) => {
      const rig = rigRef.current;
      if (!rig || rig.cargo.length === 0) return;
      audioRef.current.unlock();
      const mult = getRelicMultiplier(saveDataRef.current.discoveredRelics);
      const total = Math.round(
        rig.cargo.reduce((acc, item) => acc + item.value, 0) * mult * bonusMultiplier
      );
      const soldCount = rig.cargo.length;
      rig.cargo = [];
      coinCascadeStepRef.current = Math.min(18, Math.max(4, soldCount));
      coinCascadeTimerRef.current = 0;
      particlesRef.current.spawnFloatingText(rig.x, rig.y - 24, `+$${total.toLocaleString()}`, '#34d399', 1.25);
      persistSave((prev) => ({ ...prev, cash: prev.cash + total, cargo: [] }));
      setHud((prev) => ({ ...prev, cargoCount: 0, cargoValue: 0 }));
    },
    [persistSave]
  );

  const handleSellItem = useCallback(
    (tileId: TileId) => {
      const rig = rigRef.current;
      if (!rig) return;
      const matching = rig.cargo.filter((item) => item.tileId === tileId);
      if (matching.length === 0) return;
      audioRef.current.unlock();
      const mult = getRelicMultiplier(saveDataRef.current.discoveredRelics);
      const total = Math.round(matching.reduce((acc, item) => acc + item.value, 0) * mult);
      rig.cargo = rig.cargo.filter((item) => item.tileId !== tileId);
      coinCascadeStepRef.current = Math.min(10, Math.max(2, matching.length));
      coinCascadeTimerRef.current = 0;
      particlesRef.current.spawnFloatingText(rig.x, rig.y - 24, `+$${total.toLocaleString()}`, '#34d399', 1.15);
      persistSave((prev) => ({ ...prev, cash: prev.cash + total, cargo: [...rig.cargo] }));
      setHud((prev) => ({ ...prev, cargoCount: rig.cargo.length }));
    },
    [persistSave]
  );

  const handleDropItem = useCallback(
    (tileId: TileId) => {
      const rig = rigRef.current;
      if (!rig) return;
      // drop the cheapest unit of this ore type
      let idx = -1;
      for (let i = 0; i < rig.cargo.length; i++) {
        if (rig.cargo[i].tileId === tileId && (idx < 0 || rig.cargo[i].value < rig.cargo[idx].value)) idx = i;
      }
      if (idx < 0) return;
      rig.cargo = rig.cargo.filter((_, i) => i !== idx);
      persistSave((prev) => ({ ...prev, cargo: [...rig.cargo] }));
      setHud((prev) => ({ ...prev, cargoCount: rig.cargo.length }));
    },
    [persistSave]
  );

  const handleDoubleSellCargo = useCallback(async () => {
    const ok = await portalRef.current.requestRewardedAd('double_cargo');
    if (ok) {
      handleSellCargo(2);
    }
  }, [handleSellCargo]);

  const handleRewardedRefuel = useCallback(async () => {
    setAdLoading(true);
    const ok = await portalRef.current.requestRewardedAd('emergency_refuel');
    setAdLoading(false);
    if (ok && rigRef.current) {
      const stats = computeStats(saveDataRef.current.upgradeLevels);
      rigRef.current.fuel = stats.maxFuel;
      rigRef.current.hull = stats.maxHull;
      audioRef.current.playUpgradeChime();
      setEmergencyReason(null);
    }
  }, []);

  // Initialize world, rig, input, and game loop once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const world = worldRef.current;
    world.generate();
    enemiesRef.current.populateFromWorld(world);
    pickupsRef.current.populate(world);

    const stats = computeStats(saveDataRef.current.upgradeLevels);
    const rig = new DrillRig(stats.maxFuel, stats.maxHull);
    rigRef.current = rig;

    // Adaptive resolution: weak GPUs / software canvases can't fill a full-res canvas at 60fps,
    // so render scale drops when fps stays low and recovers when there is headroom.
    const maxScale = Math.min(window.devicePixelRatio || 1, 1.25);
    const scaleSteps = [maxScale, 1, 0.85, 0.7].filter((v, i, arr) => v <= maxScale && arr.indexOf(v) === i);
    let scaleIdx = 0;
    let perfFrames = 0;
    let perfStart = performance.now();
    let lowStreak = 0;
    let highStreak = 0;
    const trackPerformance = () => {
      if (pausedRef.current) {
        perfFrames = 0;
        perfStart = performance.now();
        return;
      }
      perfFrames++;
      const elapsed = performance.now() - perfStart;
      if (elapsed < 1500) return;
      const fps = (perfFrames * 1000) / elapsed;
      perfFrames = 0;
      perfStart = performance.now();
      if (fps < 42 && scaleIdx < scaleSteps.length - 1) {
        if (++lowStreak >= 2) {
          scaleIdx++;
          lowStreak = 0;
          resize();
        }
      } else if (fps > 58 && scaleIdx > 0) {
        lowStreak = 0;
        if (++highStreak >= 4) {
          scaleIdx--;
          highStreak = 0;
          resize();
        }
      } else {
        lowStreak = 0;
        highStreak = 0;
      }
    };

    const resize = () => {
      const dpr = scaleSteps[scaleIdx] ?? 1;
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    inputRef.current.attach(canvas);
    cameraRef.current.snapTo(
      rig.x,
      rig.y,
      window.innerWidth,
      window.innerHeight,
      WORLD_COLS * TILE_SIZE,
      WORLD_ROWS * TILE_SIZE
    );

    let hudTimer = 0;

    const completeTileBreak = (col: number, row: number, tileId: TileId) => {
      const idx = row * WORLD_COLS + col;
      const meta = TILE_META[tileId];
      const cx = col * TILE_SIZE + TILE_SIZE / 2;
      const cy = row * TILE_SIZE + TILE_SIZE / 2;
      const currentStats = computeStats(saveDataRef.current.upgradeLevels);

      if (tileId === TileId.RELIC) {
        const relicId = world.relicIds[idx];
        const relic = RELICS[relicId];
        audioRef.current.playRelicFound();
        loopRef.current?.triggerHitStop(0.03);
        particlesRef.current.spawnSparkBurst(cx, cy, relic?.color ?? '#fde047', 26);
        cameraRef.current.addTrauma(0.35);

        if (relicId >= 0 && !saveDataRef.current.discoveredRelics.includes(relicId)) {
          persistSave((prev) => ({
            ...prev,
            discoveredRelics: [...prev.discoveredRelics, relicId],
            cash: prev.cash + 500,
          }));
          particlesRef.current.spawnFloatingText(cx, cy - 12, `RELIC: ${relic.name}! (+10% SELL)`, '#fde047', 1.15);
        } else {
          persistSave((prev) => ({ ...prev, cash: prev.cash + 500 }));
          particlesRef.current.spawnFloatingText(cx, cy - 12, '+$500 RELIC BONUS', '#fde047', 1.05);
        }
      } else if (tileId === TileId.GAS_POCKET || tileId === TileId.LAVA_POCKET) {
        const rawDmg = meta.hazardDamage * (1 - currentStats.hazardResist);
        rig.hull = Math.max(0, rig.hull - rawDmg);
        rig.damageFlash = 0.25;
        audioRef.current.playExplosion();
        cameraRef.current.addTrauma(0.75);
        particlesRef.current.spawnExplosion(cx, cy, meta.glowColor ?? '#f97316');
        particlesRef.current.spawnFloatingText(cx, cy - 10, `-${Math.round(rawDmg)} HULL`, '#ef4444', 1.1);
      } else if (meta.isOre || meta.value > 0) {
        if (meta.isCrystal) {
          audioRef.current.playCrystalChime();
          loopRef.current?.triggerHitStop(0.03);
          particlesRef.current.spawnSparkBurst(cx, cy, meta.glowColor ?? meta.accentColor, 18);
        } else {
          particlesRef.current.spawnRockDebris(cx, cy, meta.isOre ? meta.accentColor : meta.color, 10);
        }

        if (rig.cargo.length < currentStats.maxCargo) {
          rig.cargo.push({ tileId, value: meta.value });
          if (meta.isOre) runStatsRef.current.ore++;
          audioRef.current.playOreCollect(meta.value);
          const mult = getRelicMultiplier(saveDataRef.current.discoveredRelics);
          const est = Math.round(meta.value * mult);
          particlesRef.current.spawnFloatingText(
            cx,
            cy - 8,
            `+${meta.name} ($${est})`,
            meta.glowColor ?? (meta.isOre ? '#fbbf24' : '#d4d4d8')
          );
          persistSave((prev) => ({ ...prev, cargo: [...rig.cargo], fuel: rig.fuel }));
        } else {
          particlesRef.current.spawnFloatingText(cx, cy - 8, 'BAG FULL!', '#ef4444');
        }
      } else {
        particlesRef.current.spawnRockDebris(cx, cy, meta.accentColor, 8);
      }

      world.setTile(idx, TileId.AIR);
      world.revealAround(col, row, 3.2, 1);

      const { crushed } = world.settleUnstableGravel(col, row, rig.getCol(), rig.getRow());
      if (crushed) {
        const dmg = 12 * (1 - currentStats.hazardResist);
        rig.hull = Math.max(0, rig.hull - dmg);
        rig.damageFlash = 0.2;
        cameraRef.current.addTrauma(0.3);
        particlesRef.current.spawnRockDebris(rig.x, rig.y - 20, '#71717a', 10);
        particlesRef.current.spawnFloatingText(rig.x, rig.y - 20, `-${Math.round(dmg)} GRAVEL`, '#ef4444');
      }
    };

    const update = (dt: number) => {
      if (inputRef.current.consumePausePressed()) {
        setPaused((p) => !p);
        return;
      }
      if (inputRef.current.consumeRadarPressed()) {
        triggerRadar();
      }

      const currentStats = computeStats(saveDataRef.current.upgradeLevels);
      radarCooldownRef.current = Math.max(0, radarCooldownRef.current - dt);
      weaponCooldownRef.current = Math.max(0, weaponCooldownRef.current - dt);

      if (inputRef.current.consumeFirePressed() && weaponCooldownRef.current <= 0) {
        weaponCooldownRef.current = currentStats.weaponCooldown;
        let dx = 0;
        let dy = 1;
        if (rig.facing === 'left') {
          dx = -1;
          dy = 0;
        } else if (rig.facing === 'right') {
          dx = 1;
          dy = 0;
        } else if (rig.facing === 'up') {
          dx = 0;
          dy = -1;
        }
        enemiesRef.current.firePlayerBolt(rig.x, rig.y, dx, dy, currentStats.weaponDamage);
        audioRef.current.playLaserShot();
      }
      if (radarHighlightTimerRef.current > 0) {
        radarHighlightTimerRef.current = Math.max(0, radarHighlightTimerRef.current - dt);
        if (radarHighlightTimerRef.current === 0) {
          world.clearRadar();
        }
      }
      if (padPromptCooldownRef.current > 0) padPromptCooldownRef.current -= dt;
      if (rig.bounceTimer > 0) rig.bounceTimer -= dt;
      if (rig.damageFlash > 0) rig.damageFlash -= dt;

      // Coin cascade audio when selling cargo
      if (coinCascadeStepRef.current > 0) {
        coinCascadeTimerRef.current -= dt;
        if (coinCascadeTimerRef.current <= 0) {
          audioRef.current.playCoinCascade(20 - coinCascadeStepRef.current);
          coinCascadeStepRef.current--;
          coinCascadeTimerRef.current = 0.045;
        }
      }

      const axis = inputRef.current.getAxis();
      const row = rig.getRow();
      const col = rig.getCol();
      const depth = rowToMeters(row);

      // Update best depth
      if (depth > saveDataRef.current.bestDepth) {
        const prevBest = saveDataRef.current.bestDepth;
        // Every new 50m record pays a bonus
        const milestone = Math.floor(depth / 50) * 50;
        const bonus = milestone > 0 && milestone > prevBest ? milestone * 3 : 0;
        if (bonus > 0) {
          particlesRef.current.spawnFloatingText(rig.x, rig.y - 52, `NEW RECORD ${milestone}m  +$${bonus}`, '#fde047', 1.2);
          audioRef.current.playUpgradeChime();
        }
        saveDataRef.current = { ...saveDataRef.current, bestDepth: depth };
        persistSave((prev) => ({ ...prev, bestDepth: Math.max(prev.bestDepth, depth), cash: prev.cash + bonus }));
      }

      // Magma core ambient heat drain
      const biome = getBiomeAtRow(row);
      if (row >= SURFACE_ROWS && biome.name !== lastBiomeRef.current) {
        if (lastBiomeRef.current !== '') setBiomeBanner({ name: biome.name, key: Date.now() });
        lastBiomeRef.current = biome.name;
      } else if (row < SURFACE_ROWS) {
        lastBiomeRef.current = '';
      }
      if (biome.ambientHeat > 0 && row >= SURFACE_ROWS) {
        const heatDmg = biome.ambientHeat * (1 - currentStats.hazardResist) * dt;
        rig.hull = Math.max(0, rig.hull - heatDmg);
      }

      // Surface hull repair & building E-key interaction (Fuel is bought at Fuel Station!)
      if (row < SURFACE_ROWS) {
        rig.hull = currentStats.maxHull;

        // Press E to enter Garage, Sell Shop, Fuel Station, or Museum when in front of them
        if (inputRef.current.consumeInteractPressed()) {
          const building = buildingAtCol(col);
          if (building) setSurfaceModalTab(building);
        }

        // Back from an expedition: show a short run summary
        if (wasUndergroundRef.current) {
          wasUndergroundRef.current = false;
          const run = runStatsRef.current;
          if (run.deepest > 0) {
            particlesRef.current.spawnFloatingText(
              rig.x,
              rig.y - 46,
              `RUN: ${run.deepest}m deep • ${run.ore} ore • ${run.kills} kills`,
              '#93c5fd',
              1.05
            );
          }
          runStatsRef.current = { ore: 0, kills: 0, deepest: 0 };
        }
      } else {
        inputRef.current.consumeInteractPressed();
        wasUndergroundRef.current = true;
        runStatsRef.current.deepest = Math.max(runStatsRef.current.deepest, depth);
      }

      // Low-fuel warning: not enough to fly back up (with a safety margin)
      const neededFuel = fuelToSurface(row, currentStats.thrusterBurnMult);
      const fuelWarning = row >= SURFACE_ROWS + 2 && rig.fuel < neededFuel * 1.1 + 4;
      if (fuelWarning && !fuelWarnedRef.current) {
        audioRef.current.playWarningBeep();
        particlesRef.current.spawnFloatingText(rig.x, rig.y - 36, 'LOW FUEL — HEAD BACK UP!', '#f59e0b', 1.1);
      }
      fuelWarnedRef.current = fuelWarning;

      // Check failure conditions underground
      if (row >= SURFACE_ROWS) {
        if (rig.hull <= 0) {
          setEmergencyReason('hull');
          return;
        }
        if (rig.fuel <= 0 && !rig.drilling) {
          setEmergencyReason('fuel');
          return;
        }
      }

      // Active drilling interpolation
      if (rig.drilling) {
        rig.thrusterActive = false;
        rig.drillSpinPhase += dt * 16;
        rig.drilling.progress += dt / rig.drilling.duration;

        const meta = TILE_META[rig.drilling.tileId];
        audioRef.current.playDrillRumble(meta.hardness);
        cameraRef.current.addTrauma(Math.min(0.18, meta.hardness * 0.012) * dt * 12);

        if (Math.random() < 0.45) {
          particlesRef.current.spawnRockDebris(
            rig.drilling.targetX,
            rig.drilling.targetY,
            meta.accentColor,
            1
          );
        }

        const t = Math.min(1, rig.drilling.progress);
        rig.x = rig.drilling.startX + (rig.drilling.targetX - rig.drilling.startX) * t;
        rig.y = rig.drilling.startY + (rig.drilling.targetY - rig.drilling.startY) * t;

        if (t >= 1) {
          const { col: dc, row: dr, tileId } = rig.drilling;
          rig.drilling = null;
          completeTileBreak(dc, dr, tileId);
        }
      } else {
        // Free movement & initiating drills
        rig.thrusterActive = axis.y < 0 && rig.fuel > 0;

        if (rig.thrusterActive) {
          rig.facing = 'up';
          rig.vy = Math.max(-290, rig.vy - 820 * dt);
          rig.fuel = Math.max(0, rig.fuel - 6.5 * currentStats.thrusterBurnMult * dt);
          audioRef.current.playThrusterHiss();
          if (Math.random() < 0.5) {
            particlesRef.current.spawnThrusterSmoke(rig.x, rig.y);
          }
        } else {
          rig.vy = Math.min(540, rig.vy + 680 * dt);
        }

        // Horizontal movement
        if (axis.x !== 0) {
          rig.facing = axis.x < 0 ? 'left' : 'right';
          rig.vx = axis.x * 195;
          if (row >= SURFACE_ROWS) {
            rig.fuel = Math.max(0, rig.fuel - 0.8 * currentStats.thrusterBurnMult * dt);
          }
        } else {
          rig.vx *= Math.pow(0.001, dt);
        }

        if (axis.y > 0) {
          rig.facing = 'down';
        }

        // Horizontal collision / side drilling
        const nextX = rig.x + rig.vx * dt;
        const halfW = 16;
        const checkCol = rig.vx > 0 ? Math.floor((nextX + halfW) / TILE_SIZE) : Math.floor((nextX - halfW) / TILE_SIZE);
        const curRow = Math.floor(rig.y / TILE_SIZE);
        const sideTile = world.getTile(checkCol, curRow);

        if (TILE_META[sideTile].isSolid) {
          if (axis.x !== 0 && rig.grounded && rig.bounceTimer <= 0 && checkCol >= 0 && checkCol < WORLD_COLS) {
            const meta = TILE_META[sideTile];
            if (meta.minTier > currentStats.drillTier) {
              rig.bounceTimer = 0.28;
              rig.vx = -axis.x * 120;
              audioRef.current.playMetalClang();
              cameraRef.current.addTrauma(0.25);
              particlesRef.current.spawnFloatingText(
                rig.x,
                rig.y - 24,
                meta.minTier > 10 ? 'INDESTRUCTIBLE' : `DRILL TIER ${meta.minTier} REQUIRED`,
                '#f87171'
              );
            } else if (rig.fuel > 0 || row < SURFACE_ROWS) {
              const duration = Math.max(0.14, (meta.hardness * 0.16) / currentStats.drillSpeed);
              rig.drilling = {
                col: checkCol,
                row: curRow,
                startX: rig.x,
                startY: rig.y,
                targetX: checkCol * TILE_SIZE + TILE_SIZE / 2,
                targetY: curRow * TILE_SIZE + TILE_SIZE / 2,
                progress: 0,
                duration,
                tileId: sideTile,
              };
              rig.vx = 0;
              rig.vy = 0;
              if (curRow >= SURFACE_ROWS) {
                rig.fuel = Math.max(0, rig.fuel - 1.4 * currentStats.thrusterBurnMult);
              }
            }
          } else {
            rig.vx = 0;
          }
        } else {
          rig.x = Math.max(halfW, Math.min(WORLD_COLS * TILE_SIZE - halfW, nextX));
        }

        // Vertical collision / downward drilling
        const nextY = rig.y + rig.vy * dt;
        const halfH = 18;
        rig.grounded = false;

        if (rig.vy >= 0) {
          const footRow = Math.floor((nextY + halfH) / TILE_SIZE);
          const footCol = Math.floor(rig.x / TILE_SIZE);
          const belowTile = world.getTile(footCol, footRow);

          if (TILE_META[belowTile].isSolid) {
            // Fall damage check
            if (rig.vy > 370 && !rig.thrusterActive) {
              const fallDmg = Math.round(((rig.vy - 350) / 14) * (1 - currentStats.hazardResist));
              if (fallDmg > 2) {
                rig.hull = Math.max(0, rig.hull - fallDmg);
                rig.damageFlash = 0.25;
                audioRef.current.playExplosion();
                cameraRef.current.addTrauma(0.45);
                particlesRef.current.spawnFloatingText(rig.x, rig.y - 22, `-${fallDmg} FALL`, '#ef4444');
              }
            }

            rig.y = footRow * TILE_SIZE - halfH;
            rig.vy = 0;
            rig.grounded = true;

            if (axis.y > 0 && rig.bounceTimer <= 0 && footRow < WORLD_ROWS) {
              const meta = TILE_META[belowTile];
              if (meta.minTier > currentStats.drillTier) {
                rig.bounceTimer = 0.28;
                rig.vy = -120;
                audioRef.current.playMetalClang();
                cameraRef.current.addTrauma(0.25);
                particlesRef.current.spawnFloatingText(
                  rig.x,
                  rig.y - 24,
                  meta.minTier > 10 ? 'INDESTRUCTIBLE' : `DRILL TIER ${meta.minTier} REQUIRED`,
                  '#f87171'
                );
              } else if (rig.fuel > 0 || footRow <= SURFACE_ROWS) {
                const duration = Math.max(0.14, (meta.hardness * 0.16) / currentStats.drillSpeed);
                rig.drilling = {
                  col: footCol,
                  row: footRow,
                  startX: rig.x,
                  startY: rig.y,
                  targetX: footCol * TILE_SIZE + TILE_SIZE / 2,
                  targetY: footRow * TILE_SIZE + TILE_SIZE / 2,
                  progress: 0,
                  duration,
                  tileId: belowTile,
                };
                rig.fuel = Math.max(0, rig.fuel - 1.4 * currentStats.thrusterBurnMult);
              }
            }
          } else {
            rig.y = Math.max(halfH, nextY);
          }
        } else {
          const headRow = Math.floor((nextY - halfH) / TILE_SIZE);
          const headCol = Math.floor(rig.x / TILE_SIZE);
          const aboveTile = world.getTile(headCol, headRow);
          if (TILE_META[aboveTile].isSolid) {
            rig.y = (headRow + 1) * TILE_SIZE + halfH;
            rig.vy = 0;
          } else {
            rig.y = Math.max(halfH, nextY);
          }
        }
      }

      // Reveal around rig headlamp
      world.revealAround(rig.getCol(), rig.getRow(), 3.2, 1);

      enemiesRef.current.update(
        dt,
        world,
        rig,
        particlesRef.current,
        audioRef.current,
        cameraRef.current,
        currentStats.hazardResist,
        ({ reward, fuelBonus }) => {
          runStatsRef.current.kills++;
          rig.fuel = Math.min(currentStats.maxFuel, rig.fuel + fuelBonus);
          persistSave((prev) => ({ ...prev, cash: prev.cash + reward, fuel: rig.fuel }));
        }
      );

      for (const p of pickupsRef.current.collect(rig.x, rig.y)) {
        if (p.kind === 'fuel') {
          rig.fuel = Math.min(currentStats.maxFuel, rig.fuel + p.amount);
          particlesRef.current.spawnFloatingText(p.x, p.y - 14, `+${p.amount}L FUEL CAN`, '#fbbf24', 1.05);
        } else if (p.kind === 'repair') {
          rig.hull = Math.min(currentStats.maxHull, rig.hull + p.amount);
          particlesRef.current.spawnFloatingText(p.x, p.y - 14, `+${p.amount} HULL REPAIR`, '#34d399', 1.05);
        } else {
          persistSave((prev) => ({ ...prev, cash: prev.cash + p.amount }));
          particlesRef.current.spawnFloatingText(p.x, p.y - 14, `+$${p.amount} LOST CACHE`, '#fde047', 1.05);
        }
        particlesRef.current.spawnSparkBurst(p.x, p.y, p.kind === 'repair' ? '#34d399' : '#fbbf24', 12);
        audioRef.current.playCrystalChime(1.3);
      }

      particlesRef.current.update(dt);
      cameraRef.current.follow(
        rig.x,
        rig.y,
        window.innerWidth,
        window.innerHeight,
        WORLD_COLS * TILE_SIZE,
        WORLD_ROWS * TILE_SIZE,
        dt
      );

      hudTimer += dt;
      if (hudTimer >= 0.12) {
        hudTimer = 0;
        setHud({
          depth,
          biomeName: biome.name,
          fuel: rig.fuel,
          maxFuel: currentStats.maxFuel,
          hull: rig.hull,
          maxHull: currentStats.maxHull,
          cargoCount: rig.cargo.length,
          maxCargo: currentStats.maxCargo,
          radarCooldownRemaining: radarCooldownRef.current,
          radarCooldownTotal: currentStats.radarCooldown,
          atSurface: row < SURFACE_ROWS,
          nearBuilding: row < SURFACE_ROWS ? buildingAtCol(col) : null,
          cargoValue: Math.round(
            rig.cargo.reduce((acc, item) => acc + item.value, 0) *
              getRelicMultiplier(saveDataRef.current.discoveredRelics)
          ),
          fuelWarning,
        });
      }
    };

    const render = () => {
      trackPerformance();
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const cam = cameraRef.current;
      const camX = cam.x + cam.shakeX;
      const camY = cam.y + cam.shakeY;

      worldRendererRef.current.render(
        ctx,
        world,
        rig,
        inputRef.current,
        saveDataRef.current.discoveredRelics,
        camX,
        camY,
        viewW,
        viewH
      );
      pickupsRef.current.render(ctx, world, camX, camY, viewW, viewH, performance.now());
      enemiesRef.current.render(ctx, world, rig, camX, camY, viewW, viewH);
      particlesRef.current.render(ctx, camX, camY);

      const maxHull = computeStats(saveDataRef.current.upgradeLevels).maxHull;
      const hullPct = rig.hull / maxHull;
      const danger = Math.max(rig.damageFlash > 0 ? 0.6 : 0, hullPct < 0.3 ? (0.3 - hullPct) / 0.3 : 0);
      if (danger > 0 && rig.getRow() >= SURFACE_ROWS) {
        worldRendererRef.current.renderDangerVignette(ctx, viewW, viewH, danger);
      }
    };

    const loop = new GameLoop(update, render);
    loopRef.current = loop;
    loop.start();
    if (import.meta.env.DEV) {
      (window as unknown as { __coreDriller: unknown }).__coreDriller = { rig, loop, world, pausedRef, input: inputRef.current, renderer: worldRendererRef.current, enemies: enemiesRef.current, particles: particlesRef.current, pickups: pickupsRef.current };
    }

    return () => {
      loop.stop();
      inputRef.current.detach();
      window.removeEventListener('resize', resize);
      portalRef.current.gameplayStop();
    };
  }, [persistSave, triggerRadar]);

  const relicMult = getRelicMultiplier(saveData.discoveredRelics);
  const handleTogglePause = useCallback(() => setPaused((p) => !p), []);
  const handleOpenInventory = useCallback(() => setInventoryOpen(true), []);
  const handleFire = useCallback(() => {
    audioRef.current.unlock();
    inputRef.current.triggerFire();
  }, []);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    const cam = cameraRef.current;
    const worldX = e.clientX + cam.x + cam.shakeX;
    const worldY = e.clientY + cam.y + cam.shakeY;
    const building = worldRendererRef.current.getSurfaceBuildingAt(worldX, worldY);
    if (building) {
      setSurfaceModalTab(building);
      return;
    }
    const rig = rigRef.current;
    if (rig && weaponCooldownRef.current <= 0) {
      const stats = computeStats(saveDataRef.current.upgradeLevels);
      weaponCooldownRef.current = stats.weaponCooldown;
      audioRef.current.unlock();
      enemiesRef.current.firePlayerBolt(rig.x, rig.y, worldX - rig.x, worldY - rig.y, stats.weaponDamage);
      audioRef.current.playLaserShot();
    }
  }, []);

  const lastInspectRef = useRef('');
  const setInspected = useCallback((v: { name: string; tag: string; color: string } | null) => {
    const key = v ? v.name + v.tag : '';
    if (key === lastInspectRef.current) return;
    lastInspectRef.current = key;
    setInspectedTile(v);
  }, []);

  const handleCanvasMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (pausedRef.current) return;
    const cam = cameraRef.current;
    const worldX = e.clientX + cam.x + cam.shakeX;
    const worldY = e.clientY + cam.y + cam.shakeY;
    const col = Math.floor(worldX / TILE_SIZE);
    const row = Math.floor(worldY / TILE_SIZE);
    if (col < 0 || col >= WORLD_COLS || row < SURFACE_ROWS || row >= WORLD_ROWS) {
      setInspected(null);
      return;
    }
    const idx = row * WORLD_COLS + col;
    const tile = worldRef.current.tiles[idx] as TileId;
    const rev = worldRef.current.revealed[idx];
    const rig = rigRef.current;
    const dist = rig ? Math.hypot(col - rig.getCol(), row - rig.getRow()) : 99;
    if (tile === TileId.AIR || (rev === 0 && dist > 3.35)) {
      setInspected(null);
      return;
    }
    const meta = TILE_META[tile];
    const tag = meta.isOre
      ? `$${meta.value}`
      : meta.minTier > 1 && meta.minTier < 10
      ? `Tier ${meta.minTier}`
      : meta.isHazard
      ? 'Hazard'
      : '';
    setInspected({
      name: meta.name,
      tag,
      color: meta.isOre ? meta.accentColor : meta.color,
    });
  }, [setInspected]);

  const hasSave =
    saveData.cash > 0 ||
    saveData.bestDepth > 0 ||
    saveData.discoveredRelics.length > 0 ||
    saveData.cargo.length > 0 ||
    saveData.upgradeLevels.drill > 1 ||
    saveData.upgradeLevels.fuel > 1 ||
    saveData.upgradeLevels.cargo > 1 ||
    saveData.upgradeLevels.hull > 1 ||
    saveData.upgradeLevels.radar > 1;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#09090b]">
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onMouseMove={handleCanvasMouseMove}
        onMouseLeave={() => setInspected(null)}
        className="block h-full w-full cursor-pointer"
      />

      {started && (
        <HudOverlay
          depth={hud.depth}
          biomeName={hud.biomeName}
          displayCash={displayCash}
          relicMultiplier={relicMult}
          relicCount={saveData.discoveredRelics.length}
          drillTier={computeStats(saveData.upgradeLevels).drillTier}
          fuel={hud.fuel}
          maxFuel={hud.maxFuel}
          hull={hud.hull}
          maxHull={hud.maxHull}
          cargoCount={hud.cargoCount}
          maxCargo={hud.maxCargo}
          radarCooldownRemaining={hud.radarCooldownRemaining}
          radarCooldownTotal={hud.radarCooldownTotal}
          muted={saveData.muted}
          inspectedTile={inspectedTile}
          bestDepth={saveData.bestDepth}
          discoveredRelics={saveData.discoveredRelics}
          nearBuilding={hud.nearBuilding}
          cargoValue={hud.cargoValue}
          fuelWarning={hud.fuelWarning}
          onEnterBuilding={setSurfaceModalTab}
          onFire={handleFire}
          onTriggerRadar={triggerRadar}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onOpenInventory={handleOpenInventory}
        />
      )}

      {started && biomeBanner && (
        <div
          key={biomeBanner.key}
          className="biome-banner pointer-events-none fixed left-1/2 top-[22%] z-30 -translate-x-1/2 text-center"
          onAnimationEnd={() => setBiomeBanner(null)}
        >
          <div className="text-[11px] font-bold uppercase tracking-[0.4em] text-zinc-400">Entering</div>
          <div className="mt-1 font-mono text-3xl font-black uppercase tracking-wider text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] sm:text-4xl">
            {biomeBanner.name}
          </div>
        </div>
      )}

      {!started && (
        <TitleOverlay
          hasSave={hasSave}
          cash={saveData.cash}
          bestDepth={saveData.bestDepth}
          relicCount={saveData.discoveredRelics.length}
          muted={saveData.muted}
          onToggleMute={handleToggleMute}
          onContinue={handleContinue}
          onNewGame={handleNewGame}
        />
      )}

      {inventoryOpen && (
        <InventoryModal
          cargo={rigRef.current?.cargo ?? []}
          maxCargo={hud.maxCargo}
          discoveredRelics={saveData.discoveredRelics}
          onDropItem={handleDropItem}
          onClose={() => setInventoryOpen(false)}
        />
      )}

      {surfaceModalTab && (
        <SurfaceModal
          panel={surfaceModalTab}
          cash={saveData.cash}
          upgradeLevels={saveData.upgradeLevels}
          discoveredRelics={saveData.discoveredRelics}
          cargo={rigRef.current?.cargo ?? []}
          fuel={hud.fuel}
          maxFuel={hud.maxFuel}
          bestDepth={saveData.bestDepth}
          onChangePanel={setSurfaceModalTab}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyFuel={handleBuyFuel}
          onSellCargo={handleSellCargo}
          onSellItem={handleSellItem}
          onDoubleSellCargo={handleDoubleSellCargo}
          onResetSave={handleResetSave}
          onClose={() => setSurfaceModalTab(null)}
        />
      )}

      {paused && !surfaceModalTab && !inventoryOpen && !emergencyReason && (
        <PauseModal
          depth={hud.depth}
          bestDepth={saveData.bestDepth}
          cash={saveData.cash}
          cargoCount={hud.cargoCount}
          maxCargo={hud.maxCargo}
          relicCount={saveData.discoveredRelics.length}
          muted={saveData.muted}
          onResume={() => setPaused(false)}
          onToggleMute={handleToggleMute}
          onReturnToSurface={() => {
            handleTowWithPenalty();
            setPaused(false);
          }}
          onMainMenu={() => {
            if (rigRef.current) {
              persistSave((prev) => ({
                ...prev,
                cargo: [...rigRef.current!.cargo],
                fuel: rigRef.current!.fuel,
              }));
            }
            setPaused(false);
            setStarted(false);
            portalRef.current.gameplayStop();
          }}
        />
      )}

      {emergencyReason && (
        <Panel
          size="sm"
          accent="red"
          icon={<AlertTriangle className="h-5 w-5" />}
          title={emergencyReason === 'fuel' ? 'Fuel depleted' : 'Hull breached'}
          subtitle={`Stranded at -${hud.depth}m`}
          closeOnBackdrop={false}
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm text-zinc-400">
              {emergencyReason === 'fuel'
                ? 'Your tank is empty and the rig cannot fly. '
                : 'The hull gave way and the rig shut down. '}
              Call an emergency drop to keep going, or get towed home.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <StatTile label="Depth" value={`-${hud.depth}m`} />
              <StatTile label="Cargo" value={`${hud.cargoCount} items`} tone="text-sky-300" />
              <StatTile label="At risk" value={`$${Math.round(hud.cargoValue * 0.3).toLocaleString()}`} tone="text-red-300" />
            </div>
            <button
              onClick={handleRewardedRefuel}
              disabled={adLoading}
              autoFocus
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
            >
              <Tv className="h-4 w-4" />
              {adLoading ? 'Calling the drop…' : 'Emergency drop: full fuel + repair'}
            </button>
            <button
              onClick={handleTowWithPenalty}
              disabled={adLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Tow to surface (keep 70% of cargo)
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
