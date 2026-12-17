// The reel bar (owner pick A, 2026-12-16; art by GPT: design/fishing/redesign-2026-12-16/ui). When a fish bites, a carved wood rail comes up
// with a green gate somewhere new each time and a white peg running end to end. Tap the rod button while the peg is inside the gate.
// Harder fish: a narrower gate and a quicker peg; a better rod: a wider gate. Hard or big fish need two hits in a row (two beads).
// No words on the bar: the child sees it and knows. Numbers: TUNING.fishing.tap* (admin.html).
import { TUNING } from '../data/tuning.js';

const IMG = new URL('../../img/ui/reel/', import.meta.url).href;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* the gate width (share of the rail) and the peg speed (rails a second) for this fish and rod; diff 1-5, power 1-5 */
export function reelSpec(diff, power, { first = false, junk = false } = {}){
  const F = TUNING.fishing, d = junk ? 1 : diff, w = Math.min(F.tapCap ?? .56, (F.tapWidth ?? .46) - (F.tapLoss ?? .055) * (d - 1) + (F.tapRod ?? .025) * (power - 1));
  const speed = first ? (F.tapFirstSpeed ?? .36) : (F.tapSpeed ?? .44) + (F.tapAccel ?? .05) * (d - 1);
  return { w: clamp(w, .12, .9), speed, beats: !junk && d >= (F.tapTwoAt ?? 4) ? 2 : 1 };
}

export class ReelBar {
  constructor(){
    const el = this.el = document.createElement('div'); el.id = 'reelBar'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="rbRail"><div class="rbTrack"><div class="rbGate"><img class="rbStar" src="${IMG}star.png" alt=""></div><img class="rbPeg" src="${IMG}peg.png" alt=""></div></div><div class="rbBeads"></div><img class="rbFx" alt="">`;
    document.body.appendChild(el); this.gate = el.querySelector('.rbGate'); this.peg = el.querySelector('.rbPeg'); this.beadsEl = el.querySelector('.rbBeads'); this.fx = el.querySelector('.rbFx');
    this.on = false;
  }
  /* a new round: rnd() picks the gate's place, away from where the peg starts */
  start(spec, rnd = Math.random){
    this.spec = spec; this.on = true; this.hits = 0; this.t = 0; this.result = null;
    this.beadsEl.innerHTML = spec.beats > 1 ? Array.from({ length: spec.beats }, () => `<img src="${IMG}bead-dark.png" alt="">`).join('') : '';
    this.place(rnd); this.el.className = 'on'; this.fx.src = ''; this.fx.className = 'rbFx';
  }
  place(rnd){ const w = this.spec.w; this.gc = clamp(.5 + (rnd() - .5) * 1.1, w / 2 + .03, 1 - w / 2 - .03);   /* gate centre, never flush with an end */
    this.pos = this.gc > .5 ? 0 : 1; this.dir = this.pos ? -1 : 1; this.preview = TUNING.fishing.tapPreview ?? .35;   /* the peg starts at the far end from the gate and waits a moment */
    this.gate.style.left = (this.gc - w / 2) * 100 + '%'; this.gate.style.width = w * 100 + '%'; this.gate.classList.remove('hot', 'miss'); this.draw(); }
  inside(){ return Math.abs(this.pos - this.gc) <= this.spec.w / 2; }
  update(dt){ if (!this.on || this.result) return; this.t += dt;
    if (this.preview > 0){ this.preview -= dt; return; }
    this.pos += this.dir * this.spec.speed * dt; if (this.pos > 1){ this.pos = 2 - this.pos; this.dir = -1; } if (this.pos < 0){ this.pos = -this.pos; this.dir = 1; }
    this.gate.classList.toggle('hot', this.inside()); this.draw(); }
  draw(){ this.peg.style.left = this.pos * 100 + '%'; }
  /* the rod button: 'wait' (peg still waiting), 'next' (one hit of two), 'hit' (landed), 'miss' */
  tap(rnd = Math.random){
    if (!this.on || this.result) return 'wait'; if (this.preview > 0) return 'wait';
    if (!this.inside()){ this.finish(false); return 'miss'; }
    this.hits++; const b = this.beadsEl.children[this.hits - 1]; if (b) b.src = IMG + 'bead-gold.png';
    this.flash('fx-hit-flash.png', 'hit'); if (this.hits < this.spec.beats){ this.place(rnd); return 'next'; }
    this.finish(true); return 'hit';
  }
  /* tests: move the peg to the gate's centre */
  aim(){ this.preview = 0; this.pos = this.gc; this.draw(); }
  flash(f, cls){ this.fx.src = IMG + f; this.fx.className = 'rbFx ' + cls; void this.fx.offsetWidth; this.fx.classList.add('go'); }
  finish(ok){ this.result = ok ? 'hit' : 'miss'; if (!ok){ this.peg.src = IMG + 'peg-miss.png'; this.gate.classList.add('miss'); this.flash('fx-snap.png', 'snap'); }
    clearTimeout(this.hideT); this.hideT = setTimeout(() => this.hide(), ok ? 380 : 650); }
  hide(){ this.on = false; this.el.className = ''; this.peg.src = IMG + 'peg.png'; }
}
