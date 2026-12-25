import { useState } from 'react';
import { Icon } from '../components/Art';
import { Bar, Frame } from '../components/ui';
import { featureLevel } from '../data/unlocks';
import { PRESTIGE_AT } from '../data/world';
import { cash } from '../systems/format';
import { START_CASH } from '../systems/state';
import * as calc from '../systems/stats';
import { useGame } from '../store';

/** What Prestige is, in three pictures, and how close the player is. Used here and on the Leaderboard. */
export function PrestigeGuide() {
  const g = useGame(), s = g.s, level = featureLevel('prestige');
  const goals = [
    { icon: 'goldstar', name: `Reach Lv. ${level}`, at: s.level / level, text: `Lv. ${s.level}/${level}` },
    { icon: 'coin', name: `Earn ${cash(PRESTIGE_AT)}`, at: s.runEarned / PRESTIGE_AT, text: `${cash(s.runEarned)}/${cash(PRESTIGE_AT)}` },
  ];
  return (
    <div className="guide">
      <div className="steps">
        <div><Icon name="coin" size={3.6} /><b>Earn {cash(PRESTIGE_AT)}</b></div><Icon name="next" size={2} />
        <div><Icon name="field" size={3.6} /><b>Start again</b></div><Icon name="next" size={2} />
        <div><Icon name="star" size={3.6} /><b>+10% money per star, for good</b></div>
      </div>
      {goals.map((q) => <div className="goal" key={q.name}><Icon name={q.at >= 1 ? 'check' : q.icon} size={2} /><b>{q.name}</b><Bar value={q.at} color={q.at >= 1 ? '#5bd13f' : '#c98bff'} text={q.at >= 1 ? 'Done' : q.text} /></div>)}
    </div>
  );
}

export function PrestigePanel({ onClose }: { onClose: () => void }) {
  const g = useGame(), s = g.s, [sure, setSure] = useState(false);
  const can = g.canPrestige, stars = Math.max(g.prestigeStars, calc.starsFor(PRESTIGE_AT));
  // Star Power is an upgrade, so it is sold with the rest.
  const now = calc.starBonus(s), next = calc.starBonus({ ...s, stars: s.stars + stars, upgrades: s.upgrades.map((u, i) => (i === 20 ? 0 : u)) });
  const more = PRESTIGE_AT * ((stars + 1) / 5) ** 5;
  return (
    <Frame title="Prestige" look="purple" onClose={onClose}>
      <div className="prestige">
        <PrestigeGuide />
        <div className="swap"><span>{now.toFixed(1)}x<small>Money now</small></span><Icon name="next" size={3} /><span className="up">{next.toFixed(1)}x<small>With +{stars} stars</small></span></div>
        <div className="keep">
          <div><b>You keep</b><span>{['star', 'gem', 'flask', 'book', 'machine', 'map', 'tree'].map((n) => <Icon key={n} name={n} size={2.1} />)}</span><small>Your level, stars, gems, research, recipes, machines, lands and decorations</small></div>
          <div><b>You sell</b><span>{['coin', 'field', 'belt', 'u1'].map((n) => <Icon key={n} name={n} size={2.1} />)}</span><small>Cash, fields, boxes, upgrades and machine levels. You start with {cash(START_CASH * (1 + s.stars + stars))}</small></div>
        </div>
        {can && <Bar value={s.runEarned / more} color="#c98bff" text={`+${stars + 1} stars at ${cash(more)}`} />}
        {!can ? <span className="need"><Icon name="lock" size={1.5} />Finish both goals to get {stars} stars</span>
          : !sure ? <button className="big orange" onClick={() => setSure(true)}><Icon name="star" size={2.2} />Prestige +{stars}</button>
            : <div className="pair"><button className="big green" onClick={() => setSure(false)}>Not yet</button><button className="big orange" onClick={() => { if (g.prestige()) onClose(); }}>Yes, +{stars} stars</button></div>}
      </div>
    </Frame>
  );
}
