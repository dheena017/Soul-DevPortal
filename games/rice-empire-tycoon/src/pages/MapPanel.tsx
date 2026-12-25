import { Icon } from '../components/Art';
import { Frame } from '../components/ui';
import { box, ear, el, INK, ink, path, rr, sprite, star, type G } from '../art/kit';
import { balloon, dome, palm, person, pine, sails, tractorShed, tree, windmill, siloTall } from '../art/props';
import { REGIONS } from '../data/world';
import { cash } from '../systems/format';
import { useGame } from '../store';

/** The five lands, 1200 by 640. */
function paint(g: G): void {
  const sea = g.createLinearGradient(0, 0, 1200, 640); sea.addColorStop(0, '#5fc3f0'); sea.addColorStop(0.6, '#2f9fe0'); sea.addColorStop(1, '#2587cc'); g.fillStyle = sea; g.fillRect(0, 0, 1200, 640);
  const sky = g.createRadialGradient(1090, 90, 60, 1090, 90, 330); sky.addColorStop(0, '#2c1c66'); sky.addColorStop(0.7, 'rgba(70,50,150,.8)'); sky.addColorStop(1, 'rgba(70,60,170,0)'); g.fillStyle = sky; g.fillRect(700, 0, 500, 440);
  for (let i = 0; i < 26; i++) { const x = 880 + ((i * 73) % 310), y = 10 + ((i * 47) % 250); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1 + (i % 3), 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; for (let i = 0; i < 34; i++) { const x = (i * 211) % 1180, y = 40 + ((i * 97) % 590); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y - 7, x + 18, y); g.quadraticCurveTo(x + 27, y + 7, x + 36, y); g.stroke(); }
  const land = (d: string, side: string, top: string) => { g.save(); g.translate(0, 20); path(g, d, side, 4); g.restore(); path(g, d, top, 4); };
  const put = (x: number, y: number, k: number, f: () => void) => { g.save(); g.translate(x, y); g.scale(k, k); f(); g.restore(); };
  land('M20 440Q30 370 150 376Q290 360 350 440Q392 520 300 570Q190 622 80 584Q8 540 20 440Z', '#a4703c', '#86d653');
  for (const [x, y, w] of [[110, 452, 62], [215, 440, 66], [140, 512, 72], [262, 506, 60]]) { el(g, x, y, w, 25, '#a88a4e', 2.5); el(g, x, y - 3, w - 8, 19, '#6fcbe8', 1.5); for (let i = -3; i < 4; i++) put(x + i * w * 0.22, y + 6, 0.5, () => ear(g, 0, 0, 34, 0.2, '#a9e04a', 1)); }
  put(70, 420, 0.62, () => tractorShed(g)); put(320, 470, 0.7, () => tree(g)); put(44, 512, 0.7, () => tree(g)); put(306, 548, 0.75, () => person(g, 0, 1, 'straw'));
  land('M280 268Q290 170 420 168Q560 130 640 210Q700 270 620 330Q520 392 410 372Q270 352 280 268Z', '#a56a2c', '#f2c653');
  for (const [x, y] of [[400, 290], [500, 318], [560, 250]]) { rr(g, x - 44, y - 22, 88, 40, 8, '#e0a52e', 2.5); for (let i = -3; i < 4; i++) put(x + i * 12, y + 14, 0.55, () => ear(g, 0, 0, 48, 0.4, '#ffd84a', 1)); }
  put(352, 268, 0.72, () => windmill(g)); put(352, 186, 0.62, () => sails(g, 0.5)); put(600, 300, 0.62, () => tractorShed(g)); put(655, 290, 0.5, () => siloTall(g, 110)); for (const [x, y, c] of [[310, 320, '#f08a2c'], [455, 210, '#e8573a'], [530, 200, '#f5b53a']] as const) put(x, y, 0.66, () => tree(g, c));
  land('M640 156Q670 70 780 84Q900 84 896 180Q900 262 800 280Q690 292 652 236Z', '#8fa9c6', '#f4f9ff');
  for (const [x, y, s] of [[720, 156, 66], [790, 146, 84], [850, 168, 54]]) { path(g, `M${x - s} ${y + 36}L${x} ${y - s}L${x + s} ${y + 36}Z`, '#8ea6c4'); path(g, `M${x - s * 0.36} ${y - s * 0.42}L${x} ${y - s}L${x + s * 0.36} ${y - s * 0.42}L${x + s * 0.12} ${y - s * 0.24}L${x - s * 0.1} ${y - s * 0.4}Z`, '#fff', 2); } for (const [x, y] of [[684, 238], [716, 252], [862, 240], [828, 258]]) put(x, y, 0.6, () => pine(g, true)); put(770, 248, 0.7, () => { box(g, 0, 0, 70, 34, 4, '#a4682f'); path(g, 'M-46-30 0-64 46-30Z', '#fff'); });
  land('M610 500Q620 420 740 424Q880 404 910 490Q920 570 800 592Q640 606 610 500Z', '#c89a54', '#ffe5a4'); path(g, 'M650 496Q670 440 750 446Q860 436 874 496Q866 552 770 560Q664 562 650 496Z', '#86d653', 2.5); path(g, 'M724 494 768 418H792L832 494Z', '#9a6a44'); path(g, 'M764 424Q780 436 796 424L792 414H768Z', '#ff7a3c', 2); for (const [x, y] of [[664, 520], [700, 548], [856, 528], [880, 486], [650, 470]]) put(x, y, 0.72, () => palm(g)); put(766, 548, 0.62, () => { box(g, 0, 0, 100, 44, 6, '#fff1d8'); path(g, 'M-60-40-40-72H40L60-40Z', '#e8573a'); });
  land('M940 268Q960 214 1060 214T1180 268Q1170 330 1060 336T940 268Z', '#4b3b94', '#a99be8'); put(1010, 284, 1, () => dome(g)); put(1090, 272, 1.45, () => dome(g)); put(1140, 304, 0.8, () => dome(g)); put(976, 262, 1, () => { path(g, 'M0-62Q18-40 11 0H-11Q-18-40 0-62Z', '#eef2fa'); path(g, 'M0-62Q8-52 10-42H-10Q-8-52 0-62Z', '#e0402f', 2); path(g, 'M-11-14-20 4H20L11-14Z', '#e0402f', 2.5); el(g, 0, -27, 5, 5, '#6fc8f2', 2); });
  // Golden route
  g.beginPath(); g.moveTo(230, 470); g.bezierCurveTo(400, 470, 330, 380, 450, 262); g.bezierCurveTo(560, 220, 640, 270, 780, 226); g.bezierCurveTo(930, 330, 720, 380, 766, 482); g.bezierCurveTo(860, 600, 1010, 440, 1060, 300); g.setLineDash([16, 13]); ink(g, 11); ink(g, 6, '#ffe15a'); g.setLineDash([]);
  put(560, 120, 0.6, () => balloon(g)); star(g, 1160, 60, 10, '#ffe15a', 2); for (const [x, y, k] of [[60, 70, 1], [180, 40, 0.7], [470, 600, 1], [1130, 600, 1.1], [560, 40, 0.5]]) put(x, y, k, () => { g.fillStyle = '#fff'; for (const [a, b, r] of [[-34, 4, 18], [-8, -8, 26], [24, 0, 20]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); } g.fillRect(-36, 4, 62, 17); });
  void INK;
}
const SPOT = [[16, 86], [38, 58], [64, 46], [63, 86], [88, 58]];

