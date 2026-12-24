import React, { useEffect, useRef } from 'react';
import type { PersistentGameState, SimulationRuntime } from '../types/game';
import { FLOOR_BIOMES } from '../elements/floors/floorData';
import { renderSurfaceGate } from '../elements/floors/renderSurfaceGate';
import { renderFloor, type FloorGeometry } from '../elements/floors/renderFloor';
import { renderFloorTraps } from '../elements/traps/renderTrap';
import {
  TRAP_SLOT_POSITIONS,
} from '../elements/traps/trapData';
import { countFloorGoblins } from '../characters/goblins/goblinData';
import {
  characterLayerFilter,
  drawFallenHero,
  drawGoblinGround,
  drawGoblinSprite,
  drawHeroGround,
  drawHeroSprite,
  drawLootLights,
  drawTrapLights,
  HERO_SCALE,
  BOSS_SCALE,
} from './characterFx';
import { renderBossChests, renderLootCoins } from '../elements/loot/renderLoot';
import { renderVfx } from '../elements/vfx/renderVfx';
import { formatCurrency } from '../utils/format';

const SURFACE_HEIGHT = 92;
const FLOOR_HEIGHT = 176;

interface TapRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
}

interface DungeonCanvasProps {
  stateRef: React.MutableRefObject<PersistentGameState>;
  runtimeRef: React.MutableRefObject<SimulationRuntime>;
  floorCount: number;
  expandToFill?: boolean;
  selectedFloorIndex: number;
  selectedSlotIndex: number;
  onSelectFloor: (floorIndex: number) => void;
  onSelectTrapSlot: (floorIndex: number, slotIndex: number) => void;
  onTapHero: (heroId: string) => void;
  onCollectCoin: (coinId: string) => void;
  onOpenChest: (chestId: string) => void;
}

