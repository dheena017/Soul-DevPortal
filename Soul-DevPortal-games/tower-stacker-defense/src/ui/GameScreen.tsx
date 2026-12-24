import { useCallback, useEffect, useRef, useState } from 'react';
import { ABILITIES, CAMPAIGN_WAVES, DIFFS, ENEMIES, HERO, MAX_LEVEL, MODS, SPECS, heroXpNext, floorTop, MAX_ROOMS, ROOMS, ROOM_ORDER, type AbilityId, type EnemyId, type RoomId } from '../game/data';
import { Game } from '../game/engine';
import { computeViewport, perf, render, type View } from '../game/render';
import { enemyPortrait } from '../game/sprites';
import { previewCounts } from '../game/waves';
import { isMuted, setMuted, sfx, unlockAudio } from '../game/audio';

interface Props {
  game: Game;
  onQuit: () => void;
  onEndRun: (victory: boolean) => void;
}

export default function GameScreen({ game, onQuit, onEndRun }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const camTop = useRef(0);
  const viewRef = useRef<View>({ hover: -1, selected: -1, targeting: null, mouse: null, ghost: null });
  const [, setTick] = useState(0);
  const [selected, setSelected] = useState(-1);
  const [targeting, setTargeting] = useState<AbilityId | null>(null);
  const [muted, setMutedState] = useState(isMuted());
  const [ended, setEnded] = useState<null | boolean>(null);
  const [showHelp, setShowHelp] = useState(false);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    game.onChange = refresh;
    if (import.meta.env.DEV) Object.assign(window, { __game: game, __perf: perf, __render: render, __vp: computeViewport, __view: viewRef });
    game.onEnd = (v) => setTimeout(() => setEnded(v), v ? 600 : 1400);
    return () => { game.onChange = null; game.onEnd = null; };
  }, [game, refresh]);

  useEffect(() => { viewRef.current.selected = selected; }, [selected]);
  useEffect(() => { viewRef.current.targeting = targeting; }, [targeting]);

  // main loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const u0 = performance.now();
      game.update(dt);
      if ((window as { __perfOn?: boolean }).__perfOn) perf.update = (perf.update ?? 0) * 0.95 + (performance.now() - u0) * 0.05;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      // camera eases out as the tower grows so the roof never hides under the top bar
      const want = Math.min(0, floorTop(game.floors.length) - 215);
      camTop.current += (want - camTop.current) * 0.06;
      const vp = computeViewport(canvas.width, canvas.height, dpr, camTop.current);
      render(ctx, game, viewRef.current, vp, now);
      if (now - lastUi > 100) { lastUi = now; setTick((t) => t + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [game]);

  const toWorld = (ev: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    const vp = computeViewport(canvas.width, canvas.height, 1, camTop.current);
    return { x: ((ev.clientX - rect.left) * dpr - vp.ox) / vp.scale, y: ((ev.clientY - rect.top) * dpr - vp.oy) / vp.scale };
  };

  const onMove = (ev: React.PointerEvent) => {
    const p = toWorld(ev);
    viewRef.current.mouse = p;
    viewRef.current.hover = targeting ? -1 : game.floorAt(p.x, p.y);
  };

  const onClick = (ev: React.PointerEvent) => {
    unlockAudio();
    const p = toWorld(ev);
    if (targeting) {
      game.useAbility(targeting, p.x);
      setTargeting(null);
      return;
    }
    const i = game.floorAt(p.x, p.y);
    if (i >= 0) {
      setSelected(i === selected ? -1 : i);
      sfx('click');
      return;
    }
    // battlefield: grab loot, shoot an enemy with the royal crossbow, or move the Champion
    const r = game.clickAt(p.x, p.y);
    if (r === 'shot' || r === 'loot' || r === 'cooldown') return;
    if (p.y > 560) { game.moveHero(p.x); sfx('click'); }
    setSelected(-1);
  };

  const cast = useCallback((id: AbilityId) => {
    unlockAudio();
    const a = ABILITIES.find((x) => x.id === id)!;
    if (!game.canUse(id)) { sfx('error'); return; }
    if (a.targeted) setTargeting((t) => (t === id ? null : id));
    else game.useAbility(id);
  }, [game]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ended !== null) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (game.state === 'build') game.startWave();
        else if (game.state === 'wave') { game.paused = !game.paused; refresh(); }
      } else if (e.key === 'Escape') {
        if (targeting) setTargeting(null);
        else if (selected >= 0) setSelected(-1);
        else { game.paused = !game.paused; refresh(); }
      } else if (e.key === 'f' || e.key === 'F') {
        game.speed = game.speed >= 3 ? 1 : game.speed + 1; refresh();
      } else if (e.key === 'u' || e.key === 'U') {
        if (selected >= 0) game.upgrade(selected);
      } else if (BUILD_KEYS.includes(e.key.toLowerCase()) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        unlockAudio();
        game.build(ROOM_ORDER[BUILD_KEYS.indexOf(e.key.toLowerCase())]);
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        cast(ABILITIES[Number(e.key) - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, targeting, selected, ended, cast, refresh]);

  // keep the selection valid when floors change
  useEffect(() => {
    if (selected >= game.floors.length) setSelected(-1);
  });

  useEffect(() => {
    if (ended !== null) onEndRun(ended);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  const keep = game.keep;
  const keepPct = Math.max(0, keep.hp / keep.maxHp);
  const boss = game.enemies.find((e) => e.def.boss);
  const sel = selected >= 0 ? game.floors[selected] : null;
  const remaining = game.spawnQueue.length + game.enemies.length;
  const totalWave = game.plan?.spawns.length ?? 0;

  return (
    <div className="game" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={`stage ${targeting ? 'targeting' : ''}`}
        onPointerMove={onMove}
        onPointerDown={onClick}
        onPointerLeave={() => { viewRef.current.mouse = null; viewRef.current.hover = -1; }}
      />
      <div className="vignette" />

      {/* ---------- top HUD ---------- */}
      <div className="hud-top">
        <div className="hud-group">
          <div className="pill gold" title="Gold">🪙 <b>{Math.floor(game.gold)}</b></div>
          <div className="pill" title="Wave">🌊 Wave <b>{game.wave}</b>{!game.endless && <span className="dim">/{CAMPAIGN_WAVES}</span>}{game.endless && <span className="tag">ENDLESS</span>}</div>
          <div className="pill" title="Floors">🏰 <b>{game.rooms}</b><span className="dim">/{MAX_ROOMS}</span></div>
        </div>
        <div className="keep-bar" title="Keep health">
          <span>♛ Keep</span>
          <div className="bar"><div className="fill" style={{ width: `${keepPct * 100}%`, background: keepPct > 0.5 ? 'linear-gradient(90deg,#3fbf5a,#7cf08a)' : keepPct > 0.25 ? 'linear-gradient(90deg,#e0a020,#ffd34d)' : 'linear-gradient(90deg,#c0281c,#ff5b4b)' }} /></div>
          <b>{Math.ceil(keep.hp)}/{Math.ceil(keep.maxHp)}</b>
        </div>
        <div className="hud-group">
          {game.state === 'wave' && <div className="pill">👹 <b>{remaining}</b><span className="dim">/{totalWave}</span></div>}
          <button className="icon-btn" onClick={() => { game.speed = game.speed >= 3 ? 1 : game.speed + 1; refresh(); }} title="Speed (F)">{'▶'.repeat(game.speed)} {game.speed}x</button>
          <button className="icon-btn" onClick={() => { game.paused = !game.paused; refresh(); }} title="Pause (Esc)">{game.paused ? '▶' : '⏸'}</button>
          <button className="icon-btn" onClick={() => { setMuted(!muted); setMutedState(!muted); }} title="Sound">{muted ? '🔇' : '🔊'}</button>
          <button className="icon-btn" onClick={() => setShowHelp(true)} title="Help">?</button>
        </div>
      </div>

      {boss && (
        <div className="boss-bar">
          <div className="boss-name">☠ {boss.def.name}</div>
          <div className="bar"><div className="fill" style={{ width: `${Math.max(0, boss.hp / boss.maxHp) * 100}%` }} /></div>
        </div>
      )}

      {game.banner && (
        <div className="banner" key={game.banner.text} style={{ color: game.banner.color }}>
          <div className="banner-title">{game.banner.text}</div>
          <div className="banner-sub">{game.banner.sub}</div>
        </div>
      )}

      {game.combo >= 5 && game.state === 'wave' && (
        <div className="combo" key={Math.floor(game.combo / 5)}>
          <b>{game.combo}</b> kill combo <span>+{Math.min(game.combo, 50)}% gold</span>
        </div>
      )}
      {game.rageT > 0 && <div className="rage-pill">😡 RAGE {Math.ceil(game.rageT)}s</div>}
      {game.state === 'wave' && (game.bounty || game.mod) && (
        <div className="wave-goals">
          {game.mod && (
            <div className="goal mod" style={{ ['--mc' as string]: MODS[game.mod].color }} title={MODS[game.mod].desc}>
              <span className="goal-ico">{MODS[game.mod].icon}</span>
              <span className="goal-txt"><small>Wave event</small><b>{MODS[game.mod].name}</b></span>
            </div>
          )}
          {game.bounty && (() => {
            const b = game.bounty;
            const speed = b.id === 'speed';
            const pct = (speed ? 1 - Math.min(1, b.progress / b.goal) : Math.min(1, b.progress / b.goal)) * 100;
            return (
              <div className={`goal bounty ${b.done ? 'done' : ''} ${b.failed ? 'failed' : ''}`} title={`Optional goal. Reward: ${b.reward} gold`}>
                <div className="goal-top">
                  <span className="goal-ico">🎯</span>
                  <span className="goal-txt"><small>Bounty</small><b>{b.text}</b></span>
                  <span className="goal-reward">{b.done ? '✔ Paid' : b.failed ? '✖ Failed' : <>🪙 {b.reward}</>}</span>
                </div>
                <div className="goal-bar">
                  <i style={{ width: `${pct}%` }} />
                  <span>{speed ? `${Math.max(0, Math.ceil(b.goal - b.progress))}s left` : `${b.progress} / ${b.goal}`}</span>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ---------- Champion + powers ---------- */}
      <div className="command-panel">
        <div className="dock-tab">Hero</div>
        <HeroPanel game={game} />
      </div>
      {/* ---------- powers (bottom right) ---------- */}
      <div className="powers-panel">
      <div className="dock-tab">Powers</div>
      <div className="abilities">
        {ABILITIES.map((a) => {
          const locked = game.wave < a.unlockWave && !(game.state === 'build' && game.wave + 1 >= a.unlockWave);
          const cd = game.cds[a.id];
          const max = a.cd * game.cdMul();
          const ready = game.canUse(a.id);
          return (
            <button key={a.id} className={`ability ${ready ? 'ready' : ''} ${targeting === a.id ? 'active' : ''} ${locked ? 'locked' : ''}`} onClick={() => cast(a.id)} title={`${a.name} [${a.key}]: ${a.desc}${locked ? ` (unlocks wave ${a.unlockWave})` : ''}`}>
              <span className="ab-icon">{locked ? '🔒' : a.icon}</span>
              {cd > 0 && <span className="cd-mask" style={{ height: `${(cd / max) * 100}%` }} />}
              {cd > 0 && <span className="cd-num">{Math.ceil(cd)}</span>}
              <span className="ab-key">{a.key}</span>
            </button>
          );
        })}
      </div>
      {targeting && <div className="target-hint">Click the battlefield to drop the meteor · Esc to cancel</div>}
      </div>

      {/* ---------- wave panel ---------- */}
      {game.state === 'build' && <WavePanel game={game} />}

      {/* ---------- inspector ---------- */}
      {sel && <Inspector game={game} index={selected} onClose={() => setSelected(-1)} />}

      {/* ---------- build bar ---------- */}
      <div className="build-bar">
        <div className="dock-tab">Build</div>
        {ROOM_ORDER.map((id) => <BuildCard key={id} game={game} id={id} viewRef={viewRef} />)}
      </div>

      {game.paused && game.state !== 'over' && ended === null && !showHelp && (
        <div className="modal-back">
          <div className="modal pause2">
            <div className="pause-icon">⏸</div>
            <h2>Paused</h2>
            <div className="pause-stats">
              <div><span>Wave</span><b>{game.wave}<small>/{CAMPAIGN_WAVES}</small></b></div>
              <div><span>Gold</span><b className="gold">🪙 {Math.floor(game.gold)}</b></div>
              <div><span>Floors</span><b>{game.floors.length - 1}<small>/{MAX_ROOMS}</small></b></div>
              <div><span>Keep</span><b className={game.floors[0].hp / game.floors[0].maxHp < 0.35 ? 'low' : 'ok'}>{Math.round((game.floors[0].hp / game.floors[0].maxHp) * 100)}%</b></div>
            </div>
            <button className="btn primary pause-btn" onClick={() => { game.paused = false; refresh(); }}>▶ Resume <kbd>Esc</kbd></button>
            <button className="btn pause-btn" onClick={() => setShowHelp(true)}>📖 How to play</button>
            <button className="btn danger pause-btn" onClick={onQuit}>💾 Save &amp; quit to menu</button>
            <p className="pause-tip">💡 {PAUSE_TIPS[game.wave % PAUSE_TIPS.length]}</p>
            <p className="dim small">Your run is saved after every cleared wave.</p>
          </div>
        </div>
      )}

      {game.state === 'perk' && <PerkModal game={game} />}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}

// ---------------- pieces ----------------
const BUILD_KEYS = ['q', 'w', 'e', 'r', 't', 'y', 'g', 'h'];

function BuildCard({ game, id, viewRef }: { game: Game; id: RoomId; viewRef: React.MutableRefObject<View> }) {
  const def = ROOMS[id];
  const unlocked = game.isUnlocked(id);
  const cost = game.buildCost(id);
  const full = game.rooms >= MAX_ROOMS;
  const afford = game.gold >= cost;
  const ok = unlocked && afford && !full && game.state !== 'over' && game.state !== 'victory';
  const hotkey = BUILD_KEYS[ROOM_ORDER.indexOf(id)]?.toUpperCase();
  const count = game.floors.filter((f) => f.type === id).length;
  return (
    <button
      className={`card ${ok ? '' : 'disabled'} ${unlocked ? '' : 'locked'}`}
      aria-label={`${def.name}, ${unlocked ? `${cost} gold` : `unlocks at wave ${def.unlockWave}`}`}
      style={{ ['--accent' as string]: def.accent }}
      onClick={() => { unlockAudio(); game.build(id); }}
      onMouseEnter={() => { viewRef.current.ghost = unlocked && !full ? id : null; }}
      onMouseLeave={() => { viewRef.current.ghost = null; }}
    >
      <span className="card-key">{hotkey}</span>
      {count > 0 && <span className="card-count">×{count}</span>}
      <div className="card-icon">{unlocked ? def.icon : '🔒'}</div>
      <div className={`card-cost ${afford ? '' : 'poor'}`}>{unlocked ? cost : `W${def.unlockWave}`}</div>
      {unlocked && !afford && <div className="card-afford"><i style={{ width: `${Math.min(100, (game.gold / cost) * 100)}%` }} /></div>}
      <div className="tooltip">
        <b>{def.icon} {def.name}</b> <span className="tt-cost">{unlocked ? `🪙 ${cost}` : `Unlocks at wave ${def.unlockWave}`}</span> <kbd>{hotkey}</kbd>
        <p>{def.desc}</p>
        <StatLine game={game} type={id} level={1} />
        {full && <p className="warn">Tower is at max height.</p>}
      </div>
    </button>
  );
}

function StatLine({ game, type, level, spec = null }: { game: Game; type: keyof typeof ROOMS; level: number; spec?: string | null }) {
  const s = game.stats(type, level, spec);
  const items: [string, string][] = [['❤️', `${Math.round(s.maxHp)}`]];
  if (s.damage) items.push(['⚔️', `${s.damage.toFixed(0)}${ROOMS[type].dmgType === 'magic' ? ' magic' : ROOMS[type].dmgType === 'pierce' ? ' pierce' : ''}`]);
  if (s.rate) items.push(['⏱️', `${s.rate.toFixed(2)}/s`]);
  if (s.range) items.push(['📏', `${Math.round(s.range)}`]);
  if (s.splash) items.push(['💥', `${Math.round(s.splash)}`]);
  if (s.chain) items.push(['⚡', `${s.chain} chains`]);
  if (s.slow) items.push(['❄️', `${Math.round(s.slow * 100)}% slow`]);
  if (s.income) items.push(['🪙', `${s.income.toFixed(1)}/s`]);
  if (s.heal) items.push(['✨', `${s.heal.toFixed(1)} hp/s`]);
  if (s.soldiers) items.push(['🛡️', `${s.soldiers} × ${Math.round(s.soldierHp)}hp`]);
  return <div className="stats">{items.map(([i, v]) => <span key={i}>{i} {v}</span>)}</div>;
}

function HeroPanel({ game }: { game: Game }) {
  const h = game.hero;
  const max = h.level >= HERO.maxLevel;
  const next = heroXpNext(h.level);
  return (
    <div className={`hero-panel ${h.hp <= 0 ? 'down' : ''}`} title="Your Champion. Click the ground to move him. He fights nearby enemies, picks up treasure and levels up from kills.">
      <div className="hero-face">🤴<span className="hero-lv">{h.level}</span></div>
      <div className="hero-bars">
        <div className="hero-name">
          <span>Champion</span>
          {h.hp <= 0
            ? <span className="warn">returns in {Math.ceil(h.respawnT)}s</span>
            : <span className="hero-stat">⚔ {Math.round(game.heroDmg())}</span>}
          {game.gems > 0 && <span className="gems" title="Crown gems found this run. Each one is worth +1 Crown at the end.">💎 {game.gems}</span>}
        </div>
        <div className="hbar hp"><i style={{ width: `${(h.hp / h.maxHp) * 100}%` }} /><span>❤ {Math.ceil(h.hp)}/{Math.round(h.maxHp)}</span></div>
        <div className="hbar xp"><i style={{ width: `${max ? 100 : Math.min(100, (h.xp / next) * 100)}%` }} /><span>{max ? 'MAX LEVEL' : `Lv ${h.level} · ${Math.floor(h.xp)}/${next} XP`}</span></div>
      </div>
    </div>
  );
}

function Inspector({ game, index, onClose }: { game: Game; index: number; onClose: () => void }) {
  const f = game.floors[index];
  if (!f) return null;
  const def = ROOMS[f.type];
  const upCost = game.upgradeCost(f);
  const repCost = game.repairCost(f);
  const isKeep = f.type === 'keep';
  const canMove = game.state === 'build' && !isKeep;
  const specs = SPECS[f.type as RoomId];
  const synergy: string[] = [];
  if (game.jammed.has(index)) synergy.push('JAMMED by a climber! Click it to knock it off.');
  if (f.type === 'mint') {
    const n = [game.floors[index - 1], game.floors[index + 1]].filter((x) => x?.type === 'mint' && !x.ruined).length;
    if (n) synergy.push(`+${n * 10}% from neighbouring Mints`);
  }
  if (f.type === 'chapel') synergy.push('Heals the floor above and below');
  if (!isKeep && def.range) synergy.push(`+${index * 10} range from height`);
  return (
    <div className="inspector" style={{ ['--accent' as string]: def.accent }}>
      <div className="insp-head">
        <span className="insp-icon">{def.icon}</span>
        <div>
          <div className="insp-name">{def.name}</div>
          <div className="insp-sub">{isKeep ? 'Ground floor' : `Floor ${index}`} {f.ruined && <span className="warn">· RUINED</span>}</div>
          <div className="insp-stars" title={`Level ${f.level}/${MAX_LEVEL}`}>
            {Array.from({ length: MAX_LEVEL }, (_, k) => <i key={k} className={k < f.level ? 'on' : ''}>★</i>)}
          </div>
        </div>
        <button className="x" onClick={onClose}>✕</button>
      </div>
      <div className="insp-hp">
        <div className="bar"><div className="fill" style={{ width: `${(f.hp / f.maxHp) * 100}%` }} /></div>
        <span>{Math.ceil(f.hp)}/{Math.ceil(f.maxHp)}</span>
      </div>
      <p className="insp-desc">{def.desc}</p>
      <StatLine game={game} type={f.type} level={f.level} spec={f.spec} />
      {f.level < MAX_LEVEL && !f.ruined && (
        <div className="next">
          <span className="dim small">Next level:</span>
          <StatLine game={game} type={f.type} level={f.level + 1} spec={f.spec} />
        </div>
      )}
      {specs && !f.spec && !f.ruined && (
        f.level >= 3 ? (
          <div className="spec-pick">
            <div className="spec-title">✨ Choose a path (permanent)</div>
            <div className="spec-row">
              {specs.map((sp) => (
                <button key={sp.id} className="spec" onClick={() => game.chooseSpec(index, sp.id)}>
                  <span className="spec-icon">{sp.icon}</span>
                  <b>{sp.name}</b>
                  <span>{sp.desc}</span>
                </button>
              ))}
            </div>
          </div>
        ) : <div className="synergy dim">✨ At level 3 this floor chooses a path: {specs.map((x) => x.name).join(' or ')}</div>
      )}
      {f.spec && specs && (() => { const sp = specs.find((x) => x.id === f.spec)!; return <div className="synergy spec-on">{sp.icon} {sp.name}: {sp.desc}</div>; })()}
      {synergy.map((s) => <div key={s} className="synergy">✦ {s}</div>)}
      <div className="insp-actions">
        {f.level < MAX_LEVEL && !f.ruined && (
          <button className={`btn primary ${game.gold < upCost ? 'disabled' : ''}`} onClick={() => game.upgrade(index)}>⬆ Upgrade <b>🪙{upCost}</b> <kbd>U</kbd></button>
        )}
        {repCost > 0 && (
          <button className={`btn heal ${game.gold < repCost ? 'disabled' : ''}`} onClick={() => game.repair(index)}>{f.ruined ? '🔨 Rebuild' : '🔧 Repair'} <b>🪙{repCost}</b></button>
        )}
        {!isKeep && (
          <div className="row">
            <button className={`btn small ${canMove && index < game.floors.length - 1 ? '' : 'disabled'}`} onClick={() => game.move(index, 1)} title="Swap with the floor above (between waves)">▲ Up</button>
            <button className={`btn small ${canMove && index > 1 ? '' : 'disabled'}`} onClick={() => game.move(index, -1)} title="Swap with the floor below (between waves)">▼ Down</button>
            <button className="btn small danger" onClick={() => { game.sell(index); onClose(); }}>Sell 🪙{game.sellValue(f)}</button>
          </div>
        )}
        {!isKeep && !canMove && <p className="dim small">Floors can be moved between waves.</p>}
      </div>
    </div>
  );
}

function traitsOf(id: EnemyId): [string, string][] {
  const d = ENEMIES[id];
  const t: [string, string][] = [];
  if (d.flying) t.push(['🪽', 'Flies: hits upper floors, ignores soldiers']);
  if (d.ranged) t.push(['🏹', 'Ranged: attacks from a distance']);
  if (d.armor >= 0.3) t.push(['🛡️', `Armoured: blocks ${Math.round(d.armor * 100)}% of physical damage`]);
  if (d.special === 'climber') t.push(['🧗', 'Climbs the tower and jams a floor']);
  if (d.special === 'thief') t.push(['💰', 'Steals gold, then runs away']);
  if (d.special === 'shaman') t.push(['✚', 'Heals nearby enemies']);
  if (d.special === 'bomber') t.push(['💥', 'Explodes on impact']);
  if (d.special === 'siege') t.push(['🪨', 'Throws rocks at your floors from afar']);
  return t;
}

function EnemyRows({ counts }: { counts: Partial<Record<EnemyId, number>> }) {
  const all = (Object.entries(counts) as [EnemyId, number][]).sort((x, y) => (ENEMIES[y[0]].boss ? 999 : y[1]) - (ENEMIES[x[0]].boss ? 999 : x[1]));
  if (!all.length) return <div className="erow empty">No enemies</div>;
  const entries = all.slice(0, 4);
  const more = all.slice(4).reduce((m, [, n]) => m + n, 0);
  return (
    <>
      {entries.map(([id, n]) => {
        const d = ENEMIES[id];
        return (
          <div key={id} className={`erow ${d.boss ? 'boss' : ''} ${d.special === 'thief' ? 'event' : ''}`} title={`${d.name}: ${d.desc}`} style={{ ['--ec' as string]: d.color }}>
            <img className="eface" src={enemyPortrait(d)} alt="" draggable={false} />
            <div className="einfo">
              <span className="ename">{d.name}</span>
              <span className="etraits">{traitsOf(id).map(([ic, tip]) => <span key={ic} title={tip}>{ic}</span>)}</span>
            </div>
            <b className="ecount">×{n}</b>
          </div>
        );
      })}
      {more > 0 && <div className="erow more">+{more} more</div>}
    </>
  );
}

const PATTERN_TEXT: Record<string, string> = { left: 'Mostly from the left', right: 'Mostly from the right', pincer: 'Pincer attack', alternate: 'Alternating sides', both: 'From both sides' };

function WavePanel({ game }: { game: Game }) {
  const plan = game.nextPlan;
  const { left, right } = previewCounts(plan);
  const n = game.wave + 1;
  const newRooms = ROOM_ORDER.filter((r) => ROOMS[r].unlockWave === n && n > 1);
  const newEnemies = (Object.keys(ENEMIES) as EnemyId[]).filter((e) => ENEMIES[e].unlockWave === n);
  const nl = Object.values(left).reduce((a, b) => a + (b ?? 0), 0);
  const nr = Object.values(right).reduce((a, b) => a + (b ?? 0), 0);
  const total = nl + nr;
  const leftPct = total ? (nl / total) * 100 : 50;
  return (
    <div className={`wave-panel ${plan.boss ? 'is-boss' : ''}`}>
      <div className="wp-head">
        <div>
          <div className="wp-kicker">Next wave</div>
          <div className="wp-title">Wave {n}<span className="wp-of">/{CAMPAIGN_WAVES}</span>{plan.boss && <span className="tag boss">BOSS</span>}</div>
        </div>
        <div className="wp-total"><b>{total}</b><span>enemies</span></div>
      </div>
      <div className="wp-dir" title={PATTERN_TEXT[plan.pattern] ?? ''}>
        <span className="wp-n l">◀ {nl}</span>
        <div className="wp-split"><i className="l" style={{ width: `${leftPct}%` }} /><i className="r" style={{ width: `${100 - leftPct}%` }} /></div>
        <span className="wp-n r">{nr} ▶</span>
      </div>
      <div className="wp-pattern">{PATTERN_TEXT[plan.pattern] ?? ''}</div>
      {plan.mod && (
        <div className="mod-chip" style={{ ['--mc' as string]: MODS[plan.mod].color }}>
          <span className="mod-icon">{MODS[plan.mod].icon}</span>
          <div><b>{MODS[plan.mod].name}</b><span>{MODS[plan.mod].desc}</span></div>
        </div>
      )}
      <div className="sides">
        <div className="side"><div className="side-label l">◀ Left</div><EnemyRows counts={left} /></div>
        <div className="side"><div className="side-label r">Right ▶</div><EnemyRows counts={right} /></div>
      </div>
      {newEnemies.map((e) => (
        <div key={e} className="new-enemy">
          <img className="eface big" src={enemyPortrait(ENEMIES[e])} alt="" draggable={false} />
          <div><span className="ne-tag">NEW ENEMY</span><b>{ENEMIES[e].name}</b><span className="ne-desc">{ENEMIES[e].desc}</span></div>
        </div>
      ))}
      {newRooms.length > 0 && (
        <div className="unlocks">
          {newRooms.map((r) => <span key={r} className="chip good">🔓 New floor: {ROOMS[r].icon} {ROOMS[r].name}</span>)}
        </div>
      )}
      <div className="wp-actions">
        <button className="btn start" onClick={() => { unlockAudio(); game.startWave(); }}>⚔ Start Wave <kbd>Space</kbd></button>
        <label className={`auto-switch ${game.autoStart ? 'on' : ''}`} title="Start the next wave automatically after 6 seconds">
          <input type="checkbox" checked={game.autoStart} onChange={(e) => { game.autoStart = e.target.checked; game.autoTimer = 0; }} />
          <span className="knob" />
          <span className="lbl">Auto{game.autoStart && game.wave > 0 ? ` ${Math.ceil(6 - game.autoTimer)}s` : ''}</span>
        </label>
      </div>
    </div>
  );
}

function PerkModal({ game }: { game: Game }) {
  return (
    <div className="modal-back">
      <div className="modal wide">
        <h2>🎁 Royal Boon</h2>
        <p className="dim">Wave {game.wave} cleared. Choose one blessing for this run.</p>
        <div className="perks">
          {game.perkChoices.map((p) => (
            <button key={p.id} className="perk" onClick={() => game.choosePerk(p.id)}>
              <div className="perk-icon">{p.icon}</div>
              <div className="perk-name">{p.name}{game.perk(p.id) > 0 && <span className="tag">×{game.perk(p.id) + 1}</span>}</div>
              <div className="perk-desc">{p.desc}</div>
            </button>
          ))}
        </div>
        {game.rerollsLeft > 0 && <button className="btn" onClick={() => game.reroll()}>🎲 Reroll ({game.rerollsLeft})</button>}
      </div>
    </div>
  );
}

type HelpCard = [icon: string, title: string, text: React.ReactNode];
const HELP_TABS: { id: string; label: string; icon: string; cards: HelpCard[] }[] = [
  { id: 'basics', label: 'Basics', icon: '🏰', cards: [
    ['🧱', 'Stack floors', <>Use the build cards at the bottom. Each new floor goes on top, and <b>higher floors shoot farther</b>.</>],
    ['⚔️', 'Both sides attack', <>Ground enemies hit the <b>Keep</b>. Flyers, archers and catapults hit your upper floors.</>],
    ['👑', 'Protect the Keep', <>If the Keep falls, the run ends. Destroyed floors turn to <b>ruins</b>: click them to rebuild.</>],
    ['⬆️', 'Upgrade floors', <>Click a floor to upgrade it (5 levels), repair, sell, or move it up or down between waves.</>],
    ['🪙', 'Mints & Chapels', <><b>Mints</b> earn gold during waves, more when side by side. <b>Chapels</b> heal the floors next to them.</>],
    ['🏆', 'Win the campaign', <>Pick a <b>Royal Boon</b> every 5 waves. Bosses come at waves 10, 20 and 30. Survive all 30.</>],
  ] },
  { id: 'hero', label: 'Champion', icon: '🤴', cards: [
    ['👆', 'Move him', <><b>Click the ground</b> to send your Champion there. He fights anything nearby.</>],
    ['⭐', 'Level up', <>He gains XP from kills, up to level 10, and comes back 10 seconds after he falls.</>],
    ['🏹', 'Royal Crossbow', <><b>Click an enemy</b> to shoot it yourself.</>],
    ['💰', 'Treasure', <>Click treasure or walk over it: 🪙 gold, 😡 Rage (floors fire 50% faster), 💚 healing, 💎 Crown gems.</>],
    ['🌀', 'Powers', <>Meteor, Mass Repair, Gold Rush, Frost Nova and Whirlwind. Use keys <kbd>1</kbd>–<kbd>5</kbd>.</>],
  ] },
  { id: 'enemies', label: 'Enemies', icon: '👹', cards: [
    ['🎖️', 'Elites', <>Marked with a coloured ring and a title (Giant, Swift, Ironclad, Troll-blooded, Warded). Tougher, but they drop treasure.</>],
    ['🧗', 'Wall Climbers', <>They climb your tower and <b>jam</b> a floor. Click them to knock them off.</>],
    ['💰', 'Gold Thief', <>Catch him before he runs off with your gold.</>],
    ['🛡️', 'Armour', <>Blocks physical damage (arrows, cannons, soldiers). <b>Magic and ballista bolts ignore it.</b></>],
    ['💀', 'Bosses', <>Huge enemies on waves 10, 20 and 30. Save your powers for them.</>],
  ] },
  { id: 'more', label: 'Advanced', icon: '✨', cards: [
    ['🔀', 'Floor paths', <>At <b>level 3</b> each floor picks one of two paths, like Volley or Fire Arrows.</>],
    ['☁️', 'Wave events', <>Thick Fog, Treasure Wave, Iron Horde, Swarm, Blood Moon, Forced March. Check the wave panel first.</>],
    ['🎯', 'Bounties', <>Each wave has an optional goal (top right) that pays extra gold.</>],
    ['🔥', 'Combos & Flawless', <>Chain kills for a gold combo. Finish a wave without the Keep being hit for a Flawless bonus.</>],
    ['👑', 'Crowns', <>Earned every run. Spend them on permanent upgrades in the main menu.</>],
  ] },
];
const HELP_KEYS: [React.ReactNode, string][] = [
  [<kbd>Space</kbd>, 'Start wave / pause'],
  [<><kbd>1</kbd>–<kbd>5</kbd></>, 'Powers'],
  [<><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd><kbd>T</kbd><kbd>Y</kbd><kbd>G</kbd><kbd>H</kbd></>, 'Build floors'],
  [<kbd>U</kbd>, 'Upgrade selected floor'],
  [<kbd>F</kbd>, 'Game speed'],
  [<kbd>Esc</kbd>, 'Cancel / pause'],
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState('basics');
  const cur = HELP_TABS.find((x) => x.id === tab);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wide help2" onClick={(e) => e.stopPropagation()}>
        <div className="help-head">
          <h2>📖 How to play</h2>
          <button className="x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="help-tabs">
          {HELP_TABS.map((x) => (
            <button key={x.id} className={x.id === tab ? 'on' : ''} onClick={() => setTab(x.id)}>{x.icon} {x.label}</button>
          ))}
          <button className={tab === 'keys' ? 'on' : ''} onClick={() => setTab('keys')}>⌨️ Controls</button>
        </div>
        <div className="help-body">
          {cur ? (
            <div className="help-grid">
              {cur.cards.map(([icon, title, text]) => (
                <div key={title} className="help-card">
                  <span className="hc-icon">{icon}</span>
                  <div><b>{title}</b><p>{text}</p></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="help-keys">
              {HELP_KEYS.map(([k, label]) => <div key={label} className="hk-row"><span className="hk-keys">{k}</span><span>{label}</span></div>)}
            </div>
          )}
        </div>
        <button className="btn primary help-ok" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

const PAUSE_TIPS = [
  'Higher floors shoot farther: put archers near the top.',
  'Magic and ballista bolts ignore armour.',
  'Two Mints side by side earn a bonus.',
  'Click Wall Climbers to knock them off your tower.',
  'Save Frost Nova for boss waves.',
  'Walk your Champion over treasure to pick it up.',
  'Check the wave panel: it shows which side attacks most.',
]

export function diffLabel(id: keyof typeof DIFFS) { return DIFFS[id].name; }
