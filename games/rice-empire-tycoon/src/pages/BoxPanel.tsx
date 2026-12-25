import { Icon } from '../components/Art';
import { baseOf, itemName, kindNow, RECIPES } from '../data/recipes';
import { cash, short } from '../systems/format';
import * as calc from '../systems/stats';
import { useGame } from '../store';

/** The box of this level with what fits in it, just as it rides on the belt. */
export const Crate = ({ item, lv, slim = false }: { item: number; lv: number; slim?: boolean }) => <span className="crate"><Icon name={`k${lv}-${item}`} size={slim ? 5 : 6.6} /><b>x{short(2 ** lv)}</b></span>;
const Twice = () => <span className="twice" aria-hidden><svg viewBox="0 0 90 24"><path d="M3 8H60V1L87 12 60 23V16H3Z" /></svg><b>x2</b></span>;

/** One box and what it holds after the next upgrade. */
export function BoxRow({ item, slim = false }: { item: number; slim?: boolean }) {
  const g = useGame(), s = g.s, base = baseOf(item), lv = s.boxes[base], cost = calc.boxCost(s, item), top = lv >= calc.BOX_MAX, can = !top && s.cash >= cost;
  return (
    <div className={`box-row${slim ? ' slim' : ''}`} title={itemName(item)}>
      <Crate item={item} lv={lv} slim={slim} />
      <div>
        {!slim && <span className="box-name">{itemName(item)}</span>}
        <span className="box-lv">Lvl {lv + 1}{!top && <> <i>→</i> Lvl {lv + 2}</>}{g.best === 200 + base && <em>Best buy</em>}</span>
        <button className={`cp-btn${can ? '' : ' off'}`} aria-label={`Upgrade the ${itemName(item)} box`} disabled={top} onClick={() => g.upgradeBox(item)}><b>{top ? 'Max' : 'Upgrade'}</b>{!top && <span>{cash(cost)}<Icon name="coin" size={1.4} /></span>}</button>
        {!slim && !top && <Twice />}
      </div>
      <Crate item={item} lv={top ? lv : lv + 1} slim={slim} />
    </div>
  );
}

/** Boxes start with one piece in them. Every upgrade doubles that, for one item at a time. All kinds of the same rice or flour share a box, so there is one row for them. */
export function BoxPanel({ onClose }: { onClose: () => void }) {
  const g = useGame(), s = g.s;
  // What the factory makes now comes first, in belt order from raw rice on.
  const busy = [0, ...s.making.filter((r, id) => r > 0 && s.stations[id])], known = RECIPES.filter((r) => s.recipes[r.id] && !r.like).map((r) => kindNow(s.making, r.id));
  const list = [0, ...known.filter((r) => busy.includes(r)), ...known.filter((r) => !busy.includes(r))];
  return (
    <div className="shade cp-shade" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="cpanel boxes" role="dialog" aria-label="Upgrade Box Size">
        <header><div className="cp-name"><b>Upgrade Box Size</b></div><button className="cp-x" aria-label="Close" onClick={() => { g.emit({ type: 'tap' }); onClose(); }}>×</button></header>
        <div className="box-list">{list.map((id) => <BoxRow key={id} item={id} />)}</div>
      </section>
    </div>
  );
}
