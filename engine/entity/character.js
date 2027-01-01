// Characters: load a rigged clay figure (GLB with bones hips, chest, head, armL/R, foreL/R, handL/R,
// legL/R, shinL/R) and drive it with code-made poses. One Animator per figure; it blends idle, walk,
// air, and one-shot actions (punch, slash, eat, hurt) and keeps the held item in the right hand.
import * as THREE from 'three';
// skin weights may come plain or packed (interleaved, after a model-shrink pass): getX..getW reads both, getComponent only the plain kind
const AXIS = ['getX', 'getY', 'getZ', 'getW'].map(k => function(i){ return this[k](i); });
// KayKit dig clips as [chop phase, clip seconds] keys, measured from the clips (2026-12-03): Pickaxing swings twice in 3.73 s with a long rest,
// so one chop plays raise (1.2-1.85), strike (1.85-2.13, the head reaches the block) and settle; Digging is one stroke in 1.4 s, blade deepest at .75
const DIG_BEAT = { Pickaxing: [[0, 1.2], [.38, 1.85], [.54, 2.13], [1, 2.3]], Digging: [[0, 0], [.54, .75], [1, 1.4]] };
function beatTime(k, u){ for (let i = 1; i < k.length; i++) if (u <= k[i][0]){ const [u0, t0] = k[i - 1], [u1, t1] = k[i]; return t0 + (t1 - t0) * (u - u0) / (u1 - u0); } return k[k.length - 1][1]; }
import { TUNING } from '../data/tuning.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { swayWear, strawHat } from './wearables.js';
import { clay, roundBox, shadowAll } from '../fx/materials.js';

export const CHARACTERS = [   /* only the four family members for now (owner 2026-12-05: take the other characters out of the game) */
  { id: 'boy',   size: 1.45, sleeve: '#f2b62c', th: 'ลูกชาย', en: 'Son' },
  { id: 'girl4', size: 1.45, th: 'ลูกสาว', en: 'Daughter' },
  { id: 'man',   size: 1.85, sleeve: '#3a78c9', th: 'พ่อ',     en: 'Dad' },
  { id: 'woman', size: 1.8,  sleeve: '#d26f78', th: 'แม่',     en: 'Mum' }
];
export const OLD_AVATAR = { girl: 'girl4', stark: 'boy', boy2: 'boy', boy3: 'boy', girl2: 'girl4', girl3: 'girl4' };   /* saves and links that still name a character who left */
const loader = new GLTFLoader(), cache = new Map();
// Each call returns a fresh copy (SkeletonUtils.clone), so two players can wear the same character.
const FAM_OUTFIT = { leaf: { boy: 'fam-boy-L1', man: 'fam-man-L1', woman: 'fam-woman-L1', girl4: 'fam-girl-L1' } };   /* leaf set (owner 2026-12-18): same family, leaf outfit, from design/backpack-chest/scripts/game_export.py */
function template(def, outfit){
  const famA = typeof location !== 'undefined' && new URLSearchParams(location.search).get('fam') !== 'old';   /* the new KayKit-style family (design/family-v4) is the default since 2026-12-05 (owner: kids on the website still saw the old arms); ?fam=old brings back the old models */
  const FAM_A = { boy: 'fam-boy-S1', man: 'fam-man-S1', woman: 'fam-woman-S1', girl4: 'fam-girl-S1' };   /* A4: one headband with the bow on it, back band sculpted away in Blender (owner 2026-12-05) */   /* the family on the new rig; the scripted face clean-up (fam-*-F) made the Son worse, so all four keep their original faces (owner 2026-12-05) */   /* S1 (owner 2026-12-18): starter outfit (KayKit Rogue base) + school bag B on the chest bone, v3 hair strands; Daughter = old head, new eyes, longer soft-lock back hair. Built by design/backpack-chest/scripts/game_export.py */
  const file = def.file || (famA && FAM_A[def.id] ? 'design/family-v4/' + FAM_A[def.id] + '.glb' : 'models/std-' + def.id + '.glb');
  const alt = !def.file && famA && FAM_OUTFIT[outfit] && FAM_OUTFIT[outfit][def.id], path = alt ? 'design/family-v4/' + alt + '.glb' : file;
  if (!cache.has(path)) cache.set(path, new Promise(res => loader.load(path, gl => res(gl.scene), undefined, () => res(null))));
  return cache.get(path);
}
// Outfit S1 wear (bag B): Blender's node-built colours and straw weave do not travel in glTF, so they are set here by material name
// (same recipe as design/backpack-chest/test/index.html dress()).
let WEAVE = null;
function weaveTex(a, b, line){ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++){ const hz = (i + j) % 2 == 0; x.fillStyle = a; x.fillRect(i * 16, j * 16, 16, 16); x.fillStyle = b;
    for (let k = 0; k < 4; k++){ hz ? x.fillRect(i * 16, j * 16 + k * 4 + 2, 16, 1.4) : x.fillRect(i * 16 + k * 4 + 2, j * 16, 1.4, 16); }
    x.strokeStyle = line; x.lineWidth = 1; x.strokeRect(i * 16 + .5, j * 16 + .5, 15, 15); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function boxUV(g, s){ g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++){ const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az){ u = p.getX(i); v = p.getZ(i); } else if (ax >= az){ u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); } uv[i * 2] = u * s; uv[i * 2 + 1] = v * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
/* the backpack's painted look by material level (owner 2027-01-01: same bag, same size, only the texture changes): 0 straw, 1 wood,
   2 stone, 3 iron, 4 copper, 5 silver, 6 gold. Level 0 rides in the model; the others are img/bag/bag-lv<n>-c.png (+ -orm.png), loaded
   when first worn. The bag gets its own material so other characters made from the same model keep theirs. */
const BAG_TEX = new Map();
export function bagLevel(model, lv){ lv = Math.max(0, Math.min(6, lv | 0)); const parts = []; model.traverse(o => { if (o.isMesh && /^bagtex/.test(o.material.name || '')) parts.push(o); });
  if (!parts.length || (model.userData.bagLv || 0) === lv) return; model.userData.bagLv = lv;
  if (!BAG_TEX.has(lv)){ const L = new THREE.TextureLoader(), t = n => { const x = L.load(`img/bag/bag-lv${lv}-${n}.png`); x.flipY = false; return x; }, c = t('c'); c.colorSpace = THREE.SRGBColorSpace; BAG_TEX.set(lv, [c, t('orm')]); }
  const [c, orm] = BAG_TEX.get(lv), m = parts[0].material.clone(); m.map = c; m.roughnessMap = m.metalnessMap = orm; m.needsUpdate = true; for (const o of parts) o.material = m; }
const WEAR_FLAT = { 'racc_#6BAF5D': 0x6BAF5D, rpipe: 0xFFF4E4, band: 0x6BAF5D, leaf: 0x6BAF5D, strapw: 0xB9773F, rzip: 0x6E4424, rwood: 0x7A4A26 };
function dressWear(o){ const m = o.material; if (!m || Array.isArray(m)) return;
  if (m.metalness > .5 && !m.metalnessMap) m.metalness = 0;   // a re-exported head can come out as full metal
  const n = (m.name || '').replace(/\.\d+$/, '');
  if (/^(rstraw|hatweave|brimweave)/.test(n)){
    if (typeof document === 'undefined') return;
    WEAVE = WEAVE || [weaveTex('#EBCB7E', '#DDB767', '#C9A058'), weaveTex('#DDB767', '#CFA757', '#B48B45')];
    o.geometry = boxUV(o.geometry, 40); o.material = new THREE.MeshStandardMaterial({ map: n === 'rstraw_d' ? WEAVE[1] : WEAVE[0], roughness: .85 });
  } else if (WEAR_FLAT[n] !== undefined) o.material = new THREE.MeshStandardMaterial({ color: WEAR_FLAT[n], roughness: .7 });
}
/* an unseen rounded shape a little inside the head that casts the head's shadow (on the ground, and the head's own dark side) in place of the
   head mesh, whose hair would shade the face in blotches; a child of the head, so it turns, hides and swaps with it (the straw hat's head) */
const CASTER_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function headCaster(head){ const gb = head.geometry; if (!gb) return; if (!gb.boundingBox) gb.computeBoundingBox(); const bb = gb.boundingBox, sz = bb.getSize(new THREE.Vector3());
  const c = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14), CASTER_MAT); bb.getCenter(c.position); c.scale.copy(sz).multiplyScalar(.9);
  c.castShadow = true; c.receiveShadow = false; c.raycast = () => {}; c.name = 'headCaster'; head.add(c); }
export async function loadCharacter(def, outfit = null){
  const src = await template(def, outfit); if (!src) return null;
  const m = cloneSkinned(src), w = new THREE.Group(); w.add(m); w.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -box.min.y, -c.z); w.scale.setScalar(def.size / (box.max.y - box.min.y));
  m.traverse(o => { if (o.isMesh){ dressWear(o); o.castShadow = true; o.receiveShadow = true; if (/Head/.test(o.name + ' ' + (o.parent ? o.parent.name : ''))){ o.castShadow = false; o.userData.fcHead = true; }   /* the head takes the world's shade (trees, roofs; owner 2026-12-18) but casts none itself: its hair is in the same mesh and smeared dark blotches over the face (owner 2026-12-05); headCaster stands in for its shadow */ /* the hair's own shadow smeared dark blotches over the face (owner 2026-12-05) */ o.material = o.material.clone(); o.material.roughness = .8; o.material.metalness = 0; if (o.isSkinnedMesh) o.frustumCulled = false;
    if (/^FC_(Eye|Mouth)/.test(o.material.name)){ /* flat painted eye and mouth patches (mouth: tools/face_clean.py) (tools/fc_build.py _eye_make): glossy, drawn just above the face, no shadow of their own; depth push kept small (factor 0) or the far eye showed through the cheek from the side, owner 2026-12-05 */ o.castShadow = false; o.receiveShadow = true; o.material.roughness = .5; o.material.transparent = true; o.material.depthWrite = false; o.material.polygonOffset = true; o.material.polygonOffsetFactor = 0; o.material.polygonOffsetUnits = -1; o.renderOrder = 2; o.userData.fcEyes = true; } } });
  m.traverse(o => { if (o.userData.fcHead) headCaster(o); });
  strawHat(m, false); m.userData.outfit = outfit || null;   /* the straw hat and its hat-on head ride in the model, hidden until worn */
  let rig = null; m.traverse(o => { if (o.userData && o.userData.fc_down !== undefined) rig = o.userData; });
  m.updateMatrixWorld(true); const bones = {};
  m.traverse(o => { if (o.isBone) bones[o.name] = { b: o, rest: o.quaternion.clone(), pw: o.parent.getWorldQuaternion(new THREE.Quaternion()) }; });
  if (bones.upperarml && !bones.armL){   /* model built on KayKit's own skeleton (tools/fc_build.py): give the game's bone names to KayKit's bones */
    const A_ = { armL: 'upperarml', foreL: 'lowerarml', handL: 'handl', armR: 'upperarmr', foreR: 'lowerarmr', handR: 'handr', legL: 'upperlegl', shinL: 'lowerlegl', legR: 'upperlegr', shinR: 'lowerlegr', slotR: 'handslotr', slotL: 'handslotl' };
    for (const [g, k] of Object.entries(A_)) if (bones[k]) bones[g] = bones[k];
  }
  const D = rig ? rig.fc_down : 0;
  if (D) [['armL', -1], ['armR', 1]].forEach(([n, sg]) => { if (bones[n]) bones[n].pre = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sg * D); });
  let headHW = 0; w.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh && /_?Head/i.test(o.name + ' ' + (o.parent ? o.parent.name : ''))){ const hb = new THREE.Box3().setFromObject(o); headHW = Math.max(headHW, (hb.max.x - hb.min.x) / 2); } });   /* half the head's width, hair included: the tool arm keeps clear of it */
  w.userData = { bones, rigid: !!(rig && rig.fc_rigid), def, headHW }; return w;
}

