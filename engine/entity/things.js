// Things in the world besides the player: dropped items (walk into them to pick up), critters with
// spawn points that come back after a timer (like field monsters in an online RPG), and small decorations.
import { CRITTER_LOOKS } from './critter-looks.js';
import { critterModel, upgrade } from './critter-models.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clay, shadowAll } from '../fx/materials.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { heldMesh } from './character.js';
import { Body, SEA } from '../physics/body.js';
import { ITEMS, ALIAS } from '../items/items.js';
import { BLOCK } from '../world/voxel.js';

import { applyDef, mobStats, rollDodge } from '../data/gear.js';
import { TUNING, gearMobDefaults } from '../data/tuning.js';
import { HunterMethods, NIGHTBONE, nightNow } from './hunters.js';
import { nearest } from './night.js';
// a landed hit on a mini-boss: 'me' for this device's own player, or a guest's id when its synced position is within reach of the mob
// (economy fix review: a guest's hit message alone, sent from across the island, does not earn a share)
function helped(g, m, from, by){ let who = null;
  if (from === g.player.body) who = 'me';
  else if (typeof by === 'string' && by){ const r = g.net?.remotes?.get(by)?.pos; if (r && Math.hypot(r.x - m.body.x, r.z - m.body.z) <= TUNING.zone.bossHitReach) who = by; }
  if (who) (m.helpers ||= new Map()).set(who, performance.now()); }
export class Drops {
  constructor(game){ this.g = game; this.list = []; }
  spawn(id, x, y, z, { pop = true, n = 1, uid, remote = false, hop = 1, to, wait = .35, roll = null } = {}){   // hop: rare loot jumps higher (TUNING.juice.rareHop); to: a player id, the only one who may take it;
    // wait: seconds it lies free before any pull or magnet (default .35); roll: [kx, kz] = on first touching the ground it bounces once and rolls that way (shaken fruit)
    if (ALIAS[id]) id = ALIAS[id]; if (!ITEMS[id]) return null; const net = this.g.net; uid = uid || (net ? net.id : 'L') + (this.c = (this.c || 0) + 1);
    if (this.list.some(d => d.uid === uid)) return null;
    const m = heldMesh(id), it = ITEMS[id];
    if (!m.children.length && (it.crop || it.food?.buff)){
      const marker = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), clay(it.crop ? '#e9c98a' : '#6ca14d'));
      marker.position.y = .1; m.add(marker);
    }
    m.scale.setScalar(ITEMS[id].place !== undefined ? 1.1 : ITEMS[id].look !== undefined ? .8 : 1); m.position.set(x, y, z); this.g.scene.add(m);
    const d = { uid, id, n, m, body: new Body({ x, y, z, r: .15, h: .3 }), age: 0, bob: Math.random() * 6, to: typeof to === 'string' && to ? to : null, wait: Number.isFinite(wait) ? Math.max(0, Math.min(3, wait)) : .35 };
    if (pop && !remote){ d.body.vy = 4 * hop; d.body.kx = (Math.random() - .5) * 2; d.body.kz = (Math.random() - .5) * 2; }
    if (roll) d.roll = roll;
    const hold = d.to && d.to === net?.id && this.g.player?.pickHoldsAt?.(x, z); if (hold){ d.holdT = hold; m.visible = false; }   /* produce from my own hand pull: unseen while the plant is in his hands, then it goes in from there (player.pickHold) */
    this.list.push(d); if (!remote && net && net.on) net.send({ k: 'drop', uid, id, n, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), ...(d.to && { to: d.to }), ...(d.wait !== .35 && { w: d.wait }), ...(roll && { kx: +roll[0].toFixed(2), kz: +roll[1].toFixed(2) }) }); return d;
  }
  remove(uid){ const k = this.list.findIndex(d => d.uid === uid); if (k >= 0){ this.g.scene.remove(this.list[k].m); this.list.splice(k, 1); } }
  clear(){ this.list.forEach(d => this.g.scene.remove(d.m)); this.list = []; }
  // an addressed drop (crop harvest 2026-12-16: produce flies to whoever reaped it) is pulled to that player from any distance and only
  // they take it; one addressed to a player who has left, or who cannot take it (a full bag), goes back to normal after 3 s. Unaddressed drops keep the magnet range.
  update(dt, t){
    const P = this.g.player.body, net = this.g.net, me = net ? net.id : '';
    for (let k = this.list.length - 1; k >= 0; k--){
      const d = this.list[k];
      if (d.holdT > 0){ d.holdT -= dt; const h = this.g.player.handsMid(new THREE.Vector3()); d.body.x = h.x; d.body.y = h.y - .2; d.body.z = h.z; d.body.vx = d.body.vy = d.body.vz = d.body.kx = d.body.kz = 0;
        if (d.holdT > 0) continue; d.m.visible = true; d.age = Math.max(d.age, d.wait); }
      d.age += dt; const vy0 = d.body.vy; d.body.step(this.g.world, dt, 14);
      if (d.roll && d.body.ground && !d.pull){ d.body.vy = Math.max(1.5, -vy0 * .4); d.body.kx = d.roll[0]; d.body.kz = d.roll[1]; d.roll = null; d.landT = d.age; }   /* the first landing: one bounce, then it rolls */
      const other = d.to && d.to !== me, far = other ? net?.remotes.get(d.to)?.pos : null; if (other && !far && d.age > 3) d.to = null;
      const T = far || P, dx = T.x - d.body.x, dz = T.z - d.body.z, dist = Math.hypot(dx, dz) || 1e-6, dy = d.body.y - T.y, sent = !!d.to && (!other || !!far);
      if (d.age > d.wait && (sent || (!d.to && dist < TUNING.pickup.magnet && dy > -1 && dy < 1.9))){ d.pull = (d.pull || 0) + dt; const sp = 5 + d.pull * 22;
        const step = d.to ? Math.min(sp * dt, dist) : sp * dt;   /* an addressed one stops at its owner (another player's device takes it; mine waits there if my bag is full) */
        d.body.x += dx / dist * step; d.body.z += dz / dist * step; d.m.scale.setScalar((d.base = d.base || d.m.scale.x) * (d.pull < .09 ? 1 + d.pull / .09 * .45 : Math.max(.45, 1.45 - (d.pull - .09) * 3.2)));
        if (sent){ d.body.y += (T.y + .4 - d.body.y) * Math.min(1, dt * 6); d.body.vy = Math.max(d.body.vy, 0); }   /* addressed: rise to the player's height so walls and steps do not stop it */
        if (!other && dist < .55 && Math.abs(dy) < 1.9){ const got = this.g.inv.add(d.id, d.n, true);
          if (got === d.n){ this.g.scene.remove(d.m); this.list.splice(k, 1); this.g.pickup(d.id, got, d.m.position); if (net?.on) net.send({ k: 'took', uid: d.uid }); continue; }
          if (got > 0){ d.n -= got; this.g.pickup(d.id, got, d.m.position); } }
        if (d.to && dist < .55){ d.held = (d.held || 0) + dt; if (d.held > 3){ d.to = null; d.pull = 0; } } }   /* addressed but not taken at its owner (a full bag): after the same 3 s it becomes a normal drop (Task 1 review) */
      d.m.position.set(d.body.x, d.body.y + .12 + (d.body.ground ? Math.sin(t * 3 + d.bob) * .05 : 0), d.body.z); d.m.rotation.y += dt * 2.2;
    }
  }
  save(){ return this.list.map(d => [d.id, d.n, +d.body.x.toFixed(2), +d.body.y.toFixed(2), +d.body.z.toFixed(2)]); }
}

