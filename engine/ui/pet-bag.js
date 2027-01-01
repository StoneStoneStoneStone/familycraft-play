// The dog's pack window (spec Q4 = A, mockup design/pet/out/frame-openA.png): my bag on the left, the dog's pack on the right, like a chest.
// It opens only near the dog (TUNING.pet.openRange) from the "Open pack" button. Tap a slot, then tap another slot in either grid to move or swap.
// Locked pack slots show a heart: the pack grows 6 -> 9 -> 12 with friendship (one heart a day for a pat, pet-logic.js).
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { ITEMS, HOTBAR } from '../items/items.js';
import { iconOf } from './hud.js';
import { moveSlot, overflow, MAX_SLOTS } from '../entity/pet-logic.js';

const WORDS = {
  th: { pet_open: 'เปิดเป้', pet_name: 'บิสกิต', pet_mine: 'กระเป๋าฉัน', pet_pack: 'เป้ของบิสกิต', pet_lv: 'เพื่อนรัก Lv {lv} · {n} ช่อง', pet_stack: 'เก็บของชนิดเดียวกัน', pet_all: 'ใส่เป้หมา',
        pet_pat: 'ลูบหัว', pet_patDone: 'ลูบแล้ววันนี้', pet_heart: 'บิสกิตดีใจ ได้หัวใจ 1 ดวง', pet_grew: 'เป้ของบิสกิตใหญ่ขึ้นแล้ว!', pet_full: 'เป้ของบิสกิตเต็มแล้ว', pet_took: 'กระเป๋าเต็ม บิสกิตช่วยเก็บให้แล้ว', pet_guest: 'บนเกาะของเพื่อน ของในเป้จะไม่ถูกบันทึก' },
  en: { pet_open: 'Open pack', pet_name: 'Biscuit', pet_mine: 'My bag', pet_pack: "Biscuit's pack", pet_lv: 'Best friend Lv {lv} · {n} slots', pet_stack: 'Stack matching', pet_all: 'Store all',
        pet_pat: 'Pat', pet_patDone: 'Patted today', pet_heart: 'Biscuit is happy: 1 heart', pet_grew: "Biscuit's pack got bigger!", pet_full: "Biscuit's pack is full", pet_took: 'Bag full: Biscuit kept it for you', pet_guest: "On a friend's island the pack is not saved" } };
const src = f => new URL('../../img/ui/' + f, import.meta.url).href;
const stackOf = id => ITEMS[id]?.stack || 1;