// items shown in the hand (and as drops in the world)
import { blockMaterials, BLOCK } from '../world/voxel.js';
import { pieceModel } from '../world/pieces.js';
import { ITEMS, MATS } from '../items/items.js';
import { kayLibrary, KayRetarget } from './kayanim.js';
import { rodModel } from '../rooms/fishing-look.js';
import { chopPose } from './chop.js';
import { swingSampleTime } from './charge.js';
import { SlashTrail } from '../fx/slash-trail.js';
import { activeStroke, weaponSwing } from '../fx/slash-logic.js';
let KAYLIB = null; kayLibrary().then(lib => { KAYLIB = lib; });   // KayKit skeleton + clips, loaded once at start
const handle = (len = .5) => { const h = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, len, 8), clay('#a8693c')); h.position.y = len / 2 - .08; return h; };
// only weapons and tools are carried in the hand; blocks, food and seeds stay in the bag (user's call, 2026-11-22)
export const inHand = id => { const it = ITEMS[id]; return !!(it && (it.melee || it.tool || it.farm === 'water' || it.food || it.kind === 'rod')); };   // food is held too, so eating shows (owner 2026-11-27)
// Hand tools built to design/weapons/weapons-spec.md (drafted with Codex): origin at the handle bottom, +Y up the
// handle, +X toward the working edge. userData.g = grip height (where the fist closes). Tier colours: H handle,
// A head, B trim, D detail.
const TIERS = {
  wood:    { H: '#B57A4E', A: '#E0A86C', B: '#7A4A22', D: '#6BAF5D' },
  stone:   { H: '#B57A4E', A: '#9AA6B4', B: '#3A1F08', D: '#A7D8FF' },
  iron:    { H: '#7A4A22', A: '#A7D8FF', B: '#4A9BD8', D: '#2FB39E' },
  gold:    { H: '#7A4A22', A: '#FFC94D', B: '#B57A4E', D: '#F5E6D3' },
  crystal: { H: '#3A1F08', A: '#8E6BD8', B: '#A7D8FF', D: '#F5E6D3' }
};
const GRIP = { sword: .082, axe: .095, pickaxe: .105, shovel: .103, hoe: .11, can: .086, sickle: .08 };
// Painted sword surfaces (owner 2026-11-27: "paint them nicely, with detail", smooth, no raised bumps): every material gets its own
// hand-painted canvas: wood grain and knots, speckled stone with chips, brushed metal with bright facet edges, copper with a little
// verdigris, warm gold with shine streaks, diamond with light and dark facets and sparkles. Blade and guard share the look; the grip is leather.
const SWP = {};
function swordPaint(mat, SW){ if (SWP[mat]) return SWP[mat];
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  let seed = mat.length * 7919 + 17; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sh = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
  const paint = (col, x, w, h, kind) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, sh(col, .06)); gr.addColorStop(1, sh(col, -.05)); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    if (kind === 'wood'){ for (let i = 0; i < 26; i++){ const x0 = R() * w, a = 2 + R() * 4; x.strokeStyle = `rgba(110,60,25,${.18 + R() * .22})`; x.lineWidth = .8 + R() * 1.6; x.beginPath();
        for (let y = 0; y <= h; y += 8) x.lineTo(x0 + Math.sin(y / (30 + R() * 10) + i) * a, y); x.stroke(); }
      for (let i = 0; i < 3; i++){ const cx = R() * w, cy = R() * h; x.strokeStyle = 'rgba(100,50,20,.45)'; x.lineWidth = 1.2; for (let r = 2; r < 9; r += 2.5){ x.beginPath(); x.ellipse(cx, cy, r * .6, r * 1.4, 0, 0, 7); x.stroke(); } } }
    else if (kind === 'stone'){ for (let i = 0; i < 260; i++){ x.fillStyle = `rgba(${R() < .5 ? '60,60,70' : '255,255,255'},${R() * .22})`; x.fillRect(R() * w, R() * h, 1 + R() * 2.5, 1 + R() * 2.5); }
      for (let i = 0; i < 6; i++){ x.fillStyle = 'rgba(70,72,80,.18)'; x.beginPath(); x.ellipse(R() * w, R() * h, 6 + R() * 10, 4 + R() * 8, R() * 3, 0, 7); x.fill(); } }
    else if (kind === 'metal' || kind === 'gold' || kind === 'copper'){ for (let i = 0; i < 90; i++){ x.fillStyle = `rgba(255,255,255,${R() * .1})`; x.fillRect(R() * w, 0, .8, h); }   // brushed streaks along the blade
      for (let i = 0; i < 40; i++){ x.fillStyle = `rgba(0,0,0,${R() * .06})`; x.fillRect(R() * w, 0, 1, h); }
      x.fillStyle = 'rgba(255,255,255,.28)'; for (let i = 0; i < 2; i++){ const y = h * (.25 + i * .35); x.save(); x.translate(0, y); x.rotate(-.25); x.fillRect(-w, 0, w * 3, 5 + i * 3); x.restore(); }   // soft shine bands
      if (kind === 'copper') for (let i = 0; i < 7; i++){ x.fillStyle = 'rgba(47,179,158,.35)'; x.beginPath(); x.ellipse(R() * w, R() * h, 2 + R() * 4, 1.5 + R() * 3, 0, 0, 7); x.fill(); } }
    else if (kind === 'diamond'){ for (let i = 0; i < 40; i++){ const px = R() * w, py = R() * h, s = 10 + R() * 18; x.fillStyle = `rgba(${R() < .5 ? '255,255,255' : '20,120,150'},${.1 + R() * .18})`; x.beginPath(); x.moveTo(px, py); x.lineTo(px + s, py + s * .4); x.lineTo(px + s * .3, py + s); x.closePath(); x.fill(); }
      for (let i = 0; i < 12; i++){ const px = R() * w, py = R() * h; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(px - 3, py - .5, 7, 1.2); x.fillRect(px - .5, py - 3, 1.2, 7); } }
    if (kind !== 'wood'){ x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 6; k++) x.fillRect(k * w / 6 - 1, 0, 2.5, h); }   // bright facet edges
  };
  const kind = { wood: 'wood', stone: 'stone', iron: 'metal', silver: 'metal', copper: 'copper', gold: 'gold', diamond: 'diamond' }[mat] || 'metal';
  const m = (tex, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({ map: tex, roughness: rough, metalness: metal, flatShading: true }, extra || {}));
  const shiny = kind === 'wood' || kind === 'stone' ? 0 : kind === 'diamond' ? .05 : .35;
  const blade = m(cv(192, 384, (x, w, h) => paint(SW.blade, x, w, h, kind)), kind === 'wood' ? .7 : kind === 'stone' ? .85 : kind === 'diamond' ? .12 : .32, shiny, kind === 'diamond' ? { emissive: '#7FF0F5', emissiveIntensity: .12 } : null);
  const guard = m(cv(128, 128, (x, w, h) => paint(SW.guard, x, w, h, kind)), kind === 'wood' ? .7 : kind === 'stone' ? .85 : .35, shiny);
  const grip = new THREE.MeshStandardMaterial({ map: cv(64, 128, (x, w, h) => { x.fillStyle = SW.grip; x.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++){ x.fillStyle = `rgba(${R() < .5 ? '255,230,200' : '30,15,5'},${R() * .12})`; x.fillRect(R() * w, R() * h, 1.5, 1.5); } }), roughness: .85 });
  return SWP[mat] = { blade, guard, grip }; }
export function toolMesh(id, tier = 'stone'){
  const T = TIERS[tier] || TIERS.stone, g = new THREE.Group(), M = c => clay(c, { roughness: .6 });
  const cyl = (d, len, c, x, y, z = 0, axis = 'y') => { const m = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, len, 14), M(c)); m.position.set(x, y, z); if (axis === 'z') m.rotation.x = Math.PI / 2; g.add(m); return m; };
  const rb = (w, h, d, c, x, y, z = 0, rz = 0) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(.012, Math.min(w, h, d) / 4)), M(c)); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); return m; };
  const fr = (b, t, len, c, x, y, z = 0, sides = 4) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(t / 2, b / 2, len, sides), M(c)); m.position.set(x, y, z); g.add(m); return m; };
  const SW = ITEMS[id] && ITEMS[id].kind === 'sword' ? MATS[ITEMS[id].mat] : null;
  if (SW){   // chunky short sword (owner 2026-11-27): faceted six-sided blade, round disc guard, wrapped grip, round pommel; colours from the material
    const P = swordPaint(ITEMS[id].mat, SW), met = (c, rough = .5) => c === SW.blade ? P.blade : P.guard, add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
    const bl = new THREE.CylinderGeometry(.066, .066, .44, 6); bl.rotateY(Math.PI / 2); add(bl, met(SW.blade, .42), .43).scale.z = .44;          // blade, edges toward ±X
    const tp = new THREE.ConeGeometry(.066, .13, 6); tp.rotateY(Math.PI / 2); add(tp, met(SW.blade, .42), .715).scale.z = .44;                    // point
    add(new THREE.CylinderGeometry(.104, .104, .036, 14), met(SW.guard), .192);                                                              // disc guard
    add(new THREE.CylinderGeometry(.026, .028, .17, 10), P.grip, .09);                                            // grip
    for (let k = 0; k < 4; k++){ const r = add(new THREE.TorusGeometry(.029, .0105, 6, 14), clay(SW.wrap, { roughness: .75 }), .025 + k * .042); r.rotation.x = Math.PI / 2 + .32; }   // wrapping
    add(new THREE.IcosahedronGeometry(.042, 1), met(SW.guard), -.018);                                                                       // pommel
    g.userData.g = GRIP.sword; return g; }
  if (id === 'axe'){ cyl(.044, .404, T.H, 0, .202); rb(.142, .076, .078, T.B, -.02, .376); rb(.13, .1, .07, T.A, .066, .382); rb(.118, .184, .066, T.A, .135, .365, 0, -.1);
    cyl(.04, .012, T.B, .123, .375, .035, 'z'); cyl(.022, .01, T.D, .123, .375, .043, 'z'); }
  else if (id === 'pickaxe'){ cyl(.044, .447, T.H, 0, .2235); rb(.106, .078, .072, T.A === '#9AA6B4' ? T.B : T.B, 0, .416);
    [-1, 1].forEach(sd => { rb(.144, .056, .058, T.A, sd * .094, .416, 0, -sd * .42); rb(.078, .036, .045, T.A, sd * .172, .369, 0, -sd * .8); }); rb(.022, .066, .01, T.D, 0, .418, .037, -.28); }
  else if (id === 'shovel'){ cyl(.042, .42, T.H, 0, .21); cyl(.065, .06, T.B, 0, .405); rb(.155, .122, .048, T.A, 0, .48);
    const toe = fr(.204, .1, .08, T.A, 0, .569); toe.rotation.y = Math.PI / 4; toe.scale.z = .32; const d = fr(.028, .01, .045, T.D, 0, .489, .024, 8); d.rotation.x = Math.PI; }
  else if (id === 'hoe'){ cyl(.042, .478, T.H, 0, .239); cyl(.064, .054, T.B, 0, .456); rb(.176, .048, .05, T.A, .071, .472); rb(.044, .103, .104, T.A, .148, .431, 0, -.13); cyl(.028, .012, T.D, .062, .472, .026, 'z'); }
  else if (id === 'sickle'){ cyl(.044, .3, T.H, 0, .15); cyl(.058, .042, T.B, 0, .31);   /* crop harvest (2026-12-16): short handle, trim collar, a flat crescent blade curving out to +X and hooking down; tierTint recolours the stone-grey blade */
    const bl = new THREE.Mesh(new THREE.TorusGeometry(.12, .021, 6, 18, Math.PI * 1.15), M(T.A)); bl.position.set(.12, .33, 0); bl.rotation.z = -Math.PI * .15; bl.scale.z = .4; g.add(bl);
    const tip = fr(.03, .004, .07, T.A, .211, .245, 0, 6); tip.rotation.z = 2.67; tip.scale.z = .45; cyl(.026, .012, T.D, 0, .31, .03, 'z'); }
  else if (id === 'can'){ const color = MATS[tier].blade; cyl(.038, .172, color, 0, .086); rb(.118, .026, .035, color, .054, .014); rb(.118, .026, .035, color, .054, .158); rb(.22, .182, .162, color, .199, .085);
    cyl(.112, .022, color, .178, .181); const sp = cyl(.043, .152, color, .344, .125); sp.rotation.z = -1.08; const ro = fr(.041, .074, .042, color, .425, .169, 0, 14); ro.rotation.z = -1.08; rb(.02, .01, .038, T.D, .178, .194).rotation.y = .55; }
  else return null;
  g.userData.g = GRIP[id]; return g;
}
// Free CC0 models from KayKit (Kay Lousberg) and Kenney (assets/free, licences beside them), used as they come, colours included
// (owner 2026-11-27: "use these, they are well made"). Loaded once at start; until a file arrives the hand-built prop is shown.
// len: how tall the prop is held (world units at a 1.45 m child); grip: how far up the handle the fist closes.
const FREE = {
  pickaxe: { f: 'RPGTools/pickaxe.gltf', len: .62, keep: true }, axe: { f: 'RPGTools/axe.gltf', len: .56, keep: true },   /* keep: KayKit's own origin is the grip (owner 2026-12-02: handles in the fist, a bit bigger) */
  shovel:  { f: 'RPGTools/shovel.gltf',  len: .66, keep: true },
  can:     { f: '../props/watering_can.glb', len: .3, keep: true },   /* our blue watering can (owner 2026-12-02), origin = top of the handle */
  apple:   { f: 'Food/apple.glb', len: .25, food: true }, carrot: { f: 'Food/carrot.glb', len: .42, food: true }
}, FREE_SRC = {};
{ const L = new GLTFLoader(); for (const [id, d] of Object.entries(FREE)) L.load(new URL(`../../assets/free/${d.f}`, import.meta.url).href, gl => { FREE_SRC[id] = gl.scene; }, undefined, () => {}); }
function freeMesh(id){ const d = FREE[id], src = FREE_SRC[id]; if (!src) return null;
  const m = src.clone(true), g = new THREE.Group(); if (d.flip) m.rotation.x = Math.PI; const w = new THREE.Group(); w.add(m); g.add(w); w.updateMatrixWorld(true);   // flip: the model's working end is at the bottom
  const b = new THREE.Box3().setFromObject(w), s = b.getSize(new THREE.Vector3()), k = (d.len || .2) / (d.len && !d.food ? s.y : Math.max(s.x, s.y, s.z));
  w.scale.setScalar(k); if (!d.keep) w.position.set(-(b.min.x + s.x / 2) * k, -b.min.y * k, -(b.min.z + s.z / 2) * k);   /* keep: the file's own origin is the grip */
  m.traverse(o => { if (o.isMesh){ o.castShadow = true; o.material = o.material.clone(); o.material.roughness = Math.max(.45, o.material.roughness ?? .6); o.material.metalness = Math.min(.2, o.material.metalness ?? 0); } });
  g.userData.g = d.keep ? 0 : d.grip ?? .1; return g; }
// KayKit-style hold (owner 2026-12-02: "use the same system as KayKit characters"): the item hangs on handslot.r with no extra turn,
// handle along the slot's +Y, the grip point on the slot; food sits in the palm. k = item scale for this character.
export function HOLD(it, id, k){
  const d = ITEMS[id] || {};
  if (d.line && d.mat) id = d.line;   /* material tiers share one grip per tool or can (owner 2026-12-05) */
  if (d.food){ it.quaternion.identity(); it.scale.setScalar(k * .9); it.position.set(0, 0, 0); return; }
  k *= FREE[id] ? 1 : 1.2; it.quaternion.identity(); it.scale.setScalar(k); it.position.set(0, -(it.userData.g ?? .1) * k, 0);
  const R = HOLD_TURN[id] || HOLD_TURN[d.tool] || [0, 0, 0], lean = d.tool || d.kind === 'sword' ? HOLD_LEAN : 0; it.rotation.set(R[0] + lean, R[1], R[2]); it.position.applyEuler(it.rotation);   /* the lean turns about the grip point, so the grip stays inside the fist (owner 2026-12-04: the sword sat beside the hand) */
  if (d.tool && d.tool !== 'shovel') it.position.y += HOLD_SLIDE * k; }