// Critters. Each one belongs to a spawn point; when beaten it comes back there after `respawn` seconds.
// Kinds are data: hit points, speed, how they move, what they leave behind.
// Critter kinds. Every critter is a soft block with a two-tone "drip" skin, big eyes and one small detail;
// they differ by skin, detail and how they behave. sight = cells at which it notices you and gives chase.
export const KINDS = {
  nightbone: NIGHTBONE,   /* the skeleton night hunter (hunters.js) */
  bonelet: { ...gearMobDefaults('bonelet'),   /* real values come from TUNING.boss.minionHp / TUNING.bossFx.minionSpeed, set in tuning.js (reading TUNING here broke loading: circular import) */
    hop: true, drop: 'gel', r: .22, h: .37, respawn: 1e9, top: '#FFF8EC', base: '#F5E6D3', dark: '#F48B36', look: 'bonelet' },
  // meadow critters (home island)
  jelly:  { ...gearMobDefaults('jelly'), hop: true,  drop: 'gel',   r: .27, h: .50, sight: 6, respawn: 15, roam: 8, top: '#f4b321', base: '#fff3d2', dark: '#b97a0c', look: 'honey' },   /* honey cube: honey drips, tiny wings; bees notice you early */
  beetle: { ...gearMobDefaults('beetle'), hop: false, drop: 'apple', r: .26, h: .43, sight: 3, respawn: 20, roam: 8, top: '#e2453c', base: '#fff1e6', dark: '#2a1c1c', look: 'dotbug' },   /* dot bug: red shell, black dots; shy */
  spiky:  { ...gearMobDefaults('spiky'), hop: false, drop: 'apple', r: .29, h: .56,  sight: 5, respawn: 30, roam: 8, top: '#8e6bd8', base: '#f4effd', dark: '#4f8f3a', look: 'thistle' },   /* thistle cube: a pink flower tuft and leaves */
  // for later maps (not spawned on the meadow)
  moss:   { ...gearMobDefaults('moss'), hop: true,  drop: 'seeds', r: .28, h: .52, sight: 5, respawn: 20, roam: 8, top: '#5DAA3C', base: '#E9D7B0', dark: '#3E7A28', look: 'moss' },   /* moss cube with two leaves (reference sheet) */
  // the scarecrow in the corn field (island v6, owner 2026-12-09): a training dummy that takes hits, wobbles and never falls
  dummy:  { hp: 99, speed: 0, hop: false, drop: null, r: .4, h: 2.2, sight: 0, respawn: 1e9, roam: 0, dummy: true, top: '#E5484D', base: '#F5E6D3', dark: '#B57A4E', look: 'dummy' },
  // the mine (floors 1-2): a lump of coal with oak wings that hops low and drops coal (design/mine/MINE-SPEC.md)
  coalbat: { ...gearMobDefaults('coalbat'), hop: true, drop: 'coal_ore', r: .26, h: .48, sight: 5, respawn: 1e9, roam: 4, top: '#3A1F08', base: '#F5E6D3', dark: '#B57A4E', look: 'coalbat' },
  frost:  { ...gearMobDefaults('frost'), hop: true,  drop: 'gel',   r: .27, h: .50, sight: 5, respawn: 20, roam: 8, top: '#5ec8f0', base: '#f2fbff', dark: '#2b8fc0', look: 'frost' }   /* snow map: icy jelly with a snow cap */
};
const skinCache = {};
function skin(K){            // side texture: dark-edged top colour dripping over a light base, with two blush squares
  const k = K.top; if (skinCache[k]) return skinCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = K.base; x.fillRect(0, 0, 128, 128); x.fillStyle = K.top; x.fillRect(0, 0, 128, 62);
  [[10, 18], [42, 26], [74, 18], [104, 24]].forEach(([l, w]) => { x.beginPath(); x.roundRect(l, 50, w, 26 + (l % 3) * 6, 7); x.fill(); });
  x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 0, 128, 8);
  x.fillStyle = '#ff7f8e'; x.beginPath(); x.roundRect(14, 44, 14, 11, 3); x.roundRect(100, 44, 14, 11, 3); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return skinCache[k] = t;
}
// textured skins: each kind gets its own painted surface with a matching bump, like the concept art (moss, kernels, shell, gloss)
const SKINS = {}, cv = () => { const c = document.createElement('canvas'); c.width = c.height = 128; return c; };
const shadeHex = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
function critterSkin(kind, col){ if (SKINS[kind]) return SKINS[kind];
  const c = cv(), x = c.getContext('2d'), b = cv(), y = b.getContext('2d'), R = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(kind.length * 977 + 13);
  x.fillStyle = col; x.fillRect(0, 0, 128, 128); y.fillStyle = '#808080'; y.fillRect(0, 0, 128, 128);
  if (kind === 'spiky'){   // corn-kernel skin: rows of plump rounded kernels with dark gaps
    for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++){ const cx = q * 16 + (r % 2) * 8 + 8, cy = r * 16 + 8;
      x.fillStyle = shadeHex(col, (R() - .5) * .06 + .04); x.beginPath(); x.ellipse(cx, cy, 7, 6.5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(cx - 2, cy - 2, 2.5, 2, 0, 0, 7); x.fill();
      const gr = y.createRadialGradient(cx, cy, 1, cx, cy, 8); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#404040'); y.fillStyle = gr; y.beginPath(); y.ellipse(cx, cy, 7.5, 7, 0, 0, 7); y.fill(); }
  } else if (kind === 'beetle'){   // shell: big soft spots and a seam down the back
    for (let i = 0; i < 9; i++){ const cx = R() * 128, cy = R() * 128, r = 6 + R() * 8; x.fillStyle = shadeHex(col, -.12); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); y.fillStyle = '#5a5a5a'; y.beginPath(); y.arc(cx, cy, r, 0, 7); y.fill(); }
    x.fillStyle = shadeHex(col, -.2); x.fillRect(62, 0, 4, 128); y.fillStyle = '#303030'; y.fillRect(62, 0, 4, 128);
    for (let i = 0; i < 400; i++){ x.fillStyle = `rgba(255,255,255,${R() * .06})`; x.fillRect(R() * 128, R() * 128, 1, 1); }
  } else if (kind === 'jelly'){   // glossy jelly: little bubbles and a soft inner glow
    const gr = x.createRadialGradient(64, 50, 8, 64, 64, 90); gr.addColorStop(0, shadeHex(col, .12)); gr.addColorStop(1, shadeHex(col, -.06)); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 16; i++){ const cx = R() * 128, cy = R() * 128, r = 2 + R() * 5; x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); y.fillStyle = '#a0a0a0'; y.beginPath(); y.arc(cx, cy, r, 0, 7); y.fill(); }
  } else {   // fluffy snow: soft clumps
    for (let i = 0; i < 70; i++){ const cx = R() * 128, cy = R() * 128, r = 3 + R() * 7; x.fillStyle = `rgba(255,255,255,${.15 + R() * .25})`; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); y.fillStyle = `rgba(255,255,255,${.3 + R() * .4})`; y.beginPath(); y.arc(cx, cy, r, 0, 7); y.fill(); }
  }
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = bump.anisotropy = 4;
  return SKINS[kind] = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: kind === 'spiky' ? 2.2 : 1.2, roughness: kind === 'jelly' ? .28 : kind === 'beetle' ? .45 : .75, metalness: 0 }); }
