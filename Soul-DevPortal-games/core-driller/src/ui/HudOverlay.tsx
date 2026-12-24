import React from 'react';
import { Volume2, VolumeX, Pause, Radar, Sparkles, Package, AlertTriangle, Crosshair, LogIn } from 'lucide-react';
import { RELICS } from '../systems/UpgradeConfig';
import { BIOME_BANDS, MAX_DEPTH_METERS, RELIC_DEPTHS } from '../world/WorldGenerator';

type SurfacePanel = 'upgrades' | 'sell' | 'fuel' | 'museum';

const BUILDING_LABELS: Record<SurfacePanel, { label: string; color: string }> = {
  upgrades: { label: 'Garage', color: 'border-blue-400 bg-[#2563EB] shadow-blue-600/40 hover:bg-blue-500' },
  sell: { label: 'Sell Shop', color: 'border-emerald-300 bg-emerald-600 shadow-emerald-600/40 hover:bg-emerald-500' },
  fuel: { label: 'Fuel Station', color: 'border-amber-300 bg-amber-600 shadow-amber-600/40 hover:bg-amber-500' },
  museum: { label: 'Museum', color: 'border-yellow-300 bg-yellow-600 shadow-yellow-600/40 hover:bg-yellow-500' },
};

/** Vertical depth gauge: biome bands, relic markers, best depth and current depth. */
const DepthGauge: React.FC<{ depth: number; bestDepth: number; discoveredRelics: number[] }> = ({
  depth,
  bestDepth,
  discoveredRelics,
}) => {
  const pct = (m: number) => `${Math.max(0, Math.min(100, (m / MAX_DEPTH_METERS) * 100))}%`;
  return (
    <div
      className="pointer-events-none fixed left-2 top-1/2 z-20 hidden h-[44vh] -translate-y-1/2 sm:block"
      aria-label="Depth gauge"
    >
      <div className="relative h-full w-2.5 overflow-hidden rounded-full ring-1 ring-white/10">
        {BIOME_BANDS.map((band, i) => {
          const to = BIOME_BANDS[i + 1]?.from ?? MAX_DEPTH_METERS;
          return (
            <div
              key={band.name}
              title={band.name}
              className="absolute inset-x-0 opacity-70"
              style={{ top: pct(band.from), height: `${((to - band.from) / MAX_DEPTH_METERS) * 100}%`, backgroundColor: band.color }}
            />
          );
        })}
      </div>
      {/* relic markers */}
      {RELIC_DEPTHS.map((m, id) => {
        const found = discoveredRelics.includes(id);
        return (
          <span
            key={id}
            className="absolute left-3.5 h-1.5 w-1.5 -translate-y-1/2 rotate-45"
            style={{
              top: pct(m),
              backgroundColor: found ? RELICS[id].color : 'transparent',
              border: `1px solid ${found ? RELICS[id].color : 'rgba(253,224,71,0.45)'}`,
            }}
          />
        );
      })}
      {/* best depth */}
      {bestDepth > 0 && (
        <span
          className="absolute -left-1 h-0.5 w-4.5 -translate-y-1/2 rounded bg-amber-400"
          style={{ top: pct(bestDepth) }}
          title={`Best: ${bestDepth}m`}
        />
      )}
      {/* current depth */}
      <span
        className="absolute left-3 flex -translate-y-1/2 items-center gap-1 transition-[top] duration-150"
        style={{ top: pct(depth) }}
      >
        <span className="h-0 w-0 border-y-[5px] border-r-[7px] border-y-transparent border-r-sky-300" />
        <span className="rounded bg-black/70 px-1 font-mono text-[10px] font-bold text-sky-200">{depth}m</span>
      </span>
    </div>
  );
};

