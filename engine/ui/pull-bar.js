// The giant pull bar (crop harvest Task 3, spec 3; approved mockups fc-harvest-design/design/harvest/gen/bar.png + markers.png).
// The empty wooden bar (img/ui/harvest/bar.png) with the gold zones (zone.png, stretched by border-image so the glossy corners keep their shape),
// the crop itself as the marker (marker-<crop>.png) sweeping there and back once per TUNING.harvest.bar.lapSec from the host's start, one helper
// hand (hand.png) above the bar per friend pulling with you, and the round cancel button (cancel.png) at the bar's right end. Everything pressed or
// read is real art; the hint words sit on the dlg name plate. The bar sits at the lower middle, above the hotbar, and never covers the main button.
// A press is the main button (game.js), a tap on the bar, or F / right click; two taps closer than tapGapMs count once. The host judges the press
// (engine/world/harvest.js Pulls): a hit pulls the giant out, a miss costs stamina and boings; the bar stays until it comes out or you leave.
import { TUNING } from '../data/tuning.js';
import { markerAt } from '../world/harvest.js';
import { i18n } from '../core/i18n.js';

const ART = 'img/ui/harvest/';
const MARKERS = new Set(['carrot']);   /* only the carrot can be giant now; pumpkin and watermelon add their own marker-<id>.png here */
const markerArt = type => ART + 'marker-' + (MARKERS.has(type) ? type : 'carrot') + '.png';

export class PullBar {
  constructor(game){
    this.g = game; this.view = null; this.lastPress = -1e9;
    const el = this.el = document.createElement('div'); el.id = 'pullBar'; el.setAttribute('role', 'group');
    el.innerHTML = `<div class="pbTop"><span class="pbHint"><b></b><small></small></span><span class="pbHands"></span></div>
      <div class="pbRow"><div class="pbBar"><div class="pbTrack"><div class="pbZones"></div><img class="pbMarker" alt="" draggable="false"></div></div>
      <button class="pbCancel" type="button"><img src="${ART}cancel.png" alt="" draggable="false"></button></div>`;
    document.body.append(el);
    this.track = el.querySelector('.pbTrack'); this.zones = el.querySelector('.pbZones'); this.marker = el.querySelector('.pbMarker'); this.hands = el.querySelector('.pbHands');
    this.marker.src = markerArt('carrot'); new Image().src = ART + 'zone.png'; new Image().src = ART + 'hand.png';
    for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'click', 'wheel']) el.addEventListener(ev, e => e.stopPropagation());   /* nothing reaches the game underneath */
    el.querySelector('.pbBar').addEventListener('pointerdown', e => { e.preventDefault(); this.press(); });
    el.querySelector('.pbCancel').addEventListener('click', () => this.g.pulls?.leave());
    addEventListener('resize', () => this.fit()); i18n.onChange(() => this.words());
    this.words();
  }
  get on(){ return !!this.view; }
  words(){ const L = i18n.lang, O = L === 'th' ? 'en' : 'th', $ = q => this.el.querySelector(q);
    $('.pbHint b').textContent = i18n.t('pull_hint', null, L); $('.pbHint small').textContent = i18n.t('pull_hint', null, O);
    $('.pbCancel').setAttribute('aria-label', i18n.t('pull_cancel', null, L) + ' · ' + i18n.t('pull_cancel', null, O)); }
  /* the host's session as this device sees it: { id, t0 (this device's clock), zones, players, type } */
  open(v){ const was = this.view; this.view = v; this.marker.src = markerArt(v.type);
    this.zones.innerHTML = v.zones.map(([a, b]) => `<i class="pbZone" style="left:${(a * 100).toFixed(2)}%;width:${((b - a) * 100).toFixed(2)}%"></i>`).join('');
    const helpers = Math.max(0, v.players.length - 1); if (this.hands.children.length !== helpers) this.hands.innerHTML = `<img src="${ART}hand.png" alt="" draggable="false">`.repeat(helpers);
    if (!was){ this.el.classList.remove('hit', 'miss'); this.el.classList.add('on'); this.fit(); }
    else if (was.zones.length !== v.zones.length || was.players.length !== v.players.length){ this.el.classList.remove('grow'); void this.el.offsetWidth; this.el.classList.add('grow'); }   /* friends joined or left: the gold visibly grows or shrinks */
    this.update(); }
  close(){ this.view = null; this.el.classList.remove('on', 'grow'); }
  press(){ const v = this.view; if (!v) return false; const ms = performance.now(), gap = TUNING.harvest.bar.tapGapMs ?? 150;
    if (ms - this.lastPress < gap) return true; this.lastPress = ms;   /* a double tap is one press */
    this.g.sound.play('oomph'); this.el.classList.remove('press'); void this.el.offsetWidth; this.el.classList.add('press');
    this.g.pulls.hit(ms / 1000 - v.t0); return true; }
  miss(){ this.el.classList.remove('miss'); void this.el.offsetWidth; this.el.classList.add('miss'); }
  update(){ const v = this.view; if (!v) return; const p = markerAt(performance.now() / 1000 - v.t0);
    this.marker.style.left = (p * 100).toFixed(2) + '%';
    this.el.classList.toggle('over', v.zones.some(([a, b]) => p >= a && p <= b)); }   /* the marker over the gold: the gold glows a little */
  /* lower middle, above the hotbar, clear of the action buttons (and of the walk stick when there is room) */
  fit(){ const $ = id => document.getElementById(id), hot = $('bar')?.getBoundingClientRect(), main = $('bMine')?.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const top = hot && hot.height ? hot.top : H - 70;
    /* clear of every action button near the bar's row (the main button, the jump button above it...), not only #bMine */
    const near = [main, ...[...document.querySelectorAll('#act .btn')].map(e => e.getBoundingClientRect())].filter(r => r && r.width && r.bottom > top - 130 && r.top < top), right = Math.min(W - 10, ...near.map(r => r.left - 10));
    const room = Math.max(160, 2 * Math.min(W / 2 - 10, right - W / 2)), w = Math.min(560, W * .62, room), cancel = Math.round(Math.max(44, Math.min(52, w * .085)))   /* kid-safe: never under 44 px */;
    const s = this.el.style; s.setProperty('--w', Math.round(w - cancel - 6) + 'px'); s.setProperty('--cancel', cancel + 'px');
    s.left = Math.round(W / 2 - w / 2) + 'px'; s.width = Math.round(w) + 'px'; s.bottom = Math.round(H - top + 6) + 'px'; }
}