const PART = {}; function partSkin(col){ return PART[col] || (PART[col] = clay(col, { roughness: .45 })); }
const HALO = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,90,70,1)'); gr.addColorStop(.35, 'rgba(255,40,30,.55)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }); })();
const DARK_EYE = new THREE.MeshStandardMaterial({ color: '#1c0d0d', roughness: .4 });
// the colour of a critter's body (its death puff matches it) and its eyes: calm by day, glowing red when hostile
export const mobColor = m => (m.g && m.g.userData.color) || '#9a7be0';
const RED_EYE = new THREE.MeshStandardMaterial({ color: '#ff4a3a', emissive: '#ff2010', emissiveIntensity: 3, roughness: .3, toneMapped: false });
export function eyes(m, mad){ if (m.mad === mad) return; m.mad = mad; const U = m.g.userData; (U.day || []).forEach(o => o.visible = !mad); (U.glints || []).forEach(o => o.visible = !mad);
  (U.body || []).forEach(b => { if (b.userData.c0 !== undefined) b.color.setHex(b.userData.c0).multiplyScalar(mad ? .62 : 1); }); (U.glow || []).forEach(gm => gm.emissiveIntensity = mad ? 3 : 1.6); (U.pupils || []).forEach(p => { p.material = mad ? RED_EYE : p.userData.calm; }); (U.eyes || []).forEach(e => { e.material = mad ? DARK_EYE : e.userData.calm; }); (U.night || []).forEach(o => o.visible = mad); }
