// Direct stiffness solver adapted from the truss lab. Positive axial force is tension.
import { tuning } from '../v2/rules.js';

export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const jointOf = (build, id) => build.joints.find(j => j.id === id);
export const jointAt = (build, x, y) => build.joints.find(j => j.x === x && j.y === y);

const TOL = 1e-9;
export function solveTruss(model, loads = [], { selfWeight = true, materials = tuning().c.materials } = {}) {
  const nodes = model.joints, idx = new Map(), free = [];
  nodes.forEach((j, i) => { idx.set(j.id, i); if (!j.anchor) free.push(i); });
  const dofOf = new Map(); free.forEach((ni, k) => dofOf.set(ni, 2 * k));
  const n = free.length * 2;
  const geo = model.beams.map((bm) => {
    const A = nodes[idx.get(bm.a)], B = nodes[idx.get(bm.b)], L = distance(A, B), c = (B.x - A.x) / L, s = (B.y - A.y) / L;
    return { bm, ia: idx.get(bm.a), ib: idx.get(bm.b), L, c, s, k: materials[bm.mat].EA / L, cable: bm.mat === 'rope' };
  });
  // load vector: self weight (half of each beam to each end) + external point loads on joints
  const f = new Float64Array(n);
  const addF = (ni, fx, fy) => { const d = dofOf.get(ni); if (d === undefined) return; f[d] += fx; f[d + 1] += fy; };
  if (selfWeight) for (const g of geo) { const w = materials[g.bm.mat].w * g.L / 2; addF(g.ia, 0, -w); addF(g.ib, 0, -w); }
  for (const ld of loads) { const ni = idx.get(ld.node); if (ni !== undefined) addF(ni, ld.fx || 0, ld.fy || 0); }
  const active = geo.map(() => true);
  let u;
  for (let round = 0; round <= geo.length * 2; round++) {
    const K = new Float64Array(n * n);
    geo.forEach((g, m) => {
      if (!active[m]) return;
      const da = dofOf.get(g.ia), db = dofOf.get(g.ib), e = [g.c * g.c, g.c * g.s, g.s * g.s];
      const blk = [[e[0], e[1]], [e[1], e[2]]];
      const put = (d1, d2, sg) => { if (d1 === undefined || d2 === undefined) return; for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) K[(d1 + r) * n + d2 + c] += sg * g.k * blk[r][c]; };
      put(da, da, 1); put(db, db, 1); put(da, db, -1); put(db, da, -1);
    });
    const sol = ldlSolve(K, f, n);
    if (!sol.ok) {
      const ni = free[Math.floor(sol.dof / 2)];
      const big = Math.max(...sol.mode.map(Math.abs)), moving = free.filter((fi, k) => Math.hypot(sol.mode[2 * k], sol.mode[2 * k + 1]) > 1e-6 * big).map(fi => nodes[fi].id);
      return { stable: false, node: nodes[ni].id, dir: sol.dof % 2 ? 'y' : 'x', moving, force: {}, slack: slackSet(geo, active) };
    }
    u = sol.x;
    const disp = (ni) => { const d = dofOf.get(ni); return d === undefined ? [0, 0] : [u[d], u[d + 1]]; };
    let changed = false;
    geo.forEach((g, m) => {
      if (!g.cable) return;
      const [ax, ay] = disp(g.ia), [bx, by] = disp(g.ib), ext = (bx - ax) * g.c + (by - ay) * g.s;
      if (active[m] && g.k * ext < -1e-9) { active[m] = false; changed = true; }
      else if (!active[m] && ext > 1e-12) { active[m] = true; changed = true; }
    });
    if (!changed) {
      const force = {};
      geo.forEach((g, m) => {
        const [ax, ay] = disp(g.ia), [bx, by] = disp(g.ib);
        force[g.bm.id] = active[m] ? g.k * ((bx - ax) * g.c + (by - ay) * g.s) : 0;
      });
      return { stable: true, force, slack: slackSet(geo, active), u };
    }
  }
  return { stable: false, node: null, force: {}, slack: new Set() };
}
const slackSet = (geo, active) => new Set(geo.filter((g, m) => g.cable && !active[m]).map(g => g.bm.id));
// symmetric K: Gaussian elimination in natural order (LDL^T). A pivot that is ~0 compared with its own starting diagonal
// means that degree of freedom is not held by anything new: the joint can move (mechanism).
function ldlSolve(K0, f0, n) {
  const K = Float64Array.from(K0), f = Float64Array.from(f0), d0 = new Float64Array(n);
  for (let i = 0; i < n; i++) d0[i] = K[i * n + i];
  const scale = Math.max(1e-30, ...d0);
  for (let i = 0; i < n; i++) {
    const p = K[i * n + i];
    if (!(p > TOL * Math.max(d0[i], scale * 1e-6))) {   // mechanism: its shape (null vector) shows every dof that can move
      const x = new Float64Array(n); x[i] = 1;
      for (let j = i - 1; j >= 0; j--) { let t = 0; for (let k = j + 1; k <= i; k++) t += K[j * n + k] * x[k]; x[j] = -t / K[j * n + j]; }
      return { ok: false, dof: i, mode: x };
    }
    for (let r = i + 1; r < n; r++) {
      const a = K[r * n + i]; if (a === 0) continue;
      const m = a / p;
      for (let c = i; c < n; c++) K[r * n + c] -= m * K[i * n + c];
      f[r] -= m * f[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = f[i]; for (let c = i + 1; c < n; c++) s -= K[i * n + c] * x[c]; x[i] = s / K[i * n + i]; }
  return { ok: true, x };
}

export function newBuild(job) {
  return { joints: job.anchors.map((p, i) => ({ ...p, id: 'A' + i, anchor: true })), beams: [], next: 1, coins: 0 };
}

export function addBeam(build, a, point, mat, job) {
  const cfg = tuning().c;
  const m = cfg.materials[mat];
  if (!m || !job.tray.includes(mat) || !build.joints.includes(a)) return { error: 'joint' };
  const step = cfg.grid || .5;
  const x = Math.round(point.x / step) * step, y = Math.round(point.y / step) * step;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: 'area' };
  const existing = jointAt(build, x, y);
  if (!existing && (x < 0 || x > job.gap || y < job.minY || y > job.maxY)) return { error: 'area' };
  const b = existing || { x, y, id: 'J' + build.next };
  const length = distance(a, b);
  if (length < TOL || length > m.maxLen + TOL) return { error: 'length' };
  if (build.beams.some(e => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id))) return { error: 'duplicate' };
  if (build.beams.length >= cfg.maxBeams) return { error: 'limit' };
  const cost = Math.ceil(m.price * length - TOL);
  if (build.coins + cost > job.budget) return { error: 'budget' };
  const beam = { id: 'B' + build.next, a: a.id, b: b.id, mat, cost, length };
  return { beam, build: {
    joints: existing ? build.joints : [...build.joints, b],
    beams: [...build.beams, beam], coins: build.coins + cost, next: build.next + 1,
  } };
}

