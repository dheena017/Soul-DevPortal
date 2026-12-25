import { useEffect, useState } from 'react';
import { Icon } from '../components/Art';
import { Bar } from '../components/ui';
import { cash, full, short } from '../systems/format';
import { nextUnlock, xpNeed } from '../systems/stats';
import { useGame, type Panel } from '../store';
import { TitleCanvas } from './TitleCanvas';

export function TitlePage({ onPlay, open }: { onPlay: () => void; open: (p: Panel) => void }) {
  const g = useGame(), s = g.s;
  const [sure, setSure] = useState(false);
  const old = s.seconds > 5, next = nextUnlock(s);
  useEffect(() => {
    if (!sure) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setSure(false); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [sure]);
  return (
    <main className="title">
      <TitleCanvas />
      <header className="hud-top">
        <div className="player"><Icon name="grain" size={3} /><div><b>Farmer</b><em>Lv. {s.level}</em><Bar value={s.xp / xpNeed(s.level)} color="#ffc22e" text={`${short(s.xp)}/${short(xpNeed(s.level))}`} /></div></div>
        <div className="wallets"><span className="wallet"><Icon name="coin" size={2.6} />{full(s.cash)}</span><span className="wallet"><Icon name="gem" size={2.6} />{full(s.gems)}</span>{s.stars > 0 && <span className="wallet"><Icon name="star" size={2.6} />{full(s.stars)}</span>}</div>
        <div className="corner"><button className="sq red" aria-label="Daily gift" onClick={() => open('gift')}><Icon name="gift" size={2.4} />{g.giftReady && <i className="dot" />}</button><button className="sq" aria-label="Settings" onClick={() => open('settings')}><Icon name="gear" size={2.4} /></button></div>
      </header>
      <div className="title-mid">
        <h1 className="logo"><Icon name="crown" size={4.4} /><span className="l1">Rice</span><span className="l2">Empire</span><span className="l3">Tycoon</span><small>Grow • Process • Conquer</small></h1>
        <button className="big green" onClick={onPlay} autoFocus><Icon name="play" size={2.6} /><span>{old ? 'Continue' : 'Play'}{old && next && <small>Next: {next.name}</small>}</span></button>
        <div className="pair">
          <button className="big purple" onClick={() => open('rivals')}><Icon name="trophy" size={1.8} />Leaderboard</button>
          <button className="big orange" onClick={() => open('trophies')}><Icon name="goldstar" size={1.8} />Achievements</button>
        </div>
        {old && <button className="fresh" onClick={() => setSure(true)}><Icon name="field" size={1.7} />New Empire</button>}
      </div>
      {sure && <div className="shade" onPointerDown={(e) => { if (e.target === e.currentTarget) setSure(false); }}>
        <section className="card" role="dialog" aria-label="Start a new empire">
          <h2>Start again?</h2>
          <Icon name="field" size={6} />
          <p>Your Lv. {s.level} empire with {cash(s.cash)} will be erased for good.</p>
          <button className="big green" autoFocus onClick={() => setSure(false)}>Keep my empire</button>
          <button className="big red" onClick={() => { g.reset(); setSure(false); onPlay(); }}><Icon name="remove" size={2} />Erase and start new</button>
        </section>
      </div>}
    </main>
  );
}
