// Bridge v2 rules (free 2D build). Pure: no DOM, no three.js, no physics engine.
// Same build + same ball -> same result, always. Physics (Rapier) only animates what these rules decide.
// Promoted from the approved spike familycraft-home/bridge-lab/rules.js (its break rule is unchanged).
//
// ============================== THE BREAK RULE ==============================
// Grid: gap columns x = 0..G-1, rows y = 0..ROWS-1 (row 0 stands on the creek bed).
// The left bank fills rows 0..HL-1 beside column 0, the right bank rows 0..HR-1 beside column G-1.
// Creek rocks cfg.ROCKS [{x,h}] fill column x from the bed up to height h (h >= 1): fixed ground, no piece goes inside.
// Pieces (piece = {id,x,y,m,dir?}):
//   straw, wood, stone, rope (1 cell) | rampS steep ramp (1 cell, rises 1) | rampL long ramp (2 cells in one row, rises 1
//   over its length) | plank (2 cells). Ramps have dir 'R' (rises toward the right) or 'L' (rises toward the left).
//   A ramp cell sits ONE ROW ABOVE the surface it starts from (its low edge is level with the top of the block below).
//
// 1. WELD. Pieces touching edge-to-edge (never by a corner) form one welded piece (a component). A component is
//    GROUNDED when it touches a bank side, stands on the bed, rests on a creek rock, or touches a rock's side.
//    Its SUPPORTS are columns: -1 (touches the left bank), G (touches the right bank), a rock column it touches
//    sideways, and every PILLAR column (the component fills that column without a hole from the ground, i.e. the bed
//    or the rock top, up to its top, and no rope is in the column).
// 2. SETTLE (before the ball, and again after any break). Ungrounded components fall ("loose").
//    Parts sticking out beyond the outermost support further than their reach also snap off and fall
//    (reach: straw 1 cell, everything else 2 cells; ropes are judged by their run in rule 4 instead).
//    Repeat until nothing changes.
// 3. BOAT. The boat lane (columns CH, rows 0..CLEAR-1) must be empty, or the duck bonks and the build is rejected.
// 4. BALL. The ball rolls left to right on the top surface (the highest piece in each column; a rock with nothing on it
//    is plain ground; ramps are slopes). Its centre follows the disc-on-height-field envelope, so a ball wider than a
//    hole rolls over it and a smaller one drops in. It stops when the surface ahead rises steeper than 1.25
//    (a wall: needs a ramp) and falls when nothing is under it (a hole).
//    The ball loads EVERY column it touches at once (a beach ball bridging a 1-cell hole touches two); the first time
//    it rests on a column c, that column is checked once:
//      d      = distance from c to the nearest support of that welded piece (at least 1)
//      load   = ball weight * (1 + spanStep * (d - 1)), doubled when c sticks out beyond all supports
//      on a pillar column: load = ball weight, and every piece in the pillar must hold it (weakest one cracks: crush);
//             pillars are in compression, so a pillar block holds pillarFactor (2) x its capacity: straw 2, wood 8, stone 16, ramps 8
//             (pillarFactor is new vs the spike, which used the plain capacity)
//      else capacity = the top piece + every non-straw, non-rope piece stacked right under it
//             (straw stacks and rope never get stronger: loose stacked straw is no stiffer beam)
//      capacity: straw 1, wood 4, stone 8, plank 4, ramps 4, rope 6.
//      ball weight: beach 1, marble .5, wood 3, stone 6, iron 10.
//      rope: a run of rope cells in one row must touch a support at BOTH ends (a bank, a pillar/rock beside the end cell,
//            or a post under the end cell); otherwise the ball finds it loose (check.reason 'loose').
//            A post under a rope cell inside the run splits it there into two shorter runs (rope, post, rope).
//            Rope load = ball weight * (1 + ropeStep * (d - 1)), d = distance to the nearer end support. Never thickens.
//    If load > capacity the top piece cracks (the weld splits there). Remove it, SETTLE again: whatever is no longer
//    held falls as one welded chunk, pieces still held by a bank, a rock or a pillar hang where they are. The ball falls.
//    If no column fails and the ball reaches the far bank: pass.
// ============================================================================

import { TRUSS_DEFAULTS } from '../c/tuning.js';

