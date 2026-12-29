// Both islands use world positions. The voxel edge stops walkers, never boats.
import { angDiff, clamp } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { createTugHud } from '../ui/tug-hud.js';
import { SEA } from '../physics/body.js';
import { buildSeaGate } from '../world/sea-gate.js';
import { boatCells } from '../world/boat.js';
import { BLOCK } from '../world/voxel.js';
import { buildPocketTug, tugColour } from '../world/pocket-tug.js';

const H = TUNING.harbour;
const tugTop = () => SEA + H.deckY + H.cabinH + H.stackLift + H.stackH + H.stripeH * 2 + H.bandH;
const radius = (s, b) => s.mode === 'walk' ? b.r : s.mode === 'rock' ? s.radius : H.hullRadius;

/* Sweep one axis at a time like Body.step, so pushing along a beach slides past it.
   A cell corner only blocks the part of the round hull that actually reaches it. */
function sweep(W, b, axis, delta){
  if (!delta) return;
  const alongX = axis === 'x', a = b[axis], side = alongX ? b.z : b.x, r = H.hullRadius;
  const limit = Math.sqrt(Math.max(0, H.seaLimit ** 2 - side ** 2));
  let end = clamp(a + delta, -limit, limit);
  const lo = Math.max(0, Math.round(Math.min(a, end) - r + W.H0)), hi = Math.min(W.N - 1, Math.round(Math.max(a, end) + r + W.H0));
  const top = tugTop();
  for (let j = Math.max(0, Math.round(side - r + W.H0)); j <= Math.min(W.N - 1, Math.round(side + r + W.H0)); j++){
    const d = Math.max(0, Math.abs(side - W.wx(j)) - 1 / 2);
    if (d >= r) continue;
    const reach = 1 / 2 + Math.sqrt(r * r - d * d);
    for (let i = lo; i <= hi; i++){
      const c = W.wx(i);
      if ((c - a) * delta <= 0) continue;
      for (let y = Math.floor(SEA); y < top; y++) if (W.solid(alongX ? i : j, y, alongX ? j : i)){
        end = delta > 0 ? clamp(c - reach, a, end) : clamp(c + reach, end, a); break;
      }
    }
  }
  b[axis] = end;
}

