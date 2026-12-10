// Fish book (owner 2026-12-10): a 4 x 3 grid (columns sea / creek / pond / river mouth, rows anytime / day / night).
// Blank tiles show the place and a drawn sun / moon hint; caught tiles show the fish render, name, count; a tap on a caught tile shows its true fact below the grid.
// fishSnapshot(id) renders fishModel(id) once on ONE shared offscreen renderer and caches a dataURL (the catch reveal's still fallback and friends' catch bubbles use the same picture);
// the cache is cleared when the fish models land (onFishModels), so a stand-in picture is never kept.
import * as THREE from 'three';
import { FISH, JUNK } from '../rooms/fishing-rules.js';
import { fishModel, onFishModels } from '../rooms/fishing-look.js';
import { i18n } from '../core/i18n.js';

const WORDS = {
  th: { fb_title: 'สมุดปลา', fb_hint: 'แตะปลาที่จับได้ เพื่ออ่านเรื่องของมัน', fb_blank: 'ยังไม่เคยจับได้', fb_x: 'ปิด', fb_count: 'จับได้ {n}', fb_n: '{n} ตัว',
    fb_sea: 'ทะเล', fb_creek: 'ลำธาร', fb_pond: 'บ่อ', fb_mouth: 'ปากแม่น้ำ', fb_both: 'ทั้งวัน', fb_day: 'กลางวัน', fb_night: 'กลางคืน',
    fb_fish: 'สัตว์น้ำ', fb_odd: 'ของแปลกในน้ำ', fb_pcs: '{n} ชิ้น', fb_oddHint: 'แตะของแปลกที่ตกได้ เพื่ออ่านเรื่องของมัน' },
  en: { fb_title: 'Fish book', fb_hint: 'Tap a fish you caught to read about it', fb_blank: 'Not caught yet', fb_x: 'Close', fb_count: 'Caught {n}', fb_n: '{n} caught',
    fb_sea: 'Sea', fb_creek: 'Creek', fb_pond: 'Pond', fb_mouth: 'River mouth', fb_both: 'Anytime', fb_day: 'Day', fb_night: 'Night',
    fb_fish: 'Water animals', fb_odd: 'Odd finds', fb_pcs: '{n} found', fb_oddHint: 'Tap an odd find to read about it' },
};
const HABITATS = ['sea', 'creek', 'pond', 'mouth'], TIMES = ['both', 'day', 'night'];

/* drawn hint icons in the locked palette (Sun, Sky, Ink): sun = day, moon = night, both side by side */
const SUN = (x = 12) => `<circle cx="${x}" cy="12" r="5" fill="#FFC94D" stroke="#3A1F08" stroke-width="2"/><g stroke="#3A1F08" stroke-width="2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return `<path d="M${(x + c * 8).toFixed(1)} ${(12 + s * 8).toFixed(1)}L${(x + c * 10.5).toFixed(1)} ${(12 + s * 10.5).toFixed(1)}"/>`; }).join('')}</g>`;
const MOON = (x = 12) => `<path transform="translate(${x - 12} 0)" d="M15 3.5A9 9 0 1 0 20.5 15 7.2 7.2 0 0 1 15 3.5Z" fill="#A7D8FF" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/>`;
export function timeIcon(time){
  const body = time === 'day' ? SUN() : time === 'night' ? MOON() : SUN(11) + MOON(34);
  return `<svg class="fbIc ${time}" viewBox="0 0 ${time === 'both' ? 46 : 24} 24" aria-hidden="true">${body}</svg>`;
}

/* ---- the shared model render (fish, bait, the Fishy Cat's head) ---- */
let R = null; const cache = new Map();
onFishModels(() => { for (const k of [...cache.keys()]) if (!k.startsWith('npc:')) cache.delete(k); });   /* a picture taken of a stand-in before the fishing models arrived is redrawn from the model */
const W = 256, H = 160;
function setup(){
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setSize(W, H, false); r.setClearColor(0x000000, 0);
  /* bright studio light (key, front fill, rim) so dark animals (squid, catfish, eel) keep their shape on the wooden card */
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff6e8, 0xb8ab98, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2, 4, 3); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff1dc, 1.2); fill.position.set(-1, .5, 4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.0); rim.position.set(-2, 2, -3); scene.add(rim);
  const pic = document.createElement('canvas'); pic.width = W; pic.height = H;
  return { r, scene, pic, cam: new THREE.PerspectiveCamera(28, W / H, .05, 50) };
}
/* the shared studio (renderer, lights, camera, scratch canvas) for a live render: the catch reveal draws its turning model on it each frame
   (it adds its model, renders and removes it again, so a cached snapshot taken in between never sees it) */
export function studio(){ return R = R || setup(); }
/* one picture of a model, cached under key: m is the model (removed and its geometry disposed after), rot its turn,
   w x h the picture size, disc a soft cream disc behind it, frame(m) an optional Box3 to fit (default: the whole model), fit the margin */