export const DEFAULTS = {
  cap: { straw: 1, wood: 4, stone: 8, plank: 4, rampS: 4, rampL: 4, rope: 6 },
  // rope 99: a rope never snaps off in SETTLE, its run is judged when the ball crosses it
  reach: { straw: 1, wood: 2, stone: 2, plank: 2, rampS: 2, rampL: 2, rope: 99 },
  ball: { beach: { w: 1, r: 1 }, marble: { w: .5, r: .25 }, wood: { w: 3, r: .5 }, stone: { w: 6, r: .5 }, iron: { w: 10, r: .5 } },
  price: { straw: 0, wood: 2, stone: 4, plank: 3, rampS: 2, rampL: 2, rope: 1 },
  pillarFactor: 2, // pillars are in compression: capacity = weakest block x pillarFactor (added vs the spike)
  spanStep: .5,
  ropeStep: .25,
  wage: 10,
  c: TRUSS_DEFAULTS,
};

export const BALL_LABELS = {
  beach: { th: 'บอลชายหาด', en: 'Beach ball' }, marble: { th: 'ลูกแก้ว', en: 'Marble' },
  wood: { th: 'บอลไม้', en: 'Wood ball' }, stone: { th: 'บอลหิน', en: 'Stone ball' }, iron: { th: 'บอลเหล็ก', en: 'Iron ball' },
};
export const MAT_TH = { straw: 'ฟาง', wood: 'ไม้', stone: 'หิน', plank: 'คานยาว', rampS: 'ทางลาดชัน', rampL: 'ทางลาดยาว', rope: 'เชือก' };
const MATS = Object.keys(DEFAULTS.cap);

const clone = (o) => JSON.parse(JSON.stringify(o));
// Deep merge that keeps only finite, non-negative numbers (a bad admin value can never poison the physics).
// Only keys that already exist in DEFAULTS are merged (unknown keys, __proto__, constructor, prototype are ignored).
const merge = (base, over) => {
  if (over && typeof over === 'object' && !Array.isArray(over)) {
    if (base === null || typeof base !== 'object') return base;
    for (const k of Object.keys(over)) {
      if (!Object.prototype.hasOwnProperty.call(base, k)) continue;
      base[k] = merge(base[k], over[k]);
    }
    return base;
  }
  return (typeof over === 'number' && Number.isFinite(over) && over >= 0) ? over : base;
};
let T = clone(DEFAULTS);
// Merge a partial object over DEFAULTS. Not cumulative: setTuning({}) resets.
export function setTuning(t) { T = merge(clone(DEFAULTS), t || {}); }
export function tuning() { return clone(T); }

// opts: {G,ROWS,HL,HR,CH,CLEAR,ROCKS,START,END}; makeCfg(true) = the spike's "uneven banks" (HL 2).
export function makeCfg(opts) {
  const o = typeof opts === 'boolean' ? { HL: opts ? 2 : 3 } : (opts || {});
  const G = o.G ?? 8;
  return {
    G, ROWS: o.ROWS ?? 5, HL: o.HL ?? 3, HR: o.HR ?? 3,
    CH: o.CH ? o.CH.slice() : [3, 4], CLEAR: o.CLEAR ?? 2,
    ROCKS: (o.ROCKS || []).map(r => ({ x: r.x, h: r.h })),
    START: o.START ?? -5.2, END: o.END ?? G + 1.3,
  };
}

const EPS = 1e-9;
const key = (x, y) => x + ',' + y;
export const cellsOf = (p) => (p.m === 'plank' || p.m === 'rampL') ? [[p.x, p.y], [p.x + 1, p.y]] : [[p.x, p.y]];
const rocksOf = (cfg) => { const m = new Map(); for (const r of cfg.ROCKS || []) if (r && Number.isFinite(r.h) && r.h >= 1) m.set(r.x, r.h); return m; };

export function gridOf(pieces) {
  const g = new Map();
  for (const p of pieces) for (const [x, y] of cellsOf(p)) g.set(key(x, y), p);
  return g;
}

// can piece p go here? (known material, inside the area, cells free, not inside a creek rock)
export function canPlace(pieces, cfg, p) {
  if (!p || !MATS.includes(p.m) || !Number.isInteger(p.x) || !Number.isInteger(p.y)) return false;
  if ((p.m === 'rampS' || p.m === 'rampL') && p.dir !== 'L' && p.dir !== 'R') return false;
  const g = gridOf(pieces), rocks = rocksOf(cfg);
  return cellsOf(p).every(([x, y]) => x >= 0 && x < cfg.G && y >= (rocks.get(x) || 0) && y < cfg.ROWS && !g.has(key(x, y)));
}

