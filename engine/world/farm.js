// Farming, in the spirit of Harvest Moon / Stardew Valley: till grass or soil with a hoe (the ground stays,
// it becomes a field), plant seeds, water with the can (the field darkens and dries again later), and the
// crop grows one stage each time it has had enough water. Ripe crops give food and seeds back.
// Growth runs on the room owner's device (or alone); others receive crop states.
import * as THREE from 'three';
import { BLOCK } from './voxel.js';
import { clay, shadowAll } from '../fx/materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CROPS = {
  carrot: { stages: 4, grow: 20, give: 'carrot', seeds: 'seeds' },      // grow: seconds of wet soil per stage
  corn:   { stages: 4, grow: 45, give: 'corn', seeds: 'corn_seeds', n: [1, 1], s: [2, 2] }   // island v6 corn (owner 2026-12-09): tall, two ears; n / s = how many ears / seeds a harvest gives
};
// corn plants (owner pick A, design/corn-field/corn-options.png): one merged mesh per stage, flat clay colours, no textures.
// 0 sprout (two cupped leaves), 1 young (three broad leaves), 2 green ear (four leaves, a closed husk, a little tassel fork),
// 3 ripe (four leaves, a gold ear held in a two-lobe husk on the stem, a three-prong tassel). Picking takes a field plant back to 1.
const CORN = {};
// a plump spoon-shaped clay leaf: an ellipsoid that is narrow at the stem and broad toward its round tip, arching up and out
// from the stem and drooping a little at the end (like the concept sheet), never a flat strip
function cornLeaf(len, wid, rise){ const g = new THREE.SphereGeometry(.5, 12, 8), P = g.attributes.position;
  for (let i = 0; i < P.count; i++){ const t = P.getX(i) + .5, y0 = P.getY(i), z0 = P.getZ(i), w = wid * (.35 + .85 * Math.sin(Math.PI * Math.min(1, t * .8 + .1)));
    P.setXYZ(i, t * len, y0 * .07 + len * (rise * t - (rise * .75) * t * t), z0 * w); }
  g.computeVertexNormals(); return g; }
export function cornGeo(stage){ if (CORN[stage]) return CORN[stage];
  const parts = [], paint = (geo, col, band) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(col), c2 = band ? new THREE.Color(band) : null;
      for (let i = 0; i < n; i++) (c2 && Math.floor((geo.attributes.position.getY(i) + 1) * 22) % 2 ? c2 : c).toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); },
    add = (geo, col, f, band) => { f && f(geo); if (geo.attributes.uv) geo.deleteAttribute('uv'); if (geo.attributes.uv1) geo.deleteAttribute('uv1'); paint(geo, col, band); parts.push(geo.index ? geo.toNonIndexed() : geo); },
    leaf = (len, wid, rise, ang, y, col) => add(cornLeaf(len, wid, rise), col, g => { g.translate(.02, 0, 0); g.rotateY(ang); g.translate(0, y, 0); });
  const LEAF = '#6BAF5D', DARK = '#3F7F3A', YOUNG = '#8BCB68';
  if (stage === 0){ add(new THREE.CylinderGeometry(.025, .035, .1, 6), LEAF, g => g.translate(0, .05, 0)); leaf(.18, .16, 1.4, 0, .08, YOUNG); leaf(.18, .16, 1.4, Math.PI, .08, YOUNG); }
  else { const H = [0, .5, 1.0, 1.4][stage], nL = [0, 3, 5, 6][stage], len = [0, .4, .58, .66][stage], wid = [0, .22, .28, .3][stage];
    add(new THREE.CylinderGeometry(.045, .07, H, 8), '#5A9E45', g => g.translate(0, H / 2, 0));
    for (let i = 0; i < nL; i++){ const ang = i * 2.39 + .4, y = .08 + i * (H * .7) / Math.max(1, nL - 1), l = len * (1 - i * .1);
      leaf(l, wid * (1 - i * .06), 1.5, ang, y, i % 2 ? LEAF : '#5FA552'); }
    if (stage === 1) leaf(.32, .2, 2.6, 1.2, H - .08, YOUNG);   // one leaf standing up from the middle
    if (stage >= 2){ const y = H * .5, out = .12;                 // the ear grows from a leaf joint, leaning out, its foot sunk into the stem
      if (stage === 2) add(new THREE.CapsuleGeometry(.08, .18, 4, 8), LEAF, g => { g.rotateZ(-.45); g.translate(out, y + .12, 0); });
      else { add(new THREE.CapsuleGeometry(.12, .26, 6, 12), '#FFC94D', g => { g.rotateZ(-.42); g.translate(out + .06, y + .22, 0); }, '#FFE58A');
        for (const sd of [-1, 1]) add(new THREE.SphereGeometry(.5, 10, 8), LEAF, g => { g.scale(.1, .26, .07); g.rotateZ(-.42 + sd * .12); g.translate(out + .02, y + .1, sd * .085); }); }
      const tc = stage === 3 ? '#F2C14E' : YOUNG, n = stage === 3 ? 5 : 3;   // the tassel on top: a little fork, then three rounded prongs
      for (let i = 0; i < n; i++){ const a = i * Math.PI * 2 / n + .5; add(new THREE.CapsuleGeometry(.03, .16, 3, 6), tc, g => { g.translate(0, .08, 0); g.rotateZ(1.0); g.rotateY(a); g.translate(0, H + .04, 0); }); }
      add(new THREE.CapsuleGeometry(.035, .2, 3, 6), tc, g => g.translate(0, H + .12, 0)); } }
  return CORN[stage] = mergeGeometries(parts); }