const HOLD_TURN = { axe: [0, Math.PI, 0], shovel: [2.6, 0, 0], rod: [.5, 0, .35] };   /* the shovel hangs blade-down from its D-handle (owner 2026-12-03: it was held the wrong way up) */   /* per-item turn on the KayKit slot, radians (x, y, z) */
/* tools and swords lean this far out to the side (radians): KayKit moves were made for a small head, so an upright handle went through our big chibi face (owner 2026-12-02) */
const HOLD_LEAN = .5;
/* the held fishing rod (Task 10, owner review 2026-12-10: too thin, tiers alike, reel hidden behind the fist): its size on the slot, how much fatter
   its shaft is drawn, and (HOLD_TURN.rod) the tip raised forward-up and the rod turned so the reel hangs below the rod on the outer side, clear of the fist */
const SWING_FALLBACK = { FC_Sickle: 'FC_Tap', FC_Pick: 'Interact' };   /* crop harvest: if a keyed clip (assets/anim/FC_Sickle.glb, FC_Pick.glb) failed to load, play a clip that did */
const FISH_CLIP = { cast: 'FC_Cast', fishwait: 'FC_FishWait', reel: 'FC_Reel', holdup: 'FC_HoldUp' };   /* player action type -> clip in assets/anim/FC_Fish.glb */
const ROD_HOLD = { scale: .75, grip: -.12 };
/* during the thrust the blade tips this far along the swing grip toward the forearm line (1 = the charge grip), so the point leads */
const STAB_TIP = 1.1;
/* how far up the shaft from KayKit's grip (by the blade) the shovel is carried, in model units (owner 2026-12-04: he held it by the blade) */
const SHOVEL_CARRY = -.14;
/* tools are gripped this far down the handle (in item lengths of the slot scale), so the head swings further from the face */
const HOLD_SLIDE = .08;
/* how far (radians) the right upper arm opens out during swings and digs */
const ARM_OUT = -1;
/* swing grip turn in the slot's own frame (tools/fc_charge_anim.py SWING_Q, 55 degrees toward the forearm line), and the strain colour of the face */
const _cq1 = new THREE.Quaternion(), _cq2 = new THREE.Quaternion(), _cq3 = new THREE.Quaternion(), _cqx = new THREE.Vector3(1, 0, 0), _hiq = new THREE.Quaternion(), _hix = new THREE.Vector3(1, 0, 0), _swq = new THREE.Quaternion(), SWING_Q = new THREE.Quaternion(0, .2211, -.4053, .887), BLUSH = new THREE.Color('#ff5a48');
/* Tool tiers (charge swing, 2026-12-03): the KayKit pickaxe/axe/shovel share one palette texture whose blue-grey cell (column 7 of 8, row 2 of 4)
   is the metal head; a copy of the texture with only that cell recoloured to MATS[mat].blade tints the head and keeps the wooden handle, and a
   metalness mask makes only the head shiny (MATS metal, capped at .2 like freeMesh: with no environment map more metal turns gold olive). The code-made hoe gets its head colour (the stone head grey) swapped. Materials are cloned, never the shared ones. */
const TIER_TEX = {}, STONE_HEAD = '#9AA6B4';
function tierMaps(src, mat){ const key = src.uuid + mat; if (TIER_TEX[key]) return TIER_TEX[key];
  const img = src.image, W = img.width, H = img.height, cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const c = cv(), x = c.getContext('2d'); x.drawImage(img, 0, 0); const x0 = W * 6 / 8 | 0, y0 = H / 4 | 0, w = W / 8 | 0, h = H / 4 | 0, d = x.getImageData(x0, y0, w, h), p = d.data, hex = parseInt(MATS[mat].blade.slice(1), 16), C = [hex >> 16, hex >> 8 & 255, hex & 255];
  for (let i = 0; i < p.length; i += 4){ const k = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 150; for (let j = 0; j < 3; j++) p[i + j] = Math.min(255, C[j] * k); }   /* keep the cell's light-to-dark shading */
  x.putImageData(d, x0, y0);
  const mc = cv(), mx = mc.getContext('2d'); mx.fillStyle = '#000'; mx.fillRect(0, 0, W, H); mx.fillStyle = '#fff'; mx.fillRect(x0, y0, w, h);
  const tex = cn => { const t = new THREE.CanvasTexture(cn); for (const k of ['flipY', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy']) t[k] = src[k]; return t; };
  const map = tex(c); map.colorSpace = src.colorSpace; return TIER_TEX[key] = { map, mask: tex(mc) }; }
// Owner 2026-12-08: detailed held cans by default; ?canlook=old keeps the 2026-12-05 tint.
const OLD_CAN_LOOK = typeof location !== 'undefined' && new URLSearchParams(location.search).get('canlook') === 'old';
function canLugs(handle, body){
  // Owner 2026-12-08: sibling GLB nodes have model X in common even after the handle's X rotation.
  handle.position.x += .01;
  handle.scale.x *= 1.14;
  const shape = new RoundedBoxGeometry(.032, .024, .036, 2, .006);
  const material = body.material.clone();
  material.color.multiplyScalar(.8);
  for (const side of [-1, 1]){
    const lug = new THREE.Mesh(shape, material);
    lug.position.set(side * .078, .0635, 0);
    body.add(lug);
  }
}
let canWoodMap;
function canWood(mesh){
  if (!canWoodMap){
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const honey = new THREE.Color(MATS.wood.blade);
    for (let i = 0; i < 8; i++){
      ctx.fillStyle = honey.clone().multiplyScalar(.92 + (i * 3 % 7) * .027).getStyle();
      ctx.fillRect(i * 32, 0, 32, 256);
      ctx.fillStyle = '#A66F40';
      ctx.fillRect(i * 32, 0, 1.5, 256);
    }
    ctx.strokeStyle = '#B9824F';
    ctx.globalAlpha = .55;
    for (let i = 0; i < 40; i++){
      const x = 4 + i * 6.4;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 4) ctx.lineTo(x + Math.sin(y / (18 + i % 7) + i) * 2, y);
      ctx.stroke();
    }
    for (const [x, y] of [[51, 83], [209, 176]]){
      for (const r of [2, 4, 6]){
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 2.3, -.12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    canWoodMap = new THREE.CanvasTexture(canvas);
    canWoodMap.colorSpace = THREE.SRGBColorSpace;
    canWoodMap.wrapS = THREE.RepeatWrapping;
    canWoodMap.anisotropy = 8;
  }
  canProjectUV(mesh);
  mesh.material.map = canWoodMap;
  mesh.material.color.set('#ffffff');
  mesh.material.roughness = .8;
  mesh.material.metalness = 0;
}
const canGeometry = new WeakMap();
function canProjectUV(mesh){
  const source = mesh.geometry;
  if (!canGeometry.has(source)){
    // The GLB has UV islands for the bevels and caps. Project around local Y for a continuous surface.
    const geo = source.index ? source.toNonIndexed() : source.clone();
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox, pos = geo.attributes.position, uv = [];
    for (let i = 0; i < pos.count; i += 3){
      const u = [i, i + 1, i + 2].map(j => Math.atan2(pos.getZ(j), pos.getX(j)) / (2 * Math.PI) + .5);
      const crossesSeam = Math.max(...u) - Math.min(...u) > .5;
      for (let j = 0; j < 3; j++){
        uv.push(u[j] + (crossesSeam && u[j] < .5 ? 1 : 0), (pos.getY(i + j) - min.y) / (max.y - min.y));
      }
    }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    canGeometry.set(source, geo);
  }
  mesh.geometry = canGeometry.get(source);
}
const canTierMaps = new Map();
function canTierMap(mat){
  if (canTierMaps.has(mat)) return canTierMaps.get(mat);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(MATS[mat].blade);
  const shade = strength => base.clone().multiplyScalar(strength).getStyle();
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rect = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const dot = (color, x, y, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const polygon = (color, points) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  };
  const rivet = (x, y) => {
    dot(shade(.32), x, y + 1, 5);
    dot(shade(1.3), x - 1, y - 1, 3.3);
  };

  if (mat === 'stone'){
    rect(shade(.38), 0, 0, 256, 256);
    for (let row = 0; row < 4; row++){
      for (let col = -1; col < 5; col++){
        const x = col * 64 + (row % 2) * 32, y = row * 64;
        // Repeat the edge block with the same chisel marks on both sides of the wrap.
        seed = 7 + row * 4 + (col + 4) % 4;
        polygon(shade(.68 + random() * .27), [[x + 2, y + 12], [x + 10, y + 2],
          [x + 55, y + 3], [x + 62, y + 11], [x + 61, y + 55], [x + 53, y + 62],
          [x + 9, y + 61], [x + 3, y + 53]]);
        rect(shade(1.14), x + 12, y + 5, 41, 3);
        for (let i = 0; i < 8; i++){
          dot(shade(i % 2 ? .57 : 1.15), x + 9 + random() * 46, y + 11 + random() * 44, 1 + random() * 1.5);
        }
        if ((row + (col + 4) % 4) % 3 === 0){
          polygon(shade(.40), [[x + 55, y + 17], [x + 43, y + 26], [x + 47, y + 34],
            [x + 33, y + 43], [x + 44, y + 33], [x + 40, y + 25]]);
        }
      }
    }
  } else if (mat === 'copper'){
    rect(shade(.92), 0, 0, 256, 256);
    for (let row = 0; row < 8; row++){
      for (let col = 0; col < 8; col++){
        const x = 12 + col * 32 + random() * 8, y = 15 + row * 31 + random() * 8;
        const dimple = ctx.createRadialGradient(x, y - 3, 1, x, y, 12);
        dimple.addColorStop(0, shade(.62));
        dimple.addColorStop(.65, shade(1.35));
        dimple.addColorStop(1, shade(.92));
        dot(dimple, x, y, 12);
      }
    }
    for (const x of [14, 75, 142, 208]){
      rect(shade(.55), x - 2, 0, 4, 256);
      const y = 218 + random() * 23;
      dot('#4C8273', x + 5, y, 8);
      dot('#6AAB94', x + 10, y + 5, 5);
      dot('#548B78', x - 2, y - 6, 4);
    }
    for (let x = 8; x < 256; x += 16) rivet(x, 24);
  } else if (mat === 'iron'){
    for (let x = 0; x < 256; x += 32){
      const plate = ctx.createLinearGradient(x, 0, x + 32, 0);
      plate.addColorStop(0, shade(.35));
      plate.addColorStop(.2, shade(.70));
      plate.addColorStop(1, shade(.48));
      rect(plate, x, 0, 32, 256);
      rect(shade(.28), x, 0, 2, 256);
      for (let i = 0; i < 8; i++){
        rect(shade(.64), x + 4 + random() * 23, 18 + random() * 194, 1, 10 + random() * 22);
      }
      for (const y of [27, 128, 229]) rivet(x + 8, y);
    }
  } else if (mat === 'silver' || mat === 'gold'){
    const gold = mat === 'gold';
    const polish = ctx.createLinearGradient(0, 0, 0, 256);
    for (const [stop, strength] of [[0, .72], [.19, 1.2], [.37, .92], [.45, 1.12], [.64, .73], [.83, 1.03], [1, .61]]){
      polish.addColorStop(stop, shade(strength));
    }
    rect(polish, 0, 0, 256, 256);
    rect(shade(.77), 0, 92, 256, 72);
    for (const y of [92, 160, ...(gold ? [28, 224] : [])]){
      rect(shade(.42), 0, y, 256, 4);
      rect(shade(1.27), 0, y + 4, 256, 2);
    }
    for (let x = 16; x < 256; x += 32){
      ctx.strokeStyle = shade(.44);
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (gold){
        ctx.moveTo(x - 16, 140);
        ctx.bezierCurveTo(x - 5, 140, x + 5, 116, x + 16, 140);
      } else {
        ctx.moveTo(x - 16, 128);
        ctx.lineTo(x, 108);
        ctx.lineTo(x + 16, 128);
        ctx.lineTo(x, 148);
        ctx.closePath();
      }
      ctx.stroke();
      if (gold){
        polygon(shade(1.27), [[x - 4, 129], [x - 9, 118], [x - 7, 110], [x, 119]]);
        polygon(shade(1.1), [[x + 1, 128], [x + 9, 133], [x + 10, 144], [x + 3, 139]]);
      } else {
        polygon(shade(1.27), [[x, 118], [x + 7, 128], [x, 138], [x - 7, 128]]);
      }
    }
  } else if (mat === 'diamond'){
    rect(shade(.85), 0, 0, 256, 256);
    for (let row = 0; row < 4; row++){
      for (let col = 0; col < 4; col++){
        const x = col * 64, y = row * 64;
        const corner = [x + 22 + random() * 20, y + 18 + random() * 28];
        const edges = [[x, y], [x + 64, y], [x + 64, y + 64], [x, y + 64]];
        for (let i = 0; i < 4; i++){
          polygon(shade(.43 + random() * .94), [edges[i], edges[(i + 1) % 4], corner]);
        }
      }
    }
    for (const [x, y] of [[23, 55], [93, 156], [154, 89], [216, 196]]){
      polygon('#F1FFFF', [[x, y - 14], [x + 3, y - 3], [x + 9, y], [x + 3, y + 3],
        [x, y + 14], [x - 3, y + 3], [x - 9, y], [x - 3, y - 3]]);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  canTierMaps.set(mat, map);
  return map;
}
function tierTint(g, it){ const mat = it?.line && it.mat; if (!MATS[mat] || it.line === 'sword') return g; const M = MATS[mat];
  if (it.line === 'can'){
    g.traverse(o => {
      if (!o.isMesh || !/^(can_blue|can_inner)$/.test(o.material.name)) return;
      const m = o.material;   // freeMesh already cloned the can materials.
      m.color.set(M.blade);
      m.metalness = Math.min(.2, M.metal);
      if (OLD_CAN_LOOK) return;
      m.roughness = mat === 'wood' ? .8 : mat === 'stone' ? .95 : .35;
      if (mat === 'stone'){ m.color.set('#9C9A96'); m.flatShading = true; }
      if (mat === 'iron') m.color.set('#7E8A98');
      if (mat === 'diamond'){ m.emissive.set('#7FF0F5'); m.emissiveIntensity = .12; }
    });
    if (OLD_CAN_LOOK) return g;
    const body = g.getObjectByName('can_Body'), handle = g.getObjectByName('can_Handle');
    if (body?.isMesh && handle) canLugs(handle, body);
    // Owner 2026-12-08: the inside shows clear blue water on every tier.
    const inside = g.getObjectByName('can_Inside');
    if (inside?.isMesh) inside.material = new THREE.MeshStandardMaterial({ color: '#3FA9E8', emissive: '#1E6FB8', emissiveIntensity: .25, roughness: .08, metalness: 0, transparent: true, opacity: .9 });
    if (mat === 'wood' && body?.isMesh){
      g.traverse(o => { if (o.isMesh && /^can_(Body|Lip|Spout)$/.test(o.name)) canWood(o); });
    } else if (body?.isMesh){
      const map = canTierMap(mat);
      g.traverse(o => {
        if (!o.isMesh || !/^can_(Body|Lip|Spout)$/.test(o.name)) return;
        canProjectUV(o);
        o.material.map = map;
        o.material.color.set('#ffffff');
        o.material.roughness = mat === 'stone' ? .95 : mat === 'silver' || mat === 'gold' ? .3 : .43;
        if (mat === 'stone') o.material.flatShading = true;
      });
    }
    return g;
  }
  if (mat === 'stone') return g;
  g.traverse(o => { if (!o.isMesh) return; const m0 = o.material;
    if (m0.map){ const T = tierMaps(m0.map, mat); o.material = m0.clone(); o.material.map = T.map; o.material.metalnessMap = T.mask; o.material.metalness = Math.min(.2, M.metal); }
    else if (m0.color && '#' + m0.color.getHexString(THREE.SRGBColorSpace) === STONE_HEAD.toLowerCase()){ o.material = m0.clone(); o.material.color.set(M.blade); o.material.metalness = Math.min(.2, M.metal); } });
  return g; }
export function heldMesh(id){
  const g = new THREE.Group(), it = ITEMS[id], base = it?.line && it.mat && it.kind !== 'sword' ? it.line : id;   /* pickaxe_iron etc. use the stone tool's model, then tierTint colours its head */
  if (id === 'coin'){
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .035, 16), clay('#FFC94D', { roughness: .4 }));
    coin.rotation.x = Math.PI / 2;
    g.add(coin);
    return shadowAll(g);
  }
  if (id === 'sword_bone'){
    const bone = clay('#F2E6CF'), oak = clay('#B57A4E'), sun = clay('#FFC94D');
    const blade = new THREE.Mesh(roundBox(.135, .49, .11, .05), bone); blade.position.y = .46;
    const guard = new THREE.Mesh(roundBox(.23, .068, .09, .03), sun); guard.position.y = .192;
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.037, .144, 6, 12), oak); grip.position.y = .049;
    g.add(blade, guard, grip);
    const knobShape = new THREE.SphereGeometry(1, 18, 12);
    for (const x of [-.063, .063]){
      const knob = new THREE.Mesh(knobShape, bone); knob.scale.set(.073, .077, .060);
      knob.position.set(x, .703, 0); g.add(knob);
    }
    const wrapShape = new THREE.TorusGeometry(.035, .007, 8, 16), rope = clay('#98603C');
    for (let k = 0; k < 6; k++){
      const wrap = new THREE.Mesh(wrapShape, rope); wrap.rotation.x = Math.PI / 2 + .11;
      wrap.position.y = -.02 + k * .028; g.add(wrap);
    }
    g.userData.g = GRIP.sword;
    return shadowAll(g);
  }
  if (it && it.kind === 'rod'){ const r = rodModel(it.mat); r.scale.setScalar(ROD_HOLD.scale); g.add(r); g.userData.g = ROD_HOLD.grip; g.rotation.order = 'ZYX'; return shadowAll(g); }   /* fishing rod (models/rods.glb): drawn at ROD_HOLD.scale with the pole thickness and tier pole colour modelled in tools/fishing_lowpoly.py */
  const fm = freeMesh(base); if (fm) return shadowAll(tierTint(fm, it));
  const tm = toolMesh(base, base === 'can' ? it.mat : undefined); if (tm) return shadowAll(tierTint(tm, it));
  if (it && it.piece){ const m = pieceModel(it.piece); m.scale.setScalar(it.piece === 'door' ? .2 : .3); m.position.y = -.02; g.add(m); }   /* a door / window / fence / gate in the hand is a small copy of the piece itself (pieces.js) */
  else if (it && (it.place ?? it.look) !== undefined){ const m = new THREE.Mesh(new THREE.BoxGeometry(.28, .28, .28), blockMaterials[it.place ?? it.look]); m.position.y = .1; g.add(m); }
  else if (id === 'sword'){
    const b = new THREE.Mesh(roundBox(.1, .62, .04, .015), clay('#dfe8f2', { roughness: .35, metalness: .3 })); b.position.y = .42;
    const gd = new THREE.Mesh(roundBox(.3, .07, .08, .02), clay('#e9b949', { roughness: .4, metalness: .4 })); gd.position.y = .09;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .18, 8), clay('#a8693c')); h.position.y = -.02; g.add(b, gd, h);
  } else if (id === 'apple'){
    const a = new THREE.Mesh(new THREE.SphereGeometry(.17, 18, 14), clay('#ff4a3d', { roughness: .5 })); a.scale.y = .92;
    const l = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), clay('#4fcf5e')); l.position.set(.06, .18, 0); l.scale.set(1.4, .4, .8);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .02, .1, 6), clay('#7a4a2b')); st.position.y = .19; g.add(a, l, st);
  } else if (id === 'shovel'){
    g.add(handle(.55)); const b = new THREE.Mesh(roundBox(.18, .2, .04, .02), clay('#c9d3de', { roughness: .4, metalness: .3 })); b.position.y = .52; g.add(b);
  } else if (id === 'axe'){
    g.add(handle(.55)); const b = new THREE.Mesh(roundBox(.2, .16, .05, .02), clay('#c9d3de', { roughness: .4, metalness: .3 })); b.position.set(.1, .4, 0); g.add(b);
  } else if (id === 'hoe'){
    g.add(handle(.55)); const b = new THREE.Mesh(roundBox(.18, .05, .1, .02), clay('#c9d3de', { roughness: .4, metalness: .3 })); b.position.set(.06, .47, 0); g.add(b);
  } else if (id === 'seeds'){
    const b = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), clay('#e9c98a')); b.scale.y = 1.2; b.position.y = .08; g.add(b);
  } else if (id === 'carrot'){
    const c = new THREE.Mesh(new THREE.ConeGeometry(.06, .26, 10), clay('#ff8a2a')); c.rotation.x = Math.PI; c.position.y = .05; const l = new THREE.Mesh(new THREE.ConeGeometry(.05, .14, 6), clay('#2f9a3c')); l.position.y = .24; g.add(c, l);
  } else if (id === 'gel'){
    const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshStandardMaterial({ color: '#7fd7ff', roughness: .15, transparent: true, opacity: .85 })); b.scale.y = .8; b.position.y = .06; g.add(b);
  } else if (id === 'pickaxe'){
    g.add(handle(.55)); const b = new THREE.Mesh(new THREE.TorusGeometry(.2, .03, 6, 16, Math.PI), clay('#c9d3de', { roughness: .4, metalness: .3 })); b.position.y = .32; g.add(b);
  }
  return shadowAll(g);
}

