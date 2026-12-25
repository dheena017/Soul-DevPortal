import { useState } from 'react';
import { Icon, Machine } from '../components/Art';
import { Bar, Buy, Frame, Purse } from '../components/ui';
import { ACHIEVEMENTS } from '../data/goals';
import { discoverCost, ingredientNeed, itemName, masteryAt, masteryOf, RECIPES, recipe, TIER_NAMES } from '../data/recipes';
import { BRANCHES, TECH_MAX, techCost, techNow, techParent, TECHS } from '../data/research';
import { ORDER } from '../canvas/layout';
import { MAX_LEVEL, station } from '../data/stations';
import { addUp, UPGRADES } from '../data/upgrades';
import { FIELD_LEVEL, machineLevel, recipeLevel, upgradeLevel } from '../data/unlocks';
import { REGIONS, RIVALS, SHOP } from '../data/world';
import { cash, clock, full, short } from '../systems/format';
import * as calc from '../systems/stats';
import { useGame } from '../store';
import { PrestigeGuide } from './PrestigePanel';

type P = { onClose: () => void };
const Stars = ({ n, of = 5 }: { n: number; of?: number }) => <span className="stars">{Array.from({ length: of }, (_, i) => <Icon key={i} name="goldstar" size={0.95} dim={i >= n} />)}</span>;

export function UpgradesPanel({ onClose }: P) {
  const g = useGame(), s = g.s;
  return (
    <Frame title="Powerful Upgrades" look="bamboo" wide onClose={onClose} top={<><Purse icon="coin">{cash(s.cash)}</Purse><Purse icon="star">{full(s.stars)}</Purse></>}>
      <div className="grid cards">{UPGRADES.map((u) => {
        const lv = s.upgrades[u.id], cost = calc.powerCost(s, u.id), max = lv >= u.max, open = calc.upgradeOpen(s, u.id);
        return <article key={u.id} className="ucard" style={{ ['--tint' as string]: u.tint }}>
          <div className="uart"><Icon name={`u${u.id}`} size={4.3} /></div><b>{u.name}</b><small>{u.does}</small>
          <Bar value={lv / u.max} color={u.tint} text={`Lv. ${lv}/${u.max}`} />{lv > 0 && <em className="now">Now {addUp(u.does, lv)}</em>}
          {!open ? <span className="need"><Icon name="lock" size={1.3} />Lv. {upgradeLevel(u.id)} · {cash(cost)}</span> : max ? <span className="btn done">Max</span> : <Buy can={s.cash >= cost} onClick={() => g.buyUpgrade(u.id)}>{cash(cost)}</Buy>}
        </article>;
      })}</div>
    </Frame>
  );
}

export function ResearchPanel({ onClose }: P) {
  const g = useGame(), s = g.s;
  const [pick, setPick] = useState(() => TECHS.find((t) => g.techOpen(t.id) && s.techs[t.id] < TECH_MAX)?.id ?? 1);
  const t = TECHS[pick - 1], lv = s.techs[pick], cost = techCost(pick, lv), open = g.techOpen(pick);
  return (
    <Frame title="Research & Tech Tree" look="blue" wide onClose={onClose} top={<Purse icon="flask">{full(s.rp)} RP</Purse>}>
      <div className="tree">{BRANCHES.map((b, i) => (
        <section key={b.name} style={{ ['--c' as string]: b.color, ['--d' as string]: b.dark }}>
          <h3>{b.name}</h3>
          <div className="nodes">{TECHS.filter((x) => x.branch === i).map((x) => {
            const o = g.techOpen(x.id), l = s.techs[x.id];
            return <button key={x.id} className={`node${o ? '' : ' shut'}${pick === x.id ? ' on' : ''}${l >= TECH_MAX ? ' full' : ''}`} onClick={() => { g.emit({ type: 'tap' }); setPick(x.id); }}>
              <span><Icon name={`t${x.id}`} size={3.1} dim={!o} />{!o && <span className="key"><Icon name="lock" size={1.6} /></span>}{o && l < TECH_MAX && s.rp >= techCost(x.id, l) && <i className="dot" />}</span><b>{x.name}</b><em>{l}/{TECH_MAX}</em>
            </button>;
          })}</div>
        </section>))}
      </div>
      <div className="pickbar"><Icon name={`t${pick}`} size={4} /><div><b>{t.name}</b><p><mark>{t.per}</mark> {t.does}{lv > 0 && <em className="now">Now {techNow(pick, lv)}</em>}</p></div>
        {lv >= TECH_MAX ? <span className="btn done">Max</span> : open ? <Buy icon="flask" can={s.rp >= cost} onClick={() => g.research(pick)}>{full(cost)} RP</Buy> : <span className="need">Needs {TECHS[techParent(pick) - 1].name} Lv. 2</span>}
      </div>
    </Frame>
  );
}

