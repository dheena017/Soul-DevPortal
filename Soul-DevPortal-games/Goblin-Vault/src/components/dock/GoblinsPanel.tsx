import React, { useState } from 'react';
import {
  Cog,
  Coins,
  FlaskConical,
  Hammer,
  Shield,
  ShoppingBag,
  Users,
} from 'lucide-react';
import type { GoblinRoleId } from '../../types/characters';
import type { FloorState } from '../../types/elements';
import type { PersistentGameState } from '../../types/game';
import {
  GOBLIN_ROLE_LIST,
  countFloorGoblins,
  getAlchemistReloadBonus,
  getAlchemistStatusDurationMult,
  getEnforcerBashDamage,
  getEngineerReloadBonus,
  getFloorGoblinBaseCost,
  getFloorGoldMultiplier,
  getFloorReloadMultiplier,
  getFloorTrapDamageMultiplier,
  getHaulerGoldMultiplier,
  getHaulerSalvageEfficiency,
  getMechanicCooldownMultiplier,
  getScavengerGoldMultiplier,
} from '../../characters/goblins/goblinData';
import { computeGlobalMultipliers } from '../../progression/prestige/prestigeLogic';
import { resolveBulkPurchase } from '../../utils/math';
import { formatCurrency, formatGold } from '../../utils/format';
import { GAME_ASSETS } from '../../assets/assetPaths';

interface GoblinsPanelProps {
  state: PersistentGameState;
  floor: FloorState;
  onHireGoblin: (floorIndex: number, role: GoblinRoleId) => void;
}

