// Soft grass and round bushes for the "Soft painted" look (owner 2026-12-05: "more soft grass and bushes").
// Two instanced meshes (one draw call each): clumps of rounded grass blades and little round bushes, only on grass tops.
// Shown only while the soft look is on; fewer on "low" quality. A column that changes (dug, built, tilled) loses its grass (Deco.clear calls clear).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING } from '../data/tuning.js';
import { BLOCK } from '../world/voxel.js';

function tuftGeo(){ const parts = [];
  for (let i = 0; i < 6; i++){ const a = i / 6 * 6.283 + (i % 2) * .4, r = .05 + (i % 3) * .035, h = .1 + (i * 37 % 10) / 10 * .08;
    const b = new THREE.SphereGeometry(1, 7, 6); b.scale(.06, h, .045); b.translate(0, h * .75, 0); b.rotateZ(Math.cos(a) * .45); b.rotateX(Math.sin(a) * .45); b.translate(Math.cos(a) * r, 0, Math.sin(a) * r); parts.push(b); }
  return mergeGeometries(parts); }
function puffGeo(){ const parts = [[0, .07, 0, .12], [.1, .05, .03, .08], [-.09, .05, -.02, .08], [.02, .05, .1, .07]].map(([x, y, z, r]) => { const q = new THREE.SphereGeometry(r, 9, 7); q.scale(1, .7, 1); q.translate(x, y, z); return q; });
  return mergeGeometries(parts); }
function bushGeo(){ let sd = 3; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, parts = [];   /* fluffy: many small balls on a dome, like the owner's reference picture */
  for (let i = 0; i < 16; i++){ const a = r() * 6.283, e = r() * 1.2, R = .2; const q = new THREE.SphereGeometry(.09 + r() * .05, 8, 6); q.translate(Math.cos(a) * Math.cos(e) * R, .17 + Math.sin(e) * R * .95, Math.sin(a) * Math.cos(e) * R); parts.push(q); }
  const core = new THREE.SphereGeometry(.2, 10, 8); core.translate(0, .19, 0); parts.push(core); return mergeGeometries(parts); }

export class SoftGrass {
  constructor(game){ this.g = game; this.byCell = new Map(); this.meshes = []; this.on = false; this.low = false; this.m4 = new THREE.Matrix4(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0); }
  // spread grass clumps and bushes over the grass tops; ok(x, z) can refuse cells (paths, plots)
  build(seed = 5, ok = () => true){ this.clearAll(true); const W = this.g.world, N = W.N, T = TUNING.soft;
    let s = seed * 9973 + 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const spots = (n) => { const out = []; for (let i = 0, tries = 0; i < n && tries < n * 6; tries++){ const x = 2 + (r() * (N - 4) | 0), z = 2 + (r() * (N - 4) | 0); if (!ok(x, z)) continue; const tb = W.topBlock(x, z); if (!tb || tb.b !== BLOCK.grass) continue; out.push([x, z, tb.y + 1]); i++; } return out; };
    const mk = (geo, list, greens, size) => { const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 }), m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), c = new THREE.Color(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      list.forEach(([x, z, y], i) => { v.set(W.wx(x) + (r() - .5) * .6, y - .02, W.wx(z) + (r() - .5) * .6); q.setFromAxisAngle(up, r() * 6.283); const k = size[0] + r() * (size[1] - size[0]); sc.set(k, k * (.85 + r() * .3), k);
        this.m4.compose(v, q, sc); m.setMatrixAt(i, this.m4); m.setColorAt(i, c.set(greens[r() * greens.length | 0]).offsetHSL(0, 0, (r() - .5) * .06)); const key = x + ',' + z; (this.byCell.get(key) || this.byCell.set(key, []).get(key)).push([m, i]); });
      m.count = list.length; m.userData.n = list.length; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; this.g.scene.add(m); this.meshes.push(m); return m; };
    mk(tuftGeo(), spots(T.grassN), ['#3f8a35', '#4f9a3c', '#5fae47', '#2f7a30', '#6cb84c'], [.8, 1.2]);   /* thin blade tufts: mid to dark greens */
    mk(puffGeo(), spots(T.puffN), ['#9ccf62', '#b5d86a', '#86c257', '#a8d475'], [.8, 1.3]);   /* low round clumps: light greens */
    mk(bushGeo(), spots(T.bushN), ['#98b24a', '#a8b955', '#84a845', '#9fbe5e', '#76a03e'], [.8, 1.3]);   /* fluffy bushes: olive and yellow-green */
    const L = this.g.look; this.show(L ? L.on : this.on, L ? L.low : this.low); }
  show(on, low){ this.on = on; this.low = low; for (const m of this.meshes){ m.visible = on; m.count = low ? Math.round(m.userData.n * TUNING.soft.lowGrass) : m.userData.n; } }
  clear(x, z){ const k = x + ',' + z, l = this.byCell.get(k); if (!l) return; for (const [m, i] of l){ m.setMatrixAt(i, this.zero); m.instanceMatrix.needsUpdate = true; } this.byCell.delete(k); }
  clearAll(drop){ if (!drop){ for (const k of [...this.byCell.keys()]) this.clear(...k.split(',').map(Number)); return; } for (const m of this.meshes){ this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); } this.meshes = []; this.byCell.clear(); }
}
