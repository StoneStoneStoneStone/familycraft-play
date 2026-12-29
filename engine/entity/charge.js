// Charge swing rules (pure logic, no three.js): hold the dig button to wind up, release to strike (spec 2026-12-03-charge-swing-design).
import { TUNING } from '../data/tuning.js';
const clampLv = n => Math.max(0, Math.min(3, Math.floor(Number(n) || 0)));
// 0 below l1; then 1, 2, 3 as the hold passes l1, l2, l3; never above maxLevel
export function levelAt(heldSec, maxLevel){ const C = TUNING.charge, lv = heldSec >= C.l3 ? 3 : heldSec >= C.l2 ? 2 : heldSec >= C.l1 ? 1 : 0; return Math.min(lv, clampLv(maxLevel)); }
// highest charge level the held item reaches: tools, swords and watering cans by material (owner 2026-12-05), everything else 0
export function maxLevelFor(item){ if (!item || !(item.tool || item.kind === 'sword' || item.farm === 'water')) return 0; return clampLv(item.chargeMax ?? TUNING.charge.tierMax[item.mat || 'wood'] ?? 1); }   /* levelled items carry chargeMax (TUNING.upgrade.chargeMax by level) */
// cells one charged swing reaches: level 0/1 the target; 2 the target and two more straight ahead; 3 a 3x3 on the target's layer, one cell ahead
export function cellsFor(t, face, level){ const dx = Math.abs(Math.sin(face)) > Math.abs(Math.cos(face)) ? Math.sign(Math.sin(face)) : 0, dz = dx ? 0 : Math.sign(Math.cos(face)) || 1, out = [{ x: t.x, y: t.y, z: t.z }];
  if (level === 2) for (let k = 1; k <= 2; k++) out.push({ x: t.x + dx * k, y: t.y, z: t.z + dz * k });
  if (level >= 3){ const cx = t.x + dx, cz = t.z + dz; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++){ const x = cx + a, z = cz + b; if (x !== t.x || z !== t.z) out.push({ x, y: t.y, z }); } }
  return out; }

/* ---- tool swings (Codex design 2026-12-05): one record per swing, one clock for the animation and the hit ----
   A profile says which clip a swing plays, how long it lasts, where in it the hit lands (gameplay phase), and which part of the
   clip it plays: clip time runs start -> contact before the hit and contact -> end after it, so the tool touches the target on the
   hit tick whatever the frame rate. sourceEndSec 0 = the end of the clip; numbers live in TUNING.swing (admin can tune them). */