export function removeBeam(build, beam) {
  const beams = build.beams.filter(b => b !== beam);
  const used = new Set(beams.flatMap(b => [b.a, b.b]));
  return { ...build, beams, coins: build.coins - beam.cost, joints: build.joints.filter(j => j.anchor || used.has(j.id)) };
}

function roadPath(job, build) {
  const start = jointAt(build, 0, 0), end = jointAt(build, job.gap, 0);
  const roads = build.beams.filter(b => b.mat === 'road');
  const failed = new Set();
  function walk(a) {
    if (a === end) return [];
    if (failed.has(a.id)) return null;
    for (const beam of roads) {
      const other = beam.a === a.id ? beam.b : beam.b === a.id ? beam.a : null;
      if (!other) continue;
      const b = jointOf(build, other);
      if (b.x <= a.x) continue;
      const rest = walk(b);
      if (rest) return [{ a, b, beam }, ...rest];
    }
    failed.add(a.id);
    return null;
  }
  return walk(start);
}

function laneBlocks(job, a, b) {
  if (!job.lane) return false;
  const [left, right] = job.lane;
  const min = Math.min(a.x, b.x), max = Math.max(a.x, b.x);
  if (min > right || max < left) return false;
  const yAt = x => a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
  return (min === max ? Math.min(a.y, b.y) : Math.min(yAt(Math.max(min, left)), yAt(Math.min(max, right)))) < -TOL;
}

