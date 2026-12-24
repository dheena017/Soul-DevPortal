import { useMemo, useState } from 'react';
import { CAMPAIGN_WAVES, DIFFS, META, type DiffId } from './game/data';
import { Game } from './game/engine';
import { clearRun, loadMeta, loadRun, saveMeta, saveRun, type MetaSave } from './game/save';
import { sfx, unlockAudio } from './game/audio';
import GameScreen, { HelpModal } from './ui/GameScreen';
import MenuScene from './ui/MenuScene';

type Screen = 'title' | 'diff' | 'shop' | 'game';
interface EndInfo { victory: boolean; crowns: number; wave: number; kills: number; gold: number; endless: boolean }

export default function App() {
  const [meta, setMeta] = useState<MetaSave>(() => loadMeta());
  const [screen, setScreen] = useState<Screen>('title');
  const [game, setGame] = useState<Game | null>(null);
  const [end, setEnd] = useState<EndInfo | null>(null);
  const [help, setHelp] = useState(false);
  const [hasRun, setHasRun] = useState(() => loadRun() !== null);

  const updateMeta = (m: MetaSave) => { setMeta(m); saveMeta(m); };

  const launch = (g: Game) => {
    g.onCheckpoint = (s) => { saveRun(s); setHasRun(true); };
    setGame(g);
    setEnd(null);
    setScreen('game');
  };

  const newRun = (diff: DiffId) => {
    unlockAudio();
    sfx('build');
    clearRun();
    const m = { ...meta, runs: meta.runs + 1 };
    updateMeta(m);
    const g = new Game(diff, m);
    launch(g);
  };

  const continueRun = () => {
    unlockAudio();
    const snap = loadRun();
    if (!snap) { setHasRun(false); return; }
    launch(new Game(snap.diff, meta, snap));
  };

  const onEndRun = (victory: boolean) => {
    if (!game) return;
    const total = game.crownsEarned(victory);
    const crowns = Math.max(0, total - game.crownsPaid);
    game.crownsPaid = total;
    const reached = victory ? game.wave : game.wave - 1;
    const m: MetaSave = {
      ...meta,
      crowns: meta.crowns + crowns,
      totalKills: meta.totalKills + game.kills,
      best: { ...meta.best, [game.diff]: Math.max(meta.best[game.diff] ?? 0, reached) },
      wins: victory && !game.endless ? { ...meta.wins, [game.diff]: (meta.wins[game.diff] ?? 0) + 1 } : meta.wins,
    };
    updateMeta(m);
    game.meta = m;
    if (!victory) { clearRun(); setHasRun(false); }
    setEnd({ victory, crowns, wave: reached, kills: game.kills, gold: Math.floor(game.goldEarned), endless: game.endless });
  };

  const quit = () => {
    if (game && game.state !== 'over') {
      if (game.state === 'wave') {
        // mid-wave progress is lost; the last checkpoint stays
      } else if (game.state === 'build' || game.state === 'perk') {
        if (game.state === 'build') saveRun(game.snapshot());
      }
    }
    setGame(null);
    setEnd(null);
    setHasRun(loadRun() !== null);
    setScreen('title');
  };

  return (
    <div className="app">
      {screen === 'game' && game && <GameScreen key={game.seed + ':' + game.diff} game={game} onQuit={quit} onEndRun={onEndRun} />}
      {screen !== 'game' && <MenuScene />}
      {screen === 'title' && (
        <Title meta={meta} hasRun={hasRun} onPlay={() => { unlockAudio(); sfx('click'); setScreen('diff'); }} onContinue={continueRun} onShop={() => { unlockAudio(); sfx('click'); setScreen('shop'); }} onHelp={() => setHelp(true)} />
      )}
      {screen === 'diff' && <DiffPick meta={meta} hasRun={hasRun} onPick={newRun} onBack={() => setScreen('title')} />}
      {screen === 'shop' && <Shop meta={meta} onBuy={updateMeta} onBack={() => setScreen('title')} />}
      {help && <HelpModal onClose={() => setHelp(false)} />}
      {end && game && (
        <div className="modal-back">
          <div className={`modal end ${end.victory ? 'win' : 'lose'}`}>
            <div className="end-icon">{end.victory ? '👑' : '💀'}</div>
            <h2>{end.victory ? 'Victory!' : 'The Keep has fallen'}</h2>
            <p className="dim">{end.victory ? `You held the tower through all ${CAMPAIGN_WAVES} waves on ${DIFFS[game.diff].name}.` : `You survived ${end.wave} wave${end.wave === 1 ? '' : 's'}${end.endless ? ' (endless)' : ''}.`}</p>
            <div className="end-stats">
              <div><span>Waves</span><b>{end.wave}</b></div>
              <div><span>Enemies slain</span><b>{end.kills}</b></div>
              <div><span>Gold earned</span><b>{end.gold}</b></div>
              <div className="crown"><span>Crowns earned</span><b>👑 {end.crowns}</b></div>
            </div>
            {end.victory && (
              <button className="btn primary" onClick={() => { game.continueEndless(); setEnd(null); }}>♾ Keep going (Endless mode)</button>
            )}
            {!end.victory && <button className="btn primary" onClick={() => newRun(game.diff)}>↻ Try again</button>}
            <button className="btn" onClick={() => { if (end.victory) clearRun(); quit(); setScreen('shop'); }}>Spend Crowns</button>
            <button className="btn" onClick={() => { if (end.victory) clearRun(); quit(); }}>Main menu</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Title({ meta, hasRun, onPlay, onContinue, onShop, onHelp }: { meta: MetaSave; hasRun: boolean; onPlay: () => void; onContinue: () => void; onShop: () => void; onHelp: () => void }) {
  const run = useMemo(() => (hasRun ? loadRun() : null), [hasRun]);
  return (
    <div className="menu">
      <h1 className="logo"><span>Tower</span><span>Stacker</span><span className="def">Defense</span></h1>
      <p className="tagline">Stack your tower floor by floor. Hold it against hordes from both sides.</p>
      <div className="menu-buttons">
        {run && <button className="btn primary big" onClick={onContinue}>▶ Continue <span className="dim small">Wave {run.wave + 1} · {DIFFS[run.diff].name}</span></button>}
        <button className={`btn big ${run ? '' : 'primary'}`} onClick={onPlay}>⚔ New Game</button>
        <button className="btn big" onClick={onShop}>👑 Upgrades <span className="crowns">{meta.crowns}</span></button>
        <button className="btn big" onClick={onHelp}>📖 How to play</button>
      </div>
      <div className="records">
        {(Object.keys(DIFFS) as DiffId[]).map((d) => (
          <div key={d}><span>{DIFFS[d].name}</span><b>{meta.wins[d] ? `🏆 ×${meta.wins[d]}` : meta.best[d] ? `Best: wave ${meta.best[d]}` : '—'}</b></div>
        ))}
        <div><span>Enemies slain</span><b>{meta.totalKills}</b></div>
      </div>
    </div>
  );
}

function DiffPick({ meta, hasRun, onPick, onBack }: { meta: MetaSave; hasRun: boolean; onPick: (d: DiffId) => void; onBack: () => void }) {
  return (
    <div className="menu">
      <h2 className="screen-title">Choose difficulty</h2>
      {hasRun && <p className="warn">Starting a new game replaces your saved run.</p>}
      <div className="diffs">
        {(Object.keys(DIFFS) as DiffId[]).map((d) => (
          <button key={d} className={`diff ${d}`} onClick={() => onPick(d)}>
            <div className="diff-name">{DIFFS[d].name}</div>
            <div className="diff-desc">{DIFFS[d].desc}</div>
            <div className="diff-meta">👑 ×{DIFFS[d].crowns} Crowns</div>
            {meta.best[d] ? <div className="dim small">Best: wave {meta.best[d]}</div> : null}
          </button>
        ))}
      </div>
      <button className="btn" onClick={onBack}>← Back</button>
    </div>
  );
}

function Shop({ meta, onBuy, onBack }: { meta: MetaSave; onBuy: (m: MetaSave) => void; onBack: () => void }) {
  const buy = (id: string, cost: number) => {
    if (meta.crowns < cost) { sfx('error'); return; }
    sfx('upgrade');
    onBuy({ ...meta, crowns: meta.crowns - cost, upgrades: { ...meta.upgrades, [id]: (meta.upgrades[id] ?? 0) + 1 } });
  };
  return (
    <div className="menu">
      <h2 className="screen-title">Royal Treasury</h2>
      <p className="tagline">Permanent upgrades for every future run. You have <b className="crowns">👑 {meta.crowns}</b></p>
      <div className="shop">
        {META.map((m) => {
          const lv = meta.upgrades[m.id] ?? 0;
          const maxed = lv >= m.costs.length;
          const cost = m.costs[lv];
          return (
            <div key={m.id} className={`shop-item ${maxed ? 'maxed' : ''}`}>
              <div className="shop-icon">{m.icon}</div>
              <div className="shop-body">
                <div className="shop-name">{m.name}</div>
                <div className="shop-desc">{m.desc}</div>
                <div className="pips">{m.costs.map((_, i) => <i key={i} className={i < lv ? 'on' : ''} />)}</div>
              </div>
              <button className={`btn ${maxed ? 'disabled' : meta.crowns >= cost ? 'primary' : 'disabled'}`} onClick={() => !maxed && buy(m.id, cost)}>
                {maxed ? 'MAX' : `👑 ${cost}`}
              </button>
            </div>
          );
        })}
      </div>
      <button className="btn" onClick={onBack}>← Back</button>
    </div>
  );
}
