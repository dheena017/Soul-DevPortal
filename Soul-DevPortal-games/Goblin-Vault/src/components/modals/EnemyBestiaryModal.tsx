import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Coins,
  Crown,
  Lock,
  Skull,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import type { ActiveHero, HeroArchetypeId } from '../../types/characters';
import type { PersistentGameState } from '../../types/game';
import {
  ALL_BESTIARY_ENTRIES,
  type BestiaryEntry,
} from '../../characters/heroes/bestiaryData';
import {
  HERO_ARCHETYPES,
  computeHeroArmor,
  computeHeroHp,
} from '../../characters/heroes/heroData';
import {
  BOSS_ROSTER,
  computeBossArmor,
  computeBossHp,
} from '../../characters/heroes/bossData';
import { renderHero } from '../../characters/heroes/renderHero';
import { renderBoss } from '../../characters/heroes/renderBoss';
import { TRAP_CATALOG } from '../../elements/traps/trapData';
import { TrapIcon } from '../../elements/traps/TrapIcon';
import { formatGold } from '../../utils/format';

type BestiaryFilter = 'all' | 'hero' | 'boss';

interface CharacterSpritePreviewProps {
  entry: BestiaryEntry;
}

const CharacterSpritePreview: React.FC<CharacterSpritePreviewProps> = ({ entry }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = 104;
    const height = 104;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const isBoss = entry.kind === 'boss';
    const arch = !isBoss
      ? HERO_ARCHETYPES[entry.id as HeroArchetypeId] ?? HERO_ARCHETYPES.squire
      : HERO_ARCHETYPES.knight;
    const bossDef = isBoss ? BOSS_ROSTER.find((b) => b.id === entry.id) : undefined;

    const previewEntity: ActiveHero = {
      id: `preview_${entry.id}`,
      archetypeId: arch.id,
      name: entry.name,
      isBoss,
      isElite: false,
      waveLevel: 1,
      bossDefId: bossDef?.id,
      bossTitle: bossDef?.title,
      floorIndex: 0,
      x: 0.5,
      direction: 1,
      hp: 100,
      maxHp: 100,
      speed: 0.15,
      armor: 0.2,
      goldReward: 50,
      accentColor: entry.accentColor,
      cloakColor: entry.cloakColor,
      weapon: arch.weapon,
      walkPhase: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      shredTimer: 0,
      stunTimer: 0,
      hitFlash: 0,
      healCooldown: 2,
      dropY: 0,
    };

    const geom = {
      y: 0,
      height,
      floorLineY: isBoss ? 92 : 84,
      corridorLeft: 0,
      corridorWidth: width,
    };

    let rafId = 0;
    const start = performance.now();
    const renderLoop = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = (now - start) / 1000;
      previewEntity.walkPhase = t * 5.2;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Subtle torchlit stone pedestal backdrop
      const bgGrad = ctx.createRadialGradient(width / 2, height * 0.55, 6, width / 2, height * 0.55, 58);
      bgGrad.addColorStop(0, `${entry.accentColor}26`);
      bgGrad.addColorStop(1, '#141210');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Floor stone line
      ctx.fillStyle = '#26221E';
      ctx.fillRect(0, geom.floorLineY, width, height - geom.floorLineY);
      ctx.strokeStyle = '#3A332C';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, geom.floorLineY);
      ctx.lineTo(width, geom.floorLineY);
      ctx.stroke();

      // Zoom nicely to showcase full character silhouette without HP overlay
      ctx.save();
      const scale = isBoss ? 1.18 : 1.55;
      ctx.translate(width / 2, geom.floorLineY);
      ctx.scale(scale, scale);
      ctx.translate(-width / 2, -geom.floorLineY);

      if (isBoss) {
        renderBoss(ctx, previewEntity, geom, t, false);
      } else {
        renderHero(ctx, previewEntity, geom, t, false);
      }
      ctx.restore();
      ctx.restore();

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [entry]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 104, height: 104 }}
      className="block rounded-lg"
      aria-label={`Animated preview of ${entry.name}`}
    />
  );
};

interface EnemyBestiaryModalProps {
  state: PersistentGameState;
  onClose: () => void;
}

