// Bridge rules: pure physics, no DOM, no three.js. See README.md.
export const DEFAULTS = {
  cap: { straw: 1, wood: 4, stone: 8, rope: 6, iron: 12 },
  ball: { beach: { w: 1, d: 2 }, marble: { w: .5, d: .5 }, wood: { w: 3, d: 1 }, stone: { w: 6, d: 1 }, iron: { w: 10, d: 1 } },
  price: { straw: 0, wood: 2, stone: 4, rope: 1, iron: 6 },
  spanStep: .5,
  ropeStep: .25,
  wage: 10,
};

const EPS = 1e-9;
const clone = (o) => JSON.parse(JSON.stringify(o));
// Deep merge that keeps only finite, non-negative numbers (a bad admin value can never poison the physics).
const merge = (base, over) => {
  if (over && typeof over === 'object' && !Array.isArray(over)) {
    if (base !== undefined && (base === null || typeof base !== 'object')) return base;
    const out = base || {};
    for (const k of Object.keys(over)) { const v = merge(out[k], over[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  return (typeof over === 'number' && Number.isFinite(over) && over >= 0) ? over : base;
};

let T = clone(DEFAULTS);
// Merge a partial object over DEFAULTS. Not cumulative: setTuning({}) resets.
export function setTuning(t) { T = merge(clone(DEFAULTS), t || {}); }
export function tuning() { return clone(T); }

export function cost(build) {
  let c = 0;
  for (const p of build || []) c += T.price[p.m] || 0;
  return c;
}

// Run every ball of the job over the build. Pure: inputs are never mutated.
// Result ball entries: { ball, passed, x, reason, stress }. For a failed ball, x is the
// deck column where it failed; for reason 'hole' it is the first empty cell where it drops.
// A passed ball has x = W. stress = max stress seen along its route.
// Rules (R1-R4): deck parts form runs; supports are the banks (when a run touches them) and
// pillars. A run with no support is 'loose'; cells beyond the outermost support of a run are
// cantilevers (factor x2). Lower rows thicken a column only inside a run reaching supports at
// both ends. A pillar's capacity is its weakest block. Rope: ropeStep factor, never thickens (nor does straw: loose stacked straw is no stiffer beam),
// run must reach supports at both ends.
export function testBridge(job, build) {
  const W = job.gap, H = job.bank;
  const parts = new Map(); // "x,y" -> material (later duplicates win)
  for (const p of build || []) {
    if (p.x < 0 || p.x >= W || p.y < 0 || p.y > H) continue;
    parts.set(p.x + ',' + p.y, p.m);
  }
  const at = (x, y) => parts.get(x + ',' + y);
  const capOf = (m) => T.cap[m] || 0;

  const column = (x) => { // contiguous from the deck downward
    const col = [];
    for (let y = H; y >= 0; y--) { const m = at(x, y); if (!m) break; col.push({ y, m }); }
    return col;
  };

  const balls = [], path = [], broken = [];
  for (const name of job.balls || []) {
    const b = T.ball[name];
    if (!b) throw new Error('unknown ball: ' + name);

    // State snapshot for this ball.
    const pillar = new Set();
    for (let x = 0; x < W; x++) { const c = column(x); if (c.length === H + 1 && !c.some(q => q.m === 'rope')) pillar.add(x); }
    const runsOf = (y) => {
      const runs = [];
      for (let x = 0; x < W;) {
        if (!at(x, y)) { x++; continue; }
        let e = x; while (e + 1 < W && at(e + 1, y)) e++;
        runs.push([x, e]); x = e + 1;
      }
      return runs;
    };
    const bothEnds = ([a, e]) => (a === 0 || pillar.has(a)) && (e === W - 1 || pillar.has(e));
    const lowerOk = new Map(); // row -> Set of x in valid runs
    for (let y = 0; y < H; y++) {
      const ok = new Set();
      for (const r of runsOf(y)) if (bothEnds(r)) for (let x = r[0]; x <= r[1]; x++) ok.add(x);
      lowerOk.set(y, ok);
    }
    const deckInfo = new Map(); // x -> { sup:[], both, lo, hi }
    for (const r of runsOf(H)) {
      const sup = [];
      if (r[0] === 0) sup.push(-1);
      for (let x = r[0]; x <= r[1]; x++) if (pillar.has(x)) sup.push(x);
      if (r[1] === W - 1) sup.push(W);
      const info = { sup, both: bothEnds(r) };
      for (let x = r[0]; x <= r[1]; x++) deckInfo.set(x, info);
    }

    const res = { ball: name, passed: true, x: W, reason: null, stress: 0 };
    let x = 0;
    while (x < W) {
      const m = at(x, H);
      if (!m) { // run of empty deck cells
        let e = x; while (e < W && !at(e, H)) e++;
        if (e - x > b.d) { res.passed = false; res.x = x; res.reason = 'hole'; break; }
        x = e; continue;
      }
      const info = deckInfo.get(x), col = column(x);
      let stress, cap, fail = null, failY = H;
      if (!info.sup.length) { stress = b.w; cap = capOf(m); fail = 'loose'; }
      else if (m === 'rope') {
        const d = Math.min(...info.sup.map(s => Math.abs(x - s)));
        stress = b.w * (1 + T.ropeStep * (d - 1)); cap = capOf(m);
        if (!info.both) fail = 'loose';
        else if (stress > cap + EPS) fail = 'break';
      } else if (pillar.has(x)) {
        stress = b.w; cap = Math.min(...col.map(q => capOf(q.m)));
        const weak = col.find(q => capOf(q.m) < b.w - EPS);
        if (weak) { failY = weak.y; fail = (weak.y === H && weak.m === 'straw' && job.band === 'a') ? 'sag' : 'break'; }
      } else {
        const d = Math.min(...info.sup.map(s => Math.abs(x - s)));
        const over = x < Math.min(...info.sup) || x > Math.max(...info.sup);
        stress = b.w * (d <= 1 ? 1 : 1 + T.spanStep * (d - 1)) * (over ? 2 : 1);
        cap = capOf(m);
        for (const q of col) if (q.y < H && q.m !== 'rope' && q.m !== 'straw' && lowerOk.get(q.y).has(x)) cap += capOf(q.m);
        if (stress > cap + EPS) fail = (m === 'straw' && job.band === 'a') ? 'sag' : 'break';
      }
      path.push({ ball: name, x, stress, cap });
      res.stress = Math.max(res.stress, stress);
      if (fail) {
        res.passed = false; res.x = x; res.reason = fail;
        parts.delete(x + ',' + failY); broken.push({ x, y: failY }); // stays broken for later balls
        break;
      }
      x++;
    }
    balls.push(res);
  }
  return { passed: balls.every(b => b.passed), balls, broken, path };
}
