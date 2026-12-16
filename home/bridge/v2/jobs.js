// Bridge v2 story jobs (8 per band), the ball draw, the star goals, hint 3 and the daily jobs. Pure data + deterministic generators.
//
// A job: { id, band, lesson:{th,en}, cfg (rules.makeCfg), tray:[m] (its kit; no ramps when HL == HR), unlock?:[m] (new this job),
//          ball (story jobs: the fixed ball; mystery jobs: fixed but hidden until the lever) + pool:[ball] (story: [ball];
//          mystery: what the card shows as "?"; daily: one is drawn per attempt) | seq:[ball] (all, in order, on the same build),
//          mystery?:true (the child builds for the heaviest pool ball),
//          par (star 2: band a = blocks from the bag, band b = coins; at or under), goal {id, icon, th, en} (star 3, see GOALS / goalMet),
//          band a: bag (total blocks), spare = bag - par, stock?:{m:n} (per-material cap), band b: budget (coins),
//          extra: a {kind:'spare', min:spare} | b {kind:'budget', max:par} (the same star 2 rule in the v2 shape),
//          secret:{x, y<0, id} (the critter sticker: snail / frog / dragonfly), wrong:[pieces[]] (tempting builds that fail) }
// Pieces are { id, x, y, m, dir? } exactly as rules.js reads them. Every number below is proven by
// tests/v2-jobs.test.mjs (par = solver best, 3 stars reachable, >= 2 layouts in limits, wrong builds fail, lesson needed).
import { dailyC, storyC } from '../c/jobs-c.js';
import { makeCfg, tuning, components, supports, cellsOf } from './rules.js';
import { findSolution, findSolutions, withinLimits, cost, bagUsed, distinctLayouts } from './solver.js';

// Small deterministic PRNG. Copied from v1 bridge/jobs.js `seeded` (itself from familycraft-play/engine/rooms/quest/common.js):
// FNV-1a string hash seeding a mulberry32-style generator, so this folder stays self-contained.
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

// The kit a child owns by job n (one list per band, in tray order). A job's tray is its kit, minus the ramps when the
// two banks are level (a ramp on level banks can only make a bump).
const KIT_A = (n) => n <= 2 ? ['straw', 'wood'] : n <= 4 ? ['straw', 'wood', 'stone'] : ['straw', 'wood', 'stone', 'rampS'];
const KIT_B = (n) => n <= 2 ? ['wood', 'stone'] : n <= 4 ? ['wood', 'stone', 'plank'] : n === 5 ? ['wood', 'stone', 'plank', 'rope'] : ['wood', 'stone', 'plank', 'rope', 'rampS', 'rampL'];
// The kit owned by story job n (1..8) of the band: what has been unlocked so far, ramps included.
export function kitFor(band, n) { const k = Math.max(1, Math.min(8, Number.isInteger(n) ? n : 1)); return band === 'a' ? KIT_A(k) : KIT_B(k); }
const trayFor = (kit, c) => (c.HL === c.HR ? kit.filter(m => m !== 'rampS' && m !== 'rampL') : kit.slice());

// build helpers: [x, y, m, dir?] tuples -> pieces with ids
const B = (list) => list.map(([x, y, m, dir], i) => ({ id: 'w' + i, x, y, m, ...(dir ? { dir } : {}) }));
const row = (m, x0, x1, y) => { const o = []; for (let x = x0; x <= x1; x++) o.push([x, y, m]); return o; };
const cfg = (o) => makeCfg({ CH: [], ...o });
const L = (th, en) => ({ th, en });