export function MapPanel({ onClose }: { onClose: () => void }) {
  const g = useGame(), s = g.s;
  return (
    <Frame title="World Map" look="blue map" wide onClose={onClose}>
      <div className="world"><img alt="" draggable={false} src={mapUrl()} />
        {REGIONS.map((r, i) => {
          const here = s.region === i, been = i <= s.regionTop, next = i === s.regionTop + 1, ready = next && s.level >= r.level;
          return <div key={r.name} className={`place${here ? ' here' : been ? ' been' : ''}`} style={{ left: `${SPOT[i][0]}%`, top: `${SPOT[i][1]}%` }}>
            <span className="lv">Lv. {r.level}{!been && !ready && ` · ${cash(r.fee)}`}</span><b><Icon name={here ? 'home' : been ? 'check' : ready ? 'rocket' : 'lock'} size={1.7} />{r.name}</b><small>{r.profit}x sales. {r.perk}</small>
            {!here && been && <button className="btn blue" onClick={() => g.travel(i)}>Go</button>}
            {ready && <button className={`btn green${s.cash >= r.fee ? '' : ' off'}`} onClick={() => g.travel(i)}><Icon name="cash" size={1.4} />{cash(r.fee)}</button>}
          </div>;
        })}
      </div>
    </Frame>
  );
}
let url = '';
const mapUrl = () => (url ||= sprite('map', 1200, 640, 0, 0, 1.25, paint).toDataURL());
