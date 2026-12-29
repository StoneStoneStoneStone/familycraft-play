// KayKit animations on our own characters (owner 2026-11-27: "keep our characters, use only their skeleton and animation pack").
// A hidden KayKit Rig_Medium skeleton plays the clip; every frame each of our bones copies how far its KayKit bone has turned
// away from KayKit's rest pose. Our rest pose (arms down) differs from KayKit's (T-pose), so each of our bones is first turned
// to KayKit's rest direction (R0), then given KayKit's motion. Animations: assets/free/anim (KayKit Character Animations, CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { boot } from '../core/boot.js';

// our bone -> [KayKit bone, KayKit child used to measure its direction]
export const KAY_MAP = {
  hips: ['hips', 'spine'], chest: ['chest', 'head'], head: ['head', null],
  armL: ['upperarm.l', 'lowerarm.l'], foreL: ['lowerarm.l', 'wrist.l'],   // the fist follows the forearm (KayKit's wrist turn sent our fist off the arm)
  armR: ['upperarm.r', 'lowerarm.r'], foreR: ['lowerarm.r', 'wrist.r'],
  legL: ['upperleg.l', 'lowerleg.l'], shinL: ['lowerleg.l', 'foot.l'],
  legR: ['upperleg.r', 'lowerleg.r'], shinR: ['lowerleg.r', 'foot.r']
};
const OUR_CHILD = { hips: 'chest', chest: 'head', armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', legL: 'shinL', legR: 'shinR' };
const FILES = ['General', 'MovementBasic', 'Tools'];                 // stand, walk, run, jump, dig and chop: needed from the first second
const LATER = ['CombatMelee', 'Simulation', 'MovementAdvanced'];     // punch, sword, sit, wave, crouch: fetched once the island is playing (start-up speed, 2026-12-02)
const loader = new GLTFLoader(); let LIB = null;
// loads the KayKit skeleton and the first clips; resolves { rig, clips: {name: AnimationClip} }. The LATER clips join the same
// clips object when they arrive, and KayRetarget.play starts a clip it was asked for before it had arrived.
export function kayLibrary(base = new URL('../../assets/free/anim/', import.meta.url).href){
  const get = f => new Promise(res => loader.load(`${base}Rig_Medium_${f}.glb`, res, undefined, () => res(null)));
  return LIB || (LIB = Promise.all(FILES.map(get)).then(gls => {
    const ok = gls.filter(Boolean), clips = {}, add = gl => gl && gl.animations.forEach(c => { clips[c.name] = clips[c.name] || c; }); ok.forEach(add);
    boot.later().then(() => LATER.forEach(f => get(f).then(add)));
    /* our own charge-swing clips (tools/fc_charge_anim.py), made on the same skeleton: rotations only, plus the hips' height */
    for (const f of ['FC_Charge', 'FC_Chop', 'FC_ChopAxe', 'FC_Hoe', 'FC_Shovel', 'FC_Sickle', 'FC_Pick', 'FC_Lift'])   /* FC_Sickle / FC_Pick / FC_Lift (crop harvest 2026-12-16/17): the sickle sweep, the hand pull and the first-find hop; if a file fails the swing falls back to FC_Tap / Interact (character.js SWING_FALLBACK) and the lift to Cheering */   /* FC_Chop / FC_ChopAxe: the pickaxe and axe chop down onto the top front edge of the block (Blender keys, owner 2026-12-10) */
      loader.load(new URL(`../../assets/anim/${f}.glb`, import.meta.url).href, gl => gl.animations.forEach(c => { c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || /^hips\.position$/.test(t.name)); clips[c.name] = c; }), undefined, () => {});
    /* the fishing clips (Task 10, keyed in Blender on the same rig, rod held as the game holds it): FC_Cast, FC_FishWait (loop), FC_Reel, FC_HoldUp */
    loader.load(new URL('../../assets/anim/FC_Fish.glb', import.meta.url).href, gl => gl.animations.forEach(c => { c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || /^hips\.position$/.test(t.name)); clips[c.name] = c; }), undefined, e => console.warn('FC_Fish.glb did not load: the rod clips fall back to the idle pose', e));
    return { scene: ok[0].scene, clips }; })); }

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();
const rootQ = (o, root) => { const q = o.getWorldQuaternion(new THREE.Quaternion()), r = root.getWorldQuaternion(new THREE.Quaternion()); return r.invert().multiply(q); };
const rootP = (o, root) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));

