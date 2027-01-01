// The pet dog (spec docs/superpowers/specs/2026-12-17-pet-dog.md, owner picks Q1-Q8 = A): a cube dog with a bedroll that follows its owner on
// the home island, sits and plays idle moves when the owner stops, and carries items in its own slots (engine/ui/pet-bag.js).
// Rules live in pet-logic.js. The model is models/pet-dog.glb (tools/pet/README.md): rigid parts, clips idle walk run eat sit nap shake hop stick roll.
// Monsters ignore it, it cannot be hurt and it never blocks a player. It does not go into water: it waits on the bank and comes back beside you on land.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { boot } from '../core/boot.js';
import { TUNING } from '../data/tuning.js';
import { topAt } from '../rooms/island-layout.js';
import { followSpot, nextMode, pickIdle, normalize, slotCount, pat } from './pet-logic.js';

const FILE = new URL('../../models/pet-dog.glb', import.meta.url).href;
const ONLY_IN = { stick: /^(stick|twig)/, eat: /^bisc/, nap: /^(lid|shut)/ };   // parts shown only while that move plays
const ONCE = new Set(['shake', 'hop', 'roll', 'eat']);                           // moves that play through once; sit, nap and stick hold
const PACK = /^(bag|flap|roll|rstrap|rdown|swirl|buckle)/;   // the bedroll: the lost puppy has none until it joins
const HOLD = { nap: 9, stick: 2.6 };                                             // seconds a held idle move lasts before the dog sits again
let SRC = null;
const load = () => SRC || (SRC = boot.later().then(() => new Promise((res, rej) => new GLTFLoader().load(FILE, res, undefined, rej))));

