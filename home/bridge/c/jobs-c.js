import { makeCfg, tuning } from '../v2/rules.js';
import { TRUSS_DEFAULTS } from './tuning.js';
import { addBeam, evaluate, jointAt, newBuild } from './truss.js';

const L = (th, en) => ({ th, en });
const tower = TRUSS_DEFAULTS.jobs.c6.towers;
const specs = [
  { ball: 'beach', idea: 'c-drag' },
  { ball: 'beach', idea: 'c-triangle' },
  { ball: 'wood', idea: 'c-triangle' },
  { ball: 'wood', idea: 'c-over', level: true },
  { ball: 'iron', iron: true, idea: 'c-iron' },
  { ball: 'beach', iron: true, rope: true, idea: 'c-cable' },
  { ball: 'wood', iron: true, tallBoat: true, idea: 'c-over' },
  { ball: 'wood', rope: true, drawbridge: true, idea: 'c-hinge' },
];

export function storyC(index) {
  const spec = specs[index], id = 'c' + (index + 1);
  const options = tuning().c;
  const { gap, towers, anchorDepth = 1, laneLeft, laneRight, hingeSpan, hingeClearance, ...balance } = options.jobs[id];
  const { bankHeight, rows, buildDepth, buildHeight, rockDepth } = options.stage;
  const lane = laneLeft == null ? null : [laneLeft, laneRight];
  const hinge = spec.drawbridge ? { height: towers, minSpan: hingeSpan, clearance: hingeClearance } : null;
  const anchors = [0, gap].flatMap(x => [{ x, y: 0 }, { x, y: -anchorDepth }, ...(towers ? [{ x, y: towers }] : [])]);
  if (id === 'c3' || id === 'c5') anchors.push({ x: gap / 2, y: -rockDepth, rock: true });
  const job = {
    ...spec, ...balance, gap, towers, lane, hinge, id, band: 'c', anchors, minY: -buildDepth, maxY: towers || buildHeight,
    tray: ['road', ...(index ? ['wood'] : []), ...(spec.iron ? ['iron'] : []), ...(spec.rope ? ['rope'] : [])],
    cfg: makeCfg({
      G: gap, HL: bankHeight, HR: bankHeight, ROWS: rows, CH: lane ? [(laneLeft + laneRight) / 2 - .5] : [], CLEAR: bankHeight,
      ROCKS: anchors.filter(a => a.rock).map(a => ({ x: a.x - .5, h: bankHeight - rockDepth })),
    }),
    secret: { x: gap - 1, id: ['snail', 'frog', 'dragonfly'][index % 3] },
  };
  // Uncle's score: coins + beams of the cheapest authored design that earns all three stars (a score to beat).
  job.ref = null;
  for (const layout of layouts[id] || []) {
    try {
      const b = buildFrom(job, layout);
      if (starsC(job, b, evaluate(job, b).outcome === 'pass').every(r => r.got) && (!job.ref || b.coins < job.ref.coins))
        job.ref = { coins: b.coins, beams: b.beams.length };
    } catch { }
  }
  return job;
}

const beam = (x, y, u, v, mat = 'wood') => [x, y, u, v, mat];
const roads = (...xs) => xs.slice(1).map((x, i) => beam(xs[i], 0, x, 0, 'road'));
const triangle = (x, y, gap) => [beam(0, 0, x, y), beam(gap, 0, x, y), beam(x, y, x, 0)];
const rope = (x, y, u, v) => beam(x, y, u, v, 'rope');
const stayed = (a, b) => [...roads(0, a, 3, b, 6),
  rope(0, tower, a, 0), rope(6, tower, b, 0), rope(0, tower, 3, 0), rope(6, tower, 3, 0)];
const swing = x => [...roads(0, x, 3), rope(0, tower, x, 0), rope(3, tower, x, 0)];

const layouts = {
  c1: [roads(0, 2), [beam(0, 0, 1, .5, 'road'), beam(2, 0, 1, .5, 'road')]],
  c2: [[...roads(0, 1.5, 3), beam(0, -1, 1.5, 0)], [...roads(0, 1.5, 3), beam(3, -1, 1.5, 0)]],
  c3: [[...roads(0, 2, 4), beam(2, -1, 2, 0)],
    [...roads(0, 2, 4), beam(0, 0, 1, 1), beam(4, 0, 3, 1), beam(1, 1, 3, 1),
      beam(1, 1, 2, 0), beam(3, 1, 2, 0)],
    [...roads(0, 1, 3, 4), beam(1, 0, 2, -1), beam(2, -1, 3, 0)]],
  c4: [[...roads(0, 1.5, 3), ...triangle(1.5, 1, 3)],
    [...roads(0, 1.5, 3), ...triangle(1.5, .5, 3)]],
  c5: [[...roads(0, 2, 4), beam(2, -1, 2, 0, 'iron')],
    [...roads(0, 2, 4), beam(0, -1.5, 2, 0, 'iron'), beam(4, -1.5, 2, 0, 'iron')]],
  c6: [stayed(1.5, 4.5), stayed(2, 4)],
  c7: [[...roads(0, 2, 4), beam(0, 1.5, 2, 1.5), beam(4, 1.5, 2, 1.5), beam(2, 1.5, 2, 0), beam(0, 0, 2, 1.5, 'iron')],
    [...roads(0, 2, 4), beam(0, 1.5, 2, 0, 'iron'), beam(4, 1.5, 2, 0, 'iron')]],
  c8: [swing(1.5), swing(2)],
};
// A short plank on its own, unsupported roads, and job-specific misconceptions.
const naive = {
  c1: roads(0, 1),
  c2: [...roads(0, 1.5, 3), beam(0, -1, 1.5, -1), beam(1.5, 0, 1.5, -1)],
  c3: roads(0, 2, 4),
  c4: [...roads(0, 1.5, 3), beam(0, -1, 1.5, 0)],
  c5: [...roads(0, 2, 4), beam(2, -1, 2, 0)],
  c6: roads(0, 1.5, 3, 4.5, 6),
  c7: [...roads(0, 2, 4), beam(2, 0, 2, -1)],
  c8: roads(0, 1.5, 3),
};

