// Bridge v2 game controller: free build state, bag / coin limits, hammer weld, lever + edit, hint ladder, result message,
// saves. No DOM, no three.js. Pure logic over rules.js / jobs.js / solver.js; the shell (startGame from
// familycraft-play/engine/rooms/quest/vendor/shell.js) is injected, never imported. Patterns copied from v1 bridge/game.js.
//
// FLOW  build (place / erase / undo) -> weld() (hammer "เสร็จแล้ว") -> lever() / edit() -> endTest() restores the pre-test build, unwelded.
// API   createGame({band, job, attempt=0, shell, telemetry, now, index}) -> ctl
//   ctl.band, ctl.job, ctl.key (lesson id, e.g. b2 'thicken'), ctl.attempt, ctl.index
//   ctl.ball / ctl.balls / ctl.ballShown  the drawn ball (name), the balls in order, the text for the card.
//        Mystery jobs: ball null, balls null, ballShown '?' until the lever; revealed after it (same attempt = same ball).
//   ctl.pieces [{id,x,y,m,dir?}] (copies), ctl.left (bag blocks left, band a / coins left, band b / Infinity),
//   ctl.stockLeft {m: n} (per-material caps, e.g. a4 {stone:1}), ctl.welded, ctl.testing, ctl.result, ctl.hint, ctl.secretFound
//   place(x,y,m,dir?) -> {ok, id} | {ok:false, reason:'welded'|'tray'|'outside'|'occupied'|'limit', limit?:'bag'|'budget'|'stock', material?}
//   erase(id) -> {ok:true, piece, refund:{bag:1, stock?:m} (band a) | {coins:price} (band b)} | {ok:false, reason:'welded'|'missing'}
//   remove(id) -> bool (= erase, kept for the page)   undo() -> {ok:true, undid:'place'|'erase', id} | {ok:false}   ctl.canUndo
//        (history of place / erase, last first; refunds are exact; nothing while welded or testing)
//   weld() -> {welded:true, loose:[ids]} | null     edit() -> bool
//   lever() -> result | null (null unless welded and idle). result = {passed, outcome, ball, balls:[{ball,passed,outcome,res}], res,
//        why, broken_parts}. Several balls run in order on the same build; the first failing ball decides. 'wall' = stuck in the creek = fail.
//   endTest()   findSecret() -> bool (first find; ctl.sticker = the critter id, a sticker for the album, not a star)
//   finish() -> the v1 fc-bridge-result message (once; stars = how many of the three were got) | null   save()
//   ctl.hint = {step:'weak'|'idea'|'sketch', why, line:{th,en}, cells?:[{x,y}] (weak), key (idea),
//               cells:[{x,y,m,dir?}] + capStar2 (sketch: only the critical column of a solver build, jobs.hintSketch;
//               capStar2 = those cells are all that was missing, so star 3 is off for this job run)}
//   ctl.starGoals  the three goals for the card / HUD (jobs.starGoals)
//   ctl.starReasons [{star:1|2|3, got, why:{th,en}}] after a pass (null before): star 1 pass, star 2 at or under job.par
//        (band a blocks, band b coins), star 3 jobs.goalMet(job, build, {hintsUsed, tests}) (off after a capStar2 sketch;
//        hintsUsed counts idea / sketch hints, tests counts lever pulls).
// Also: nextJob(band, n), unlockedTray(band, bestJob), levelsFor(band), loadProgress(), saveProgress(shell), startBridgeShell(...), SAVE_KEY.
import { runTest, settle, cellsOf, canPlace, tuning } from './rules.js';
import { JOBS, ballsFor, hintSketch, goalMet, metricOf, starGoals, kitFor } from './jobs.js';
import { cost, bagUsed, stockUsed } from './solver.js';

export const SAVE_KEY = 'fc-quest-bridge2';
export const DAILY_INDEX = 8; // daily jobs run (and save best stars) outside the story range 0..7
const BAND_INDEX = { a: 0, b: 1, c: 2 };
const HINT_STEP = { replay: 'weak', highlight2: 'idea', show: 'sketch' };
const L = (th, en) => ({ th, en });
const clone = (o) => JSON.parse(JSON.stringify(o));

// Level definition for the shell: one goal, the job's extra star rule.
export function levelsFor(band) {
  const jobs = (JOBS[band] || JOBS.b);
  return (bi, i) => ({ kind: 'goal', target: 1, extra: jobs[i] ? jobs[i].extra : null });
}

