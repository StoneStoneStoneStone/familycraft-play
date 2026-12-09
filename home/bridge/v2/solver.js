// Bridge v2 solver. Pure, deterministic, no DOM. Uses the v2 break rule in rules.js unchanged.
//
// It does NOT search every possible build. It walks the designs a child could build:
//   - a deck in the low bank's top row, made of ONE tray material (straw, wood, stone, plank pairs, or rope),
//   - optionally thickened by one more layer right under it (wood or stone; straw and rope never thicken),
//   - optionally one ramp to a bank one row higher (steep or long, sitting on the deck or hanging in its place),
//   - a pillar set: none, any 1, 2 or 3 columns (never in the boat lane), each pillar standing on the creek bed or on
//     a creek rock, made of one solid tray material, topped by the deck cell.
// Every candidate is priced first, the ones over the job's limits (block bag, stone stock, coin budget) are dropped,
// the rest are tried cheapest first with runTest. So findSolutions returns the cheapest designs of that family.
import { runTest, makeCfg, components, supports, tuning } from './rules.js';

const SOLID = ['straw', 'wood', 'stone'];
const DECK = ['straw', 'wood', 'stone', 'plank', 'rope'];
const balls = (b) => (Array.isArray(b) ? b : [b]);

export function cost(job, pieces) { const pr = tuning().price; return (pieces || []).reduce((s, p) => s + (pr[p.m] || 0), 0); }
export function bagUsed(pieces) { return (pieces || []).length; } // one piece = one block from the bag (a plank is one piece)
export function stockUsed(pieces, m) { return (pieces || []).filter(p => p.m === m).length; }

// Does this build fit the job's limits? (bag = total blocks, stock = per-material caps, budget = coins)
export function withinLimits(job, pieces, o = {}) {
  const bag = o.bag ?? job.bag, budget = o.budget ?? job.budget, stock = o.stock ?? job.stock;
  if (bag != null && bagUsed(pieces) > bag) return false;
  if (budget != null && cost(job, pieces) > budget) return false;
  if (stock) for (const m of Object.keys(stock)) if (stockUsed(pieces, m) > stock[m]) return false;
  return true;
}

// Every ball (a name or a list run one after the other on the same build) must pass.
export function passes(job, pieces, ball) {
  const cfg = job.cfg || makeCfg();
  return balls(ball).every(b => runTest(pieces, cfg, b).outcome === 'pass');
}

// Layout = the support columns of the build (banks, pillars, rocks it stands on) + its ramps.
export function layoutOf(pieces, job) {
  if (!job || !job.cfg) throw new Error('layoutOf needs the job (its cfg holds the rocks)');
  const cfg = job.cfg;
  const s = new Set();
  for (const k of components(pieces, cfg)) if (k.grounded) for (const c of supports(k, cfg)) s.add(c);
  const ramps = pieces.filter(p => p.m === 'rampS' || p.m === 'rampL').map(p => p.m + p.dir + '@' + p.x).sort();
  return [...s].sort((a, b) => a - b).join(',') + '|' + ramps.join(',');
}
export function distinctLayouts(solutions, job) { return new Set((solutions || []).map(s => layoutOf(s, job))).size; }

function combos(cols, k) {
  const out = [];
  const rec = (i, acc) => { if (acc.length === k) { out.push(acc.slice()); return; } for (let j = i; j < cols.length; j++) { acc.push(cols[j]); rec(j + 1, acc); acc.pop(); } };
  rec(0, []); return out;
}