// ---------------------------------------------------------------- stars
// Star 1: the ball reaches the goal box. Star 2: par (band a: blocks from the bag, band b: coins), at or under.
// Star 3: the job's lesson goal, a pure check on the build. Each goal has an icon id (art/bridge-v3, Task 2 draws them).
export const CRITTERS = ['snail', 'frog', 'dragonfly'];   // the sticker album ("creek friends"); one hides in each job
const rocksOf = (job) => new Map(((job.cfg && job.cfg.ROCKS) || []).map(r => [r.x, r.h]));
// Pillar columns: gap columns the road stands on from the creek bed (rules.js supports), creek rock columns excluded.
export function pillarColumns(job, pieces) {
  const c = job.cfg, rocks = rocksOf(job), s = new Set();
  for (const k of components(pieces || [], c)) if (k.grounded) for (const x of supports(k, c)) if (x >= 0 && x < c.G && !rocks.has(x)) s.add(x);
  // a post under a rope (solid from the creek bed up to the rope, rules.js ropeCheck) is a pillar too
  const at = new Map(); for (const p of pieces || []) for (const [x, y] of cellsOf(p)) at.set(x + ',' + y, p);
  for (let x = 0; x < c.G; x++) {
    if (rocks.has(x) || s.has(x)) continue;
    let y = 0; while (at.has(x + ',' + y) && at.get(x + ',' + y).m !== 'rope') y++;
    if (y > 0 && at.has(x + ',' + y)) s.add(x);
  }
  return [...s].sort((a, b) => a - b);
}
const count = (pieces, m) => pieces.filter(p => p.m === m).length;
// The plank star: every duck-lane column is crossed by a long plank that is the road there (the top piece of the
// column), so the plank really spans the lane. Without a lane: any plank on the road.
function plankOverLane(job, pieces) {
  const lane = (job.cfg && job.cfg.CH) || [], top = new Map();
  for (const p of pieces) for (const [x, y] of cellsOf(p)) if (!top.has(x) || top.get(x).y < y) top.set(x, { y, p });
  const onRoad = (p) => cellsOf(p).every(([x, y]) => top.get(x) && top.get(x).p === p && top.get(x).y === y);
  if (!lane.length) return pieces.some(p => p.m === 'plank' && onRoad(p));
  return lane.every(x => { const t = top.get(x); return !!t && t.p.m === 'plank' && onRoad(t.p); });
}
// icon = { base: a file id in art/bridge-v3 (goal-* or tray-*), badge: null | 'no' | 'only' | '1' | '2' (drawn by the UI) }
const I = (base, badge = null) => ({ base, badge });
const goal = (id, icon, th, en, test, stateful = false) => ({ id, icon, th, en, test, ...(stateful ? { stateful: true } : {}) });
export const GOALS = Object.fromEntries([
  goal('straw-only', I('tray-straw', 'only'), 'ใช้ฟางอย่างเดียว', 'Straw only', (j, p) => p.length > 0 && p.every(q => q.m === 'straw')),
  goal('no-straw', I('tray-straw', 'no'), 'ไม่ใช้ฟางเลย', 'No straw', (j, p) => count(p, 'straw') === 0),
  goal('no-stone', I('goal-no-stone'), 'ไม่ใช้หินเลย', 'No stone', (j, p) => count(p, 'stone') === 0),
  goal('one-stone', I('tray-stone', '1'), 'ใช้หินไม่เกิน 1 ก้อน', 'At most 1 stone', (j, p) => count(p, 'stone') <= 1),
  goal('two-stones', I('tray-stone', '2'), 'ใช้หินครบ 2 ก้อน', 'Use both stones', (j, p) => count(p, 'stone') === 2),
  goal('no-pillar', I('goal-one-pillar', 'no'), 'ไม่มีเสาค้ำ', 'No pillar', (j, p) => pillarColumns(j, p).length === 0),
  goal('one-pillar', I('goal-one-pillar'), 'เสาค้ำต้นเดียว', 'Just 1 pillar', (j, p) => pillarColumns(j, p).length === 1),
  goal('plank', I('goal-duck-lane'), 'ใช้คานยาวข้ามทางเรือ', 'Use a long plank over the duck lane', (j, p) => plankOverLane(j, p)),
  goal('both-rocks', I('goal-use-rock'), 'สะพานยืนบนก้อนหินทั้งสอง', 'Stand on both rocks', (j, p) => {
    const rk = (j.cfg.ROCKS || []); return rk.length > 0 && rk.every(r => p.some(q => cellsOf(q).some(([x, y]) => x === r.x && y === r.h))); }),
  goal('rope', I('tray-rope', 'only'), 'ใช้เชือก', 'Use rope', (j, p) => count(p, 'rope') >= 1),
  goal('no-rope', I('goal-no-rope'), 'ไม่ใช้เชือก', 'No rope', (j, p) => count(p, 'rope') === 0),
  goal('steep-ramp', I('tray-ramp-steep', 'only'), 'ใช้ทางลาดชัน', 'Use the steep ramp', (j, p) => count(p, 'rampS') >= 1),
  goal('long-ramp', I('tray-ramp-long', 'only'), 'ใช้ทางลาดยาว', 'Use the long ramp', (j, p) => count(p, 'rampL') >= 1),
  // stateful: read the run, not the build. hintsUsed = idea / sketch hints shown (2nd fail on), tests = lever pulls.
  goal('no-hint', I('goal-no-hint'), 'ผ่านโดยไม่ต้องใช้คำใบ้', 'Pass without a hint', (j, p, c) => c.hintsUsed === 0, true),
  // both-balls: the heavy-ball surprise on the first test is the lesson, so one repair is allowed (pass by test 2).
  goal('both-balls', I('goal-both-balls'), 'บอลทั้งสองลูกข้ามได้ ภายใน 2 ครั้ง', 'Both balls cross within 2 tests', (j, p, c) => c.tests <= 2, true),
].map(g => [g.id, g]));
const goalOf = (id) => { const g = GOALS[id]; return { id: g.id, icon: { ...g.icon }, th: g.th, en: g.en }; };
// Star 3 check. Pure. ctx = { hintsUsed, tests } of the run (stateful goals only); the default is a clean first-test
// pass, which is what the solver proofs assume.
export function goalMet(job, pieces, ctx) {
  const g = job && job.goal && GOALS[job.goal.id];
  const c = { hintsUsed: 0, tests: 1, ...(ctx && typeof ctx === 'object' ? ctx : {}) };
  return !!(g && Array.isArray(pieces) && g.test(job, pieces, c));
}
// Star 2 measure: band a counts blocks from the bag, band b counts coins.
export function metricOf(job, pieces) { return job.band === 'a' ? bagUsed(pieces || []) : cost(job, pieces || []); }
// The three star goals for the job card and the HUD (shown before building).
export function starGoals(job) {
  const a = job.band === 'a', n = job.par;
  return [
    { star: 1, icon: I('goal-flag'), th: 'บอลกลิ้งลงหลุมเส้นชัย', en: 'The ball rolls into the goal hole' },
    { star: 2, icon: I(a ? 'goal-bag' : 'goal-coin'), n, th: a ? `ใช้บล็อกไม่เกิน ${n} ก้อน` : `ใช้ไม่เกิน ${n} เหรียญ`, en: a ? `Use ${n} blocks or fewer` : `Spend ${n} coins or fewer` },
    { star: 3, icon: { ...job.goal.icon }, goal: job.goal.id, th: job.goal.th, en: job.goal.en },
  ];
}
// Solver proof of three stars: passing builds within the limits, at or under par, meeting the goal (cheapest first).
// ball: a name or a list run in order (default: the sequence, the heaviest mystery ball, or the fixed ball).
export function threeStarBuilds(job, ball, max = 4) {
  const want = ball ?? (job.seq ? job.seq : job.mystery ? heaviest(job) : job.ball);
  const lim = job.band === 'a' ? { bag: Math.min(job.bag ?? Infinity, job.par) } : { budget: Math.min(job.budget ?? Infinity, job.par) };
  return findSolutions(job, want, { ...lim, max: 400 }).filter(s => goalMet(job, s)).slice(0, max);
}

