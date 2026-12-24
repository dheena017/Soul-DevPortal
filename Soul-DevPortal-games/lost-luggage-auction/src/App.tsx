import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { sfx } from './game/audio';
import { AIRPORTS, BASE_TOKENS, ITEM_MAP, LOTS_PER_DAY, RIVAL_MAP, UPGRADES } from './game/data';
import { generateLot, scaleReading, shakeProfile } from './game/generator';
import { clearSave, DEFAULT_SAVE, loadSave, writeSave } from './game/save';
import type { Lot, LotItem, Mood, SaveData, Sound, UpgradeId } from './game/types';
import { BidPanel } from './panels/BidPanel';
import { Drawers } from './panels/Drawers';
import { RevealOverlay } from './panels/RevealOverlay';
import { RivalsPanel, type BidEntry, type RivalView } from './panels/RivalsPanel';
import { DaySummary, PauseMenu, TitleScreen, type DayLog } from './panels/Screens';
import { Stage } from './panels/Stage';
import { ToolsPanel } from './panels/ToolsPanel';
import { TopBar, type DrawerId } from './panels/TopBar';

export type Phase = 'title' | 'arrive' | 'inspect' | 'bidding' | 'reveal' | 'missed' | 'nosale' | 'leave' | 'daysummary';

const TIMER = 4200;
const FIRST_TIMER = 5600;

interface Auction {
  bid: number;
  leader: string | null;
  endAt: number;
  startedAt: number;
  out: string[];
  lastBidAt: number;
  lastBids: Record<string, number>;
  history: BidEntry[];
  done: boolean;
}

const emptyLog = (): DayLog => ({ spent: 0, earned: 0, won: 0, best: null });
const freshAuction = (bid: number): Auction => ({ bid, leader: null, endAt: 0, startedAt: 0, out: [], lastBidAt: 0, lastBids: {}, history: [], done: false });
let bidKey = 0;