export class PetBag {
  constructor(game, pet){
    this.g = game; this.pet = pet; this.pick = null; i18n.add(WORDS);
    const b = this.btn = document.createElement('button'); b.className = 'npc-talk fit pet-open'; b.hidden = true; b.onclick = () => this.open(); document.body.appendChild(b);
    const el = this.el = document.createElement('div'); el.id = 'petBagP';
    el.innerHTML = '<div class="pWrap"><div class="pCard pMine"><div class="pPlate"><b data-k="pet_mine"></b></div><div class="pGrid pG6"></div><button type="button" class="pBtn" data-do="stack"></button></div>'
      + '<div class="pCard pDog"><div class="pPlate"><b data-k="pet_pack"></b></div><div class="pTop"><span class="pHearts"></span><span class="pLv"></span></div><div class="pGrid pG4"></div>'
      + '<div class="pRow"><button type="button" class="pBtn" data-do="pat"></button><button type="button" class="pBtn p" data-do="all"></button></div></div>'
      + '<button type="button" class="pX" aria-label="close"><img src="' + src('shop-close.svg') + '" alt="" draggable="false"></button></div>';
    document.body.appendChild(el);
    this.mine = el.querySelector('.pMine .pGrid'); this.dog = el.querySelector('.pDog .pGrid');
    el.querySelector('.pX').onclick = () => this.close(); el.addEventListener('pointerdown', e => { if (e.target === el) this.close(); });
    el.querySelectorAll('.pBtn').forEach(x => x.onclick = () => this[x.dataset.do]());
    this.onKey = e => { if (e.code === 'Escape' && this.isOpen) this.close(); }; addEventListener('keydown', this.onKey);
    this.offInv = game.bus.on('inv', () => this.isOpen && this.draw()); i18n.onChange(() => { this.label(); this.isOpen && this.draw(); }); this.label();
  }
  get isOpen(){ return this.el.classList.contains('on'); }
  t(k, v){ return this.g.t(k, v); }
  label(){ this.btn.innerHTML = '<i class="it"><img src="' + src('pet-pack.png') + '" alt="" draggable="false"></i><span>' + this.t('pet_open') + '</span>'; }
  dispose(){ this.btn.remove(); this.el.remove(); removeEventListener('keydown', this.onKey); this.offInv && this.offInv(); }
  open(){ if (!this.pet.data.owned || !this.pet.near(TUNING.pet.openRange + .6)) return; this.g.hud.bag && this.g.hud.bag(false); this.pick = null; this.el.classList.add('on'); this.g.sound.play('pop'); this.draw(); if (this.g.guest) this.g.hud.say(this.t('pet_guest'), 3000); }
  close(){ this.el.classList.remove('on'); this.pick = null; }
  /* the button shows near the dog while nothing else is open; the window shuts when you walk away */
  update(){
    const g = this.g, near = this.pet.data.owned && this.pet.near(TUNING.pet.openRange) && !!TUNING.pet.show;
    const show = near && !this.isOpen && !g.talking && !(g.npcs && g.npcs.talking) && !document.querySelector('#set.on, #craftP.on, #bagP.on, #fishBookP.on, #kradokP.on, #catchReveal.on');
    if (this.btn.hidden === show) this.btn.hidden = !show;
    if (this.isOpen && !this.pet.near(TUNING.pet.openRange + 1.5)) this.close();
  }
  changed(){ this.g.bus.emit('inv', { swap: true }); this.g.saveSoon(); }
  tap(side, i){
    const inv = this.g.inv, D = this.pet.data.slots, arr = s => s === 'mine' ? inv.slots : D, P = this.pick;
    if (!P){ if (arr(side)[i]){ this.pick = { side, i }; this.g.sound.play('pop'); } this.draw(); return; }
    this.pick = null; if (P.side !== side || P.i !== i){ moveSlot(arr(P.side), P.i, arr(side), i, stackOf); this.g.sound.play('place'); this.changed(); } else this.draw();
  }
  /* move a bag slot into the dog's open slots; true when all of it went */
  send(k){ const inv = this.g.inv, s = inv.slots[k]; if (!s) return true; const n = this.pet.slots(), D = this.pet.data.slots;
    if (stackOf(s.id) > 1){ const got = overflow(D, n, s.id, s.n, stackOf); s.n -= got; if (s.n <= 0) inv.slots[k] = null; return s.n <= 0; }
    const free = D.findIndex((x, j) => j < n && !x); if (free < 0) return false; D[free] = s; inv.slots[k] = null; return true; }
  stack(){ const inv = this.g.inv, D = this.pet.data.slots, n = this.pet.slots(), has = new Set(D.slice(0, n).filter(Boolean).map(s => s.id)); let any = false;
    inv.slots.forEach((s, k) => { if (s && has.has(s.id) && stackOf(s.id) > 1){ const b = s.n; this.send(k); any = any || !inv.slots[k] || inv.slots[k].n < b; } }); this.after(any); }
  all(){ const inv = this.g.inv; let any = false, full = false;
    for (let k = HOTBAR; k < inv.slots.length; k++){ const s = inv.slots[k]; if (!s) continue; const b = s.n, done = this.send(k); any = any || done || (inv.slots[k] && inv.slots[k].n < b); full = full || !done; }
    this.after(any, full); }
  after(any, full){ this.pick = null; if (any){ this.g.sound.play('place'); this.changed(); } else { this.g.sound.play('no'); this.draw(); } if (full) this.g.hud.say(this.t('pet_full'), 2200); }
  pat(){ const before = this.pet.slots(); if (!this.pet.pat()){ this.g.sound.play('no'); return; }
    this.g.sound.play('star'); this.g.hud.say(this.t(this.pet.slots() > before ? 'pet_grew' : 'pet_heart'), 2600); this.g.track && this.g.track('pet_pat', { hearts: this.pet.data.hearts }); this.draw(); }
  /* a pickup that did not fit the player's bag goes into the pack when the dog is near (spec: Terraria-style overflow) */
  overflow(id, n){ if (!TUNING.pet.show || !this.pet.data.owned || !this.pet.near(TUNING.pet.teleportDist)) return 0; const got = overflow(this.pet.data.slots, this.pet.slots(), id, n, stackOf);
    if (got > 0){ this.g.saveSoon(); if (!this.said || performance.now() - this.said > 8000){ this.said = performance.now(); this.g.hud.say(this.t('pet_took'), 2400); } this.isOpen && this.draw(); } return got; }
  slotHtml(s){ return this.g.hud.slotHtml(s); }
  draw(){
    const T = TUNING.pet, inv = this.g.inv, P = this.pet.data, n = this.pet.slots(), lv = n >= T.slots12 ? 3 : n >= T.slots9 ? 2 : 1;
    this.el.querySelectorAll('[data-k]').forEach(e => { e.textContent = this.t(e.dataset.k); });
    const cell = (side, i, s, extra = '') => { const d = document.createElement('button'); d.type = 'button'; d.className = 'pCell' + extra + (this.pick && this.pick.side === side && this.pick.i === i ? ' on' : ''); d.innerHTML = this.slotHtml(s); d.onclick = () => this.tap(side, i); return d; };
    this.mine.replaceChildren(...inv.slots.map((s, i) => cell('mine', i, s, i < HOTBAR ? ' hot' : '')));
    this.dog.replaceChildren(...Array.from({ length: MAX_SLOTS }, (_, i) => { if (i < n) return cell('dog', i, P.slots[i]); const d = document.createElement('span'); d.className = 'pCell lock'; d.innerHTML = '<img src="' + src('pet-heart.png') + '" alt="">'; return d; }));
    const need = lv === 1 ? T.heartsLv2 : lv === 2 ? T.heartsLv3 : 0, base = lv === 1 ? 0 : lv === 2 ? T.heartsLv2 : T.heartsLv3;
    this.el.querySelector('.pHearts').innerHTML = '<img src="' + src('pet-heart.png') + '" alt=""><b>' + (need ? (P.hearts - base) + '/' + (need - base) : P.hearts) + '</b>';
    this.el.querySelector('.pLv').textContent = this.t('pet_lv', { lv, n });
    const done = P.patDay === this.g.day.d, pb = this.el.querySelector('[data-do="pat"]'); pb.textContent = this.t(done ? 'pet_patDone' : 'pet_pat'); pb.disabled = done;
    this.el.querySelector('[data-do="stack"]').textContent = this.t('pet_stack'); this.el.querySelector('[data-do="all"]').textContent = this.t('pet_all');
  }
}
