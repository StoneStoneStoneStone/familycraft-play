// Zoomy Fox battery mini-games (owner 2026-12-16, pick S1): the bench (make a toy cell) and the circuit (complete it at the kart).
// Art drawn by GPT (img/ui/battery, design/fox-battery), panels and buttons are the real dlg kit (css/battery.css).
// Words never float over the art (owner 2026-12-17): every message sits in the side card's message slip, the art only changes state.
// Rules and words live in engine/rooms/battery-logic.js; both games call done() only on success, the close button just closes.
import { i18n } from '../core/i18n.js';
import { BENCH, PIECES, WORDS, benchStart, benchTap, circuitPick, lit } from '../rooms/battery-logic.js';

const PIC = id => new URL(`../../img/ui/battery/${id}.png`, import.meta.url).href;
const BG = id => new URL(`../../img/ui/battery/${id}.webp`, import.meta.url).href;
const w = (k, v) => { let s = WORDS[i18n.lang][k] || WORDS.th[k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; };
const other = k => WORDS[i18n.lang === 'th' ? 'en' : 'th'][k] || '';   // the second language, small under the first (all text TH+EN)
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
// where things sit on the GPT boards, as % of the stage (bench crop 300,150-1372,713 of ui-bench.png; circuit crop 0,30-1672,908 of ui-loop.png)
const SLOT = [[22.9, 36.8], [49.9, 36.8], [76.0, 36.8]], GAP = [49.9, 74.6], SWITCH = [50, 25.6], BULB = [82.8, 47.8];
const at = (e, [x, y]) => { e.style.left = x + '%'; e.style.top = y + '%'; return e; };

function frame(g, titleKey, onClose){
  const root = el('div', 'bat'), f = el('div', 'bat-frame'), art = el('div', 'bat-card'), side = el('div', 'bat-card bat-side');
  art.innerHTML = `<div class="bat-plate">${w(titleKey)}</div><button class="bat-x" aria-label="${w('close') || 'close'}">✕</button><div class="bat-art"><div class="bat-stage"></div></div>`;
  f.append(art, side); root.append(f); document.body.append(root);
  const prevTalk = g.talking; g.talking = true; document.body.classList.add('talking', 'bat-open');
  const close = () => { root.remove(); document.body.classList.remove('bat-open'); if (!document.querySelector('.npc-dlg')) document.body.classList.remove('talking'); g.talking = prevTalk && !!document.querySelector('.npc-dlg'); };
  art.querySelector('.bat-x').onclick = () => { g.sound.play('pop'); close(); onClose && onClose(); };
  const stage = art.querySelector('.bat-stage');
  // the message slip: the first thing in the side card, kept across redraws; kind '' / 'bad' / 'good' tints it
  let msg = null; const slip = () => msg ? `<div class="bat-msg ${msg.kind}">${w(msg.k, msg.v)}<small>${other(msg.k).replace('{p}', msg.v && msg.v.p2 || '')}</small></div>` : '';
  const say = (k, v, kind = '') => { msg = { k, v, kind }; const e = side.querySelector('.bat-msg'); if (e){ e.outerHTML = slip(); const n = side.querySelector('.bat-msg'); n.classList.add('new'); } };
  const dots = (n, on) => `<div class="bat-dots">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`;
  const head = (n, on) => slip() + dots(n, on);
  return { root, side, stage, say, close, dots, head };
}
const nextBtn = (label, en) => { const b = el('button', 'bat-btn bat-next', `<span>${label}<small>${en}</small></span>`); return b; };

// the bench: copper -> paste -> coal -> lid; the blinking button is always the next part
export function openBench(g, done){
  const F = frame(g, 'bench'), bg = el('img', 'bg'); bg.src = BG('bench-bg'); F.stage.prepend(bg);
  let s = benchStart();
  const draw = () => {
    const finished = s.step >= BENCH.length;
    F.side.innerHTML = F.head(BENCH.length, s.step);
    if (finished){ const safe = el('div', 'bat-safe', `${w('c_safe')}<br>${other('c_safe')}`), b = nextBtn(w('next'), other('next')); b.onclick = () => { g.sound.play('pop'); F.close(); done(); }; F.side.append(safe, b); return; }
    const box = el('div', 'bat-btns');
    BENCH.forEach((p, i) => { const b = el('button', 'bat-btn' + (i < s.step ? ' done' : i === s.step ? ' go' : ''), `<img src="${PIC(p.pic)}" alt=""><span>${p[i18n.lang]}<small>${p[i18n.lang === 'th' ? 'en' : 'th']}</small></span>`);
      b.dataset.id = p.id; b.onclick = () => tap(p.id); box.append(b); });
    F.side.append(box);
  };
  const tap = id => {
    if (s.step >= BENCH.length) return; const r = benchTap(s, id);
    if (!r.ok){ g.sound.play('no'); F.say('b_wrong', null, 'bad'); return; }
    const i = s.step; s = r.s; g.sound.play(r.done ? 'star' : 'pop');
    if (i < 3){ const part = at(el('img', 'bat-part drop'), SLOT[i]); part.src = PIC(BENCH[i].pic); part.style.width = '17%'; F.stage.append(part); F.say('b_' + id); }
    else { // the lid goes on: the GPT picture of the closed case replaces the open one (no second battery stacked on top)
      F.stage.querySelectorAll('.bat-part').forEach(e => e.remove()); bg.src = BG('bench-closed'); bg.classList.add('shut'); F.say('b_lid', null, 'good'); }
    draw();
  };
  F.say('b_hint'); draw();
  return F;
}

// the circuit: one gap; pick a piece from the side card (wire conducts, wood and plastic bounce out), then flip the switch
export function openCircuit(g, done){
  const F = frame(g, 'circuit'), bg = el('img', 'bg'); bg.src = BG('loop-bg'); F.stage.prepend(bg);
  const st = { piece: null, on: false, tried: new Set() };
  const sw = at(el('button', 'bat-sw', `<img src="${PIC('sw-off')}" alt="">`), SWITCH), bulb = at(el('img', 'bat-bulb'), BULB); bulb.src = PIC('bulb-on');
  F.stage.append(sw, bulb);
  const draw = () => {
    const isLit = lit(st), stepOn = st.piece === 'wire' ? (isLit ? 2 : 1) : 0;
    F.side.innerHTML = F.head(2, stepOn);
    if (isLit){ const b = nextBtn(w('next'), other('next')); b.onclick = () => { g.sound.play('pop'); F.close(); done(); }; F.side.append(b); return; }
    const box = el('div', 'bat-pick');
    PIECES.forEach(p => { const placed = st.piece === 'wire', b = el('button', 'bat-btn' + (st.tried.has(p.id) || placed ? ' no' : ''), `<img src="${PIC(p.pic)}" alt=""><span>${p[i18n.lang]}<small>${p[i18n.lang === 'th' ? 'en' : 'th']}</small></span>`);
      b.dataset.id = p.id; b.onclick = () => pick(p.id); box.append(b); });
    F.side.append(box);
  };
  const pick = id => {
    if (st.piece === 'wire') return; const p = PIECES.find(p => p.id === id), tile = at(el('img', 'bat-tile'), GAP); tile.src = PIC(p.pic); F.stage.append(tile);
    if (!circuitPick(id).ok){ st.tried.add(id); g.sound.play('no'); tile.classList.add('bounce'); setTimeout(() => tile.remove(), 650);
      F.say('c_ins', { p: p[i18n.lang], p2: p[i18n.lang === 'th' ? 'en' : 'th'] }, 'bad'); draw(); return; }
    st.piece = 'wire'; g.sound.play('place'); sw.classList.add('go'); F.say('c_ok'); draw();
  };
  sw.onclick = () => { if (st.piece !== 'wire' || st.on) return; st.on = true; sw.classList.remove('go'); sw.querySelector('img').src = PIC('sw-on'); bulb.classList.add('on'); g.sound.play('star'); F.say('c_lit', null, 'good'); draw(); };
  F.say('c_gap'); draw();
  return F;
}
