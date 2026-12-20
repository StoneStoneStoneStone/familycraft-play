// Fishing (owner 2026-12-09): the loop at the island's 5 fishing spots, driven by the home room like FoxQuest / BeaverQuest.
// idle -> cast (bobber flies castTravel s) -> wait (rollWait: 1-3 false nibbles, a tap scares the fish, bait kept)
// -> bite (big ring + plop + the main button pulses, open for tapWindow s) -> catch (bag, book, then the catch reveal) or miss (splash).
// Every real bite costs the rod one use and the bait one piece; leaving the spot, switching item or opening a panel reels in for free.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { ITEMS } from '../items/items.js';
import { i18n } from '../core/i18n.js';
import { SEA } from '../physics/body.js';
import { ROD_POWER, FISH, JUNK, tapWindow, pickCatch, rollSize, rollWait, shadowSize, hourAfter, junkWindow, junkEligible, countBite } from './fishing-rules.js';
import { FishShadows } from './fish-shadows.js';
import { bobber, fishModel, baitModel, hookModel } from './fishing-look.js';
import { FishBook } from '../ui/fishbook.js';
import { CatchReveal } from '../ui/catch-reveal.js';
import { angDiff } from '../core/core.js';
import { ReelBar, reelSpec } from '../ui/reel-bar.js';
import { BaitRow, baitInUse } from '../ui/bait-row.js';

/* the player's rod clips (assets/anim/FC_Fish.glb, keyed in Blender at 24 fps, Task 10): seconds each one-shot runs, and when in the cast the
   rod whips forward and lets the bobber go (frame 5 of FC_Cast); until then the bobber rides on the rod tip */
const LINE_R = .016;   // fishing line radius in blocks: reads as a thin bright thread at 844x390
const CLIP_SEC = { cast: 14 / 24, reel: 12 / 24, holdup: 22 / 24 }, CAST_RELEASE = 5 / 24, _tip = new THREE.Vector3(), _end = new THREE.Vector3();
// the bait on the hook is the child's pick from the bait row (ui/bait-row.js, owner pick B 2026-12-20); before, the dearest bait in the bag went on by itself
const HANG = .5, RIG_DROP = .2;   // the float hangs this far below the rod tip while the line is up; the hook this far below the float
/* the hook and the bait on it (owner 2026-12-10, design/fishing/ad/bait-in-game.md): a bare hook when there is no bait; the bait is hung by its middle
   (the glow lure by its front eyelet). setRigBait swaps the bait shown, one cached model per kind. */
function makeRig(){ const g = new THREE.Group(); g.name = 'hook rig'; const hook = hookModel(); g.add(hook);
  const leader = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, RIG_DROP, 5), new THREE.MeshBasicMaterial({ color: '#fffaf0' })); leader.name = 'hook leader'; leader.position.y = RIG_DROP / 2; g.add(leader);   /* the short line from the float down to the hook */ g.userData.baits = {}; g.userData.kind = 'none'; g.userData.keep = true; return g; }   /* keep: the float's model swap leaves it in place */
function setRigBait(rig, kind){
  if (rig.userData.kind === kind) return; rig.userData.kind = kind; const B = rig.userData.baits;
  for (const k in B) B[k].visible = k === kind;
  if (kind !== 'none' && !B[kind]){ const m = B[kind] = baitModel(kind); m.name = 'rig bait ' + kind;
    if (kind === 'glow'){ m.rotation.z = -Math.PI / 2; m.position.set(0, -.13, 0); } else { m.rotation.z = kind === 'worm' ? .25 : -.2; m.position.set(.03, -.13, 0); }
    rig.add(m); }
}
const WORDS = {
  th: { fish_far: 'เดินไปที่เสาตกปลาก่อนนะ', fish_scared: 'เร็วไปนิด ปลาตกใจหนีไปแล้ว ลองใหม่นะ', fish_miss: 'ช้าไปนิด ปลาว่ายหนีไปแล้ว', fish_full: 'กระเป๋าเต็ม ปล่อยปลากลับน้ำไปแล้ว', fish_bite: 'กดเลย!' },
  en: { fish_far: 'Walk to a fishing post first', fish_scared: 'Too early, the fish got scared. Try again', fish_miss: 'Too late, it swam away', fish_full: 'Bag full, so it swam free', fish_bite: 'Now!' },
};

