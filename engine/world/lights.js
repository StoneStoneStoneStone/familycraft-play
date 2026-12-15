// Placed lights (owner 2026-12-15): torches, lanterns, campfires and candles the family sets down, like a block game. The voxel world holds the
// block id (not solid, not drawn as a cube); this draws each one and its glow. Only the few lights nearest the player get a real light source
// (a fixed pool, so the scene's light count never changes and nothing recompiles); the rest still glow through their emissive flames.
// A light whose wall or floor is dug away drops back out as an item. Which side each light sits on is kept (save() / the saved faces).
// Looks: the owner picked design/mine/img/lights-a.png (2026-12-16). Each light is sculpted from that sheet the proven way (tools/gen3d.py +
// paint3d.py) into models/light-<kind>.glb; the simple built shapes below show until it has loaded (or if it is missing).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLOCK, BLOCKS } from './voxel.js';
import { clay } from '../fx/materials.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { LIGHT_KINDS, mountOf, nearest } from './light-rules.js';

i18n.add({ th: { torch: 'คบเพลิง', lantern: 'ตะเกียง', campfire: 'กองไฟ', candle: 'เทียน' }, en: { torch: 'Torch', lantern: 'Lantern', campfire: 'Campfire', candle: 'Candle' } });
const KIND_OF = Object.fromEntries(Object.keys(LIGHT_KINDS).map(k => [BLOCK[k], k]));
const key = (x, y, z) => x + ',' + y + ',' + z;
const C = { oak: '#B57A4E', oakD: '#8A5632', iron: '#4A4F55', ironD: '#33373C', stone: '#8C8A86', wax: '#F5E6D3', flame: '#FFB13B', core: '#FFE48A', glass: '#FFC870' };

// a soft oak grain, drawn once
let GRAIN = null;
function grain(){ if (GRAIN) return GRAIN; const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 22; i++){ const px = Math.random() * 64, w = .6 + Math.random() * 1.6; x.strokeStyle = `rgba(90,50,20,${.12 + Math.random() * .18})`; x.lineWidth = w; x.beginPath();
    for (let y = 0; y <= 128; y += 8) x.lineTo(px + Math.sin(y * .05 + i) * 2.2, y); x.stroke(); }
  GRAIN = new THREE.CanvasTexture(c); GRAIN.colorSpace = THREE.SRGBColorSpace; GRAIN.wrapS = GRAIN.wrapT = THREE.RepeatWrapping; return GRAIN; }
const wood = col => { const m = clay(col, { roughness: .78 }); m.map = grain(); return m; };
const box = (w, h, d, r, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
const flameMat = () => new THREE.MeshStandardMaterial({ color: C.flame, emissive: C.flame, emissiveIntensity: 2.2, roughness: .4, toneMapped: false });
function flame(s){ const g = new THREE.Group(), outer = new THREE.Mesh(new THREE.ConeGeometry(.09 * s, .26 * s, 7), flameMat()), core = new THREE.Mesh(new THREE.ConeGeometry(.05 * s, .15 * s, 7), new THREE.MeshBasicMaterial({ color: C.core, toneMapped: false }));
  outer.position.y = .13 * s; core.position.y = .08 * s; g.add(outer, core); g.userData.flame = true; return g; }

const LOOKS = {
  torch(){ const g = new THREE.Group(), stick = box(.1, .44, .1, .025, wood(C.oak)); stick.position.y = .22; const band = box(.14, .07, .14, .02, clay(C.iron, { roughness: .5 })); band.position.y = .42;
    const f = flame(1); f.position.y = .46; g.add(stick, band, f); return g; },
  lantern(){ const g = new THREE.Group(), iron = clay(C.iron, { roughness: .45 });
    const base = box(.3, .05, .3, .015, iron), cap = base.clone(); base.position.y = .03; cap.position.y = .37; g.add(base, cap);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){ const p = box(.045, .32, .045, .01, iron); p.position.set(x * .13, .2, z * .13); g.add(p); }
    const glow = new THREE.Mesh(new THREE.BoxGeometry(.22, .26, .22), new THREE.MeshStandardMaterial({ color: C.glass, emissive: C.glass, emissiveIntensity: 1.6, toneMapped: false })); glow.position.y = .2; g.add(glow);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.07, .018, 8, 16), iron); ring.position.y = .46; g.add(ring); g.userData.glass = glow; return g; },
  campfire(){ const g = new THREE.Group(), st = clay(C.stone, { roughness: .9 });
    for (let i = 0; i < 8; i++){ const a = i / 8 * Math.PI * 2, s = box(.15, .1, .12, .035, st); s.position.set(Math.cos(a) * .3, .05, Math.sin(a) * .3); s.rotation.y = -a; g.add(s); }
    for (let i = 0; i < 3; i++){ const l = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .46, 8), wood(C.oakD)); l.rotation.z = Math.PI / 2 - .35; l.rotation.y = i / 3 * Math.PI * 2; l.position.y = .12; g.add(l); }
    const f = flame(1.7); f.position.y = .12; g.add(f); return g; },
  candle(){ const g = new THREE.Group(), saucer = new THREE.Mesh(new THREE.CylinderGeometry(.14, .15, .04, 16), wood(C.oak)); saucer.position.y = .02;
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(.07, .075, .2, 14), clay(C.wax, { roughness: .35 })); wax.position.y = .14;
    const f = flame(.55); f.position.y = .25; g.add(saucer, wax, f); return g; }
};