// ---------------------------------------------------------------- story jobs (audit Part 3 "Proposed harder ladder")
// Every number is proven by tests/v2-jobs.test.mjs: par = the solver's best, 3 stars reachable, >= 2 layouts in limits.
function a(n, o) {
  const c = cfg(o.cfg);
  return { id: 'a' + n, band: 'a', key: o.key, lesson: o.lesson, cfg: c, tray: trayFor(KIT_A(n), c), ...(o.unlock ? { unlock: o.unlock } : {}),
    ...(o.seq ? { seq: o.seq } : { ball: o.ball, pool: [o.ball] }), bag: o.bag, par: o.par, spare: o.bag - o.par, ...(o.stock ? { stock: o.stock } : {}),
    extra: { kind: 'spare', min: o.bag - o.par }, goal: goalOf(o.goal), secret: o.secret, wrong: o.wrong.map(B) };
}
function b(n, o) {
  const c = cfg(o.cfg);
  return { id: 'b' + n, band: 'b', key: o.key, lesson: o.lesson, cfg: c, tray: trayFor(KIT_B(n), c), ...(o.unlock ? { unlock: o.unlock } : {}),
    ball: o.ball, pool: o.pool || [o.ball], ...(o.mystery ? { mystery: true } : {}), budget: o.budget, par: o.par,
    extra: { kind: 'budget', max: o.par }, goal: goalOf(o.goal), secret: o.secret, wrong: o.wrong.map(B) };
}
const S = (x, id) => ({ x, y: -1, id });

