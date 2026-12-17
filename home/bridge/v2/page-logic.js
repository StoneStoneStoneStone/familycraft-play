// Bridge v2 page helpers (bridge.html): band / language / job choice, wage rule, ramp placement, new-item intro memory,
// attempt counter. Pure (storage is passed in, every access guarded); no DOM, no three.js. Tested in
// tests/v2-page-logic.test.mjs. pickBand / pickLang / dayKeyOf / wageDue are copied from v1 bridge/page-logic.js (v1 stays as is).
import { JOBS, dailyJob } from './jobs.js';
import { cellsOf, canPlace, components, BALL_LABELS } from './rules.js';
import { DAILY_INDEX } from './game.js';

export { DAILY_INDEX };
export const SEEN_KEY = 'fc-bridge2-seen';        // { a: [materials introduced], b: [...] }
export const ATTEMPT_KEY = 'fc-bridge2-attempt';  // { jobId: visits so far } -> the ball draw for this visit
const BAND_INDEX = { a: 0, b: 1, c: 2 };

const read = (s, k) => { try { return s ? s.getItem(k) : null; } catch (e) { return null; } };
const write = (s, k, v) => { try { if (s) s.setItem(k, v); } catch (e) {} };
const unjson = (v) => { if (v == null) return null; try { return JSON.parse(v); } catch (e) { return v; } };
const obj = (v) => { const o = unjson(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };

// Choose from the URL, the saved band, or the default.
export function pickBand(params, storage) {
  const b = ((params.get('band') || unjson(read(storage, 'fc-band')) || 'b') + '').toLowerCase();
  return { band: ['a', 'b', 'c'].includes(b) ? b : 'b', soon: false };
}
// ?lang=th|en, else the island's setting (localStorage fc-lang, JSON), else th.
export function pickLang(params, storage) {
  const l = params.get('lang') || unjson(read(storage, 'fc-lang'));
  return l === 'en' ? 'en' : 'th';
}
export function dayKeyOf(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function firstUnpassed(band, progress) {
  const best = (progress && progress[BAND_INDEX[band]] && progress[BAND_INDEX[band]].best) || {};
  for (let i = 0; i < JOBS[band].length; i++) if (!((best[i] || 0) >= 1)) return i;
  return null;
}
// ?job=1..8 | daily, else the first story job not passed yet (shell progress from game.js loadProgress().progress);
// when every story job is passed, the daily job.
export function pickJob({ band, jobParam, progress, dayKey = dayKeyOf() }) {
  const jobs = JOBS[band];
  const daily = () => ({ job: dailyJob(band, dayKey), index: DAILY_INDEX, daily: true });
  if (jobParam === 'daily') return daily();
  const n = parseInt(jobParam, 10);
  if (n >= 1 && n <= jobs.length) return { job: jobs[n - 1], index: n - 1, daily: false };
  const i = firstUnpassed(band, progress);
  return i == null ? daily() : { job: jobs[i], index: i, daily: false };
}
// Should the pass card promise the wage? A story job whose saved best was 0 before this pass, or a daily job not yet
// paid today (localStorage fc-bridge-daily-paid = dayKey). The posted fc-bridge-result is unchanged either way.
export function wageDue({ daily, prevBest = 0, paidDay = null, dayKey = dayKeyOf() }) {
  if (!daily) return !((prevBest || 0) >= 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidDay || '')) return true;
  return dayKey > paidDay;
}

// The piece covering cell (x, y), or null.
export function pieceAt(pieces, x, y) {
  for (const p of pieces || []) if (cellsOf(p).some(([u, v]) => u === x && v === y)) return p;
  return null;
}

// Ramp placement. A ramp sits on top of the surface it starts from: tapped anywhere in a column it drops down until its
// LOW edge rests on something (a piece or a rock right under the low cell, or the bank / a piece / a rock just beside the
// low edge one row down). The creek bed does not count (a ramp under water makes no road). Returns
// { ok:true, x, y, snapped } (snapped = it moved down from the tapped row) or { ok:false, reason:'occupied'|'air'|'outside' }.
export function rampSpot(pieces, cfg, x, y, m, dir) {
  const len = m === 'rampL' ? 2 : 1;
  if (x > cfg.G - len) x = cfg.G - len;
  if (x < 0 || y < 0 || y >= cfg.ROWS) return { ok: false, reason: 'outside' };
  const rocks = new Map((cfg.ROCKS || []).map(r => [r.x, r.h]));
  const occ = new Set(); for (const p of pieces || []) for (const [u, v] of cellsOf(p)) occ.add(u + ',' + v);
  const solid = (cx, cy) => {
    if (cy < 0) return false;                       // the bed is not a ramp's footing
    if (cx < 0) return cy < cfg.HL;
    if (cx >= cfg.G) return cy < cfg.HR;
    return (rocks.get(cx) || 0) > cy || occ.has(cx + ',' + cy);
  };
  const lowX = dir === 'L' ? x + len - 1 : x, side = dir === 'L' ? 1 : -1;
  const p = (yy) => ({ x, y: yy, m, dir: dir === 'L' ? 'L' : 'R' });
  // resting only on a corner beside it, the ramp must also share an edge with something that holds it: the bank side,
  // a creek rock, or a grounded piece (else the weld finds it loose)
  const grounded = new Set(); for (const c of components(pieces || [], cfg)) if (c.grounded) for (const q of c.pieces) for (const [u, v] of cellsOf(q)) grounded.add(u + ',' + v);
  const held = (cx, cy) => cy >= 0 && (cx < 0 ? cy < cfg.HL : cx >= cfg.G ? cy < cfg.HR : (rocks.get(cx) || 0) > cy || grounded.has(cx + ',' + cy));
  const edgeHeld = (yy) => cellsOf(p(yy)).some(([cx, cy]) => held(cx - 1, cy) || held(cx + 1, cy) || held(cx, cy - 1) || held(cx, cy + 1));
  if (!canPlace(pieces || [], cfg, p(y))) return { ok: false, reason: 'occupied' };
  for (let yy = y; yy >= 0; yy--) {
    if (!canPlace(pieces || [], cfg, p(yy))) break;
    if (solid(lowX, yy - 1) || (solid(lowX + side, yy - 1) && edgeHeld(yy))) return { ok: true, x, y: yy, snapped: yy !== y };
  }
  return { ok: false, reason: 'air' };
}

// "ของใหม่!" intro: tray materials of this job the child has not been introduced to yet in this band. The band's first
// job tray is the starting kit (never introduced). Storage broken or junk -> everything new (the card shows again).
export function newItems(band, tray, storage) {
  const base = (JOBS[band] || JOBS.b)[0].tray;
  const seen = obj(read(storage, SEEN_KEY))[band];
  const list = Array.isArray(seen) ? seen : [];
  return (tray || []).filter(m => !base.includes(m) && !list.includes(m));
}
export function markSeen(band, items, storage) {
  const all = obj(read(storage, SEEN_KEY)), list = Array.isArray(all[band]) ? all[band] : [];
  all[band] = [...new Set(list.concat(items || []))];
  write(storage, SEEN_KEY, JSON.stringify(all));
}
// The attempt number for this visit of a job (0 on the first visit): the ball is drawn from job id + attempt, so a retry
// within the visit keeps its ball and a replay draws again.
export function nextAttempt(jobId, storage) {
  const all = obj(read(storage, ATTEMPT_KEY)), n = Number.isInteger(all[jobId]) && all[jobId] >= 0 ? all[jobId] : 0;
  all[jobId] = n + 1; write(storage, ATTEMPT_KEY, JSON.stringify(all));
  return n;
}

// Uncle Beaver's line for hint 2 (ctl.hint {step:'idea', why, key}): a pure choice by why, then by the job's lesson key.
// overload: second block under the road on 'thicken', a prop on 'prop', the creek rock on 'rock', else something stronger.
// hole -> hi7 (fill the hole), boat -> hi8 (keep the lane clear; k1 stays the immediate bonk line), loose -> hi5 for a rope, hi9 for another block. Null when there is no idea hint.
// The far bank is higher: a ramp idea (hi4) only when the tray has a ramp, else "build the road up" (hi10). Road too low: hi10.
const hasRamp = (tray) => (tray || []).some(m => m === 'rampS' || m === 'rampL');
export function ideaLine(h, tray) {
  if (!h || h.step !== 'idea') return null;
  if (h.why === 'wall') return hasRamp(tray) ? 'hi4' : 'hi10';
  if (h.why === 'wall-low') return 'hi10';
  if (h.why === 'loose') return h.part && h.part !== 'rope' ? 'hi9' : 'hi5';   // a loose rope: tie both ends; any other loose block: join it
  if (h.why === 'crush') return 'hi2';
  if (h.why === 'boat') return 'hi8';
  if (h.why === 'hole') return 'hi7';
  if (h.key === 'thicken') return 'hi6';
  if (h.key === 'prop') return 'hi1';
  if (h.key === 'rock') return 'hi3';
  return 'hi2';
}

// Uncle Beaver's line for hint 1 (weak step): the cracked part flashes and he says "see the weak spot" (h1) -- but a boat bonk,
// a hole or a wall has no weak part, so he names the thing instead (hi8 / hi7 / hi10, or hi4 for a higher bank when a ramp is in the tray).
export function weakLine(h, tray) {
  if (!h) return null;
  if (h.why === 'boat') return 'hi8';
  if (h.why === 'hole') return 'hi7';
  if (h.why === 'wall' || h.why === 'wall-low') return ideaLine({ ...h, step: 'idea' }, tray);
  return 'h1';
}
// The line at the fail moment (said by the scene's onMoment, not after the show): duck bonk k1; the ball splashes into the
// creek (hole, road too low) f1; a dry stop at a higher bank f3; a straw crack f4; any other crack f2. Null for a pass.
export function failLine(r) {
  if (!r || r.passed || r.outcome === 'pass') return null;
  if (r.outcome === 'boat') return 'k1';
  if (r.outcome === 'hole' || r.why === 'wall-low') return 'f1';
  if (r.outcome === 'wall') return 'f3';
  return r.res && r.res.crack && r.res.crack.m === 'straw' ? 'f4' : 'f2';
}
// A 2-cell piece (plank, long ramp) tapped in the last column shifts left so both cells are inside the gap.
export function fitX(m, x, cfg) { return (m === 'plank' || m === 'rampL') && x > cfg.G - 2 ? cfg.G - 2 : x; }

// ---- v3 (2026-12-04): sticker album, tray badges, speech-bubble tail ----
// The sticker album ("creek friends"): the critters found in any job, in album order. One list for both bands.
export const ALBUM_KEY = 'fc-bridge2-album';
export const ALBUM = ['snail', 'frog', 'dragonfly'];      // = jobs.js CRITTERS (the critters hiding in the jobs)
export const ALBUM_LOCKED = ['turtle', 'fish', 'crab'];   // later pages: drawn as "?" silhouettes
export function albumOf(storage) {
  const v = unjson(read(storage, ALBUM_KEY)), list = Array.isArray(v) ? v : [];
  return ALBUM.filter(id => list.includes(id));
}
// Stick a found critter in: { added (first time), album }. Unknown ids are ignored; storage errors never throw.
export function addSticker(id, storage) {
  const have = albumOf(storage);
  if (!ALBUM.includes(id) || have.includes(id)) return { added: false, album: have };
  const album = ALBUM.filter(k => k === id || have.includes(k));
  write(storage, ALBUM_KEY, JSON.stringify(album));
  return { added: true, album };
}
// The count badge on a tray crate. Band a: how many blocks of this material can still go in (bag left, capped by the
// material's stock), drawn on a bag badge; band b: the coin price, drawn on a coin. empty = the tile cannot be used now.
export function tileBadge(band, m, { left = Infinity, stock = {}, prices = {} } = {}) {
  if (band === 'a') {
    const s = stock && stock[m] != null ? stock[m] : Infinity, n = Math.max(0, Math.min(left, s));
    return { kind: 'bag', n: Number.isFinite(n) ? n : null, empty: n <= 0 };
  }
  const p = (prices && prices[m]) || 0, s = stock && stock[m] != null ? stock[m] : Infinity;
  return { kind: 'coin', n: p, empty: p > left || s <= 0 };
}
// Speech-bubble tail from the bubble box {l,t,r,b} toward Uncle Beaver's head {x,y} (css px). The base sits on the side
// facing the head (top / bottom when the head is clearly above / below, else left / right), kept off the rounded corners;
// the tip stops `stop` px short of the head, and the tail is at least `minLen` long. Null when the head is under the bubble.
export function bubbleTail(box, head, { base = 24, stop = 10, radius = 20, minLen = 8 } = {}) {
  if (!box || !head) return null;
  const dxL = box.l - head.x, dxR = head.x - box.r, dyT = box.t - head.y, dyB = head.y - box.b;
  const dx = Math.max(dxL, dxR, 0), dy = Math.max(dyT, dyB, 0);
  if (dx === 0 && dy === 0) return null;
  const vert = dy > 0 && dy * 2 >= dx;
  const side = vert ? (dyB > 0 ? 'b' : 't') : (dxR > 0 ? 'r' : 'l');
  const h = base / 2, clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
  let c, b1, b2, n;
  if (vert) {
    const y = side === 'b' ? box.b : box.t, x = clamp(head.x, box.l + radius + h, box.r - radius - h);
    c = { x, y }; b1 = { x: x - h, y }; b2 = { x: x + h, y }; n = { x: 0, y: side === 'b' ? 1 : -1 };
  } else {
    const x = side === 'r' ? box.r : box.l, y = clamp(head.y, box.t + radius + h, box.b - radius - h);
    c = { x, y }; b1 = { x, y: y - h }; b2 = { x, y: y + h }; n = { x: side === 'r' ? 1 : -1, y: 0 };
  }
  const d = Math.hypot(head.x - c.x, head.y - c.y);
  let tip;
  if (d - stop < minLen || (head.x - c.x) * n.x + (head.y - c.y) * n.y <= 0) tip = { x: c.x + n.x * minLen, y: c.y + n.y * minLen };
  else tip = { x: head.x + (c.x - head.x) * stop / d, y: head.y + (c.y - head.y) * stop / d };
  return { side, b1, b2, tip, base: c };
}

// v4 mission card headline: one plain sentence with the objective (owner: "the mission card had only pictures").
// ball = a ball name, '?' (mystery: never names it) or 'a+b' (two balls in turn). A boat lane adds the clearance rule.
const OBJ_BALL = { th: { '?': 'บอลปริศนา', two: 'บอลทั้งสองลูก' }, en: { '?': 'the mystery ball', two: 'both balls' } };
export function objectiveText(job, ball, lang) {
  if (job.hinge) return lang === 'en' ? 'Lift the bridge for the duck boat, then roll the ball across' : 'ยกสะพานให้เรือเป็ดผ่าน แล้วพาบอลข้ามลำธาร';
  const en = lang === 'en', names = OBJ_BALL[en ? 'en' : 'th'];
  const lab = BALL_LABELS[ball];
  const who = ball === '?' ? names['?'] : String(ball).includes('+') ? names.two
    : en ? 'the ' + (lab ? lab.en.toLowerCase() : 'ball') : (lab ? lab.th : 'บอล');
  const lane = ((job && job.cfg && job.cfg.CH) || []).length > 0;
  if (en) return `Roll ${who} across the creek into the goal hole` + (lane ? (job.tallBoat ? '. Leave room for the tall duck boat' : '. Leave room for the duck boat') : '');
  return `พา${who}ข้ามลำธาร ลงหลุมเส้นชัย` + (lane ? (job.tallBoat ? ' เว้นทางให้เรือเป็ดลำสูงลอด' : ' เว้นทางให้เรือเป็ดลอด') : '');
}

// v4 board "play again" (and the "Try again!" chips): the same job again. A bare reload would pick the first unpassed job,
// which after a pass is the next one (review finding), so the job goes into the address.
export function replaySearch(search, jobNo, daily) {
  const q = new URLSearchParams(search); q.set('job', daily ? 'daily' : String(jobNo)); return q.toString();
}

// Jobs whose answer sketch was opened: star 3 stays off on a reload or replay until that job is passed once.
export const SKETCHED_KEY = 'fc-bridge-sketched';
export function wasSketched(id, s) { const list = unjson(read(s, SKETCHED_KEY)); return Array.isArray(list) && list.includes(id); }
export function markSketched(id, s, on = true) {
  const old = unjson(read(s, SKETCHED_KEY)), list = Array.isArray(old) ? old.filter(x => x !== id) : [];
  if (on) list.push(id);
  write(s, SKETCHED_KEY, JSON.stringify(list));
}