/** Raw rice has a picture of its own. */
const Item = ({ id, size, dim = false }: { id: number; size: number; dim?: boolean }) => <Icon name={id ? `r${id}` : 'grain'} size={size} dim={dim} />;

export function RecipesPanel({ onClose }: P) {
  const g = useGame(), s = g.s;
  return (
    <Frame title="Recipe Book" wide onClose={onClose} top={<><Purse icon="book">{s.recipes.filter(Boolean).length}/{RECIPES.length}</Purse><Purse icon="coin">{cash(s.cash)}</Purse></>}>
      {[1, 2, 3, 4, 5].map((tier) => <section key={tier}><h3 className="tier">{TIER_NAMES[tier]}</h3><div className="grid cards">{RECIPES.filter((r) => r.tier === tier).map((r) => {
        const know = s.recipes[r.id], on = know && s.stations[r.maker] > 0 && s.making[r.maker] === r.id, price = discoverCost(r.id), m = calc.missing(s, r.id);
        const star = masteryOf(r.id, s.sold[r.id]);
        return <article key={r.id} className={`rcard${on ? ' on' : ''}${know ? '' : ' hid'}`}>
          <div className="uart"><Icon name={`r${r.id}`} size={4.2} dim={!know} />{!know && <span className="key"><Icon name="lock" size={1.7} /></span>}{g.craze?.recipe === r.id && <span className="hot"><Icon name="fire" size={1.5} />2x</span>}</div><b>{r.name}</b>
          <span className="chips" title={`${r.n} ${itemName(r.input)}, in the ${station(r.maker).name}`}>{r.n}×<Item id={r.input} size={2.1} dim={r.input > 0 && !s.recipes[r.input]} /><Icon name="next" size={1.3} /><Machine id={r.maker} size={2.7} /></span>
          {know ? <><em>{cash(calc.priceOf(s, r.id) * g.moodOf(r.id))}</em><Stars n={star} />{star < 5 && <Bar value={s.sold[r.id] / masteryAt(r.id, star)} color="#ffc22e" />}
            {on ? <span className="btn done">Making</span> : <button className="btn blue" onClick={() => g.setMaking(r.maker, r.id)}>Make it</button>}</>
            : <><em>{cash(calc.priceOf(s, r.id) * g.moodOf(r.id))}</em>
              {m.from.length > 0 && <span className="chips"><small>Make first</small>{m.from.map((f) => <span key={f} title={`Make ${ingredientNeed(r.id, f)} ${recipe(f).name}`}><Icon name={`r${f}`} size={1.7} dim /><small>{short(s.sold[f])}/{short(ingredientNeed(r.id, f))}</small></span>)}</span>}
              {m.level ? <span className="need"><Icon name="lock" size={1.3} />Lv. {recipeLevel(r.id)}{price > 0 && ` · ${cash(price)}`}</span> : m.stations.length ? <span className="need"><Icon name="lock" size={1.3} />Build the {station(m.stations[0]).name}</span> : m.region ? <span className="need"><Icon name="map" size={1.5} />Go to {REGIONS[r.region].name}</span> : g.canDiscover(r.id) ? <Buy can={s.cash >= discoverCost(r.id)} onClick={() => g.discover(r.id)}>{cash(discoverCost(r.id))}</Buy> : <span className="need"><Icon name="lock" size={1.3} />{cash(discoverCost(r.id))}</span>}</>}
        </article>;
      })}</div></section>)}
    </Frame>
  );
}