const A = [
  a(1, { key: 'fill', lesson: L('เติมช่องให้เต็ม บอลจะได้กลิ้งข้าม', 'Fill the gap so the ball can roll across'),
    cfg: { G: 2, HL: 2, HR: 2 }, ball: 'marble', bag: 4, par: 2, goal: 'straw-only', secret: S(1, 'snail'),
    wrong: [[], [[0, 1, 'wood']], [[1, 1, 'wood']], [[0, 1, 'straw']]] }),
  a(2, { key: 'soft-hard', lesson: L('ฟางนุ่ม ไม้แข็ง', 'Straw is soft, wood is hard'),
    cfg: { G: 2, HL: 2, HR: 2 }, ball: 'wood', bag: 4, par: 2, goal: 'no-pillar', secret: S(0, 'frog'),
    wrong: [row('straw', 0, 1, 1), [[0, 1, 'straw'], [1, 1, 'wood']], [[0, 1, 'straw'], [1, 1, 'straw'], [0, 0, 'wood']]] }),
  a(3, { key: 'stone', lesson: L('ของใหม่! หินแข็งกว่าไม้ แต่มีแค่ 2 ก้อน', 'New! Stone is stronger than wood, but there are only 2'), unlock: ['stone'],
    cfg: { G: 4, HL: 2, HR: 2 }, ball: 'wood', bag: 5, par: 4, stock: { stone: 2 }, goal: 'no-pillar', secret: S(3, 'dragonfly'),
    wrong: [row('wood', 0, 3, 1)] }),
  a(4, { key: 'prop', lesson: L('หินมีก้อนเดียว ใช้เสาค้ำตรงกลาง', 'Only one stone: prop up the middle'),
    cfg: { G: 4, HL: 3, HR: 3 }, ball: 'wood', bag: 7, par: 6, stock: { stone: 1 }, goal: 'no-stone', secret: S(2, 'snail'),
    wrong: [row('wood', 0, 3, 2), [...row('wood', 0, 3, 2).filter(p => p[0] !== 1), [1, 2, 'stone']]] }),
  a(5, { key: 'ramp', lesson: L('ของใหม่! ทางลาดขึ้นฝั่งที่สูงกว่า', 'New! A ramp up to the higher bank'), unlock: ['rampS'],
    cfg: { G: 4, HL: 2, HR: 3 }, ball: 'wood', bag: 7, par: 6, stock: { stone: 1 }, goal: 'no-stone', secret: S(1, 'frog'),
    wrong: [[...row('wood', 0, 3, 1), [3, 2, 'rampS', 'R']], [...row('wood', 0, 3, 1).filter(p => p[0] !== 1), [1, 1, 'stone'], [3, 2, 'rampS', 'R']]] }),
  a(6, { key: 'count', lesson: L('นับให้พอดี ในถุงเหลือเผื่อแค่ก้อนเดียว', 'Count exactly: the bag has just one block to spare'),
    cfg: { G: 5, HL: 2, HR: 3 }, ball: 'wood', bag: 8, par: 7, stock: { stone: 2 }, goal: 'no-stone', secret: S(4, 'dragonfly'),
    wrong: [[...row('wood', 0, 4, 1), [4, 2, 'rampS', 'R']], [...row('straw', 0, 4, 1), [4, 2, 'rampS', 'R'], [2, 0, 'wood']], [...row('wood', 0, 4, 1), [2, 0, 'wood']]] }),
  a(7, { key: 'two-balls', lesson: L('บอลสองลูก: บอลชายหาด แล้วตามด้วยบอลหินที่หนักมาก', 'Two balls: the beach ball, then the heavy stone ball'),
    cfg: { G: 5, HL: 2, HR: 2 }, seq: ['beach', 'stone'], bag: 10, par: 8, stock: { stone: 2 }, goal: 'both-balls', secret: S(2, 'snail'),
    wrong: [row('wood', 0, 4, 1), [...row('wood', 0, 4, 1), [2, 0, 'wood']]] }),
  a(8, { key: 'own-bridge', lesson: L('สะพานของหนูเอง: ช่องกว้าง ฝั่งไม่เท่ากัน', 'Your own bridge: a wide gap and uneven banks'),
    cfg: { G: 6, HL: 2, HR: 3 }, ball: 'wood', bag: 12, par: 8, stock: { stone: 2 }, goal: 'one-stone', secret: S(3, 'frog'),
    wrong: [[...row('wood', 0, 5, 1), [5, 2, 'rampS', 'R']], [...row('straw', 0, 5, 1), [5, 2, 'rampS', 'R']]] }),
];

