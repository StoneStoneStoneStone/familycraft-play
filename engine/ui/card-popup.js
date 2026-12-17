// First-find card (crop harvest spec §4, owner 2026-12-16): the first time this device harvests a crop type (or the first giant of a type)
// the character lifts the crop overhead (TUNING.harvest.liftSec, the 'find' cue, player.js lift), then the "New card!" popup teaches it:
// the card is ONE finished GPT picture with empty plates (img/cards/card-<id>.png, gold card-<id>-giant.png) and the words sit on its
// plates in HTML at % positions: the crop name (big in the game language, small in the other), the part we eat on the wooden strip, then three
// round slots (part / real days / vitamin). The right side copies the approved mockup (fc-harvest-design/design/harvest/card.html): the title on
// the real name plate, the fact on panel-v2 + paper tile, and "เก็บเข้าสมุด" / "Put in the book" on btn-primary (the dlg kit, never CSS pills).
// Ownership is device-local (engine/data/cards.js): 'crop_<id>', the giant 'crop_<id>_giant' (owning a giant also owns the ordinary card).
// Finds queue as whole lift + card sequences, deduped by card id; a sequence waits while another panel is open (craft, bag, settings,
// NPC talk, fish book, catch reveal). While the lift or the card is up, game.held() captures input: no walking or swinging underneath.
// Layout is drawn on an 844 x 390 board scaled to the screen (like the catch reveal), so every size holds at phone size.
import { CROPS } from '../world/farm.js';
import { TUNING } from '../data/tuning.js';
import { cards } from '../data/cards.js';
import { i18n } from '../core/i18n.js';

const BW = 844, BH = 390, GATE = .5;
/* the plates on the trimmed card pictures, in % of the card (centre x, centre y); oak cards are 591 x 900, the gold giant 638 x 900 */
const PLATES = {
  oak:  { name: 68.6, strip: 80.9, slotY: 92.1, slotX: [29.4, 50, 70.6] },
  gold: { name: 67.2, strip: 78.7, slotY: 89.6, slotX: [32.6, 50.2, 67.8] }
};
const other = l => l === 'th' ? 'en' : 'th';
const cardArt = (id, giant) => `img/cards/card-${id}${giant ? '-giant' : ''}.png`;

