import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, Machine } from '../components/Art';
import { Bar } from '../components/ui';
import { sideOf } from '../canvas/layout';
import { REGIONS } from '../data/world';
import { discoverCost, FLAVORS, ingredientNeed, inputNow, itemName, MAKERS, recipe, recipesOf, SIDE_MAKERS } from '../data/recipes';
import { SEEDS } from '../data/seeds';
import { FIELD_LEVEL, machineLevel, recipeLevel } from '../data/unlocks';
import { station } from '../data/stations';
import { cash, short } from '../systems/format';
import type { Gauge } from '../systems/gauge';
import { gauge } from '../systems/gauge';
import * as calc from '../systems/stats';
import { useGame } from '../store';
import { BoxRow } from './BoxPanel';

type P = { id: number; onClose: () => void };
const num = (n: number) => (n < 10 ? (Math.round(n * 10) / 10).toString() : short(n));
const Item = ({ id, size }: { id: number; size: number }) => <Icon name={id ? `r${id}` : 'grain'} size={size} />;
const Arrow = ({ back = false }: { back?: boolean }) => <svg viewBox="0 0 60 30" className="cp-arrow" style={{ transform: back ? 'scaleX(-1)' : undefined }} aria-hidden><path d="M3 10H36V3L57 15 36 27V20H3Z" /></svg>;
const Cog = () => <svg viewBox="-30 -30 60 60" className="cp-cog" aria-hidden>{[0, 45, 90, 135].map((a) => <rect key={a} x="-5.5" y="-28" width="11" height="56" rx="2" transform={`rotate(${a})`} />)}<circle r="21" /><circle r="8" className="hole" /></svg>;
const Tray = ({ children, n }: { children: ReactNode; n?: string }) => <span className="cp-tray">{children}{n && <b>{n}</b>}</span>;

/** In, the countdown and Out. Read straight from the belt on every frame, so it never lags behind the picture. */
function Meter({ id }: { id: number }) {
  const g = useGame(), bar = useRef<HTMLElement>(null), left = useRef<HTMLElement>(null), now = gauge(g, id);
  useEffect(() => {
    let raf = 0, text = '';
    const run = () => {
      raf = requestAnimationFrame(run);
      const q = gauge(g, id), t = q.note ?? `${q.left.toFixed(1)}s`;
      if (bar.current) bar.current.style.width = `${Math.max(0, Math.min(1, q.prog)) * 100}%`;
      if (left.current && t !== text) left.current.textContent = text = t;
    };
    run();
    return () => cancelAnimationFrame(raf);
  }, [g, id]);
  const side = (q: Gauge['in'], name: string) => <div className="cp-side"><b>{name}</b>{q.icon === 'water' ? <i className="cp-water" /> : <Icon name={q.icon} size={2.4} />}<span>{q.text ?? num(q.n)}</span></div>;
  return (
    <div className="cp-meter">
      {side(now.in, 'In')}
      <div className="cp-run"><b ref={left} className="cp-left" /><div className="cp-bar"><i ref={bar} /></div><span>{now.speed}{now.times ? <small> (x{num(now.times)})</small> : null}</span></div>
      {side(now.out, 'Out')}
    </div>
  );
}