export function modelSnapshot(key, make, { w = W, h = H, rot = [.22, -.5, 0], disc = true, frame = null, fit = 1.18, fallback = '' } = {}){
  if (cache.has(key)) return cache.get(key);
  let url = fallback;
  try {
    R = R || setup(); R.r.setSize(w, h, false); R.pic.width = w; R.pic.height = h; R.cam.aspect = w / h; R.cam.updateProjectionMatrix();
    const m = make(); m.rotation.set(...rot); R.scene.add(m); m.updateMatrixWorld(true);
    const box = frame ? frame(m) : new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), t = Math.tan(R.cam.fov * Math.PI / 360);
    const dist = Math.max(size.y / (2 * t), size.x / (2 * t * R.cam.aspect)) * fit + size.z / 2;
    R.cam.position.set(mid.x, mid.y, mid.z + dist); R.cam.lookAt(mid);
    R.r.render(R.scene, R.cam);
    const c = R.pic.getContext('2d'); c.clearRect(0, 0, w, h);
    if (disc){ const gr = c.createRadialGradient(w / 2, h / 2, h * .1, w / 2, h / 2, h * .62); gr.addColorStop(0, 'rgba(255,248,236,1)'); gr.addColorStop(.72, 'rgba(255,244,226,.95)'); gr.addColorStop(1, 'rgba(255,244,226,0)');
      c.fillStyle = gr; c.beginPath(); c.ellipse(w / 2, h / 2, w * .49, h * .49, 0, 0, Math.PI * 2); c.fill(); }
    c.drawImage(R.r.domElement, 0, 0); url = R.pic.toDataURL('image/png');
    R.scene.remove(m); m.traverse(o => { if (o.geometry) o.geometry.dispose(); });   /* materials are the shared clay cache: kept */
  } catch (e){ console.warn('model snapshot failed', key, e); }
  cache.set(key, url); return url;
}
/* the fish picture (book tiles, catch bubbles, the Fishy Cat's sell rows): the render sits on a soft cream disc so it reads on wood */
export function fishSnapshot(id){ return modelSnapshot('fish:' + id, () => fishModel(id), { fallback: 'img/items/' + (JUNK.some(j => j.id === id) ? 'junk_' : 'fish_') + id + '.png' }); }   /* odd finds too (fishModel knows their ids) */

export class FishBook {
  constructor(game, fishing){
    this.g = game; this.F = fishing; i18n.add(WORDS); this.sel = null;
    const el = this.el = document.createElement('div'); el.id = 'fishBookP';
    el.innerHTML = '<div class="card"><div class="fbHead"><h2></h2><div class="fbTabs" role="tablist"><button type="button" data-page="fish"><span></span><i></i></button><button type="button" data-page="odd"><span></span><i></i></button></div><span class="fbProg"></span><button class="fbX" type="button"></button></div><div class="fbGrid"></div><div class="fbDetail"></div></div>';
    this.page = 'fish';   /* 'fish' = the 12 animals, 'odd' = the 10 odd finds (design/fishing/junk/junk.md: blank-first, totals kept apart) */
    el.querySelectorAll('.fbTabs button').forEach(b => { b.onclick = () => { if (this.page === b.dataset.page) return; this.page = b.dataset.page; this.g.sound && this.g.sound.play('pop'); this.draw(); }; });
    document.body.append(el);
    this.grid = el.querySelector('.fbGrid'); this.detail = el.querySelector('.fbDetail');
    el.querySelector('.fbX').onclick = () => this.close();
    el.addEventListener('pointerdown', e => { if (e.target === el) this.close(); });
    const B = document.getElementById('bagFish'); if (B){ B.hidden = false; B.onclick = () => this.open(); }
    i18n.onChange(() => { this.label(); if (this.isOpen) this.draw(); });
    onFishModels(() => { if (this.isOpen) this.draw(); });
    this.label();
  }
  get isOpen(){ return this.el.classList.contains('on'); }
  label(){ const B = document.getElementById('bagFish'); if (B) B.textContent = i18n.t('fb_title'); this.el.querySelector('h2').textContent = i18n.t('fb_title'); this.el.querySelector('.fbX').textContent = i18n.t('fb_x'); }
  open(page = 'fish'){
    this.g.hud.bag(false); this.F.state !== 'idle' && this.F.reelIn();   /* the book is a panel: a line in the water is reeled in, no cost */
    const book = this.F.book(); if (!this.sel || !book[this.sel]) this.sel = (FISH.find(f => book[f.id]) || {}).id || null;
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
    for (const time of TIMES) for (const h of HABITATS){
      const f = FISH.find(x => x.habitat === h && x.time === time), n = book[f.id] || 0, t = document.createElement('button'); t.type = 'button';
      t.className = 'fbT ' + (n ? 'caught' : 'blank') + (n && this.sel === f.id ? ' on' : ''); t.dataset.h = h; t.dataset.time = time; t.dataset.id = f.id;
      if (n){
        t.innerHTML = '<img class="fbImg" alt="" draggable="false"><div class="fbTx"><b></b><i></i></div>' + timeIcon(time);
        const img = t.querySelector('img'); img.src = fishSnapshot(f.id);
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
        t.querySelector('img').src = fishSnapshot(j.id); t.querySelector('b').textContent = th ? j.th : j.en; t.querySelector('i').textContent = i18n.t('fb_pcs', { n });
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