export class Voyage {
  constructor(game, { dock, target }){
    this.g = game; this.dock = { x: dock.x, y: dock.y, z: dock.z }; this.target = target; this.tug = null;
    game.room.voyage?.dispose();
    this.contacts = new Set(); game.room.voyage = this;
    this.gate = buildSeaGate(); this.gate.position.set(dock.x + H.gateDistance, SEA, dock.z); game.scene.add(this.gate);
    const W = game.world, lock = this.oldLock = W.lock;
    W.lock = this.lock = (x, z, y) => this.gateLocked(x, z) || !!lock?.(x, z, y);
    this.update(0, 0);
  }
  gateLocked(x, z){
    const W = this.g.world, p = this.gate.position, run = W.wx(x) - this.dock.x, d = p.x - W.wx(x);
    if (x < 0 || z < 0 || x >= W.N || z >= W.N || run < 0 || d < -this.gate.userData.radius) return false;
    // Follow the lanterns out to the widest pair, then narrow back to the launch channel at the dock.
    const last = H.buoyCount - 1, far = H.buoyStart + last * H.buoySpacing;
    const flare = d > far ? (H.buoyOffset + last * H.buoyFlare) * run / (p.x - this.dock.x - far)
      : d < H.buoyStart ? H.towerOffset + (H.buoyOffset - H.towerOffset) * Math.max(0, d) / H.buoyStart
      : H.buoyOffset + (d - H.buoyStart) / H.buoySpacing * H.buoyFlare;
    return Math.abs(W.wx(z) - p.z) <= H.gateHalfWidth + flare + 1 / 2;
  }
  insideGate(p, mode){
    const { position, userData } = this.gate;
    return mode === 'boat' && !!p && Math.hypot(p.x - position.x, p.z - position.z) <= userData.radius;
  }
  update(dt, t){
    const day = this.g.day, night = day.on ? day.night : 0;
    this.gate.userData.setNight(night); this.gate.userData.update(t);
    this.tug?.userData.setNight(night);
    this.hud?.point(this.inbound ? this.dock : this.gate.position, this.inbound);
  }
  // Until the walking trip retires, stow its plank deck only while the berth is in use.
  moored(show){
    const { room, world: W } = this.g;
    if (!room.boatRing || room.sail || (show ? !this.deck : !room.boat?.visible)) return;
    if (room.boatRing.x !== this.dock.x || room.boatRing.z !== this.dock.z) return;
    const [cx,,cz] = W.cellOf(this.dock.x, SEA, this.dock.z), lock = W.lock;
    W.lock = null;
    try {
      if (show){
        for (const [x, y, z] of this.deck) if (!W.get(x, y, z)) W.set(x, y, z, BLOCK.planks);
        this.deck = null;
      } else {
        this.deck = [];
        for (const [x, z] of boatCells(cx, cz - 1)) for (let y = 0; y < (room.boatY ?? 1); y++)
          if (W.get(x, y, z) === BLOCK.planks && W.set(x, y, z, 0)) this.deck.push([x, y, z]);
      }
    } finally { W.lock = lock; }
    room.boat.visible = room.boatRing.mesh.visible = show; room.boatRing.first.hidden = true;
  }
  freeBerth(){
    const { world, net, player } = this.g, r = H.hullRadius, peers = [...net.remotes.values()];
    // Try the dock first, then the nearest clear slot on a hull-diameter grid.
    const rows = Math.floor(H.berthRows); let slot = null, best = Infinity;
    for (let i = -rows; i <= rows; i++) for (let j = -rows; j <= rows; j++){
      const d = i * i + j * j, x = this.dock.x + i * r * 2, z = this.dock.z + j * r * 2;
      if (d >= best || Math.hypot(x, z) > H.seaLimit || world.boxHits(x - r, SEA, z - r, x + r, tugTop(), z + r)) continue;
      if (peers.some(({ s }) => s && Math.hypot(x - s.x, z - s.z) < r + radius(s, player.body))) continue;
      slot = { x, z }; best = d;
    }
    return slot;
  }
  bump(otherId, s, dt){
    const g = this.g, P = g.player, b = P.body, dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz);
    const overlap = H.hullRadius + radius(s, b) - d;
    if (!(overlap > 0) || !this.tug){ if (overlap < 0) this.contacts.delete(otherId); return false; }
    // Each driver moves only their half. A swimmer never has to move out of our way.
    const nx = d ? dx / d : (g.net.id < otherId ? -1 : 1), nz = d ? dz / d : 0;
    const push = s.mode === 'boat' ? overlap / 2 : overlap;
    sweep(g.world, b, 'x', nx * push); sweep(g.world, b, 'z', nz * push);
    const vx = Math.sin(P.face) * P.speed, vz = Math.cos(P.face) * P.speed, normal = vx * nx + vz * nz;
    if (normal < 0){
      const impulse = (1 + H.bumpBounce) * normal, x = vx - impulse * nx, z = vz - impulse * nz;
      P.speed = Math.hypot(x, z); P.face = Math.atan2(x, z);
    }
    if (!this.contacts.has(otherId)){
      this.contacts.add(otherId); this.tug.userData.bump(g.clock.elapsedTime); g.sound.play('boing');
      g.particles.tugBump(b.x - nx * H.hullRadius, SEA, b.z - nz * H.hullRadius);
    }
    return true;
  }
  board(inbound = false){
    const g = this.g, P = g.player, cam = g.cam;
    if (this.tug || g.room.voyage !== this || P.mode !== 'walk') return false;
    this.moored(false); const slot = this.freeBerth();
    if (!slot){ this.moored(true); g.hud.say('ท่าเรือเต็ม ลองอีกครั้ง / Dock busy, try again'); return false; }
    this.tug = buildPocketTug(tugColour(P.avatar?.id)); g.scene.add(this.tug);
    this.camera = { dist: cam.dist, yaw: cam.yaw }; cam.dist = H.camBack; cam.yaw = P.face;
    /* A held charge must vanish without a release strike or fishing cast. */
    P.stand(); P.stopDig(); P.guide.hide(); P.mining = P.running = false;
    P.action = P.chg = P.target = P.tapped = null; P.liftFollow(); P.swing = P.speed = P.wetT = 0;
    P.root.visible = P.cursor.visible = P.shadow.visible = false; g.anim.disposeSlash();
    for (const m of Object.values(g.anim.held)) m.visible = false;
    P.mode = 'boat'; this.inbound = inbound; this.boost = 0;
    this.hud = createTugHud(g); this.hud.show(true);
    Object.assign(P.body, { ...slot, y: SEA, peak: SEA, wet: false, ground: false, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0 });
    this.drive(0, 0); this.update(0, 0); return true;
  }
  drive(dt, t){
    const g = this.g, P = g.player, b = P.body, m = g.input.move, mag = Math.min(1, Math.hypot(m.x, m.y));
    const moving = mag > H.boatDead, turn = H.boatTurn * dt, accel = H.boatAccel * dt;
    if (moving) P.face += clamp(angDiff(P.face, g.cam.yaw + Math.atan2(-m.x, -m.y)), -turn, turn);
    const slow = this.hud.slow, boost = moving && !slow && this.hud.boost;
    this.boost = boost ? (H.boostSec > 0 ? Math.min(1, this.boost + dt / H.boostSec) : 1) : 0;
    const cruise = H.boatSpeed * mag, speed = slow ? cruise * H.slowMul : cruise;
    // Keep the normal launch and coast. From cruise, reach full boost in exactly boostSec.
    const extra = cruise * (H.boostMul - 1);
    const rise = boost && H.boostSec > 0 ? Math.max(accel, extra * dt / H.boostSec) : accel;
    P.speed += clamp((moving ? speed + extra * this.boost : 0) - P.speed, -accel, rise);
    sweep(g.world, b, 'x', Math.sin(P.face) * P.speed * dt);
    sweep(g.world, b, 'z', Math.cos(P.face) * P.speed * dt);
    for (const [id, peer] of g.net.remotes) if (peer.s) this.bump(id, peer.s, dt);
    b.y = SEA; this.tug.position.set(b.x, SEA, b.z); this.tug.rotation.y = P.face - Math.PI / 2;
    this.tug.userData.update(t, Math.min(1, P.speed / (H.boatSpeed || 1)), this.boost);
  }
  ashore(){
    const b = this.g.player.body, { x, z } = this.dock;
    if (!this.tug || Math.hypot(b.x - x, b.z - z) > H.dockReach) return false;
    this.leave(); return true;
  }
  leave(){
    const g = this.g, P = g.player, W = g.world, { x, z } = this.dock;
    this.moored(true); this.contacts.clear(); this.hud.dispose(); this.hud = null; this.boost = 0;
    this.tug.userData.dispose(); this.tug = null; Object.assign(g.cam, this.camera);
    P.mode = 'walk'; P.speed = 0; P.root.visible = true;
    /* A berth is water. Put feet on the nearest dock cell, or recover at spawn if the dock is gone. */
    let land = g.room.spawn, best = Infinity;
    const [cx,,cz] = W.cellOf(x, SEA, z), n = Math.ceil(H.dockReach);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++){
      const d = Math.hypot(W.wx(i) - x, W.wx(j) - z);
      if (d <= H.dockReach && d < best && W.top(i, j) > SEA){ best = d; land = [W.wx(i), W.wx(j)]; }
    }
    P.spawn(...land); P.root.position.set(P.body.x, P.body.y, P.body.z);
  }
  dispose(){
    if (this.tug) this.leave();
    this.gate.userData.dispose();
    if (this.g.world.lock === this.lock) this.g.world.lock = this.oldLock;
    if (this.g.room.voyage === this) this.g.room.voyage = null;
  }
}
