import { useEffect, useRef, useState } from 'react';
import type { Scene } from '../canvas/scene';
import { spot, SPOTS } from '../canvas/layout';
import { JumpStrip } from '../components/JumpStrip';
import { Icon, Machine } from '../components/Art';
import { Bar } from '../components/ui';
import { QUESTS } from '../data/goals';
import { ACHIEVEMENTS } from '../data/goals';
import { MAX_LEVEL } from '../data/stations';
import { FEATURES, featureLevel, nextMachine } from '../data/unlocks';
import { TECH_MAX, techCost, TECHS } from '../data/research';
import { discoverCost, RECIPES } from '../data/recipes';
import { UPGRADES } from '../data/upgrades';
import { DECOR, MAX_DECOR, REGIONS } from '../data/world';
import { cash, clock, full, short } from '../systems/format';
import * as calc from '../systems/stats';
import { useGame, type Panel } from '../store';
import { FactoryCanvas } from './FactoryCanvas';
import { ControlPanel } from './ControlPanel';


export function FactoryPage({ open, paused, onPause }: { open: (p: Panel | 'decor') => void; paused: boolean; onPause: () => void }) {
  const g = useGame(), s = g.s;
  const scene = useRef<Scene | null>(null);
  const [pick, setPick] = useState(0);
  const [tool, setTool] = useState<'none' | 'place' | 'remove'>('none');
  const [item, setItem] = useState('tree');
  useEffect(() => { const sc = scene.current; if (sc) { sc.tool.mode = tool; sc.tool.id = item; sc.picked = pick; } }, [tool, item, pick]);
  // Escape leaves Decorate and Remove before it would pause the game.
  useEffect(() => {
    if (tool === 'none') return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.shade')) { e.stopImmediatePropagation(); setTool('none'); } };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [tool]);
  const pickOne = (id: number) => { setPick(id === 1 ? 100 : id); setTool('none'); };
  // From a list or a goal, the view goes along the line to the structure. A tap on the structure itself moves nothing.
  const show = (to: number) => { const id = to > 1 && to < 50 && !calc.machineShown(g.s, to) ? nextMachine(g.s.stations) : to; pickOne(id); const cam = scene.current?.cam; if (id && cam) cam.glide(spot(id).x); };
  useEffect(() => { const f = (e: Event) => show((e as CustomEvent<number>).detail); window.addEventListener('rice-show', f); return () => window.removeEventListener('rice-show', f); });

  const q = QUESTS[s.quest], f = g.flow();
  const ready = {
    research: TECHS.some((t) => g.techOpen(t.id) && s.techs[t.id] < TECH_MAX && s.rp >= techCost(t.id, s.techs[t.id])),
    upgrades: UPGRADES.some((u) => calc.upgradeOpen(s, u.id) && s.upgrades[u.id] < u.max && s.cash >= calc.powerCost(s, u.id)),
    recipes: RECIPES.some((r) => g.canDiscover(r.id) && s.cash >= discoverCost(r.id)),
    map: !!REGIONS[s.regionTop + 1] && s.level >= REGIONS[s.regionTop + 1].level && s.cash >= REGIONS[s.regionTop + 1].fee,
    trophies: ACHIEVEMENTS.some((a, i) => !s.claimed.includes(i) && a.has(s) >= a.need),
    prestige: g.canPrestige && g.prestigeStars >= s.stars * 0.5,
  };
  const side: [Panel, string, string, boolean][] = [['shop', 'shop', 'Shop', false], ['research', 'flask', 'Research', ready.research], ['upgrades', 'up', 'Upgrades', ready.upgrades], ['recipes', 'bowl', 'Recipes', ready.recipes], ['map', 'map', 'Map', ready.map], ['prestige', 'star', 'Prestige', ready.prestige], ['rivals', 'trophy', 'Ranks', false]];
  // The next machine or field: first the level counts, then the money.
  const next = calc.nextUnlock(s), nextId = next ? (next.kind === 'field' ? 100 + next.id : next.id) : 0, early = !!next && s.level < next.level, rich = !!next && !early && s.cash >= next.cost;
  const shut = (id: string) => s.level < featureLevel(id);
  // Buttons come one by one too: the open ones and the next.
  const coming = FEATURES.find((f) => shut(f.id))?.id, seen = (id: string) => !shut(id) || id === coming;
  const goQuest = () => { if (!q) return; if (g.questDone) { g.claimQuest(); return; } if (q.open === 'od') g.startOverdrive(); else if (q.open === 'decor' && !shut('decor')) { setPick(0); setTool('place'); } else if (q.open === 'field') show(100 + Math.max(0, calc.nextPlot(s)));
    else if (q.open === 'jam') { if (g.jam) scene.current?.cam.glide(SPOTS[g.jam.station].x); else g.emit({ type: 'toast', text: 'Every machine runs fine now. Jams come from time to time', icon: 'wrench' }); }
    else if (q.open?.startsWith('st')) show(Number(q.open.slice(2))); else if (q.open) open(q.open as Panel); };
  const od = g.overdrive > 0;
  const odK = od ? g.overdrive / g.overdriveFull : 1 - s.odWait / g.odRest;
  const beltCost = calc.beltCost(s), houseCost = calc.houseCost(s);
  const tap = (fn: () => void) => () => { g.emit({ type: 'tap' }); fn(); };

  return (
    <main className={`play${od ? ' od' : ''}`}>
      <FactoryCanvas scene={scene} paused={paused} onStation={pickOne} onRestaurant={() => { g.emit({ type: 'tap' }); pickOne(calc.HOUSE); }} onMenu={() => { g.emit({ type: 'tap' }); setPick(0); open('menu'); }} />
      <header className="hud-top">
        <button className="player" onClick={() => open('trophies')} aria-label="Achievements"><Icon name="goldstar" size={2.7} /><div><b>Lv. {s.level}</b><Bar value={s.xp / calc.xpNeed(s.level)} color="#ffc22e" text={`${short(s.xp)}/${short(calc.xpNeed(s.level))}`} /></div>{ready.trophies && <i className="dot" />}</button>
        <div className="wallets">
          <span className="wallet cash"><Icon name="coin" size={2.6} /><span>{full(s.cash)}<small>+{short(g.perSec)}/s</small></span></span>
          <button className="wallet" onClick={() => open('shop')}><Icon name="gem" size={2.6} />{full(s.gems)}<i className="plus">+</i></button>
          <button className="wallet" onClick={() => open('research')}><Icon name="flask" size={2.6} />{short(s.rp)}</button>
          {s.stars > 0 && <button className="wallet" onClick={() => open('prestige')}><Icon name="star" size={2.6} />{full(s.stars)}</button>}
        </div>
        <div className="corner">
          <button className="sq red" aria-label="Daily gift" onClick={() => open('gift')}><Icon name="gift" size={2.3} />{g.giftReady && <i className="dot" />}</button>
          <button className="sq" aria-label="Pause" onClick={onPause}><Icon name="pause" size={1.9} /></button>
          <button className="sq" aria-label="Settings" onClick={() => open('settings')}><Icon name="gear" size={2.3} /></button>
        </div>
      </header>

      <JumpStrip scene={scene} />

      <nav className="side">{side.filter(([p]) => seen(p)).map(([p, i, n, d]) => <button key={p} className={shut(p) ? 'shut' : ''} onClick={tap(() => open(p))}><Icon name={i} size={2.5} />{shut(p) && <i className="bolted"><Icon name="lock" size={1.4} /></i>}<span>{shut(p) ? `Lv. ${featureLevel(p)}` : n}</span>{d && !shut(p) && <i className="dot" />}</button>)}</nav>

      <div className="right">
        {q && <button className={`quest${g.questDone ? ' done' : ''}`} onClick={goQuest}><Icon name={g.questDone ? 'gift' : 'clip'} size={3} /><div><b>{g.questDone ? 'Claim your reward!' : q.text}</b><Bar value={q.has(s) / q.need} text={q.need > 1 ? `${short(Math.min(q.need, q.has(s)))}/${short(q.need)}` : undefined} />
          <span className="prize">{q.cash > 0 && <><Icon name="cash" size={1.4} />{short(q.cash)}</>}{q.rp > 0 && <><Icon name="flask" size={1.4} />{short(q.rp)}</>}{q.gems > 0 && <><Icon name="gem" size={1.4} />{q.gems}</>}</span></div></button>}
        {next && <button className={`next${rich ? ' can' : ''}`} onClick={tap(() => (early ? open('unlocks') : show(nextId)))}><Icon name={next.kind === 'field' ? 'field' : `m${next.id}`} size={3.2} /><div><b>{next.name}</b><Bar value={early ? s.level / next.level : s.cash / next.cost} color={early ? '#ffc22e' : undefined} text={early ? `Level ${s.level}/${next.level}` : rich ? (next.kind === 'field' ? 'Unlock now!' : 'Build now!') : `${cash(s.cash)} / ${cash(next.cost)}`} /></div></button>}
        <button className="all" onClick={tap(() => open('unlocks'))}><Icon name="lock" size={1.5} />All unlocks</button>
        {g.stopped && <button className="chip jam" onClick={tap(() => g.restart())}><Icon name="coin" size={2.1} /><b>No money coming in!</b><em>Switch on</em></button>}
        {g.jam && <button className="chip jam" onClick={() => scene.current?.cam.glide(SPOTS[g.jam!.station].x)}><Icon name="wrench" size={2.1} /><b>Jam! Fix it</b><em>{cash(g.jam.cost)}</em><Machine id={g.jam.station} size={2.8} /></button>}
        {g.craze && <button className="chip" onClick={() => open('recipes')}><Icon name={`r${g.craze.recipe}`} size={2.3} /><b>2x price</b><Icon name="fire" size={1.5} /><em>{clock(g.craze.left)}</em></button>}
        {g.rain > 0 && <span className="chip"><Icon name="t5" size={2} /><b>Fields +{Math.round(20 + 15 * s.techs[5])}%</b></span>}
        {g.goldShower > 0 && <span className="chip"><Icon name="u6" size={2} /><b>Golden</b><em>{clock(g.goldShower)}</em></span>}
      </div>

      {pick > 0 && tool === 'none' && <ControlPanel key={pick} id={pick} onClose={() => setPick(0)} />}

      <footer className="dock">
        <button className="info" onClick={tap(() => open('machines'))}>
          <div className="making">{f.share.map((v, r) => ({ v, r })).filter((x) => x.r && x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5).map(({ r }) => <Icon key={r} name={`r${r}`} size={2} />)}</div>
          <dl><div><dt>Rice</dt><dd>{short(f.units * 60)}/min</dd></div><div><dt>Income</dt><dd>{cash(g.perSec * 60)}/min</dd></div><div><dt>Guests</dt><dd>{short(s.served)}</dd></div></dl>
        </button>
        {tool === 'none' ? <div className="tools">
          <button className={s.cash >= beltCost && s.belt < MAX_LEVEL ? 'can' : ''} onClick={() => g.upgradeBelt()}><Icon name="belt" size={2.7} /><b>Belt {s.belt}</b><small>{s.belt < MAX_LEVEL ? cash(beltCost) : 'Max'}</small></button>
          <button onClick={tap(() => open('machines'))}><Icon name="machine" size={2.7} /><b>Machines</b></button>
          <button className={g.best >= 200 && s.cash >= calc.boxCost(s, g.best - 200) ? 'can' : ''} onClick={tap(() => { setPick(0); open('boxes'); })}><Icon name={`k${s.boxes[0]}-0`} size={2.7} /><b>Boxes</b><small>x{short(calc.boxSize(s, 0))}</small></button>
          <button className={s.cash >= houseCost && s.house < calc.HOUSE_MAX ? 'can' : ''} onClick={() => g.upgradeHouse()}><Icon name="house" size={2.7} /><b>House {s.house}</b><small>{s.house < calc.HOUSE_MAX ? cash(houseCost) : 'Max'}</small></button>
          {shut('decor') ? seen('decor') && <button className="shut" onClick={() => open('decor')}><Icon name="tree" size={2.7} /><i className="bolted"><Icon name="lock" size={1.5} /></i><b>Decorate</b><small>Lv. {featureLevel('decor')}</small></button> : <button onClick={tap(() => { setTool('place'); setPick(0); })}><Icon name="tree" size={2.7} /><b>Decorate</b></button>}
          {s.decor.length > 0 && <button onClick={tap(() => { setTool('remove'); setPick(0); })}><Icon name="remove" size={2.7} /><b>Remove</b></button>}
        </div> : tool === 'place' ? <div className="tools deco">{DECOR.map((d) => <button key={d.id} className={`${item === d.id ? 'on ' : ''}${s.cash >= g.decorCost(d.id) ? 'can' : ''}`} onClick={() => setItem(d.id)} title={`${d.name}: +${d.charm * 3}% tips`}><Icon name={`d-${d.id}`} size={2.7} /><small>{cash(g.decorCost(d.id))}</small><em>+{d.charm * 3}% tips</em></button>)}<button className="fin" onClick={() => setTool('none')}><Icon name="check" size={2.3} /><small>{s.decor.length}/{MAX_DECOR}</small></button></div>
          : <div className="tools"><p>Tap a decoration to take it back for a full refund.</p><button className="fin" onClick={() => setTool('none')}><Icon name="check" size={2.4} /><b>Done</b></button></div>}
        <button className={`boost${od ? ' live' : odK >= 1 ? ' ready' : ''}`} style={{ ['--k' as string]: odK }} onClick={() => g.startOverdrive()} aria-label="Overdrive"><Icon name="bolt" size={2.3} /><b>{od ? `${g.odMult}x` : s.odWait > 0 ? clock(s.odWait) : 'Go!'}</b>{!od && !(s.odWait > 0) && <small>{2 + s.upgrades[9]}x speed</small>}</button>
      </footer>
    </main>
  );
}