interface HudOverlayProps {
  depth: number;
  biomeName: string;
  displayCash: number;
  relicMultiplier: number;
  relicCount: number;
  drillTier: number;
  fuel: number;
  maxFuel: number;
  hull: number;
  maxHull: number;
  cargoCount: number;
  maxCargo: number;
  radarCooldownRemaining: number;
  radarCooldownTotal: number;
  muted: boolean;
  inspectedTile: { name: string; tag: string; color: string } | null;
  bestDepth: number;
  discoveredRelics: number[];
  nearBuilding: SurfacePanel | null;
  cargoValue: number;
  fuelWarning: boolean;
  onEnterBuilding: (b: SurfacePanel) => void;
  onFire: () => void;
  onTriggerRadar: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenInventory: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = React.memo(({
  depth,
  biomeName,
  displayCash,
  relicMultiplier,
  relicCount,
  drillTier,
  fuel,
  maxFuel,
  hull,
  maxHull,
  cargoCount,
  maxCargo,
  radarCooldownRemaining,
  radarCooldownTotal,
  muted,
  inspectedTile,
  bestDepth,
  discoveredRelics,
  nearBuilding,
  cargoValue,
  fuelWarning,
  onEnterBuilding,
  onFire,
  onTriggerRadar,
  onToggleMute,
  onTogglePause,
  onOpenInventory,
}) => {
  const fuelPct = Math.max(0, Math.min(100, (fuel / maxFuel) * 100));
  const hullPct = Math.max(0, Math.min(100, (hull / maxHull) * 100));
  const cargoPct = Math.max(0, Math.min(100, (cargoCount / maxCargo) * 100));

  const lowFuel = fuelPct < 20;
  const lowHull = hullPct < 25;
  const radarReady = radarCooldownRemaining <= 0.01;
  const radarSweepPct = radarReady
    ? 0
    : Math.max(0, Math.min(100, (radarCooldownRemaining / radarCooldownTotal) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 sm:pl-12">
      {depth > 0 && <DepthGauge depth={depth} bestDepth={bestDepth} discoveredRelics={discoveredRelics} />}

      {/* Low-fuel return warning */}
      {fuelWarning && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 sm:top-4">
          <div className="flex animate-pulse items-center gap-2 rounded-xl border border-amber-500/60 bg-amber-950/95 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 shadow-lg shadow-amber-900/40">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            Low fuel — head back up
          </div>
        </div>
      )}

      {/* Top Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Depth, Cash, Relic Multiplier */}
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-xl border border-zinc-800/90 bg-[#101012]/95 px-3.5 py-2.5 shadow-lg">
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-lg sm:text-xl font-bold tracking-tight text-zinc-100">
              {depth === 0 ? '0m' : `-${depth}m`}
            </span>
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              {depth === 0 ? 'Surface Pad' : biomeName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-base sm:text-lg font-bold text-emerald-400">
              ${displayCash.toLocaleString()}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-300"
              title="Current Drill Tier"
            >
              T{drillTier}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-300"
              title={`${relicCount}/8 Relics Discovered`}
            >
              <Sparkles className="h-3 w-3" />
              x{relicMultiplier.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Top-Right: Fuel, Hull, Cargo */}
        <div className="pointer-events-auto flex w-48 sm:w-60 flex-col gap-2 rounded-xl border border-zinc-800/90 bg-[#101012]/95 px-3.5 py-2.5 shadow-lg">
          {/* Fuel */}
          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className={lowFuel ? 'animate-pulse text-red-400' : 'text-amber-400'}>Fuel</span>
              <span className="font-mono text-zinc-300">
                {Math.ceil(fuel)}/{maxFuel}L
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full transition-all duration-150 ${
                  lowFuel ? 'animate-pulse bg-red-500' : 'bg-amber-500'
                }`}
                style={{ width: `${fuelPct}%` }}
              />
            </div>
          </div>

          {/* Hull */}
          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className={lowHull ? 'animate-pulse text-red-400' : 'text-emerald-400'}>Hull</span>
              <span className="font-mono text-zinc-300">
                {Math.ceil(hull)}/{maxHull}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full transition-all duration-150 ${
                  lowHull ? 'bg-red-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${hullPct}%` }}
              />
            </div>
          </div>

          {/* Inventory Bar (Clickable) */}
          <button
            onClick={onOpenInventory}
            title="Open Inventory (Q)"
            className="flex flex-col gap-1 rounded-lg border border-transparent p-1.5 -m-1.5 text-left transition hover:border-blue-500/40 hover:bg-zinc-800/60 active:scale-[0.98] cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1.5 text-blue-400">
                <Package className="h-3.5 w-3.5" />
                Inventory
              </span>
              <span className="font-mono text-zinc-300">
                {cargoValue > 0 && <span className="mr-1.5 text-emerald-400">${cargoValue.toLocaleString()}</span>}
                {cargoCount}/{maxCargo}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800 ring-1 ring-inset ring-white/5">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  cargoCount >= maxCargo
                    ? 'animate-pulse bg-gradient-to-r from-red-600 to-red-400'
                    : 'bg-gradient-to-r from-[#2563EB] to-blue-400'
                }`}
                style={{ width: `${cargoPct}%` }}
              />
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-2">
        {nearBuilding ? (
          <button
            onClick={() => onEnterBuilding(nearBuilding)}
            className={`pointer-events-auto flex h-12 items-center gap-2 rounded-xl border-2 px-4 text-sm font-extrabold text-white shadow-lg transition active:scale-95 cursor-pointer ${BUILDING_LABELS[nearBuilding].color}`}
          >
            <LogIn className="h-4 w-4" />
            Enter {BUILDING_LABELS[nearBuilding].label}
            <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">E</span>
          </button>
        ) : (
          <div />
        )}

        {/* Inspected / Drilling Tile Name */}
        {inspectedTile && (
          <div className="pointer-events-none hidden sm:flex items-center gap-2 rounded-xl border border-zinc-800/90 bg-[#101012]/95 px-3.5 py-2 shadow-lg">
            <span
              className="h-3 w-3 rounded-sm border border-white/20"
              style={{ backgroundColor: inspectedTile.color }}
            />
            <span className="text-xs font-bold text-zinc-100">{inspectedTile.name}</span>
            {inspectedTile.tag && (
              <span className="font-mono text-[11px] font-semibold text-zinc-400">
                {inspectedTile.tag}
              </span>
            )}
          </div>
        )}

        {/* Bottom-Right Controls: Inventory (Q), Mute, Pause, Radar Ping */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            onClick={onOpenInventory}
            aria-label="Open Inventory (Q)"
            title="Inventory (Q)"
            className="flex h-12 items-center gap-2 rounded-xl border border-blue-500/40 bg-[#101012]/95 px-3.5 text-sm font-bold text-zinc-100 shadow-lg transition hover:border-blue-400 hover:bg-[#18181b] active:scale-95 cursor-pointer"
          >
            <Package className="h-4 w-4 text-blue-400" />
            <span>Inventory</span>
            <span className="rounded-md bg-blue-500/20 px-1.5 py-0.5 font-mono text-xs font-bold text-blue-300">
              {cargoCount}
            </span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-400">
              Q
            </span>
          </button>

          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-[#101012]/95 text-zinc-300 transition hover:border-zinc-700 hover:text-white active:scale-95 cursor-pointer"
          >
            {muted ? <VolumeX className="h-5 w-5 text-zinc-500" /> : <Volume2 className="h-5 w-5" />}
          </button>

          <button
            onClick={onTogglePause}
            aria-label="Pause game"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-[#101012]/95 text-zinc-300 transition hover:border-zinc-700 hover:text-white active:scale-95 cursor-pointer"
          >
            <Pause className="h-5 w-5" />
          </button>

          <button
            onClick={onFire}
            aria-label="Fire plasma cannon (F)"
            title="Fire (F / click)"
            className="hidden pointer-coarse:flex h-14 w-14 items-center justify-center rounded-full border-2 border-sky-400 bg-sky-700/90 text-white shadow-lg shadow-sky-700/40 active:scale-95 cursor-pointer"
          >
            <Crosshair className="h-6 w-6" />
          </button>

          <button
            onClick={onTriggerRadar}
            disabled={!radarReady}
            aria-label="Radar Ping (Space)"
            title="Radar Ping (Space)"
            className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 transition active:scale-95 cursor-pointer ${
              radarReady
                ? 'border-blue-400 bg-[#2563EB] text-white shadow-lg shadow-blue-600/40 hover:bg-blue-500'
                : 'border-zinc-700 bg-[#101012]/95 text-zinc-500 cursor-not-allowed'
            }`}
          >
            {!radarReady && (
              <div
                className="absolute inset-x-0 bottom-0 bg-blue-600/25 transition-all duration-100"
                style={{ height: `${100 - radarSweepPct}%` }}
              />
            )}
            <div className="relative z-10 flex flex-col items-center">
              <Radar className="h-5 w-5" />
              <span className="font-mono text-[9px] font-bold">
                {radarReady ? 'SCAN' : `${radarCooldownRemaining.toFixed(1)}s`}
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
});