export default function App() {
  const [save, setSave] = useState<SaveData>(loadSave);
  const [inSession, setInSession] = useState(false);
  const [menu, setMenu] = useState(false);
  const [homeFrom, setHomeFrom] = useState<Phase | null>(null);
  const hasSave = inSession || save.day > 1 || save.stats.won > 0;
  const [phase, setPhase] = useState<Phase>('title');
  const [lot, setLot] = useState<Lot | null>(null);
  const [lotIndex, setLotIndex] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [shake, setShake] = useState<Record<Sound, number> | null>(null);
  const [scale, setScale] = useState<number | null>(null);
  const [xraySeen, setXraySeen] = useState<LotItem[] | null>(null);
  const [xrayOn, setXrayOn] = useState(false);
  const [dog, setDog] = useState<number | null>(null);
  const [dogSpots, setDogSpots] = useState(false);
  const [sniffing, setSniffing] = useState(false);
  const [anim, setAnim] = useState<'shake' | 'weigh' | null>(null);
  const [animKey, setAnimKey] = useState(0);
  const [bump, setBump] = useState(0);
  const [drawer, setDrawer] = useState<DrawerId | null>(null);
  const [cashDelta, setCashDelta] = useState<{ amount: number; key: number } | null>(null);
  const [dayLog, setDayLog] = useState<DayLog>(emptyLog);
  const [result, setResult] = useState<{ paid: number; winner: string } | null>(null);
  const auction = useRef<Auction>(freshAuction(0));
  const [, force] = useReducer((x: number) => x + 1, 0);
  const timers = useRef<number[]>([]);
  const paused = useRef(false);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => {
    writeSave(save);
    sfx.muted = save.muted;
  }, [save]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  paused.current = menu || drawer !== null;
  const ap = AIRPORTS[save.airport];
  const maxTokens = BASE_TOKENS + save.upgrades.tokens;
  const mult = 1 + save.upgrades.appraiser * 0.1;

  const changeCash = useCallback((amount: number) => {
    setSave((s) => ({ ...s, cash: s.cash + amount }));
    setCashDelta({ amount, key: Date.now() });
  }, []);

  const startLot = useCallback(
    (airportIdx: number) => {
      const l = generateLot(airportIdx);
      setLot(l);
      setShake(null);
      setScale(null);
      setXraySeen(null);
      setXrayOn(false);
      setDog(null);
      setDogSpots(false);
      setSniffing(false);
      setAnim(null);
      setResult(null);
      setTokens(BASE_TOKENS + save.upgrades.tokens);
      auction.current = freshAuction(AIRPORTS[airportIdx].minBid);
      setPhase('arrive');
      sfx.conveyor();
      later(() => setPhase((p) => (p === 'arrive' ? 'inspect' : p)), 1050);
    },
    [save.upgrades.tokens],
  );

  const play = () => {
    sfx.coin();
    let s = save;
    if (s.cash < AIRPORTS[0].minBid * 3) {
      s = { ...s, cash: 60, airport: 0 };
      setSave(s);
    }
    if (inSession) {
      // back from the menu: same bag if it was still being inspected, otherwise the next lot
      if (lotIndex >= LOTS_PER_DAY) setPhase('daysummary');
      else if (lot && (homeFrom === 'inspect' || homeFrom === 'arrive')) setPhase('inspect');
      else nextLot();
      setHomeFrom(null);
      return;
    }
    setInSession(true);
    setLotIndex(0);
    setDayLog(emptyLog());
    startLot(s.airport);
  };

  const nextLot = useCallback(() => {
    const idx = lotIndex + 1;
    if (idx >= LOTS_PER_DAY) {
      setLotIndex(idx);
      setPhase('daysummary');
      return;
    }
    setLotIndex(idx);
    startLot(save.airport);
  }, [lotIndex, save.airport, startLot]);

  const nextDay = () => {
    sfx.coin();
    const broke = save.cash < AIRPORTS[0].minBid * 3;
    setSave((s) => ({ ...s, day: s.day + 1, cash: broke ? 60 : s.cash, airport: broke ? 0 : s.airport }));
    setLotIndex(0);
    setDayLog(emptyLog());
    startLot(broke ? 0 : save.airport);
  };

  /* ---------------- inspection tools ---------------- */
  const spend = () => {
    if (phase !== 'inspect' || tokens <= 0 || !lot) return false;
    setTokens((t) => t - 1);
    return true;
  };
  const playAnim = (a: 'shake' | 'weigh') => {
    setAnim(a);
    setAnimKey((k) => k + 1);
    later(() => setAnim(null), 900);
  };

  const onShake = () => {
    if (shake || !spend()) return;
    const prof = shakeProfile(lot!, save.upgrades.ears);
    setShake(prof);
    playAnim('shake');
    sfx.shake(prof);
    later(() => setBump((b) => b + 1), 500);
  };
  const onScale = () => {
    if (scale !== null || !spend()) return;
    playAnim('weigh');
    later(() => {
      sfx.thud();
      setScale(scaleReading(lot!, save.upgrades.scale));
    }, 450);
  };
  const showXray = () => {
    setXrayOn(true);
    sfx.xray();
    later(() => setXrayOn(false), 3200);
  };
  const onXray = () => {
    if (xraySeen || save.upgrades.xray === 0 || !spend()) return;
    const items = save.upgrades.xray === 1 ? lot!.items.filter((_, i) => i % 2 === 0) : lot!.items;
    setXraySeen(items);
    showXray();
    later(() => setBump((b) => b + 1), 600);
  };
  const onDog = () => {
    if (dog !== null || save.upgrades.dog === 0 || !spend()) return;
    setSniffing(true);
    sfx.sniff();
    later(() => {
      const n = lot!.items.filter((it) => ITEM_MAP[it.kind].luxury).length;
      setSniffing(false);
      setDog(n);
      if (n > 0) sfx.bark();
      if (save.upgrades.dog >= 2) setDogSpots(true);
      setBump((b) => b + 1);
    }, 1500);
  };

  /* ---------------- auction ---------------- */
  const placeBid = (who: string, amount: number) => {
    const a = auction.current;
    const now = performance.now();
    a.bid = amount;
    a.leader = who;
    a.lastBidAt = now;
    a.endAt = Math.max(a.endAt, now + TIMER);
    a.lastBids[who] = amount;
    a.history.push({ who, amount, key: ++bidKey });
    sfx.bid(who === 'you');
  };

  const finish = useCallback(() => {
    const a = auction.current;
    if (a.done) return;
    a.done = true;
    sfx.gavel();
    if (!a.leader) {
      setPhase('nosale');
      later(() => {
        setPhase('leave');
        later(nextLot, 700);
      }, 1300);
      return;
    }
    setResult({ paid: a.bid, winner: a.leader });
    if (a.leader === 'you') {
      changeCash(-a.bid);
      setDayLog((d) => ({ ...d, spent: d.spent + a.bid }));
      setPhase('reveal');
    } else {
      setPhase('missed');
    }
  }, [changeCash, nextLot]);

  const openAuction = () => {
    if (phase !== 'inspect') return;
    const a = freshAuction(ap.minBid);
    const now = performance.now();
    a.startedAt = now;
    a.endAt = now + FIRST_TIMER;
    a.lastBidAt = now;
    auction.current = a;
    setXrayOn(false);
    sfx.gavel();
    setPhase('bidding');
  };

  /** Player drops out: rivals settle it among themselves instantly */
  const settleWithoutPlayer = useCallback(() => {
    if (!lot) return;
    const a = auction.current;
    const need = a.leader ? a.bid + ap.inc[0] : a.bid;
    const contenders = lot.rivals.filter((r) => !a.out.includes(r.id) && (r.max >= need || r.id === a.leader));
    if (contenders.length === 0) {
      a.leader = null;
      finish();
      return;
    }
    const sorted = [...contenders].sort((x, y) => y.max - x.max);
    const top = sorted[0];
    const second = sorted[1]?.max ?? 0;
    const price = top.id === a.leader && !sorted[1] ? a.bid : Math.max(a.bid, Math.min(top.max, second + ap.inc[0]));
    a.leader = top.id;
    a.bid = Math.max(price, ap.minBid);
    a.history.push({ who: top.id, amount: a.bid, key: ++bidKey });
    finish();
  }, [lot, ap, finish]);

  const onSkip = () => {
    if (phase !== 'inspect') return;
    auction.current = freshAuction(ap.minBid);
    settleWithoutPlayer();
  };

  const onPass = () => {
    if (phase !== 'bidding' || auction.current.leader === 'you') return;
    settleWithoutPlayer();
  };

  const onBid = (inc: number) => {
    if (phase !== 'bidding') return;
    const a = auction.current;
    if (a.leader === 'you') return;
    const amount = a.leader ? a.bid + inc : a.bid - ap.inc[0] + inc;
    if (amount > save.cash) return;
    placeBid('you', amount);
    force();
  };

  useEffect(() => {
    if (phase !== 'bidding' || !lot) return;
    const id = window.setInterval(() => {
      const a = auction.current;
      const now = performance.now();
      if (a.done) return;
      if (paused.current) {
        a.endAt += 100;
        a.lastBidAt += 100;
        return;
      }
      if (now >= a.endAt) {
        clearInterval(id);
        finish();
        return;
      }
      if (now - a.lastBidAt > 420 + Math.random() * 300) {
        const cands = lot.rivals.filter((r) => !a.out.includes(r.id) && a.leader !== r.id).sort(() => Math.random() - 0.5);
        for (const r of cands) {
          const def = RIVAL_MAP[r.id];
          const minNext = a.leader ? a.bid + ap.inc[0] : a.bid;
          if (minNext > r.max) {
            a.out.push(r.id);
            continue;
          }
          let step = ap.inc[0];
          const room = r.max - a.bid;
          if (room > ap.inc[2] * 3 && Math.random() < 0.18) step = ap.inc[2];
          else if (room > ap.inc[1] * 3 && Math.random() < 0.3) step = ap.inc[1];
          const next = a.leader ? a.bid + step : a.bid + (step - ap.inc[0]);
          const amount = next > r.max ? minNext : next;
          const left = a.endAt - now;
          const closeness = a.bid / r.max;
          let prob = 0.05 + def.aggression * 0.05;
          if (left < 1700) prob += 0.18;
          prob *= Math.max(0.25, 1 - closeness * 0.75);
          if (Math.random() < prob) {
            placeBid(r.id, amount);
            break;
          }
        }
      }
      if (a.endAt - now < 1400 && Math.floor((a.endAt - now) / 100) % 5 === 0) sfx.tick();
      force();
    }, 100);
    return () => clearInterval(id);
  }, [phase, lot, ap, finish]);

  const collectWin = () => {
    if (!lot || !result) return;
    if (result.winner === 'you') {
      const total = lot.items.reduce((s, it) => s + Math.round(it.value * mult), 0);
      const best = [...lot.items].sort((x, y) => y.value - x.value)[0];
      changeCash(total);
      setDayLog((d) => ({
        ...d,
        earned: d.earned + total,
        won: d.won + 1,
        best: !d.best || best.value > d.best.value ? { kind: best.kind, value: best.value } : d.best,
      }));
      setSave((s) => {
        const col = { ...s.collection };
        for (const it of lot.items) if (ITEM_MAP[it.kind].tier >= 1) col[it.kind] = (col[it.kind] ?? 0) + 1;
        const better = best.value > s.stats.bestFind;
        return {
          ...s,
          collection: col,
          stats: {
            won: s.stats.won + 1,
            profit: s.stats.profit + total - result.paid,
            bestFind: better ? best.value : s.stats.bestFind,
            bestKind: better ? best.kind : s.stats.bestKind,
          },
        };
      });
    }
  };

  const onRevealDone = () => {
    if (!lot || !result) return;
    collectWin();
    setResult(null);
    setPhase('leave');
    later(nextLot, 650);
  };

  /* ---------------- menu / home ---------------- */
  const goHome = () => {
    // never lose a bag that was already paid for
    if (phase === 'reveal') collectWin();
    timers.current.forEach(clearTimeout);
    timers.current = [];
    auction.current.done = true;
    setHomeFrom(phase);
    setResult(null);
    setMenu(false);
    setDrawer(null);
    setPhase('title');
  };

  /* ---------------- shop ---------------- */
  const buy = (id: UpgradeId) => {
    const u = UPGRADES.find((x) => x.id === id)!;
    const lvl = save.upgrades[id];
    if (lvl >= u.costs.length || save.cash < u.costs[lvl]) return;
    sfx.coin();
    changeCash(-u.costs[lvl]);
    setSave((s) => ({ ...s, upgrades: { ...s.upgrades, [id]: lvl + 1 } }));
    if (id === 'tokens' && phase === 'inspect') setTokens((t) => t + 1);
  };
  const unlock = (idx: number) => {
    const cost = AIRPORTS[idx].cost;
    if (save.cash < cost) return;
    sfx.coin();
    changeCash(-cost);
    setSave((s) => ({ ...s, unlocked: [...s.unlocked, idx] }));
  };
  const travel = (idx: number) => {
    setSave((s) => ({ ...s, airport: idx }));
    setDrawer(null);
    if (phase === 'inspect' && tokens === maxTokens) startLot(idx);
  };
  const reset = () => {
    clearSave();
    setSave(structuredClone(DEFAULT_SAVE));
    setDrawer(null);
    setPhase('title');
  };

  /* ---------------- keyboard ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (drawer) {
        if (e.key === 'Escape') setDrawer(null);
        return;
      }
      if (e.key === 'Escape') {
        setMenu((m) => !m);
        return;
      }
      if (menu) return;
      if (phase === 'inspect') {
        if (e.key === '1') onShake();
        if (e.key === '2') onScale();
        if (e.key === '3') onXray();
        if (e.key === '4') onDog();
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          openAuction();
        }
      } else if (phase === 'bidding') {
        if (e.key === '1' || e.key === ' ') {
          e.preventDefault();
          onBid(ap.inc[0]);
        }
        if (e.key === '2') onBid(ap.inc[1]);
        if (e.key === '3') onBid(ap.inc[2]);
        if (e.key === '0' || e.key === 'Backspace') onPass();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------------- views ---------------- */
  if (phase === 'title') {
    return <TitleScreen onPlay={play} cash={save.cash} day={save.day} hasSave={hasSave} />;
  }

  const a = auction.current;
  const rivalViews: RivalView[] = (lot?.rivals ?? []).map((r) => {
    let mood: Mood = phase === 'arrive' ? 'thinking' : r.mood;
    if (phase === 'bidding' || phase === 'missed' || phase === 'reveal' || phase === 'nosale') {
      if (a.leader === r.id) mood = 'win';
      else if (a.out.includes(r.id) || (a.leader && a.bid + ap.inc[0] > r.max) || (phase !== 'bidding' && a.lastBids[r.id] !== undefined)) mood = 'fold';
      else if (a.bid > r.max * 0.82 && a.leader) mood = 'sweat';
    }
    return { id: r.id, mood, lastBid: a.lastBids[r.id] ?? null, leading: a.leader === r.id };
  });
  const timeLeft = phase === 'bidding' ? Math.max(0, a.endAt - performance.now()) : 0;
  const shopAlert = UPGRADES.some((u) => save.upgrades[u.id] < u.costs.length && save.cash >= u.costs[save.upgrades[u.id]]);
  const xrayLevel = xrayOn ? save.upgrades.xray : 0;

  return (
    <div className="h-full w-full p-3 flex flex-col gap-3 overflow-y-auto lg:overflow-hidden">
      <TopBar
        cash={save.cash}
        cashDelta={cashDelta}
        day={save.day}
        lotIndex={lotIndex}
        airportCode={ap.code}
        muted={save.muted}
        shopAlert={shopAlert}
        onDrawer={setDrawer}
        onMute={() => setSave((s) => ({ ...s, muted: !s.muted }))}
        onHome={() => setMenu(true)}
      />
      <div className="flex-1 min-h-0 grid gap-3 grid-cols-1 lg:grid-cols-[262px_minmax(0,1fr)_250px] xl:grid-cols-[300px_minmax(0,1fr)_290px]">
        <div className="order-2 lg:order-1 min-h-0">
          <ToolsPanel
            enabled={phase === 'inspect'}
            tokens={tokens}
            maxTokens={maxTokens}
            levels={save.upgrades}
            shake={shake}
            scale={scale}
            xraySeen={xraySeen}
            dog={dog}
            sniffing={sniffing}
            onShake={onShake}
            onScale={onScale}
            onXray={onXray}
            onXrayReplay={showXray}
            onDog={onDog}
            onShop={() => setDrawer('shop')}
          />
        </div>
        <div className="order-1 lg:order-2 flex flex-col gap-3 min-h-[520px] lg:min-h-0">
          <div className="flex-1 min-h-0">
            <Stage
              lot={lot}
              phase={phase}
              anim={anim}
              animKey={animKey}
              xray={xrayLevel}
              dogSpots={dogSpots}
              sniffing={sniffing}
              lotNo={lotIndex + 1}
              airportCode={ap.code}
              asking={phase === 'bidding' ? a.bid : ap.minBid}
              shake={shake}
            />
          </div>
          <div className="h-[104px] shrink-0">
            <BidPanel
              phase={phase}
              asking={ap.minBid}
              bid={a.bid}
              leader={a.leader}
              timeLeft={timeLeft}
              timeMax={a.history.length ? TIMER : FIRST_TIMER}
              incs={ap.inc}
              cash={save.cash}
              onOpen={openAuction}
              onSkip={onSkip}
              onBid={onBid}
              onPass={onPass}
            />
          </div>
        </div>
        <div className="order-3 min-h-0">
          <RivalsPanel rivals={rivalViews} history={a.history} bump={bump} />
        </div>
      </div>

      {(phase === 'reveal' || phase === 'missed') && lot && result && (
        <RevealOverlay lot={lot} paid={result.paid} winner={result.winner} mult={result.winner === 'you' ? mult : 1} onDone={onRevealDone} />
      )}
      {phase === 'daysummary' && <DaySummary day={save.day} log={dayLog} onNext={nextDay} />}
      {menu && (
        <PauseMenu
          muted={save.muted}
          onResume={() => setMenu(false)}
          onHome={goHome}
          onMute={() => setSave((s) => ({ ...s, muted: !s.muted }))}
        />
      )}
      <Drawers
        open={drawer}
        save={save}
        onClose={() => setDrawer(null)}
        onBuy={buy}
        onUnlock={unlock}
        onTravel={travel}
        canTravel={phase !== 'bidding'}
        onReset={reset}
      />
    </div>
  );
}
