// Start screen "Who's playing?" and the dressing room (start-screen PLAN-dressing-room.md, phases 1 and 2).
// Picker: round GPT portraits, Dad / Mum / Kid invitations, "+ add kid", saved players with their names.
// Room: room A (owner pick 2026-12-08: low camera over the daisy rug, img/dress/bg-room-a.jpg) with the real 3D character standing on the mat,
// lit to match the picture, turned by dragging; a rail of categories on the left, the options panel on the right.
// Coins and owned items are shared by the device (owner pick A); a new player starts bare-headed (owner pick B).
import * as THREE from 'three';
import { CHARACTERS, loadCharacter, Animator } from '../entity/character.js';
import { wear } from '../entity/wearables.js';
import { WARDROBE, PLANNED_GEAR, GEAR_FROM } from '../data/wardrobe.js';
import { store } from '../core/core.js';
import { profiles, ROLES, NAME_MAX, cleanName } from '../data/profiles.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';

import { SCHOOL_YEARS } from '../core/school-year.js';

const W = {
  th: { who: 'ใครเล่นอยู่?', whoSub: 'แตะรูปของคุณเพื่อเริ่ม', kid: 'ลูก', addKid: 'เพิ่มลูก', pickKid: 'ลูกชายหรือลูกสาว?', back: 'กลับ', done: 'เสร็จแล้ว',
        catBody: 'ตัวละคร', catName: 'ชื่อ', catHat: 'หมวก', catGear: 'อุปกรณ์', catFash: 'แฟชั่น', all: 'ทั้งหมด', fTop: 'เสื้อ', fShoes: 'รองเท้า', gearInfo: 'ได้จากการชนะบอสและช่วย NPC มีพลังจริง', fashInfo: 'ซื้อด้วยเหรียญ ใส่สวย ไม่เพิ่มพลัง', soonItem: 'เร็ว ๆ นี้', from: 'ได้จาก', price: 'ราคา', coinsW: 'เหรียญ', buyNote: 'ซื้อได้ที่ร้านแต่งตัว', emptyChip: 'ของหมวดนี้กำลังมา เร็ว ๆ นี้', ok: 'ตกลง', catVoice: 'เสียง', drag: 'ลากเพื่อหมุน', tap: 'แตะเพื่อลอง', bare: 'ไม่ใส่หมวก', locked: 'ได้จากภารกิจ', isNew: 'ใหม่',
        moreLooks: 'ชุดหน้าตาแบบอื่นกำลังมา เร็ว ๆ นี้', hatsNote: 'ทำภารกิจหรือซื้อที่ร้านแต่งตัว แล้วหมวกจะมาอยู่ที่นี่', nameQ: 'ตั้งชื่อให้ตัวละคร', nameHint: 'พิมพ์ชื่อเล่น ไทยหรืออังกฤษก็ได้',
        namePh: 'ชื่อเล่น', play: 'เล่นเลย', saveErr: 'บันทึกไม่ได้ ลองกดอีกครั้งนะ', loading: 'กำลังเรียกตัวละคร…', loadErr: 'โหลดตัวละครไม่ได้ ลองอีกครั้ง', turnL: 'หมุนซ้าย', turnR: 'หมุนขวา', dress: 'แต่งตัว', newP: 'ใหม่' },
  en: { who: "Who's playing?", whoSub: 'Tap your picture to start', kid: 'Kid', addKid: 'Add kid', pickKid: 'Son or daughter?', back: 'Back', done: 'Done',
        catBody: 'Character', catName: 'Name', catHat: 'Hats', catGear: 'Gear', catFash: 'Fashion', all: 'All', fTop: 'Tops', fShoes: 'Shoes', gearInfo: 'Won from bosses and helping NPCs. Real power', fashInfo: 'Bought with coins. Looks only, no power', soonItem: 'Coming soon', from: 'From', price: 'Price', coinsW: 'coins', buyNote: 'Buy it in the dress-up shop', emptyChip: 'Items for this one are coming soon', ok: 'OK', catVoice: 'Voice', drag: 'Drag to turn', tap: 'Tap to try', bare: 'No hat', locked: 'Earn it in a quest', isNew: 'New',
        moreLooks: 'More looks are coming soon', hatsNote: 'Finish quests or shop in the dress-up shop and your hats show up here', nameQ: 'Name your character', nameHint: 'Type a nickname, Thai or English',
        namePh: 'Nickname', play: 'Play', saveErr: 'Could not save. Please try again', loading: 'Calling your character…', loadErr: 'Could not load the character. Try again', turnL: 'Turn left', turnR: 'Turn right', dress: 'Dress up', newP: 'New' }
};
const t = k => (W[i18n.lang] || W.th)[k] || k;
const KIDS = ['son', 'daughter'];
const roleName = r => ROLES[r][i18n.lang] || ROLES[r].th;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IC = k => `img/dress/ic-${k}.png`, UI = k => `img/dress/ui/${k}.png`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const tune = () => TUNING.dress || {};
let SND = null;   /* the game's Sound (engine/fx/fx.js), set by mountStart */
// two kinds of wearables are planned (owner 2026-12-08): gear and armour from bosses and quests ('gear'), and fashion outfits bought with
// coins in the dressing room ('fashion'). Today's hats have no kind yet; the panel already tags each cell so the two can be shown apart later.
const itemKind = w => w.kind || (TUNING.gearItems && TUNING.gearItems[w.id] && w.slot !== 'hat' ? 'gear' : 'fashion');
// which camera shot and which reaction each category gets
const SHOT = { body: 'body', name: 'body', gear: 'body', fash: 'body', hat: 'head', glasses: 'head', shoes: 'feet' }, REACT = { hat: ['wave', 1.6, 'head'], glasses: ['wave', 1.6, 'head'], top: ['wave', 1.8, 'body'], shoes: ['foottap', 1.6, 'feet'] };