const CORN_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide });
const DRY = 45;                                                         // a watered field dries after this many seconds

export class Farm {
  constructor(game){ this.g = game; this.crops = new Map(); this.wet = new Map(); this.CROPS = CROPS; }
  key(x, y, z){ return x + ',' + y + ',' + z; }
  till(x, y, z){ const W = this.g.world, b = W.get(x, y, z); if ((b !== BLOCK.grass && b !== BLOCK.soil) || W.get(x, y + 1, z)) return false; W.set(x, y, z, BLOCK.farmland); this.g.deco.clear(x, z); return true; }
  water(x, y, z){ const W = this.g.world, b = W.get(x, y, z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet) return false; W.set(x, y, z, BLOCK.farmwet); this.wet.set(this.key(x, y, z), DRY); return true; }
  plant(x, y, z, type, stage = 0){ const W = this.g.world, b = W.get(x, y, z), k = this.key(x, y, z); if ((b !== BLOCK.farmland && b !== BLOCK.farmwet) || this.crops.has(k)) return false;
    const c = { x, y, z, type, stage, t: 0, m: null }; this.crops.set(k, c); this.draw(c); return true; }
  at(x, y, z){ return this.crops.get(this.key(x, y, z)); }
  ripe(c){ return c.stage >= CROPS[c.type].stages - 1; }
  remove(c){ if (c.m) this.g.scene.remove(c.m); this.crops.delete(this.key(c.x, c.y, c.z)); }
  set(x, y, z, type, stage){ const c = this.at(x, y, z); if (stage < 0){ if (c) this.remove(c); return; } if (c){ c.stage = stage; this.draw(c); } else this.plant(x, y, z, type, stage); }
  draw(c){
    if (c.type === 'corn') return this.drawCorn(c);
    if (c.m) this.g.scene.remove(c.m); const W = this.g.world, g = new THREE.Group(), s = c.stage, leaf = clay(s ? '#4fbf4a' : '#7fd36a');
    const n = [3, 5, 7, 8][s] || 8, h = [.12, .26, .38, .44][s] || .44;
    for (let i = 0; i < n; i++){ const a = i / n * Math.PI * 2, l = new THREE.Mesh(new THREE.ConeGeometry(.045 + s * .01, h, 5), leaf); l.position.set(Math.cos(a) * .06, h / 2, Math.sin(a) * .06); l.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35); g.add(l); }
    if (s >= 2){ const top = new THREE.Mesh(new THREE.ConeGeometry(.09 + (s - 2) * .04, .16, 10), clay('#ff8a2a')); top.rotation.x = Math.PI; top.position.y = .02; g.add(top); }
    if (this.ripe(c)){ const spark = new THREE.Mesh(new THREE.OctahedronGeometry(.06), clay('#fff3a0', { emissive: '#ffd23f', emissiveIntensity: .6 })); spark.position.y = h + .15; spark.userData.spark = true; g.add(spark); }
    g.position.copy(W.center(c.x, c.y, c.z)).add(new THREE.Vector3(0, .5, 0)); c.m = shadowAll(g, true, false); this.g.scene.add(c.m);
  }
  drawCorn(c){ if (c.m) this.g.scene.remove(c.m); const m = new THREE.Mesh(cornGeo(Math.min(3, c.stage)), CORN_MAT); m.castShadow = true; m.receiveShadow = false;
    m.position.copy(this.g.world.center(c.x, c.y, c.z)).add(new THREE.Vector3(0, .5, 0)); m.rotation.y = (c.x * 1.7 + c.z * 2.3) % 6.28; c.m = m; this.g.scene.add(m); }
  // wild crops (the island's free corn field): the room says which cells are wild; picking one takes it back to a young plant (player.js harvest)
  wild(c){ return !!(this.wildAt && this.wildAt(c.x, c.z)); }
  update(dt, t){
    const W = this.g.world, owner = !(this.g.net && this.g.net.guest);
    for (const [k, left] of this.wet){ const [x, y, z] = k.split(',').map(Number); if (W.get(x, y, z) !== BLOCK.farmwet){ this.wet.delete(k); continue; }
      const nl = left - dt; if (nl <= 0 && owner){ this.wet.delete(k); W.set(x, y, z, BLOCK.farmland); this.share(x, y, z, 'dry'); } else this.wet.set(k, nl); }
    for (const c of this.crops.values()){
      const b = W.get(c.x, c.y, c.z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet){ this.remove(c); continue; }
      if (W.get(c.x, c.y + 1, c.z)){ this.remove(c); continue; }
      if (c.m){ c.m.rotation.z = Math.sin(t * 1.5 + c.x) * (c.type === 'corn' ? .025 : .04); c.m.children.forEach(o => { if (o.userData.spark){ o.rotation.y = t * 3; o.position.y += Math.sin(t * 4) * .002; } }); }
      const rate = b === BLOCK.farmwet ? 1 : this.wild(c) ? (this.wildDry ?? 1) : 0;   // wild corn grows on watered soil; dry, at wildDry speed
      if (owner && rate > 0 && !this.ripe(c)){ c.t += dt * rate; if (c.t >= CROPS[c.type].grow){ c.t = 0; c.stage++; this.draw(c); this.g.particles.burst(c.m.position.clone().add(new THREE.Vector3(0, .3, 0)), { color: '#9be07a', n: 5, speed: 1, up: 1.5, size: .5 }); this.share(c.x, c.y, c.z, 'crop', c); } }
    }
  }
  share(x, y, z, what, c){ const n = this.g.net; if (n && n.on) n.send({ k: 'farm', x, y, z, w: what, ty: c ? c.type : '', st: c ? c.stage : -1 }); }
  save(){ return { crops: [...this.crops.values()].map(c => [c.x, c.y, c.z, c.type, c.stage, Math.round(c.t)]), wet: [...this.wet].map(([k, v]) => [k, Math.round(v)]) }; }
  load(s){ if (!s) return; for (const [x, y, z, type, stage, t] of s.crops || []){ if (CROPS[type] && this.plant(x, y, z, type, stage)) this.at(x, y, z).t = t || 0; } for (const [k, v] of s.wet || []) this.wet.set(k, v); }
}