/** The control panel of one structure: 2 to 18 is a machine, 50 the Rice House and 100 and up a field. */
export function ControlPanel({ id, onClose }: P) {
  const g = useGame(), s = g.s;
  const [list, setList] = useState(false);
  const field = id >= 100, house = id === calc.HOUSE, k = id - 100;
  const [seed, setSeed] = useState(field ? s.seeds[k] : 0);
  const lv = calc.levelOf(s, id), c = calc.ctlOf(s, id), top = calc.topOf(id), maker = MAKERS.has(id);
  // The Scanner and the Silo do their own job and can make something as well.
  const side = SIDE_MAKERS.has(id), cook = maker || side;
  // Escape closes the panel before it would pause the game.
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } }; window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true); });

  const name = house ? 'Rice House' : field ? `Field ${k + 1}` : station(id).name;
  const making = cook ? s.making[id] : 0, on = !c.off && (!maker || making > 0), locked = !lv;
  const known = cook ? recipesOf(id).filter((r) => s.recipes[r.id]) : [], turns = side ? [0, ...known.map((r) => r.id)] : known.map((r) => r.id);

  // Upgrades: one level, a big step, and as many as the money allows
  const fast = field || (maker && !house), step = Math.min(top - lv, fast ? calc.toDouble(lv) : house ? 5 : 10);
  const buy = (n: number) => (house ? g.upgradeHouse(n) : field ? g.upgradePlot(k, n) : g.upgradeStation(id, n));
  const one = calc.costFor(s, id, 1), many = calc.costFor(s, id, step);
  const most = calc.canBuy(s, id);
  const more = house ? { ...s, house: lv + step } : { ...s, stations: s.stations.map((l, i) => (i === id ? l + step : l)) };

  const price = field ? calc.plotCost(s, k) : house ? 0 : calc.buildCost(s, id), ready = field ? calc.plotOpen(s, k) : house || calc.machineOpen(s, id);
  const income = cook ? g.incomeWith(id, making) : 0;
  const change = (r: number) => { const v = income ? g.incomeWith(id, r) / income - 1 : 0; return Math.abs(v) < 0.005 ? '=' : `${v > 0 ? '+' : '-'}${short(Math.max(1, Math.round(Math.abs(v) * 100)))}%`; };
  const turn = (d: number) => {
    if (field) { setSeed((seed + d + SEEDS.length) % SEEDS.length); return; }
    g.setMaking(id, turns[(turns.indexOf(making) + d + turns.length) % turns.length]);
  };
  const kind = SEEDS[seed], planted = field && s.seeds[k] === seed, open = field && s.level >= kind.level;
  const seedGain = () => { const base = g.incomeWithSeed(k, s.seeds[k]), v = base ? g.incomeWithSeed(k, seed) / base - 1 : 0; return `${v < 0 ? '-' : '+'}${Math.round(Math.abs(v) * 100)}%`; };

  return (
    <div className="shade cp-shade" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className={`cpanel${on ? '' : ' asleep'}`} role="dialog" aria-label={name}>
      <header>
        {!locked && <button className={`cp-power${on ? ' on' : ''}`} aria-label={on ? 'Switch off' : 'Switch on'} aria-pressed={on} onClick={() => g.control(id, { off: on })}><svg viewBox="-20 -20 40 40" aria-hidden><path d="M-8-9A13 13 0 1 0 8-9M0-16V-2" /></svg></button>}
        <div className="cp-name"><b>{name}</b><span>{locked ? (field ? 'New field' : 'New machine') : `Lvl ${lv}`}{!on && !locked && <em>Off</em>}</span></div>
        <button className="cp-x" aria-label="Close" onClick={() => { g.emit({ type: 'tap' }); onClose(); }}>×</button>
      </header>

      <div className="cp-body">{locked ? <div className="cp-card cp-new">{field ? <Icon name="field" size={9} /> : <Machine id={id} size={11} />}<div><p>{!field ? <>{station(id).does}{cook && !side && <><br />Makes <b>{recipesOf(id)[0].name}</b></>}</> : k ? <>Grows <b>{short(calc.plotRate({ ...s, plots: s.plots.map((l, i) => (i === k ? 1 : l)) }, k) * 60)} rice/min</b><br /><b>+10%</b> on all prices</> : <>Rice from here feeds every machine</>}</p><Steps level={field ? FIELD_LEVEL[k] : machineLevel(id)} cost={price} /><button className={`cp-btn${ready && s.cash >= price ? '' : ' off'}`} onClick={() => (field ? g.upgradePlot(k) : g.build(id))}><b>{field ? 'Unlock' : 'Build'}</b><span>{price ? <>{cash(price)}<Icon name="coin" size={1.5} /></> : 'Free'}</span></button></div></div> : <div className={`cp-cols${cook || field ? ' even' : ''}`}>
        <div className={`cp-card${cook && (list || (maker && !making)) ? ' picks' : ''}`}>
          {cook && making > 0 && !list && <>
            <h3>{recipe(making).name}<small>#{known.findIndex((r) => r.id === making) + 1}</small></h3>
            <div className="cp-flow"><Tray n={`x${recipe(making).n}`}><Item id={inputNow(s.making, making)} size={4.6} /></Tray><span className="cp-gear"><Cog /><Arrow /></span><Tray n="x1"><Item id={making} size={4.6} /></Tray></div>
            <p className="cp-note"><span>{itemName(inputNow(s.making, making))}</span><span>{cash(calc.priceOf(s, making) * g.moodOf(making))}<Icon name="coin" size={1.3} /></span></p>
          </>}
          {cook && (list || (maker && !making)) && <><h3>Recipes</h3><div className="cp-list">{side && <button className={making ? '' : 'on'} onClick={() => { g.setMaking(id, 0); setList(false); }}><Machine id={id} size={3.4} /><b>{id === 15 ? 'Only scan' : 'Only store'}</b><small>{making ? change(0) : 'Now'}</small></button>}{recipesOf(id).map((r) => { const have = s.recipes[r.id]; if (!have) return <Locked key={r.id} id={r.id} />; return <button key={r.id} className={making === r.id ? 'on' : ''} onClick={() => { g.setMaking(id, r.id); setList(false); }}><Icon name={`r${r.id}`} size={2.8} /><b>{r.name}</b><small>{making === r.id ? 'Making' : change(r.id)}</small></button>; })}</div></>}
          {field && <>
            <h3>{kind.name} Rice<small>#{seed + 1}</small></h3>
            <div className="cp-flow"><Tray><i className="cp-water big" /></Tray><span className="cp-gear"><Cog /><Arrow /></span><Tray><span className="cp-seed" style={{ background: kind.leaf }}><Icon name="grain" size={3.6} /></span></Tray></div>
            <p className="cp-note">{kind.does}</p>
          </>}
          {house && <>
            <h3>Guests want</h3>
            <div className="cp-wish">{g.guests.filter((q) => q.phase === 'wait').map((q) => <span key={q.table} className={g.plates[q.wish] > 0 ? 'on' : ''} title={recipe(q.wish).name}><Icon name={`r${q.wish}`} size={2.6} /></span>)}{!g.guests.some((q) => q.phase === 'wait') && <p>{on ? 'Nobody is waiting' : 'The Rice House is closed'}</p>}</div>
            <p className="cp-note">Guests pay tips. Fast service gives a better rating.</p>
            <dl className="cp-facts"><div><dt>Rating</dt><dd>{s.rating.toFixed(1)}<Icon name="goldstar" size={1.3} /></dd></div><div><dt>Tables</dt><dd>{calc.tables(s)}/6</dd></div><div><dt>Waiters</dt><dd>{calc.waiters(s)}/3</dd></div><div><dt>Prices</dt><dd>+{Math.round((calc.houseBonus(s) - 1) * 100)}%</dd></div></dl>
          </>}
          {!maker && !field && !house && !making && !list && <><h3>{station(id).does}</h3><div className="cp-pic"><Machine id={id} size={11} dim={!on} /></div><p className="cp-now">Now {calc.effectOf(s, id)}</p></>}
          {id === 16 && !list && <div className="cp-flavor">{FLAVORS.map((x, i) => <button key={x.name} title={x.does} aria-pressed={s.flavor === i} className={s.flavor === i ? 'on' : ''} style={{ background: x.color }} onClick={() => g.setFlavor(i)}>{x.name}</button>)}</div>}
          {id === 16 && !list && <p className="cp-note">{FLAVORS[s.flavor].does}</p>}
          {(cook || field) && <div className="cp-row">
            <button className={`cp-btn${field || turns.length > 1 ? '' : ' off'}`} aria-label="Previous" disabled={!field && turns.length < 2} onClick={() => turn(-1)}><Arrow back /></button>
            {cook ? <button className="cp-btn wide" onClick={() => setList(!list)}><b>{list ? 'Back' : 'Recipes'}</b></button> : <button className={`cp-btn wide${open && !planted ? '' : ' off'}`} disabled={!open || planted} onClick={() => g.plant(k, seed)}><b>{planted ? (g.regrow[k] > 0 ? 'Growing' : 'Planted') : open ? `Plant ${seedGain()}` : `At Lv. ${kind.level}`}</b></button>}
            <button className={`cp-btn${field || turns.length > 1 ? '' : ' off'}`} aria-label="Next" disabled={!field && turns.length < 2} onClick={() => turn(1)}><Arrow /></button>
          </div>}
        </div>

        <div className="cp-right">
          <div className="cp-card">
            <Meter id={id} />
            {!house && <label className="cp-slide"><span>Speed</span><input type="range" min={10} max={100} step={5} value={Math.round(c.pace * 100)} aria-label="Speed" onChange={(e) => g.control(id, { pace: Number(e.target.value) / 100 })} /><b>{Math.round(c.pace * 100)}%</b></label>}
            {lv >= top ? <div className="cp-btn off"><b>Max level</b></div> : <div className="cp-ups">
              <button className={`cp-btn${s.cash >= one ? '' : ' off'}`} onClick={() => buy(1)}><b>+1 Lvl</b><span>{cash(one)}</span></button>
              <button className={`cp-btn wide${s.cash >= many ? '' : ' off'}`} onClick={() => (s.cash >= many ? buy(step) : g.emit({ type: 'error' }))}><b>{fast ? (lv + step >= top ? `+${step} Lvl` : 'Upgrade Speed x2') : calc.effectOf(more, id)}</b><span>{!fast && `+${step} Lvl  `}{cash(many)}<Icon name="coin" size={1.5} /></span></button>
              <button className={`cp-btn${s.cash >= one ? '' : ' off'}`} onClick={() => buy(top - lv)}><b>Max</b><span>{most ? `+${most} Lvl` : 'Lvl'}</span></button>
            </div>}
          </div>
          {(field || making > 0) && <div className="cp-card cp-box"><BoxRow item={making} slim /></div>}
          {field && <button className="cp-btn cp-turn" onClick={() => g.control(id, { flip: !c.flip })}><Sketch up={sideOf(k) < 0} flip={c.flip} /><b>Change Water Side</b><Sketch up={sideOf(k) < 0} flip={!c.flip} /></button>}
        </div>
      </div>}</div>
    </section>
    </div>
  );
}

