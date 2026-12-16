// Touch-button size (owner pick A 2026-12-16: "ปุ่มที่จิ้ม อาจจะตั้งค่าให้ขยาย-ลด ได้ เผื่อนิ้วคนเล่น").
// Each player picks a size (S / M / L / XL) for the walk stick and for the action buttons in Settings. The pick is saved per
// player (the active profile, or this device when profiles are off) in localStorage 'fc-btnsize' and shows at once.
// css/btn-size.css turns --joyS / --actS into a CSS `scale`. fit() then checks the real screen: if a size would push a button
// off the screen or onto the hotbar, the corner map or the top bar, it steps that size down a little (to TUNING.btnSize.min at
// most) until it fits. placeBar() keeps the hotbar in the gap between them. The step sizes and limits live in TUNING.btnSize (admin.html).
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { profiles, profilesOn } from '../data/profiles.js';

export const KEY = 'fc-btnsize';
export const STEPS = ['small', 'medium', 'large', 'xlarge'];
const T = () => TUNING.btnSize || {};
const clampS = v => Math.min(T().max ?? 1.4, Math.max(T().min ?? .7, Number.isFinite(+v) ? +v : 1));
export const stepValue = k => clampS(T()[k] ?? 1);
const nearest = v => STEPS.reduce((a, k) => Math.abs(stepValue(k) - v) < Math.abs(stepValue(a) - v) ? k : a, 'medium');
export const who = () => { const p = profilesOn() && profiles.active(); return p ? p.id : 'device'; };
export function pick(id = who()){ const m = (store.get(KEY, {}) || {})[id] || {};
  return { joy: STEPS.includes(m.joy) ? m.joy : nearest(T().joyStart ?? 1), act: STEPS.includes(m.act) ? m.act : nearest(T().actStart ?? 1) }; }
export const state = { joy: 1, act: 1, bar: 1, want: { joy: 1, act: 1 } };   // what is on screen now and what the player picked (tests read it)

const $ = id => document.getElementById(id);
const setVars = (j, a) => { const st = document.documentElement.style; st.setProperty('--joyS', j.toFixed(3)); st.setProperty('--actS', a.toFixed(3)); state.joy = j; state.act = a; placeBar(); };
const shown = e => { if (!e) return null; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const cs = getComputedStyle(e); return cs.display === 'none' || cs.visibility === 'hidden' ? null : r; };
const hit = (a, b, gap = 2) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
const out = r => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
/* what is wrong with the layout now: 'joy' / 'act' for the group that is off-screen or touching something, or null */
export function clash(detail = false){
  const joy = shown($('joy')), acts = [...document.querySelectorAll('#act .btn')].map(shown).filter(Boolean);
  const why = (r, list) => out(r) ? 'off-screen' : list.find(o => hit(r, o.r))?.n;
  const named = [['bar', 'gear', 'coins', 'pcard'].map(id => ({ n: id, r: shown($(id)) })), [...document.querySelectorAll('.mm-mini, .mm-tucked')].map(e => ({ n: 'map', r: shown(e) }))].flat().filter(o => o.r);
  if (joy){ const w = why(joy, [...named, ...acts.map(r => ({ n: 'act', r }))]); if (w) return detail ? 'joy:' + w : 'joy'; }
  for (const a of acts){ const w = why(a, named); if (w) return detail ? 'act:' + w : 'act'; }
  return null; }
/* the hotbar (landscape): centred in the real gap between the stick and the buttons on its row, and made a little smaller only
   when it does not fit there (small phones; it used to slide under the stick on a 667x375 screen) */
const BAR_GAP = 8, BAR_MIN = .6;
export function placeBar(){
  const st = document.documentElement.style, bar = $('bar'); st.removeProperty('--barL'); st.removeProperty('--barZ'); state.bar = 1;
  const br = shown(bar), joy = shown($('joy')); if (!br || !joy) return;
  const row = r => r.top < br.bottom && br.top < r.bottom;   // things beside the hotbar, not above it
  if (!row(joy)) return;                                     // portrait: the hotbar sits above the thumbs
  const right = Math.min(innerWidth, ...[...document.querySelectorAll('#act .btn')].map(shown).filter(r => r && row(r)).map(r => r.left));
  const L = joy.right + BAR_GAP, R = right - BAR_GAP, z = Math.max(BAR_MIN, Math.min(1, (R - L) / br.width));
  const c = (L + R) / 2; st.setProperty('--barL', c.toFixed(1) + 'px'); st.setProperty('--barZ', z.toFixed(3)); state.bar = z;
  const nr = bar.getBoundingClientRect(), off = c - (nr.left + nr.right) / 2;   // the wood frame is not quite centred on its left point: nudge once by what was measured
  if (Math.abs(off) > .5) st.setProperty('--barL', (c + off).toFixed(1) + 'px'); }
export function fit(){
  const lo = T().min ?? .7, wj = state.want.joy, wa = state.want.act, fj = Math.min(wj, lo), fa = Math.min(wa, lo); let j = wj, a = wa;
  setVars(j, a);
  for (let n = 0; n < 40; n++){ const c = clash(); if (!c) break;
    if (c === 'joy' && j > fj) j = Math.max(fj, j - .05); else if (c === 'act' && a > fa) a = Math.max(fa, a - .05);
    else if (j > fj && j - fj >= a - fa) j = Math.max(fj, j - .05); else if (a > fa) a = Math.max(fa, a - .05); else break;   // the hotbar sits between both, so either may need to give
    setVars(j, a); }
  return state; }
export function apply(){ const m = pick(); state.want = { joy: stepValue(m.joy), act: stepValue(m.act) }; fit();
  for (const [id, part] of [['bsJoy', 'joy'], ['bsAct', 'act']]) $(id)?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === m[part]));
  return state; }
export function choose(part, k, id = who()){ if (!STEPS.includes(k) || !['joy', 'act'].includes(part)) return false;
  const all = store.get(KEY, {}) || {}; all[id] = { ...pick(id), [part]: k }; store.set(KEY, all); apply(); return true; }
/* wire the Settings buttons and keep the fit right when the screen turns or the map changes */
export function initBtnSize(onPick){
  for (const [id, part] of [['bsJoy', 'joy'], ['bsAct', 'act']]) $(id)?.querySelectorAll('button').forEach(b => b.onclick = () => { if (choose(part, b.dataset.k)) onPick && onPick(part, b.dataset.k); });
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(fit, 120); };
  addEventListener('resize', later); addEventListener('orientationchange', later);
  apply(); setTimeout(fit, 1500); setTimeout(fit, 4000);   // the corner map and hotbar settle a moment after start
}
