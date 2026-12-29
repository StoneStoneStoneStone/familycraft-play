// Fish book (owner 2026-12-10): a 4 x 3 grid (columns sea / creek / pond / river mouth, rows anytime / day / night).
// Blank tiles show the place and a drawn sun / moon hint; caught tiles show the painted clay icon, name, count; a tap on a caught tile shows its true fact below the grid.
// Premium look (owner pick "A mixed with B", 2026-12-10, design/fishing/premium/option-A.png): oak frame, cream paper page, cream item cards with the same
// clay icon as the shop (engine/ui/fish-icons.js). studio() is the ONE shared offscreen renderer the catch reveal draws its live turning model on.
import * as THREE from 'three';
import { FISH, JUNK } from '../rooms/fishing-rules.js';
const NEW_EASY = new Set(['anchovy', 'rasbora', 'goldfish', 'archerfish']);
import { iconUrl } from './fish-icons.js';
import { i18n } from '../core/i18n.js';

const WORDS = {
  th: { fb_title: 'สมุดปลา', fb_hint: 'แตะปลาที่จับได้ เพื่ออ่านเรื่องของมัน', fb_blank: 'ยังไม่เคยจับได้', fb_x: 'ปิด', fb_count: 'จับได้ {n}', fb_n: '{n} ตัว',
    fb_sea: 'ทะเล', fb_creek: 'ลำธาร', fb_pond: 'บ่อ', fb_mouth: 'ปากแม่น้ำ', fb_both: 'ทั้งวัน', fb_day: 'กลางวัน', fb_night: 'กลางคืน',
    fb_fish: 'สัตว์น้ำ', fb_prev: 'หน้าก่อน', fb_next: 'หน้าถัดไป', fb_odd: 'ของแปลกในน้ำ', fb_pcs: '{n} ชิ้น', fb_oddHint: 'แตะของแปลกที่ตกได้ เพื่ออ่านเรื่องของมัน' },
  en: { fb_title: 'Fish book', fb_hint: 'Tap a fish you caught to read about it', fb_blank: 'Not caught yet', fb_x: 'Close', fb_count: 'Caught {n}', fb_n: '{n} caught',
    fb_sea: 'Sea', fb_creek: 'Creek', fb_pond: 'Pond', fb_mouth: 'River mouth', fb_both: 'Anytime', fb_day: 'Day', fb_night: 'Night',
    fb_fish: 'Water animals', fb_prev: 'Previous page', fb_next: 'Next page', fb_odd: 'Odd finds', fb_pcs: '{n} found', fb_oddHint: 'Tap an odd find to read about it' },
};
const HABITATS = ['sea', 'creek', 'pond', 'mouth'], TIMES = ['both', 'day', 'night'];

/* the time hint: the clay sun and moon from the day-night clock (img/ui/clock, owner rule 2026-12-17: icons are papercraft or clay, never drawn lines).
   sun = day, moon = night, both side by side = any time */
const CLOCK = new URL('../../img/ui/clock/', import.meta.url).href, ICO = (f, c = '') => `<img class="${c}" src="${CLOCK}${f}.png" alt="" draggable="false">`;   /* the moon: water blue, a little smaller (owner 2026-12-17) */
export function timeIcon(time){
  const body = time === 'day' ? ICO('sun') : time === 'night' ? ICO('moon-blue', 'mo') : ICO('sun') + ICO('moon-blue', 'mo');
  return `<span class="fbIc ${time}" aria-hidden="true">${body}</span>`;
}

/* ---- the shared live-model studio (the catch reveal's turning model) ---- */
let R = null;
const W = 256, H = 160;
function setup(){
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setSize(W, H, false); r.setClearColor(0x000000, 0);
  /* bright studio light (key, front fill, rim) so dark animals (squid, catfish, eel) keep their shape on the lit pedestal */
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff6e8, 0xb8ab98, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2, 4, 3); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff1dc, 1.2); fill.position.set(-1, .5, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.0); rim.position.set(-2, 2, -3); scene.add(rim);
  return { r, scene, cam: new THREE.PerspectiveCamera(28, W / H, .05, 50) };
}
/* the shared studio (renderer, lights, camera): the catch reveal draws its turning model on it each frame (it adds its model, renders and removes it again) */
export function studio(){ return R = R || setup(); }