export const GoblinsPanel: React.FC<GoblinsPanelProps> = ({
  state,
  floor,
  onHireGoblin,
}) => {
  const [imgErr, setImgErr] = useState(false);
  const mults = computeGlobalMultipliers(state);
  const unionMult = mults.goblinUnionMultiplier;

  const totalCrewLevels = countFloorGoblins(floor.goblins);
  const floorReloadMult = getFloorReloadMultiplier(floor.goblins, unionMult);
  const reloadReductionPct = Math.round((1 - floorReloadMult) * 100);
  const floorTrapDmgMult = getFloorTrapDamageMultiplier(floor.goblins, unionMult);
  const trapDmgBonusPct = Math.round((floorTrapDmgMult - 1) * 100);
  const floorGoldMult = getFloorGoldMultiplier(floor.goblins, unionMult);
  const salvagePct = Math.round(
    getHaulerSalvageEfficiency(floor.goblins.hauler ?? 0, unionMult) * 100
  );

  const getRoleStatLine = (roleId: GoblinRoleId, level: number): string => {
    if (roleId === 'mechanic') {
      const cdMult = getMechanicCooldownMultiplier(level, unionMult);
      const reduction = Math.round((1 - cdMult) * 100);
      return `-${reduction}% Reload`;
    }
    if (roleId === 'scavenger') {
      const goldMult = getScavengerGoldMultiplier(level, unionMult);
      return `${goldMult.toFixed(2)}x GP`;
    }
    if (roleId === 'alchemist') {
      const speedPct = Math.round(getAlchemistReloadBonus(level, unionMult) * 100);
      const statusPct = Math.round((getAlchemistStatusDurationMult(level, unionMult) - 1) * 100);
      return `+${speedPct}% Spd · +${statusPct}% Status`;
    }
    if (roleId === 'hauler') {
      const goldMult = getHaulerGoldMultiplier(level, unionMult);
      const effPct = Math.round(getHaulerSalvageEfficiency(level, unionMult) * 100);
      return `${goldMult.toFixed(2)}x GP · ${effPct}% Salvage`;
    }
    if (roleId === 'engineer') {
      const speedPct = Math.round(getEngineerReloadBonus(level, unionMult) * 100);
      const dmgPct = Math.round(level * 8 * unionMult);
      return `+${speedPct}% Spd · +${dmgPct}% DMG`;
    }
    const dmg = getEnforcerBashDamage(
      level,
      floor.depthIndex,
      unionMult,
      mults.damageMultiplier
    );
    return `${formatGold(dmg)} Bash DMG`;
  };

  const renderRoleIcon = (roleId: GoblinRoleId) => {
    if (roleId === 'mechanic') return <Hammer className="h-4 w-4 text-[#F59E0B] shrink-0" />;
    if (roleId === 'scavenger') return <ShoppingBag className="h-4 w-4 text-[#2EA06B] shrink-0" />;
    if (roleId === 'alchemist') return <FlaskConical className="h-4 w-4 text-[#A855F7] shrink-0" />;
    if (roleId === 'hauler') return <Coins className="h-4 w-4 text-[#E5A93B] shrink-0" />;
    if (roleId === 'engineer') return <Cog className="h-4 w-4 text-[#38BDF8] shrink-0" />;
    return <Shield className="h-4 w-4 text-[#F87171] shrink-0" />;
  };

  return (
    <div className="space-y-4">
      {/* Foreman Crew Intro Card & Combined Floor Efficiency Telemetry */}
      <div className="rounded-lg border border-[#3A332C] bg-[#171412] p-3 space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-[#3A332C] bg-[#26221E] flex items-center justify-center">
            {!imgErr ? (
              <img
                src={GAME_ASSETS.goblinForeman}
                alt="Goblin Foreman"
                referrerPolicy="no-referrer"
                onError={() => setImgErr(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Users className="h-5 w-5 text-[#E5A93B]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-xs font-bold text-[#F4EFE6]">
                Floor {floor.depthIndex + 1} Goblin Crew
              </span>
              <span className="font-mono-nums text-[11px] text-[#E5A93B]">
                {totalCrewLevels} Staff Lv
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#A89F91] leading-snug">
              Specialists patrol this corridor visibly, speeding trap reloads, vacuuming GP coins, and bashing heroes.
            </p>
          </div>
        </div>

        {/* Combined Floor Staff Bonus Readout */}
        <div className="grid grid-cols-4 gap-2 border-t border-[#3A332C] pt-2.5 text-center">
          <div>
            <div className="text-[10px] text-[#A89F91]">Reload</div>
            <div className="font-mono-nums text-xs font-bold text-[#38BDF8]">
              -{reloadReductionPct}%
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#A89F91]">Trap DMG</div>
            <div className="font-mono-nums text-xs font-bold text-[#C084FC]">
              +{trapDmgBonusPct}%
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#A89F91]">Floor GP</div>
            <div className="font-mono-nums text-xs font-bold text-[#F5C768]">
              {floorGoldMult.toFixed(2)}x
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#A89F91]">Salvage</div>
            <div className="font-mono-nums text-xs font-bold text-[#2EA06B]">
              {salvagePct}%
            </div>
          </div>
        </div>
      </div>

      {/* 6 Specialized Goblin Roles */}
      <div className="space-y-3">
        {GOBLIN_ROLE_LIST.map((role) => {
          const level = floor.goblins[role.id] ?? 0;
          const baseCost = getFloorGoblinBaseCost(role, floor.depthIndex);
          const plan = resolveBulkPurchase(
            baseCost,
            role.costGrowth,
            level,
            state.gold,
            state.settings.buyMultiplier
          );
          const nextLevel = level + Math.max(1, plan.levelsToBuy);

          return (
            <div
              key={role.id}
              className="rounded-lg border border-[#3A332C] bg-[#26221E] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {renderRoleIcon(role.id)}
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-[#F4EFE6] truncate">{role.name}</h3>
                    <div className="text-[11px] text-[#A89F91] truncate">
                      Lv.{level} · {role.shortRole}
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono-nums text-[11px] shrink-0">
                  <div className="text-[#F4EFE6]">{getRoleStatLine(role.id, level)}</div>
                  <div className="text-[#2EA06B]">→ {getRoleStatLine(role.id, nextLevel)}</div>
                </div>
              </div>

              <p className="text-[11px] text-[#A89F91] leading-snug">{role.description}</p>

              <button
                type="button"
                onClick={() => onHireGoblin(floor.depthIndex, role.id)}
                disabled={!plan.canAfford}
                className={`w-full rounded-md px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  plan.canAfford
                    ? 'bg-[#E5A93B] text-[#141210] hover:bg-[#F5C768] cursor-pointer'
                    : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
                }`}
              >
                {level === 0 ? 'Hire' : `Promote +${plan.levelsToBuy}`} ·{' '}
                <span className="font-mono-nums">{formatCurrency(plan.totalCost)}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