/** What is still missing: the level, and the money. */
function Steps({ level, cost }: { level: number; cost: number }) {
  const s = useGame().s, lv = s.level >= level, paid = s.cash >= cost;
  return <div className="steps"><div><Icon name={lv ? 'check' : 'goldstar'} size={1.6} /><Bar value={s.level / level} color="#ffc22e" text={lv ? `Level ${level}` : `Level ${s.level}/${level}`} /></div>{cost > 0 && <div><Icon name={paid ? 'check' : 'coin'} size={1.6} /><Bar value={s.cash / cost} text={`${cash(Math.min(s.cash, cost))} / ${cash(cost)}`} /></div>}</div>;
}

/** A recipe that is not known yet. It can be bought here once everything it needs is there. */
function Locked({ id }: { id: number }) {
  const g = useGame(), s = g.s, m = calc.missing(s, id), cost = discoverCost(id), open = g.canDiscover(id), need = m.from[0];
  return (
    <button className={`later${open && s.cash >= cost ? ' can' : ''}`} disabled={!open} onClick={() => g.discover(id)}>
      <Icon name={`r${id}`} size={2.8} dim /><b>{recipe(id).name}</b>
      <small>{open ? <>{cash(cost)}<Icon name="coin" size={1} /></> : m.level ? <><Icon name="lock" size={1} />Lv. {recipeLevel(id)}</> : m.stations.length ? <><Icon name="lock" size={1} /><Machine id={m.stations[0]} size={1.6} /></> : m.region ? <><Icon name="map" size={1} />{REGIONS[recipe(id).region].name}</> : <><Icon name="lock" size={1} />{need ? <><Icon name={`r${need}`} size={1.3} />{short(s.sold[need])}/{short(ingredientNeed(id, need))}</> : null}</>}</small>
    </button>
  );
}

/** Small drawing of a field's water side: the one in use on the left of the button, the other one on the right. */
function Sketch({ up, flip }: { up: boolean; flip: boolean }) {
  return (
    <svg viewBox="0 0 64 44" className="cp-sketch" aria-hidden>
      <g transform={flip ? 'translate(64 0) scale(-1 1)' : undefined}>
        <g transform={up ? undefined : 'translate(0 44) scale(1 -1)'}><rect x="10" y="4" width="44" height="22" rx="4" className="green" /><path d="M46 42V24" className="water" /><path d="M32 26V38" className="belt" /></g>
      </g>
    </svg>
  );
}