// ---- saves: { v:2, progress:[band a, b, c shell progress], reached:{a:n, b:n} } under fc-quest-bridge2.
// reached[band] = the highest job number (1..8) the child has unlocked (passing job n unlocks n+1).
const store = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function cleanBand(entry) {
  if (!entry || typeof entry !== 'object') return undefined;
  const best = {};
  if (isObj(entry.best)) for (const [k, v] of Object.entries(entry.best)) {
    const n = Number(v);
    if (/^\d+$/.test(k) && Number.isFinite(n)) best[k] = Math.max(0, Math.min(3, Math.round(n)));
  }
  const recent = Array.isArray(entry.recent) ? entry.recent.filter(isObj).slice(-3).map(r => ({ easy: !!r.easy, helped: !!r.helped })) : [];
  return { best, recent };
}
// A damaged save keeps whatever is still readable, field by field, and never stops the game from opening.
export function cleanSave(j) {
  const progress = {}, reached = {};
  if (j && typeof j === 'object') {
    if (j.progress && typeof j.progress === 'object') for (const b of [0, 1, 2]) { const e = cleanBand(j.progress[b]); if (e) progress[b] = e; }
    if (isObj(j.reached)) for (const band of ['a', 'b', 'c']) {
      const n = Number(j.reached[band]);
      if (Number.isFinite(n) && n >= 1) reached[band] = Math.min(8, Math.floor(n));
    }
  }
  return { progress, reached };
}
export function loadProgress() {
  let j = null;
  try { j = JSON.parse(store().getItem(SAVE_KEY)); } catch (e) {}
  return cleanSave(j);
}
export function saveProgress(shell, reach) {
  try {
    const s = store(); if (!s) return;
    const stored = loadProgress(), reached = { ...stored.reached };
    if (reach && reach.band) reached[reach.band] = Math.max(reached[reach.band] || 1, Math.min(JOBS[reach.band].length, reach.job));
    const mine = cleanSave({ progress: shell.save() }).progress, progress = { ...stored.progress };
    for (const b of Object.keys(mine)) {
      const best = { ...((stored.progress[b] || {}).best || {}) };
      for (const [k, v] of Object.entries(mine[b].best)) best[k] = Math.max(best[k] || 0, v);
      progress[b] = { best, recent: mine[b].recent.length ? mine[b].recent : ((stored.progress[b] || {}).recent || []) };
    }
    s.setItem(SAVE_KEY, JSON.stringify({ v: 2, progress, reached }));
  } catch (e) {}
}
// Telemetry for the shell: forwards to the parent island when framed, else does nothing.
export function frameTelemetry() {
  return {
    room: 'sg-bridge',
    track(e, d) {
      try {
        if (globalThis.parent && globalThis.parent !== globalThis && globalThis.location)
          globalThis.parent.postMessage({ type: 'fc-track', e, d }, globalThis.location.origin);
      } catch (err) {}
    },
  };
}
export function startBridgeShell(startGame, { band, telemetry = frameTelemetry() }) {
  return startGame(telemetry, { game: 'bridge', band: BAND_INDEX[band] ?? 1, mode: 'solo', device: 'same', progress: loadProgress().progress }, levelsFor(band));
}

// The job after n (1-based) in the band, 'daily' after the last story job, null for anything else (daily job, bad n).
export function nextJob(band, n) {
  const len = (JOBS[band] || JOBS.b).length;
  if (!Number.isInteger(n) || n < 1 || n > len) return null;
  return n < len ? n + 1 : 'daily';
}
// The kit owned by the highest job reached (1-based, clamped to 1..8), ramps included even if that job is level
// (the page intersects it with the job's own tray).
export function unlockedTray(band, bestJob) { return kitFor(band === 'a' ? 'a' : 'b', bestJob); }