// the sculpted look, sized to the built one: [axis, size]. Bright flame colours in the paint glow a little (emissive from the same picture)
const SIZE = { torch: ['y', .56], lantern: ['y', .5], campfire: ['x', .8], candle: ['y', .36] }, MODEL = {};
const sculpt = kind => MODEL[kind] || (MODEL[kind] = new Promise(res => new GLTFLoader().load(new URL(`../../models/light-${kind}.glb`, import.meta.url).href, gl => res(gl.scene), undefined, () => res(null))));
function dress(look, kind, src){ const m = src.clone(true), box = new THREE.Box3().setFromObject(m), s = box.getSize(new THREE.Vector3()), [ax, want] = SIZE[kind], k = want / s[ax];
  m.scale.setScalar(k); m.position.set(-(box.min.x + s.x / 2) * k, -box.min.y * k, -(box.min.z + s.z / 2) * k);
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true; const M = o.material = o.material.clone(); M.metalness = 0; M.roughness = Math.max(.45, M.roughness ?? .7);
    if (M.map){ M.emissiveMap = M.map; M.emissive = new THREE.Color('#FFB050'); M.emissiveIntensity = .35; } });
  for (const c of [...look.children]) if (!c.userData.flame) look.remove(c); else c.visible = false;   /* the built flame stays, hidden, so the flicker code still finds it */
  look.add(m); }

export class Lights {
  constructor(game, faces = {}){
    this.g = game; this.list = new Map(); this.group = new THREE.Group(); this.group.name = 'Placed lights'; game.scene.add(this.group); this.t = 0;
    this.pool = Array.from({ length: Math.max(0, TUNING.lights.pool | 0) }, () => { const l = new THREE.PointLight('#FFB35C', 0, 8, 1.6); this.group.add(l); return l; });
    const W = game.world;
    for (let y = 0; y < W.H; y++) for (let z = 0; z < W.N; z++) for (let x = 0; x < W.N; x++){ const b = W.get(x, y, z); if (KIND_OF[b]) this.add(x, y, z, b, faces[key(x, y, z)]); }
    this.offs = [game.bus.on('block_place', e => { if (KIND_OF[e.b]) this.add(e.x, e.y, e.z, e.b, e.n); }),
      game.bus.on('block_break', e => { this.remove(e.x, e.y, e.z); this.loosen(e.x, e.y, e.z); })];
  }
  add(x, y, z, b, n){
    const kind = KIND_OF[b], W = this.g.world; this.remove(x, y, z);
    const m = mountOf(kind, n), mesh = LOOKS[kind](), holder = new THREE.Group(); holder.add(mesh); holder.position.set(W.wx(x), y, W.wx(z)); holder.rotation.y = m.yaw;
    if (m.on === 'wall'){ mesh.position.set(0, .28, -.4); mesh.rotation.x = .42; }
    if (m.on === 'ceiling'){ mesh.position.y = .38; const chain = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .16, 6), clay(C.ironD)); chain.position.y = .92; holder.add(chain); }
    holder.traverse(o => { if (o.isMesh) o.castShadow = !o.userData.flame; });
    this.group.add(holder);
    const at = new THREE.Vector3(); holder.updateMatrixWorld(true); mesh.getWorldPosition(at); at.y += kind === 'campfire' ? .4 : .5;
    const entry = { x, y, z, b, kind, n: Array.isArray(n) ? n : [0, 1, 0], on: m.on, holder, at, seed: Math.random() * 9 }; this.list.set(key(x, y, z), entry);
    sculpt(kind).then(src => { if (src && this.list.get(key(x, y, z)) === entry) dress(mesh, kind, src); });
  }
  remove(x, y, z){ const k = key(x, y, z), l = this.list.get(k); if (!l) return; l.holder.removeFromParent(); this.list.delete(k); }
  // a block was dug: any light that sat on it falls off and pops out as its item
  loosen(x, y, z){ const W = this.g.world;
    for (const l of [...this.list.values()]){ const [nx, ny, nz] = l.n; if (l.x - nx !== x || l.y - ny !== y || l.z - nz !== z) continue;
      W.set(l.x, l.y, l.z, 0); this.remove(l.x, l.y, l.z); this.g.drops?.spawn(l.kind, W.wx(l.x), l.y + .4, W.wx(l.z));
      this.g.bus.emit('block_break', { x: l.x, y: l.y, z: l.z, was: l.b, loose: true }); } }
  save(){ const out = {}; for (const [k, l] of this.list) if (l.n[1] !== 1) out[k] = l.n; return out; }   /* only what is not 'standing on the floor' */
  update(dt){
    this.t += dt; const P = this.g.player?.body, T = TUNING.lights; if (!P) return;
    for (const l of this.list.values()) l.holder.traverse(o => { if (o.userData.flame){ const k = 1 + Math.sin(this.t * 13 + l.seed) * .07 + Math.sin(this.t * 7.3 + l.seed * 2) * .05; o.scale.set(1, k, 1); } });
    const near = nearest([...this.list.values()].map(l => ({ x: l.at.x, y: l.at.y, z: l.at.z, l })), P, this.pool.length);
    this.pool.forEach((L, i) => { const e = near[i]; if (!e){ L.intensity = 0; return; } const k = e.l.kind, K = { ...LIGHT_KINDS[k], power: T[k + 'Power'] ?? LIGHT_KINDS[k].power, dist: T[k + 'Dist'] ?? LIGHT_KINDS[k].dist };
      L.position.copy(e.l.at); L.color.set(K.color); L.distance = K.dist; L.intensity = K.power * T.power * (1 + Math.sin(this.t * 11 + e.l.seed) * K.flicker * .5); });
  }
  dispose(){ this.offs.forEach(f => f?.()); this.group.removeFromParent(); }
}