export function MachinesPanel({ onClose, onGo }: P & { onGo: (id: number) => void }) {
  const g = useGame(), s = g.s, best = g.best, f = g.flow();
  const beltCost = calc.beltCost(s);
  return (
    <Frame title="Machines" wide onClose={onClose} top={<Purse icon="coin">{cash(s.cash)}</Purse>}>
      <div className="grid cards mach">
        <article className={`mcard${best === 0 ? ' slow' : ''}`}><span className="pic"><Icon name="belt" size={5} /></span><b>Conveyor Belt</b><em>Lv. {s.belt}</em><small>{best === 0 ? 'Best buy' : `${short(calc.beltRate(s))}/s`}</small>{s.belt >= MAX_LEVEL ? <span className="btn done">Max</span> : <Buy can={s.cash >= beltCost} onClick={() => g.upgradeBelt()}>{cash(beltCost)}</Buy>}</article>
        <article className={`mcard${best === calc.HOUSE ? ' slow' : ''}`}><button className="pic" aria-label="Show the Rice House" onClick={() => onGo(calc.HOUSE)}><Icon name="house" size={5.4} /></button><b>Rice House</b><em>Lv. {s.house}</em><small>{best === calc.HOUSE ? 'Best buy' : `+${Math.round((calc.houseBonus(s) - 1) * 100)}% prices`}</small>{s.house >= calc.HOUSE_MAX ? <span className="btn done">Max</span> : <Buy can={s.cash >= calc.houseCost(s)} onClick={() => g.upgradeHouse()}>{cash(calc.houseCost(s))}</Buy>}</article>
        {s.plots.map((_, k) => { if (!calc.plotShown(s, k)) return null; const lv = calc.plotLevel(s, k), cost = calc.plotCost(s, k), open = calc.plotOpen(s, k); return <article key={`f${k}`} className={`mcard${best === 100 + k ? ' slow' : ''}`}>
          <button className="pic" aria-label={`Show field ${k + 1}`} onClick={() => onGo(100 + k)}><Icon name="field" size={5.4} /></button><b>Field {k + 1}</b><em>{lv ? `Lv. ${lv}` : 'New field'}</em><small>{best === 100 + k ? 'Best buy' : lv ? `${short(calc.plotRate(s, k))}/s` : k ? '+10% on all prices' : 'Starts the factory'}</small>
          {!open ? <span className="need"><Icon name="lock" size={1.3} />Lv. {FIELD_LEVEL[k]} · {cash(cost)}</span> : lv >= MAX_LEVEL ? <span className="btn done">Max</span> : <Buy can={s.cash >= cost} onClick={() => g.upgradePlot(k)}>{lv ? cash(cost) : cost ? `Unlock ${cash(cost)}` : 'Unlock'}</Buy>}</article>; })}
        {ORDER.filter((id) => id > 1 && calc.machineShown(s, id)).map(station).map((d) => { const lv = s.stations[d.id], cost = lv ? calc.levelCost(s, d.id) : calc.buildCost(s, d.id); return <article key={d.id} className={`mcard${best === d.id ? ' slow' : ''}`}>
          <button className="pic" aria-label={`Show ${d.name}`} onClick={() => onGo(d.id)}><Machine id={d.id} size={6.6} /></button><b>{d.name}</b><em>{lv ? `Lv. ${lv}` : 'New machine'}</em><small>{!lv ? d.does : best === d.id ? 'Best buy' : f.missed[d.id] > 0.05 * f.units ? 'Too slow' : calc.effectOf(s, d.id) || `${short(calc.rateOf(s, d.id))}/s`}</small>
          {!calc.machineOpen(s, d.id) ? <span className="need"><Icon name="lock" size={1.3} />Lv. {machineLevel(d.id)} · {cash(cost)}</span> : lv >= MAX_LEVEL ? <span className="btn done">Max</span> : <Buy can={s.cash >= cost} onClick={() => (lv ? g.upgradeStation(d.id) : g.build(d.id))}>{lv ? cash(cost) : `Build ${cash(cost)}`}</Buy>}</article>; })}
      </div>
    </Frame>
  );
}