export class CardPopup {
  constructor(game){
    this.g = game; this.queue = []; this.pending = new Set(); this.step = null; this.cur = null;
    const el = this.el = document.createElement('div'); el.id = 'cardPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="cpDim"></div><div class="cpBoard"><div class="cpCard"><img class="cpArt" alt="" draggable="false">
      <div class="cpT cpName"><b></b><span></span></div><div class="cpT cpStrip"></div><div class="cpT cpSlot"></div><div class="cpT cpSlot"></div><div class="cpT cpSlot"></div></div>
      <div class="cpPanel"><div class="cpHead"><b></b><small></small></div><div class="cpFact"><b class="cpTag"></b><p class="cpF1"></p><p class="cpF2"></p></div>
      <button class="cpGo" type="button" disabled><b></b><small></small></button></div></div>`;
    document.body.append(el);
    this.board = el.querySelector('.cpBoard'); this.go = el.querySelector('.cpGo');
    this.go.addEventListener('click', () => this.close());
    for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'wheel']) el.addEventListener(ev, e => e.stopPropagation());   /* nothing reaches the game underneath */
    addEventListener('resize', () => this.fit());
    i18n.onChange(() => { if (this.cur) this.fill(this.cur.id, this.cur.giant); });
  }
  /* a first find on THIS device: queue the lift + card once per card id (nothing if this device already owns it) */
  discover(id, { giant = false } = {}){
    if (!Object.hasOwn(CROPS, id)) return; giant = !!giant && !!CROPS[id].giant;   /* only crops with a gold picture (CROPS[id].giant: card-<id>-giant.png) have a giant card */
    const key = 'crop_' + id + (giant ? '_giant' : '');
    if (cards.has(key) || this.pending.has(key)) return;
    this.pending.add(key); this.queue.push({ id, giant: !!giant, key });
    new Image().src = cardArt(id, giant);   /* load the picture during the lift */
  }
  /* the card is on screen */
  busy(){ return !!this.cur; }
  /* the lift or the card is running: game.held() stops input */
  holding(){ return !!this.cur || !!(this.step && this.step.action && this.g.player.action === this.step.action); }
  /* another panel is open: a find waits behind it */
  blocked(){ const g = this.g; return !!(g.dressing || g.talking || (g.npcs && g.npcs.talking) || g.room?.fishing?.reveal?.active || document.querySelector('#set.on, #craftP.on, #bagP.on, #fishBookP.on, #kradokP.on, #catchReveal.on')); }
  update(dt){
    const c = this.cur; if (c){ c.t += dt; if (c.t >= GATE && this.go.disabled){ this.go.disabled = false; this.el.classList.add('ready'); try { this.go.focus({ preventScroll: true }); } catch (e){} } return; }
    const P = this.g.player, s = this.step;
    if (s){ if (s.showing || P.action === s.action || this.blocked()) return;   /* still lifting, or a panel opened meanwhile */
      s.showing = true; this.show(s.id, { giant: s.giant }).then(() => { cards.own(s.key); if (s.giant) cards.own('crop_' + s.id); this.pending.delete(s.key); this.step = null; }); return; }
    if (!this.queue.length || this.blocked() || P.action) return;   /* wait for the pick or swing to finish */
    const n = this.step = this.queue.shift(); n.action = P.lift(n.id, n.giant);
  }
  /* open the card; resolves when "Put in the book" is pressed */
  show(id, { giant = false } = {}){
    return new Promise(resolve => { this.cur = { id, giant: !!giant, t: 0, resolve }; this.fill(id, giant); this.go.disabled = true;
      this.el.classList.remove('on', 'ready'); void this.el.offsetWidth; this.el.classList.add('on'); this.fit(); this.fitText();
      this.g.sound?.play('star'); this.g.track?.('card', { ev: 'show', id: 'crop_' + id + (giant ? '_giant' : '') }); });
  }
  fill(id, giant){
    const K = CROPS[id], L = i18n.lang, O = other(L), t = (k, v, l = L) => i18n.t(k, v, l), el = this.el, $ = q => el.querySelector(q), P = PLATES[giant ? 'gold' : 'oak'];
    el.classList.toggle('gold', !!giant); el.classList.toggle('en', L === 'en');
    const name = l => giant ? t('card_giant', { crop: t(id, null, l) }, l) : t(id, null, l);
    const art = $('.cpArt'), src = cardArt(id, giant); if (art.getAttribute('src') !== src){ art.style.visibility = 'hidden'; art.src = src; (art.decode ? art.decode() : Promise.resolve()).catch(() => {}).then(() => { if (art.getAttribute('src') === src) art.style.visibility = ''; }); }   /* never the last card's picture under the new words */
    const part = l => t('part_' + K.part, null, l);
    $('.cpName b').textContent = name(L); $('.cpName span').textContent = name(O);
    $('.cpStrip').textContent = giant ? t('card_rare', null, 'th') + ' · ' + t('card_rare', null, 'en') : t('card_eat', { part: L === 'en' ? part(L).toUpperCase() : part(L) });   /* one language on the strip: both overflowed it for water spinach */
    const slots = giant ? [part(L), t('card_fert'), '×' + (TUNING.harvest.giantYield ?? 5)] : [part(L), t('card_days', { n: K.realDays }), t('card_vit', { v: K.vitamin })];
    el.querySelectorAll('.cpSlot').forEach((e, i) => { e.textContent = slots[i]; e.style.left = P.slotX[i] + '%'; e.style.top = P.slotY + '%'; });
    $('.cpName').style.top = P.name + '%'; $('.cpStrip').style.top = P.strip + '%';
    $('.cpHead b').textContent = t(giant ? 'card_gold' : 'card_new'); $('.cpHead small').textContent = t(giant ? 'card_gold' : 'card_new', null, O);
    const tag = giant ? 'card_know' : 'card_good'; $('.cpTag').textContent = t(tag, null, 'th') + ' · ' + t(tag, null, 'en');
    const fact = l => giant ? t('card_giant_fact', { crop: t(id, null, l) }, l) : K.fact[l];
    $('.cpF1').textContent = fact(L); $('.cpF2').textContent = fact(O); $('.cpF1').lang = L; $('.cpF2').lang = O;
    $('.cpGo b').textContent = t('card_book'); $('.cpGo small').textContent = t('card_book', null, O);
    if (this.el.classList.contains('on')) this.fitText();
  }
  /* every word stays inside its plate: the name and the strip step down to one line that fits, a slot word steps down (and may wrap to two lines) to fit the round slot */
  fitText(){ const shrink = (e, size, min, ok) => { let f = size; e.style.fontSize = f + 'px'; while (f > min && !ok(e)){ f -= .5; e.style.fontSize = f + 'px'; } };
    const $ = q => this.el.querySelector(q), gold = this.el.classList.contains('gold');
    shrink($('.cpName b'), gold ? 19 : 21, 12, e => e.scrollWidth <= 190); shrink($('.cpStrip'), 12, 8, e => e.scrollWidth <= 180);
    this.el.querySelectorAll('.cpSlot').forEach(e => shrink(e, 10.5, 7.5, x => x.scrollWidth <= 27 && x.scrollHeight <= 24)); }
  close(){ const c = this.cur; if (!c || c.t < GATE) return false; this.cur = null; this.el.classList.remove('on', 'ready'); this.g.sound?.play('pop');
    this.g.track?.('card', { ev: 'done', id: 'crop_' + c.id + (c.giant ? '_giant' : ''), ms: Math.round(c.t * 1000) }); c.resolve(); return true; }
  fit(){ const s = Math.min(innerWidth / BW, innerHeight / BH); this.board.style.transform = `translate(-50%, -50%) scale(${s})`; }
}
