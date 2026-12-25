import { Icon } from '../components/Art';
import { Frame } from '../components/ui';
import { itemName, MENU } from '../data/recipes';
import { useGame } from '../store';

/** The menu of the Rice House: everything it buys, with its name and what one of it pays right now. */
export function MenuPanel({ onClose }: { onClose: () => void }) {
  const g = useGame(), s = g.s;
  return (
    <Frame title="Menu" wide onClose={onClose}>
      {MENU.map((board) => <section key={board.name}><h3 className="tier">{board.name}</h3><div className="menu-grid">{board.items.map((id) => { const have = !id || s.recipes[id]; return (
        <article key={id} className={have ? '' : 'later'}>
          <span><Icon name={id ? `r${id}` : 'grain'} size={3.6} dim={!have} /><small>x1</small></span>
          <b>{itemName(id)}</b><em>{g.priceNow(id)}<Icon name="coin" size={1.3} /></em>
          {!have && <i><Icon name="lock" size={1.3} /></i>}
        </article>); })}</div></section>)}
    </Frame>
  );
}