export class FishBook {
  constructor(game, fishing){
    this.g = game; this.F = fishing; i18n.add(WORDS); this.sel = null;
    const el = this.el = document.createElement('div'); el.id = 'fishBookP';
    el.innerHTML = '<div class="card"><div class="fbHead"><h2></h2><div class="fbTabs" role="tablist"><button type="button" data-page="fish"><span></span><i></i></button><button type="button" data-page="odd"><span></span><i></i></button></div><span class="fbProg"></span><span class="fbPager"><button type="button" class="fbArrow fbPrev"><img src="img/ui/shop-arrow.svg" alt="" draggable="false"></button><b class="fbPg"></b><button type="button" class="fbArrow fbNext"><img src="img/ui/shop-arrow.svg" alt="" draggable="false"></button></span><button class="fbX" type="button"></button></div><div class="fbGrid"></div><div class="fbDetail"></div></div>';
    this.page = 'fish';   /* 'fish' = the 12 animals, 'odd' = the 10 odd finds (design/fishing/junk/junk.md: blank-first, totals kept apart) */
    el.querySelectorAll('.fbTabs button').forEach(b => { b.onclick = () => { if (this.page === b.dataset.page) return; this.page = b.dataset.page; this.g.sound && this.g.sound.play('pop'); this.draw(); }; });
    document.body.append(el);
    this.fp = 0;   /* the animals' page: 0 = the first 12 as they always were, 1 = the 8 new neighbours (owner pick A, 2026-12-16) */
    el.querySelectorAll('.fbArrow').forEach(b => { b.onclick = () => { const n = b.classList.contains('fbNext') ? 1 : 0; if (n === this.fp) return; this.fp = n; this.g.sound && this.g.sound.play('pop'); this.draw(); }; });
    this.grid = el.querySelector('.fbGrid'); this.detail = el.querySelector('.fbDetail');
    el.querySelector('.fbX').onclick = () => this.close();
    el.addEventListener('pointerdown', e => { if (e.target === el) this.close(); });
    const B = document.getElementById('bagFish'); if (B){ B.hidden = false; B.onclick = () => this.open(); }
    i18n.onChange(() => { this.label(); if (this.isOpen) this.draw(); });
    this.label();
  }
  get isOpen(){ return this.el.classList.contains('on'); }
  label(){ const B = document.getElementById('bagFish'); if (B) B.textContent = i18n.t('fb_title'); this.el.querySelector('h2').textContent = i18n.t('fb_title'); this.el.querySelector('.fbX').textContent = i18n.t('fb_x'); }
  open(page = 'fish'){
    this.g.hud.bag(false); this.F.state !== 'idle' && this.F.reelIn();   /* the book is a panel: a line in the water is reeled in, no cost */
    const book = this.F.book(); if (!this.sel || !book[this.sel]) this.sel = (FISH.find(f => book[f.id]) || {}).id || null;
    if (this.sel){ const f = FISH.find(x => x.id === this.sel); this.fp = f && (NEW_EASY.has(f.id) || f.pool === 'U') ? 1 : 0; }
    this.page = page; this.el.classList.add('on'); this.draw();
  }
  close(){ this.el.classList.remove('on'); }
  draw(){
    const th = i18n.lang === 'th', book = this.F.book(), got = FISH.filter(f => book[f.id]).length, odd = this.F.oddBook ? this.F.oddBook() : {}, gotOdd = JUNK.filter(j => odd[j.id]).length;
    this.el.querySelectorAll('.fbTabs button').forEach(b => { const fish = b.dataset.page === 'fish'; b.classList.toggle('on', b.dataset.page === this.page); b.setAttribute('aria-selected', String(b.dataset.page === this.page));
      b.querySelector('span').textContent = i18n.t(fish ? 'fb_fish' : 'fb_odd'); b.querySelector('i').textContent = (fish ? got : gotOdd) + '/' + (fish ? FISH.length : JUNK.length); });
    this.grid.classList.toggle('odd', this.page === 'odd'); this.el.querySelector('.card').dataset.page = this.page;
    if (this.page === 'odd') return this.drawOdd(th, odd, gotOdd);
    this.el.querySelector('.fbProg').textContent = got + ' / ' + FISH.length; this.grid.innerHTML = '';
    /* 5 rows since the two new neighbours per water (owner pick A, 2026-12-16): the old any-time fish, the new easy fish, the any-time challenger, day, night */
    /* page 1 keeps the first 12 exactly as before (any time / day / night); page 2 holds the 8 new neighbours (the new easy fish, the any-time challenger) */
    const PAGES = [[['both', x => x.pool === 'C' && !NEW_EASY.has(x.id)], ['day', x => x.time === 'day'], ['night', x => x.time === 'night']], [['both', x => NEW_EASY.has(x.id)], ['both', x => x.pool === 'U']]];
    const pg = this.el.querySelector('.fbPager'); pg.querySelector('.fbPg').textContent = (this.fp + 1) + ' / 2'; pg.querySelector('.fbPrev').disabled = this.fp === 0; pg.querySelector('.fbNext').disabled = this.fp === 1;
    pg.querySelector('.fbPrev').title = i18n.t('fb_prev'); pg.querySelector('.fbNext').title = i18n.t('fb_next'); this.grid.dataset.fp = this.fp;
    for (const [time, pick] of PAGES[this.fp]) for (const h of HABITATS){
      const f = FISH.find(x => x.habitat === h && pick(x)); if (!f) continue; const n = book[f.id] || 0, t = document.createElement('button'); t.type = 'button';
      t.className = 'fbT ' + (n ? 'caught' : 'blank') + (n && this.sel === f.id ? ' on' : ''); t.dataset.h = h; t.dataset.time = time; t.dataset.id = f.id;
      if (n){
        t.innerHTML = '<img class="fbImg" alt="" draggable="false"><div class="fbTx"><b></b><i></i></div>' + timeIcon(time);
        t.querySelector('img').src = iconUrl(f);
        t.querySelector('b').textContent = th ? f.th : f.en; t.querySelector('i').textContent = i18n.t('fb_n', { n });   /* words, not ×: the Thai head font draws × like * */
        t.onclick = () => { this.sel = f.id; this.draw(); };
      } else {
        t.innerHTML = timeIcon(time) + '<div class="fbTx"><b></b><i></i></div>'; t.querySelector('b').textContent = i18n.t('fb_' + h); t.querySelector('i').textContent = i18n.t('fb_' + time);
        t.setAttribute('aria-label', i18n.t('fb_blank'));
      }
      this.grid.append(t);
    }
    const f = FISH.find(x => x.id === this.sel);
    this.detail.innerHTML = ''; const add = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; this.detail.append(e); return e; };
    if (f && book[f.id]){ add('b', (th ? f.th : f.en) + ' · ' + (th ? f.en : f.th), 'fbName'); add('span', th ? f.factTh : f.factEn, 'fbFact'); add('i', i18n.t('fb_count', { n: book[f.id] }), 'fbN'); }
    else add('span', i18n.t('fb_hint'), 'fbFact hint');
  }
  /* the Odd finds page: 5 x 2 tiles, blank until landed (a ? and the waters it hides in), then its picture, name and count; the detail line
     shows both names, the joke and the true fact */
  drawOdd(th, odd, got){
    this.el.querySelector('.fbProg').textContent = got + ' / ' + JUNK.length; this.grid.innerHTML = '';
    if (!this.oddSel || !odd[this.oddSel]) this.oddSel = (JUNK.find(j => odd[j.id]) || {}).id || null;
    for (const j of JUNK){
      const n = odd[j.id] || 0, t = document.createElement('button'); t.type = 'button';
      t.className = 'fbT odd ' + (n ? 'caught' : 'blank') + (n && this.oddSel === j.id ? ' on' : ''); t.dataset.id = j.id;
      if (n){
        t.innerHTML = '<img class="fbImg" alt="" draggable="false"><div class="fbTx"><b></b><i></i></div>';
        t.querySelector('img').src = iconUrl(j); t.querySelector('b').textContent = th ? j.th : j.en; t.querySelector('i').textContent = i18n.t('fb_pcs', { n });
        t.onclick = () => { this.oddSel = j.id; this.draw(); };
      } else {
        t.innerHTML = '<span class="fbQ" aria-hidden="true">?</span><div class="fbTx"><b></b></div>'; t.querySelector('b').textContent = j.waters.map(h => i18n.t('fb_' + h)).join(' · ');
        t.setAttribute('aria-label', i18n.t('fb_blank'));
      }
      this.grid.append(t);
    }
    const j = JUNK.find(x => x.id === this.oddSel);
    this.detail.innerHTML = ''; const add = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; this.detail.append(e); return e; };
    if (j && odd[j.id]){ add('b', (th ? j.th : j.en) + ' · ' + (th ? j.en : j.th), 'fbName'); add('span', '“' + (th ? j.jokeTh : j.jokeEn) + '”', 'fbJoke'); add('span', th ? j.factTh : j.factEn, 'fbFact'); }
    else add('span', i18n.t('fb_oddHint'), 'fbFact hint');
  }
}