// Beaver idea lines by why (hint 2 never shows a layout).
const IDEA = {
  overload: L('ลองใช้ของที่แข็งกว่า หรือซ้อนอีกชั้นไว้ใต้ถนน หรือตั้งเสาค้ำ', 'Try a stronger block, a second layer under the road, or a pillar'),
  crush: L('เสาต้องแข็งพอ ลองเปลี่ยนก้อนที่แตกให้แข็งกว่า', 'A pillar must be strong too: swap the cracked block for a stronger one'),
  loose: L('เชือกต้องผูกติดฝั่งหรือเสาทั้งสองข้าง', 'A rope must be tied to a bank or a post at both ends'),
  hole: L('ยังมีช่องว่าง เติมถนนให้ต่อกันจากฝั่งถึงฝั่ง', 'There is a gap: join the road from bank to bank'),
  wall: L('ฝั่งสูงกว่า ลองใช้ทางลาดขึ้นไป', 'The bank is higher: try a ramp up'),
  'wall-low': L('ต่อถนนให้สูงเท่าฝั่งนะ', 'Build the road up level with the bank'),
  boat: L('เรือเป็ดต้องลอดได้ เว้นช่องใต้สะพานให้ว่าง', 'The duck boat must pass: keep the lane under the bridge clear'),
};
const WEAK = {
  overload: L('ตรงนี้ยังไม่แข็งแรงพอ', 'This part is not strong enough'),
  crush: L('เสาต้นนี้รับไม่ไหว', 'This pillar cannot hold it'),
  loose: L('เชือกเส้นนี้ยังไม่ได้ผูกให้แน่น', 'This rope is not tied at both ends'),
  hole: L('ตรงนี้ยังเป็นช่องว่าง บอลตกลงไป', 'There is a gap here, the ball fell in'),
  wall: L('บอลติดอยู่ในลำธาร ฝั่งสูงเกินไป', 'The ball is stuck in the creek: the bank is too high'),
  'wall-low': L('ถนนต่ำกว่าฝั่ง ต่อถนนให้สูงเท่าฝั่งนะ', 'The road is lower than the bank: build it up level with the bank'),
  boat: L('ตรงนี้ขวางเรือเป็ด', 'This blocks the duck boat'),
};
const SKETCH = L('ตรงนี้สำคัญ ลองสร้างแบบนี้ดูนะ', 'This part matters: try building it like this');

