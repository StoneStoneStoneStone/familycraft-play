// Catch reveal, design A "Spotlight" (design/fishing/junk/reveal.md + reveal-A.png, owner 2026-12-10): every landed catch, animal or odd find,
// opens one full-screen moment: a short freeze and flash, the 3D model big in the middle turning slowly (1 turn / 8 s) on a lit stage with rays,
// the Thai name big with the English under it (both on purpose), the type badge, NEW! on the first catch, the true fact on cream paper,
// the joke for odd finds, the sell value and a speaker that reads the name and fact (th-TH then en-GB). "แตะเพื่อไปต่อ" opens after 1 s and needs a
// fresh press. Rapid catches queue (one gate each); recasting waits while the queue is open. Friends only see a small bubble over the catcher's head.
// Layout is drawn on an 844 x 390 board scaled to the screen, so every size holds at phone size.
// Premium look (owner pick "A mixed with B", 2026-12-10, design/fishing/premium): the centre is B, the live model turning over the lit oak pedestal
// (reveal_pedestal) with the soft rays behind it (reveal_rays, slow turn, screen blend) and the warm glow on its top (reveal_glow); everything around it
// is A: the oak frame, the teal (animal) or riverbed (odd find) wash, the painted type plate, the NEW! ribbon, the oak-and-cream plaque with the
// name, the English word, the joke, the fact, the speaker and Continue, the painted coin. A friend's bubble is the painted cream bubble with the clay icon.
import * as THREE from 'three';
import { fishModel } from '../rooms/fishing-look.js';
import { studio } from './fishbook.js';
import { iconUrl, fishingImg, coinImg } from './fish-icons.js';
import { i18n } from '../core/i18n.js';

