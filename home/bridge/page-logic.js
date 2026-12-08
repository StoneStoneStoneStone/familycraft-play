// Small pure helpers for the bridge page (bridge.html): which band / language / job to open, the next job,
// and the force-goggles loads. No DOM, no three.js; tested in tests/page-logic.test.mjs.
import { JOBS, dailyJob } from './jobs.js';
import { testBridge, tuning, setTuning } from './rules.js';

// Daily jobs are not in JOBS[band]; they run (and save their best stars) under this shell level index,
// outside the story range 0..7, so a daily pass never marks story job 1 as passed.
export const DAILY_INDEX = 8;
const BAND_INDEX = { a: 0, b: 1 };

const read = (storage, k) => { try { return storage ? storage.getItem(k) : null; } catch (e) { return null; } };
const unjson = (v) => { if (v == null) return null; try { return JSON.parse(v); } catch (e) { return v; } };

// ?band=a|b, else localStorage fc-band, else b. 'c' (10-12) is not built yet: plays b, flagged soon.
export function pickBand(params, storage) {
  const raw = (params.get('band') || unjson(read(storage, 'fc-band')) || 'b') + '';
  const b = raw.toLowerCase();
  if (b === 'a') return { band: 'a', soon: false };
  return { band: 'b', soon: b === 'c' };
}
// ?lang=th|en, else the island's setting (localStorage fc-lang, stored as JSON by engine/core/i18n.js), else th.
export function pickLang(params, storage) {
  const l = params.get('lang') || unjson(read(storage, 'fc-lang'));
  return l === 'en' ? 'en' : 'th';
}
export function dayKeyOf(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function firstUnpassed(band, progress) {
  const best = (progress && progress[BAND_INDEX[band]] && progress[BAND_INDEX[band]].best) || {};
  const jobs = JOBS[band];
  for (let i = 0; i < jobs.length; i++) if (!((best[i] || 0) >= 1)) return i;
  return null;
}
// ?job=1..8 | daily, else the first story job not yet passed; when every story job is passed, the daily job.
export function pickJob({ band, jobParam, progress, dayKey = dayKeyOf() }) {
  const jobs = JOBS[band];
  const daily = () => ({ job: dailyJob(band, dayKey), index: DAILY_INDEX, daily: true });
  if (jobParam === 'daily') return daily();
  const n = parseInt(jobParam, 10);
  if (n >= 1 && n <= jobs.length) return { job: jobs[n - 1], index: n - 1, daily: false };
  const i = firstUnpassed(band, progress);
  return i == null ? daily() : { job: jobs[i], index: i, daily: false };
}
// The job after this one within JOBS[band] (1-based job number for ?job=), or null (last job, daily).
export function nextJobNumber(band, index) {
  if (index == null || index >= DAILY_INDEX) return null;
  return index + 1 < JOBS[band].length ? index + 2 : 'daily';   // after the last story job the pass card offers the daily job
}
// Band a: the cells the child may fill (the ghost minus prefill); null = every cell allowed (band b, or a job without a ghost).
export function ghostCells(band, job) {
  const g = band === 'a' ? job.ghost : null;
  return g && g.length ? g.filter(p => !(job.prefill || []).some(q => q.x === p.x && q.y === p.y)) : null;
}

// Force goggles: for the job's heaviest ball, stress / capacity of every deck column, as if nothing broke.
// Runs testBridge with every capacity scaled by K (stress does not depend on capacity, so the ratio is exact
// and nothing breaks) and a huge ball diameter (holes never stop it). A loose run (no support) is red
// (ratio Infinity) and is lifted out of the probe so the columns after it still get a value.
// Returns [{ x, ratio }] for every deck column that has a part.
export function columnLoads(job, build) {
  const t = tuning();
  const heavy = (job.balls || []).slice().sort((a, b) => (t.ball[b] ? t.ball[b].w : 0) - (t.ball[a] ? t.ball[a].w : 0))[0];
  if (!heavy || !t.ball[heavy]) return [];
  const K = 1e6, probeT = JSON.parse(JSON.stringify(t));
  for (const m of Object.keys(probeT.cap)) probeT.cap[m] *= K;
  probeT.ball[heavy].d = 1e6;
  const out = new Map();
  let probe = (build || []).map(p => ({ ...p }));
  const deckAt = (x) => probe.some(p => p.x === x && p.y === job.bank);
  try {
    setTuning(probeT);
    for (let guard = 0; guard <= job.gap; guard++) {
      const res = testBridge({ ...job, balls: [heavy] }, probe);
      for (const s of res.path) if (!out.has(s.x)) out.set(s.x, s.stress / (s.cap / K));
      const b = res.balls[0];
      if (b.passed || b.reason !== 'loose') break;
      let s = b.x, e = b.x;
      while (s > 0 && deckAt(s - 1)) s--;
      while (e < job.gap - 1 && deckAt(e + 1)) e++;
      for (let x = s; x <= e; x++) out.set(x, Infinity);
      probe = probe.filter(p => !(p.y === job.bank && p.x >= s && p.x <= e));
    }
  } finally { setTuning(t); }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([x, ratio]) => ({ x, ratio }));
}
export const loadColour = (ratio) => (ratio < 0.7 ? 'green' : ratio <= 1 + 1e-9 ? 'yellow' : 'red');