export function components(pieces, cfg) {
  const g = gridOf(pieces), rocks = rocksOf(cfg), seen = new Set(), out = [];
  for (const p of pieces) {
    if (seen.has(p.id)) continue;
    const comp = { pieces: [], left: false, right: false, bed: false, onRock: false, rockSide: new Set() };
    const st = [p]; seen.add(p.id);
    while (st.length) {
      const q = st.pop(); comp.pieces.push(q);
      for (const [x, y] of cellsOf(q)) {
        if (x === 0 && y < cfg.HL) comp.left = true;
        if (x === cfg.G - 1 && y < cfg.HR) comp.right = true;
        if (y === 0) comp.bed = true;
        if (rocks.has(x) && rocks.get(x) === y) comp.onRock = true;
        for (const s of [-1, 1]) if ((rocks.get(x + s) || 0) > y) comp.rockSide.add(x + s);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = g.get(key(x + dx, y + dy));
          if (n && !seen.has(n.id)) { seen.add(n.id); st.push(n); }
        }
      }
    }
    comp.grounded = comp.left || comp.right || comp.bed || comp.onRock || comp.rockSide.size > 0;
    comp.ids = new Set(comp.pieces.map(q => q.id));
    out.push(comp);
  }
  return out;
}

function colCells(comp, c) { // cells of comp in column c, sorted top -> bottom, with their piece
  const out = [];
  for (const p of comp.pieces) for (const [x, y] of cellsOf(p)) if (x === c) out.push({ y, p });
  return out.sort((a, b) => b.y - a.y);
}
function isPillar(comp, c, rocks) {
  const col = colCells(comp, c); if (!col.length || col[col.length - 1].y !== (rocks.get(c) || 0)) return false;
  if (col.some(q => q.p.m === 'rope')) return false;
  for (let i = 0; i < col.length - 1; i++) if (col[i].y - col[i + 1].y !== 1) return false;
  return true;
}
export function supports(comp, cfg) {
  const rocks = rocksOf(cfg), s = new Set();
  if (comp.left) s.add(-1);
  for (const c of comp.rockSide) s.add(c);
  for (let c = 0; c < cfg.G; c++) if (isPillar(comp, c, rocks)) s.add(c);
  if (comp.right) s.add(cfg.G);
  return [...s].sort((a, b) => a - b);
}

// Rule 2. Returns { stay, fall: [{ pieces, reason }] } where each fall group is one welded chunk.
export function settle(pieces, cfg) {
  let stay = pieces.slice(); const reasonOf = new Map();
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    for (const comp of components(stay, cfg)) {
      const S = comp.grounded ? supports(comp, cfg) : [];
      if (!S.length) { for (const p of comp.pieces) reasonOf.set(p.id, reasonOf.get(p.id) || 'loose'); changed = true; continue; }
      const lo = Math.min(...S), hi = Math.max(...S);
      for (const p of comp.pieces) {
        const over = cellsOf(p).some(([x]) => (x < lo || x > hi) && Math.min(...S.map(s => Math.abs(x - s))) > T.reach[p.m]);
        if (over) { reasonOf.set(p.id, 'reach'); changed = true; }
      }
    }
    if (!changed) break;
    stay = stay.filter(p => !reasonOf.has(p.id));
  }
  const falling = pieces.filter(p => reasonOf.has(p.id));
  const fall = components(falling, cfg).map(c => ({ pieces: c.pieces, reason: c.pieces.some(p => reasonOf.get(p.id) === 'reach') ? 'reach' : 'loose' }));
  return { stay, fall };
}

export function boatBlockers(pieces, cfg) {
  return pieces.filter(p => cellsOf(p).some(([x, y]) => (cfg.CH || []).includes(x) && y < cfg.CLEAR));
}