const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), hv = new THREE.Vector3();
function pose(B, name, rx, ry = 0, rz = 0){
  const o = B[name]; if (!o) return;
  qa.setFromAxisAngle(AX.x, rx); if (ry){ qb.setFromAxisAngle(AX.y, ry); qa.premultiply(qb); } if (rz){ qb.setFromAxisAngle(AX.z, rz); qa.premultiply(qb); }
  if (o.pre) qa.multiply(o.pre);
  qc.copy(o.pw).invert().multiply(qa).multiply(o.pw); o.b.quaternion.copy(qc).multiply(o.rest);
}


// Round clay fists: the scanned hands are flat and open, so each hand bone is shrunk and a soft ball fist sits
// at the palm. Held items are children of the right fist (they follow every arm move) and are gripped a third of
// the way up the handle, pointing forward and a little up when the arm hangs at rest.
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function makeFists(m, B, skin = '#f6c6a2'){
  m.updateMatrixWorld(true);
  // the scan's hand vertices are weighted to the forearm; move every vertex past the wrist onto the hand bone (once per geometry)
  m.traverse(o => { if (!o.isSkinnedMesh || o.geometry.userData.fisted) return; o.geometry.userData.fisted = true;
    const bones = o.skeleton.bones, inv = o.skeleton.boneInverses, at = i => new THREE.Vector3().setFromMatrixPosition(inv[i].clone().invert());
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, pos = o.geometry.attributes.position, v = new THREE.Vector3();
    for (const side of ['L', 'R']){ const hi = bones.indexOf(B['hand' + side].b), fi = bones.indexOf(B['fore' + side].b); if (hi < 0 || fi < 0) continue;
      const wrist = at(hi), dir = wrist.clone().sub(at(fi)).normalize(), back = wrist.distanceTo(at(fi)) * .5; let len = 0;
      for (let i = 0; i < si.count; i++){ let best = 0, bi = -1; for (let j = 0; j < 4; j++){ const w = AXIS[j].call(sw, i); if (w > best){ best = w; bi = AXIS[j].call(si, i); } }
        if (bi !== fi) continue; v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
        const d = v.clone().sub(wrist).dot(dir); if (d > -back){ si.setXYZW(i, hi, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0); if (d > len) len = d; } }
      o.geometry.userData['hand' + side] = len;
    }
    si.needsUpdate = sw.needsUpdate = true; });
  for (const side of ['R']){                                              // only the hand that holds things changes
    const hb = B['hand' + side].b, fb = B['fore' + side].b; if (!hb || !fb) continue;
    const len = hb.position.length();                                        // forearm-to-wrist distance in bone units
    const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(hb.quaternion);    // hand direction in forearm space
    fb.getWorldScale(_s); const k = 1 / _s.x, H = new THREE.Box3().setFromObject(m).getSize(_v).y, r = .042 * H;   // fist size follows body height
    const fist = new THREE.Mesh(new THREE.SphereGeometry(r * k, 16, 12), clay(skin, { roughness: .7 })); fist.scale.set(1, 1.05, .95);
    fist.position.copy(hb.position).addScaledVector(dir, r * k * .55); fist.castShadow = true; fb.add(fist);
    // grip: forward (+z of the character) and 35 degrees up, expressed in the fist's own space at rest
    fist.updateMatrixWorld(true); fist.getWorldQuaternion(_q); const inv = _q.clone().invert();
    m.getWorldQuaternion(_q); const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(_q), up = new THREE.Vector3(0, 1, 0);
    const want = fwd.multiplyScalar(Math.cos(-.35)).addScaledVector(up, Math.sin(-.35)).normalize().applyQuaternion(inv);
    const sideAx = new THREE.Vector3(1, 0, 0).applyQuaternion(_q).applyQuaternion(inv).normalize();
    fist.userData.grip = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), want);
    fist.userData.gripDir = want.clone();                                      // the item slides down this axis by its grip height
    fist.userData.k = k; fist.userData.r = r; fist.userData.skin = skin; fist.userData.side = sideAx; fist.userData.hb = hb; fist.visible = false; m.userData['fist' + side] = fist;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Animator v2: keyframed procedural motion from design/motion/motion-spec.md (drafted by Codex).
