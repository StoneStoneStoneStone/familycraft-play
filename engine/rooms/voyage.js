// Both islands use world positions. The voxel edge stops walkers, never boats.
import { angDiff, clamp } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { createTugHud } from '../ui/tug-hud.js';
import { partyRing } from './party-ring.js';
import { leadTravel } from './dungeon/travel.js';
import { SEA } from '../physics/body.js';
import { buildSeaGate } from '../world/sea-gate.js';
import * as THREE from 'three';
import { buildPocketTug, tugColour } from '../world/pocket-tug.js';

const H = TUNING.harbour;
const afloat = (p, mode) => mode === 'boat' && p?.y === SEA;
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
    // Keep the painted coral and cream courses readable through night fog, without another lamp.
    this.walls = [];
    for (const tower of this.gate.children) if (tower.name === 'lighthouse') for (const o of tower.children){
      if (o.geometry?.type !== 'CylinderGeometry' || o.geometry.parameters.height !== H.drumH) continue;
      const m = o.material; m.emissiveMap = m.map; m.emissive.set('#FFE0AB'); m.fog = false; this.walls.push(m);
    }
    const pad = this.pad = new THREE.Mesh(new THREE.RingGeometry(H.dockReach - H.berthRim, H.dockReach, H.poolSides),
      new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#FFD873', emissiveIntensity: H.berthGlow }));
    pad.name = 'berth'; pad.rotation.x = -Math.PI / 2; pad.position.set(dock.x, SEA + H.poolY, dock.z); game.scene.add(pad);
    const btn = this.button = document.createElement('button'); btn.className = 'hud clay wide'; btn.type = 'button'; btn.hidden = true;
    Object.assign(btn.style, { position: 'fixed', left: '50%', bottom: H.berthBottomPct + '%', transform: 'translateX(-50%)' });
    btn.onclick = () => { if (this.tug) this.ashore(); else if (this.canBoard()) this.board(); };
    document.body.append(btn);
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
  startGate(){
    const { x, z } = this.gate.position;
    this.gateRing ??= partyRing(this.g, { x, y: SEA, z, radius: this.gate.userData.radius, ring: false,
      label: 'ออกเรือก่อน / Sail first', eligible: afloat,
      onGo: () => leadTravel(this.g, this.target) });
  }
  insideGate(p, mode){
    const { position, userData } = this.gate;
    return afloat(p, mode) && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.hypot(p.x - position.x, p.z - position.z) <= userData.radius;
  }
  update(dt, t){
    this.pad.visible = !this.g.player.down && (this.g.room.id === 'skull' || !!this.g.room.boatBuilt);
    // Arrivals face shore with the stern still in the pool. Clear the whole hull before a return trip.
    if (this.inbound && !this.gateCleared){
      const b = this.g.player.body, { position, userData } = this.gate;
      this.gateCleared = Math.hypot(b.x - position.x, b.z - position.z) > userData.radius + H.hullRadius + H.gateClearMargin;
    }
    if (!this.inbound || this.gateCleared) this.gateRing?.update(dt);
    const day = this.g.day, night = day.on ? day.night : 0;
    this.gate.userData.setNight(night); this.gate.userData.update(t);
    for (const m of this.walls) m.emissiveIntensity = night * H.towerWash;
    this.tug?.userData.setNight(night);
    const hidden = !(this.canDock() || this.canBoard());
    if (this.button.hidden !== hidden) this.button.hidden = hidden;
    const label = this.tug ? 'ขึ้นฝั่ง / Go ashore' : 'ขึ้นเรือ / Board';
    if (this.button.textContent !== label) this.button.textContent = label;
    this.hud?.point(this.inbound ? this.dock : this.gate.position, this.inbound);
  }
  nearDock(){
    const b = this.g.player.body;
    return Math.hypot(b.x - this.dock.x, b.z - this.dock.z) <= H.dockReach;
  }
  canBoard(){
    const g = this.g;
    return !g.player.down && g.room.id === 'skull' && g.player.mode === 'walk' && (!g.net.guest || g.net.shared) && this.nearDock();
  }
  canDock(){ return !!this.tug && this.g.player.mode === 'boat' && this.nearDock(); }
  arrive(from){
    if (from !== this.target || (this.g.room.id === 'home' && !this.g.room.boatBuilt)) return false;
    return this.board(true);
  }
  freeBerth(inbound = false){
    const { world, net, player } = this.g, r = H.hullRadius, peers = [...net.remotes.values()];
    // Inbound boats start on the island side of the pool, facing the dock. Leave room for the Skull step.
    // A joiner can arrive before either pose is on the wire. Start a hull ahead to avoid bouncing back into the gate.
    const origin = inbound ? this.gate.position.x - H.arrivalOffset - (net.guest ? r * 2 : 0) : this.dock.x + (this.g.room.id === 'skull' ? H.skullLaunchDx : 0);
    const rows = Math.floor(H.berthRows); let slot = null, best = Infinity;
    for (let i = -rows; i <= rows; i++) for (let j = -rows; j <= rows; j++){
      const d = i * i + j * j, x = origin + i * r * 2, z = this.dock.z + j * r * 2;
      if (d >= best || Math.hypot(x, z) > H.seaLimit || world.boxHits(x - r, SEA, z - r, x + r, tugTop(), z + r)) continue;
      if (inbound && (x <= world.H0 || this.insideGate({ x, y: SEA, z }, 'boat'))) continue;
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
    if (P.down || this.tug || g.room.voyage !== this || P.mode !== 'walk') return false;
    const slot = this.freeBerth(inbound);
    if (!slot){ g.hud.say('ท่าเรือเต็ม ลองอีกครั้ง / Dock busy, try again'); return false; }
    this.tug = buildPocketTug(tugColour(P.avatar?.id)); g.scene.add(this.tug);
    this.camera = { dist: cam.dist, yaw: cam.yaw }; cam.dist = H.camBack; cam.yaw = P.face = (inbound ? -1 : 1) * Math.PI / 2;
    /* A held charge must vanish without a release strike or fishing cast. */
    P.stand(); P.stopDig(); P.guide.hide(); P.mining = P.running = false;
    P.action = P.chg = P.target = P.tapped = null; P.liftFollow(); P.swing = P.speed = P.wetT = 0;
    P.root.visible = P.cursor.visible = P.shadow.visible = false; g.anim.disposeSlash();
    for (const m of Object.values(g.anim.held)) m.visible = false;
    P.mode = 'boat'; this.inbound = inbound; this.gateCleared = false; this.boost = 0;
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
    if (!this.canDock()) return false;
    this.leave(); return true;
  }
  leave(){
    const g = this.g, P = g.player;
    this.inbound = false; this.contacts.clear(); this.hud.dispose(); this.hud = null; this.boost = 0;
    this.tug.userData.dispose(); this.tug = null; Object.assign(g.cam, this.camera);
    P.mode = 'walk'; P.speed = 0; P.root.visible = true;
    // Home's jetty is above the tide. Skull's plank step joins the beach under the teeth.
    const land = g.room.jetty(g);
    P.spawn(land.x, land.z); P.root.position.set(P.body.x, P.body.y, P.body.z);
    this.button.hidden = true;
  }
  dispose(){
    if (this.tug) this.leave();
    this.button.remove(); this.pad.removeFromParent(); this.pad.geometry.dispose(); this.pad.material.dispose();
    this.gateRing?.dispose(); this.gate.userData.dispose();
    if (this.g.world.lock === this.lock) this.g.world.lock = this.oldLock;
    if (this.g.room.voyage === this) this.g.room.voyage = null;
  }
}