export const DungeonCanvas: React.FC<DungeonCanvasProps> = ({
  stateRef,
  runtimeRef,
  floorCount,
  expandToFill = false,
  selectedFloorIndex,
  selectedSlotIndex,
  onSelectFloor,
  onSelectTrapSlot,
  onTapHero,
  onCollectCoin,
  onOpenChest,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerRef = useRef<HTMLCanvasElement | null>(null);
  const dimsRef = useRef({ width: 800, height: SURFACE_HEIGHT + floorCount * FLOOR_HEIGHT });
  const verticalScaleRef = useRef(1);
  const pointerRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  const selectedSlotRef = useRef(selectedSlotIndex);
  selectedSlotRef.current = selectedSlotIndex;
  const tapRipplesRef = useRef<TapRipple[]>([]);

  const totalHeight = SURFACE_HEIGHT + floorCount * FLOOR_HEIGHT;
  const lastScrolledFloorRef = useRef<number>(selectedFloorIndex);

  // Smoothly scroll the parent dungeon viewport to reveal newly selected or excavated deep floors
  useEffect(() => {
    if (lastScrolledFloorRef.current === selectedFloorIndex) return;
    lastScrolledFloorRef.current = selectedFloorIndex;
    const scrollParent = containerRef.current?.parentElement;
    if (!scrollParent) return;
    const floorTop =
      (SURFACE_HEIGHT + selectedFloorIndex * FLOOR_HEIGHT) * verticalScaleRef.current;
    const floorBottom = floorTop + FLOOR_HEIGHT * verticalScaleRef.current;
    const viewTop = scrollParent.scrollTop;
    const viewBottom = viewTop + scrollParent.clientHeight;
    if (floorTop < viewTop + 12 || floorBottom > viewBottom - 12) {
      const targetTop = Math.max(0, floorTop - (scrollParent.clientHeight - FLOOR_HEIGHT) / 2);
      scrollParent.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [selectedFloorIndex]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewportHeight = expandToFill
        ? Math.max(totalHeight, container.parentElement?.clientHeight ?? totalHeight)
        : totalHeight;
      const nextCanvasW = Math.floor(width * dpr);
      const nextCanvasH = Math.floor(viewportHeight * dpr);
      verticalScaleRef.current = 1;
      dimsRef.current = { width, height: viewportHeight };
      // Only reassign canvas backing store when dimensions actually change (avoids blank flash)
      if (canvas.width !== nextCanvasW || canvas.height !== nextCanvasH) {
        canvas.width = nextCanvasW;
        canvas.height = nextCanvasH;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${viewportHeight}px`;
        drawFrame(performance.now(), false);
      }
    };

    let rafId = 0;
    let lastDrawTs = performance.now();

    const drawFrame = (now: number, scheduleNext = true) => {
      const frameDt = Math.min(0.05, Math.max(0.001, (now - lastDrawTs) / 1000));
      lastDrawTs = now;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const state = stateRef.current;
      const runtime = runtimeRef.current;
      const { width, height } = dimsRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const frenzyActive = state.frenzyRemaining > 0;

      ctx.save();
      ctx.scale(dpr, dpr * verticalScaleRef.current);

      // Optional micro-shake on Boss kills & floor excavations
      if (runtime.screenShake > 0.2 && !state.settings.reducedMotion) {
        const mag = runtime.screenShake;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Top surface entrance sky & gatehouse aligned with Floor 1 top-entry descent shaft
      const corridorLeft = width < 460 ? 10 : 20;
      const corridorWidth = Math.max(200, width - corridorLeft * 2);
      const entryX = Math.round(corridorLeft + corridorWidth * 0.07);
      renderSurfaceGate(ctx, width, SURFACE_HEIGHT, runtime.elapsedTime, frenzyActive, entryX);

      // 2. Compute corridor geometry for every excavated floor
      const geoms: FloorGeometry[] = state.floors.map((floor) => {
        const y = SURFACE_HEIGHT + floor.depthIndex * FLOOR_HEIGHT;
        return {
          y,
          height: FLOOR_HEIGHT,
          floorLineY: y + FLOOR_HEIGHT - 22,
          corridorLeft,
          corridorWidth,
        };
      });

      // 3. Render floors, biome props, torches, Vault Door, & traps (with live range overlay)
      for (let i = 0; i < state.floors.length; i++) {
        const floor = state.floors[i];
        const biome = FLOOR_BIOMES[floor.depthIndex] ?? FLOOR_BIOMES[0];
        const geom = geoms[i];
        const isFloorSelected = floor.depthIndex === state.selectedFloorIndex;

        renderFloor(
          ctx,
          biome,
          floor,
          geom,
          width,
          isFloorSelected,
          i + 1 < state.floors.length,
          runtime.elapsedTime,
          frenzyActive,
          state.vaultIntegrity,
          state.vaultMaxIntegrity,
          countFloorGoblins(floor.goblins)
        );
        renderFloorTraps(
          ctx,
          floor.depthIndex,
          floor.trapSlots,
          runtime.trapRuntimes,
          geom,
          runtime.elapsedTime,
          isFloorSelected ? selectedSlotRef.current : null
        );
      }

      // 4. Light pass: trap glows, loot glows, then team-coloured pools under characters
      const time = runtime.elapsedTime;
      drawTrapLights(ctx, state.floors, runtime.trapRuntimes, geoms, time);
      drawLootLights(ctx, runtime.coins, runtime.chests, geoms, time);
      for (const worker of runtime.goblinVisuals) {
        const geom = geoms[worker.floorIndex];
        if (geom) drawGoblinGround(ctx, worker, geom, time);
      }
      for (const hero of runtime.heroes) {
        const geom = geoms[hero.floorIndex];
        if (geom) drawHeroGround(ctx, hero, geom, time);
      }

      // 5. Characters go on their own layer so one outline filter inks every sprite at once
      const layer = layerRef.current ?? (layerRef.current = document.createElement('canvas'));
      if (layer.width !== canvas.width || layer.height !== canvas.height) {
        layer.width = canvas.width;
        layer.height = canvas.height;
      }
      const lctx = layer.getContext('2d');
      const drawTarget = lctx ?? ctx;
      if (lctx) {
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, layer.width, layer.height);
        lctx.setTransform(ctx.getTransform());
      }
      for (const fallen of runtime.fallenHeroes ?? []) {
        const geom = geoms[fallen.hero.floorIndex];
        if (geom) drawFallenHero(drawTarget, fallen, geom, time);
      }
      for (const worker of runtime.goblinVisuals) {
        const geom = geoms[worker.floorIndex];
        if (geom) drawGoblinSprite(drawTarget, worker, geom);
      }
      // Draw regular raiders first, bosses last so they stay on top
      for (const hero of runtime.heroes) {
        if (hero.isBoss) continue;
        const geom = geoms[hero.floorIndex];
        if (geom) drawHeroSprite(drawTarget, hero, geom, time);
      }
      for (const hero of runtime.heroes) {
        if (!hero.isBoss) continue;
        const geom = geoms[hero.floorIndex];
        if (geom) drawHeroSprite(drawTarget, hero, geom, time);
      }
      if (lctx) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.filter = characterLayerFilter(dpr);
        ctx.drawImage(layer, 0, 0);
        ctx.filter = 'none';
        ctx.restore();
      }

      // 6. Render coins, Boss Treasure Chests, and VFX particles / floating numbers
      renderLootCoins(ctx, runtime.coins, geoms, runtime.elapsedTime);
      renderBossChests(ctx, runtime.chests, geoms, runtime.elapsedTime);
      renderVfx(ctx, runtime.particles, runtime.floatingTexts, geoms);

      // 6b. Render carved unexcavated bedrock strata below the deepest floor when viewport is taller
      if (height > totalHeight) {
        drawUnexcavatedBedrock(ctx, width, totalHeight, height, state.floors.length);
      }

      // 7. Render crisp tap-strike impact ripples
      const ripples = tapRipplesRef.current;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += frameDt;
        if (r.age >= r.maxAge) {
          ripples.splice(i, 1);
          continue;
        }
        const t = r.age / r.maxAge;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = 2 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, 7 + t * 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Subtle Wave Phase / Active Event status ribbon on top-right of Surface Gate
      const activeCaravans = runtime.heroes.filter((h) => h.isCaravan).length;
      if (state.goldRushRemaining > 0) {
        const badgeText = `GOLD RUSH 2.5× GP · ${Math.ceil(state.goldRushRemaining)}s`;
        drawSurfaceStatusRibbon(ctx, width, SURFACE_HEIGHT, badgeText, '#FDE047');
      } else if (activeCaravans > 0) {
        const badgeText = `GOLDEN CARAVAN ACTIVE (×${activeCaravans}) · PLUNDER NOW!`;
        drawSurfaceStatusRibbon(ctx, width, SURFACE_HEIGHT, badgeText, '#FDE047');
      } else if (runtime.wavePhase === 'INTERMISSION' && runtime.lastWaveClear) {
        const badgeText = `WAVE ${runtime.lastWaveClear.waveCleared} CLEARED · +${formatCurrency(runtime.lastWaveClear.goldBonus)}`;
        drawSurfaceStatusRibbon(ctx, width, SURFACE_HEIGHT, badgeText, '#2EA06B');
      } else if (runtime.activeBoss) {
        const badgeText = `BOSS ACTIVE · ${runtime.activeBoss.name.toUpperCase()}`;
        drawSurfaceStatusRibbon(ctx, width, SURFACE_HEIGHT, badgeText, '#EF4444');
      }

      ctx.restore();
      if (scheduleNext) {
        rafId = requestAnimationFrame((ts) => drawFrame(ts, true));
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    if (container.parentElement) observer.observe(container.parentElement);

    rafId = requestAnimationFrame((ts) => drawFrame(ts, true));

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [stateRef, runtimeRef, totalHeight, expandToFill]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = ((e.clientY - rect.top) * dimsRef.current.height) / rect.height;

    const state = stateRef.current;
    const runtime = runtimeRef.current;
    const isTouch = e.pointerType === 'touch';
    const touchPad = isTouch ? 12 : 0;
    const corridorLeft = dimsRef.current.width < 460 ? 10 : 20;
    const corridorWidth = Math.max(200, dimsRef.current.width - corridorLeft * 2);

    // Priority 0: Tap Strike heroes (even while descending from the top Surface Gate)
    for (const hero of runtime.heroes) {
      if (hero.hp <= 0) continue;
      const heroFloorLineY =
        SURFACE_HEIGHT + hero.floorIndex * FLOOR_HEIGHT + FLOOR_HEIGHT - 22;
      const hx = corridorLeft + hero.x * corridorWidth;
      // Sprites are drawn scaled up from the feet, so scale the hit box to match
      const s = hero.isBoss ? BOSS_SCALE : HERO_SCALE;
      const hitRadiusX = (hero.isBoss ? 30 : 22) * s + touchPad;
      const hitCenterY = heroFloorLineY - ((hero.dropY ?? 0) + (hero.isBoss ? 26 : 18)) * s;
      if (Math.abs(px - hx) <= hitRadiusX && Math.abs(py - hitCenterY) <= 32 * s + touchPad) {
        tapRipplesRef.current.push({
          x: px,
          y: py,
          age: 0,
          maxAge: 0.28,
          color: hero.isBoss ? '#F87171' : '#F5C768',
        });
        onTapHero(hero.id);
        return;
      }
    }

    if (py < SURFACE_HEIGHT) return;
    const floorIndex = Math.floor((py - SURFACE_HEIGHT) / FLOOR_HEIGHT);
    if (floorIndex < 0 || floorIndex >= state.floors.length) return;
    const floorLineY = SURFACE_HEIGHT + floorIndex * FLOOR_HEIGHT + FLOOR_HEIGHT - 22;

    // Priority 1: Click unopened Boss Treasure Chest
    for (const chest of runtime.chests) {
      if (chest.floorIndex !== floorIndex) continue;
      const cx = corridorLeft + chest.x * corridorWidth;
      if (Math.abs(px - cx) <= 28 + touchPad && Math.abs(py - (floorLineY - 14)) <= 28 + touchPad) {
        tapRipplesRef.current.push({
          x: cx,
          y: floorLineY - 14,
          age: 0,
          maxAge: 0.35,
          color: '#C084FC',
        });
        onOpenChest(chest.id);
        return;
      }
    }

    // Priority 2: Click loose coins
    for (const coin of runtime.coins) {
      if (coin.collected || coin.floorIndex !== floorIndex) continue;
      const cx = corridorLeft + coin.x * corridorWidth;
      if (
        Math.abs(px - cx) <= 22 + touchPad &&
        Math.abs(py - (floorLineY - coin.yOffset)) <= 26 + touchPad
      ) {
        onCollectCoin(coin.id);
        return;
      }
    }

    // Priority 3: Click directly on any Trap Slot (installed or empty) to focus it in the Traps dock
    for (let sIdx = 0; sIdx < TRAP_SLOT_POSITIONS.length; sIdx++) {
      const sx = corridorLeft + corridorWidth * TRAP_SLOT_POSITIONS[sIdx];
      if (Math.abs(px - sx) <= 34 + Math.floor(touchPad * 0.6)) {
        onSelectTrapSlot(floorIndex, sIdx);
        return;
      }
    }

    // Priority 4: Select clicked floor in the Management Dock
    onSelectFloor(floorIndex);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const runtime = runtimeRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = ((e.clientY - rect.top) * dimsRef.current.height) / rect.height;
    pointerRef.current = { x: px, y: py, inside: true };

    if (runtime.coins.length === 0 || py < SURFACE_HEIGHT) return;

    const floorIndex = Math.floor((py - SURFACE_HEIGHT) / FLOOR_HEIGHT);
    const state = stateRef.current;
    if (floorIndex < 0 || floorIndex >= state.floors.length) return;

    const corridorLeft = dimsRef.current.width < 460 ? 10 : 20;
    const corridorWidth = Math.max(200, dimsRef.current.width - corridorLeft * 2);
    const floorLineY = SURFACE_HEIGHT + floorIndex * FLOOR_HEIGHT + FLOOR_HEIGHT - 22;

    for (const coin of runtime.coins) {
      if (coin.collected || coin.floorIndex !== floorIndex || coin.age < 0.14) continue;
      const cx = corridorLeft + coin.x * corridorWidth;
      if (Math.abs(px - cx) <= 28 && Math.abs(py - (floorLineY - coin.yOffset)) <= 32) {
        tapRipplesRef.current.push({
          x: cx,
          y: floorLineY - coin.yOffset,
          age: 0,
          maxAge: 0.22,
          color: '#F5C768',
        });
        onCollectCoin(coin.id);
      }
    }
  };

  const handlePointerLeave = () => {
    pointerRef.current.inside = false;
  };

  return (
    <div ref={containerRef} className="w-full relative select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="block w-full cursor-pointer touch-pan-y"
        aria-label="Cross-section underground dungeon. Tap heroes to strike, sweep coins for full GP, tap trap slots to upgrade, or open chests."
      />
    </div>
  );
};

function drawSurfaceStatusRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  surfaceHeight: number,
  text: string,
  accentColor: string
): void {
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
  const textW = ctx.measureText(text).width;
  const boxW = textW + 20;
  const boxH = 20;
  const bx = width - boxW - 14;
  const by = surfaceHeight - boxH - 8;

  ctx.fillStyle = 'rgba(20, 18, 16, 0.88)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.textAlign = 'center';
  ctx.fillText(text, bx + boxW / 2, by + 13.5);
  ctx.restore();
}

function drawUnexcavatedBedrock(
  ctx: CanvasRenderingContext2D,
  width: number,
  startY: number,
  endY: number,
  floorCount: number
): void {
  const remainingH = endY - startY;
  if (remainingH <= 4) return;

  ctx.save();
  // Deep layered subterranean stone gradient
  const rockGrad = ctx.createLinearGradient(0, startY, 0, endY);
  rockGrad.addColorStop(0, '#181411');
  rockGrad.addColorStop(0.28, '#13100E');
  rockGrad.addColorStop(1, '#0D0B09');
  ctx.fillStyle = rockGrad;
  ctx.fillRect(0, startY, width, remainingH);

  // Subtle horizontal rock strata bands
  const bandH = 38;
  for (let y = startY; y < endY; y += bandH) {
    const idx = Math.floor((y - startY) / bandH);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(255, 240, 214, 0.018)' : 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(0, y, width, bandH);

    // Subtle geological seam line
    ctx.strokeStyle = 'rgba(58, 51, 44, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 64) {
      const wave = Math.sin(x * 0.025 + idx * 1.7) * 2.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Subtle embedded mineral flecks (gold & iron veins)
  for (let y = startY + 20; y < endY - 12; y += 44) {
    for (let x = 48; x < width - 48; x += 112) {
      const hash = Math.abs((x * 13 + y * 29) % 17);
      if (hash <= 2) {
        ctx.fillStyle = 'rgba(229, 169, 59, 0.16)';
        ctx.fillRect(x, y, 4, 2);
        ctx.fillRect(x + 5, y + 3, 2, 2);
      } else if (hash >= 14) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.fillRect(x + 12, y - 4, 5, 2);
      }
    }
  }

  // Faint framed depth silhouette indicator if plenty of room exists
  const floorsLeft = Math.max(0, 20 - floorCount);
  if (remainingH >= 90 && floorsLeft > 0) {
    const midY = startY + remainingH / 2;
    const pillW = Math.min(270, width - 60);
    const pillH = 28;
    const px = (width - pillW) / 2;
    const py = midY - pillH / 2;

    ctx.fillStyle = 'rgba(20, 17, 14, 0.65)';
    ctx.strokeStyle = 'rgba(58, 51, 44, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(168, 159, 145, 0.72)';
    ctx.fillText(
      `UNEXCAVATED DEPTHS · ${floorsLeft} FLOORS BELOW`,
      width / 2,
      py + 17.5
    );
  }

  // Top edge inner shadow right beneath the last excavated floor
  const topShadow = ctx.createLinearGradient(0, startY, 0, startY + 18);
  topShadow.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, startY, width, 18);

  ctx.restore();
}