export const EnemyBestiaryModal: React.FC<EnemyBestiaryModalProps> = ({
  state,
  onClose,
}) => {
  const [filter, setFilter] = useState<BestiaryFilter>('all');

  const getDefeatedCount = (entry: BestiaryEntry): number => {
    if (entry.kind === 'boss') {
      return state.defeatedBossCounts[entry.id] ?? 0;
    }
    return state.defeatedHeroCounts[entry.id as HeroArchetypeId] ?? 0;
  };

  const discoveredTotal = useMemo(
    () => ALL_BESTIARY_ENTRIES.filter((e) => getDefeatedCount(e) > 0).length,
    [state.defeatedHeroCounts, state.defeatedBossCounts]
  );

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return ALL_BESTIARY_ENTRIES;
    return ALL_BESTIARY_ENTRIES.filter((e) => e.kind === filter);
  }, [filter]);

  const initialSelected = useMemo(() => {
    const firstUnlocked = ALL_BESTIARY_ENTRIES.find((e) => getDefeatedCount(e) > 0);
    return firstUnlocked?.id ?? ALL_BESTIARY_ENTRIES[0].id;
  }, []);

  const [selectedId, setSelectedId] = useState<string>(initialSelected);

  const activeEntry =
    filteredEntries.find((e) => e.id === selectedId) ??
    filteredEntries[0] ??
    ALL_BESTIARY_ENTRIES[0];
  const activeKills = getDefeatedCount(activeEntry);
  const isUnlocked = activeKills > 0;

  const liveWaveStats = useMemo(() => {
    const w = state.waveNumber;
    const floors = state.floors.length;
    if (activeEntry.kind === 'boss') {
      const boss = BOSS_ROSTER.find((b) => b.id === activeEntry.id);
      if (!boss) return null;
      return {
        nowHp: computeBossHp(boss, w, floors),
        nextHp: computeBossHp(boss, w + 1, floors),
        plusFiveHp: computeBossHp(boss, w + 5, floors),
        liveArmorPct: Math.round(computeBossArmor(boss, w) * 100),
      };
    }
    const arch = HERO_ARCHETYPES[activeEntry.id as HeroArchetypeId];
    if (!arch) return null;
    return {
      nowHp: computeHeroHp(arch, w, floors, false),
      nextHp: computeHeroHp(arch, w + 1, floors, false),
      plusFiveHp: computeHeroHp(arch, w + 5, floors, false),
      liveArmorPct: Math.round(computeHeroArmor(arch, w, false) * 100),
    };
  }, [activeEntry, state.waveNumber, state.floors.length]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bestiary-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg border border-[#3A332C] bg-[#1D1A17] shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A332C] bg-[#1A1714] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md border border-[#E5A93B]/45 bg-[#141210] flex items-center justify-center">
              <BookOpen className="h-4 w-4 text-[#F5C768]" />
            </div>
            <div>
              <h2
                id="bestiary-modal-title"
                className="font-display text-lg font-bold text-[#F4EFE6]"
              >
                Dungeon Bestiary
              </h2>
              <p className="text-xs text-[#A89F91]">
                Discovered{' '}
                <strong className="font-mono-nums text-[#F5C768]">
                  {discoveredTotal} / {ALL_BESTIARY_ENTRIES.length}
                </strong>{' '}
                invading classes · Defeat heroes and bosses to unlock full dossiers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Filter Tabs */}
            <div
              className="flex items-center rounded-md bg-[#141210] p-0.5 border border-[#3A332C]"
              role="group"
              aria-label="Filter bestiary entries"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'hero', label: 'Heroes' },
                  { id: 'boss', label: 'Bosses' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#E5A93B] text-[#141210]'
                      : 'text-[#A89F91] hover:text-[#F4EFE6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close bestiary"
              className="rounded p-1.5 text-[#A89F91] hover:bg-[#26221E] hover:text-[#F4EFE6] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2-Column Content Split: Roster List + Detailed Dossier */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left Roster List */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#3A332C] bg-[#171412] overflow-y-auto p-3 space-y-1.5 max-h-56 md:max-h-none">
            {filteredEntries.map((entry) => {
              const kills = getDefeatedCount(entry);
              const unlocked = kills > 0;
              const isSelected = entry.id === activeEntry.id;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                    isSelected
                      ? 'border-[#E5A93B] bg-[#26221E]'
                      : 'border-[#2D2822] bg-[#1D1A17]/70 hover:border-[#4A4036]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="h-8 w-8 shrink-0 rounded border flex items-center justify-center"
                      style={{
                        borderColor: unlocked ? entry.accentColor : '#3A332C',
                        backgroundColor: unlocked ? entry.cloakColor : '#141210',
                      }}
                    >
                      {unlocked ? (
                        entry.kind === 'boss' ? (
                          <Crown className="h-4 w-4 text-[#F5C768]" />
                        ) : (
                          <Swords className="h-4 w-4 text-[#F4EFE6]" />
                        )
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-[#A89F91]" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F4EFE6] truncate">
                        {unlocked ? entry.name : 'Undiscovered Intruder'}
                      </div>
                      <div className="text-[11px] text-[#A89F91] truncate">
                        {unlocked
                          ? `${entry.kind === 'boss' ? 'Boss' : 'Hero'} · ${entry.title}`
                          : entry.kind === 'boss'
                            ? 'Boss Hero · Locked'
                            : entry.unlockHint}
                      </div>
                    </div>
                  </div>

                  {unlocked && (
                    <span className="font-mono-nums text-[11px] font-semibold text-[#E5A93B] shrink-0">
                      ×{formatGold(kills)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Detailed Dossier Pane */}
          <div className="md:col-span-8 overflow-y-auto p-6">
            {!isUnlocked ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-6">
                <div className="h-16 w-16 rounded-lg border border-[#3A332C] bg-[#141210] flex items-center justify-center mb-4">
                  <Lock className="h-7 w-7 text-[#A89F91]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#F4EFE6]">
                  Dossier Locked
                </h3>
                <p className="mt-2 max-w-sm text-xs text-[#A89F91] leading-relaxed">
                  Defeat this {activeEntry.kind === 'boss' ? 'Boss Hero' : 'hero class'} at least once inside your dungeon to record their lore, combat stats, trap weaknesses, and loot drop table.
                </p>
                <p className="mt-3 text-xs font-semibold text-[#E5A93B]">
                  Encounter Condition: {activeEntry.unlockHint}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Identity Header & Lore */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#3A332C] pb-5">
                  <div className="flex items-center gap-4">
                    <div
                      className="h-[104px] w-[104px] shrink-0 overflow-hidden rounded-lg border flex items-center justify-center bg-[#141210]"
                      style={{
                        borderColor: activeEntry.accentColor,
                      }}
                    >
                      <CharacterSpritePreview entry={activeEntry} />
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A89F91]">
                        {activeEntry.kind === 'boss' ? 'Named Boss Hero' : 'Standard Invading Hero'} · {activeEntry.title}
                      </div>
                      <h3 className="font-display text-2xl font-bold text-[#F5C768] mt-0.5">
                        {activeEntry.name}
                      </h3>
                      <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#D6CEC2]">
                        <Skull className="h-3.5 w-3.5 text-[#D94A38]" />
                        Defeated{' '}
                        <strong className="font-mono-nums text-[#F4EFE6]">
                          {formatGold(activeKills)}
                        </strong>{' '}
                        {activeKills === 1 ? 'time' : 'times'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Lore Excerpt */}
                <div>
                  <h4 className="text-xs font-semibold text-[#A89F91] mb-1.5">
                    Foreman’s Field Notes
                  </h4>
                  <p className="text-sm italic text-[#E6DDD0] leading-relaxed">
                    “{activeEntry.lore}”
                  </p>
                </div>

                {/* Combat Stat Ledger */}
                <div>
                  <h4 className="text-xs font-semibold text-[#A89F91] mb-2">
                    Combat Profile
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
                      <div className="text-[11px] text-[#A89F91]">
                        Wave {state.waveNumber} HP
                      </div>
                      <div className="mt-1 font-mono-nums text-xs font-bold text-[#F87171]">
                        {liveWaveStats ? formatGold(liveWaveStats.nowHp) : activeEntry.stats.baseHp}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
                      <div className="text-[11px] text-[#A89F91]">March Speed</div>
                      <div className="mt-1 font-mono-nums text-xs font-bold text-[#F4EFE6]">
                        {activeEntry.stats.speedLabel}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
                      <div className="text-[11px] text-[#A89F91]">Wave Armor</div>
                      <div className="mt-1 font-mono-nums text-xs font-bold text-[#F4EFE6]">
                        {liveWaveStats ? liveWaveStats.liveArmorPct : activeEntry.stats.armorPct}%
                      </div>
                    </div>
                    <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
                      <div className="text-[11px] text-[#A89F91]">GP Bounty</div>
                      <div className="mt-1 font-mono-nums text-xs font-bold text-[#F5C768]">
                        {activeEntry.stats.goldMult}
                      </div>
                    </div>
                  </div>
                  {liveWaveStats && (
                    <div className="mt-2.5 rounded-md border border-[#3A332C] bg-[#141210] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#A89F91]">Wave Health Escalation:</span>
                      <div className="flex items-center gap-3 font-mono-nums">
                        <span className="text-[#F4EFE6]">
                          W{state.waveNumber}:{' '}
                          <strong className="text-[#F5C768]">
                            {formatGold(liveWaveStats.nowHp)}
                          </strong>
                        </span>
                        <span className="text-[#A89F91]">→</span>
                        <span className="text-[#F4EFE6]">
                          W{state.waveNumber + 1}:{' '}
                          <strong className="text-[#FB923C]">
                            {formatGold(liveWaveStats.nextHp)}
                          </strong>
                        </span>
                        <span className="text-[#A89F91]">→</span>
                        <span className="text-[#F4EFE6]">
                          W{state.waveNumber + 5}:{' '}
                          <strong className="text-[#F87171]">
                            {formatGold(liveWaveStats.plusFiveHp)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-[#D6CEC2]">
                    <span className="text-[#A89F91]">Special Trait:</span>{' '}
                    {activeEntry.stats.specialTrait}
                  </p>
                </div>

                {/* Trap Weaknesses */}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A89F91] mb-2">
                    <Zap className="h-3.5 w-3.5 text-[#E5A93B]" />
                    Recommended Trap Counters
                  </div>
                  <div className="space-y-2">
                    {activeEntry.weaknesses.map((w) => {
                      const trap = TRAP_CATALOG[w.trapId];
                      return (
                        <div
                          key={w.trapId}
                          className="flex items-center gap-3 rounded-md border border-[#3A332C] bg-[#26221E] px-3.5 py-2.5"
                        >
                          <div className="h-9 w-9 shrink-0 rounded border border-[#3A332C] bg-[#141210] flex items-center justify-center">
                            <TrapIcon trapId={w.trapId} className="h-6 w-6" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#F4EFE6]">
                              {trap.name}{' '}
                              <span className="font-normal text-[#A89F91]">
                                · {trap.shortTag}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#D6CEC2] leading-snug">
                              {w.reason}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Loot Drop Table */}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A89F91] mb-2">
                    <Coins className="h-3.5 w-3.5 text-[#E5A93B]" />
                    Loot Drop Table
                  </div>
                  <div className="overflow-hidden rounded-md border border-[#3A332C]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#141210] text-[11px] text-[#A89F91]">
                        <tr>
                          <th className="px-3.5 py-2 font-semibold">Drop</th>
                          <th className="px-3.5 py-2 font-semibold whitespace-nowrap">Chance</th>
                          <th className="px-3.5 py-2 font-semibold">Yield & Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#3A332C] bg-[#1D1A17]">
                        {activeEntry.lootTable.map((row) => (
                          <tr key={row.item}>
                            <td className="px-3.5 py-2.5 font-semibold text-[#F4EFE6] whitespace-nowrap">
                              {row.item}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono-nums text-[#2EA06B] whitespace-nowrap">
                              {row.chance}
                            </td>
                            <td className="px-3.5 py-2.5 text-[#D6CEC2]">{row.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