const Bj = [
  b(1, { key: 'budget', lesson: L('สะพานแรก ใช้เหรียญให้คุ้ม', 'First bridge: spend coins wisely'),
    cfg: { G: 3, HL: 2, HR: 2 }, ball: 'wood', budget: 14, par: 8, goal: 'no-pillar', secret: S(1, 'snail'),
    wrong: [[], row('wood', 0, 2, 1)] }),
  b(2, { key: 'thicken', lesson: L('บอลหนัก: ใช้ของแข็งกว่า หรือซ้อนอีกชั้นใต้ถนน', 'Heavy ball: a stronger material, or stack a second layer under the road'),
    cfg: { G: 4, HL: 3, HR: 3 }, ball: 'stone', budget: 27, par: 18, goal: 'no-stone', secret: S(0, 'frog'),
    wrong: [row('wood', 0, 3, 2)] }),
  b(3, { key: 'boat', lesson: L('ของใหม่! คานยาวข้ามทางเรือเป็ด', 'New! A long plank spans the duck boat lane'), unlock: ['plank'],
    cfg: { G: 5, HL: 3, HR: 3, CH: [2, 3], CLEAR: 2 }, ball: 'wood', budget: 24, par: 16, goal: 'plank', secret: S(4, 'dragonfly'),
    wrong: [[...row('wood', 0, 4, 2), [2, 0, 'wood'], [2, 1, 'wood']], row('wood', 0, 4, 2)] }),
  b(4, { key: 'rock', lesson: L('ก้อนหินในลำธารเป็นฐานฟรี', 'Creek rocks are free footing'),
    cfg: { G: 7, HL: 3, HR: 3, ROCKS: [{ x: 2, h: 1 }, { x: 5, h: 2 }] }, ball: 'wood', budget: 15, par: 13, goal: 'both-rocks', secret: S(4, 'snail'),
    wrong: [row('wood', 0, 6, 2)] }),
  b(5, { key: 'rope', lesson: L('ของใหม่! เชือกถูก แต่บอลหนักต้องมีเสาแบ่งเชือกเป็นสองช่วงสั้น ๆ', 'New! Rope is cheap, but a heavy ball needs a post that splits it into two short runs'), unlock: ['rope'],
    cfg: { G: 5, HL: 2, HR: 2 }, ball: 'stone', budget: 12, par: 8, goal: 'one-pillar', secret: S(3, 'frog'),
    wrong: [row('rope', 0, 4, 1), row('rope', 0, 3, 1), [...row('rope', 0, 4, 1), [1, 0, 'wood']]] }),
  b(6, { key: 'ramp-choice', lesson: L('ของใหม่! ทางลาดชันหรือยาว แบบไหนถูกกว่า', 'New! Steep or long ramp: which is cheaper?'), unlock: ['rampS', 'rampL'],
    cfg: { G: 5, HL: 2, HR: 3 }, ball: 'stone', budget: 20, par: 13, goal: 'no-hint', secret: S(2, 'dragonfly'),
    wrong: [[[0, 1, 'rope'], [1, 1, 'wood'], [2, 1, 'rope'], [3, 1, 'rope'], [4, 1, 'wood'], [1, 0, 'wood'], [4, 0, 'wood']]] }),
  b(7, { key: 'mystery', lesson: L('บอลปริศนา! สร้างให้รับบอลเหล็กได้', 'Mystery ball! Build for the iron ball'), mystery: true,
    cfg: { G: 5, HL: 3, HR: 3 }, pool: ['wood', 'stone', 'iron'], ball: 'iron', budget: 42, par: 36, goal: 'one-pillar', secret: S(3, 'snail'),
    wrong: [[[0, 2, 'rope'], [1, 2, 'rope'], [2, 2, 'wood'], [3, 2, 'rope'], [4, 2, 'rope'], [2, 0, 'wood'], [2, 1, 'wood']]] }),
  b(8, { key: 'everything', lesson: L('ทุกอย่างรวมกัน: เรือ ก้อนหิน บอลปริศนา', 'Everything: boat, rock, mystery ball'), mystery: true,
    cfg: { G: 6, HL: 4, HR: 4, CH: [2], CLEAR: 2, ROCKS: [{ x: 4, h: 3 }] }, pool: ['marble', 'wood', 'stone', 'iron'], ball: 'iron', budget: 48, par: 44, goal: 'no-pillar', secret: S(1, 'frog'),
    wrong: [
      [[0, 3, 'rope'], [1, 3, 'wood'], [2, 3, 'rope'], [3, 3, 'rope'], [4, 3, 'wood'], [5, 3, 'rope'], [1, 0, 'wood'], [1, 1, 'wood'], [1, 2, 'wood']],
      [...row('stone', 0, 5, 3), [2, 0, 'stone'], [2, 1, 'stone']],
    ] }),
];