// ---- the ball's road: a height field over x ----
function topOf(g, cfg, c) { // highest piece in gap column c
  for (let y = cfg.ROWS - 1; y >= 0; y--) { const p = g.get(key(c, y)); if (p) return { p, y }; }
  return null;
}
function colHeight(surf, cfg, c, x) { // surface height of column c at world x, or null (water)
  if (c < 0) return cfg.HL - .5;
  if (c >= cfg.G) return cfg.HR - .5;
  const s = surf[c]; if (!s) return null;
  if (s.rock) return s.h - .5;
  const p = s.p;
  if (p.m === 'rampS' || p.m === 'rampL') {
    const len = p.m === 'rampL' ? 2 : 1, u = Math.min(1, Math.max(0, (x - (p.x - .5)) / len));
    return p.dir === 'R' ? s.y - .5 + u : s.y + .5 - u;
  }
  return s.y + .5;
}
// centre height of a disc of radius r resting on the height field at centre x, the column carrying it (nearest to
// the centre) and every column it touches at that moment (`cs`, ascending).
function envelope(surf, cfg, x, r) {
  const cand = [];
  const consider = (xs, c) => {
    const h = colHeight(surf, cfg, c, xs); if (h === null) return;
    const dx = xs - x; cand.push({ y: h + Math.sqrt(Math.max(0, r * r - dx * dx)), c, d: Math.abs(c - x) });
  };
  const N = 24;
  for (let i = 0; i <= N; i++) { const xs = x - r + 2 * r * i / N; const c = Math.floor(xs + .5); consider(Math.min(xs, c + .5 - 1e-6), c); }
  for (let k = Math.ceil(x - r - .5); k <= Math.floor(x + r - .5); k++) { const b = k + .5; consider(b - 1e-6, k); consider(b + 1e-6, k + 1); } // the corners
  if (!cand.length) return null;
  let best = cand[0]; for (const q of cand) if (q.y > best.y + 1e-6 || (Math.abs(q.y - best.y) <= 1e-6 && (q.d < best.d || (q.d === best.d && q.c < best.c)))) best = q;
  const cs = [...new Set(cand.filter(q => q.y >= best.y - 1e-6).map(q => q.c))].sort((a, b) => a - b);
  return { y: best.y, c: best.c, cs };
}

function ropeCheck(ctx, c, t, comp, S, w) {
  const { g, cfg, rocks } = ctx, y = t.y, isRope = (q) => q && q.m === 'rope';
  let a = c, e = c;
  while (isRope(g.get(key(a - 1, y)))) a--;
  while (isRope(g.get(key(e + 1, y)))) e++;
  const post = (col) => { for (let yy = y - 1; yy >= (rocks.get(col) || 0); yy--) { const q = g.get(key(col, yy)); if (!q || q.m === 'rope') return false; } return true; };
  const endSupport = (end, side) => { // side -1 left end, +1 right end; returns the support column or null
    if (side < 0 ? (end === 0 && y < cfg.HL) : (end === cfg.G - 1 && y < cfg.HR)) return side < 0 ? -1 : cfg.G;
    const n = end + side;
    if (n >= 0 && n < cfg.G && S.includes(n) && ((rocks.get(n) || 0) > y || (g.get(key(n, y)) && !isRope(g.get(key(n, y)))))) return n;
    if (post(end)) return end;
    return null;
  };
  // A post under a rope cell inside the run (a solid column from the ground up to the rope) ties the rope down there:
  // the run splits into two shorter runs, which is what the child sees (rope, post, rope).
  let pL = null, pR = null;
  for (let x = a + 1; x <= c; x++) if (x < e && post(x)) pL = x;
  for (let x = e - 1; x >= c; x--) if (x > a && post(x)) pR = x;
  const sL = pL ?? endSupport(a, -1), sR = pR ?? endSupport(e, 1);
  const base = { c, pillar: false, top: t.p, crack: t.p };
  if (sL === null || sR === null) return { ...base, d: 0, load: w, cap: T.cap.rope, fail: true, reason: 'loose' };
  const d = Math.max(1, Math.min(Math.abs(c - sL), Math.abs(c - sR)));
  const load = w * (1 + T.ropeStep * (d - 1)), cap = T.cap.rope;
  return { ...base, d, load, cap, fail: load > cap + EPS, reason: load > cap + EPS ? 'overload' : null };
}