export class Fishing {
  constructor(game, saved, pads){
    this.g = game; i18n.add(WORDS);   /* pads (LAYOUT.catPads) is accepted for the interface; the spots come from game.room.fishSpots */
    Object.assign(this, Fishing.readSave(saved));
    this.state = 'idle'; this.t = 0; this.debugRnd = null; this.debugJunk = null; this.manual = false;   /* tests: debugRnd replaces Math.random, manual stops real time so only step()/skip() move the loop */
    this.bob = bobber(); this.bob.visible = false; game.scene.add(this.bob);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.RingGeometry(.42, .5, 40); geo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(geo, ringMat); this.ring.visible = false; this.ring.name = 'fishing ring'; game.scene.add(this.ring);
    /* the aim marker (owner 2026-12-16, aim A): a gold ring on the water where the float will land, a second ripple when the cast reaches far */
    this.reel = new ReelBar(); this.baitRow = new BaitRow(game);   /* the reel bar (owner pick A): tap while the peg is in the green gate */
    this.aimMark = new THREE.Group(); this.aimMark.name = 'aim ring'; this.aimMark.visible = false; game.scene.add(this.aimMark);
    /* GPT's glow rings (design/fishing/redesign-2026-12-16/ui/parts): drawn as screen ellipses, laid on a square they read as round rings on the water; tinted gold so they don't go pale over the teal */
    const ringTex = f => { const t = new THREE.TextureLoader().load(new URL('../../img/fx/' + f, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; return t; },
      aimMat = f => new THREE.MeshBasicMaterial({ map: ringTex(f), color: '#ffd166', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), sq = new THREE.PlaneGeometry(1.25, 1.25);
    this.aimIn = new THREE.Mesh(sq, aimMat('fish-aim-near.png')); this.aimIn.rotation.x = -Math.PI / 2; this.aimMark.add(this.aimIn);
    this.aimFar = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), aimMat('fish-aim-far.png')); this.aimFar.rotation.x = -Math.PI / 2; this.aimMark.add(this.aimFar);
    this.aimIn.renderOrder = this.aimFar.renderOrder = 20;   /* drawn after the see-through water, so the creek and pond never wash it out */
    /* the line is a thin 5-sided tube stretched each frame from the rod tip to the bobber (a GL line is 1 px and vanished on phones, Task 10 fix) */
    const lg = new THREE.CylinderGeometry(LINE_R, LINE_R, 1, 5, 1, true); lg.translate(0, .5, 0); lg.rotateX(Math.PI / 2);
    this.line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: '#fffaf0' })); this.line.name = 'fishing line';
    this.line.visible = false; this.line.frustumCulled = false; game.scene.add(this.line);
    /* the rig: hook + bait under the flying float (cast), and a float hanging from the rod tip while a rod is held and the line is up (idle) */
    this.castRig = makeRig(); this.castRig.position.y = -RIG_DROP; this.bob.add(this.castRig);
    this.hang = bobber(); this.hang.name = 'hanging float'; this.hangRig = makeRig(); this.hangRig.position.y = -RIG_DROP; this.hang.add(this.hangRig); this.hang.visible = false; game.scene.add(this.hang);
    this.hangLine = new THREE.Mesh(lg, this.line.material); this.hangLine.name = 'hanging line'; this.hangLine.visible = false; this.hangLine.frustumCulled = false; game.scene.add(this.hangLine);
    this.pops = []; this.remotes = new Map(); this.lastCatch = new Map();   /* other players' bobbers, keyed by their net id (Task 7) */
    this.bookUI = new FishBook(game, this);   /* the 4x3 fish book (opened from the bag panel); it counts as an open panel */
    this.shadows = new FishShadows(game, this);   /* idle fish shadows at every stop, and the one that swims to your bobber (fish-shadows.js) */
    this.reveal = new CatchReveal(game);   /* the full-screen catch reveal (design A Spotlight) and friends' catch bubbles (catch-reveal.js) */
  }
  /* the player's fishing save: the fish book, the free rod flag, the odd finds landed (by id, the book's Odd finds page) and the bite counters
     (real bites so far + animal bites since the last odd-find bite, junk.md bite rules, per player across sessions). Old saves have no odd/bites: empty + zero */
  static readSave(saved){ const s = saved || {};
    return { bookData: { ...(s.book || {}) }, freeRod: !!s.freeRod, oddData: { ...(s.odd || {}) }, stats: { bites: Math.max(0, Math.floor(+s.bites || 0)), since: s.since != null && Number.isFinite(+s.since) ? +s.since : null } }; }
  rnd(){ return (this.debugRnd || Math.random)(); }
  /* the odd-find roll: its own stream so tests that pin debugRnd keep their animals (debugJunk: a number or a function; with only debugRnd set, never junk) */
  jrnd(){ const d = this.debugJunk; return typeof d === 'number' ? d : d ? d() : this.debugRnd ? 1 : Math.random(); }
  oddBook(){ return { ...this.oddData }; }
  book(){ return { ...this.bookData }; }
  save(){ return { book: this.book(), freeRod: this.freeRod, odd: this.oddBook(), bites: this.stats.bites, since: this.stats.since }; }
  giveFreeRod(){ if (this.freeRod) return false; if (!this.g.inv.add('rod_wood', 1)) return false; this.freeRod = true; this.g.saveSoon(); return true; }   /* the Fishy Cat's first wood rod, once per player (Task 6) */
  say(key, ms = 2600, vars){ this.g.hud.say(this.g.t(key, vars), ms); }

  /* the spot the player stands at (within castRange of its stand cell, as home.js measured the cast cell), or null */
  spotHere(){
    const g = this.g, W = g.world, P = g.player.body, px = P.x + W.H0, pz = P.z + W.H0, R = TUNING.fishing.castRange;
    let best = null;
    for (const s of g.room.fishSpots || []){ const half = s.half ?? (s.i === 0 ? 0 : 1), d = Math.hypot(Math.max(Math.abs(px - s.stand[0]) - half, 0), Math.max(Math.abs(pz - s.stand[1]) - half, 0));
      if (d <= R && (!best || d < best.d)) best = { s, d }; }
    return best && best.s;
  }
  rodSlot(){ const I = this.g.inv, s = I.slots[I.sel], it = s && ITEMS[s.id]; return it && it.kind === 'rod' ? s : null; }
  panelOpen(){ const g = this.g; return !!(g.talking || (g.npcs && g.npcs.talking) || document.querySelector('#set.on, #craftP.on, #bagP.on, #fishBookP.on, #kradokP.on, #catchReveal.on')); }
  waterY(x, z){ const h = this.g.room.waterHeight && this.g.room.waterHeight(x, z); return h ?? SEA; }   /* the Sea Pier casts to z=96, outside the grid: sea level there */

  /* the main button with a rod: true when fishing handled the press */
  press(){
    const g = this.g, rod = this.rodSlot(); if (!rod) return false;
    if (this.reveal.active) return true;   /* a catch reveal is open (or queued): no recasting until the child continues */
    if (this.state !== 'idle' && (g.inv.sel !== this.slot || rod.id !== this.rodId)){ this.reelIn(); return true; }   /* a different rod than the one that cast (switched this frame): reel in, no cost */
    if (this.state === 'aim') return this.release();   /* a key or a click has no lift: its second press casts */
    if (this.state === 'cast') return true;
    if (this.state === 'wait'){ this.reelIn(); this.say('fish_scared'); g.sound.play('water'); return true; }   /* a nibble or an early tap: the fish is scared, bait and rod untouched */
    if (this.state === 'bite'){ const r = this.reel.tap(() => this.rnd()); if (r === 'hit') this.resolve(true); else if (r === 'miss') this.resolve(false); else if (r === 'next') g.sound.play('pop'); return true; }
    const spot = this.spotHere(); if (!spot || this.panelOpen()) return false;
    return this.startAim(spot, rod);
  }
  /* aim A (owner 2026-12-16): hold the rod button. The child turns to the water (the stick turns them while held, the feet stay put); a gold ring
     sweeps out from the near water to the far water and back; lifting the button casts exactly there. A quick tap lands on the nearest water. */
  startAim(spot, rod){
    const g = this.g; this.state = 'aim'; this.t = 0; this.spot = spot; this.slot = g.inv.sel; this.rodId = rod.id; this.aimHead = this.clampHead(g.player.face || 0, spot); this.aimAt = null;
    this.pickAim(); this.aimMark.visible = true; g.sound.play('pop'); return true;
  }
  /* tests: one press that casts at the stop's straight-out cell, as before aiming existed */
  tapCast(){ if (this.state === 'bite'){ let r; for (let k = 0; k < 3 && this.state === 'bite'; k++){ this.reel.aim(); r = this.press(); } return r; }   /* a sure catch: the peg put in the gate for each beat */
    const r = this.press(); if (this.state === 'aim'){ this.aimAt = [...this.spot.cast]; return this.release(); } return r; }
  /* the button lifts (or a second key press): cast at the ring */
  release(){ if (this.state !== 'aim') return false; const rod = this.rodSlot(), c = this.aimAt, spot = this.spot; this.castFar = this.aimK || 0; this.state = 'idle'; this.aimMark.visible = false;
    if (!rod || !c || !spot) return true; return this.cast(spot, rod, c); }
  /* the heading kept inside the stop's fan round its straight line out */
  clampHead(h, spot){ const a0 = Math.atan2(spot.out[0], spot.out[1]), fan = (TUNING.fishing.aimFanDeg ?? 65) * Math.PI / 180, d = angDiff(a0, h); return a0 + Math.max(-fan, Math.min(fan, d)); }
  /* how far out the ring is now, 0 (nearest water) to 1 (farthest): still for a quick tap, then out, a short rest at the end, back, and again */
  charge(t){ const F = TUNING.fishing, tap = F.aimTapSec ?? .24, sw = Math.max(.2, F.aimSweepSec ?? 1.35), end = F.aimEndSec ?? .32; if (t < tap) return 0;
    const u = (t - tap) % (2 * sw + end); return u < sw ? u / sw : u < sw + end ? 1 : 1 - (u - sw - end) / sw; }
  /* the water cells along the heading, nearest first; the ring sits on the one the charge reaches */
  pickAim(){
    const W = this.g.world, s = this.spot, [sx, sz] = s.stand, h = this.aimHead, ux = Math.sin(h), uz = Math.cos(h), cells = s.aim || [s.cast];
    let ray = cells.map(([x, z]) => { const dx = x - sx, dz = z - sz; return { x, z, a: dx * ux + dz * uz, off: Math.abs(dx * uz - dz * ux) }; }).filter(c => c.a > .5 && c.off <= .75);
    if (!ray.length) ray = cells.map(([x, z]) => { const dx = x - sx, dz = z - sz, d = Math.hypot(dx, dz); return { x, z, a: d, off: Math.abs(angDiff(h, Math.atan2(dx, dz))) }; }).sort((p, q) => p.off - q.off).slice(0, 1);   /* nothing straight ahead: the water closest to it */
    ray.sort((p, q) => p.a - q.a);
    const k = this.charge(this.t), c = ray[Math.round(k * (ray.length - 1))], far = ray.length > 1 && ray.indexOf(c) / (ray.length - 1) >= (TUNING.fishing.aimFar ?? .67);
    if (!this.aimAt || this.aimAt[0] !== c.x || this.aimAt[1] !== c.z){ if (this.aimAt) this.g.sound.play('tick'); this.aimAt = [c.x, c.z]; }
    this.aimIsFar = far; this.aimK = ray.length > 1 ? ray.indexOf(c) / (ray.length - 1) : 0; this.aimMark.position.set(W.wx(c.x), this.waterY(c.x, c.z) + .06, W.wx(c.z));
  }
  stepAim(dt){
    const g = this.g, P = g.player, b = P.body, st = this.stick; this.t += dt;
    if (st && Math.hypot(st.x, st.y) > .3) this.aimHead = this.clampHead(g.cam.yaw + Math.atan2(-st.x, -st.y), this.spot);   /* the stick turns the child while the feet stay put */
    this.pickAim();
    const W = g.world, tx = this.aimMark.position.x, tz = this.aimMark.position.z; P.face += angDiff(P.face, Math.atan2(tx - b.x, tz - b.z)) * Math.min(1, dt * 14);   /* the body and the rod turn to the ring */
    const pulse = 1 + Math.sin(this.t * 9) * .06; this.aimIn.scale.setScalar(pulse); this.aimFar.visible = this.aimIsFar; this.aimIn.visible = !this.aimIsFar; this.aimFar.scale.setScalar(pulse);   /* far: the double ring (owner pick A) */
  }
  cast(spot, rod, at = spot.cast){
    const g = this.g, W = g.world, P = g.player.body, [cx, cz] = at, I = g.inv, it = ITEMS[rod.id];
    this.spot = spot; this.slot = I.sel; this.rodId = rod.id; this.power = ROD_POWER[it.mat] || it.power || 1;
    this.bait = baitInUse(I);
    const r = rollWait(() => this.rnd()); this.wait = r.wait;
    this.nibbles = Array.from({ length: r.nibbles }, (_, k) => r.wait * (k + 1) / (r.nibbles + 1) * .9);   /* false nibbles spread through the wait, none right at the bite */
    this.act('cast'); this.from = this.tip(new THREE.Vector3()); this.to = new THREE.Vector3(W.wx(cx), this.waterY(cx, cz), W.wx(cz));
    g.player.face = Math.atan2(this.to.x - P.x, this.to.z - P.z);
    this.state = 'cast'; this.t = 0; this.bob.visible = this.line.visible = true; this.bob.position.copy(this.from); setRigBait(this.castRig, this.bait); this.castRig.visible = true;
    g.sound.play('slash'); g.bus.emit('fish_cast', { spot: spot.i }); this.track('cast'); this.tell('cast', this.to.x, this.to.z); return true;
  }
  /* reel in with no cost (scared fish, switched item, walked away, opened a panel) */
  /* where the line leaves: the held rod's tip ring, or above the player's hands while no rod model is in the hand */
  tip(out){ const P = this.g.player.body; return (this.g.anim && this.g.anim.rodTip && this.g.anim.rodTip(out)) || out.set(P.x, P.y + 1.3, P.z); }
  /* the player's rod clip for this moment (character.js FISH_CLIP): never over a swing, a bite of food or a hurt, only over another fishing clip */
  act(type){ const P = this.g.player, a = P.action; if (a && !/^(cast|fishwait|reel|holdup)$/.test(a.type)) return; P.action = type ? { type, t: 0, dur: type === 'fishwait' ? 1e9 : CLIP_SEC[type], at: 1e9 } : null; }
  reelIn(quiet){ if (this.reel.on && !this.reel.result) this.reel.hide();
    if (this.state === 'bite'){ const h = document.querySelector('#hint .hTxt'); if (h && h.textContent === this.g.t('fish_bite')) this.g.hud.hideHint(); }   /* the bite is over: its 'Now!' sign goes too (it stayed up for the whole bite window after a quick catch) */
    if (this.state === 'aim'){ this.state = 'idle'; this.aimMark.visible = false; return; }
    if (this.state === 'wait' || this.state === 'bite') this.shadows.escape(); if (this.state !== 'idle' && !quiet){ this.tell('reel', this.to.x, this.to.z); this.act('reel'); this.reelSound(null); } else if (this.g.player.action?.type === 'fishwait') this.act(null); this.state = 'idle'; this.t = 0; this.nibT = 0; this.fish = null; this.bob.visible = this.line.visible = this.ring.visible = false; this.pulse(false); }
  /* the reel's ratchet while the line comes in (TUNING.fishing.reelSound): with a fish on it clicks slower for a bigger fish, an empty line spins fast; local only */
  reelSound(f){ const F = TUNING.fishing, s = this.g.sound; if (!s.reel) return; s.reel(f ? F.reelSecCatch : CLIP_SEC.reel, f ? F.reelSpeedCatch * ({ S: 1.15, L: .85 }[shadowSize(f)] || 1) : F.reelSpeedEmpty); }
  pulse(on){ const b = document.getElementById('bMine'); if (b) b.classList.toggle('bite', on); }

  update(dt, t){
    this.baitRow.show(!!this.rodSlot() && !this.panelOpen() && !this.g.net?.traveling, this.state !== 'idle');
    if (this.state === 'aim'){ const rod = this.rodSlot(); if (!rod || this.g.inv.sel !== this.slot || rod.id !== this.rodId || this.spotHere() !== this.spot || this.panelOpen()){ this.state = 'idle'; this.aimMark.visible = false; } else this.stepAim(dt); }
    if (this.state !== 'idle' && this.state !== 'aim'){
      const rod = this.rodSlot(), I = this.g.inv;
      if (!rod || I.sel !== this.slot || rod.id !== this.rodId || this.spotHere() !== this.spot || this.panelOpen()) this.reelIn();
    }
    if ((this.state === 'wait' || this.state === 'bite') && !this.g.player.action) this.act('fishwait');   /* rod held out over the water while waiting */
    this.reel.update(this.manual ? 0 : dt); this.updateRemotes(dt, t); this.updatePops(dt); this.reveal.update(dt); this.step(this.manual ? 0 : dt, t); this.updateHang(t); this.shadows.update(dt, t);
  }
  /* the bait the next cast puts on the hook: the best one in the bag */
  hookBait(){ return baitInUse(this.g.inv); }
  baitPicked(){ if (this.hangRig) setRigBait(this.hangRig, this.hookBait()); }
  /* while a rod is in the hand and the line is up, the float hangs under the rod tip with the hook and the bait below it */
  updateHang(t = 0){
    const show = this.state === 'idle' && !!this.rodSlot() && !this.panelOpen() && !!(this.g.anim && this.g.anim.rodTip && this.g.anim.rodTip(_tip));
    this.hang.visible = this.hangLine.visible = show; if (!show) return;
    setRigBait(this.hangRig, this.hookBait());
    const W = this.g.world, gy = Math.max(W.top(Math.round(_tip.x + W.H0), Math.round(_tip.z + W.H0)), 1);
    const drop = Math.max(.1, Math.min(HANG, _tip.y - gy - RIG_DROP - .28));   /* the bait never sinks into the ground under the tip (rod held low on land: the float rides up the line) */
    this.hang.position.set(_tip.x + Math.sin(t * 1.7) * .015, _tip.y - drop, _tip.z + Math.cos(t * 1.3) * .015); this.hang.rotation.y = this.g.player.face || 0;
    _end.set(this.hang.position.x, this.hang.position.y + .12, this.hang.position.z); this.hangLine.position.copy(_tip); this.hangLine.scale.set(1, 1, Math.max(_tip.distanceTo(_end), 1e-3)); this.hangLine.lookAt(_end);
  }
  /* test driver: run the loop forward sec seconds in small steps */
  skip(sec){ for (let k = 0, n = Math.ceil(sec / .02); k < n; k++) this.step(Math.min(.02, sec - k * .02)); }
  step(dt, t = this.g.roomTime || 0){
    if (this.state === 'idle' || this.state === 'aim') return;
    const F = TUNING.fishing; this.t += dt;
    if (this.state === 'cast'){   /* the bobber rides the rod tip through the wind-up, then flies from where the tip let it go; it still lands at castTravel */
      if (this.t < CAST_RELEASE){ this.tip(this.from); this.bob.position.copy(this.from); }
      else { const fly = Math.min(1, (this.t - CAST_RELEASE) / Math.max(.05, F.castTravel - CAST_RELEASE)); this.bob.position.lerpVectors(this.from, this.to, fly); this.bob.position.y += Math.sin(fly * Math.PI) * F.castArc; }
      const k = Math.min(1, this.t / F.castTravel);
      if (k >= 1){ this.state = 'wait'; this.t = 0; this.splash(.6, 4); this.castRig.visible = false; this.land(); }   /* the float settles: the bait is under water, out of view, so the float stays easy to follow */
    } else if (this.state === 'wait'){
      while (this.nibbles.length && this.t >= this.nibbles[0]){ this.nibbles.shift(); this.nibT = .4; this.g.sound.play('pop'); this.shadows.nibble(); }
      if (this.t >= this.wait) this.bite();
    } else if (this.state === 'bite' && this.t > this.window) this.resolve(false);
    /* the bobber: bobs, dips on a nibble, is pulled under while the fish bites; the ring: small on a nibble, big and pulsing on the bite */
    if (this.state !== 'cast' && this.state !== 'idle'){
      this.nibT = Math.max(0, (this.nibT || 0) - dt); const biting = this.state === 'bite';
      const dip = biting ? .1 + Math.sin(this.t * 30) * .04 : this.nibT > 0 ? Math.sin(this.nibT / .4 * Math.PI) * .07 : 0;
      this.bob.position.set(this.to.x, this.to.y + .04 + Math.sin(t * 2.4) * .015 - dip, this.to.z);
      this.ring.visible = biting || this.nibT > 0; this.ring.position.set(this.to.x, this.to.y + .03, this.to.z);
      if (biting) this.ring.scale.setScalar(1.6 + Math.sin(this.t * 14) * .2); else this.ring.scale.setScalar(.55 + (.4 - this.nibT) * .6);
      this.ring.material.color.set(biting ? '#ffc94d' : '#fff6dc');
    }
    if (this.line.visible){ this.tip(_tip); _end.set(this.bob.position.x, this.bob.position.y + .12, this.bob.position.z); const L = this.line, d = _tip.distanceTo(_end);   /* stretch the line tube from the rod tip to the bobber */
      L.position.copy(_tip); L.scale.set(1, 1, Math.max(d, 1e-3)); L.lookAt(_end); }
  }
  /* the float settles: the catch is reserved now (one roll, for the hour of the scheduled bite, the cast's water and bait), so its shadow can swim in
     with the right size; the same catch then bites (design/fishing/shadows/motion.md). Wait, nibbles, odds, window and costs are unchanged */
  land(){
    const g = this.g, hour = hourAfter(g.day.h, this.wait, TUNING.clock.dayMinutes);
    this.eligible = junkEligible(this.stats, this.bait); this.lastBy = this.lastBy || {}; const hab = this.spot.habitat, f = pickCatch(hab, hour, this.bait, () => this.rnd(), this.stats, () => this.jrnd(), this.lastBy[hab]);
    this.fish = f && !f.junk ? { ...f, size: rollSize(this.castFar || 0, this.rnd()) } : f;   /* a far cast brings bigger fish more often (owner pick A) */
    this.shadows.approach(this.to, shadowSize(this.fish), Math.min(this.wait, this.nibbles.length ? this.nibbles[0] : this.wait), this.spot.i);
  }
  bite(){
    const g = this.g; if (this.bait !== 'none' && g.inv.count('bait_' + this.bait) < 1) this.bait = 'none';   /* the cast's bait left the bag during the wait: nothing else is put on for the child; the reserved catch stays */
    if (!this.fish) this.land();   /* (a bite with no landing never happens in play; kept safe for tests that jump states) */
    this.shadows.bite();
    const f = this.fish, spec = reelSpec(f.diff || 1, this.power, { junk: !!f.junk, first: !Object.keys(this.bookData || {}).length }); if (!f.junk && shadowSize(f) === 'L') spec.beats = 2;
    this.reel.start(spec, () => this.rnd()); this.window = TUNING.fishing.tapTimeout ?? 5.8; this.state = 'bite'; this.t = 0;   /* the reel bar replaces the old tap window (owner pick A, 2026-12-16) */
    this.stats = countBite(this.stats, !!f.junk);   /* a real bite: counts for the opening protection and the gap, landed or missed */
    this.splash(1, 6); if (!(g.sound.bite && g.sound.bite())) g.sound.play('water'); this.pulse(true);   /* the bite cue (plop + ding, TUNING.fishing.biteSound) with the button pulse: a child can tell it from a splash */ g.hud.say(g.t('fish_bite'), Math.round(this.window * 1000) + 300);
    g.bus.emit('fish_bite', { id: f.id, spot: this.spot.i, junk: !!f.junk }); this.track('bite', { id: f.id, window: Math.round(this.window * 100) / 100, junk: !!f.junk, eligible: !!this.eligible, size: shadowSize(f), water: this.spot.habitat, night: g.day && g.day.night > .5 ? 1 : 0 }); this.tell('bite', this.to.x, this.to.z);
  }
  /* a real bite ends: caught (tapped in the window) or lost. Order: the fish into the bag, then bait, then the rod's use, so a rod breaking on this bite still lands the catch */
  resolve(caught){ if (this.reel.on && !this.reel.result) this.reel.finish(caught);
    const g = this.g, I = g.inv, f = this.fish, P = g.player.body, at = this.to.clone(), bait = this.bait, rodId = this.rodId, win = this.window; if (caught) this.shadows.caught(); else this.shadows.escape(); this.reelIn(true); this.act(caught ? 'holdup' : 'reel'); this.reelSound(caught ? f : null);   /* landed: he lifts the rod and the catch up; lost: he pulls the empty line in */
    let first = false, full = false;
    if (caught){
      if (!f.junk) (this.lastBy = this.lastBy || {})[this.spot ? this.spot.habitat : ''] = f.id;   /* the same fish is less likely next time here */
      const D = f.junk ? this.oddData : this.bookData; first = !D[f.id]; D[f.id] = (D[f.id] || 0) + 1;   /* odd finds go to their own page: the fish totals stay separate */
      full = I.add((f.junk ? 'junk_' : 'fish_') + f.id, 1) < 1; if (full) this.say('fish_full', 3000);
      this.popFish(f.id, at, full); this.reveal.push({ f, first, full }); g.sound.play('star');   /* the reveal shows every landed catch; the bag and book are already updated */
      g.bus.emit('fish_catch', { id: f.id, first, full, junk: !!f.junk }); this.tell('catch', at.x, at.z, f); if (f.diff >= 4) this.cheer(new THREE.Vector3(P.x, P.y + 1.4, P.z), false);
    } else { this.splash(1.2, 10); g.sound.play('water'); this.say('fish_miss'); g.bus.emit('fish_miss', { id: f.id, junk: !!f.junk }); this.tell('miss', at.x, at.z); }
    if (bait !== 'none') I.remove('bait_' + bait, 1);
    g.player.wearTool(true);   /* the tools' wear path: one use, and if that was the last, the rod breaks with the usual sound, burst and line */
    g.bus.emit('inv', { gained: 0, slot: -1 });
    this.track(caught ? 'catch' : 'miss', { id: f.id, rod: rodId, bait, window: Math.round(win * 100) / 100, junk: !!f.junk, first: caught && first, size: shadowSize(f) });
    g.saveSoon();
  }
  /* co-op (Task 7): the net only SHOWS cast, bobber, catch pop and cheer; every player rolls their own wait and animal locally. Telemetry stays local. */
  tell(e, x, z, f){ const n = this.g.net; if (!n || !n.on) return; n.send({ k: 'fish', e, id: n.id, x: +x.toFixed(2), z: +z.toFixed(2), ...(f ? { fi: f.id, d: f.diff, ...(f.junk ? { j: 1 } : {}) } : {}) }); }   /* j: an odd find (its id is looked up in JUNK) */
  remote(id){ return this.remotes.get(id) || null; }
  remoteCount(){ return this.remotes.size; }
  dropRemote(id){ const r = this.remotes.get(id); if (!r) return; this.remotes.delete(id); r.bob.removeFromParent(); r.ring.removeFromParent(); r.ring.geometry.dispose(); r.ring.material.dispose(); this.lastCatch.delete(id); r.bob.traverse(o => o.geometry?.dispose()); }
  clearRemotes(){ for (const id of [...this.remotes.keys()]) this.dropRemote(id); }
  /* a message from another player (net.js case 'fish'); the sender's id is the net's m.f, numbers are clamped, unknown events ignored */
  recvRemote(m){
    const g = this.g, id = String(m.f || ''), x = Number(m.x), z = Number(m.z); if (!id || !g.net.remotes.has(id) || !Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 400 || Math.abs(z) > 400) return;
    const e = m.e, y = this.waterY(x + g.world.H0, z + g.world.H0), at = new THREE.Vector3(x, y, z); let r = this.remotes.get(id);
    if (e === 'cast' || e === 'bite'){
      if (!r){ if (this.remotes.size >= 8) return; const bob = bobber(), geo = new THREE.RingGeometry(.42, .5, 40); geo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(geo, this.ring.material.clone()); ring.visible = false; bob.position.copy(at); g.scene.add(bob, ring);
        r = { bob, ring, at, t: 0, seen: 0, biting: false }; this.remotes.set(id, r); }
      r.at.copy(at); r.seen = performance.now(); r.t = 0;
      if (e === 'cast'){ r.biting = false; g.bus.emit('fish_remote_cast', { id }); } else { r.biting = true; g.particles.burst(at, { color: '#dff6ff', n: 6, speed: 2, up: 2.6, size: .7 }); g.sound.play('pop'); }
    } else if (e === 'reel' || e === 'miss'){ this.dropRemote(id); }
    else if (e === 'catch'){
      const f = (m.j ? JUNK : FISH).find(q => q.id === m.fi); this.dropRemote(id); if (!f) return;
      const now = performance.now(); if (now - (this.lastCatch.get(id) || -1e9) < 1500 || this.pops.length >= 6) return; this.lastCatch.set(id, now);   /* the cooldown intentionally drops a second catch pop from the same sender within 1.5 s (the bobber is still removed); at most 6 pops alive. The animal id travels as `fi` because `f` is the sender on the wire; difficulty comes from our own table */
      this.popFish(f.id, at, true, true); g.bus.emit('fish_remote_pop', { id, fish: f.id, junk: !!f.junk });
      { const rp = g.net.remotes.get(id), h = rp && rp.pos ? rp.pos : at; this.reveal.bubble(id, f, { x: h.x, y: h.y + 2.25, z: h.z }); }   /* friends see a small bubble over the catcher, never the full screen */
      if (f.diff >= 4){ const rp = g.net.remotes.get(id), c = rp ? rp.pos.clone().add(new THREE.Vector3(0, 1.4, 0)) : at.clone().add(new THREE.Vector3(0, 1.4, 0)); this.cheer(c, true); }
    }
  }
  /* a small burst of drawn stars over the catcher and the cheer sound, for everyone within cheerRange of the catcher (the catcher too) */
  cheer(at, remote){
    const g = this.g, P = g.player.body; if (remote && Math.hypot(P.x - at.x, P.z - at.z) > TUNING.fishing.cheerRange) return;
    g.particles.burst(at, { color: '#ffd44d', n: 14, speed: 3.4, up: 4, size: .9, shape: 'star' }); g.particles.ring(at.clone(), '#ffe38a', 1.8);
    g.sound.play('star'); setTimeout(() => g.sound.play('pickup'), 150); g.bus.emit('fish_cheer', { remote });
  }
  updateRemotes(dt, t){
    const now = performance.now();
    for (const [id, r] of this.remotes){
      if (now - r.seen > 30000){ this.dropRemote(id); continue; }   /* safety: no word from them for 30 s */
      r.t += dt; const dip = r.biting ? .1 + Math.sin(r.t * 30) * .04 : 0;
      r.bob.position.set(r.at.x, r.at.y + .04 + Math.sin(t * 2.4 + r.at.x) * .015 - dip, r.at.z);
      r.ring.visible = r.biting; r.ring.position.set(r.at.x, r.at.y + .03, r.at.z);
      if (r.biting){ r.ring.scale.setScalar(1.6 + Math.sin(r.t * 14) * .2); r.ring.material.color.set('#ffc94d'); }
    }
  }
  track(ev, o = {}){ this.g.track('fish', { ev, id: '', rod: this.rodId || '', bait: this.bait || 'none', window: 0, spot: this.spot ? this.spot.i : -1, ...o }); }
  splash(size, n){ const p = this.to.clone(); this.g.particles.burst(p, { color: '#dff6ff', n, speed: 2.2, up: 3, size: .8 }); this.g.particles.ring(p.add(new THREE.Vector3(0, .45, 0)), '#ffffff', size); }

  /* the animal leaps out of the water toward the player (others nearby see this pop too in Task 7) */
  popFish(id, at, away, remote){ const m = fishModel(id); m.scale.setScalar(.6); m.position.copy(at); this.g.scene.add(m); const P = this.g.player.body;
    this.pops.push({ m, t: 0, a: at.clone(), b: away ? at.clone() : new THREE.Vector3(P.x, P.y + 1, P.z), remote: !!remote }); }   /* remote: another player's catch, leaps up out of their bobber spot and drops back */   /* bag full: it leaps and drops back into the water */
  updatePops(dt){ this.pops = this.pops.filter(p => { p.t += dt; const k = Math.min(1, p.t / .8); p.m.position.lerpVectors(p.a, p.b, k); p.m.position.y += Math.sin(k * Math.PI) * 1.6; p.m.rotation.z = Math.sin(p.t * 18) * .5;
    if (k < 1) return true; p.m.removeFromParent(); p.m.traverse(o => { o.geometry?.dispose(); }); return false; }); }

}