export const JOBS = { a: A, b: Bj, get c() { return Array.from({ length: 8 }, (_, i) => storyC(i)); } };

// Heaviest ball of a job (what a mystery job must be built for).
export function heaviest(job) {
  const w = tuning().ball, list = job.seq || job.pool || [job.ball];
  return list.reduce((m, q) => (w[q].w > w[m].w ? q : m), list[0]);
}
// The ball for this attempt. Story jobs: always their fixed ball (job.ball; mystery jobs too, hidden by the UI until
// the lever); sequence jobs: the first ball (ballsFor gives all). Daily jobs: drawn from job id + attempt.
export function drawBall(job, attempt = 0) {
  if (job.seq) return job.seq[0];
  if (job.ball) return job.ball;
  const rnd = seeded('bridge2:' + job.id, attempt | 0);
  return job.pool[Math.floor(rnd() * job.pool.length) % job.pool.length];
}
// Balls run on the build for this attempt, in order.
export function ballsFor(job, attempt = 0) { return job.seq ? job.seq.slice() : [drawBall(job, attempt)]; }
// One full solver build (mystery: for the heaviest ball; sequence: for all of them). Test hook only: hint 3 never
// shows it (see hintSketch).
export function sketchFor(job, ball) {
  if (job.seq) return findSolution(job, job.seq);
  return findSolution(job, job.mystery ? heaviest(job) : ball);
}

// Hint 3: only the critical column of a solver build, never the whole build.
// The solver build closest to the child's (most pieces in common) is the target; its pieces the child has not placed
// are "missing". The fault columns come from the test result (the cracked piece, the hole / wall spot, the boat
// blockers); the missing pieces in the single nearest column are shown (deck + the pillar under it = a pillar outline).
// capStar2 = the shown pieces are ALL that is missing, i.e. following the sketch would finish the whole answer.
const keyOf = (p) => p.x + ',' + p.y + ',' + p.m + (p.dir || '');
function faultColumns(job, res) {
  const G = job.cfg.G, cl = (x) => Math.max(0, Math.min(G - 1, x));
  if (res && res.outcome === 'break' && res.crack) return cellsOf(res.crack).map(([x]) => cl(x));
  if (res && res.outcome === 'boat' && res.boat) return [...new Set((job.cfg.CH || []).map(cl))];
  if (res && res.at && Number.isFinite(res.at.x)) { const c = cl(Math.round(res.at.x)); return res.outcome === 'wall' ? [c, cl(c + 1)] : [c]; }
  return [Math.floor(G / 2)];
}
export function hintSketch(job, ball, pieces, res) {
  const want = job.seq ? job.seq : job.mystery ? heaviest(job) : ball;
  const sols = findSolutions(job, want, { max: 12 });
  if (!sols.length) return { cells: [], capStar2: false, size: 0 };
  const have = new Set((pieces || []).map(keyOf));
  let target = sols[0], best = -1;
  for (const s of sols) { const o = s.filter(p => have.has(keyOf(p))).length; if (o > best) { best = o; target = s; } }
  const miss = target.filter(p => !have.has(keyOf(p)));
  if (!miss.length) return { cells: [], capStar2: false, size: target.length };
  const F = faultColumns(job, res);
  const dist = (x) => Math.min(...F.map(f => Math.abs(x - f)));
  // the nearest column (ties: the lower column) that holds a missing piece
  let col = null;
  for (const p of miss) for (const [x] of cellsOf(p)) if (col === null || dist(x) < dist(col) || (dist(x) === dist(col) && x < col)) col = x;
  let shown = miss.filter(p => cellsOf(p).some(([x]) => x === col));
  if (shown.length >= target.length) shown = shown.slice(0, target.length - 1);   // never the whole build
  const cells = shown.map(p => ({ x: p.x, y: p.y, m: p.m, ...(p.dir ? { dir: p.dir } : {}) }));
  return { cells, capStar2: shown.length === miss.length, size: target.length };
}