// the scarecrow (design/zones mockup, corn A): a post, a cross bar, a red shirt, a round head and a straw hat. Wobbles from its foot.
function scarecrow(){ const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); g.userData.inner = inner; g.userData.color = '#E0A86C';
  const add = (geo, col, x, y, z, f) => { const m = new THREE.Mesh(geo, clay(col, { roughness: .7 })); m.position.set(x, y, z); f && f(m); m.castShadow = true; inner.add(m); return m; };
  add(new THREE.CylinderGeometry(.06, .07, 1.6, 8), '#B57A4E', 0, .8, 0);
  add(new THREE.CylinderGeometry(.045, .045, 1.1, 8), '#B57A4E', 0, 1.15, 0, m => m.rotation.z = Math.PI / 2);
  add(new RoundedBoxGeometry(.52, .5, .28, 3, .08), '#E5484D', 0, 1.05, 0);
  add(new RoundedBoxGeometry(.18, .12, .3, 2, .04), '#F5E6D3', 0, .83, 0);
  for (const s of [-1, 1]) add(new THREE.ConeGeometry(.07, .2, 6), '#E8C34A', s * .6, 1.13, 0, m => m.rotation.z = s * Math.PI / 2);
  add(new THREE.SphereGeometry(.21, 16, 12), '#F5E6D3', 0, 1.5, 0);
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(.03, 8, 6), '#3A1F08', s * .07, 1.53, .19);
  add(new THREE.CylinderGeometry(.36, .36, .03, 20), '#E0A86C', 0, 1.63, 0); add(new THREE.ConeGeometry(.28, .26, 16), '#E0A86C', 0, 1.77, 0);
  scarecrowModel().then(src => { if (!src) return; const m = src.clone(true), box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), k = SCARECROW_H / size.y;
    m.scale.setScalar(k); m.position.set(-(box.min.x + size.x / 2) * k, -box.min.y * k, -(box.min.z + size.z / 2) * k);
    m.traverse(o => { if (o.isMesh){ o.castShadow = true; o.material.metalness = 0; o.material.roughness = Math.max(.55, o.material.roughness ?? .7); } });
    for (const c of [...inner.children]) inner.remove(c); inner.add(m); });
  return g; }