// ---------------------------------------------------------------- the 3D stage
// The room picture is drawn by CSS. The character is drawn on a clear canvas over it, with an orthographic camera placed so its
// feet land on the middle of the mat and its size follows the mat, whatever the screen shape.
// Room A (owner pick 2026-12-08): the camera sits at a child's eye height, the daisy rug fills the front, the back of the room is soft.
// x/y = the daisy centre the feet stand on, w = the rug width, in picture pixels; foot = how far up from the bottom edge the feet sit.
const MAT = { x: 515, y: 664, w: 1180, imgW: 1536, imgH: 864, foot: .12 }, KID_H = 1.45;
class Stage {
  constructor(root){
    this.root = root; this.cv = root.querySelector('.dr-cv');
    const R = this.r = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, alpha: true }); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const S = this.scene = new THREE.Scene();
    // light to match room A: the warm sun comes in through the window behind and to the upper left, so the key is a warm back light
    // that rims the hair and shoulders and lays a soft shadow forward and to the right across the rug; a warm front fill keeps the face
    // clear, and a faint bounce from the right softens the shadow side. Everything a little warm, like the picture.
    this.hemi = new THREE.HemisphereLight('#fff0d8', '#c98f55', 1.2); S.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight('#ffc070', 2.8); key.position.set(-2.4, 3.4, -4.4);   /* lower sun = a longer soft shadow across the rug (owner 2026-12-09 "flat, pasted on") */ key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 16; key.shadow.bias = -.0008; key.shadow.normalBias = .02;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 14 }); S.add(key, key.target);
    this.fill = new THREE.DirectionalLight('#ffe4c0', 1.5); this.fill.position.set(.8, 2.2, 4); S.add(this.fill);
    this.rim = new THREE.DirectionalLight('#ffe2b8', .5); this.rim.position.set(3.4, 2.2, -1.5); S.add(this.rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ color: "#6a3a12", opacity: .58 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(70,35,8,.7)'); gr.addColorStop(.5, 'rgba(70,35,8,.3)'); gr.addColorStop(1, 'rgba(70,35,8,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = .004; S.add(this.blob);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40); const el = 5 * Math.PI / 180;   /* near eye level (owner 2026-12-09: at 14 degrees the character looked bowed) */ this.cam.position.set(0, Math.sin(el) * 20, Math.cos(el) * 20); this.cam.lookAt(0, 0, 0);
    this.turn = new THREE.Group(); S.add(this.turn); this.anim = new Animator(S);
    this.model = null; this.def = null; this.yaw = 0; this.goal = null; this.act = null; this.token = 0; this.on = false; this.last = 0; this.idleT = 0; this.hgt = 1.4;
    this.shot = 'body'; this.v = null;
    // warm light motes drifting in front of the room, and the puff shown when an item is swapped
    this.cv.insertAdjacentHTML('afterend', '<div class="dr-motes" aria-hidden="true">' + '<i></i>'.repeat(7) + '</div><div class="dr-puff" aria-hidden="true">' + '<i></i>'.repeat(8) + '</div>');
    this.fit(); addEventListener('resize', () => this.on && this.fit());
  }
  fit(){
    const w = innerWidth, h = innerHeight, rail = 84, panel = Math.min(300, w * .36), cx = (rail + (w - panel - 12)) / 2;
    const k = Math.max(w / MAT.imgW, h / MAT.imgH) * (tune().bgZoom ?? 1), iw = MAT.imgW * k, ih = MAT.imgH * k;
    const ox = Math.max(w - iw, Math.min(0, cx - MAT.x * k)), oy = Math.max(h - ih, Math.min(0, h * (1 - MAT.foot) - MAT.y * k));
    this.b = { w, h, iw, ih, ox, oy, fx: MAT.x * k + ox, fy: MAT.y * k + oy, ppu: (tune().bodyFrac ?? .57) * h / KID_H };   /* owner 2026-12-09 ("too close"): a kid fills about 57% of the screen height, with air above the head like the Animula reference; adults stand taller by their own size */
    const dpr = Math.min(devicePixelRatio || 1, 1.5); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    if (!this.v) this.v = this.goalShot(); this.apply();
    const kid = this.def ? this.def.size : 1.45; this.blob.scale.set(kid * .5, kid * .45, 1);
  }
  async show(baseId, hat, top = null){
    const my = ++this.token, def = CHARACTERS.find(c => c.id === baseId) || CHARACTERS[0];
    this.root.classList.add('busy'); this.root.classList.remove('fail');
    const m = await loadCharacter(def, top); if (my !== this.token) return false;
    this.root.classList.remove('busy');
    if (!m){ this.root.classList.add('fail'); return false; }
    if (this.model) this.turn.remove(this.model);
    this.model = m; this.def = def; this.turn.add(m); const bx = new THREE.Box3().setFromObject(m); this.hgt = Math.max(.6, bx.max.y - Math.max(0, bx.min.y));
    this.fit(); this.wear(hat); this.anim.held = {}; return true;
  }
  wear(hat){ if (this.model) wear(this.model, this.model.userData.bones, hat || null); }
  // camera shots per category (owner 2026-12-08): the whole body for the character and clothes, head and shoulders for hats and glasses,
  // low and close for shoes. A shot is a zoom z around a focus point (screen y fy, before zooming) that moves to screen y ay; the room
  // picture zooms with the character, so it reads as the camera moving. Eased over about 0.4 s in frame().
  goalShot(){ const b = this.b, T = tune(), S = { body: [1, 0, null], head: [T.headZoom ?? 1.4, .68, .62], feet: [T.feetZoom ?? 1.7, .1, .74] }[this.shot] || [1, 0, null];
    const fy = b.fy - S[1] * this.hgt * b.ppu; return { z: S[0], fy, ay: S[2] === null ? fy : S[2] * b.h }; }
  view(shot){ this.shot = shot; if (reduced() && this.b){ this.v = this.goalShot(); this.apply(); } }
  apply(){ const b = this.b, v = this.v, z = v.z; if (!b || !v) return;
    this.root.style.backgroundSize = `${b.iw * z}px ${b.ih * z}px`; this.root.style.backgroundPosition = `${b.fx + z * (b.ox - b.fx)}px ${v.ay + z * (b.oy - v.fy)}px`;
    this.fx = b.fx; this.fy = v.ay + z * (b.fy - v.fy); this.ppu = b.ppu * z;
    const C = this.cam; C.left = -this.fx / this.ppu; C.right = (b.w - this.fx) / this.ppu; C.top = this.fy / this.ppu; C.bottom = -(b.h - this.fy) / this.ppu; C.updateProjectionMatrix(); }
  // a quick puff of cream dust around the part that changed, and a soft pop
  puff(at = 'head'){ const n = this.root.querySelector('.dr-puff'); if (!n || !this.model) return;
    const y = { head: this.hgt * .95, body: this.hgt * .5, feet: .08 }[at] ?? this.hgt * .5, p = new THREE.Vector3(0, y, 0).project(this.cam), b = this.b;
    n.style.left = ((p.x + 1) / 2 * b.w) + 'px'; n.style.top = ((1 - p.y) / 2 * b.h) + 'px'; n.classList.remove('go'); void n.offsetWidth; n.classList.add('go');
    if (SND){ SND.ensure && SND.ensure(); SND.one('ui-pop', .7, 1.1) || SND.tone && SND.tone(520, 880, .08, 'sine', .25); } }
  react(type = 'cheer', dur = 1.6){ if (reduced()) return; this.act = { type, t: 0, dur, t0: performance.now() }; }
  spin(d){ this.goal = (this.goal ?? this.yaw) + d; }
  start(){ if (this.on) return; this.on = true; this.fit(); this.last = performance.now(); const loop = now => { if (!this.on) return; this.frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop(){ this.on = false; }
  // small signs of life on top of the idle clip (owner 2026-12-09 "stiff"): breathing in the chest, arms resting a little closer to the
  // body, and now and then a glance up at the player with a tilt of the head
  life(dt, tt){ const B = this.model.userData.bones || {}, k = this.sw ?? 1;
    this.gl = (this.gl ?? 3) - dt; if (this.gl < -1.8) this.gl = 4 + Math.random() * 3;
    const g = this.gl < 0 && !this.act ? Math.sin(Math.PI * Math.min(1, -this.gl / 1.8)) : 0, br = Math.sin(tt * 2.1);
    if (B.chest) B.chest.b.rotateX(-.025 * br * k);
    if (B.head){ B.head.b.rotateZ(.13 * g); B.head.b.rotateX(-.07 * g); B.head.b.rotateY(-this.turn.rotation.y * .7 * g); }
    const tuck = (tune().armTuck ?? .14) * (this.act ? 0 : 1); if (B.armL) B.armL.b.rotateZ(-tuck); if (B.armR) B.armR.b.rotateZ(tuck); }
  frame(now){
    const dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    if (this.goal !== null){ this.yaw += (this.goal - this.yaw) * Math.min(1, dt * 9); if (Math.abs(this.goal - this.yaw) < .002){ this.yaw = this.goal; this.goal = null; } }
    // never quite still (owner 2026-12-08): a slow sway and a little look around on top of the idle clip
    const tt = now / 1000, calm = this.act || this.goal !== null || reduced() ? 0 : 1; this.sw = (this.sw ?? 1) + (calm - (this.sw ?? 1)) * Math.min(1, dt * 3);
    this.turn.rotation.y = this.yaw + Math.sin(tt * .55) * .05 * this.sw; this.turn.rotation.z = Math.sin(tt * 1.15) * .022 * this.sw;
    if (this.b && this.v){ const g = this.goalShot(), e = 1 - Math.exp(-dt * 9), v = this.v; if (Math.abs(g.z - v.z) + Math.abs(g.fy - v.fy) + Math.abs(g.ay - v.ay) > .01){ v.z += (g.z - v.z) * e; v.fy += (g.fy - v.fy) * e; v.ay += (g.ay - v.ay) * e; this.apply(); } }
    if (this.act){ this.act.t += dt; if (this.act.t >= this.act.dur) this.act = null; }
    if (this.model){ this.anim.update(dt, { model: this.model, speed: 0, phase: 0, ground: true, vy: 0, action: this.act, hold: 'hand', face: 0, t: now / 1000 }); this.life(dt, tt); }
    this.r.render(this.scene, this.cam);
  }
}

// ---------------------------------------------------------------- DOM
function el(html){ const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
const ICON_SVG = {   /* drawn stand-ins, used only until the GPT button art file loads */
  body: '<svg viewBox="0 0 32 32"><circle cx="16" cy="10" r="6" fill="#F5C9A0" stroke="#3A1F08" stroke-width="2.4"/><path d="M6 29c0-7 4-11 10-11s10 4 10 11Z" fill="#6BAF5D" stroke="#3A1F08" stroke-width="2.4" stroke-linejoin="round"/></svg>',
  name: '<svg viewBox="0 0 32 32"><path d="M5 9h17l6 7-6 7H5Z" fill="#FFC94D" stroke="#3A1F08" stroke-width="2.4" stroke-linejoin="round"/><circle cx="22" cy="16" r="2" fill="#2FB39E"/><path d="M9 14h8M9 18h6" stroke="#3A1F08" stroke-width="2.2" stroke-linecap="round"/></svg>',
  hat: '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="22" rx="13" ry="4.5" fill="#D4975A" stroke="#3A1F08" stroke-width="2.4"/><path d="M8 21c0-8 3-12 8-12s8 4 8 12Z" fill="#E0A86C" stroke="#3A1F08" stroke-width="2.4"/><path d="M8.5 18h15" stroke="#5A3414" stroke-width="3"/></svg>',
  voice: '<svg viewBox="0 0 32 32"><path d="M5 13h5l7-6v18l-7-6H5Z" fill="#F5E6D3" stroke="#3A1F08" stroke-width="2.4" stroke-linejoin="round"/><path d="M21 11a7 7 0 0 1 0 10M24.5 7.5a12 12 0 0 1 0 17" fill="none" stroke="#2FB39E" stroke-width="2.6" stroke-linecap="round"/></svg>',
  done: '<svg viewBox="0 0 32 32"><path d="M6 17l6.5 6.5L26 9" fill="none" stroke="#3A1F08" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 17l6.5 6.5L26 9" fill="none" stroke="#6BAF5D" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  hanger: '<svg viewBox="0 0 32 32"><path d="M16 9a3 3 0 1 1 3-3" fill="none" stroke="#3A1F08" stroke-width="2.4" stroke-linecap="round"/><path d="M16 9v2L4 20h24L16 11" fill="none" stroke="#3A1F08" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 20h14l-1 8H10Z" fill="#FFC94D" stroke="#3A1F08" stroke-width="2.2" stroke-linejoin="round"/></svg>'
};
// GPT-made button art with the drawn icon as a fallback if the file is missing
export const gemIcon = k => `<span class="dr-ic">${ICON_SVG[k] || ''}<img src="${IC(k)}" alt="" draggable="false" onload="this.previousElementSibling&&this.previousElementSibling.remove()" onerror="this.remove()"></span>`;
const ARROW = d => `<svg viewBox="0 0 32 32"><path d="${d < 0 ? 'M25 12a10 10 0 1 0 1 9' : 'M7 12a10 10 0 1 1-1 9'}" fill="none" stroke="#3A1F08" stroke-width="3.4" stroke-linecap="round"/><path d="${d < 0 ? 'M26 4v8h-8' : 'M6 4v8h8'}" fill="none" stroke="#3A1F08" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BACK = `<img class="dr-backi" src="${UI('back')}" alt="" draggable="false">`;   /* clay pieces, owner pick 2026-12-08 "clay on paper" */
// a rail button: the clay ring (ui/gem.png, by CSS) with the drawn picture from the old GPT button set inside it; Done is the green clay tick
const RAIL_PIECE = { gear: 'shield', fash: 'shirt' };
const railIcon = k => RAIL_PIECE[k] ? `<span class="dr-ic dr-in dr-piece"><img src="${UI(RAIL_PIECE[k])}" alt="" draggable="false"></span>` : k === 'done' ? `<span class="dr-ic"><img src="${UI('done')}" alt="" draggable="false"></span>` : `<span class="dr-ic dr-in">${ICON_SVG[k] || ''}<img src="${UI('in-' + k)}" alt="" draggable="false" onload="this.previousElementSibling&&this.previousElementSibling.remove()" onerror="this.remove()"></span>`;
const HAT = c => `<svg class="pic" viewBox="0 0 64 52"><ellipse cx="32" cy="38" rx="29" ry="8" fill="${c}" stroke="#3A1F08" stroke-width="3"/><path d="M15 37C15 18 22 10 32 10s17 8 17 27Z" fill="${c}" stroke="#3A1F08" stroke-width="3"/><path d="M16 31h32" stroke="#5A3414" stroke-width="5"/><circle cx="44" cy="31" r="3" fill="#FFC94D" stroke="#3A1F08" stroke-width="1.6"/></svg>`;
const BARE = '<svg class="pic" viewBox="0 0 64 52"><circle cx="32" cy="27" r="17" fill="none" stroke="#B57A4E" stroke-width="4"/><path d="M20 39 44 15" stroke="#B57A4E" stroke-width="4" stroke-linecap="round"/></svg>';
const TICK = `<img src="${UI('tick')}" alt="" draggable="false">`;
const PLUS = '<svg viewBox="0 0 32 32" width="30" height="30"><path d="M16 6v20M6 16h20" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>';

let ROOT = null, STAGE = null;
function shell(){
  if (ROOT) return ROOT;
  ROOT = el(`<div id="dr" class="dr" hidden>
    <section class="dr-pick" hidden>
      <img class="dr-logo" src="img/dress/logo.webp" alt="FamilyCraft">
      <div class="dr-lang"><button data-l="th">ไทย</button><button data-l="en">EN</button></div>
      <h1 class="dr-title"></h1><div class="dr-row" role="list"></div><p class="dr-sub"><span></span></p>
    </section>
    <section class="dr-room" hidden>
      <canvas class="dr-cv"></canvas>
      <div class="dr-drag" aria-hidden="true"></div>
      <div class="dr-head"><button class="dr-back" type="button">${BACK}<span></span></button><button class="dr-who" type="button"><img alt=""><b></b></button></div>
      <nav class="dr-rail" role="tablist"></nav>
      <div class="dr-catlab" aria-hidden="true"></div>
      <div class="dr-panel"><div class="dr-ptitle"><b></b><small></small></div><div class="dr-pbody"></div></div>
      <div class="dr-foot"><button class="dr-arw" data-d="-1" type="button">${ARROW(-1)}</button><span class="dr-tip"></span><button class="dr-arw" data-d="1" type="button">${ARROW(1)}</button></div>
      <div class="dr-wait"><i></i><span></span></div>
      <div class="dr-toast" role="status"></div>
    </section>
    <div class="dr-modal" hidden><div class="dr-card"></div></div>
  </div>`);
  document.body.appendChild(ROOT);
  ROOT.querySelectorAll('.dr-lang button').forEach(b => b.onclick = () => { i18n.set(b.dataset.l); });
  i18n.onChange(() => { if (!ROOT.hidden) ROOT.dispatchEvent(new Event('relang')); });
  return ROOT;
}
function modal(html){ const m = ROOT.querySelector('.dr-modal'), c = m.querySelector('.dr-card'); c.innerHTML = html; m.hidden = false; return { m, c, close: () => { m.hidden = true; c.innerHTML = ''; } }; }

const YEAR_WORDS = {
  th: ['เลือกชั้นเรียนของลูก', 'ให้ผู้ปกครองเลือก · ปรับได้ทุกเมื่อ', 'โปรไฟล์หลังบันทึก', 'ชั้นเรียนในอังกฤษ', 'อายุ', 'บันทึก', 'เกมจะปรับคำถามบอสและปริศนาตามชั้นเรียน', 'ชั้นเรียน'],
  en: ['Choose your child’s school year', 'For parents · Change anytime', 'Profile preview', 'School year in England', 'Ages', 'Save', 'Boss quizzes and puzzles match their school year.', 'School year']
};
const yearLabel = year => year === 'R' ? 'Reception' : year ? 'Year ' + year.slice(1) : YEAR_WORDS[i18n.lang][7];

function pickSchoolYear(profile, canBack = true){
  return new Promise(resolve => {
    let year = profile.year;
    const M = modal('');
    M.c.classList.add('school-year-card');
    M.c.setAttribute('role', 'dialog');
    M.c.setAttribute('aria-modal', 'true');
    M.c.setAttribute('aria-labelledby', 'school-year-heading');
    const finish = value => {
      ROOT.removeEventListener('relang', draw);
      M.c.classList.remove('school-year-card');
      for (const attr of ['role', 'aria-modal', 'aria-labelledby']) M.c.removeAttribute(attr);
      M.close();
      resolve(value);
    };
    const draw = () => {
      const [heading, guide, preview, curriculum, age, save, effect] = YEAR_WORDS[i18n.lang];
      M.c.innerHTML = `<aside><b>${preview}</b><img src="${ROLES[profile.role].pic}" alt=""><strong>${yearLabel(year)}</strong>
        <b>${esc(profiles.label(profile, i18n.lang))}</b><span>${curriculum}</span></aside>
        <section><h2 id="school-year-heading">${heading}</h2><p>${guide}</p>
        <div class="school-year-tiles">${SCHOOL_YEARS.map((value, i) => `<button type="button" data-year="${value}" aria-pressed="${year === value}" aria-label="${yearLabel(value)}, ${age} ${i + 4}–${i + 5}"><b>${value}</b><span>${age} ${i + 4}–${i + 5}</span></button>`).join('')}</div>
        <footer><span>${effect}</span>${canBack ? `<button type="button" data-year-back>${t('back')}</button>` : ''}<button type="button" data-year-save ${year ? '' : 'disabled'}>${save}</button></footer></section>`;
      for (const button of M.c.querySelectorAll('[data-year]')) button.onclick = () => {
        year = button.dataset.year;
        draw();
        M.c.querySelector('[aria-pressed="true"]').focus();
      };
      const back = M.c.querySelector('[data-year-back]');
      if (back) back.onclick = () => finish(null);
      M.c.querySelector('[data-year-save]').onclick = () => finish(year);
    };
    ROOT.addEventListener('relang', draw);
    draw();
    M.c.querySelector('[aria-pressed="true"], [data-year]').focus();
  });
}

export function mountSchoolYear(game){
  game.profile = profiles.active();
  game.ensureSchoolYear = () => {
    const profile = game.profile;
    if (!profile || !KIDS.includes(profile.role) || profile.year) return;
    if (game.schoolYearPending) return game.schoolYearPending;
    const R = shell(), hidden = R.hidden, dressing = game.dressing;
    R.hidden = false;
    game.dressing = true;
    game.schoolYearPending = pickSchoolYear(profile, false).then(year => {
      game.profile = { ...profile, year };
      game.profile = profiles.put(game.profile, false) || game.profile;
      R.hidden = hidden;
      game.dressing = dressing;
      game.schoolYearPending = null;
    });
    return game.schoolYearPending;
  };
}

// ---------------------------------------------------------------- picker
function frame({ pic, pics, label, cls = '', id, badge }){
  const img = pics ? `<span class="dr-duo">${pics.map(p => `<img src="${p}" alt="" draggable="false">`).join('')}</span>` : pic ? `<img src="${pic}" alt="" draggable="false">` : `<span class="dr-plus">${PLUS}</span>`;
  return `<button class="dr-pf ${cls}" type="button" role="listitem" data-id="${id}"><span class="ring">${img}${badge ? `<i class="dr-new">${badge}</i>` : ''}</span><b>${esc(label)}</b></button>`;
}
function pickKid(){
  return new Promise(res => { const M = modal(`<h2>${t('pickKid')}</h2><div class="dr-two">${KIDS.map(r => frame({ pic: ROLES[r].pic, label: roleName(r), id: r })).join('')}</div><div class="dr-btns"><button class="dr-btn" data-x>${t('back')}</button></div>`);
    M.c.querySelectorAll('.dr-pf').forEach(b => b.onclick = () => { M.close(); res(b.dataset.id); }); M.c.querySelector('[data-x]').onclick = () => { M.close(); res(null); }; });
}
// resolves with the profile that will play (already saved and active)
export function choosePlayer(){
  const R = shell(), P = R.querySelector('.dr-pick'); R.hidden = false; P.hidden = false; R.querySelector('.dr-room').hidden = true;
  return new Promise(done => {
    const draw = () => {
      R.querySelectorAll('.dr-lang button').forEach(b => b.classList.toggle('on', b.dataset.l === i18n.lang));
      P.querySelector('.dr-title').textContent = t('who'); P.querySelector('.dr-sub span').textContent = t('whoSub');
      const all = profiles.all(), has = r => all.some(p => p.role === r), out = [];
      for (const r of ['dad', 'mum']){ const p = all.find(x => x.role === r); out.push(p ? frame({ pic: ROLES[r].pic, label: profiles.label(p, i18n.lang), id: p.id, cls: 'saved', badge: profiles.unseen(p.id).length ? t('newP') : '' }) : frame({ pic: ROLES[r].pic, label: roleName(r), id: 'new:' + r, cls: 'invite' })); }
      const kids = all.filter(p => KIDS.includes(p.role));
      kids.forEach(p => out.push(frame({ pic: ROLES[p.role].pic, label: profiles.label(p, i18n.lang), id: p.id, cls: 'saved', badge: profiles.unseen(p.id).length ? t('newP') : '' })));
      if (!kids.length) out.push(frame({ pics: [ROLES.son.pic, ROLES.daughter.pic], label: t('kid'), id: 'new:kid', cls: 'invite' }));
      out.push(frame({ label: t('addKid'), id: 'new:kid', cls: 'add' }));
      const row = P.querySelector('.dr-row'); row.innerHTML = out.join('');
      for (const p of kids){
        const portrait = Array.from(row.querySelectorAll('.dr-pf')).find(button => button.dataset.id === p.id);
        const group = el('<div class="school-year-profile"></div>');
        portrait.before(group);
        group.append(portrait);
        const badge = el('<button type="button" class="school-year-badge"></button>');
        badge.textContent = yearLabel(p.year);
        badge.onclick = async () => {
          const year = await pickSchoolYear(p);
          if (year) profiles.put({ ...p, year }, false);
          draw();
        };
        group.append(badge);
      }
      row.querySelectorAll('.dr-pf').forEach(b => b.onclick = () => go(b.dataset.id));
      void has;
    };
    const go = async id => {
      let p, isNew = false;
      if (id.startsWith('new:')){ let role = id.slice(4); if (role === 'kid') role = await pickKid(); if (!role) return; p = profiles.make(role); isNew = true; }
      else p = profiles.get(id);
      if (!p) return;
      if (isNew && KIDS.includes(p.role)){
        p.year = await pickSchoolYear(p);
        if (!p.year) return;
      }
      P.hidden = true; R.removeEventListener('relang', draw);
      const saved = await openRoom(p, { isNew, from: 'start' });
      if (saved){ R.hidden = true; done(saved); }
      else { P.hidden = false; R.addEventListener('relang', draw); draw(); }
    };
    R.addEventListener('relang', draw); draw();
  });
}

// ---------------------------------------------------------------- dressing room
// resolves with the saved profile on Done, or null on Back (nothing changes)
export function openRoom(profile, { isNew = false, from = 'game' } = {}){
  const R = shell(), RM = R.querySelector('.dr-room'); R.hidden = false; R.querySelector('.dr-pick').hidden = true; RM.hidden = false;
  R.classList.toggle('ingame', from === 'game');
  if (!STAGE) STAGE = new Stage(RM);
  STAGE.yaw = 0;   /* faces the middle of the screen, like the owner reference (2026-12-09) */ STAGE.goal = null; STAGE.act = null; STAGE.shot = 'body';   /* always opens on the whole body (owner 2026-12-09: the head-close opening looked cramped) */ STAGE.v = null;
  const draft = JSON.parse(JSON.stringify(profile)); let cat = isNew ? 'body' : 'fash', tried = null, chip = 'all', pick = null;
  const mine = new Set([...store.get('fc-owned', []), ...(profile.wear.hat ? [profile.wear.hat] : [])]), hats = WARDROBE.filter(w => w.slot === 'hat' || w.slot === 'top'), unseen = new Set(profiles.unseen(profile.id));
  if (!isNew) RM.classList.add('ready'); else RM.classList.remove('ready');
  const cats = [{ id: 'body', label: 'catBody' }, { id: 'gear', label: 'catGear' }, { id: 'fash', label: 'catFash', dot: () => unseen.size > 0 }];
  const curHat = () => tried !== null ? tried : (draft.wear.hat || null);
  let toastT = 0; const toast = s => { const n = RM.querySelector('.dr-toast'); n.textContent = s; n.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => n.classList.remove('on'), 1800); };
  const loadLook = async () => { RM.querySelector('.dr-wait span').textContent = t('loading'); const ok = await STAGE.show(ROLES[draft.role].base(), curHat(), draft.wear.top || null); if (ok) STAGE.react(isNew ? 'wave' : 'cheer', isNew ? 2.2 : 1.4); else toast(t('loadErr')); };
  return new Promise(done => {
    const head = () => { RM.querySelector('.dr-back span').textContent = t('back'); const w = RM.querySelector('.dr-who'); w.querySelector('img').src = ROLES[draft.role].pic; w.querySelector('b').textContent = profiles.label(draft, i18n.lang);
      RM.querySelector('.dr-tip').textContent = `${t('drag')} · ${t('tap')}`; RM.querySelectorAll('.dr-arw').forEach(b => b.setAttribute('aria-label', t(+b.dataset.d < 0 ? 'turnL' : 'turnR'))); };
    const rail = () => {
      const n = RM.querySelector('.dr-rail');
      n.innerHTML = cats.map(c => `<button class="dr-cat${c.id === cat ? ' on' : ''}" type="button" role="tab" aria-selected="${c.id === cat}" aria-label="${t(c.label)}" data-c="${c.id}">${railIcon(c.id)}${c.dot && c.dot() ? '<i class="dr-dot"></i>' : ''}</button>`).join('')
        + `<button class="dr-cat dr-done" type="button" aria-label="${t('done')}">${railIcon('done')}<span class="dr-donel">${t('done')}</span></button>`;
      n.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { cat = b.dataset.c; tried = null; chip = 'all'; pick = null; STAGE.wear(curHat()); STAGE.view(SHOT[cat] || 'body'); rail(); panel(); };
        b.onpointerenter = () => label(b); b.onfocus = () => label(b); b.onpointerleave = () => label(null); });
      n.querySelector('.dr-done').onclick = finish;
    };
    const label = b => { const l = RM.querySelector('.dr-catlab'); if (!b){ l.classList.remove('on'); return; } l.textContent = b.getAttribute('aria-label'); l.style.top = (b.getBoundingClientRect().top + b.offsetHeight / 2 - 15) + 'px'; l.classList.add('on'); };
    const panel = () => {
      const c = cats.find(x => x.id === cat), body = RM.querySelector('.dr-pbody'); RM.querySelector('.dr-ptitle').hidden = false; RM.querySelector('.dr-ptitle b').textContent = t(c.label); const sm = RM.querySelector('.dr-ptitle small'); sm.textContent = '';
      if (cat === 'body'){
        const roles = KIDS.includes(draft.role) ? KIDS : [draft.role];
        body.innerHTML = roles.map(r => `<button class="dr-opt row${r === draft.role ? ' on' : ''}" type="button" data-r="${r}"><img src="${ROLES[r].pic}" alt=""><span>${roleName(r)}</span><i class="tk">${TICK}</i></button>`).join('') + `<p class="dr-soon">${t('moreLooks')}</p>`;
        body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { if (b.dataset.r === draft.role) return; draft.role = b.dataset.r; head(); panel(); loadLook(); });
      } else {
        // Gear / Fashion, laid out like the owner's reference (2026-12-09): kind tabs, slot chips + coins, a 3-column grid, an info line
        const fash = cat === 'fash', cur = curHat(), coins = Math.max(0, store.get('fc-coins', TUNING.coins.start) | 0);
        const CHIPS = [['all', 'all'], ['hat', 'catHat'], ['top', 'fTop'], ['shoes', 'fShoes']];
        const items = fash ? [{ id: '', slot: 'hat', bare: true }, ...hats] : PLANNED_GEAR;
        const shown = items.filter(w => chip === 'all' || w.slot === chip);
        const nm = w => w.bare ? t('bare') : esc(w[i18n.lang] || w.th);
        const tile = w => {
          if (w.bare) return `<button class="dr-tile fa${!cur ? ' on' : ''}" type="button" data-h=""><span class="pic">${BARE}</span><span class="nm">${t('bare')}</span>${!cur ? `<i class="tk">${TICK}</i>` : ''}</button>`;
          if (fash){ const ok = mine.has(w.id) || !(w.price() > 0), pr = w.price(), on = w.slot === 'top' ? draft.wear.top === w.id : cur === w.id;
            return `<button class="dr-tile fa${on ? ' on' : ''}${ok ? '' : ' lock'}${pick === w.id ? ' pk' : ''}" type="button" data-h="${w.id}"><img class="pic" src="img/dress/items/${w.id}.png" alt="" draggable="false"><i class="kd"><img src="${UI('shirt')}" alt=""></i>`
              + (ok ? `<span class="nm">${nm(w)}</span>` : (pr > 0 ? `<span class="pr"><img src="${UI('coin')}" alt="">${pr}</span>` : `<span class="nm">${t('locked')}</span>`) + `<i class="lk"><img src="${UI('lock')}" alt=""></i>`)
              + (on ? `<i class="tk">${TICK}</i>` : '') + (unseen.has(w.id) ? `<i class="dr-new">${t('isNew')}</i>` : '') + '</button>'; }
          return `<button class="dr-tile ge lock${pick === w.id ? ' pk' : ''}" type="button" data-g="${w.id}"><img class="pic" src="img/dress/items/${w.id}.png" alt="" draggable="false"><i class="kd"><img src="${UI('shield')}" alt=""></i><span class="nm">${esc((sh => typeof sh === 'object' ? sh[i18n.lang] || sh.th : sh)(GEAR_FROM[w.set].short))}</span><i class="lk"><img src="${UI('lock')}" alt=""></i></button>`;
        };
        const p = pick && items.find(w => w.id === pick);
        const info = p ? (fash ? (p.price() > 0 ? `<b>${nm(p)}</b>${t('price')} ${p.price()} ${t('coinsW')} · ${t('buyNote')}` : `<b>${nm(p)}</b>${t('locked')}`) : `<b>${nm(p)} · ${p.stat}</b>${t('from')}: ${esc(GEAR_FROM[p.set][i18n.lang] || GEAR_FROM[p.set].th)} · ${t('soonItem')}`)
          : `<b>${t(fash ? 'catFash' : 'catGear')}</b>${t(fash ? 'fashInfo' : 'gearInfo')}`;
        RM.querySelector('.dr-ptitle').hidden = true;
        body.innerHTML = `<div class="dr-tabs"><button class="dr-tt ge${fash ? '' : ' on'}" type="button" data-t="gear"><img src="${UI('shield')}" alt="">${t('catGear')}</button><button class="dr-tt fa${fash ? ' on' : ''}" type="button" data-t="fash"><img src="${UI('shirt')}" alt="">${t('catFash')}</button></div>`
          + `<div class="dr-meta"><div class="dr-chips">${CHIPS.map(([id, k]) => `<button class="dr-chip${chip === id ? ' on' : ''}" type="button" data-ch="${id}">${t(k)}</button>`).join('')}</div><span class="dr-coins"><img src="${UI('coin')}" alt="">${coins}</span></div>`
          + `<div class="dr-items">${shown.length ? shown.map(tile).join('') : `<p class="dr-soon">${t('emptyChip')}</p>`}</div><div class="dr-info">${info}</div>`;
        body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { if (b.dataset.t === cat) return; cat = b.dataset.t; chip = 'all'; pick = null; rail(); panel(); });
        body.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { chip = b.dataset.ch; pick = null; panel(); });
        body.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { pick = b.dataset.g; panel(); });
        body.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const id = b.dataset.h || null;
          const it = id && WARDROBE.find(w => w.id === id);
          if (id && !mine.has(id) && !(it && !(it.price() > 0))){ pick = id; panel(); return; }
          if (it && it.slot === 'top'){ const top = draft.wear.top === id ? null : id; draft.wear = { ...(draft.wear.hat ? { hat: draft.wear.hat } : {}), ...(top ? { top } : {}) }; pick = null; tried = null; panel();
            loadLook().then(() => { STAGE.puff('body'); STAGE.react(...REACT.top); }); return; }
          if (id && unseen.has(id)){ unseen.delete(id); profiles.seen(profile.id, id); rail(); }
          pick = null; draft.wear = { ...(id ? { hat: id } : {}), ...(draft.wear.top ? { top: draft.wear.top } : {}) }; tried = null; STAGE.wear(id); STAGE.puff('head'); const r = id ? REACT.hat : ['cheer', tune().cheerSec ?? 1.4]; STAGE.react(r[0], r[1]); panel(); });
      }
    };
    const nameStep = (okLabel = 'play') => new Promise(res => {
      const M = modal(`<img class="dr-mpic" src="${ROLES[draft.role].pic}" alt=""><h2>${t('nameQ')}</h2><p>${t('nameHint')}</p><input class="dr-name" type="text" autocomplete="off" spellcheck="false" placeholder="${t('namePh')}"><div class="dr-btns"><button class="dr-btn" data-x>${t('back')}</button><button class="dr-btn go" data-ok disabled>${t(okLabel)}</button></div>`);
      const inp = M.c.querySelector('input'), ok = M.c.querySelector('[data-ok]'); inp.value = draft.name;
      const upd = () => { ok.disabled = !cleanName(inp.value); }; inp.addEventListener('input', upd); inp.addEventListener('compositionend', upd); upd();
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !ok.disabled){ e.preventDefault(); ok.click(); } });
      M.c.querySelector('[data-x]').onclick = () => { M.close(); res(false); }; ok.onclick = () => { draft.name = cleanName(inp.value); M.close(); res(true); };
      setTimeout(() => inp.focus({ preventScroll: true }), 60);
    });
    const close = v => { STAGE.stop(); RM.hidden = true; R.removeEventListener('relang', relang); document.removeEventListener('keydown', key); drag.onpointerdown = null; done(v); };
    async function finish(){
      if (!cleanName(draft.name)){ if (!await nameStep()) return; head(); }
      const saved = profiles.put(draft); if (!saved){ toast(t('saveErr')); return; }
      close(saved);
    }
    RM.querySelector('.dr-back').onclick = () => close(null);
    const who = RM.querySelector('.dr-who'); who.onclick = async () => { if (await nameStep('ok')) head(); };   /* the name is edited from the name pill (no Name tab in the reference) */
    const key = e => { if (!ROOT.querySelector('.dr-modal').hidden) return; if (e.key === 'Escape') close(null); else if (e.key === 'ArrowLeft' && e.target.tagName !== 'INPUT') STAGE.spin(-Math.PI / 4); else if (e.key === 'ArrowRight' && e.target.tagName !== 'INPUT') STAGE.spin(Math.PI / 4); };
    document.addEventListener('keydown', key);
    RM.querySelectorAll('.dr-arw').forEach(b => b.onclick = () => STAGE.spin(+b.dataset.d * Math.PI / 4));
    const drag = RM.querySelector('.dr-drag'); let px = null;
    drag.onpointerdown = e => { px = e.clientX; STAGE.goal = null; STAGE.act = null; drag.setPointerCapture(e.pointerId); };
    drag.onpointermove = e => { if (px === null) return; STAGE.yaw += (e.clientX - px) * .012; px = e.clientX; };
    drag.onpointerup = drag.onpointercancel = () => { px = null; };
    const relang = () => { head(); rail(); panel(); }; R.addEventListener('relang', relang);
    head(); rail(); panel(); STAGE.start(); loadLook();
    const ft = RM.querySelector('.dr-foot'); ft.classList.remove('gone'); clearTimeout(ft._t); ft._t = setTimeout(() => ft.classList.add('gone'), 4000);   /* the turn hint shows for a moment, then the screen stays clean like the reference */
  });
}

// ---------------------------------------------------------------- game glue
// main.js: profilesOn() -> mountStart(game, ready). The island loads behind the start screen; the island's own drawing is paused
// while the start screen or the room is open (game.dressing), and the chosen look is put on the player once both are ready.
export async function applyToGame(game, p){
  if (!game.player || !p) return;
  game.profile = p;
  const base = ROLES[p.role].base(), i = CHARACTERS.findIndex(c => c.id === base);
  const outfitNow = game.player.model ? game.player.model.userData.outfit || null : null;
  if (i >= 0 && (!game.player.avatar || game.player.avatar.id !== base || outfitNow !== (p.wear.top || null))) await game.setAvatar(i, false);
  else if (game.player.model) wear(game.player.model, game.player.model.userData.bones, p.wear.hat || null);
  game.hud && game.hud.who();
}
export function mountStart(game, ready){
  SND = game.sound || null; game.dressing = true;
  choosePlayer().then(async p => { game.track && game.track('profile_play', { role: p.role }); await ready; await applyToGame(game, p); game.dressing = false; if (game.room.id === 'dungeon') await game.ensureSchoolYear(); });
  game.openDress = async () => {
    if (game.dressing) return; let p = profiles.active();
    if (!p){ const av = game.player.avatar && game.player.avatar.id, role = Object.keys(ROLES).find(r => ROLES[r].base() === av) || 'son'; p = profiles.make(role); }
    game.dressing = true; const saved = await openRoom(p, { isNew: false, from: 'game' }); ROOT.hidden = true; game.dressing = false;
    if (saved){ await applyToGame(game, saved); game.track && game.track('dress_done', { role: saved.role, hat: saved.wear.hat || 'none' }); }
  };
}
