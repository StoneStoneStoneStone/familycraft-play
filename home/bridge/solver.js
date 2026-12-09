// Bridge solver: deterministic search over simple candidate designs. Pure, no DOM.
// A build is the full part list INCLUDING the job's prefill (prefill always wins on a shared cell).
// playerCost(job, build) = price of the parts that are not prefill (what the child pays).
import { testBridge, cost } from './rules.js';

const key = (p) => p.x + ',' + p.y;
export function playerCost(job, build) {
  const pre = new Set((job.prefill || []).map(key));
  return cost((build || []).filter(p => !pre.has(key(p))));
}
export function playerParts(job, build) {
  const pre = new Set((job.prefill || []).map(key));
  return (build || []).filter(p => !pre.has(key(p))).length;
}
// Merge candidate parts with prefill (prefill wins).
export function withPrefill(job, parts) {
  const pre = job.prefill || [];
  const preK = new Set(pre.map(key));
  return pre.map(p => ({ ...p })).concat(parts.filter(p => !preK.has(key(p))));
}

// All candidate part lists for a job (before merging prefill), in a stable order.
function* candidates(job, opts = {}) {
  const W = job.gap, H = job.bank, tray = opts.tray || job.tray || [];
  const solid = tray.filter(m => m !== 'rope');
  const spacings = opts.noPillars ? [0] : [0, 2, 3, 4];
  const decks = [...tray];
  for (const dm of decks) {
    const mt = dm === 'rope' ? 1 : Math.min(opts.maxThick || 2, H + 1) // thick = H+1 would reach y=0 (all pillars);
    for (let thick = 1; thick <= mt; thick++) {
      for (const s of spacings) {
        for (let off = 0; off < (s || 1); off++) {
          const px = [];
          if (s) for (let x = 0; x < W; x++) if (x % s === off) px.push(x);
          for (const pm of (s ? solid : [null])) {
            const parts = [], isP = new Set(px);
            for (let x = 0; x < W; x++) {
              if (isP.has(x)) { for (let y = 0; y <= H; y++) parts.push({ x, y, m: pm }); continue; }
              parts.push({ x, y: H, m: dm });
              for (let k = 1; k < thick; k++) parts.push({ x, y: H - k, m: dm });
            }
            yield parts;
          }
        }
      }
    }
  }
}

// Cheapest passing build (within job.budget when set); ties: fewest parts, then first found.
// opts (for lesson tests): { tray, noPillars, maxThick }.
export function findSolution(job, opts) {
  let best = null, bc = Infinity, bp = Infinity;
  for (const parts of candidates(job, opts)) {
    const build = withPrefill(job, parts);
    const c = playerCost(job, build), n = playerParts(job, build);
    if (job.budget != null && c > job.budget) continue;
    const better = job.band === 'a' && job.budget == null
      ? (n < bp || (n === bp && c < bc))
      : (c < bc || (c === bc && n < bp));
    if (!better) continue;
    if (!testBridge(job, build).passed) continue;
    best = build; bc = c; bp = n;
  }
  return best;
}