export function createGame({ band, job, attempt = 0, shell, telemetry = frameTelemetry(), now = Date.now, index, capped: startCapped = false }) {
  const track = (e, d) => { try { telemetry && telemetry.track && telemetry.track(e, d); } catch (err) {} };
  band = band === 'a' ? 'a' : 'b';
  attempt = attempt | 0;
  const cfg = job.cfg;
  const story = JOBS[band].findIndex(j => j.id === job.id);
  const idx = index ?? (story >= 0 ? story : DAILY_INDEX);
  const balls = ballsFor(job, attempt);
  const mystery = !!job.mystery;
  let pieces = [], seq = 0, welded = false, testing = false, snapshot = null, passBuild = null;
  let revealed = !mystery, last = null, hint = null, message = null, secretFound = false, capped = !!startCapped, reasons = null;
  let tests = 0, hintsUsed = 0;   // run state for the stateful star 3 goals (no-hint, both-balls)
  let history = [];   // [{t:'place', id} | {t:'erase', piece, index}], last = newest
  const t0 = now();
  shell.start(idx);

  const pr = () => tuning().price;
  const spent = () => cost(job, pieces);
  const bagLeft = () => (job.bag == null ? Infinity : job.bag - bagUsed(pieces));
  const coinsLeft = () => (job.budget == null ? Infinity : job.budget - spent());
  const left = () => (band === 'a' ? bagLeft() : coinsLeft());
  const stockLeft = () => { const o = {}; for (const m of Object.keys(job.stock || {})) o[m] = job.stock[m] - stockUsed(pieces, m); return o; };
  const outside = (p) => cellsOf(p).some(([x, y]) => x < 0 || x >= cfg.G || y < 0 || y >= cfg.ROWS);

  function cellsFor(res, pcs) {
    const seen = new Set(), out = [];
    const add = (x, y) => { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); out.push({ x, y }); } };
    if (res.outcome === 'break' && res.crack) for (const [x, y] of cellsOf(res.crack)) add(x, y);
    else if (res.outcome === 'boat') for (const id of res.boat.blocked) { const p = pcs.find(q => q.id === id); if (p) for (const [x, y] of cellsOf(p)) add(x, y); }
    else if (res.at) add(Math.max(0, Math.min(cfg.G - 1, Math.round(res.at.x))), Math.max(0, Math.min(cfg.HL, cfg.HR) - 1));
    return out;
  }
  // 'wall' splits: the ball stopped below the bank tops (road too low, e.g. blocks on the creek bed) = 'wall-low';
  // level with the near bank but the far bank is higher (needs a ramp) = 'wall'
  const lowWall = (res) => { const b = tuning().ball[res.ball]; return !!(res.at && b && res.at.y - b.r < Math.min(cfg.HL, cfg.HR) - .5 - 1e-6); };
  const whyOf = (res) => (res.outcome === 'break' ? (res.check && res.check.reason === 'loose' ? 'loose' : res.check && res.check.pillar ? 'crush' : 'overload')
    : res.outcome === 'wall' && lowWall(res) ? 'wall-low' : res.outcome);
  function makeHint(shellStep, res, pcs) {
    const step = HINT_STEP[shellStep] || 'sketch', why = whyOf(res);
    if (step === 'weak') return { step, why, cells: cellsFor(res, pcs), line: WEAK[why] || WEAK.overload };
    if (step === 'idea') return { step, why, key: job.key, part: res.crack ? res.crack.m : undefined, fault: cellsFor(res, pcs), line: IDEA[why] || IDEA.overload };
    const sk = hintSketch(job, res.ball, pcs, res);
    return { step, why, cells: sk.cells, fault: cellsFor(res, pcs), capStar2: sk.capStar2, line: SKETCH };
  }
  // the three stars of a passing build, with the reason for each (shown on the pass card)
  function starsOf(build) {
    const a = band === 'a', used = metricOf(job, build), par = job.par, g = job.goal || { th: '', en: '' };
    const s2 = par != null && used <= par, s3 = !capped && goalMet(job, build, { hintsUsed, tests });
    const unit = a ? ['ก้อน', 'blocks'] : ['เหรียญ', 'coins'];
    return [
      { star: 1, got: true, why: L('บอลถึงเส้นชัยแล้ว', 'Ball reached the goal') },
      { star: 2, got: s2, why: L(`ใช้ ${used} ${unit[0]} (เป้า ≤ ${par})`, `${a ? 'Used' : 'Spent'} ${used} ${unit[1]} (goal ≤ ${par})`) },
      { star: 3, got: s3, why: capped ? L('ภาพเฉลยถูกเปิดแล้ว', 'Answer hint was shown')
        : s3 ? L(g.th, g.en) : L('ยังไม่ได้: ' + g.th, 'Not yet: ' + g.en) },
    ];
  }
  function erase(id, record = true) {
    if (welded || testing) return { ok: false, reason: 'welded' };
    const index = pieces.findIndex(p => p.id === id);
    if (index < 0) return { ok: false, reason: 'missing' };
    const piece = pieces[index];
    pieces = pieces.filter(p => p.id !== id);
    if (record) history.push({ t: 'erase', piece, index });
    const refund = band === 'a' ? { bag: 1, ...(job.stock && job.stock[piece.m] != null ? { stock: piece.m } : {}) } : { coins: pr()[piece.m] || 0 };
    return { ok: true, piece: clone(piece), refund };
  }

  const ctl = {
    get band() { return band; },
    get job() { return job; },
    get key() { return job.key; },
    get attempt() { return attempt; },
    get index() { return idx; },
    get mystery() { return mystery; },
    get ball() { return revealed ? balls[0] : null; },
    get balls() { return revealed ? balls.slice() : null; },
    get ballShown() { return revealed ? balls.join('+') : '?'; },
    get pieces() { return clone(pieces); },
    get left() { return left(); },
    get spent() { return spent(); },
    get stockLeft() { return stockLeft(); },
    get welded() { return welded; },
    get testing() { return testing; },
    get result() { return last; },
    get hint() { return hint; },
    get capped() { return capped; },
    // The child asked for this hint: idea and answer hints count from here, an answer sketch turns star 3 off.
    useHint() {
      if (!hint || hint.used) return hint;
      hint.used = true;
      if (hint.step !== 'weak') hintsUsed++;
      if (hint.capStar2) capped = true;
      return hint;
    },
    get secretFound() { return secretFound; },
    get sticker() { return secretFound ? ((job.secret && job.secret.id) || 'snail') : null; },
    get starGoals() { return job.par != null && job.goal ? starGoals(job) : []; },
    get starReasons() { return reasons ? clone(reasons) : null; },
    get canUndo() { return !welded && !testing && history.length > 0; },

    place(x, y, m, dir) {
      if (welded || testing) return { ok: false, reason: 'welded' };
      if (!(job.tray || []).includes(m)) return { ok: false, reason: 'tray' };
      const p = { id: 'p' + (++seq), x, y, m };
      if (m === 'rampS' || m === 'rampL') p.dir = dir === 'L' ? 'L' : 'R';
      if (!Number.isInteger(x) || !Number.isInteger(y) || outside(p)) { seq--; return { ok: false, reason: 'outside' }; }
      if (!canPlace(pieces, cfg, p)) { seq--; return { ok: false, reason: 'occupied' }; }
      const next = pieces.concat([p]);
      if (job.stock && job.stock[m] != null && stockUsed(next, m) > job.stock[m]) { seq--; return { ok: false, reason: 'limit', limit: 'stock', material: m }; }
      if (job.bag != null && bagUsed(next) > job.bag) { seq--; return { ok: false, reason: 'limit', limit: 'bag', material: m }; }
      if (job.budget != null && cost(job, next) > job.budget) { seq--; return { ok: false, reason: 'limit', limit: 'budget', material: m }; }
      pieces = next;
      history.push({ t: 'place', id: p.id });
      return { ok: true, id: p.id };
    },
    erase(id) { return erase(id); },
    remove(id) { return erase(id).ok; },
    undo() {
      if (welded || testing || !history.length) return { ok: false };
      const h = history.pop();
      if (h.t === 'place') { erase(h.id, false); return { ok: true, undid: 'place', id: h.id }; }
      pieces = pieces.slice(0, h.index).concat([h.piece], pieces.slice(h.index));
      return { ok: true, undid: 'erase', id: h.piece.id };
    },
    weld() {
      if (welded || testing || message) return null;
      welded = true;
      const loose = [];
      for (const g of settle(pieces, cfg).fall) for (const p of g.pieces) loose.push(p.id);
      return { welded: true, loose };
    },
    edit() {
      if (testing || !welded) return false;
      welded = false; return true;
    },
    lever() {
      if (!welded || testing || message || (last && last.passed)) return null; // a pass locks the lever until finish()
      testing = true; snapshot = clone(pieces); revealed = true; tests++;
      const runs = [];
      for (const b of balls) { const res = runTest(pieces, cfg, b); runs.push({ ball: b, passed: res.outcome === 'pass', outcome: res.outcome, res }); if (!runs[runs.length - 1].passed) break; }
      const bad = runs.find(r => !r.passed), dec = bad || runs[runs.length - 1];
      const passed = !bad, res = dec.res;
      const broken = passed ? 0 : res.outcome === 'boat' ? res.boat.blocked.length : (res.summary ? res.summary.fallen : 0) + (res.crack ? 1 : 0);
      last = { passed, outcome: dec.outcome, ball: dec.ball, balls: runs, res, why: passed ? null : whyOf({ ...res, ball: dec.ball }), broken_parts: broken };
      track('bridge_test', { job: job.id, passed, broken_parts: broken, ball: dec.ball });
      if (passed) { passBuild = clone(pieces); hint = null; reasons = starsOf(passBuild); shell.right({ block: 'bridge' }); }
      else { const r = shell.wrong({ block: 'bridge' }); hint = makeHint(r.hint, { ...res, ball: dec.ball }, pieces); }
      return last;
    },
    endTest() {
      if (!testing) return;
      pieces = snapshot; snapshot = null; testing = false; welded = false;
    },
    findSecret() { const first = !secretFound; secretFound = true; return first; },
    finish() {
      if (message) return message;
      if (!last || !last.passed || !passBuild) return null;
      reasons = starsOf(passBuild);
      const n = reasons.filter(r => r.got).length;   // the shell counts 1 + extraMet + secretFound: feed it the same number
      const seconds = Math.round((now() - t0) / 1000);
      const out = shell.complete({ extraMet: n >= 2, secretFound: n >= 3 });
      ctl.save();
      track('level_complete', { room: 'sg-bridge', level: idx, stars: out.stars, seconds, hints: out.hints });
      message = { type: 'fc-bridge-result', job: job.id, band, passed: true, stars: out.stars, hints: out.hints, seconds, coins: tuning().wage };
      return message;
    },
    save() { saveProgress(shell, story >= 0 ? { band, job: story + 2 } : null); },
  };
  return ctl;
}