export const solutionC = job => layouts[job.template || job.id]?.[0] || [];
export const solutionsC = job => layouts[job.template || job.id] || [];
export const naiveC = job => naive[job.template || job.id];

export function buildFrom(job, layout) {
  let build = newBuild(job);
  const pending = layout.slice();
  while (pending.length) {
    const index = pending.findIndex(([x, y, u, v]) => jointAt(build, x, y) || jointAt(build, u, v));
    if (index < 0) throw new Error('Disconnected layout for ' + job.id);
    const [x, y, u, v, mat] = pending.splice(index, 1)[0];
    const a = jointAt(build, x, y), b = jointAt(build, u, v);
    const added = a ? addBeam(build, a, { x: u, y: v }, mat, job) : addBeam(build, b, { x, y }, mat, job);
    if (added.error) throw new Error(job.id + ': ' + added.error + ' for ' + [x, y, u, v, mat].join(','));
    build = added.build;
  }
  return build;
}

const dailySeeds = [1, 2, 3, 5, 6];
// The daily: one template + ball per date, the same on every reload and every device (no clock in the check).
// A ball variant is used only when every reference layout of the template carries it; the answer is cached per
// template + ball + tuning (5 x 3 combinations), so a cold start checks at most one of them.
const dailyOk = new Map();
function dailyVerified(base, ball) {
  const key = base.id + ':' + ball + ':' + JSON.stringify(tuning().c) + JSON.stringify(tuning().ball);
  if (!dailyOk.has(key)) {
    const candidate = { ...base, ball };
    let ok;
    try { ok = solutionsC(base).every(layout => evaluate(candidate, buildFrom(candidate, layout)).outcome === 'pass'); } catch { ok = false; }
    dailyOk.set(key, ok);
  }
  return dailyOk.get(key);
}
export function dailyC(day) {
  let hash = 2166136261;
  for (const ch of day) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const seed = dailySeeds[(hash >>> 0) % dailySeeds.length];
  const base = storyC(seed);
  const ball = ['beach', 'wood', 'stone'][(hash >>> 8) % 3];
  return { ...base, ...(dailyVerified(base, ball) ? { ball } : {}), template: base.id, id: 'daily-' + day, daily: true };
}

export function goalsC(job) {
  const lv = !!job.level;
  return [
    { star: 1, icon: { base: 'goal-flag' }, ...L('ข้ามได้', 'Cross the creek') },
    { star: 2, icon: { base: 'goal-coin' }, n: job.par, ...L('≤ ' + job.par + ' เหรียญ', '≤ ' + job.par + ' coins') },
    { star: 3, icon: { base: 'tray-beam-wood' }, n: job.beamGoal, ...(lv ? { level: true } : {}),
      ...(lv ? L('ถนนเรียบ ค้ำจากด้านบน ไม่เกิน ' + job.beamGoal + ' คาน', 'Flat road braced from above, ≤ ' + job.beamGoal + ' beams')
        : L('ไม่เกิน ' + job.beamGoal + ' คาน', '≤ ' + job.beamGoal + ' beams')) },
  ];
}
// job.level (C4): star 3 also needs a flat road (every road beam at y 0) and nothing under it (no joint below y 0),
// so the bracing has to go overhead: the C2 peaked arch or a low brace beside the duck lane still pass, without star 3.
export function levelAbove(build) {
  const at = new Map(build.joints.map(j => [j.id, j]));
  return build.beams.every(b => { const p = at.get(b.a), q = at.get(b.b); if (!p || !q) return false;
    return p.y >= -1e-9 && q.y >= -1e-9 && (b.mat !== 'road' || (Math.abs(p.y) < 1e-9 && Math.abs(q.y) < 1e-9)); });
}

export function starsC(job, build, passed, sketchShown = false) {
  const earned = [passed, passed && build.coins <= job.par,
    passed && !sketchShown && build.beams.length <= job.beamGoal && (!job.level || levelAbove(build))];
  return goalsC(job).map(({ star, th, en }, i) => ({ star, got: earned[i], why: L(th, en) }));
}