// the owner's pick A (design/corn-field/scarecrow-pick-*.png), made 3D the proven way: local Hunyuan3D-2mv + paint (tools/gen3d_mv.py, paint3d.py)
const SCARECROW_H = 2.25; let SCARECROW = null;
function scarecrowModel(){ return SCARECROW || (SCARECROW = new Promise(res => new GLTFLoader().load(new URL('../../models/scarecrow.glb', import.meta.url).href, gl => res(gl.scene), undefined, () => res(null)))); }
Object.defineProperty(NIGHTBONE, 'kind', { value: 'nightbone' });
export class Mobs {
  constructor(game){ this.g = game; this.list = []; }
  // built from the part tables in critter-looks.js (designed in design/critters/critters-spec.md); beads, feelers, nubs and puffs wiggle
  mesh(kind){
    if (kind === 'dummy') return scarecrow();
    const nm = critterModel(kind); if (nm){ upgrade(nm, kind, .5); return nm; }   // the reference-sheet models; the sculpted ones replace them once loaded
    // owner 2026-11-27: no feet (they bounce like marshmallows), bolder horns/beads/spikes, a textured skin per kind,
    // and at night glowing red eyes, dark eye whites and two little fangs
    const L = CRITTER_LOOKS[kind] || CRITTER_LOOKS.spiky, g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(.9); g.add(inner); g.userData.inner = inner;
    const body = L.parts.find(p => /body/i.test(p.n)) || L.parts[0], drop = body.c[1] - body.d[1] / 2, bc = body.c;   // lower everything so the body sits on the ground
    g.userData.eyes = []; g.userData.pupils = []; g.userData.night = [];
    for (const p0 of L.parts){ if (/foot/i.test(p0.n)) continue;
      const p = { ...p0, d: [...p0.d], c: [p0.c[0], p0.c[1] - drop, p0.c[2]] };
      const extra = /bead|puff|nub|feeler|plate/i.test(p.n);
      if (extra){ const k = /plate/i.test(p.n) ? 1.12 : 1.45; p.d = p.d.map(v => v * k); for (const a of [0, 1, 2]) p.c[a] = (a === 1 ? bc[1] - drop : bc[a]) + (p.c[a] - (a === 1 ? bc[1] - drop : bc[a])) * 1.1; }   // bigger and pushed out a touch
      const [w, h, d] = p.d; let geo;
      if (p.s === 'rbox') geo = new RoundedBoxGeometry(w, h, d, 5, p.r || Math.min(w, h, d) * .2);
      else if (p.s === 'cone') geo = new THREE.CylinderGeometry((p.t || w * .6) / 2, w / 2, h, 20);
      else geo = new THREE.SphereGeometry(.5, 22, 16);
      const face = /eye|pupil|glint|mouth|grin|blush/i.test(p.n);
      const mat = p === p0 || !/body/i.test(p.n) ? (/body/i.test(p.n) ? critterSkin(kind, p.col) : extra ? partSkin(p.col) : clay(p.col, { roughness: /pupil|glint/i.test(p.n) ? .2 : face ? .35 : .6 })) : critterSkin(kind, p.col);
      const m = new THREE.Mesh(geo, /body/i.test(p.n) ? critterSkin(kind, p.col) : mat);
      if (p.s !== 'rbox' && p.s !== 'cone') m.scale.set(w, h, d);
      m.position.set(p.c[0], p.c[1], p.c[2]); m.castShadow = !face; m.userData.part = p.n;
      if (/bead|feeler|nub|puff/i.test(p.n) && !/tail|back/i.test(p.n)) m.userData.wig = p.c[0] < 0 ? -1 : 1;
      if (/pupil/i.test(p.n)){ g.userData.pupils.push(m); m.userData.calm = m.material;
        const halo = new THREE.Sprite(HALO); halo.scale.setScalar(2.6); halo.visible = false; m.add(halo); g.userData.night.push(halo); }
      if (/eye/i.test(p.n) && !/pupil/i.test(p.n)){ g.userData.eyes.push(m); m.userData.calm = m.material; }
      inner.add(m); }
    // two small fangs under the mouth, shown at night
    const mouth = L.parts.find(p => /mouth|grin/i.test(p.n)), fy = (mouth ? mouth.c[1] : .25) - drop - .035, fz = bc[2] + body.d[2] / 2 + .004;
    [-1, 1].forEach(sg => { const f = new THREE.Mesh(new THREE.ConeGeometry(.018, .045, 10), clay('#FFF8EC', { roughness: .3 })); f.rotation.x = Math.PI; f.position.set(sg * .03, fy, fz); f.visible = false; inner.add(f); g.userData.night.push(f); });
    g.userData.color = body.col;
    return g;
  }
  add(x, z, { kind = 'spiky', respawn, roam } = {}){ const KK = KINDS[kind] || KINDS.spiky; if (respawn === undefined) respawn = KK.respawn || 20; if (roam === undefined) roam = KK.roam || 8;
    const W = this.g.world; if (!W.top(x, z)) return; const K = KINDS[kind] || KINDS.spiky;
    const g = this.mesh(kind); const m = { kind, K, g, home: [W.wx(x), W.wx(z)], spawn: [x, z], respawn, roam, hop: Math.random() * 6, flash: 0, dead: false, wait: 0 };
    g.userData.onUpgrade = () => { m.mad = undefined; };   // the sculpted model arrived: let the eyes re-apply day/night
    this.place(m); this.list.push(m); return m;
  }
  /* a critter lands in the water (owner 2026-12-16: "I don't hear the monsters bouncing in the water"): a plop, softer the further away, and a little spray */
  plop(m){ const g = this.g, W = g.world, B = m.body, [cx, , cz] = W.cellOf(B.x, 0, B.z), h = g.room.waterHeight?.(cx, cz); if (h == null || B.y > h - .05) return;
    const P = g.player && g.player.body, d = P ? Math.hypot(B.x - P.x, B.z - P.z) : 99, R = TUNING.wade.plopRange, now = performance.now(); if (d > R) return;
    if (!(this.plopT > now - 90)){ this.plopT = now; g.sound.plop((1 - d / R) ** 1.5 * (m.big || 1)); }
    g.particles.burst(new THREE.Vector3(B.x, h + .04, B.z), { color: '#d8f6ff', n: 6, speed: 1.1, up: 1.6, size: .4, gravity: 14 }); }
  place(m){ const W = this.g.world, [x, z] = m.spawn, k = m.big || 1; m.body = new Body({ x: W.wx(x), y: W.top(x, z) + .01, z: W.wx(z), r: m.K.r * k, h: m.K.h * k }); m.hopT = Math.random(); m.stats = mobStats(m.kind); if (m.maxHp === undefined) m.maxHp = m.stats.sta; m.hp = m.maxHp;   /* HP from the gear stats when the mob is first made; a room may set its own (dungeon red beetle, zone mini-boss) and revives keep it; m.big = a mini-boss's size */ m.hits = 0; m.dead = false; if (!m.g.parent) this.g.scene.add(m.g); }
  kill(m){ if (m.hunter && m.body && !m.dead) this.g.particles.boneSmoke(m.body, m.isBig ? TUNING.night.bigScale : 1);   /* a night skeleton goes up in bone smoke, beaten or at dawn */
    m.dead = true; m.wait = m.respawnFn ? m.respawnFn() : m.respawn; this.g.scene.remove(m.g); }
  revive(m){ if (m.pick){ const c = m.pick(); if (c){ const W = this.g.world; m.spawn = c; m.home = [W.wx(c[0]), W.wx(c[1])]; } }   /* a zone critter comes back at a fresh random spot of its zone (island-zones.js) */
    this.place(m); this.g.particles.burst(new THREE.Vector3(m.body.x, m.body.y + .3, m.body.z), { color: '#fff3df', n: 10, speed: 2 }); }
  follow(l){ const W = this.g.world, cell = s => [Math.round(s[0] + W.H0), Math.round(s[2] + W.H0)]; l.forEach((s, i) => { let m = this.list[i];
    if (s[8] && (!m || !m.hunter || m.isBig !== !!(s[8] & 2))){ const [cx, cz] = cell(s); m = this.makeHunter(cx, cz, { big: !!(s[8] & 2), target: s[9], index: i }); }   /* a night hunter the host made (or a place now holding a different one) */
    if (m && m.hunter){ m.target = s[9]; if (s[8] & 4 && !m.leaving) this.leave(m); if (!(s[8] & 4) && m.leaving && !s[4]){ const [cx, cz] = cell(s); this.makeHunter(cx, cz, { big: m.isBig, target: s[9], index: i }); } }
    if (!m && s[5] && KINDS[s[5]] && i === this.list.length){ m = this.add(...cell(s), { kind: s[5] }) || (this.list[0] && this.add(...this.list[0].spawn, { kind: s[5] })); if (m){ m.raider = true; if (s[4]) this.kill(m); } }   /* a night raider the host made: the 6th field is its kind */
    if (!m) return; if (m.raider && m.dead && !s[4]) m.spawn = cell(s); if (s[6] != null) m.hpK = s[6]; if (s[7] > (m.fightT || 0) + .3) m.fightT = s[7]; if (s[4] && !m.dead){ this.g.particles.burst(m.g.position, { color: mobColor(m), n: 14, speed: 4 }); this.kill(m); } else if (!s[4] && m.dead) this.revive(m); m.net = s; }); }
  /* Night raiders (owner 2026-12-04) were replaced by the skeleton night hunters (owner 2026-12-16): hunt() and friends in hunters.js */
  update(dt){
    if (this.g.room.boss?.talk?.paused) return;
    const P = this.g.player.body, guest = this.g.net && this.g.net.guest, T = TUNING.mob, night = this.g.day && this.g.day.on ? this.g.day.night : 0;
    if (!this.dmg) this.dmg = new Map(); this.houseTick(dt);   /* skeletons crack house blocks: crack pictures, dawn clear (hunters.js) */
    if (!guest && this.g.day && this.g.day.on) this.hunt(dt);
    const N = nightNow(), ps = guest ? null : this.players();   /* the night mode's numbers for ordinary critters; everyone in the room, so critters go for the nearest player, not only the host's (co-op fix 2026-12-16) */
    for (const m of this.list){
      if (m.hunter){ if (!m.dead) this.huntStep(m, dt, guest); continue; }
      if (m.dead){ if (!guest && !m.raider && (m.wait -= dt) <= 0) this.revive(m); continue; }
      if (m.K.dummy){ m.g.position.set(m.body.x, m.body.y, m.body.z); if (m.flash > 0) m.flash -= dt; continue; }   /* the scarecrow stands still; island-zones.js wobbles it */
      { const inn = m.g.userData.inner; m.puffN = (m.puffN ?? night) + (night - (m.puffN ?? night)) * Math.min(1, dt * 1.5);   /* bigger critters, bigger and puffier at night, so small fingers can tap them (owner 2026-12-05) */
        if (inn){ const k = .9 * (T.bodySize + (T.nightSize - T.bodySize) * m.puffN) * (m.big || 1), w = 1 + T.nightPuff * m.puffN; inn.scale.set(k * w, k, k * w); } }
      if (guest){ eyes(m, night > .5); if (m.net){ m.body.x += (m.net[0] - m.body.x) * Math.min(1, dt * 10); m.body.y += (m.net[1] - m.body.y) * Math.min(1, dt * 10); m.body.z += (m.net[2] - m.body.z) * Math.min(1, dt * 10); m.g.rotation.y = m.net[3]; }
        { const up = m.body.y - (m.lastY ?? m.body.y); if (up > .03 && !m.rising) this.g.sound.mobCry(m.kind, 'move', Math.hypot(P.x - m.body.x, P.z - m.body.z)); m.rising = up > .005; m.lastY = m.body.y; } }   /* a friend's game: the host moves the critters, a hop is the body starting to rise */
      else {
        if (m.raider){ m.home[0] = P.x; m.home[1] = P.z; }   /* a raider's home is wherever the player is: it never gives up */
        const Q = nearest(m.body, ps).p || P, dx = Q.x - m.body.x, dz = Q.z - m.body.z, d = Math.hypot(dx, dz), home = Math.hypot(m.body.x - m.home[0], m.body.z - m.home[1]);
        let vx = 0, vz = 0, sp = m.stats.spd * (m.speedK || 1);
        // owner 2026-11-27: by day critters leave you alone unless you hit one (then its own kind nearby joins in);
        // at night every critter turns hostile: glowing red eyes, sees further, runs a little faster and comes for you
        m.angry = Math.max(0, (m.angry || 0) - dt); const dark = night > .5, hostile = (dark && N.sight > 0) || m.angry > 0; eyes(m, dark || m.angry > 0);   /* red eyes every night; Night monsters Off keeps them calm */
        const sight = (m.K.sight || 5) * (dark && N.sight > 0 ? N.sight : 1); if (dark && N.sight > 0) sp *= N.mobSpeed;
        const sees = hostile && (m.raider || d < sight || (m.chasing && d < sight + 2));   // notices you inside its sight, loses you a bit further out
        if (sees && !m.chasing && this.g.floaters) this.g.floaters.add(m.g.position.clone().add(new THREE.Vector3(0, m.K.h + .4, 0)), '!', 'dmg'); m.chasing = sees;
        if (sees && d > .5 && !m.body.kx && (m.raider || home < m.roam * (dark ? TUNING.night.mobLeash : 1))){ vx = dx / d * sp; vz = dz / d * sp; m.g.rotation.y = Math.atan2(dx, dz); }
        else if (home > 3){ vx = -(m.body.x - m.home[0]) / home * sp * .7; vz = -(m.body.z - m.home[1]) / home * sp * .7; m.g.rotation.y = Math.atan2(vx, vz); }
        else {   // calm: potter about near home
          m.wT = (m.wT || 0) - dt; if (m.wT <= 0){ m.wT = 2 + Math.random() * 3; m.goal = Math.random() < .45 ? null : [m.home[0] + (Math.random() - .5) * 5, m.home[1] + (Math.random() - .5) * 5]; }
          if (m.goal){ const gx = m.goal[0] - m.body.x, gz = m.goal[1] - m.body.z, gd = Math.hypot(gx, gz); if (gd > .3){ vx = gx / gd * sp * .35; vz = gz / gd * sp * .35; m.g.rotation.y = Math.atan2(vx, vz); } else m.goal = null; } }
        if (m.kind === 'bonelet'){
          const target = m.bossTarget, dx = target ? target.x - m.body.x : 0, dz = target ? target.z - m.body.z : 0;
          const d = Math.hypot(dx, dz);
          vx = d > m.K.r && !m.body.kx ? dx / d * sp : 0; vz = d > m.K.r && !m.body.kx ? dz / d * sp : 0;
          if (vx || vz) m.g.rotation.y = Math.atan2(vx, vz);
        }
        m.hopT -= dt; if (m.body.ground){ m.body.vx = m.body.vz = 0; if (m.hopT <= 0 && (vx || vz)){ m.body.vy = 5.2; m.hopT = .62; m.squash = .22; this.g.sound.mobCry(m.kind, 'move', d); } } else { m.body.vx = vx * 1.35; m.body.vz = vz * 1.35; }   // no feet: every critter gets about by bouncing
        const ox = m.body.x, oz = m.body.z, wasG = m.body.ground, r = m.body.step(this.g.world, dt); if (r.bumped && m.body.ground) m.body.vy = 6.5; if (!wasG && m.body.ground){ m.squash = .3; this.plop(m); }
        if (m.stay){ const W = this.g.world; if (!m.stay(Math.round(m.body.x + W.H0), Math.round(m.body.z + W.H0))){ m.body.x = ox; m.body.z = oz; m.body.kx = m.body.kz = 0; } }   /* a zone critter never leaves its zone */
        if (m.body.wet) this.place(m);
      }
      m.hop += dt * 7;
      m.g.userData.inner.children.forEach(c => { if (c.userData.wig) c.rotation.z = c.userData.wig * Math.sin(m.hop * 4) * .14; });
      // marshmallow squash and stretch: flattens on landing and before a jump, stretches in the air, jiggles softly at rest
      { m.squash = Math.max(0, (m.squash || 0) - dt); const pre = m.body.ground && m.hopT < .12 && m.chasing ? .12 : 0;
        const k = m.body.ground ? 1 - (m.squash * 1.9 + pre) + Math.sin(m.hop * .9) * .045 : 1.18; m.g.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); m.g.position.set(m.body.x, m.body.y, m.body.z); }
      if (m.flash > 0){ m.flash -= dt; m.g.scale.multiplyScalar(1.25); }
      if (m.kind === 'bonelet' && m.bossTarget?.id === (this.g.net.on ? this.g.net.id : 'me') && Math.hypot(P.x - m.body.x, P.z - m.body.z) < .8 && Math.abs(m.body.y - P.y) < 1) this.bite(m);
      if (((night > .5 && (guest || N.sight > 0)) || m.angry > 0) && Math.hypot(P.x - m.body.x, P.z - m.body.z) < .8 && Math.abs(m.body.y - P.y) < 1) this.bite(m);   /* calm critters do not bite */
      if (!guest && m.angry > 0 && this.g.room.hostBites && this.g.net?.on) this.biteFriends(m);
    }
  }
  /* a critter bites the player: its attack voice and the fight readouts start when the bite really goes for them (not while the player is still blinking safe), even if it then misses */
  /* the host's angry critter next to a friend: the friend's game is told, at most every TUNING.mine.biteEverySec per critter and friend (the friend's
     own game never sees the anger, so it never bit: GPT review 2026-12-20) */
  biteFriends(m){ const net = this.g.net, now = performance.now(), last = m.bitT ||= {};
    for (const r of net.remotes.values()){ const q = r.pos; if (!q || Math.hypot(q.x - m.body.x, q.z - m.body.z) >= .8 || Math.abs(m.body.y - q.y) >= 1) continue;
      if (now - (last[r.id] || 0) < TUNING.mine.biteEverySec * 1000) continue; last[r.id] = now; net.send({ k: 'bite', to: r.id, i: this.list.indexOf(m) }); } }
  bite(m){ const p = this.g.player; if (!(p.safe > 0) && this.g.rules.damage){ this.g.sound.mobCry(m.kind, 'attack'); this.g.readouts && this.g.readouts.fight(m, true); }
    const night = this.g.day && this.g.day.on && this.g.day.night > .5; p.hurt(m.stats.atk * (night && !m.hunter && !this.g.net?.guest ? nightNow().mobAtk || 1 : 1), 'critter', m.body); }
  hit(m, dmg, from, knock = 1, by){
    if (m.K.dummy){ m.hits++; m.flash = .2; m.glowT = TUNING.readout.dummyGlowMs / 1000; const dx = m.body.x - from.x, dz = m.body.z - from.z, d = Math.hypot(dx, dz) || 1; m.wv = Math.max(-4, Math.min(4, (m.wv || 0) + (dx / d) * 1.3 * knock * Math.min(2, .6 + dmg * .2)));
      this.g.particles.burst(new THREE.Vector3(m.body.x, m.body.y + 1.1, m.body.z), { color: '#E0A86C', n: 6, speed: 2.5 });
      const Z = TUNING.zone, every = Math.max(1, Z.strawEvery | 0); if (Z.strawDrop > 0 && m.hits % every === 0) this.g.drops.spawn('straw', m.body.x + (dx / d) * .6, m.body.y + 1.3, m.body.z + (dz / d) * .6, { n: Z.strawDrop | 0 });   /* every few hits a bundle of straw falls out, toward the hitter */
      return false; }   /* the scarecrow: straw flies, it rocks, it never falls */
    if (rollDodge(m.stats.dodge)) return false;
    if (m.boss && dmg > 0) helped(this.g, m, from, by);   /* a mini-boss remembers who really hit it (island-zones.js down pays every helper) */
    m.hp -= applyDef(dmg, m.stats.def); m.hits++; m.flash = .2; m.fightT = TUNING.readout.barHideSec; const T = TUNING.mob; m.angry = T.angryTime;
    for (const o of this.list) if (o !== m && !o.dead && o.kind === m.kind && !(o.angry > 0) && Math.hypot(o.body.x - m.body.x, o.body.z - m.body.z) < T.callRange){   // its own kind comes to help
      o.angry = T.angryTime; if (this.g.floaters) this.g.floaters.add(o.g.position.clone().add(new THREE.Vector3(0, o.K.h + .4, 0)), '!', 'dmg'); } const dx = m.body.x - from.x, dz = m.body.z - from.z, d = Math.hypot(dx, dz) || 1; m.body.kx = dx / d * 7 * knock; m.body.kz = dz / d * 7 * knock; m.body.vy = 4 * Math.sqrt(knock);
    if (m.hp <= 0){ this.kill(m); if (this.g.room && this.g.room.zones) this.g.room.zones.down(m); return true; } return false;
  }
}

