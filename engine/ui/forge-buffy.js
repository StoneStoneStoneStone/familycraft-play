// Uncle Buffy on the forge stage, Option 2 over-the-shoulder (familycraft-home/upgrade-system/stage-ad/STAGE-AD.md, owner pick 2026-12-10).
// Replacement animation like stop-motion: one sculpted model per pose (models/buffy/*.glb, local Hunyuan3D + paint3d),
// swapped on the beat, with squash, lift and turn on top. Big hammer swings can't come from one skinned sculpt (the sleeve tears).
// Timings live in TUNING.upgrade.stage.buffy (and admin.html).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../data/tuning.js';

export const POSES = ['ready', 'raise', 'strike', 'proud', 'miss'];
const B = () => TUNING.upgrade.stage.buffy;
const loader = new GLTFLoader(), SRC = {};
let loading = null;
function loadAll(){
  if (loading) return loading;
  loading = Promise.all(POSES.map(p => new Promise(res => loader.load(new URL(`../../models/buffy/${p}.glb`, import.meta.url).href,
    g => { g.scene.traverse(o => { if (o.isMesh){ o.castShadow = true; const m = o.material; if (m){ m.roughness = 1; m.metalness = 0; } } }); SRC[p] = g.scene; res(); },
    undefined, () => res()))));
  return loading;
}
let anvilP = null;   // the 3D anvil on its stump (models/forge/anvil.glb: GPT drawing -> local Hunyuan3D + paint3d, owner pick 2026-12-18)
function loadAnvil(){ return anvilP || (anvilP = new Promise(res => loader.load(new URL('../../models/forge/anvil.glb', import.meta.url).href,
  g => { g.scene.traverse(o => { if (o.isMesh){ o.castShadow = o.receiveShadow = true; const m = o.material; if (m){ m.roughness = 1; m.metalness = 0; } } }); res(g.scene); }, undefined, () => res(null)))); }
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export class StageBuffy {
  constructor(canvas){
    this.cv = canvas; this.on = false; this.pose = 'ready'; this.fx = null;
    const R = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); R.setClearColor(0, 0);
    R.outputColorSpace = THREE.SRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const S = this.scene = new THREE.Scene();
    S.add(new THREE.HemisphereLight('#fff0d8', '#7a4a2a', 1.25));
    const key = new THREE.DirectionalLight('#ffc27a', 2.6); key.position.set(3.2, 3.6, 2.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -2; key.shadow.camera.right = key.shadow.camera.top = 2; key.shadow.radius = 6; key.shadow.bias = -.0006; S.add(key);
    const rim = new THREE.DirectionalLight('#ff9a4a', 1.1); rim.position.set(2.5, 1.5, -2.5); S.add(rim);   // the hearth behind him
    const fill = new THREE.DirectionalLight('#ffe8cc', .7); fill.position.set(-2, 1.2, 3); S.add(fill);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32), new THREE.ShadowMaterial({ opacity: .32 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    this.cam = new THREE.PerspectiveCamera(24, 1, .1, 50);
    this.rig = new THREE.Group(); S.add(this.rig);           // turn + squash pivot at the feet
    this.models = {};
    this.anvil = new THREE.Group(); S.add(this.anvil); this.anvilTop = 0;
    loadAnvil().then(a => { if (!a) return; const m = a.clone(true); const k = (B().anvil || {}).bright || 1;
      m.traverse(o => { if (o.isMesh && o.material){ o.material = o.material.clone(); o.material.color.setScalar(k); } });   // lift the dark iron off Buffy's dark fur
      const bb = new THREE.Box3().setFromObject(m); this.anvilTop = bb.max.y; this.anvil.add(m); /* measured before parenting: unscaled top */ this.placeAnvil(); this.frame(performance.now()); this.onAnvil && this.onAnvil(); });
    loadAll().then(() => { for (const p of POSES) if (SRC[p]){ const m = SRC[p].clone(true); m.visible = p === this.pose; this.models[p] = m; this.rig.add(m); } this.frame(performance.now()); });
  }
  fit(){ const w = this.cv.clientWidth || 1, h = this.cv.clientHeight || 1; this._w = w; this._h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); this.r.setSize(w, h, false);
    const c = B(); this.cam.aspect = w / h; this.cam.position.set(c.camX, c.camY, c.camZ); this.cam.lookAt(c.lookX, c.lookY, 0); this.cam.updateProjectionMatrix(); this.placeAnvil && this.anvil && this.placeAnvil(); }
  placeAnvil(){ const a = B().anvil || {}; this.anvil.position.set(a.x || 0, 0, a.z || .55); this.anvil.scale.set(a.scale || 1, a.scaleY || a.scale || 1, a.scale || 1); this.anvil.rotation.y = (a.yawDeg || 0) * Math.PI / 180; }
  // where the anvil's top centre lands on the canvas (CSS px), so the 2D workpiece can lie on it
  anvilTopPx(){ const a = B().anvil || {}; const v = new THREE.Vector3(a.x || 0, this.anvilTop * (a.scaleY || a.scale || 1), (a.z || .55) + (a.topZ || 0)); v.project(this.cam);
    return { x: (v.x + 1) / 2 * (this.cv.clientWidth || 1), y: (1 - v.y) / 2 * (this.cv.clientHeight || 1), ok: this.anvilTop > 0 }; }
  show(p){ this.pose = p; for (const k in this.models) this.models[k].visible = k === p; }
  // one tap: wind up on `raise` (higher and more turned each beat), swap to `strike` at contact, hold, then back to ready
  strike(beat, onContact){
    const c = B(), k = Math.min(2, beat - 1), t0 = performance.now();
    this.fx = { kind: 'strike', t0, k, contact: t0 + c.windupMs[k], stop: c.hitStopMs[k], back: t0 + c.windupMs[k] + c.hitStopMs[k] + c.recoverMs, hit: false, onContact };
    this.show('raise');
  }
  win(){ this.fx = { kind: 'win', t0: performance.now() }; this.show('proud'); }
  miss(){ this.fx = { kind: 'miss', t0: performance.now() }; this.show('miss'); }
  idle(){ this.fx = null; this.show('ready'); }
  start(){ if (this.on) return; this.on = true; this.fit(); const loop = now => { if (!this.on) return; this.frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop(){ this.on = false; }
  frame(now){
    { const w = this.cv.clientWidth, h = this.cv.clientHeight; if (w && h && (w !== this._w || h !== this._h)){ this.fit(); this.onFit && this.onFit(); } }   // canvas sized after start() (stage hidden on the first fit): refit, or the scene stretches
    const c = B(), f = this.fx, rig = this.rig; let turn = c.turnDeg + ((c.poseYaw || {})[this.pose] || 0), lift = 0, sx = 1, sy = 1 + Math.sin(now / 520) * .008, nod = 0;
    if (f && f.kind === 'strike'){
      if (now < f.contact){ const t = ease((now - f.t0) / (f.contact - f.t0)); turn += c.twistDeg[f.k] * t; lift = c.liftPx[f.k] * t / 1000; sy *= 1 + .02 * t; }
      else {
        if (!f.hit){ f.hit = true; this.show('strike'); f.onContact && f.onContact(); }
        const t = (now - f.contact) / (f.stop + c.recoverMs), sq = c.squash[f.k] * Math.max(0, 1 - t * 1.6);
        sy *= 1 - sq; sx *= 1 + sq * .6; turn += c.twistDeg[f.k] * Math.max(0, 1 - t * 2);
        if (now > f.back){ this.fx = null; this.show('ready'); }
      }
    } else if (f && f.kind === 'win'){ const t = (now - f.t0) / c.nodMs; if (t < 1) nod = Math.sin(t * Math.PI) * c.nodDeg; lift = t < .5 ? Math.sin(t * 2 * Math.PI) * .02 : 0; }
    else if (f && f.kind === 'miss'){ const t = Math.min(1, (now - f.t0) / c.nodMs); sy *= 1 - .015 * ease(t); }
    const po = (c.poseOff || {})[this.pose] || [0, 0, 0];   // [lift, forward, lean deg]: the strike sculpt hits the floor, so it is raised and leaned onto the anvil top
    lift += po[0]; rig.rotation.set((nod + po[2]) * Math.PI / 180, turn * Math.PI / 180, 0); const ps = c.scale * ((c.poseScale || {})[this.pose] || 1); rig.scale.set(ps * sx, ps * sy, ps * sx); rig.position.set(0, lift, po[1]);
    this.r.render(this.scene, this.cam);
  }
}