// ---------------------------------------------------------------- daily jobs
// A fixed catalogue of small layouts per band, each with ONE ball (the daily keeps its layout and ball all day: a reload
// or a retry is a rematch of the same puzzle). The day picks a layout, its goal and the critter.
// par = the cheapest build for the ball; the limit is par + 25% (band a: at least par + 1 block, band b: at least
// par + 2 coins). Layouts with a single build inside the limit, or no goal reachable at par, are dropped.
// DAILY_INFO holds that check, done ahead of time (tests/v2-jobs.test.mjs recomputes every entry), so a cold start
// runs no solver at all: [par, limit, goals] per template index, null = dropped.
const DAILY_A = [], DAILY_B = [];
for (const G of [3, 4, 5]) for (const [HL, HR] of [[2, 2], [3, 3], [2, 3], [3, 2]]) for (const ball of ['beach', 'wood']) DAILY_A.push({ G, HL, HR, ball });
for (const G of [4, 5, 6, 7]) for (const k of ['flat2', 'flat3', 'up', 'lane', 'rock']) for (const ball of ['wood', 'stone']) {
  const o = { G, HL: k === 'flat2' || k === 'up' ? 2 : 3, HR: k === 'flat2' ? 2 : 3, ball };
  if (k === 'lane') o.CH = [Math.floor(G / 2)];
  if (k === 'rock') o.ROCKS = [{ x: Math.floor(G / 2), h: 1 }];
  DAILY_B.push(o);
}
export const DAILY_TEMPLATES = { a: DAILY_A, b: DAILY_B };
const DAILY_GOALS = { a: ['no-stone', 'one-stone', 'no-pillar', 'one-pillar', 'no-straw'], b: ['no-pillar', 'no-stone', 'one-pillar', 'no-rope', 'plank', 'rope', 'steep-ramp', 'long-ramp'] };
const GOAL_WEIGHT = { 'no-pillar': .6, 'no-straw': 2, rope: 2, 'no-stone': 2, 'one-stone': 1.2 };
const NEEDS = { plank: 'plank', rope: 'rope', 'steep-ramp': 'rampS', 'long-ramp': 'rampL' };
function dailyBase(bd, t, id) {
  const { ball, ...c } = t, cf = cfg(c);
  return { id, band: bd, daily: true, lesson: L('งานประจำวัน', 'Daily job'), cfg: cf, tray: trayFor(bd === 'a' ? KIT_A(8) : KIT_B(8), cf), ball, pool: [ball], wrong: [[]] };
}
// The check behind DAILY_INFO (slow: a solver run). Exported for the test that keeps the table honest.
export function dailyInfoOf(bd, i) {
  const t = (bd === 'a' ? DAILY_A : DAILY_B)[i], base = dailyBase(bd, t, 'daily-check');
  const sols = findSolutions(base, t.ball, { limits: false, max: 300 });
  if (!sols.length) return null;
  const par = metricOf(base, sols[0]);
  const limit = bd === 'a' ? { bag: Math.max(par + 1, Math.ceil(par * 1.25)) } : { budget: Math.max(par + 2, Math.ceil(par * 1.25)) };
  const job = { ...base, ...limit };
  const inLim = sols.filter(q => withinLimits(job, q));
  if (distinctLayouts(inLim, job) < 2) return null;
  const fit = [], plain = [];
  for (const id of DAILY_GOALS[bd]) {
    if (NEEDS[id] && !base.tray.includes(NEEDS[id])) continue;
    const t3 = GOALS[id].test;
    if (!inLim.some(q => metricOf(job, q) <= par && t3(job, q))) continue;
    (inLim.some(q => !t3(job, q)) ? fit : plain).push(id);
  }
  const goals = fit.length ? fit : plain;
  // band a: a layout whose only goal is "no pillar" is too plain a puzzle for a daily (and would crowd the others out)
  if (bd === 'a' && goals.length === 1 && goals[0] === 'no-pillar') return null;
  return goals.length ? [par, bd === 'a' ? limit.bag : limit.budget, goals] : null;
}
// GENERATED by dailyInfoOf for every template (default tuning). Regenerate after a rules / template change:
//   node -e "import('./familycraft-home/bridge/v2/jobs.js').then(m => console.log(JSON.stringify(m.dailyInfoTable())))"
export const DAILY_INFO = {
  a: [
    [3, 4, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    [3, 4, ['one-stone', 'no-pillar']],
    null,
    null,
    [3, 4, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    [4, 5, ['one-stone', 'no-pillar']],
    [3, 4, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    [3, 4, ['one-stone', 'no-pillar']],
    [4, 5, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
    null,
    null,
    [4, 5, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
    [4, 5, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
    [5, 7, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
    [5, 7, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
    [6, 8, ['no-stone', 'one-stone', 'no-pillar', 'one-pillar', 'no-straw']],
    null,
    [5, 7, ['no-stone', 'one-stone', 'no-pillar', 'no-straw']],
    null,
  ],
  b: [
    null,
    [7, 9, ['no-stone', 'one-pillar', 'rope']],
    null,
    [9, 12, ['no-stone', 'one-pillar', 'rope']],
    null,
    [12, 15, ['no-rope', 'plank', 'rope', 'steep-ramp', 'long-ramp']],
    null,
    null,
    null,
    [7, 9, ['no-pillar']],
    null,
    null,
    null,
    null,
    null,
    [13, 17, ['rope', 'steep-ramp']],
    null,
    [15, 19, ['no-stone', 'rope']],
    null,
    null,
    null,
    [12, 15, ['no-stone', 'rope']],
    null,
    [16, 20, ['no-stone', 'rope']],
    null,
    [14, 18, ['steep-ramp']],
    null,
    [16, 20, ['no-stone', 'rope']],
    null,
    [14, 18, ['one-pillar']],
    null,
    [13, 17, ['no-stone', 'rope']],
    null,
    [17, 22, ['no-stone', 'rope']],
    [9, 12, ['no-pillar', 'steep-ramp']],
    [18, 23, ['steep-ramp', 'long-ramp']],
    null,
    [17, 22, ['no-stone', 'rope']],
    null,
    [17, 22, ['no-stone', 'rope']],
  ],
};
export function dailyInfoTable() { return { a: DAILY_A.map((t, i) => dailyInfoOf('a', i)), b: DAILY_B.map((t, i) => dailyInfoOf('b', i)) }; }
const DEFAULT_TUNING = JSON.stringify(tuning());
const infoCache = new Map();
// Admin tuning that differs from the defaults falls back to the live check (cached per template + tuning).
function infoFor(bd, i) {
  const k = JSON.stringify(tuning());
  if (k === DEFAULT_TUNING) return DAILY_INFO[bd][i];
  const key = bd + i + k;
  if (!infoCache.has(key)) infoCache.set(key, dailyInfoOf(bd, i));
  return infoCache.get(key);
}
function dailyFrom(bd, i, id, rnd) {
  const info = infoFor(bd, i);
  if (!info) return null;
  const [par, lim, goals] = info, base = dailyBase(bd, (bd === 'a' ? DAILY_A : DAILY_B)[i], id);
  // weighted pick: goals that fit many layouts (no-pillar on short gaps, the rope family) weigh less, so no goal dominates
  const wsum = goals.reduce((n, q) => n + (GOAL_WEIGHT[q] ?? 3), 0);
  let r = rnd() * wsum, g = goals[goals.length - 1];
  for (const q of goals) { r -= GOAL_WEIGHT[q] ?? 3; if (r < 0) { g = q; break; } }
  const secret = S(Math.floor(rnd() * base.cfg.G), CRITTERS[Math.floor(rnd() * CRITTERS.length) % CRITTERS.length]);
  const job = { ...base, ...(bd === 'a' ? { bag: lim } : { budget: lim }), par, goal: goalOf(g), secret };
  if (bd === 'a') { job.spare = job.bag - par; job.extra = { kind: 'spare', min: job.spare }; }
  else job.extra = { kind: 'budget', max: par };
  return job;
}
// Daily job: seeded by band + dayKey; id 'daily-YYYY-MM-DD' (island contract). One layout + one ball per date.
export function dailyJob(band, dayKey) {
  if (band === 'c') return dailyC(dayKey);
  const bd = band === 'a' ? 'a' : 'b', id = 'daily-' + dayKey, list = bd === 'a' ? DAILY_A : DAILY_B;
  for (let t = 0; t < 30; t++) {
    const rnd = seeded(bd + ':' + dayKey, t);
    const job = dailyFrom(bd, Math.floor(rnd() * list.length), id, rnd);
    if (job) return job;
  }
  return dailyFallback(bd, id);
}
// Fallback: story job 4 of the band, re-labelled as the daily job (keeps its par, goal and ball; the daily limit rule).
export function dailyFallback(band, id) {
  const src = JOBS[band === 'a' ? 'a' : 'b'][3], j = { ...JSON.parse(JSON.stringify(src)), id, daily: true };
  if (j.band === 'a') { j.bag = Math.max(j.par + 1, Math.ceil(j.par * 1.25)); j.spare = j.bag - j.par; j.extra = { kind: 'spare', min: j.spare }; }
  else j.budget = Math.max(j.par + 2, Math.ceil(j.par * 1.25));
  return j;
}