export class KayRetarget {
  // model: our character group from loadCharacter (userData.bones = { name: { b: Bone } }); lib: kayLibrary() result
  constructor(model, lib, { swapSides = false } = {}){
    this.model = model; this.kay = lib.scene.clone(true); this.clips = lib.clips; this.mixer = new THREE.AnimationMixer(this.kay); this.cur = null;
    const K = {}; this.kay.traverse(o => { if (o.isBone) K[o.name] = K[o.name.replace(/[^a-z0-9_]/gi, '')] = o; }); this.K = K;   // three.js drops the dots: 'upperarm.r' loads as 'upperarmr'
    const B = model.userData.bones, side = n => (swapSides ? n.replace(/\.l$/, '.X').replace(/\.r$/, '.l').replace(/\.X$/, '.r') : n).replace(/\./g, '');
    this.kay.updateMatrixWorld(true); model.updateMatrixWorld(true);
    this.list = [];
    for (const [ours, [kn, kc]] of Object.entries(KAY_MAP)){ const ob = B[ours] && B[ours].b, kb = K[side(kn)]; if (!ob || !kb) continue;
      const kRest = rootQ(kb, this.kay), oRest = rootQ(ob, model);
      // R0 turns our bone's rest direction onto KayKit's rest direction (both measured in their own model space)
      let R0 = new THREE.Quaternion();
      const oc = OUR_CHILD[ours] && B[OUR_CHILD[ours]] && B[OUR_CHILD[ours]].b, kcb = kc && K[side(kc)];
      if (oc && kcb){ const od = rootP(oc, model).sub(rootP(ob, model)).normalize(), kd = rootP(kcb, this.kay).sub(rootP(kb, this.kay)).normalize(); R0.setFromUnitVectors(od, kd); }
      this.list.push({ ob, kb, kRestInv: kRest.clone().invert(), base: R0.multiply(oRest) }); }
    // hips height: KayKit's hip bounce and sit drop, scaled to our hip height
    const kh = K.hips, oh = B.hips && B.hips.b; if (kh && oh){ this.hip = { ob: oh, kRest: rootP(kh, this.kay), oRest: oh.position.clone(), k: rootP(oh, model).y / Math.max(.01, rootP(kh, this.kay).y) }; }
  }
  play(name, { loop = true, fade = .2, speed = 1 } = {}){ const c = this.clips[name]; if (!c){ this.want = [name, { loop, fade, speed }, performance.now()]; return null; } this.want = null; if (this.cur && this.cur.getClip() === c) return this.cur;
    const a = this.mixer.clipAction(c); a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = speed;
    if (this.cur) a.crossFadeFrom(this.cur, fade, false); a.play(); this.cur = a; return a; }
  update(dt){ const W = this.want; if (W && !W[1].loop && performance.now() - W[2] > 1000) this.want = null;   /* a one-shot that arrives late is skipped */
    else if (W && this.clips[W[0]]) this.play(W[0], W[1]);   /* a LATER clip has just arrived */
    this.mixer.update(dt); this.applyPose(); }
  /* one tool swing (Codex design 2026-12-05): the swing's own clock picks the clip time. A new swing id or clip starts the clip from
     the top (never a crossfade from itself, so a shovel wind-up -> scoop or two taps in a row both restart); the pose of the moment
     before is kept and blended out over the entry (w 0 -> 1), so nothing snaps. Returns false while the clip has not arrived. */
  sampleSwing(id, name, sec, w = 1){ const c = this.clips[name]; if (!c) return false;
    if (this.swId !== id || this.swClip !== c){ this.want = null; this.mixer.stopAllAction(); const a = this.mixer.clipAction(c); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
      a.enabled = true; a.setEffectiveWeight(1); a.play(); this.cur = a; this.swId = id; this.swClip = c; this.snap = this.list.map(e => e.ob.quaternion.clone()); this.snapHip = this.hip && this.hip.ob.position.clone(); }
    const a = this.cur; a.timeScale = 0; a.paused = false; a.time = Math.max(0, Math.min(c.duration, sec)); this.mixer.update(0); this.applyPose();
    if (w < 1 && this.snap){ const k = Math.max(0, w); this.list.forEach((e, i) => { e.ob.quaternion.copy(this.snap[i].clone().slerp(e.ob.quaternion, k)); });
      if (this.snapHip) this.hip.ob.position.lerpVectors(this.snapHip, this.hip.ob.position.clone(), k); this.model.updateMatrixWorld(true); }
    return true; }
  endSwing(){ this.swId = null; this.swClip = null; this.snap = null; }
  applyPose(){ this.kay.updateMatrixWorld(true); const M = this.model;
    for (const e of this.list){   // parents come first in KAY_MAP order, so each parent is already posed
      const now = rootQ(e.kb, this.kay), target = now.multiply(e.kRestInv).multiply(e.base);    // our rest, turned onto KayKit's rest, then given its motion
      const par = e.ob.parent, pq = rootQ(par, M); e.ob.quaternion.copy(pq.invert().multiply(target)); e.ob.updateMatrixWorld(true); }
    if (this.hip){ const H = this.hip, d = rootP(this.K.hips, this.kay).sub(H.kRest).multiplyScalar(H.k), par = H.ob.parent;
      _m.copy(par.matrixWorld).invert();
      const a = M.localToWorld(new THREE.Vector3(0, 0, 0)), b = M.localToWorld(d.clone()); a.applyMatrix4(_m); b.applyMatrix4(_m);
      H.ob.position.copy(H.oRest).add(b.sub(a)); H.ob.updateMatrixWorld(true); } }
}