// Every frame a target pose (angles per bone, root offset, squash) is sampled from the clips below and the
// shown pose eases toward it, so nothing pops. Angles follow pose(): arm -x = forward/up, z = open sideways,
// leg -x = forward, shin +x = knee bend, chest +x = lean forward.
const BONES = ['hips', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR'];
const E = { sine: t => .5 - .5 * Math.cos(Math.PI * t), out: t => 1 - Math.pow(1 - t, 3), in: t => t * t * t, io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 };
const V3 = v => typeof v === 'number' ? [v, 0, 0] : v;
// P(): a pose from short notation; arm/fore/leg/shin take [L, R]
function P(o){ const q = { y: o.y || 0, sy: o.sy || 1, sp: o.sp ?? .9 };
  for (const k of ['hips', 'chest', 'head']) q[k] = V3(o[k] || 0);
  for (const n of ['arm', 'fore', 'hand', 'leg', 'shin']){ const v = o[n] || 0, L = Array.isArray(v) && v.length === 2 ? v : [v, v]; q[n + 'L'] = V3(L[0]); q[n + 'R'] = V3(L[1]); }
  return q; }
const mix = (a, b, t) => { const q = { y: a.y + (b.y - a.y) * t, sy: a.sy + (b.sy - a.sy) * t, sp: a.sp + (b.sp - a.sp) * t }; for (const k of BONES) q[k] = [0, 1, 2].map(i => a[k][i] + (b[k][i] - a[k][i]) * t); return q; };
const mirror = a => { const q = { y: a.y, sy: a.sy, sp: a.sp }; for (const k of ['hips', 'chest', 'head']) q[k] = [a[k][0], -a[k][1], -a[k][2]];
  for (const n of ['arm', 'fore', 'hand', 'leg', 'shin']){ const L = a[n + 'L'], R = a[n + 'R']; q[n + 'L'] = [R[0], -R[1], -R[2]]; q[n + 'R'] = [L[0], -L[1], -L[2]]; } return q; };
// clip(): keys = [[seconds into key, ease, pose], ...]; returns the pose at time t, starting from `from`
function clip(keys, t, from){ let prev = from, t0 = 0; for (const [d, e, p] of keys){ if (t < t0 + d) return mix(prev, p || from, E[e]((t - t0) / d)); t0 += d; prev = p || from; } return prev; }

const IDLE_A = P({ chest: .01, arm: [[0, 0, .08], [0, 0, -.10]], fore: [-.16, -.22] });
const IDLE_B = P({ chest: -.02, head: .015, arm: [[-.02, 0, .10], [-.02, 0, -.12]], fore: [-.19, -.25], y: .003 });
const READY = P({ chest: .02, arm: [[0, 0, .08], [-.45, 0, -.12]], fore: [-.18, -.8] });           // holding a tool, at rest
const W = [   // half a walk cycle (left foot forward); the second half is mirrored. Contact at 0 (heel down, body lowest), passing at .25 (foot lifted, body highest)
  [0,   P({ hips: [0, .10, 0], chest: [.07, -.14, 0], head: [-.05, .06, 0], leg: [-.58, .44], shin: [.08, .20], arm: [[.42, 0, .08], [-.42, 0, -.08]], fore: [-.22, -.45], y: -.022, sy: .97 })],
  [.12, P({ hips: [0, .08, .05], chest: [.09, -.11, -.04], head: [-.06, .04, .025], leg: [-.38, .48], shin: [.30, .78], arm: [[.40, 0, .08], [-.42, 0, -.08]], fore: [-.18, -.47], y: -.008, sy: .99 })],
  [.25, P({ hips: [0, 0, .06], chest: [.07, 0, -.045], head: [-.05, 0, .025], leg: [.02, -.22], shin: [.18, 1.15], arm: [[.05, 0, .08], [-.09, 0, -.08]], fore: [-.24, -.50], y: .034, sy: 1.02 })],
  [.38, P({ hips: [0, -.05, .03], chest: [.07, .08, -.025], head: [-.05, -.03, .015], leg: [.30, -.52], shin: [.12, .50], arm: [[-.30, 0, .08], [.30, 0, -.08]], fore: [-.42, -.25], y: .010 })]
];
const J = {   // leg, shin, fore: [left, right]; arm: [[left], [right]]
  stretch: P({ hips: .02, chest: -.12, head: .09, leg: [-.95, .42], shin: [1.15, .32], arm: [[.55, 0, .24], [-2.75, 0, -.16]], fore: [-.30, -.12], y: .018, sy: 1.04 }),
  tuck:    P({ hips: .04, chest: -.06, head: .05, leg: [-1.08, .55], shin: [1.28, .52], arm: [[.72, 0, .30], [-2.60, 0, -.20]], fore: [-.42, -.18] }),
  reach:   P({ chest: .08, head: -.04, leg: [-.40, .22], shin: [.50, .30], arm: [[-.80, 0, .55], [-1.50, 0, -.50]], fore: [-.25, -.25] }),
  land:    P({ hips: -.05, chest: .23, head: -.12, leg: [-.47, -.43], shin: [.86, .80], arm: [[-.56, 0, .17], [-.48, 0, -.17]], fore: -.43, y: -.055, sy: .95 })
};
const SIT = {   // y is filled in from the measured seat height (fraction S of it)
  bend:  P({ hips: -.04, chest: .25, head: -.16, leg: -.49, shin: .88, arm: [[-.54, 0, .16], [-.48, 0, -.16]], fore: -.32, y: -.07 }),
  reach: P({ chest: -.20, head: .20, leg: [[-1.14, 0, .14], [-1.14, 0, -.14]], shin: .42, arm: [[-.80, 0, .12], [-.80, 0, -.12]], fore: -.30, hand: 0 }),
  seat:  P({ chest: -.36, head: .34, leg: [[-1.60, 0, .14], [-1.60, 0, -.14]], shin: .24, arm: [[-.62, 0, .05], [-.62, 0, -.05]], fore: -.28, hand: 0 }),
  bounce:P({ chest: -.29, head: .28, leg: [[-1.57, 0, .14], [-1.57, 0, -.14]], shin: .24, arm: [[-.62, 0, .05], [-.62, 0, -.05]], fore: -.28, hand: 0 }),
  rest:  P({ chest: -.33, head: .31, leg: [[-1.60, 0, .14], [-1.60, 0, -.14]], shin: .24, arm: [[-.62, 0, .05], [-.62, 0, -.05]], fore: -.28, hand: 0 })
};
const PUNCH = [
  [.08, 'out', P({ hips: [0, .16, 0], chest: [.04, .32, 0], head: [-.02, -.24, 0], arm: [[-.39, 0, .18], [.43, 0, -.23]], fore: [-.79, -1.24], leg: [-.20, .10], shin: [.38, .24], y: -.018 })],
  [.04, 'in',  P({ hips: [0, -.25, 0], chest: [.18, -.54, 0], head: [-.09, .39, 0], arm: [[.30, 0, .23], [-1.53, 0, -.19]], fore: [-.66, -.16], leg: [-.22, .18], shin: [.27, .21], y: -.007 })],
  [.05, 'out', P({ hips: [0, -.29, 0], chest: [.21, -.62, 0], head: [-.12, .43, 0], arm: [[.40, 0, .24], [-1.44, 0, -.21]], fore: [-.59, -.27], leg: [-.20, .19], shin: [.32, .22], y: -.014 })],
  [.13, 'io', null]
];
const SLASH = [
  [.13, 'out', P({ hips: [0, .12, 0], chest: [-.10, .20, 0], head: [.05, -.14, 0], arm: [[-.40, 0, .20], [-2.50, 0, -.05]], fore: [-.60, -.30], leg: [-.25, .07], shin: [.41, .24], y: -.006, sp: -.45 })],
  [.07, 'in',  P({ hips: [0, -.10, 0], chest: [.20, -.20, 0], head: [-.08, .14, 0], arm: [[.25, 0, .22], [-1.05, 0, .30]], fore: [-.55, -.20], leg: [-.24, .19], shin: [.30, .22], y: -.020, sp: 1.30 })],
  [.07, 'out', P({ hips: [0, -.14, 0], chest: [.24, -.26, 0], head: [-.10, .18, 0], arm: [[.35, 0, .24], [-.62, 0, .34]], fore: [-.45, -.30], leg: [-.22, .20], shin: [.37, .27], y: -.026, sp: 1.75 })],
  [.15, 'io', null]
];
const DIG = [   // one chop, nominal .5 s; contact at .27 (owner 2026-11-27: raise, then strike down to the middle in front)
  [.18, 'out',  P({ hips: [0, .05, 0], chest: [-.10, .08, 0], head: [.08, -.04, 0], arm: [[-1.10, 0, -.10], [-2.55, 0, .05]], fore: [-.55, -.35], leg: [-.12, -.07], shin: [.20, .16], y: .010, sp: -.35 })],
  [.09, 'in',   P({ hips: [0, -.04, 0], chest: [.30, -.06, 0], head: [-.14, .04, 0], arm: [[-.80, 0, -.28], [-.70, 0, .30]], fore: [-.35, -.20], leg: [-.27, -.21], shin: [.50, .41], y: -.032, sp: 1.45 })],
  [.07, 'out',  P({ hips: [0, -.02, 0], chest: [.22, -.04, 0], head: [-.12, .03, 0], arm: [[-.72, 0, -.24], [-.88, 0, .24]], fore: [-.40, -.32], leg: [-.21, -.16], shin: [.36, .31], y: -.018, sp: 1.15 })],
  [.16, 'sine', P({ chest: .07, head: -.03, arm: [[-.14, 0, .17], [-.91, 0, -.24]], fore: [-.33, -.50], leg: [-.16, -.12], shin: [.26, .22], y: -.008 })]
];
// Carrying hand (owner 2026-11-27): fruit, vegetables and other round things are not gripped like a handle (the fist used to sink
// into the apple). The thing rests against the palm, a little in front of the fist, scaled to fit the hand, and four clay fingers
// sit ON its surface (three below-front, a thumb on top) so the hand reads as holding it. Works for any future food or produce.
function cupHold(it, fist){
  const U = fist.userData, r = U.r, body = it.userData.body || (it.userData.body = it.children.slice());
  if (!it.userData.fit){   // recentre on the thing's own middle and size it to about 1.25 fist radii
    const par = it.parent; if (par) par.remove(it); it.position.set(0, 0, 0); it.quaternion.identity(); it.scale.setScalar(1); it.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(it), bs = { center: bx.getCenter(new THREE.Vector3()), radius: Math.max(...bx.getSize(new THREE.Vector3()).toArray()) / 2 }; if (par) par.add(it); const sc = THREE.MathUtils.clamp(1.25 * r / bs.radius, .3, 3);   // half the longest side, so a leaf or stem does not shrink the fruit
    body.forEach(o => { o.position.sub(bs.center).multiplyScalar(sc); o.scale.multiplyScalar(sc); }); it.userData.fit = 1.25 * r; }
  const R = it.userData.fit;
  it.quaternion.copy(U.grip); it.scale.setScalar(U.k);
  it.position.copy(U.gripDir).multiplyScalar((r * 1.05 + R * .8) * U.k);   // rests on the palm with only a slight press
  (it.userData.fingers || []).forEach(f => it.remove(f));
  const skin = clay(U.skin || '#f0c8a0', { roughness: .7 }), fr = r * .36, F = [];
  const finger = (th, y, len) => { const ro = Math.sqrt(Math.max(0, R * R - y * y)) + fr * .55, f = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 8), skin);
    f.position.set(Math.sin(th) * ro, y, Math.cos(th) * ro); f.scale.set(1, len, .8); f.rotation.set(-y / R * .6, th, 0); f.castShadow = true; it.add(f); F.push(f); };
  [-.55, 0, .55].forEach(th => finger(Math.PI / 2 + th, -R * .45, 1.5));   // fingers wrap the lower side
  finger(-Math.PI / 2, -R * .1, 1.6);                                     // thumb on the other side
  it.userData.fingers = F;
}
const EAT = [
  [.27, 'out',  P({ chest: .06, head: .10, arm: [[-.19, 0, .12], [-.89, 0, -.27]], fore: [-.37, -1.10], hand: [0, .12], y: -.006 })],
  [.21, 'sine', P({ chest: .04, head: [.12, -.10, 0], arm: [[-.19, 0, .13], [-1.10, 0, -.30]], fore: [-.39, -1.28], hand: [0, .16], y: -.004 })],
  [.14, 'io',   P({ chest: .07, head: [.20, -.09, 0], arm: [[-.23, 0, .12], [-1.19, 0, -.27]], fore: [-.40, -1.40], hand: [0, .19], y: -.010 })],
  [.16, 'out',  P({ chest: .03, head: .07, arm: [[-.13, 0, .10], [-.54, 0, -.20]], fore: [-.27, -.56], hand: [0, .07], y: -.004 })],
  [.12, 'sine', null]
];
const HURT = [
  [.06, 'out',  P({ hips: .08, chest: -.28, head: -.16, arm: [[-.92, 0, .28], [-.80, 0, -.25]], fore: [-.73, -.62], leg: [-.18, -.23], shin: [.29, .36], y: -.017 })],
  [.09, 'sine', P({ hips: -.04, chest: .13, head: -.10, arm: [[-.71, 0, .18], [-.64, 0, -.18]], fore: [-.58, -.50], leg: [-.28, -.30], shin: [.52, .55], y: -.035, sy: .97 })],
  [.20, 'io', null]
];
const UPPER = ['hips', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'];

const _cv = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()), _cq = [0, 1, 2].map(() => new THREE.Quaternion());
// Keep action identity across network samples. Only the fallen player owns elapsed.
export function recoveryPose(p, clips){
  if (!p) return null;
  let clip, loop = false, offset = 0;
  if (p.down){
    const hit = clips.Hit_B?.duration ?? .5, sit = clips.Sit_Floor_Down?.duration ?? .8;
    const t = p.down.elapsed;
    if (t < hit){ clip = 'Hit_B'; offset = t; }
    else if (t < hit + sit){ clip = 'Sit_Floor_Down'; offset = t-hit; }
    else { clip = 'Sit_Floor_Idle'; loop = true; }
  } else if (p.reaction) clip = p.reaction.clip;
  else if (p.helping){ clip = 'Interact'; loop = true; }
  else { p.recoveryAction = null; return null; }
  if (p.recoveryAction?.clip !== clip)
    p.recoveryAction = { type:'recovery', clip, loop, offset };
  return p.recoveryAction;
}

