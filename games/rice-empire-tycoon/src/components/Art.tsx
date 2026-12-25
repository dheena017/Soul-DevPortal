import { icon } from '../art/icons';
import { el, type G } from '../art/kit';
import { ART } from '../art/stations';

const made = new Map<string, string>();
function picture(key: string, w: number, h: number, ax: number, ay: number, draw: (g: G) => void): string {
  let url = made.get(key);
  if (!url) {
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d')!; g.scale(2, 2); g.translate(ax, ay); draw(g);
    url = c.toDataURL(); made.set(key, url);
  }
  return url;
}
export const warmIcon = (name: string) => picture(name, 68, 68, 34, 34, (g) => icon(g, name));
export const warmMachine = (id: number) => picture(`st${id}`, 264, 220, 132, 160, (g) => { el(g, 0, 48, 104, 10, 'rgba(40,30,60,.2)', 0); ART[id].still(g); ART[id].move?.(g, 0.7, true); });
/** One of the drawn icons. Size is in rem. */
export function Icon({ name, size = 2, dim = false }: { name: string; size?: number; dim?: boolean }) {
  return <img className={dim ? 'art dim' : 'art'} style={{ width: `${size}rem`, height: `${size}rem` }} draggable={false} alt="" src={warmIcon(name)} />;
}
export function Machine({ id, size = 6, dim = false }: { id: number; size?: number; dim?: boolean }) {
  return <img className={dim ? 'art dim' : 'art'} style={{ width: `${size}rem`, height: `${size * 0.83}rem` }} draggable={false} alt="" src={warmMachine(id)} />;
}