function checkColumn(ctx, c, ball) {
  const { g, cfg, rocks } = ctx, t = topOf(g, cfg, c); if (!t) return null;
  const comp = ctx.compOf.get(t.p.id), S = ctx.sup.get(comp), w = T.ball[ball].w;
  if (t.p.m === 'rope') return ropeCheck(ctx, c, t, comp, S, w);
  if (isPillar(comp, c, rocks)) {
    const col = colCells(comp, c);
    let weak = col[0]; for (const q of col) if (T.cap[q.p.m] < T.cap[weak.p.m]) weak = q;
    const pcap = T.cap[weak.p.m] * T.pillarFactor, fail = pcap < w - EPS;
    return { c, pillar: true, d: 0, load: w, cap: pcap, fail, reason: fail ? 'crush' : null, crack: weak.p, top: t.p };
  }
  const d = S.length ? Math.max(1, Math.min(...S.map(s => Math.abs(c - s)))) : 1;
  const over = S.length > 0 && (c < Math.min(...S) || c > Math.max(...S));
  const load = w * (1 + T.spanStep * (d - 1)) * (over ? 2 : 1);
  let cap = T.cap[t.p.m];
  const counted = new Set([t.p.id]);
  for (let y = t.y - 1; y >= 0; y--) {
    const q = g.get(key(c, y)); if (!q || !comp.ids.has(q.id)) break;
    if (!counted.has(q.id) && q.m !== 'straw' && q.m !== 'rope') cap += T.cap[q.m];
    counted.add(q.id);
  }
  const fail = load > cap + EPS;
  return { c, pillar: false, d, over, load, cap, fail, reason: fail ? 'overload' : null, crack: t.p, top: t.p };
}

// The whole test, decided up front. Returns a plain object the show plays back.
export function runTest(pieces, cfg, ball) {
  const B = T.ball[ball]; if (!B) throw new Error('unknown ball: ' + ball);
  const out = { ball, boat: { blocked: boatBlockers(pieces, cfg).map(p => p.id) } };
  if (out.boat.blocked.length) { out.outcome = 'boat'; out.path = []; out.checks = []; out.summary = { outcome: 'boat', crack: null, fallen: 0 }; return out; }
  const pre = settle(pieces, cfg); out.pre = pre;
  const stay = pre.stay, g = gridOf(stay), rocks = rocksOf(cfg);
  const comps = components(stay, cfg), compOf = new Map(), sup = new Map();
  for (const k of comps) { sup.set(k, supports(k, cfg)); for (const q of k.pieces) compOf.set(q.id, k); }
  const ctx = { g, cfg, rocks, compOf, sup };
  const surf = [];
  for (let c = 0; c < cfg.G; c++) { const t = topOf(g, cfg, c); surf[c] = t ? { p: t.p, y: t.y } : (rocks.has(c) ? { rock: true, h: rocks.get(c) } : null); }
  const r = B.r, path = [], checks = [], seen = new Set(), dx = .02;
  let prev = null; out.outcome = 'pass';
  scan: for (let i = 0; cfg.START + i * dx <= cfg.END + 1e-9; i++) {
    const x = cfg.START + i * dx, e = envelope(surf, cfg, x, r);
    if (!e) { out.outcome = 'hole'; out.at = { x, y: prev ? prev.y : 0 }; break; }
    if (prev && (e.y - prev.y) / dx > 1.25) { out.outcome = 'wall'; out.at = { x: prev.x, y: prev.y }; break; }
    path.push({ x, y: e.y, c: e.c });
    for (const c of e.cs) {
      if (c < 0 || c >= cfg.G || seen.has(c)) continue;
      seen.add(c);
      const k = checkColumn(ctx, c, ball);
      if (!k) continue;
      checks.push({ c: k.c, load: k.load, cap: k.cap, d: k.d, pillar: k.pillar, fail: k.fail, m: k.crack.m, reason: k.reason });
      if (k.fail) {
        out.outcome = 'break'; out.at = { x, y: e.y }; out.crack = k.crack; out.check = k;
        out.after = settle(stay.filter(p => p.id !== k.crack.id), cfg);
        break scan;
      }
    }
    prev = { x, y: e.y };
  }
  out.path = path; out.checks = checks;
  out.summary = { outcome: out.outcome, crack: out.crack ? { x: out.crack.x, y: out.crack.y, m: out.crack.m } : null, fallen: (pre.fall.length ? pre.fall.reduce((n, f) => n + f.pieces.length, 0) : 0) + (out.after ? out.after.fall.reduce((n, f) => n + f.pieces.length, 0) : 0) };
  return out;
}
