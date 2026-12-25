import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './components/Art';
import { sound } from './engine/sound';
import { cash, clock, short } from './systems/format';
import { portal } from './systems/PortalAdapter';
import { offlineCap, offlineShare } from './systems/stats';
import { game, useGame, type Panel } from './store';
import { FactoryPage } from './pages/FactoryPage';
import { MapPanel } from './pages/MapPanel';
import { BoxPanel } from './pages/BoxPanel';
import { UnlocksPanel } from './pages/UnlocksPanel';
import { FEATURES } from './data/unlocks';
import { MenuPanel } from './pages/MenuPanel';
import { PrestigePanel } from './pages/PrestigePanel';
import { GiftPanel, MachinesPanel, RecipesPanel, ResearchPanel, RivalsPanel, SettingsPanel, ShopPanel, TrophiesPanel, UpgradesPanel } from './pages/panels';
import { TitlePage } from './pages/TitlePage';

interface Toast { id: number; text: string; icon: string }
interface Party { title: string; text: string; icon: string }

export function App() {
  const g = useGame();
  const [page, setPage] = useState<'title' | 'play'>('title');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [paused, setPaused] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [party, setParty] = useState<Party[]>([]);
  const n = useRef(0);
  // Some windows open later. Until then their button says at which level. Prestige can always be looked at: it shows its own goals.
  const open = useCallback((p: Panel | 'decor') => {
    const f = FEATURES.find((x) => x.id === p);
    if (f && p !== 'prestige' && game.s.level < f.level) { game.emit({ type: 'error' }); game.emit({ type: 'toast', text: `${f.name} open${f.name.endsWith('s') ? '' : 's'} at Lv. ${f.level}`, icon: 'lock' }); } else if (p !== 'decor') setPanel(p);
  }, []);
  const close = useCallback(() => setPanel(null), []);

  useEffect(() => game.on((e) => {
    sound.hear(e);
    if (e.type === 'toast') { const id = ++n.current; setToasts((t) => [...t.filter((x) => x.text !== e.text && !['Lv.', 'Level', 'You need'].some((w) => x.text.startsWith(w) && e.text.startsWith(w))).slice(-2), { id, text: e.text, icon: e.icon ?? 'goldstar' }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800); }
    if (e.type === 'celebrate') { portal.happyMoment(); setParty((p) => [...p, e].slice(-4)); }
  }), []);
  useEffect(() => { sound.setLevel(g.s.volume, g.s.muted); }, [g.s.volume, g.s.muted]);
  useEffect(() => { if (game.hadSave) game.settleOffline(); portal.loadingFinished(); }, []);
  const [replaced, setReplaced] = useState(false);
  // Two open tabs would overwrite each other's save, so the newest tab takes over.
  useEffect(() => {
    const TAB = 'rice-empire-tycoon.tab';
    const other = (e: StorageEvent) => { if (e.key === TAB && e.newValue) { game.replaced = true; setPaused(true); setReplaced(true); } };
    window.addEventListener('storage', other);
    try { localStorage.setItem(TAB, `${Date.now()}-${Math.random()}`); } catch { /* storage is blocked, so there is no shared save */ }
    return () => window.removeEventListener('storage', other);
  }, []);
  const running = page === 'play' && !paused;
  useEffect(() => { sound.music = running; if (running) portal.gameplayStart(); else portal.gameplayStop(); }, [running]);

  useEffect(() => {
    const wake = () => sound.unlock();
    let hid = 0;
    const vis = () => {
      sound.sleep(document.hidden);
      if (document.hidden) { hid = Date.now(); game.persist(); }
      // A hidden tab stops drawing, so its time is paid like time away.
      else if (hid) { game.s.lastSeen = hid; hid = 0; if (page === 'play' && !paused) game.settleOffline(); else game.s.lastSeen = Date.now(); }
    };
    const bye = () => { game.takeOffline(); game.persist(); };
    const key = (e: KeyboardEvent) => {
      if (game.replaced || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLInputElement)) return;
      if (e.key === 'Escape') { if (party.length) setParty((p) => p.slice(1)); else if (page === 'play' && game.offline) game.takeOffline(); else if (panel) setPanel(null); else if (page === 'play') setPaused((p) => !p); return; }
      // Nothing opens or starts underneath a pop-up.
      if (page !== 'play' || party.length || game.offline) return;
      const k = e.key.toLowerCase();
      const panels: Record<string, Panel> = { b: 'upgrades', r: 'research', m: 'recipes', n: 'machines' };
      if (k === 'p') setPaused((p) => !p); else if (paused) return;
      else if (k === ' ') { if (document.querySelector('.shade')) return; e.preventDefault(); game.startOverdrive(); } else if (panels[k]) { if (panel === panels[k]) setPanel(null); else open(panels[k]); }
    };
    window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake); window.addEventListener('keydown', key); window.addEventListener('pagehide', bye); document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); window.removeEventListener('keydown', key); window.removeEventListener('pagehide', bye); document.removeEventListener('visibilitychange', vis); };
  }, [panel, page, paused, party, open]);

  const top = party[0];
  return (
    <div className="app" onContextMenu={(e) => e.preventDefault()}>
      {page === 'title' ? <TitlePage onPlay={() => { game.emit({ type: 'tap' }); setPaused(false); setPage('play'); }} open={open} /> : <FactoryPage open={open} paused={paused} onPause={() => setPaused(true)} />}
      {panel === 'upgrades' && <UpgradesPanel onClose={close} />}
      {panel === 'research' && <ResearchPanel onClose={close} />}
      {panel === 'boxes' && <BoxPanel onClose={close} />}
      {panel === 'unlocks' && <UnlocksPanel onClose={close} onGo={(id) => { close(); window.dispatchEvent(new CustomEvent('rice-show', { detail: id })); }} open={open} />}
      {panel === 'menu' && <MenuPanel onClose={close} />}
      {panel === 'recipes' && <RecipesPanel onClose={close} />}
      {panel === 'machines' && <MachinesPanel onClose={close} onGo={(id) => { close(); window.dispatchEvent(new CustomEvent('rice-show', { detail: id })); }} />}
      {panel === 'map' && <MapPanel onClose={close} />}
      {panel === 'prestige' && <PrestigePanel onClose={close} />}
      {panel === 'rivals' && <RivalsPanel onClose={close} onPrestige={() => open('prestige')} />}
      {panel === 'trophies' && <TrophiesPanel onClose={close} />}
      {panel === 'shop' && <ShopPanel onClose={close} />}
      {panel === 'gift' && <GiftPanel onClose={close} />}
      {panel === 'settings' && <SettingsPanel onClose={close} onHome={page === 'play' ? () => { close(); game.persist(); setPage('title'); } : undefined} />}

      {paused && !replaced && page === 'play' && !panel && <div className="shade"><div className="card"><h2>Paused</h2><button className="big green" autoFocus onClick={() => setPaused(false)}><Icon name="play" size={2.4} />Resume</button><button className="big blue" onClick={() => { game.persist(); setPaused(false); setPage('title'); }}><Icon name="home" size={2} />Title screen</button></div></div>}
      {page === 'play' && g.offline && <div className="shade"><div className="card"><h2>Welcome back!</h2><Icon name="u4" size={8} /><p>Away for {clock(g.offline.secs)}</p><strong>{cash(g.offline.cash)}</strong><p>+{short(Math.max(0.1, g.offline.xp))} XP</p><small>Away: {Math.round(offlineShare(g.s) * 100)}% of your income, for up to {clock(offlineCap(g.s))}. Playing earns much more!</small><button className="big green" autoFocus onClick={() => game.takeOffline()}><Icon name="cash" size={2.4} />Collect</button></div></div>}
      {top && !(page === 'play' && g.offline) && <div className="shade party" onClick={() => setParty((p) => p.slice(1))}><div className="card" key={top.title}><div className="rays" /><Icon name={top.icon} size={9} /><h2>{top.title}</h2><p>{top.text}</p><button className="big green" autoFocus>Great!</button></div></div>}
      {replaced && <div className="shade" style={{ zIndex: 9 }}><div className="card"><h2>Open in another tab</h2><button className="big green" autoFocus onClick={() => location.reload()}><Icon name="play" size={2.4} />Play here</button></div></div>}
      <div className={`toasts${panel ? ' low' : ''}`} aria-live="polite">{toasts.map((t) => <div key={t.id}><Icon name={t.icon} size={2} />{t.text}</div>)}</div>
    </div>
  );
}
