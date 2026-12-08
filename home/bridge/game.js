// Bridge game controller: build state, budget, test lock, hint ladder, result message. No DOM, no three.js.
// The page passes in a shell controller (startGame from /engine/rooms/quest/vendor/shell.js, see bridgeLevels /
// startBridgeShell below). See README.md.
import { testBridge, tuning } from './rules.js';
import { findSolution, playerCost, playerParts } from './solver.js';
import { JOBS } from './jobs.js';

const SAVE_KEY = 'fc-quest-bridge';
const BAND_INDEX = { a: 0, b: 1, c: 2 };
const keyOf = (p) => p.x + ',' + p.y;
const copy = (parts) => parts.map(p => ({ x: p.x, y: p.y, m: p.m }));
const HINT_STEP = { replay: 'weak', highlight2: 'suggest', show: 'ghost' };

// Level definition for the shell: one goal, the job's extra star rule.
export function bridgeLevels(band) {
  const jobs = JOBS[band === 'a' ? 'a' : 'b'];
  return (bi, i) => ({ kind: 'goal', target: 1, extra: jobs[i] ? jobs[i].extra : null });
}

export function loadProgress() {
  try { const j = JSON.parse(globalThis.localStorage.getItem(SAVE_KEY)); return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; }
}
export function saveProgress(shell) {
  try { globalThis.localStorage.setItem(SAVE_KEY, JSON.stringify(shell.save())); } catch (e) {}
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
// Convenience for the page: startGame is the function imported from shell.js.
export function startBridgeShell(startGame, { band, telemetry = frameTelemetry() }) {
  return startGame(telemetry, { game: 'bridge', band: BAND_INDEX[band] ?? 1, mode: 'solo', device: 'same', progress: loadProgress() }, bridgeLevels(band));
}

export function createBridgeGame({ band, job, shell, now = Date.now, index, telemetry = frameTelemetry() }) {
  const track = (e, d) => { try { telemetry && telemetry.track && telemetry.track(e, d); } catch (err) {} };
  band = band === 'a' ? 'a' : 'b';
  const price = () => tuning().price;
  const prefill = copy(job.prefill || []);
  const preKeys = new Set(prefill.map(keyOf));
  let mine = []; // the child's parts
  let t0 = now();
  let rolling = false, snapshot = null, last = null, message = null, secretFound = false, hint = null;
  const idx = index ?? Math.max(0, (JOBS[band] || []).findIndex(j => j.id === job.id));
  shell.start(idx);

  const build = () => prefill.concat(copy(mine));
  const spent = () => playerCost(job, build());
  const left = () => (job.budget == null ? Infinity : job.budget - spent());

  function weakCells(res) {
    const out = [], seen = new Set();
    const add = (x, y) => { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); out.push({ x, y }); } };
    for (const b of res.broken) add(b.x, b.y);
    const parts = build(), at = (x) => parts.some(p => p.x === x && p.y === job.bank);
    for (const b of res.balls) {
      if (b.passed) continue;
      if (b.reason === 'hole') add(b.x, job.bank);
      else if (b.reason === 'loose') {
        let s = b.x, e = b.x;
        while (s > 0 && at(s - 1)) s--;
        while (e < job.gap - 1 && at(e + 1)) e++;
        for (let x = s; x <= e; x++) add(x, job.bank);
      } else if (!res.broken.length) add(b.x, job.bank);
    }
    return out;
  }
  const missing = (sol) => sol.filter(p => !preKeys.has(keyOf(p)) && !build().some(q => q.x === p.x && q.y === p.y && q.m === p.m));

  function makeHint(kind, res) {
    const step = HINT_STEP[kind] || 'ghost';
    if (step === 'weak') {
      return { step, cells: weakCells(res), text: 'These parts are not strong enough. Try a stronger block or a pillar.', textTh: 'ตรงนี้ยังไม่แข็งแรงพอ ลองใช้ของที่แข็งกว่าหรือตั้งเสา' };
    }
    const sol = findSolution(job);
    if (step === 'suggest') {
      const need = sol ? missing(sol) : [];
      let cells = [], material = null, pillar = false;
      for (let x = 0; x < job.gap && !cells.length; x++) {
        const colp = sol ? sol.filter(p => p.x === x) : [];
        if (colp.length === job.bank + 1 && colp.every(p => p.m === colp[0].m && !preKeys.has(keyOf(p)))) {
          const m = colp.filter(p => need.some(n => n.x === p.x && n.y === p.y));
          if (m.length) { cells = copy(m); material = m[0].m; pillar = true; }
        }
      }
      if (!cells.length && need.length) { material = need[0].m; cells = copy(need.filter(p => p.m === material)); }
      return { step, cells, material, pillar, text: pillar ? `Try a ${material} pillar here.` : material ? `Try ${material} here.` : 'Look again at the bridge.',
        textTh: pillar ? 'ลองตั้งเสาตรงนี้' : material ? 'ลองใช้ของชิ้นนี้ตรงนี้' : 'ลองดูสะพานอีกครั้ง' };
    }
    return { step, cells: sol ? copy(sol.filter(p => !preKeys.has(keyOf(p)))) : [], text: 'Build it like this.', textTh: 'สร้างแบบนี้นะ' };
  }

  const ctl = {
    get band() { return band; },
    get job() { return job; },
    get parts() { return build(); },
    get spent() { return spent(); },
    get left() { return left(); },
    get rolling() { return rolling; },
    get hint() { return hint; },
    get lastResult() { return last; },
    get secretFound() { return secretFound; },
    place(x, y, m) {
      if (rolling) return { ok: false, reason: 'rolling' };
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= job.gap || y < 0 || y > job.bank) return { ok: false, reason: 'outside' };
      if (preKeys.has(x + ',' + y)) return { ok: false, reason: 'prefill' };
      if (!(job.tray || []).includes(m)) return { ok: false, reason: 'tray' };
      if (mine.some(p => p.x === x && p.y === y)) return { ok: false, reason: 'occupied' };
      if ((price()[m] || 0) > left()) return { ok: false, reason: 'budget' };
      mine.push({ x, y, m });
      return { ok: true };
    },
    remove(x, y) {
      if (rolling) return false;
      const n = mine.length;
      mine = mine.filter(p => !(p.x === x && p.y === y));
      return mine.length < n;
    },
    test() {
      if (rolling || message) return null;
      rolling = true; snapshot = build();
      const res = testBridge(job, snapshot);
      last = res;
      const bad = res.balls.find(b => !b.passed) || res.balls[res.balls.length - 1];
      track('bridge_test', { job: job.id, passed: !!res.passed, broken_parts: res.broken.length, ball: bad ? bad.ball : '' });
      if (res.passed) { hint = null; shell.right({ block: 'bridge' }); }
      else { const r = shell.wrong({ block: 'bridge' }); hint = makeHint(r.hint, res); }
      return res;
    },
    endTest() {
      if (!rolling) return;
      const pre = new Set(prefill.map(keyOf));
      mine = copy(snapshot.filter(p => !pre.has(keyOf(p))));
      snapshot = null; rolling = false;
    },
    findSecret() { const first = !secretFound; secretFound = true; return first; },
    finish() {
      if (message) return message;
      if (!last || !last.passed) return null;
      const parts = snapshot || build();
      const ex = job.extra || {};
      const hintsUsed = shell.level ? shell.level.hints : 0;
      let extraMet = false;
      if (ex.kind === 'noHint') extraMet = hintsUsed === 0;
      else if (ex.kind === 'budget') extraMet = playerCost(job, parts) <= ex.max;
      else if (ex.kind === 'parts') extraMet = playerParts(job, parts) <= ex.max;
      const out = shell.complete({ extraMet, secretFound });
      saveProgress(shell);
      track('level_complete', { room: 'sg-bridge', level: idx, stars: out.stars, seconds: Math.round((now() - t0) / 1000), hints: out.hints });
      message = { type: 'fc-bridge-result', job: job.id, band, passed: true, stars: out.stars, hints: out.hints,
        seconds: Math.round((now() - t0) / 1000), coins: tuning().wage };
      return message;
    },
  };
  return ctl;
}