// Should the pass card promise the wage? Only when the island is expected to pay: a story job whose saved best
// stars were 0 before this pass, or a daily job not yet paid today (page keeps localStorage fc-bridge-daily-paid = dayKey).
// The posted fc-bridge-result is unchanged; the island decides what it really pays.
export function wageDue({ daily, prevBest = 0, paidDay = null, dayKey = dayKeyOf() }) {
  return daily ? paidDay !== dayKey : !((prevBest || 0) >= 1);
}
// every deck cell (y = bank, x = 0..gap-1) has a part
export function deckComplete(job, build) {
  for (let x = 0; x < job.gap; x++) if (!(build || []).some(p => p.x === x && p.y === job.bank)) return false;
  return true;
}
// Uncle Beaver's card: the top-left {x, y} of a w x h box inside `safe` that touches none of the `avoid` rects
// (all { l, t, r, b } in css px), as close as possible to `anchor`; null when nothing fits. Scans a 4 px grid.
export function placeCard({ safe, avoid = [], w, h, anchor, step = 4 }) {
  const ax = anchor ? anchor.x : safe.l, ay = anchor ? anchor.y : safe.t;
  let best = null, bd = Infinity;
  const xs = [], ys = [];
  for (let x = safe.l; x <= safe.r - w + 1e-6; x += step) xs.push(x);
  if (xs.length && xs[xs.length - 1] < safe.r - w) xs.push(safe.r - w);
  for (let y = safe.t; y <= safe.b - h + 1e-6; y += step) ys.push(y);
  if (ys.length && ys[ys.length - 1] < safe.b - h) ys.push(safe.b - h);
  for (const y of ys) for (const x of xs) {
    if (avoid.some(a => x < a.r && x + w > a.l && y < a.b && y + h > a.t)) continue;
    const d = Math.hypot(x + w / 2 - ax, y + h / 2 - ay);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}

// Uncle Beaver's line for a hint (game.js ctl.hint). suggest: the part actually suggested (h2w/h2s/h2r/h2t, a pillar
// h2p), or h5 "over budget" when that part costs more than the coins left; ghost: h3, or the cheer-up f3 when the sketch
// was already shown on an earlier miss. Returns { line, overBudget }.
const H2 = { wood: 'h2w', stone: 'h2s', rope: 'h2r', straw: 'h2t' };
export function hintLine(h, { left = Infinity, price = {}, budget = null, ghostShown = false } = {}) {
  if (!h) return { line: null, overBudget: false };
  if (h.step === 'weak') return { line: 'h1', overBudget: false };
  if (h.step === 'ghost') return { line: ghostShown ? 'f3' : 'h3', overBudget: false };
  if (h.material && budget != null && (price[h.material] || 0) > left) return { line: 'h5', overBudget: true };
  if (h.pillar) return { line: 'h2p', overBudget: false };
  return { line: H2[h.material] || 'h1', overBudget: false };
}