export function RivalsPanel({ onClose, onPrestige }: P & { onPrestige: () => void }) {
  const g = useGame(), s = g.s; const [tab, setTab] = useState<'value' | 'recipes' | 'prestige'>('value');
  const h = s.seconds / 3600;
  const rows = [...RIVALS.map((r) => ({ name: r.name, face: r.face, value: r.value * (1 + r.grow * h), recipes: Math.min(RECIPES.length, r.recipes + Math.floor(h * r.grow * 2)), prestige: r.prestige + Math.floor(h * r.grow), me: false })), { name: 'You', face: 0, value: s.totalEarned, recipes: s.recipes.filter(Boolean).length, prestige: s.prestiges, me: true }].sort((a, b) => b[tab] - a[tab] || Number(b.me) - Number(a.me));
  return (
    <Frame title="Leaderboard" look="blue" onClose={onClose}>
      <div className="tabs">{([['value', 'coin', 'Empire'], ['recipes', 'book', 'Recipes'], ['prestige', 'star', 'Prestige']] as const).map(([k, i, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Icon name={i} size={1.6} />{n}</button>)}</div>
      {tab === 'prestige' && <button className="about" onClick={onPrestige}><PrestigeGuide /><span className="btn purple">See Prestige</span></button>}
      <ol className="ranks">{rows.map((r, i) => <li key={r.name} className={r.me ? 'me' : ''}><i className={`p${i + 1}`}>{i + 1}</i><Icon name={`f${r.face}`} size={2.9} /><b>{r.name}</b><em>{tab === 'value' ? cash(r.value) : tab === 'recipes' ? `${r.recipes}/${RECIPES.length}` : `${r.prestige} ${r.prestige === 1 ? 'time' : 'times'}`}</em></li>)}</ol>
      <p className="note">Rivals are played by the computer.</p>
    </Frame>
  );
}

export function TrophiesPanel({ onClose }: P) {
  const g = useGame(), s = g.s;
  return (
    <Frame title="Achievements" wide onClose={onClose} top={<Purse icon="gem">{full(s.gems)}</Purse>}>
      <div className="grid cards">{ACHIEVEMENTS.map((a, i) => { const n = a.has(s), got = s.claimed.includes(i), ready = !got && n >= a.need; return <article key={a.name} className={`tcard${got ? ' got' : ready ? ' ready' : ''}`}><div className="uart"><Icon name={a.icon} size={4} dim={!got && !ready} />{got && <span className="key"><Icon name="check" size={1.9} /></span>}</div><b>{a.name}</b><small>{a.text}</small>{got ? <span className="btn done">Done</span> : ready ? <Buy can icon="gem" onClick={() => g.claimTrophy(i)}>+{a.gems}</Buy> : <Bar value={n / a.need} color="#ffc22e" text={`${short(n)}/${short(a.need)}`} />}</article>; })}</div>
    </Frame>
  );
}

export function ShopPanel({ onClose }: P) {
  const g = useGame(), s = g.s; const art = { overdrive: 'u8', gold: 'u6', warp: 'warp', rp: 'lab', slot: 'arm' } as const;
  return (
    <Frame title="Gem Shop" onClose={onClose} top={<Purse icon="gem">{full(s.gems)}</Purse>}>
      <div className="grid cards three">{SHOP.map((i) => { const own = i.id === 'slot' && s.extraSlot, idle = i.id === 'overdrive' && (g.overdrive > 0 || !s.odWait); return <article key={i.id} className="ucard" style={{ ['--tint' as string]: '#5fb4ea' }}><div className="uart"><Icon name={art[i.id]} size={4.8} /></div><b>{i.name}</b><small>{i.id === 'warp' ? `30 minutes of income: +${cash(g.flow().cash * 1800)}` : i.does}</small>{own ? <span className="btn done">Yours</span> : idle ? <span className="btn done">Ready now</span> : <Buy can={s.gems >= i.gems} icon="gem" onClick={() => g.buyShop(i.id)}>{i.gems}</Buy>}</article>; })}</div>
      <p className="note">Gems come from levels, food critics, gifts and trophies.</p>
    </Frame>
  );
}

export function GiftPanel({ onClose }: P) {
  const g = useGame(); const [got, setGot] = useState<{ gems: number; cash: number } | null>(null);
  const next = g.giftNo;
  return (
    <Frame title="Daily Gift" onClose={onClose}>
      <div className="days">{[3, 4, 5, 6, 8, 10, 25].map((n, i) => <div key={i} className={`${i + 1 < next || (i + 1 === next && !g.giftReady) ? 'got' : ''}${i + 1 === next && g.giftReady ? ' now' : ''}`}><small>Day {i + 1}</small><Icon name={['gem', 'gem', 'gems2', 'gems2', 'gems3', 'gems5', 'chest'][i]} size={3.7} /><b>{n}</b></div>)}</div>
      <div className="center">{got ? <p className="won"><Icon name="gem" size={2.4} />+{got.gems}<Icon name="cash" size={2.4} />+{cash(got.cash)}</p> : g.giftReady ? <button className="big green" onClick={() => setGot(g.claimGift())}><Icon name="gift" size={2.4} />Open</button> : <span className="need">Come back tomorrow</span>}</div>
      <p className="note">Every gift has cash in it too. After a missed day it starts again at Day 1.</p>
    </Frame>
  );
}

export function SettingsPanel({ onClose, onHome }: P & { onHome?: () => void }) {
  const g = useGame(), s = g.s;
  const rows: [string, string, string][] = [['coin', 'Earned in total', cash(s.totalEarned)], ['trophy', 'Best run', cash(s.bestRun)], ['bag', 'Products made', short(s.sold.reduce((a, b) => a + b, 0))], ['grain', 'Golden boxes', full(s.golds)], ['host', 'Guests served', full(s.served)], ['wrench', 'Machines fixed', full(s.fixes)], ['clock', 'Time played', clock(s.seconds)]];
  return (
    <Frame title="Settings" onClose={onClose}>
      <div className="settings">
        <label><span><Icon name={s.muted || !s.volume ? 'mute' : 'sound'} size={2.2} />Sound</span><input type="range" min={0} max={1} step={0.05} value={s.muted ? 0 : s.volume} onChange={(e) => g.set({ volume: Number(e.target.value), muted: Number(e.target.value) === 0 })} /></label>
        <dl>{rows.map(([i, a, b]) => <div key={a}><dt><Icon name={i} size={1.8} />{a}</dt><dd>{b}</dd></div>)}</dl>
        <p className="keys"><kbd>←</kbd><kbd>→</kbd> move <kbd>Space</kbd> overdrive <kbd>B</kbd> upgrades <kbd>R</kbd> research <kbd>M</kbd> recipes <kbd>N</kbd> machines <kbd>P</kbd> pause <kbd>Esc</kbd> close</p>
        {g.saveBlocked && <p className="need">This browser is blocking saves. Progress will be lost when you close the tab.</p>}
        {onHome && <button className="big blue" onClick={onHome}><Icon name="home" size={2} />Title screen</button>}
      </div>
    </Frame>
  );
}