export class Pet {
  constructor(game, room, saved){
    this.g = game; this.room = room; this.data = normalize(saved);
    this.m = new THREE.Group(); this.m.visible = false; game.scene.add(this.m);
    this.p = new THREE.Vector3(); this.face = 0; this.ready = false;
    this.moving = false; this.still = 0; this.stuck = 0; this.idleT = 0; this.hold = 0; this.clip = ''; this.lastIdle = null;
    load().then(gl => this.setup(gl)).catch(() => {});
  }
  setup(gl){
    const T = TUNING.pet, m = gl.scene.clone(true), box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), k = T.size / size.y;
    m.scale.setScalar(k); m.position.set(-(box.min.x + size.x / 2) * k, -box.min.y * k, -(box.min.z + size.z / 2) * k);
    this.parts = []; m.traverse(o => { if (o.isMesh){ o.castShadow = true; } for (const key in ONLY_IN) if (ONLY_IN[key].test(o.name)){ this.parts.push([key, o]); o.visible = false; } });
    this.pack = []; m.traverse(o => { if (PACK.test(o.name)) this.pack.push(o); }); this.wear();
    this.tail = m.getObjectByName('tail'); this.tail0 = this.tail ? this.tail.rotation.y : 0;
    this.mixer = new THREE.AnimationMixer(m); this.clips = Object.fromEntries(gl.animations.map(c => [c.name, c]));
    this.mixer.addEventListener('finished', () => { this.clip = ''; this.play('sit'); });
    this.m.add(m); if (this.data.owned) this.place(); else this.wait(); this.play(this.data.owned ? 'idle' : 'sit', false); this.m.visible = true; this.ready = true;
  }
  /* cell helpers: the ground the player walks on (their own builds count), never in water */
  cell(x, z){ const W = this.g.world; return [Math.round(x + W.H0), Math.round(z + W.H0)]; }
  /* the floor at a cell nearest a height: the first solid block at or below yRef + 1 with a clear block above it (so never a tree top or a roof);
     null when there is none, or when it is in water (over water only something built above it counts: the pier, a bridge, a player's blocks) */
  floor(cx, cz, yRef){ const W = this.g.world; if (!W.inside(cx, 1, cz)) return null;
    for (let y = Math.min(W.H - 2, Math.floor(yRef) + 1); y >= 0; y--) if (W.solid(cx, y, cz) && !W.solid(cx, y + 1, cz)){
      if (this.room.isWater?.(cx, cz) && y + 1 <= (this.room.waterHeight?.(cx, cz) ?? 0) + .9) return null; return y + 1; }
    return null; }
  /* the island's own ground at a cell (never a tree top), as a height to look for floor from */
  ground(cx, cz){ return Math.max(topAt(cx, cz), 1); }
  /* not yours yet (pet-quest.js): the puppy waits on the floor nearest its quest cell */
  wait(){
    const T = TUNING.pet, W = this.g.world, qx = Math.round(T.questX), qz = Math.round(T.questZ); let best = null, bd = 1e9;
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++){ const cx = qx + dx, cz = qz + dz, f = this.floor(cx, cz, this.ground(cx, cz)); if (f == null || f !== this.ground(cx, cz)) continue; const d = Math.hypot(dx, dz); if (d < bd){ bd = d; best = [cx, cz, f]; } }
    if (!best) best = [qx, qz, this.ground(qx, qz)];
    this.lostAt = [best[0], best[1]]; this.p.set(W.wx(best[0]), best[2], W.wx(best[1])); this.face = Math.PI; this.sync();
  }
  /* a little shake when greeted; fed: it eats, then it is yours */
  wear(){ for (const o of this.pack || []) o.visible = !!this.data.owned; }
  nudge(){ this.clip = ''; this.play('shake'); }
  join(){ this.data.owned = true; this.wear(); this.clip = ''; this.play('eat'); this.act && this.act.setLoop(THREE.LoopRepeat, 4); this.still = 0;   /* four bites, then the mixer's finished event sits it down */ this.idleT = 0; this.hold = 0; this.moving = false; }
  /* put the dog on a good cell beside the player (ring search outwards from its follow spot) */
  place(){
    const P = this.g.player, B = P.body, s = followSpot({ x: B.x, z: B.z, face: P.face }, TUNING.pet.followDist), [sx, sz] = this.cell(s.x, s.z), [px, pz] = this.cell(B.x, B.z), W = this.g.world;
    let best = null, bd = 1e9;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++){ const cx = px + dx, cz = pz + dz; if (!dx && !dz) continue; const f = this.floor(cx, cz, B.y + .5); if (f == null || Math.abs(f - B.y) > 1.6) continue;
      const d = Math.hypot(cx - sx, cz - sz); if (d < bd){ bd = d; best = [cx, cz, f]; } }
    if (!best) return false;
    this.p.set(W.wx(best[0]), best[2], W.wx(best[1])); this.stuck = 0; this.moving = false; this.sync(); return true;
  }
  sync(){ this.m.position.copy(this.p); this.m.rotation.y = this.face; }
  play(name, once = ONCE.has(name)){
    if (!this.mixer || !this.clips[name] || this.clip === name) return;
    const a = this.mixer.clipAction(this.clips[name]); a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
    if (this.act && this.act !== a) a.crossFadeFrom(this.act, .18, false); a.play(); this.act = a; this.clip = name;
    for (const [key, o] of this.parts) o.visible = key === name;
  }
  near(range){ const B = this.g.player.body; return this.ready && Math.hypot(B.x - this.p.x, B.z - this.p.z) < range && Math.abs(B.y - this.p.y) < 2.5; }
  slots(){ return slotCount(this.data.hearts, TUNING.pet); }
  /* a pat: one heart a day, and a happy hop either way */
  pat(){ const got = pat(this.data, this.g.day.d); this.still = 0; this.hold = 0; this.clip === 'hop' ? 0 : this.play('hop'); this.idleT = 0; if (got) this.g.saveSoon(); return got; }
  save(){ return { slots: this.data.slots.map(s => s && { ...s }), hearts: this.data.hearts, patDay: this.data.patDay, owned: !!this.data.owned }; }
  dispose(){ this.g.scene.remove(this.m); }
  update(dt, t){
    if (!this.ready) return; const T = TUNING.pet, P = this.g.player, B = P.body, W = this.g.world;
    this.m.visible = !!T.show; if (!T.show) return;
    if (!this.data.owned){   /* the lost puppy: sits at its spot and turns to whoever comes near */
      if (Math.hypot(B.x - this.p.x, B.z - this.p.z) < 7){ const want = Math.atan2(B.x - this.p.x, B.z - this.p.z); let df = want - this.face; df = Math.atan2(Math.sin(df), Math.cos(df)); this.face += df * Math.min(1, dt * 5); }
      this.mixer.update(dt); if (this.tail) this.tail.rotation.y = this.tail0 + Math.sin(t * 5) * T.wagDeg * .5 * Math.PI / 180; this.sync(); return; }
    const spot = followSpot({ x: B.x, z: B.z, face: P.face }, T.followDist), dp = Math.hypot(B.x - this.p.x, B.z - this.p.z);
    if (!this.moving && dp > T.followDist + 1.1) this.moving = true;
    let dx = spot.x - this.p.x, dz = spot.z - this.p.z, d = Math.hypot(dx, dz);
    if (this.moving && d < .35) this.moving = false;
    const [pcx, pcz] = this.cell(B.x, B.z), ownerDry = this.floor(pcx, pcz, B.y + .5) != null;
    let mode = nextMode({ dist: this.moving ? Math.max(d, dp > T.teleportDist ? dp : 0) : 0, still: this.still, stuck: this.stuck }, T);
    if (mode === 'teleport'){ if (ownerDry && this.place()){ this.play('hop'); this.still = 0; } else { this.stuck = 0; this.moving = false; } mode = 'wait'; }
    if (mode === 'follow' || mode === 'run'){
      const sp = (mode === 'run' ? T.runSpeed : T.walkSpeed) * dt, ux = dx / d, uz = dz / d, [cx, cz] = this.cell(this.p.x, this.p.z), y0 = this.p.y;
      const tryStep = (sx, sz) => { const nx = this.p.x + sx, nz = this.p.z + sz, [ax, az] = this.cell(nx, nz); if (ax !== cx || az !== cz){ const f = this.floor(ax, az, y0 + 1); if (f == null || Math.abs(f - y0) > 1.3) return false; } this.p.x = nx; this.p.z = nz; return true; };
      const moved = tryStep(ux * sp, uz * sp) || tryStep(Math.sign(ux) * sp, 0) && Math.abs(ux) > .2 || tryStep(0, Math.sign(uz) * sp) && Math.abs(uz) > .2;
      this.stuck = moved ? Math.max(0, this.stuck - dt * 2) : this.stuck + dt; if (!ownerDry) this.stuck = Math.min(this.stuck, T.stuckSec * .5);   /* owner swimming or sailing: wait on the bank, no teleport */
      if (moved){ const want = Math.atan2(ux, uz); let df = want - this.face; df = Math.atan2(Math.sin(df), Math.cos(df)); this.face += df * Math.min(1, dt * 10); }
      this.play(moved ? (mode === 'run' ? 'run' : 'walk') : 'idle', false); this.still = 0; this.hold = 0; this.idleT = 0;
    } else {
      this.still += dt; this.stuck = 0;
      const busy = ONCE.has(this.clip) && this.act && this.act.isRunning();
      if (!busy){
        const want = Math.atan2(B.x - this.p.x, B.z - this.p.z); let df = want - this.face; df = Math.atan2(Math.sin(df), Math.cos(df)); if (this.clip !== 'nap') this.face += df * Math.min(1, dt * 5);
        if (mode === 'wait'){ if (this.clip === 'walk' || this.clip === 'run' || !this.clip) this.play('idle', false); }
        else {
          if (this.hold > 0 && (this.hold -= dt) <= 0) this.play('sit', false);
          if (!['sit', 'nap', 'stick'].includes(this.clip)) this.play('sit', false);
          if ((this.idleT += dt) >= T.idleEvery && this.hold <= 0){ this.idleT = 0; const n = pickIdle(Math.random(), this.lastIdle); this.lastIdle = n; if (n !== 'sit'){ this.play(n); this.hold = HOLD[n] || 0; } }
        }
      }
    }
    const [cx, cz] = this.cell(this.p.x, this.p.z), gy = this.floor(cx, cz, this.p.y + 1); if (gy != null) this.p.y += (gy - this.p.y) * Math.min(1, dt * 12);
    this.mixer.update(dt);
    if (this.tail) this.tail.rotation.y = this.tail0 + Math.sin(t * (this.moving ? 14 : this.clip === 'nap' ? 2 : 9)) * T.wagDeg * Math.PI / 180;
    this.sync();
  }
}
