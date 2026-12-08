// Bridge story jobs, daily jobs. Pure data + deterministic generators. See README.md.
// A job: { id, band, gap, bank, balls, tray, budget?, prefill, ghost?, wrong, secret, extra }
// Builds (ghost, wrong, prefill, solver output) are arrays of { x, y, m }; y = bank is the deck row.
import { findSolution, playerCost } from './solver.js';

// Small deterministic PRNG. Copied from familycraft-play/engine/rooms/quest/common.js `seeded`
// (FNV-1a string hash seeding a mulberry32-style generator) so this folder stays self-contained.
export function seeded(level, salt) {
  const s = `${level}:${salt}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TRAY = { a: ['straw', 'wood', 'stone'], b: ['wood', 'stone', 'rope'] };
const BALLS = { a: ['beach', 'marble'], b: ['beach', 'wood', 'stone', 'iron'] };
const row = (x0, x1, y, m) => { const o = []; for (let x = x0; x <= x1; x++) o.push({ x, y, m }); return o; };
const col = (x, y1, m) => { const o = []; for (let y = 0; y <= y1; y++) o.push({ x, y, m }); return o; };
const deckRow = (gap, bank, m, skip = []) => row(0, gap - 1, bank, m).filter(p => !skip.includes(p.x));

function mk(band, n, o) {
  const bank = o.bank ?? 2;
  const job = {
    id: `${band}${n}`, band, gap: o.gap, bank, balls: o.balls || (band === 'a' ? ['beach'] : ['wood']),
    tray: o.tray || (band === 'b' && n <= 4 ? ['wood', 'stone'] : TRAY[band]), prefill: o.prefill || [], wrong: o.wrong ? o.wrong(o.gap, bank) : [],
    secret: o.secret,
    extra: band === 'a' ? { kind: 'noHint' } : o.extra,
  };
  if (band === 'b') {
    job.budget = o.budget;
    if (!job.extra) job.extra = { kind: 'budget', max: Math.floor(o.budget * 0.75) };
  }
  if (o.numbered) job.numbered = true;
  return job;
}

const A = [
  mk('a', 1, { gap: 3, secret: { x: 1, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
  mk('a', 2, { gap: 4, secret: { x: 2, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
  mk('a', 3, { gap: 3, balls: ['marble'], secret: { x: 0, y: -1 }, prefill: deckRow(3, 2, 'wood', [1]), wrong: () => [[]] }),
  mk('a', 4, { gap: 6, tray: ['straw'], secret: { x: 4, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
  mk('a', 5, { gap: 8, secret: { x: 5, y: -1 }, numbered: true, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
  mk('a', 6, { gap: 4, bank: 4, tray: ['straw'], secret: { x: 3, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
  mk('a', 7, { gap: 5, balls: ['beach', 'marble'], secret: { x: 1, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'wood', [2])] }),
  mk('a', 8, { gap: 7, secret: { x: 2, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'straw')] }),
];

const B = [
  mk('b', 1, { gap: 2, balls: ['wood'], budget: 8, secret: { x: 1, y: -1 }, wrong: () => [[]] }),
  mk('b', 2, { gap: 2, balls: ['stone'], budget: 12, secret: { x: 0, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'wood')] }),
  mk('b', 3, { gap: 4, balls: ['marble', 'wood'], budget: 9, secret: { x: 3, y: -1 }, prefill: deckRow(4, 2, 'wood', [2]), wrong: () => [[]] }),
  mk('b', 4, { gap: 6, balls: ['wood'], budget: 30, secret: { x: 2, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'wood')] }),
  mk('b', 5, { gap: 8, balls: ['wood'], budget: 10, extra: { kind: 'parts', max: 8 }, secret: { x: 6, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'rope').slice(0, g - 1)] }),
  mk('b', 6, { gap: 5, bank: 3, balls: ['stone'], budget: 28, secret: { x: 4, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'stone')] }),
  mk('b', 7, { gap: 3, balls: ['iron'], budget: 32, secret: { x: 2, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'stone')] }),
  mk('b', 8, { gap: 4, balls: ['wood', 'stone', 'iron'], budget: 50, secret: { x: 3, y: -1 }, wrong: (g, b) => [deckRow(g, b, 'wood')] }),
];

export const JOBS = { a: A, b: B };
// Band a ghost = the solver's solution (shown as see-through cells to follow).
// Band a ghost: getter, recomputed from the current tuning on each read.
for (const j of A) Object.defineProperty(j, 'ghost', { get() { return findSolution(j); }, enumerable: false, configurable: true });

// Daily job: seeded by band + dayKey. Regenerates (next seed) until the solver succeeds.
export function dailyJob(band, dayKey) {
  const bd = band === 'a' ? 'a' : 'b';
  const id = 'daily-' + dayKey;
  for (let t = 0; t < 20; t++) {
    const rnd = seeded(bd + ':' + dayKey, t);
    const pick = (n) => Math.floor(rnd() * n);
    const gap = bd === 'a' ? 3 + pick(4) : 3 + pick(6);
    const bank = 2 + pick(3);
    const balls = [BALLS[bd][pick(BALLS[bd].length)]];
    const job = { id, band: bd, gap, bank, balls, tray: TRAY[bd], prefill: [], wrong: [], secret: { x: pick(gap), y: -1 }, daily: true };
    if (bd === 'a') { job.extra = { kind: 'noHint' }; job.ghost = findSolution(job); if (job.ghost) return job; continue; }
    const sol = findSolution({ ...job, budget: undefined });
    if (!sol) continue;
    const c = playerCost(job, sol);
    job.budget = c + 4; job.extra = { kind: 'budget', max: c };
    return job;
  }
  return dailyFallback(bd, id);
}
// Fallback: story job 4 of the band, re-labelled. Band a keeps its ghost (a getter on the story job, so it must be copied by value).
export function dailyFallback(band, id) {
  const bd = band === 'a' ? 'a' : 'b', src = JOBS[bd][3];
  const job = { ...JSON.parse(JSON.stringify(src)), id, daily: true };
  if (bd === 'a') job.ghost = findSolution(job);
  return job;
}