const SWORD_CUTS = ['straight', 'horizontal', 'stab'];
export const SWING_CLIPS = { straight: 'FC_TapSlash', horizontal: 'Melee_1H_Attack_Slice_Horizontal', stab: 'Melee_1H_Attack_Stab' };
const pos = (v, d) => Number.isFinite(+v) && +v > 0 ? +v : d;
const nonneg = (v, d) => Number.isFinite(+v) && +v >= 0 ? +v : d;
// tool: pickaxe|axe|shovel|hoe|sickle|sword|hand; type: tap|strike|slash|punch|mine|till|reap|pick; kind: tap|strike|spin; cut: 0-2 sword tap turn; airborne: started in the air; whiff: an empty legacy chop
export function swingProfile({ tool = 'hand', type = 'tap', kind = 'tap', cut = 0, airborne = false, whiff = false } = {}){
  const S = TUNING.swing || {}, P = S.profiles || {}, legacy = type === 'mine';
  let key, clip, pose, rec, base = null;
  if (type === 'pick'){ key = 'pick'; clip = 'FC_Pick'; pose = 'tool'; tool = 'hand'; }   /* crop harvest (2026-12-16): the hand pull of a carrot or tomato, whatever is held */
  else if (type === 'reap'){ key = 'reap'; clip = 'FC_Sickle'; pose = 'tool'; tool = 'sickle'; }   /* the low sickle sweep across the row */
  else if (tool === 'sword'){ if (kind === 'spin'){ key = 'spin'; clip = 'FC_Spin'; pose = 'spin'; } else if (kind === 'strike'){ key = 'strike'; clip = 'FC_Strike'; pose = 'chop'; }
    else { key = SWORD_CUTS[cut % 3] || 'straight'; clip = SWING_CLIPS[key]; pose = key; } }
  else if (tool === 'hand' || type === 'punch'){ if (legacy){ key = 'legacy'; clip = 'Working_A'; pose = 'tool'; } else { key = 'punch'; clip = 'Melee_Unarmed_Attack_Punch_A'; pose = 'punch'; } tool = 'hand'; }
  else if (legacy){ key = 'legacy'; clip = tool === 'shovel' || tool === 'hoe' ? 'Digging' : 'Pickaxing'; pose = 'tool'; }
  else { key = kind === 'tap' ? 'tap' : 'strike'; clip = tool === 'shovel' ? 'FC_Shovel' : tool === 'pickaxe' ? 'FC_Chop' : tool === 'hoe' ? 'FC_Hoe' : tool === 'axe' ? 'FC_ChopAxe' : tool === 'sickle' ? 'FC_Sickle' : kind === 'tap' ? 'FC_Tap' : 'FC_Strike';   /* pickaxe and axe: their own chop clip for tap and charged strike (the strike starts it from the lift, tuning sourceStartSec) */ pose = tool === 'shovel' ? 'fcshovel' : tool === 'pickaxe' || tool === 'axe' || tool === 'hoe' ? 'fcchop' : 'tool'; }   /* fcchop: the chop clips already land in front, so the chest is not turned to centre them */
  rec = (P[tool] || {})[key] || {};
  const chop = TUNING.dig?.chopSec || .5;
  let dur, contactPhase;
  if (legacy){ dur = pos(whiff ? S.legacyWhiffSec : chop, .5); contactPhase = Math.min(.95, Math.max(.05, nonneg(rec.contactPhase, .54))); }
  else { dur = pos(rec.durationSec, .5); contactPhase = Math.min(.95, Math.max(.05, pos(rec.impactSec, dur * .5) / dur)); }
  let clipStart = nonneg(rec.sourceStartSec, 0), clipContact = nonneg(rec.sourceContactSec, 0), clipEnd = nonneg(rec.sourceEndSec, 0);
  if (airborne && !(tool === 'sword' && key === 'straight') && key !== 'pick' && key !== 'reap'){ base = { tool, key }; const A = P.air || {}; clip = 'FC_TapSlash'; pose = 'straight'; clipStart = 0; clipContact = nonneg(A.sourceContactSec, .28); clipEnd = 0; }
  return { clip, pose, key, tool, dur, contactPhase, clipStart, clipContact, clipEnd, from: base };
}
// 0..1 through a swing at swing-clock time `now`
export function swingPhase(sw, now){ return Math.max(0, Math.min(1, (now - sw.startTime) / sw.dur)); }
// clip seconds for a phase: start -> contact before the hit, contact -> end after it (end 0 = clip end; contact 0 = 54% of the window).
// legacy Pickaxing also passes its raise key (TUNING.swing.legacyRaisePhase / legacyRaiseSec) on the way to the hit.
export function swingSampleTime(sw, phase, clipDuration){
  const S = TUNING.swing || {}, end = sw.clipEnd > 0 ? Math.min(sw.clipEnd, clipDuration || sw.clipEnd) : (clipDuration || 1), st = Math.min(sw.clipStart, end);
  const con = sw.clipContact > 0 ? Math.min(Math.max(sw.clipContact, st), end) : st + (end - st) * .54, cp = sw.contactPhase, u = Math.max(0, Math.min(1, phase));
  const keys = [[0, st]]; if (sw.clip === 'Pickaxing' && S.legacyRaisePhase > 0 && S.legacyRaisePhase < cp && S.legacyRaiseSec > st && S.legacyRaiseSec < con) keys.push([S.legacyRaisePhase, S.legacyRaiseSec]);
  keys.push([cp, con], [1, end]);
  for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]){ const [u0, t0] = keys[i - 1], [u1, t1] = keys[i]; return t0 + (t1 - t0) * (u1 > u0 ? (u - u0) / (u1 - u0) : 1); }
  return end; }