const BW = 844, BH = 390, GATE = 1, IN = .5, FACT = .75, OUT = .15, TURN = 8, BUBBLE = 2;
const MODEL = 320, PED_TOP = 240, PED_MID = 256;   /* the model canvas size and the pedestal's lit top in the board's padding box (css/fishing.css .crModel / .crStage) */
const COIN = coinImg('crCoinIc');
const SPEAK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#3A1F08"/><path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#3A1F08" stroke-width="2" stroke-linecap="round"/></svg>';
const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class CatchReveal {
  constructor(game){
    this.g = game; this.queue = []; this.cur = null; this.seen = new Set(); this.seq = 0; this.bubbles = new Map(); this._v = new THREE.Vector3();
    const el = this.el = document.createElement('div'); el.id = 'catchReveal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const img = (cls, name) => `<img class="${cls}" src="${fishingImg(name)}" alt="" draggable="false">`;
    el.innerHTML = `<div class="crDim"></div><div class="crFlash"></div><div class="crBoard"><div class="crScene">
      ${img('crRays', 'reveal_rays.png')}${img('crStage', 'reveal_pedestal.png')}${img('crGlow', 'reveal_glow.png')}<canvas class="crModel" width="680" height="680" aria-hidden="true"></canvas></div>
      <p class="crType"><b lang="th"></b><span lang="en"></span></p>
      <div class="crCoin" aria-label="ราคาขาย / Sell value">${COIN}<b></b><span class="crSellW"></span></div>
      <p class="crFull"><span lang="th">กระเป๋าเต็ม ปล่อยกลับน้ำไปแล้ว</span><span lang="en">Bag full, so it went back in the water</span></p>
      <div class="crPlaque"><p class="crNew"><b lang="th">ใหม่!</b><span lang="en">NEW!</span></p>
      <div class="crInfo"><h2 class="crTh" lang="th"></h2><p class="crEn" lang="en"></p></div>
      <div class="crJoke"><p class="crJokeTh" lang="th"></p><p class="crJokeEn" lang="en"></p></div>
      <div class="crPaper"><div class="crFact"><p class="crFactTh" lang="th"></p><p class="crFactEn" lang="en"></p></div><button class="crSpeak" type="button" aria-label="ฟังเสียง / Listen">${SPEAK}</button></div>
      <button class="crGo" type="button" disabled><b lang="th">แตะเพื่อไปต่อ</b><span lang="en">Tap to continue</span></button></div></div>`;
    document.body.append(el);
    this.board = el.querySelector('.crBoard'); this.cv = el.querySelector('.crModel'); this.ctx = this.cv.getContext('2d'); this.go = el.querySelector('.crGo');
    /* a fresh press: only a pointer that went down after the gate opened (a held press from the catch or the last reveal never counts) */
    el.addEventListener('pointerdown', e => { this.armed = !!this.cur && this.cur.t >= GATE && !e.target.closest('.crSpeak'); });
    el.addEventListener('click', e => { if (e.target.closest('.crSpeak')) return; if (this.armed){ this.armed = false; this.next(); } });
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && this.cur && this.cur.t >= GATE){ e.preventDefault(); this.next(); } });
    el.querySelector('.crSpeak').onclick = () => this.speak();
    addEventListener('resize', () => this.fit());
    this.sellWord(); i18n.onChange(() => this.sellWord());
    try { window.speechSynthesis && speechSynthesis.addEventListener('voiceschanged', () => { el.querySelector('.crSpeak').hidden = !this.voices().length; }); } catch (e){}   /* voices often arrive after load */
  }
  /* the coin pill's word follows the game language (fix4: Thai mode said SELL): ขายได้ in Thai, SELL in English */
  sellWord(){ const w = this.el.querySelector('.crSellW'), th = i18n.lang === 'th'; w.textContent = th ? 'ขายได้' : 'SELL'; w.lang = th ? 'th' : 'en'; }
  get active(){ return !!this.cur || this.queue.length > 0; }
  /* a landed catch, in order: c = { f (an animal or odd-find row), first, full, key }; repeated delivery of one key is dropped */
  push(c){
    const key = c.key ?? ++this.seq; if (this.seen.has(key)) return false; this.seen.add(key);
    this.queue.push({ ...c, key }); if (!this.cur) this.start(); return true;
  }
  start(){
    const c = this.cur = this.queue.shift(); if (!c) return this.hide();
    c.t = 0; c.out = -1; this.armed = false; this.focusWas = this.focusWas || document.activeElement;
    const f = c.f, el = this.el, $ = s => el.querySelector(s);
    el.classList.toggle('odd', !!f.junk); el.classList.toggle('first', !!c.first); el.classList.toggle('full', !!c.full); el.classList.remove('in', 'fact', 'ready', 'out');
    $('.crType b').textContent = f.junk ? 'ของแปลก' : 'สัตว์น้ำ'; $('.crType span').textContent = f.junk ? 'Odd find' : 'Animal';
    $('.crTh').textContent = f.th; $('.crEn').textContent = f.en; $('.crFactTh').textContent = f.factTh; $('.crFactEn').textContent = f.factEn;
    $('.crJokeTh').textContent = f.jokeTh || ''; $('.crJokeEn').textContent = f.jokeEn || ''; $('.crCoin b').textContent = String(f.sell);
    this.go.disabled = true; $('.crSpeak').hidden = !this.voices().length; this.stopSpeech();
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); this.fit();
    this.model(f.id); this.draw(0);
    this.g.track && this.g.track('fish', { ev: 'reveal', id: f.id, junk: !!f.junk, first: !!c.first });
  }
  /* the board keeps its 844 x 390 layout and is scaled to fit the screen */
  fit(){ const s = Math.min(innerWidth / BW, innerHeight / BH); this.board.style.transform = `translate(-50%, -50%) scale(${s})`; }
  /* the live model: fishModel(id) on a turntable (tilt on the outer group, turn on the inner), sized from its bounding sphere so no turn clips it */
  model(id){
    this.drop(); const m = fishModel(id), tilt = new THREE.Group(), turn = new THREE.Group(); turn.add(m); tilt.add(turn); tilt.rotation.x = .2;
    const box = new THREE.Box3().setFromObject(m), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); m.position.sub(mid);
    this.rig = { tilt, turn, m, r: Math.max(.2, size.length() / 2), id };
    this.stand(size.y / 2 / this.rig.r);
  }
  /* the model stands on the pedestal: the canvas is moved so the model's lowest point (half its height below the middle, in units of the framed radius)
     sits just above the pedestal's lit top (PED_TOP in the board's padding box, centred on PED_MID); a turn about the vertical axis keeps that height */
  stand(hb){ hb = Math.min(1, hb); const sz = Math.min(MODEL, Math.round((PED_TOP - 14) / (Math.max(.3, hb) * 1.02))), half = sz / 2, st = this.cv.style;   /* a tall find shrinks so its top stays inside the board */
    st.width = st.height = sz + 'px'; st.left = Math.round(PED_MID - half) + 'px'; st.top = Math.round(PED_TOP - half - hb * half * 1.02 - 2) + 'px'; }
  /* no live model (no second WebGL context): the painted clay icon stands on the pedestal instead, the frame goes on */
  still(f){ this.drop(); this.stand(.45); const img = new Image(), ctx = this.ctx, cv = this.cv, id = f.id; img.onload = () => { if (!this.cur || this.cur.f.id !== id) return; const s = Math.min(cv.width * .8 / img.width, cv.height * .8 / img.height);
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, (cv.width - img.width * s) / 2, (cv.height - img.height * s) / 2, img.width * s, img.height * s); }; img.src = iconUrl(f); }
  drop(){ if (!this.rig) return; this.rig.tilt.traverse(o => o.geometry?.dispose()); this.rig = null; }
  draw(t){
    if (!this.rig) return; const S = studio(), R = this.rig, w = this.cv.width, h = this.cv.height;
    R.turn.rotation.y = -.55 + (reduced() ? 0 : t / TURN * Math.PI * 2);
    S.r.setSize(w, h, false); S.cam.aspect = 1; S.cam.fov = 28; S.cam.updateProjectionMatrix();
    const d = R.r / Math.sin(S.cam.fov * Math.PI / 360) * 1.02; S.cam.position.set(0, 0, d); S.cam.lookAt(0, 0, 0);
    S.scene.add(R.tilt); R.tilt.updateMatrixWorld(true); S.r.render(S.scene, S.cam); S.scene.remove(R.tilt);
    this.ctx.clearRect(0, 0, w, h); this.ctx.drawImage(S.r.domElement, 0, 0, w, h);
  }
  update(dt){
    this.updateBubbles(dt); const c = this.cur; if (!c) return;
    c.t += dt; const el = this.el;
    if (c.out >= 0){ c.out += dt; if (c.out >= OUT){ this.cur = null; this.drop(); if (this.queue.length) this.start(); else this.hide(); } return; }
    if (c.t >= IN) el.classList.add('in'); if (c.t >= FACT) el.classList.add('fact');
    if (c.t >= GATE && this.go.disabled){ this.go.disabled = false; el.classList.add('ready'); try { this.go.focus({ preventScroll: true }); } catch (e){} }
    if (c.t >= IN - .1 && !c.still) try { this.draw(c.t - IN); } catch (e){ c.still = true; this.still(c.f); }   /* no second WebGL context (iOS limits, low memory): a still picture, the frame goes on */
  }
  /* tests: run the reveal clock forward */
  skip(sec){ for (let k = 0, n = Math.ceil(sec / .02); k < n; k++) this.update(Math.min(.02, sec - k * .02)); }
  /* Continue: only once the gate is open; fades out, then the next queued catch takes focus with its own fresh 1 s gate */
  next(){ const c = this.cur; if (!c || c.t < GATE || c.out >= 0) return false; c.out = 0; this.el.classList.add('out'); this.stopSpeech(); this.g.sound && this.g.sound.play('pop');
    this.g.track && this.g.track('fish', { ev: 'reveal_done', id: c.f.id, junk: !!c.f.junk, ms: Math.round(c.t * 1000) }); return true; }
  hide(){ this.cur = null; this.drop(); this.el.classList.remove('on', 'in', 'fact', 'ready', 'out'); this.stopSpeech();
    const f = this.focusWas; this.focusWas = null; if (f && f.focus && document.contains(f)) try { f.focus({ preventScroll: true }); } catch (e){} }
  /* drop everything at once (tests, leaving the room) */
  clear(){ this.queue.length = 0; this.hide(); }

  /* ---- the speaker: name + fact in Thai, then in English; hidden when the device has no voice ---- */
  voices(){ try { return (window.speechSynthesis && speechSynthesis.getVoices()) || []; } catch (e){ return []; } }
  speak(){
    const c = this.cur; if (!c || !window.speechSynthesis) return; this.stopSpeech(); const V = this.voices(), f = c.f;
    const say = (text, lang) => { const v = V.find(x => x.lang && x.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2))); if (!v && lang !== 'en-GB') return; const u = new SpeechSynthesisUtterance(text); u.lang = lang; if (v) u.voice = v; u.rate = .92; speechSynthesis.speak(u); };
    say(f.th + '. ' + f.factTh, 'th-TH'); say(f.en + '. ' + f.factEn, 'en-GB'); this.g.track && this.g.track('fish', { ev: 'reveal_speak', id: f.id });
  }
  stopSpeech(){ try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e){} }

  /* ---- a friend's catch: a 128 x 56 painted cream bubble over their head for 2 s (the clay icon, Thai 12/17, English 10/14); a newer one replaces theirs ---- */
  bubble(fid, f, pos){
    let b = this.bubbles.get(fid); if (!b){ const e = document.createElement('div'); e.className = 'crBubble'; e.innerHTML = '<img alt="" draggable="false"><p><b lang="th"></b><span lang="en"></span></p>'; document.body.append(e); b = { e }; this.bubbles.set(fid, b); }
    b.t = 0; b.pos = pos; b.e.querySelector('img').src = iconUrl(f); b.e.querySelector('b').textContent = f.th; b.e.querySelector('span').textContent = f.en;
    b.e.classList.remove('on'); void b.e.offsetWidth; b.e.classList.add('on'); this.place(b); return b.e;
  }
  place(b){
    const g = this.g, cam = g.camera, v = this._v; if (!cam) return; v.set(b.pos.x, b.pos.y, b.pos.z).project(cam);
    const behind = v.z > 1, x = (v.x * .5 + .5) * innerWidth, y = (-v.y * .5 + .5) * innerHeight, s = Math.min(innerWidth / BW, innerHeight / BH);
    const w = 128 * s, h = 56 * s, L = Math.min(innerWidth - w - 6, Math.max(6, x - w / 2)), T = Math.min(innerHeight - h - 6, Math.max(6, y - h - 6 * s));
    b.e.style.transform = `translate(${L}px, ${T}px) scale(${s})`; b.e.style.visibility = behind ? 'hidden' : 'visible';
  }
  updateBubbles(dt){
    for (const [id, b] of this.bubbles){ b.t += dt; const rp = this.g.net && this.g.net.remotes && this.g.net.remotes.get(id);
      if (rp && rp.pos) b.pos = { x: rp.pos.x, y: rp.pos.y + 2.25, z: rp.pos.z };   /* anchored to the friend's head as they move */
      if (b.t >= BUBBLE){ b.e.remove(); this.bubbles.delete(id); continue; } this.place(b); }
  }
}