// All candidate builds (deduplicated), in a stable order.
function candidates(job, o) {
  const cfg = job.cfg, { G, HL, HR } = cfg;
  const tray = o.tray || job.tray, rocks = new Map((cfg.ROCKS || []).map(r => [r.x, r.h]));
  const lane = new Set(cfg.CH || []);
  const solid = tray.filter(m => SOLID.includes(m)), deckMats = tray.filter(m => DECK.includes(m));
  const thickMats = o.maxThick === 1 ? [] : solid.filter(m => m !== 'straw');
  const yd = Math.min(HL, HR) - 1, diff = HR - HL;
  // ramp variants: { cells to leave out of the deck, ramp piece }
  const ramps = [];
  if (diff === 0) ramps.push(null);
  else if (Math.abs(diff) === 1) {
    const dir = diff > 0 ? 'R' : 'L';
    for (const m of ['rampS', 'rampL']) if (tray.includes(m)) {
      const len = m === 'rampL' ? 2 : 1, x = dir === 'R' ? G - len : 0, cols = [];
      for (let i = 0; i < len; i++) cols.push(x + i);
      ramps.push({ m, dir, x, cols, hang: false });
      ramps.push({ m, dir, x, cols, hang: true });
    }
    ramps.push(null); // always try the flat deck too (a drop down to a lower bank or deck needs no ramp); runTest decides
  } else return [];
  const free = []; for (let c = 0; c < G; c++) if (!lane.has(c)) free.push(c);
  const byPrice = solid.slice().sort((a, b) => tuning().price[a] - tuning().price[b] || tuning().cap[a] - tuning().cap[b]);
  const maxP = o.noPillars ? 0 : (o.maxPillars ?? 3);
  const sets = [[]]; for (let k = 1; k <= maxP; k++) sets.push(...combos(free, k));
  const seen = new Set(), out = [];
  const push = (pieces) => {
    const k = pieces.map(p => p.x + ',' + p.y + p.m + (p.dir || '')).sort().join(';');
    if (seen.has(k)) return; seen.add(k);
    pieces.forEach((p, i) => { p.id = 's' + i; });
    out.push(pieces);
  };
  for (const rp of ramps) {
    const skip = new Set(rp && rp.hang ? rp.cols : []);
    const deckCols = []; for (let c = 0; c < G; c++) if (!skip.has(c)) deckCols.push(c);
    const mats = solid.length > 1 && !o.noGraded ? [...deckMats, 'graded'] : deckMats;
    for (const dm of mats) {
      const thicks = (dm === 'rope' || dm === 'straw' || dm === 'graded') ? [null] : [null, ...thickMats];
      for (const tm of thicks) {
        if (tm && yd < 1) continue;
        for (const set of sets) {
          if (set.some(c => skip.has(c) || (rocks.get(c) || 0) > yd)) continue;
          const pms = set.length ? solid : [null];
          for (const pm of pms) for (const holes of holeSets(deckCols, set, o.holes && dm !== 'plank')) {
            const isP = new Set(set), pieces = [], gradedTop = pm;
            // deck row
            if (dm === 'graded') {
              const sup = [-1, G, ...set, ...[...rocks.keys()].filter(c => rocks.get(c) >= yd)]  // a deck cell resting on a rock is a pillar;
              const lo = Math.min(...sup), hi = Math.max(...sup), w = o.w || 0, T = tuning();
              for (const c of deckCols) {
                if (holes.has(c)) continue;
                const d = Math.max(1, Math.min(...sup.map(s => Math.abs(c - s))));
                const load = w * (1 + T.spanStep * (d - 1)) * ((c < lo || c > hi) ? 2 : 1);
                const m = isP.has(c) ? gradedTop : (byPrice.find(q => T.cap[q] >= load) || byPrice[byPrice.length - 1]);
                pieces.push({ x: c, y: yd, m });
              }
            } else if (dm === 'plank') {
              const run = deckCols, fill = tray.includes('wood') ? 'wood' : (tray.includes('stone') ? 'stone' : null);
              if (!fill && run.length % 2) continue;
              for (let i = 0; i < run.length;) {
                if (i + 1 < run.length && run[i + 1] === run[i] + 1) { pieces.push({ x: run[i], y: yd, m: 'plank' }); i += 2; }
                else { pieces.push({ x: run[i], y: yd, m: fill }); i += 1; }
              }
            } else {
              for (const c of deckCols) if (!holes.has(c)) pieces.push({ x: c, y: yd, m: dm === 'rope' && isP.has(c) ? pm : dm });
            }
            // thick layer under the deck (not under pillar columns: the pillar fills them)
            if (tm) for (const c of deckCols) if (!isP.has(c) && !holes.has(c) && (rocks.get(c) || 0) <= yd - 1) pieces.push({ x: c, y: yd - 1, m: tm });
            // pillars
            for (const c of set) for (let y = rocks.get(c) || 0; y < yd; y++) pieces.push({ x: c, y, m: pm });
            if (rp) pieces.push({ x: rp.x, y: yd + 1, m: rp.m, dir: rp.dir });
            // boat lane must stay empty
            if (pieces.some(p => lane.has(p.x) && p.y < cfg.CLEAR)) continue;
            push(pieces);
          }
        }
      }
    }
  }
  return out;
}

// 1-cell holes in the deck (never two side by side, never at a pillar): only with opts.holes (lesson checks).
function holeSets(deckCols, set, on) {
  if (!on) return [new Set()];
  const cols = deckCols.filter(c => !set.includes(c)), out = [];
  const rec = (i, acc, last) => { out.push(new Set(acc)); for (let j = i; j < cols.length; j++) if (cols[j] !== last + 1) { acc.push(cols[j]); rec(j + 1, acc, cols[j]); acc.pop(); } };
  rec(0, [], -9); return out;
}

const cache = new Map();
// Cheapest passing builds for this job and ball (or list of balls), within the job's limits.
// opts: max (3), distinct (one per layout), tray, noPillars, maxThick (1 = no thickening), maxPillars (3),
//       holes (1-cell gaps in the deck, for lesson checks), bag/budget/stock overrides, limits:false (no limits).
// To try another cfg, pass a copy of the job: { ...job, cfg }.
export function findSolutions(job, ball, opts = {}) {
  const o = { max: 3, ...opts };
  const key = JSON.stringify([job.band, job.cfg, job.tray, job.bag, job.budget, job.stock, ball, o, tuning()]);
  if (cache.has(key)) return cache.get(key).map(s => s.map(p => ({ ...p })));
  const lim = o.limits === false ? { bag: null, budget: null, stock: null } : { bag: o.bag, budget: o.budget, stock: o.stock };
  const pr = tuning().price, priced = [];
  const w = Math.max(...balls(ball).map(b => tuning().ball[b].w));
  for (const pieces of candidates(job, { ...o, w })) {
    if (o.limits === false ? false : !withinLimits(job, pieces, lim)) continue;
    priced.push({ pieces, c: pieces.reduce((s, p) => s + (pr[p.m] || 0), 0), n: pieces.length });
  }
  const byBag = job.band === 'a';
  priced.sort((p, q) => byBag ? (p.n - q.n || p.c - q.c) : (p.c - q.c || p.n - q.n)); // stable: ties keep generation order
  const out = [], layouts = new Set();
  for (const { pieces } of priced) {
    if (out.length >= o.max) break;
    if (o.distinct) { const l = layoutOf(pieces, job); if (layouts.has(l)) continue; if (!passes(job, pieces, ball)) continue; layouts.add(l); }
    else if (!passes(job, pieces, ball)) continue;
    out.push(pieces);
  }
  if (cache.size > 5000) cache.clear();
  cache.set(key, out);
  return out.map(s => s.map(p => ({ ...p })));
}
export function findSolution(job, ball, opts) { return findSolutions(job, ball, { ...opts, max: 1 })[0] || null; }