export class Animator {
  constructor(scene){ this.held = {}; this.scene = scene; this.cur = null; this.w = 0; this.sitT = -1; this.standT = -1; this.landT = 9; this.airT = 0; this.mineT = 0; this.wasGround = true; this.blink = 3; this.swordPitch = .9; }
  updateSlash(dt, a, id){
    const cfg = TUNING.slashTrail;
    const blade = cfg.on && weaponSwing(a, ITEMS[id]) && activeStroke(a, cfg) && this.swingGeometry(id);
    if (blade && !this.trail) this.trail = new SlashTrail(this.scene, cfg);
    if (blade) this.trail.model = this.slashModel;
    this.trail?.update(dt, a, blade);
  }
  disposeSlash(){ this.trail?.dispose(); this.trail = null; }
  /* where the held tool works, in the world (swing checks, tests/swing.test.mjs): the shovel's blade lip from its mesh; the pick point,
     axe edge, hoe blade and sword tip as the part of the mesh farthest from the fist (found once per item) */
  swingGeometry(id){ const m = this.held[id]; if (!m || !m.visible || !m.parent) return null; m.updateWorldMatrix(true, true); const fist = m.parent.getWorldPosition(new THREE.Vector3());
    if (!m.userData.work){ let best = -1, bv = null; const v = new THREE.Vector3();
      m.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position;
        if (ITEMS[id]?.tool === 'shovel'){ for (let i = 0; i < pa.count; i++){ const y = -pa.getY(i); if (y > best){ best = y; bv = [o, new THREE.Vector3(0, pa.getY(i), 0)]; } } return; }
        const tl = ITEMS[id]?.tool; if (tl === 'pickaxe' || tl === 'axe'){ const sx = tl === 'axe' ? -1 : 1; for (let i = 0; i < pa.count; i++){ const x = sx * pa.getX(i); if (x > best){ best = x; bv = [o, new THREE.Vector3().fromBufferAttribute(pa, i)]; } } return; }   /* working point: the pick's +x point and the axe's blade edge (-x), the parts FC_Chop / FC_ChopAxe bring down into the block (the farthest vertex was the top cap of the handle) */
        for (let i = 0; i < pa.count; i++){ v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); const d = v.distanceTo(fist); if (d > best){ best = d; bv = [o, new THREE.Vector3().fromBufferAttribute(pa, i)]; } } });
      m.userData.work = bv; }
    const [o, lv] = m.userData.work; return { tip: lv.clone().applyMatrix4(o.matrixWorld), fist }; }
  /* the held rod's tip (the ring at its end) in the world, or null when no rod model is in the hand: the fishing line leaves from here */
  rodTip(out){ for (const id in this.held){ const m = this.held[id]; if (!m.visible || ITEMS[id]?.kind !== 'rod') continue; let tip = null; m.traverse(o => { if (!tip && o.isMesh && /_tipguide$/.test(o.name)) tip = o; });
      if (!tip) return null; tip.updateWorldMatrix(true, false); if (!tip.geometry.boundingBox) tip.geometry.computeBoundingBox(); return tip.geometry.boundingBox.getCenter(out).applyMatrix4(tip.matrixWorld); } return null; }
  mesh(id){ const m = this.held[id];
    if (m && ITEMS[id]?.line === 'can' && FREE_SRC.can && m.userData.g !== 0){ m.removeFromParent(); delete this.held[id]; }
    if (!this.held[id]){ this.held[id] = heldMesh(id); this.held[id].visible = false; } return this.held[id]; }
  // s: { model, speed, phase, ground, vy, action:{type,t,dur}|null, hold, face, t, hideHeld }
  // KayKit animations (owner 2026-11-27): pick a clip from what the character is doing, play it through the retarget, hang the held item in the fist slot
  kayUpdate(dt, s, m, B, U, A, tool){
    if (!U.kay && KAYLIB) U.kay = new KayRetarget(m, KAYLIB);
    if (!U.kay){ if (!U.kayLoading){ U.kayLoading = true; kayLibrary().then(lib => { KAYLIB = lib; U.kay = new KayRetarget(m, lib); }); } return; }
    const it0 = ITEMS[s.hold] || {}, moving = s.speed > .1 && s.ground, sitting = A && A.type === 'sit', SW = !!(A && A.id && A.clip);   /* SW: a tool swing record (player.js beginSwing) owns its clip, pose and clock */
    const shovel = it0.tool === 'shovel', scoop = shovel && !(SW && A.pose !== 'scoop');   /* only the shovel scoops; the hoe is swung overhead like a pickaxe, so its head stays clear of the face (checked in game 2026-12-04) */
    let clip = 'Idle_A', loop = true, speed = 1;
    const jumpChop = SW ? A.pose === 'straight' && A.tool !== 'sword' : A && (A.jump || !s.ground) && !/^(charge|eat|hurt|wave|raise|lift|cheer)$/.test(A.type);   /* a swing keeps the clip it started with, through jumps and landings */
    /* weights that bend the clip (grip, arm out, dips, hair clearance): during a swing they follow the swing's own clock from the value
       they had when it started, so 30 and 60 fps reach the same pose at contact; otherwise they ease as before */
    const S0 = TUNING.swing || {}, entry = SW ? Math.min(1, A.t / Math.max(1e-3, Math.min(S0.entryBlendSec ?? .07, A.dur * A.contactPhase))) : 0;
    const ease = (k, want, rate) => { if (SW){ const w0 = A.w0 || (A.w0 = {}); if (w0[k] === undefined) w0[k] = this[k] || 0; this[k] = w0[k] + (want - w0[k]) * entry; } else this[k] = (this[k] || 0) + (want - (this[k] || 0)) * Math.min(1, dt * rate); };   /* anything used in a jump plays the sword's straight chop down the middle, whatever is in the hand (owner 2026-12-05) */
    const chopTool = it0 && (it0.tool === 'pickaxe' || it0.tool === 'axe' || it0.tool === 'hoe');
    if (A?.type === 'recovery'){ clip = A.clip; loop = A.loop; }
    else if (SW){ clip = A.clip; loop = false; }
    else if (jumpChop){ clip = 'FC_TapSlash'; loop = false; speed = 1.4; }
    else if (!s.ground) clip = 'Jump_Idle';
    else if (sitting) clip = A.chair ? 'Sit_Chair_Idle' : 'Sit_Floor_Idle';
    else if (A && A.type === 'mine'){ clip = it0.tool === 'pickaxe' ? 'Pickaxing' : it0.tool === 'axe' ? 'Pickaxing' : it0.tool === 'shovel' || it0.tool === 'hoe' ? 'Digging' : 'Working_A'; speed = 1.4; }
    else if (A && A.type === 'slash'){ if (A.cut === undefined) A.cut = (this.cutN = ((this.cutN || 0) + 1) % 3);   /* KayKit 1H cuts in turn: diagonal, sideways (the straight chop went off to the side while the head rocked, owner 2026-12-04) */
      clip = ['FC_TapSlash', 'Melee_1H_Attack_Slice_Horizontal', 'Melee_1H_Attack_Stab'][A.cut];   /* third in turn: a straight thrust like fencing (owner 2026-12-04) */ loop = false; speed = A.cut ? 1.6 : 1.4;   /* first in turn: our own straight chop down the middle instead of the diagonal cut, so only one cut goes sideways (owner 2026-12-04) */ }
    else if (A && scoop && (A.type === 'tap' || A.type === 'strike')){ clip = 'Dig'; loop = false; speed = A.type === 'tap' ? 1.5 : 1.15; }   /* the shovel scoops the ground (KayKit Dig), it never chops overhead */
    else if (A && shovel && A.type === 'charge'){ clip = 'FC_Shovel'; loop = false; }   /* shovel charge: lift the shovel upright in front and hold it (owner 2026-12-10), see below */   /* held at the lifted moment of the scoop, see below */
    else if (A && A.type === 'tap'){ clip = it0.kind === 'sword' ? 'FC_TapSlash' : 'FC_Tap'; loop = false; }   /* charge swing (owner 2026-12-03): our own clips, made round the big head */
    else if (A && A.type === 'charge' && it0.farm === 'water') clip = 'Idle_A';   /* keep the can upright until the pour (owner 2026-12-05) */
    else if (A && A.type === 'charge' && chopTool){ clip = it0.tool === 'axe' ? 'FC_ChopAxe' : it0.tool === 'hoe' ? 'FC_Hoe' : 'FC_Chop'; loop = false; }   /* the hoe has its own straight chop down onto the plot (owner 2026-12-10) */   /* pickaxe/axe charge: lift straight up along the chop clip and hold at its top, no flick or sweep (owner 2026-12-10), see below */
    else if (A && A.type === 'charge'){ clip = A.level >= 1 ? 'FC_Wind' + A.level : 'FC_Raise'; loop = false; }
    else if (A && A.type === 'strike'){ clip = it0.kind === 'sword' && A.level >= 2 ? 'FC_Spin' : 'FC_Strike'; loop = false; }   /* the charged sword chop is our own overhead strike, down the middle */
    else if (A && FISH_CLIP[A.type]){ clip = FISH_CLIP[A.type]; loop = A.type === 'fishwait'; }   /* fishing (Task 10): our own keyed rod clips, the rod in the hold it has when idle */
    else if (A && A.type === 'water'){ clip = 'Interact'; loop = false; speed = 1.1; }
    else if (A && A.type === 'till'){ clip = 'FC_Tap'; loop = false; }
    else if (A && A.type === 'punch'){ clip = 'Melee_Unarmed_Attack_Punch_A'; loop = false; speed = 1.6; }
    else if (A && A.type === 'eat'){ clip = 'Use_Item'; }
    else if (A && A.type === 'wave'){ clip = 'Waving'; }
    else if (A && A.type === 'lift' && U.kay.clips.FC_Lift){ clip = 'FC_Lift'; loop = false; }   /* first find: the keyed hop + V lift (Blender 2026-12-17); the crop itself floats large above the head (player.js liftFollow), the short arms present it */
    else if (A && (A.type === 'raise' || A.type === 'lift' || A.type === 'cheer')){ clip = 'Cheering'; }
    else if (A && A.type === 'hurt'){ clip = 'Hit_A'; loop = false; }
    else if (moving) { clip = s.speed > 4.2 ? 'Running_A' : 'Walking_A'; speed = Math.max(.7, Math.min(1.6, s.speed / 3)); }
    else if (tool) clip = 'Idle_A';   /* everything held low at the side: KayKit's Holding_A/B/C raise the item in front of our big chibi face (owner 2026-12-02) */
    if (SW && !U.kay.clips[clip] && SWING_FALLBACK[clip]) clip = SWING_FALLBACK[clip];
    if (SW){ const ok = U.kay.sampleSwing(A.id, clip, swingSampleTime(A, A.phase ?? 0, U.kay.clips[clip]?.duration), entry); if (!ok) U.kay.update(dt); this.kayKey = 'swing' + A.id; this.kayAct = A; }
    else { if (U.kay.swId) U.kay.endSwing();
    const key = clip + (A ? A.t0 ?? '' : ''); if (this.kayKey !== clip + (A ? A.cut ?? '' : '') || (!loop && A && A !== this.kayAct)){ const playing = U.kay.play(clip, { loop, speed, fade: clip.startsWith('FC_') ? .07 : .2 });
      if (playing && A?.offset) playing.time = A.offset; this.kayKey = clip + (A ? A.cut ?? '' : ''); this.kayAct = A; }
    else if (U.kay.cur) U.kay.cur.timeScale = speed;
    // digging on the beat (owner 2026-12-03: the swing was out of time with the hit): the clip no longer loops on its own clock; the
    // player's chop clock picks the clip time, so the tool lands on the block exactly when the hit fires (54% of each chop, player.js dig)
    if (A && chopTool && A.type === 'charge' && U.kay.cur && /^FC_(Chop|Hoe)/.test(clip)){ const top = TUNING.swing?.chopTopSec ?? .25; U.kay.cur.timeScale = 0; U.kay.cur.time = Math.min(top, A.t * (TUNING.swing?.chopLiftRate ?? .8)); }
    if (A && shovel && A.type === 'charge' && U.kay.cur && clip === 'FC_Shovel'){ U.kay.cur.timeScale = 0; U.kay.cur.time = Math.min(TUNING.swing?.shovelTopSec ?? .21, A.t * (TUNING.swing?.chopLiftRate ?? .8)); }
    if (A && scoop && A.type === 'charge' && U.kay.cur && clip === 'Dig'){ U.kay.cur.timeScale = 0; U.kay.cur.time = U.kay.cur.getClip().duration * (.12 + .03 * (A.level || 0)); }   /* shovel held lifted, a little higher each level */
    const beat = A && A.type === 'mine' && U.kay.cur && DIG_BEAT[clip];
    if (beat){ const S = TUNING.dig.chopSec || .5, u = A.phase ?? (A.t / S) % 1; U.kay.cur.timeScale = 0; U.kay.cur.time = beatTime(beat, u); }
    U.kay.update(dt); } swayWear(m, s.t || 0);
    const K = null;   /* the keyed FC_Chop clips on the website (owner 2026-12-10) drive the pickaxe/axe; chop.js (GPT arm pose 2026-12-09) is off so it does not bend the arm on top of them */
    /* dressing room reaction (owner 2026-12-08): 'foottap' looks down and taps a foot (for shoes, once shoes exist) */
    if (A && A.type === 'foottap'){ const w = Math.sin(Math.PI * Math.min(1, A.t / A.dur)); if (B.head) B.head.b.rotateX(.35 * w); if (B.legR) B.legR.b.rotateX(-Math.max(0, Math.sin(A.t * 14)) * .25 * w); }
    if (A && A.type === 'eat'){   /* KayKit has no eating move: on top of Use_Item, bend the arm up so the food reaches the chin, and dip the head (owner 2026-12-02) */
      const w = Math.sin(Math.PI * Math.min(1, A.t / A.dur)); B.armR.b.rotateX(-1.1 * w); B.foreR.b.rotateX(-1.2 * w); if (B.head) B.head.b.rotateX(.18 * w); }
    /* walking or running with something in the fist: the right arm stays low as when standing (pose taken from Idle_A), so the tool head never swings across the big chibi face (seen in game 2026-12-05) */
    if (clip === 'Idle_A' && !A && B.chest && B.head) U.idleUp = [B.chest.b.quaternion.clone(), B.head.b.quaternion.clone()];   /* the standing upper body, for the pickaxe/axe chop (chop.js) */
    if (tool && clip === 'Idle_A' && !A){ this.idleT = (this.idleT || 0) + dt; if (this.idleT > .5) U.carryQ = [B.armR.b.quaternion.clone(), B.foreR.b.quaternion.clone()]; } else this.idleT = 0;
    const low = tool && moving && !A && U.carryQ ? (TUNING.charge.carryLow ?? .85) : 0; ease('carryW', low, 10);
    if (this.carryW > .01 && U.carryQ){ B.armR.b.quaternion.slerp(U.carryQ[0], this.carryW); B.foreR.b.quaternion.slerp(U.carryQ[1], this.carryW); }
    /* swings and digs: the right arm opens out to the side so the tool or sword never crosses the big chibi face (owner 2026-12-02); eased in and out */
    const stab = SW ? A.pose === 'stab' : A && A.type === 'slash' && A.cut === 2, chop = jumpChop || (SW ? A.pose === 'straight' : A && A.type === 'slash' && A.cut === 0), swingOut = A && !stab && !chop && (A.type === 'slash' || A.type === 'mine') ? 1 : 0;
    ease('armOut', swingOut, 14); if (this.armOut > .01) B.armR.b.rotateZ(ARM_OUT * this.armOut);
    /* big hair (Mum's side locks, Daughter's bob): while swinging, winding up or striking, the fist is kept a set distance out from the side of the head; if the clip brings it closer, the upper arm turns outward just enough (owner 2026-12-05: the tool brushed the hair) */
    const clr = A && tool && /^(tap|charge|strike|slash|mine|till)$/.test(A.type) && !(SW && (A.pose === 'fcchop' || A.pose === 'fcshovel')) && !((chopTool || shovel) && A.type === 'charge') ? 1 : 0;   /* the FC_Chop clips are keyed clear of the head mesh in Blender (2026-12-10), so they skip this push */ ease('clearW', clr, 14);
    if (this.clearW > .01 && U.headHW && B.head && B.slotR){ const ab = B.armR.b; ab.updateWorldMatrix(true, true);
      const S = ab.getWorldPosition(_cv[0]), H = B.slotR.b.getWorldPosition(_cv[1]), C = B.head.b.getWorldPosition(_cv[2]), r = _cv[3].set(1, 0, 0).applyQuaternion(m.getWorldQuaternion(_cq[0])).setY(0).normalize();
      const sc = m.getWorldScale(_cv[5]).y / (U.s0 || 1), sx = _cv[4].copy(S).sub(C).dot(r); if (sx < 0){ r.negate(); } const off = Math.abs(sx), a = _cv[4].copy(H).sub(S), la = a.length();
      const gate = Math.max(0, Math.min(1, (H.y - (C.y - .2 * sc)) / (.15 * sc))), want = (U.headHW * sc + (TUNING.charge.hairClear ?? .12) * sc) * gate, cur = off + a.dot(r);
      if (cur < want && la > .01){ const c0 = Math.max(-1, Math.min(1, a.dot(r) / la)), c1 = Math.max(-1, Math.min(1, (want - off) / la)), th = Math.min(1.1, Math.acos(c0) - Math.acos(c1)) * this.clearW;
        if (th > .001){ const ax = _cv[5].copy(a).cross(r).normalize(), qw = ab.getWorldQuaternion(_cq[1]), pq = ab.parent.getWorldQuaternion(_cq[2]).invert(); ab.quaternion.copy(pq.multiply(_cq[0].setFromAxisAngle(ax, th).multiply(qw))); } } }
    /* the sideways sword cut sweeps at chin height on our big heads: the arm dips so the blade passes at chest height, clear of face and hair (owner 2026-12-05) */
    const dip = A && A.type === 'slash' && (SW ? A.pose === 'horizontal' : A.cut === 1) ? (TUNING.charge.sliceDip ?? .4) : A && scoop && /^(tap|strike|charge|mine)$/.test(A.type) ? (TUNING.charge.scoopDip ?? .3) : 0;   /* the shovel scoop too: its D-handle came up under the chin */ ease('dipW', dip, 14);
    if (this.dipW > .01 && B.slotR){ const ab = B.armR.b; ab.updateWorldMatrix(true, true); const S = ab.getWorldPosition(_cv[0]), a = B.slotR.b.getWorldPosition(_cv[1]).sub(S), r = _cv[3].set(1, 0, 0).applyQuaternion(m.getWorldQuaternion(_cq[0])).setY(0).normalize();
      const sg = _cv[2].copy(a).applyAxisAngle(r, .1).y < a.y ? 1 : -1, qw = ab.getWorldQuaternion(_cq[1]), pq = ab.parent.getWorldQuaternion(_cq[2]).invert(); ab.quaternion.copy(pq.multiply(_cq[0].setFromAxisAngle(r, sg * this.dipW).multiply(qw))); }
    /* full charge: he strains, so the body trembles and the face goes red (owner 2026-12-03) */
    const full = A && A.type === 'charge' && A.full ? 1 : 0; this.blush = (this.blush || 0) + (full - (this.blush || 0)) * Math.min(1, dt * (full ? 2.2 : 6));
    if (full && B.chest) B.chest.b.rotateZ(Math.sin((s.t || 0) * 75) * .028);
    if (this.blush > .01 || U.blushOn){ if (!U.headMats){ U.headMats = []; m.traverse(o => { if (o.isMesh && /head/i.test(o.name + ' ' + (o.parent ? o.parent.name : ''))) U.headMats.push([o.material, o.material.color.clone()]); }); }
      for (const [mat, c0] of U.headMats) mat.color.copy(c0).lerp(BLUSH, this.blush * .5); U.blushOn = this.blush > .01; }
    m.position.set(U.baseX, U.baseY, U.baseZ); m.scale.setScalar(U.s0);
    if (sitting && A.chair && U.kay.cur?.getClip().name === 'Sit_Chair_Idle') this.fitChair(m, B, U);
    // held item in the right fist slot (sitting puts it away)
    const it = tool && !sitting ? this.mesh(s.hold) : null, slot = B.slotR.b;
    if (it && !s.hideHeld){ if (it.parent !== slot){ slot.add(it); slot.updateWorldMatrix(true, false); const sc = new THREE.Vector3(); slot.getWorldScale(sc); const k = 1 / sc.x * (U.H / 1.45);
        HOLD(it, s.hold, k); it.userData.q0 = it.quaternion.clone(); it.userData.p0 = it.position.clone(); }   /* KayKit way: the item sits on the slot as made, handle along the slot (owner 2026-12-02) */
      if (it0.farm === 'water'){ const pour = A && A.type === 'water' ? Math.sin(Math.PI * Math.min(1, A.t / A.dur)) : 0; it.rotation.set(0, 0, 1.57);   /* carried hanging, spout forward */
        if (pour > .001){ m.updateWorldMatrix(true, true); const bq = m.getWorldQuaternion(_cq1), sq = slot.getWorldQuaternion(_cq2);   /* pour (owner 2026-12-10): tip the spout straight down in front of him, about his own left-right axis, never sideways */
          if (!it.userData.cq || it.userData.cqA !== A){ it.userData.cq = bq.clone().invert().multiply(sq.clone().multiply(it.quaternion)); it.userData.cqA = A; }
          const tilt = _cq3.setFromAxisAngle(_cqx, (TUNING.swing?.canTiltRad ?? 1) * Math.min(1, pour * 1.6)); const want = bq.clone().multiply(tilt).multiply(it.userData.cq); it.quaternion.copy(sq.invert().multiply(want)); } }   /* carried hanging, tipped to pour */
      /* swing grip: while tapping, charging or striking the wrist is locked and the tool tips toward the forearm line, so it comes down with the arm */
      const sw = A && !scoop && (A.type === 'tap' || A.type === 'till' || A.type === 'charge' || A.type === 'strike') ? 1 : stab ? STAB_TIP : chop ? 1 : 0; ease('swingW', sw, 18);
      if (it0.farm !== 'water'){ if (!it.userData.q0){ it.userData.q0 = it.quaternion.clone(); it.userData.p0 = it.position.clone(); }
        const qs = _swq.identity().slerp(SWING_Q, this.swingW); it.quaternion.copy(qs).multiply(it.userData.q0); it.position.copy(it.userData.p0).applyQuaternion(qs); }
      if (chopTool){ ease('holdIn', A ? 0 : 1, 10); if (this.holdIn > .01){ const qi = _hiq.setFromAxisAngle(_hix, (TUNING.swing?.holdInRad ?? -.8) * this.holdIn); it.quaternion.premultiply(qi); it.position.applyQuaternion(qi); } }   /* pickaxe/axe held leaning IN toward him, not out (owner 2026-12-10); off as soon as a swing starts */   /* turn about the fist, so the grip stays in the hand */
      /* the shovel hangs blade-down while carried, but KayKit's Dig expects it as made: while scooping the carry turn is taken off, or the blade ends up at his chin (seen in game 2026-12-04) */
      if (shovel){ const sc = A && !(SW && A.pose === 'fcshovel') && A.type !== 'charge' && (SW || A.type === 'tap' || A.type === 'strike' || A.type === 'mine') ? 1 : 0;   /* FC_Shovel (owner 2026-12-10) keeps the carry grip: fist by the D-handle, blade down */ ease('scoopW', sc, 16);
        it.rotation.set((HOLD_TURN.shovel[0] + HOLD_LEAN) * (1 - this.scoopW), 0, 0);
        it.position.set(0, SHOVEL_CARRY * it.scale.x * (1 - this.scoopW), 0).applyEuler(it.rotation); it.rotateY(Math.PI); }   /* owner 2026-12-10: the blade was face-down; turned over on its own shaft so the scoop faces up (the shaft is the item's y axis, so the grip does not move) */   /* carried by the wooden shaft below the D-handle; for the scoop the fist goes back to KayKit's own grip by the blade */
      it.visible = true;
      /* the scoop reaches the ground it was swung at (swing calibration 2026-12-05): KayKit's Dig was made for long arms, so on our chibis
         the blade stopped a hand above the ground, pointing out to the side. Through the stroke the shovel turns about the fist (and slides
         a little along its shaft, never out of the hand) until its blade lip meets A.aimPt on the contact frame, then lets go in recovery. */
      if (SW && (A.pose === 'scoop' || A.pose === 'fcshovel') && A.aimPt){   /* FC_Shovel too (owner 2026-12-10: the block broke before the blade reached it): the last few degrees so the blade bites the soil on the hit */ const cp = A.contactPhase, u = A.phase ?? 0;   /* late and quick before contact, so the blade drops in on the hit, not before */
        const from = A.pose === 'fcshovel' ? Math.max(0, ((TUNING.swing?.shovelStabSec ?? .42) - A.clipStart) / Math.max(.05, A.clipContact - A.clipStart) - .1) : .9;   /* the shovel's blade stays in the soil from the stab through the lever (owner 2026-12-10: real digging breaks the soil on the pry, not the stab) */
        const w = (u <= cp ? (x => x * x * (3 - 2 * x))(Math.max(0, Math.min(1, (u / cp - from) / .1))) : Math.max(0, 1 - (u - cp) / Math.max(.05, (1 - cp) * .7))) * (TUNING.swing?.scoopReach ?? 1);
        const G = w > .001 && this.swingGeometry(s.hold);
        if (G){ const d0 = _cv[0].copy(G.tip).sub(G.fist), want = _cv[1].set(A.aimPt[0], A.aimPt[1], A.aimPt[2]).sub(G.fist), l0 = d0.length(), l1 = want.length();
          const qw = _cq[0].setFromUnitVectors(d0.normalize(), want.normalize()); qw.slerp(_cq[1].identity(), 1 - w).normalize();
          const pq = slot.getWorldQuaternion(_cq[2]), pqi = _cq[1].copy(pq).invert(), ql = pqi.multiply(qw).multiply(pq);   /* the same turn, in the fist's own space */
          it.quaternion.premultiply(ql); it.position.applyQuaternion(ql);
          const lim = TUNING.swing?.scoopSlide ?? .25, slide = Math.max(-lim, Math.min(lim, l1 - l0)) * w, dirL = _cv[2].copy(_cv[1]).applyQuaternion(pqi.copy(pq).invert()).multiplyScalar(slide / slot.getWorldScale(_cv[3]).x);
          it.position.add(dirL); } }
      /* dig straight ahead (owner 2026-12-05: "it swings out beside him instead of straight forward"): KayKit's pickaxe, axe and hoe swings
         come down in the right arm's own plane, a good half block beside the body. Through the stroke the chest turns about the vertical
         (the head turns back, so he still looks at the block) until the tool's working point is straight in front of him, eased in on the
         way down, held at contact and let go in recovery. TUNING.swing.centerMaxDeg caps the turn; centerHead is how much the head turns back. */
      /* pickaxe and axe: our own overhead chop, straight down in front (engine/entity/chop.js, GPT design 2026-12-09); the hoe keeps the turn below */
      if (K && K.w > .001) chopPose(this, m, B, U, A.type === 'charge' ? { ...A, face: s.face ?? A.face } : A, K, it, s.hold);
      const ctr = SW && A.pose === 'tool' && !K && B.chest && A.type !== 'reap' && A.type !== 'pick' ? 1 : 0;   /* not the sickle sweep or the hand pull: their keyed clips aim themselves, and the turn fought the sideways sweep (2026-12-17) */
      if (ctr || this.ctrY){ const cp = A ? A.contactPhase : 1, u = A ? (A.phase ?? 0) : 1;
        const env = ctr ? (u <= cp ? (x => x * x * (3 - 2 * x))(Math.min(1, u / Math.max(.05, cp * .6))) : Math.max(0, 1 - (u - cp) / Math.max(.05, (1 - cp) * .8))) : 0;
        let want = 0; const G = ctr && env > .001 && this.swingGeometry(s.hold);
        if (G){ const C = B.chest.b.getWorldPosition(_cv[0]), f = m.getWorldDirection(_cv[1]).setY(0).normalize(), d = _cv[2].copy(G.tip).sub(C).setY(0);
          if (d.lengthSq() > 1e-4){ d.normalize(); want = Math.atan2(f.x * d.z - f.z * d.x, f.x * d.x + f.z * d.z); } }   /* + = the tip is out to his right (turning the chest by + about the vertical brings it to the middle) */
        const cap = (TUNING.swing?.centerMaxDeg ?? 40) * Math.PI / 180; want = Math.max(-cap, Math.min(cap, want));
        if (G) this.ctrA = (this.ctrA || 0) + (want - (this.ctrA || 0)) * Math.min(1, dt * 30);   /* the clip re-poses the chest every frame, so `want` is the whole turn needed now; eased so a jumpy wind-up never shakes him */ this.ctrY = ctr ? this.ctrA * env : 0;
        if (Math.abs(this.ctrY) > 1e-4){ const up = _cv[3].set(0, 1, 0), cb = B.chest.b, qw = cb.getWorldQuaternion(_cq[1]), pq = cb.parent.getWorldQuaternion(_cq[2]).invert();
          cb.quaternion.copy(pq.multiply(_cq[0].setFromAxisAngle(up, this.ctrY).multiply(qw))); cb.updateWorldMatrix(false, true);
          if (B.head){ const hb = B.head.b, hq = hb.getWorldQuaternion(_cq[1]), hp = hb.parent.getWorldQuaternion(_cq[2]).invert(); hb.quaternion.copy(hp.multiply(_cq[0].setFromAxisAngle(up, -this.ctrY * (TUNING.swing?.centerHead ?? .8)).multiply(hq))); hb.updateWorldMatrix(false, true); } }
        if (!ctr) this.ctrA = 0; }
    }
    this.updateSlash(dt, A, s.hold);
  }
  // The player's root is on the slat surface; align the posed pelvis for each avatar size (owner 2026-12-09).
  fitChair(m, B, U){ const hip = (B.legL || B.hips).b.getWorldPosition(_cv[0]);
    if (B.legL && B.legR) hip.lerp(B.legR.b.getWorldPosition(_cv[1]), .5);
    m.parent.worldToLocal(hip); m.position.sub(hip); m.position.y += U.H * .06; }
  update(dt, s){
    const m = s.model; for (const k in this.held) this.held[k].visible = false; if (!m) return;
    const recPose = recoveryPose(s.player, m.userData.kay?.clips ?? {});
    if (recPose) s = {...s,action:recPose,hideHeld:true,hold:'hand'};
    const B = m.userData.bones, A = s.action, U = m.userData, t = s.t || 0, tool = inHand(s.hold);
    this.slashModel = m;
    if (U.legH === undefined){ m.updateWorldMatrix(true, true); const v = new THREE.Vector3(), box = new THREE.Box3().setFromObject(m), H = box.max.y - box.min.y; (B.legL || B.hips).b.getWorldPosition(v);
      U.legH = Math.min(H * .5, Math.max(0, v.y - box.min.y - H * .06)); U.baseX = m.position.x; U.baseY = m.position.y; U.baseZ = m.position.z; U.H = H; U.s0 = m.scale.x; }
    if (B.slotR){ this.kayUpdate(dt, s, m, B, U, A, tool); return; }   // rebuilt family models (longer arms, fists, item slots) play KayKit animations
    if (!U.fistR && !s.plainHands && B.handR && B.foreR) makeFists(m, B, s.skin);   // islanders keep their own modelled hands
    swayWear(m, t);
    // ---- locomotion base: idle <-> walk
    const breath = E.sine((t % 3.4) / 3.4 < .5 ? (t % 3.4) / 1.7 : 2 - (t % 3.4) / 1.7), shift = Math.sin(t * 2 * Math.PI / 5.6);
    let base = mix(IDLE_A, IDLE_B, breath); base.hips = [0, 0, .035 * shift]; base.chest[2] = -.025 * shift; base.head[2] = -.01 * shift;
    this.blink -= dt; if (this.blink < 0) this.blink = 5 + (m.id % 5); const bl = this.blink > .31 ? 0 : this.blink > .22 ? E.out((.31 - this.blink) / .09) : E.sine(this.blink / .22); base.head[0] += .07 * bl; base.head[2] += .05 * bl;
    if (tool) base = mix(base, READY, .85);
    const moving = s.speed > .1 && s.ground; this.w += ((moving ? 1 : 0) - this.w) * Math.min(1, dt * (moving ? 6.5 : 5.5));
    if (this.w > .01){ let u = ((s.phase / (2 * Math.PI)) % 1 + 1) % 1, flip = u >= .5; if (flip) u -= .5; let i = 0; while (i < 3 && u >= W[i + 1][0]) i++;
      const a = W[i][1], b = i < 3 ? W[i + 1][1] : mirror(W[0][1]), t1 = i < 3 ? W[i + 1][0] : .5; let wp = mix(a, b, E.sine((u - W[i][0]) / (t1 - W[i][0]))); if (flip) wp = mirror(wp);
      if (tool){ wp.armR = [-.45 + wp.armR[0] * .35, 0, -.12]; wp.foreR = [-.8, 0, 0]; }
      base = mix(base, wp, this.w); }
    let tgt = base, rate = 14;
    // ---- air: stretch on the way up, tuck near the top, reach on the way down, squash on landing
    if (!s.ground){ this.airT += dt; this.landT = 9; const v = s.vy; tgt = v > 3 ? mix(J.tuck, J.stretch, Math.min(1, (v - 3) / 3)) : v > -3 ? J.tuck : mix(J.tuck, J.reach, Math.min(1, (-v - 3) / 3)); if (tool){ tgt = mix(tgt, tgt, 1); tgt.armR = [-.7, 0, -.2]; tgt.foreR = [-.7, 0, 0]; if (v > -3){ tgt.armL = [-2.6, 0, .2]; tgt.foreL = [-.15, 0, 0]; } } rate = 16; }   // the tool hand stays down, so the free hand does the fist-up
    else { if (!this.wasGround && this.airT > .18) this.landT = 0; this.airT = 0; this.landT += dt;
      if (this.landT < .265) tgt = this.landT < .075 ? mix(tgt, J.land, E.out(this.landT / .075)) : mix(J.land, tgt, E.sine((this.landT - .075) / .19)), rate = 26; }
    this.wasGround = s.ground;
    // ---- sitting (own clock: the caller only says "sitting")
    const chair = A?.type === 'sit' && A.chair, sitting = A?.type === 'sit' && !chair;
    if (chair) this.sitT = this.standT = -1;
    if (sitting){ if (this.sitT < 0){ this.sitT = 0; this.standT = -1; } this.sitT += dt; } else if (this.sitT >= 0){ this.standT = 0; this.sitT = -1; }
    let seat = 0;
    if (chair){ tgt = SIT.seat; rate = 22; }
    else if (sitting){ const T = this.sitT, sway = Math.sin(t * 2 * Math.PI / 3.6) * .02, wig = Math.max(0, Math.sin(t * 2.2)) * Math.sin(t * 15) * .05;
      const rest = mix(SIT.rest, SIT.rest, 0); rest.chest[2] = sway; rest.head[2] = -sway; rest.shinL[0] += wig;
      tgt = clip([[.18, 'io', SIT.bend], [.20, 'in', SIT.reach], [.13, 'out', SIT.seat], [.09, 'out', SIT.bounce], [.15, 'sine', rest]], T, base); if (T > .75) tgt = rest;
      seat = T < .18 ? 0 : T < .38 ? .65 * E.in((T - .18) / .2) : T < .51 ? .65 + .35 * E.out((T - .38) / .13) : T < .6 ? 1 - .03 * E.out((T - .51) / .09) : 1; rate = 22; }
    else if (this.standT >= 0){ const T = this.standT; this.standT += dt;
      const gather = P({ chest: -.20, head: .20, leg: [[-1.02, 0, .13], [-1.02, 0, -.13]], shin: 1.35, arm: [[.53, 0, .18], [.53, 0, -.18]], fore: -.10, hand: .45 }), push = P({ hips: -.04, chest: .32, head: -.20, leg: -.63, shin: 1.12, arm: [[-.28, 0, .15], [-.28, 0, -.15]], fore: -.33 }), rise = P({ chest: .06, head: -.04, leg: -.12, shin: .22, arm: -.20, fore: -.20, y: -.012 });
      tgt = clip([[.22, 'sine', gather], [.18, 'io', push], [.24, 'out', rise], [.16, 'sine', null]], T, base);
      seat = T < .22 ? 1 : T < .40 ? 1 - .28 * E.io((T - .22) / .18) : T < .64 ? .72 * (1 - E.out((T - .40) / .24)) : 0; rate = 22; if (T > .8) this.standT = -1; }
    // ---- actions (their own clocks give the hit timing)
    this.mineT = A && A.type === 'mine' ? this.mineT + dt : 0;
    let act = null;
    /* a swing record: the authored pose sequence is played on the swing's clock, its contact key landing on the hit (DIG .27, SLASH .2, PUNCH .12) */
    const SWP = A && A.id && A.clip ? (A.type === 'punch' ? [PUNCH, .12, .30] : A.type === 'slash' || A.pose === 'straight' ? [SLASH, .2, .42] : [DIG, TUNING.swing?.proceduralDigContactSec ?? .27, .5]) : null;
    if (SWP) act = clip(SWP[0], swingSampleTime({ clipStart: 0, clipContact: SWP[1], clipEnd: SWP[2], contactPhase: A.contactPhase }, A.phase ?? 0, SWP[2]), SWP[0] === DIG ? DIG[3][2] : base);
    else if (A && A.type === 'punch') act = clip(PUNCH, A.t, base); else if (A && A.type === 'slash') act = clip(SLASH, A.t, base);
    else if (A && A.type === 'mine') { const S = TUNING.dig.chopSec || .5; act = clip(DIG, (this.mineT % S) * (.5 / S), DIG[3][2]); }   // the chop is authored for .5 s; it plays at the speed of TUNING.dig.chopSec else if (A && A.type === 'eat') act = clip(EAT, A.t % .9, base);
    else if (A && A.type === 'hurt') act = clip(HURT, A.t, base);
    else if (A && A.type === 'wave'){ const s = Math.sin(A.t * 9); act = mix(base, base, 0); act.armR = [-1.75, 0, -.2 + s * .12]; act.foreR = [-.5, 0, s * .5]; }   // a host waving hello: right arm up, forearm swinging
    else if (A && A.type === 'cheer'){ const w = Math.sin(A.t * 10), d = -(95 + w * 12) * Math.PI / 180; /* owner 2026-11-27: arms not too high (raising them high tore Uncle Beaver's shoulders) */ act = mix(base, base, 0); act.armL = [d, 0, .3 + w * .1]; act.armR = [d, 0, -.3 - w * .1]; act.foreL = [-.3, 0, 0]; act.foreR = [-.3, 0, 0]; act.y = Math.abs(Math.sin(A.t * 10)) * .035; }   // happy: both arms up, bouncing
    else if (A && (A.type === 'raise' || A.type === 'lift')){ const d = -(A.deg ?? 150) * Math.PI / 180; act = mix(base, base, 0); act.armL = [d, 0, .12]; act.armR = [d, 0, -.12]; act.foreL = [-.12, 0, 0]; act.foreR = [-.12, 0, 0]; }
    if (act){ if (moving || !s.ground || sitting){ const o = mix(tgt, tgt, 0); for (const k of UPPER) o[k] = act[k]; o.sp = act.sp; if (sitting){ o.hips = tgt.hips; o.chest = [tgt.chest[0] * .5 + act.chest[0] * .5, act.chest[1], act.chest[2]]; } act = o; } tgt = act; rate = 34; }
    // ---- ease the shown pose toward the target (no pops), then apply
    if (!this.cur || this.model !== m){ this.cur = mix(tgt, tgt, 0); this.model = m; this.seat = seat; }
    const k = Math.min(1, dt * rate), c = this.cur; for (const b of BONES) for (let i = 0; i < 3; i++) c[b][i] += (tgt[b][i] - c[b][i]) * k;
    c.y += (tgt.y - c.y) * k; c.sy += (tgt.sy - c.sy) * Math.min(1, dt * 22); c.sp += (tgt.sp - c.sp) * k; this.seat += (seat - this.seat) * Math.min(1, dt * 24); this.swordPitch = c.sp;
    for (const b of BONES){ if (U.rigid && /^(fore|shin)/.test(b)){ pose(B, b, 0); continue; } pose(B, b, c[b][0], c[b][1], c[b][2]); }
    // a tail bone (Uncle Beaver) sways gently, swishes when walking, and flaps up and wags fast when happy
    if (B.tail){ const happy = A && (A.type === 'cheer' || A.type === 'raise' || A.type === 'lift'), sp = happy ? 11 : moving ? 6 : 2.2; this.tailT = (this.tailT || 0) + dt * sp; this.tailH = (this.tailH || 0) + ((happy ? 1 : 0) - (this.tailH || 0)) * Math.min(1, dt * 6);
      const amp = happy ? .32 : moving ? .14 : .05; pose(B, 'tail', -this.tailH * (.35 + .2 * Math.abs(Math.sin(this.tailT))), 0, Math.sin(this.tailT) * amp); }
    m.position.set(U.baseX, U.baseY + c.y * U.H - U.legH * (chair ? 0 : this.seat), U.baseZ); const sy = c.sy, sx = 1 / Math.sqrt(sy); m.scale.set(U.s0 * sx, U.s0 * sy, U.s0 * sx);
    // ---- held item rides in the right grip hand
    if (chair) this.fitChair(m, B, U);
    const away = chair || this.seat > .25;   // sitting down: the tool is put away and both hands rest on the knees (owner, 2026-11-26)
    const fist = U.fistR, it = tool && !away ? this.mesh(s.hold) : null, holding = !!(fist && it);
    if (fist && fist.visible !== holding){ fist.visible = holding; fist.userData.hb.scale.setScalar(holding ? .3 : 1); }
    if (fist && it && !s.hideHeld){ if (it.parent !== fist){ fist.add(it); if (ITEMS[s.hold] && ITEMS[s.hold].food) cupHold(it, fist); else { it.quaternion.copy(fist.userData.grip); it.position.copy(fist.userData.gripDir).multiplyScalar(-(it.userData.g || .1) * fist.userData.k); it.scale.setScalar(fist.userData.k); } }
      it.visible = true; fist.rotation.set(0, 0, 0); fist.rotateOnAxis(fist.userData.side, (this.swordPitch - .9) * .35); }
    this.updateSlash(dt, A, s.hold);
  }
}