Object.assign(Mobs.prototype, HunterMethods);

// Small decorations on top of grass (grass tufts, flowers); cleared when the column changes.
export class Deco {
  constructor(game){ this.g = game; this.byCell = new Map(); }
  add(x, z, kind = Math.random() < .5 ? 'flower' : 'grass'){
    const W = this.g.world, tb = W.topBlock(x, z); if (!tb || tb.b !== BLOCK.grass) return;
    const y = tb.y + 1, g = new THREE.Group(); g.position.set(W.wx(x) + (Math.random() - .5) * .5, y, W.wx(z) + (Math.random() - .5) * .5);
    if (kind === 'flower'){ const st = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .3, 6), clay('#5fb85e')); st.position.y = .15; g.add(st);
      const c = ['#ffd166', '#ff8fa3', '#ffffff', '#b79cf0'][Math.random() * 4 | 0]; for (let i = 0; i < 5; i++){ const p = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), clay(c)); p.position.set(Math.cos(i * 1.257) * .1, .32, Math.sin(i * 1.257) * .1); g.add(p); }
      const m = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), clay('#ffb52e')); m.position.y = .34; g.add(m);
    } else for (let i = 0; i < 3; i++){ const b = new THREE.Mesh(new THREE.ConeGeometry(.07, .34, 6), clay('#5ccf4a')); b.position.set((i - 1) * .1, .17, 0); b.rotation.z = (i - 1) * -.35; g.add(b); }
    shadowAll(g, true, false); this.g.scene.add(g); const k = x + ',' + z; (this.byCell.get(k) || this.byCell.set(k, []).get(k)).push(g);
  }
  clear(x, z){ const k = x + ',' + z; (this.byCell.get(k) || []).forEach(g => this.g.scene.remove(g)); this.byCell.delete(k); if (this.g.softGrass) this.g.softGrass.clear(x, z); }
  clearAll(){ for (const k of [...this.byCell.keys()]) this.clear(...k.split(',').map(Number)); }
}
