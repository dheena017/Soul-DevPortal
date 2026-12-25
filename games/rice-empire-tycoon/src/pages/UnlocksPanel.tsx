import { useEffect, useRef } from 'react';
import { Icon } from '../components/Art';
import { Bar, Frame, Purse } from '../components/ui';
import { discoverCost } from '../data/recipes';
import { FEATURES, UNLOCKS, type Unlock } from '../data/unlocks';
import { REGIONS } from '../data/world';
import { cash } from '../systems/format';
import * as calc from '../systems/stats';
import { useGame, type Panel } from '../store';

const KIND = { machine: 'Machine', field: 'Field', recipe: 'Recipe', seed: 'Rice kind', feature: 'New button', land: 'New land' } as const;

/** Everything that can be opened, level by level, so there is always something to aim for. */
export function UnlocksPanel({ onClose, onGo, open }: { onClose: () => void; onGo: (id: number) => void; open: (p: Panel) => void }) {
  const g = useGame(), s = g.s, here = useRef<HTMLElement>(null);
  const got = (u: Unlock) => (u.kind === 'machine' ? s.stations[u.id] > 0 : u.kind === 'field' ? calc.plotLevel(s, u.id) > 0 : u.kind === 'recipe' ? s.recipes[u.id] : u.kind === 'land' ? s.regionTop >= u.id : s.level >= u.level);
  const cost = (u: Unlock) => (u.kind === 'machine' ? calc.buildCost(s, u.id) : u.kind === 'field' ? calc.plotCost(s, u.id) : u.kind === 'recipe' ? discoverCost(u.id) : u.kind === 'land' ? REGIONS[u.id].fee : 0);
  const pic = (u: Unlock) => (u.kind === 'machine' ? `m${u.id}` : u.kind === 'recipe' ? `r${u.id}` : u.kind === 'feature' ? FEATURES[u.id].icon : u.kind === 'land' ? 'map' : u.kind === 'field' ? 'field' : 'grain');
  const go = (u: Unlock) => { if (u.kind === 'machine') onGo(u.id); else if (u.kind === 'field') onGo(100 + u.id); else if (u.kind === 'recipe') open('recipes'); else if (u.kind === 'land') open('map'); };
  const levels = [...new Set(UNLOCKS.map((u) => u.level))], now = levels.find((l) => UNLOCKS.some((u) => u.level === l && !got(u)));
  // Opens at the first thing that is still missing.
  useEffect(() => { const el = here.current, box = el?.closest('.frame-body'); if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8; }, []);
  return (
    <Frame title="Unlocks" wide onClose={onClose} top={<><Purse icon="goldstar">Lv. {s.level}</Purse><Purse icon="lock">{UNLOCKS.filter(got).length}/{UNLOCKS.length}</Purse></>}>
      <div className="road">{levels.map((l) => { const reached = s.level >= l; return (
        <section key={l} ref={l === now ? here : undefined} className={reached ? 'on' : ''}>
          <h3><b>Lv. {l}</b></h3>
          <div>{UNLOCKS.filter((u) => u.level === l).map((u) => { const done = got(u), c = cost(u), wait = !done && ((u.kind === 'field' && !calc.plotShown(s, u.id)) || (u.kind === 'machine' && !calc.machineShown(s, u.id))); return (
            <button key={`${u.kind}${u.id}`} className={done ? 'got' : reached && c <= s.cash && !wait ? 'can' : ''} disabled={u.kind === 'seed' || u.kind === 'feature' || wait} onClick={() => go(u)}>
              <Icon name={pic(u)} size={3.4} /><span><b>{u.name}</b><small>{KIND[u.kind]}</small></span>
              <em>{done ? <Icon name="check" size={1.8} /> : <>{!reached && <Icon name="lock" size={1.3} />}{c ? cash(c) : reached ? '' : 'Free'}</>}</em>
            </button>); })}</div>
          {l === now && !reached && <Bar value={s.level / l} color="#ffc22e" text={`Level ${s.level}/${l}`} />}
        </section>); })}</div>
    </Frame>
  );
}