function liftFor(job, build, path, materials, angle) {
  if (!job.hinge) return null;
  const { a, b, beam } = path[0];
  if (a.x !== 0 || b.x < job.hinge.minSpan || Math.abs(b.y) > TOL) return null;
  const tower = jointAt(build, 0, job.hinge.height);
  if (!tower) return null;
  const rope = build.beams.find(e => e.mat === 'rope' && [e.a, e.b].includes(b.id) && [e.a, e.b].includes(tower.id));
  if (!rope) return null;
  const radians = angle * Math.PI / 180;
  const raised = { x: b.x * Math.cos(radians), y: b.x * Math.sin(radians) };
  const laneCentre = (job.lane[0] + job.lane[1]) / 2;
  if (raised.x >= laneCentre && raised.y * laneCentre / raised.x < job.hinge.clearance) return null;
  // Only the leaf (the first road) swings up. Any other stiff member on its moving end, besides the road it rests on,
  // locks it; so does a second rope that would have to stretch as the end rises.
  const next = path[1] && path[1].beam;
  const lock = build.beams.find(e => e !== beam && e !== next && e !== rope && [e.a, e.b].includes(b.id) &&
    (e.mat !== 'rope' || ((o) => distance(raised, o) > distance(b, o) + 1e-6)(jointOf(build, e.a === b.id ? e.b : e.a))));
  if (lock) return { locked: lock.id };
  const lever = tower.y * raised.x / distance(tower, raised);
  const tension = (materials.road.w * beam.length * raised.x / 2) / lever;
  return lever > TOL && tension <= materials.rope.T ? { beam: beam.id, rope: rope.id, tower, angle, tension } : null;
}

function memberUse(beam, solved, materials, moment) {
  const mat = materials[beam.mat], force = solved.force[beam.id], slack = solved.slack.has(beam.id);
  const axial = force === 0 ? 0 : Math.abs(force) / (force > 0 ? mat.T : mat.C);
  const bendingLoad = beam.mat === 'road' ? mat.w * beam.length ** 2 / 8 + moment : 0;
  const bending = bendingLoad > 0 ? bendingLoad / mat.M : 0;
  const sign = slack ? 'slack' : force > TOL ? 'tension' : force < -TOL ? 'compression' : 'neutral';
  return { force, ratio: Math.max(axial, bending), sign };
}

export function evaluate(job, build) {
  const cfg = tuning(), materials = cfg.c.materials;
  const path = roadPath(job, build);
  const result = { outcome: 'pass', path: path || [], samples: [], peak: {}, failure: null, lift: null };
  const fail = (outcome, beam, segment = 0, t = 0, extra = {}) => ({
    ...result, outcome, failure: { beam, segment, t, ...extra },
  });
  if (!path) {
    const partial = [];
    let a = jointAt(build, 0, 0);
    while (a) {
      const beam = build.beams.find(b => b.mat === 'road' && [b.a, b.b].includes(a.id) &&
        jointOf(build, b.a === a.id ? b.b : b.a).x > a.x);
      if (!beam) break;
      const b = jointOf(build, beam.a === a.id ? beam.b : beam.a);
      partial.push({ a, b, beam });
      a = b;
    }
    result.path = partial;
    const own = solveTruss(build, [], { materials });
    if (own.stable) {
      for (const beam of build.beams) result.peak[beam.id] = memberUse(beam, own, materials, 0);
    }
    return fail('hole', partial.at(-1)?.beam.id);
  }
  for (const beam of build.beams) {
    if (laneBlocks(job, jointOf(build, beam.a), jointOf(build, beam.b))) return fail('boat', beam.id);
  }
  const lift = liftFor(job, build, path, materials, cfg.c.liftAngle);
  if (lift && lift.locked) return fail('hinge', lift.locked, 0, 0, { locked: true });
  result.lift = lift;
  if (job.hinge && !result.lift) return fail('hinge', path[0].beam.id);
  const weight = cfg.ball[job.ball].w;
  // Axial forces are linear between road endpoints while the cable set holds.
  // Sample endpoints and the midpoint where bending peaks. Intermediate samples locate the first break.
  for (const [segment, { a, b, beam: road }] of path.entries()) {
    const subdivisions = Math.max(2, Math.ceil(cfg.c.samplesPerRoad / 2) * 2);
    for (let sample = 0; sample <= subdivisions; sample++) {
      const t = sample / subdivisions;
      const loads = [{ node: a.id, fy: -weight * (1 - t) }, { node: b.id, fy: -weight * t }];
      const solved = solveTruss(build, loads, { materials });
      if (!solved.stable) {
        const weak = build.beams.find(bm => bm.mat === 'road' && [bm.a, bm.b].includes(solved.node));
        return fail('wobbly', weak?.id || road.id, segment, t, { joint: solved.node });
      }
      const members = {};
      let worst;
      for (const beam of build.beams) {
        const moment = beam === road ? weight * t * (1 - t) * beam.length : 0;
        const member = memberUse(beam, solved, materials, moment);
        const { ratio } = member;
        members[beam.id] = member;
        if (!result.peak[beam.id] || ratio > result.peak[beam.id].ratio) result.peak[beam.id] = member;
        if (ratio > 1 + TOL && (!worst || ratio > worst.ratio)) worst = { id: beam.id, ratio };
      }
      result.samples.push({ segment, t, members });
      if (worst) return fail('break', worst.id, segment, t, { ratio: worst.ratio });
    }
  }
  return result;
}
