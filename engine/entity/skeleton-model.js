// The Night Minion (owner pick 2026-12-16, design/night-hunters/img/skel.png left): KayKit Skeleton_Minion (CC0, the stock Rig_Medium,
// so KayKit clips play on it as they are), its shirt repainted moss green, eye sockets glowing red, a clay bone club in the right hand.
// The random big one (elite.png option A) is the same skeleton 1.5x bigger holding the KayKit Skeleton_Axe tinted to old bone.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { kayLibrary } from './kayanim.js';
import { clay } from '../fx/materials.js';
import { TUNING } from '../data/tuning.js';

const ROOT = new URL('../../assets/free/', import.meta.url).href, loader = new GLTFLoader();
export const SKEL_CLIPS = { idle: 'Skeletons_Idle', walk: 'Skeletons_Walking', rise: 'Skeletons_Spawn_Ground', attack: 'Melee_1H_Attack_Chop', hit: 'Hit_A', dead: 'Skeletons_Death', fallen: 'Skeletons_Death_Pose' };
const ONCE = new Set(['rise', 'attack', 'hit', 'dead']);
let LOAD = null;

/* the KayKit atlas is 8 x 4 gradient cells; the Minion's shirt uses column 5 of row 0: repaint it moss green, keeping its light-to-dark ramp (never purple) */
function mossShirt(tex){ const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); const cw = c.width / 8, ch = c.height / 4, d = x.getImageData(5 * cw, 0, cw, ch), p = d.data;
  const TOP = [150, 184, 82], LOW = [70, 98, 38]; let lo = 1, hi = 0; const L = i => (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255;
  for (let i = 0; i < p.length; i += 4){ lo = Math.min(lo, L(i)); hi = Math.max(hi, L(i)); }
  for (let i = 0; i < p.length; i += 4){ const k = (L(i) - lo) / Math.max(1e-6, hi - lo); for (let j = 0; j < 3; j++) p[i + j] = LOW[j] + (TOP[j] - LOW[j]) * k; }
  x.putImageData(d, 5 * cw, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = tex.magFilter; t.minFilter = tex.minFilter; return t; }

/* loads once: the Minion, the bone axe, and the clips (the game's KayKit library + the Special pack with the skeleton moves) */
export function loadSkeleton(){ return LOAD || (LOAD = Promise.all([
  loader.loadAsync(ROOT + 'night/Skeleton_Minion.glb'), loader.loadAsync(ROOT + 'night/Skeleton_Axe.gltf').catch(() => null),
  kayLibrary(), loader.loadAsync(ROOT + 'anim/Rig_Medium_Special.glb').catch(() => null)
]).then(([gl, axe, lib, special]) => {
  const clips = { ...lib.clips }; (special?.animations || []).forEach(c => { clips[c.name] = c; });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff2a10', emissiveIntensity: 3.2, toneMapped: false });
  gl.scene.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
    if (/Eyes/.test(o.name)) o.material = eyeMat;
    else if (o.material?.map && !o.material.userData.moss){ o.material = o.material.clone(); o.material.map = mossShirt(o.material.map); o.material.userData.moss = true; o.material.metalness = 0; o.material.color.set('#FFDDB0'); o.material.emissive = new THREE.Color('#4A3218'); o.material.roughness = .75; }   /* warm cream bone under the blue night light, like the approved picture */ });
  /* share one repainted material between every part (they all use the same atlas) */
  let shared = null; gl.scene.traverse(o => { if (o.isMesh && o.material?.userData.moss){ shared = shared || o.material; o.material = shared; } });
  const box = new THREE.Box3().setFromObject(gl.scene), h = box.max.y - box.min.y;
  /* the KayKit axe is dark steel: make it an old bone axe (cream blade, brown haft) like the approved picture */
  axe?.scene.traverse(o => { if (o.isMesh && o.material){ o.material = o.material.clone(); o.material.metalness = 0; o.material.roughness = .8; o.material.color.set('#E9CFA4'); o.material.emissive = new THREE.Color('#3A2610'); o.castShadow = true; } });
  return { scene: gl.scene, axe: axe?.scene || null, clips, h }; })); }

/* the clay bone club (held items in this game are built from clay shapes, like the bone sword in character.js) */
function boneClub(){ const g = new THREE.Group(), bone = clay('#F2E6CF', { roughness: .6 }), band = clay('#8A5A2E', { roughness: .7 });
  const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .5, 6, 12), bone); shaft.position.y = .32; g.add(shaft);
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.13, 14, 10), bone); k.position.set(s * .09, .7, 0); g.add(k); }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .12, 12), band); grip.position.y = .1; g.add(grip);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }

/* one skeleton: a Group that stands on its feet at y = 0, about TUNING.night.skelHeight tall (x bigScale when big).
   userData: inner (scaled group), mixer, play(name, loop), ready (false until the model arrived) */
export function makeSkeleton({ big = false } = {}){
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); const U = g.userData;
  Object.assign(U, { inner, ready: false, color: '#F2E6CF', night: [], body: [], eyes: [], pupils: [], play(){}, mixer: null });
  loadSkeleton().then(S => {
    const m = cloneRig(S.scene), k = (TUNING.night.skelHeight || 1.35) / S.h; m.scale.setScalar(k); inner.add(m);
    U.eyeMesh = []; m.traverse(o => { if (o.isMesh && /Eyes/.test(o.name)) U.eyeMesh.push(o); });
    const hand = m.getObjectByName('handslotr') || m.getObjectByName('handslot.r');   /* three.js drops the dot from bone names */
    if (hand){ const w = big && S.axe ? S.axe.clone(true) : boneClub(); m.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(), rel = hand.getWorldScale(a).x / m.getWorldScale(b).x;
      if (!(big && S.axe)) w.scale.setScalar(TUNING.night.clubLen / .78 / (rel * k)); else w.scale.setScalar(1 / rel); hand.add(w); }   /* sizes in the model's own units, whatever scale the hand bone carries */
    const mixer = new THREE.AnimationMixer(m), acts = {}; let cur = null;
    for (const [key, name] of Object.entries(SKEL_CLIPS)) if (S.clips[name]) acts[key] = mixer.clipAction(S.clips[name]);
    U.mixer = mixer; U.ready = true; U.has = key => !!acts[key];
    U.play = (key, loop = !ONCE.has(key), fade = .15) => { const a = acts[key]; if (!a || (a === cur && a.isRunning())) return a ? a.getClip().duration : 0;
      a.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = !loop; if (cur && cur !== a) a.crossFadeFrom(cur, fade, false); a.play(); cur = a; return a.getClip().duration; };
    U.play(U.want || 'idle');
  });
  return g; }
