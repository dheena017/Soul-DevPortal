// Plays the real game with a pretend player, to check pacing. Usage: see README.
import { Game } from '../src/systems/game';
import { fresh } from '../src/systems/state';
import * as c from '../src/systems/stats';
import { discoverCost, MAKERS, RECIPES, recipe, recipesOf } from '../src/data/recipes';
import { TECH_MAX, techCost, TECHS } from '../src/data/research';
import { SEEDS } from '../src/data/seeds';
import { UPGRADES } from '../src/data/upgrades';
import { REGIONS } from '../src/data/world';

/** A pretend player who buys whatever pays back fastest and keeps the best recipes and rice. The game itself does none of this. */
function shop(g: Game): void {
  const s = g.s, cash = g.flow().cash;
  if (g.overdrive <= 0 && s.odWait <= 0) g.startOverdrive();
  if (g.jam) g.fixJam();
  g.claimQuest();
  const t = TECHS.filter((x) => s.techs[x.id] < TECH_MAX && g.techOpen(x.id)).sort((a, b) => techCost(a.id, s.techs[a.id]) - techCost(b.id, s.techs[b.id]))[0];
  if (t && s.rp >= techCost(t.id, s.techs[t.id])) g.research(t.id);
  const r = RECIPES.find((x) => g.canDiscover(x.id) && s.cash > discoverCost(x.id)); if (r) g.discover(r.id);
  for (let i = 0; i < 3; i++) {
    const field = c.nextPlot(s);
    if (field >= 0 && s.cash >= c.plotCost(s, field)) { g.upgradePlot(field); continue; }
    const up = UPGRADES.filter((u) => s.upgrades[u.id] < u.max).sort((a, b) => c.powerCost(s, a.id) - c.powerCost(s, b.id))[0], price = up ? c.powerCost(s, up.id) : Infinity;
    if (up && price < s.cash * 0.05) { g.buyUpgrade(up.id); continue; }
    const id = c.bestUpgrade(s, g.moodOf), cost = id < 0 ? Infinity : g.costOf(id);
    if (s.cash >= cost && cost < Math.max(3e4, cash * 200, s.cash * 0.1)) { g.upgradeAny(id, true); continue; }
    if (up && s.cash >= price && price < cash * 400) g.buyUpgrade(up.id);
  }
}
function tune(g: Game): void {
  const s = g.s;
  for (const id of MAKERS) if (s.stations[id]) {
    let top = g.incomeWith(id, s.making[id]) * 1.02, pick = s.making[id];
    for (const r of [0, ...recipesOf(id).filter((x) => s.recipes[x.id]).map((x) => x.id)]) { const v = g.incomeWith(id, r); if (v > top) { top = v; pick = r; } }
    if (pick !== s.making[id]) g.setMaking(id, pick);
  }
  const want = RECIPES.find((x) => { const m = c.missing(s, x.id); return !s.recipes[x.id] && !m.region && !m.stations.length && m.from.length > 0; }), from = want && c.missing(s, want.id).from.find((f) => s.recipes[f]);
  if (from && s.seconds % 600 < 240) for (let r = from; r; r = recipe(r).input) if (s.recipes[r]) g.setMaking(recipe(r).maker, r);
  s.seeds.forEach((now, k) => {
    if (!c.plotLevel(s, k)) return;
    let top = g.incomeWithSeed(k, now) * 1.03, pick = now;
    SEEDS.forEach((d, i) => { const v = d.level <= s.level ? g.incomeWithSeed(k, i) : 0; if (v > top) { top = v; pick = i; } });
    if (pick !== now) g.plant(k, pick);
  });
}

const hours = Number(process.argv[2] ?? 3), quiet = process.argv[3] === 'quiet';
const g = new Game(fresh());
const log = (m: string) => { if (!quiet) console.log(`${(g.s.seconds / 60).toFixed(1).padStart(7)}m  L${g.s.level} ${m}`); };
let mark = 0, lastPrestige = 0, worst = 0, lastXp = 0, wealth = '';
g.on((e) => { if (e.type === 'celebrate') log(`${e.title}: ${e.text}`); });
const dt = hours > 6 ? 1 / 12 : 1 / 30;
for (let n = 0; n < hours * 3600 / dt; n++) {
  g.step(dt);
  if (n % Math.round(2 / dt)) continue;
  shop(g); if (n % Math.round(44 / dt) === 0) tune(g);
  const s = g.s, now = JSON.stringify([s.stations, s.plots, s.belt, s.house, s.upgrades, s.techs]);
  if (now !== wealth) { wealth = now; lastXp = s.seconds; } else worst = Math.max(worst, s.seconds - lastXp);
  if (s.regionTop < 4 && s.level >= REGIONS[s.regionTop + 1].level) g.travel(s.regionTop + 1);
  if (g.prestigeStars > Math.max(4, s.stars * 0.6) && s.seconds - lastPrestige > 1200) { log(`prestige with run ${s.runEarned.toExponential(2)}`); lastPrestige = s.seconds; g.prestige(); }
  if (s.seconds > mark) {
    const f = g.flow();
    log(`-- cash ${s.cash.toExponential(2)} run ${s.runEarned.toExponential(2)} est/s ${f.cash.toExponential(2)} real/s ${g.perSec.toExponential(2)} best ${c.bestUpgrade(s, g.moodOf)} raw ${f.units.toFixed(1)} fields ${[s.stations[1], ...s.plots.slice(1)]} making ${s.making.filter(Boolean)} rp ${s.rp.toFixed(0)} tech ${s.techs.reduce((a, b) => a + b)}`);
    mark += hours > 6 ? 3600 : hours > 1 ? 600 : 120;
  }
}
console.log(`end: level ${g.s.level}, prestiges ${g.s.prestiges}, stars ${g.s.stars}, recipes ${g.s.recipes.filter(Boolean).length}, region ${g.s.regionTop}, longest wait ${worst.toFixed(0)}s, house ${g.s.house}, served ${g.s.served}, seeds ${g.s.seeds.join('')}`);
