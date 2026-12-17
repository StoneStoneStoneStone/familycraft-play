// Night hunters in the world (owner 2026-12-16, docs/superpowers/specs/2026-12-16-night-hunters-design.md).
// Methods added to Mobs (things.js): skeletons rise out of the ground 16-22 cells from a player from 21:00 to 04:30, walk to
// that player wherever they are and swing a bone club; at dawn (or when the mode goes Off) they crumble into a bone pile that
// sinks away. They live in mobs.list like every critter, so hits, readouts, the minimap and co-op sync work as for the rest.
// The host decides everything; a friend's game only shows what the host sends (net.js 'mobs').
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { nearest, huntHour, modeOf, needHunter, okSpawn, rollLoot } from './night.js';
import { makeSkeleton } from './skeleton-model.js';
import { cards } from '../data/cards.js';
import { BLOCK, BLOCKS } from '../world/voxel.js';
import { normalOf } from '../world/piece-ids.js';

/* the kind's fixed parts (its numbers come from the night mode when it rises) */
export const NIGHTBONE = { hp: 8, speed: 2.6, hop: false, drop: null, r: .3, h: 1.1, sight: 99, respawn: 1e9, roam: 999, look: 'skeleton', hunter: true, top: '#F2E6CF', base: '#F2E6CF', dark: '#8A5A2E' };
const SEA_Y = 0;   // world.top is above the sea surface on land; a spot lower than this + .4 is water

/* the Settings mode on this device ('off' | 'easy' | 'normal' | 'hard'); in a shared game only the host's counts */
export function nightMode(){ try { return localStorage.getItem('fc-night') || 'normal'; } catch(e){ return 'normal'; } }
export function setNightMode(v){ try { localStorage.setItem('fc-night', v); } catch(e){} }
export const nightNow = () => modeOf(nightMode(), TUNING.night);

export const HunterMethods = {
  /* everyone playing in this room: me + friends (net.js remotes), as { id, x, y, z } */
  players(){ const g = this.g, P = g.player.body, me = { id: g.net && g.net.on ? g.net.id : 'me', x: P.x, y: P.y, z: P.z }, out = [me];
    for (const r of g.net && g.net.on ? g.net.remotes.values() : []) if (r.s && (!r.s.rm || r.s.rm === g.room.id)) out.push({ id: r.id, x: r.pos.x, y: r.pos.y, z: r.pos.z });
    return out; },

  /* host, every frame on the island: start hunters for players still short of theirs, send them home at dawn */
  hunt(dt){ const g = this.g, T = TUNING.night, mode = nightNow(), on = !!(g.day && g.day.on) && huntHour(g.day.h, T.from, T.to) && mode.per > 0;
    const live = this.list.filter(m => m.hunter && !m.dead && !m.leaving);
    if (!on){ live.forEach(m => this.leave(m)); this.huntT = 3; return; }
    if (g.talking) return;
    const ps = this.players(); for (const m of live) if (!ps.some(p => p.id === m.target)){ const n = nearest(m.body, ps).p; if (n) m.target = n.id; }   /* a friend left: hunt someone else */
    this.huntT = (this.huntT ?? 3) - dt; if (this.huntT > 0) return; this.huntT = Math.max(2, mode.every / Math.max(1, ps.length));
    const pid = needHunter(ps, live, mode); if (!pid) return; const p = ps.find(q => q.id === pid);
    if (p.id === ps[0].id && (g.player.shieldT || 0) > 0) return;   /* just got up after a knock-out: a moment's peace */
    this.rise(p, mode); },

  /* one hunter rises near player p (a spot on dry land, near..far cells away, not by home or an islander) */
  rise(p, mode){ const g = this.g, T = TUNING.night, W = g.world, S = g.room.spawn || [0, 0], hard = mode.name === 'hard', near = hard ? T.hardNear : T.near, far = hard ? T.hardFar : T.far;
    for (let k = 0; k < 14; k++){ const a = Math.random() * Math.PI * 2, r = near + Math.random() * Math.max(0, far - near), wx = p.x + Math.cos(a) * r, wz = p.z + Math.sin(a) * r, x = Math.round(wx + W.H0), z = Math.round(wz + W.H0);
      if (x < 1 || z < 1 || x > W.N - 2 || z > W.N - 2) continue; const top = W.top(x, z);
      const under = W.get(x, Math.ceil(top) - 1, z); if (under === BLOCK.leaves || under === BLOCK.log) continue;   /* rises out of the ground, never on a treetop */
      if (!top || top <= SEA_Y + .4 || Math.abs(top - p.y) > 5 || !okSpawn({ x: wx, z: wz }, S, T.homeSafe) || (g.npcs && g.npcs.list.some(n => n.p && Math.hypot(wx - n.p.x, wz - n.p.z) < 4))) continue;
      const big = Math.random() < mode.big; return this.makeHunter(x, z, { big, target: p.id, mode }); }
    return null; },

  /* builds (or reuses a gone one, so list places stay the same for friends) a hunter at cell x, z */
  makeHunter(x, z, { big = false, target = null, mode = nightNow(), index } = {}){ const g = this.g, T = TUNING.night, W = g.world;
    let m = index !== undefined ? this.list[index] : this.list.find(o => o.hunter && o.dead);
    if (!m){ m = { kind: 'nightbone', K: NIGHTBONE, hunter: true, respawn: 1e9, roam: 999, hop: 0, flash: 0, dead: true, wait: 1e9 }; if (index !== undefined) this.list[index] = m; else this.list.push(m); }
    if (!m.g || m.isBig !== big){ if (m.g) g.scene.remove(m.g); m.g = makeSkeleton({ big }); m.isBig = big; }
    m.big = big ? T.bigScale : undefined; m.g.userData.inner.scale.setScalar(big ? T.bigScale : 1);
    m.spawn = [x, z]; m.home = [W.wx(x), W.wx(z)]; m.target = target; m.leaving = 0; m.mad = true;
    m.maxHp = Math.max(1, Math.round(mode.hp * (big ? T.bigHp : 1))); this.place(m);
    m.stats = { ...m.stats, sta: m.maxHp, spd: mode.speed, atk: mode.atk + (big ? T.bigAtk : 0) }; m.atkEvery = mode.atkEvery; m.loot = mode.loot;
    m.biteT = 1; m.moanT = T.moanMin * Math.random(); m.riseT = 1.2; m.g.userData.want = 'rise'; m.g.userData.play('rise');
    g.particles.burst(new THREE.Vector3(m.body.x, m.body.y + .1, m.body.z), { color: '#B89A6A', n: 14, speed: 2.2 });
    return m; },

  /* dawn exit act: eyes out, collapse (Skeletons_Death), then the bone pile sinks into the ground in a cream dust puff. No loot. */
  leave(m){ if (m.dead || m.leaving) return; m.leaving = 1e-6; m.g.userData.want = 'dead'; m.g.userData.play('dead');
    (m.g.userData.eyeMesh || []).forEach(o => o.visible = false); this.g.sound.mobCry('nightbone', 'crumble', this.dist(m)); },

  dist(m){ const P = this.g.player.body; return Math.hypot(P.x - m.body.x, P.z - m.body.z); },

  /* one frame of one hunter, host and friend alike (a friend's body follows the host's numbers) */
  huntStep(m, dt, guest){ const g = this.g, T = TUNING.night, U = m.g.userData, P = g.player.body;
    if (U.mixer) U.mixer.update(dt);
    if (m.leaving){ m.leaving += dt; const sink = Math.max(0, m.leaving - T.dawnSec * .55) / (T.dawnSec * .45);
      m.g.position.set(m.body.x, m.body.y - Math.min(1, sink) * (m.K.h * (m.big || 1)), m.body.z);
      if (!m.smoked && m.leaving >= T.dawnSec * .55){ m.smoked = 1; g.particles.boneSmoke(m.body, (m.big || 1) * .6); }   /* a first wisp as the pile starts to sink */
      if (m.leaving >= T.dawnSec){ m.smoked = 0; if (!guest) this.kill(m); else g.particles.boneSmoke(m.body, m.big || 1); }
      return; }
    let moving = false;
    if (guest){ if (m.net){ const k = Math.min(1, dt * 10), ox = m.body.x, oz = m.body.z; m.body.x += (m.net[0] - m.body.x) * k; m.body.y += (m.net[1] - m.body.y) * k; m.body.z += (m.net[2] - m.body.z) * k; m.g.rotation.y = m.net[3]; moving = Math.hypot(m.body.x - ox, m.body.z - oz) > dt * .4; } }
    else {
      const ps = this.players(), p = ps.find(q => q.id === m.target) || nearest(m.body, ps).p;
      let vx = 0, vz = 0; m.riseT = Math.max(0, (m.riseT || 0) - dt);
      const pr = p && !m.riseT ? this.prowl(m, p, dt) : null;
      if (pr){ vx = pr[0]; vz = pr[1]; }
      else if (p && !m.riseT){ const dx = p.x - m.body.x, dz = p.z - m.body.z, d = Math.hypot(dx, dz);
        if (d > .7 && !m.body.kx){ vx = dx / d * m.stats.spd; vz = dz / d * m.stats.spd; } if (d > .01) m.g.rotation.y = Math.atan2(dx, dz); }
      m.body.vx = vx; m.body.vz = vz; moving = !!(vx || vz);
      const ox = m.body.x, oy = m.body.y, oz = m.body.z, r = m.body.step(g.world, dt); if (r.bumped && m.body.ground && !m.body.hits(g.world, m.body.x + vx * .15, m.body.y + 1.01, m.body.z + vz * .15)) m.body.vy = 6.5;   /* steps up a block like the player (never hops at a wall it can't climb: no bouncing round a house) */
      if (m.body.wet && !m.wasWet){ m.body.x = ox; m.body.y = oy; m.body.z = oz; m.body.wet = false; m.body.vx = m.body.vz = 0; moving = false; }   /* skeletons never wade in: they wait at the water's edge, moaning */
      m.wasWet = m.body.wet; if (m.body.wet){ this.leave(m); return; } }
    if (m.flash > 0) m.flash -= dt;
    /* a swing hits whoever is right next to it, on their own device (so a friend gets hurt in their own game) */
    m.biteT = Math.max(0, (m.biteT || 0) - dt);
    if (!m.riseT && Math.hypot(P.x - m.body.x, P.z - m.body.z) < .9 * (m.big || 1) && Math.abs(m.body.y - P.y) < 1.4){
      if (!m.biteT){ m.biteT = m.atkEvery || 1.5; U.want = 'attack'; U.play('attack'); m.swingT = .35; } }
    if (m.swingT > 0 && (m.swingT -= dt) <= 0 && Math.hypot(P.x - m.body.x, P.z - m.body.z) < 1.1 * (m.big || 1)) this.bite(m);   /* the club lands a moment into the swing */
    if (!m.riseT && !(m.swingT > 0) && U.want !== 'attack' || (U.want === 'attack' && m.biteT < (m.atkEvery || 1.5) - .9)){ const w = moving ? 'walk' : 'idle'; if (U.want !== w){ U.want = w; U.play(w); } }
    m.moanT = (m.moanT ?? 0) - dt; if (m.moanT <= 0){ m.moanT = T.moanMin + Math.random() * (T.moanMax - T.moanMin); const d = this.dist(m); if (d < T.moanRange) g.sound.mobCry('nightbone', 'moan', d); }
    m.g.position.set(m.body.x, m.body.y, m.body.z); m.g.scale.setScalar(m.flash > 0 ? 1.12 : 1); },

  /* Part 2 (owner 2026-12-17): a hunter that has stopped getting closer to its player (shut in a house, behind a fence) prowls
     instead: it walks to the front of the nearest shut door or gate, knocks every knockEvery s (the door rocks, never breaks),
     then wanders round the house and peeks in at a window, then comes back to knock. It never changes a block. Returns the
     walk [vx, vz] while prowling, or null to chase as usual. Host only (the knock is sent to friends as 'knock'). */
  prowl(m, p, dt){ const T = TUNING.night, W = this.g.world, d = Math.hypot(p.x - m.body.x, p.z - m.body.z);
    m.progT = (m.progT || 0) + dt;
    if (m.progT >= 1){ m.progT = 0; const better = d < (m.lastD ?? 1e9) - .4; m.lastD = d; m.stuck = better || d < 1.5 ? 0 : (m.stuck || 0) + 1; }
    if (!m.pw){ if ((m.stuck || 0) < T.prowlStuck) return null; m.pw = { phase: 'door', t: 0, knocks: 0, bump: 0 }; }
    const w = m.pw; w.t += dt;
    if (d < 1.6 || (w.t > 2 && !this.walled(m, p))){ m.pw = null; m.stuck = 0; m.lastD = d; return null; }   /* the way is open again (a door opened, they came out): chase */
    if (!w.goal){ const pick = w.phase === 'door' ? this.shutPiece(p, m, ['door', 'gate']) : w.phase === 'peek' ? this.shutPiece(p, m, ['window']) : null;
      if (pick){ w.goal = pick.stand; w.piece = pick.cell; }
      else { const a = Math.random() * Math.PI * 2, r = T.prowlR * (.5 + Math.random() * .5); w.goal = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }; w.piece = null; }
      w.t = 0; w.bump = 0; }
    const gx = w.goal.x - m.body.x, gz = w.goal.z - m.body.z, gd = Math.hypot(gx, gz);
    if (gd > .35 && w.t < 12 && w.bump < 1.5){ if (w.t > .3 && Math.hypot(m.body.x - (w.lx ?? 1e9), m.body.z - (w.lz ?? 1e9)) < m.stats.spd * dt * .08) w.bump += dt; w.lx = m.body.x; w.lz = m.body.z;   /* pressed on a wall or fence: try another spot soon */ m.g.rotation.y = Math.atan2(gx, gz); return [gx / gd * m.stats.spd * .75, gz / gd * m.stats.spd * .75]; }
    /* arrived (or gave up on that spot) */
    if (w.phase === 'door' && w.piece && gd <= .6){ const c = w.piece, cx = W.wx(c.x), cz = W.wx(c.z); m.g.rotation.y = Math.atan2(cx - m.body.x, cz - m.body.z);
      if (!BLOCKS[W.get(c.x, c.y, c.z)]?.piece || BLOCKS[W.get(c.x, c.y, c.z)].piece.open){ m.pw = null; m.stuck = 0; return null; }   /* someone opened it: in we go */
      w.knockT = (w.knockT ?? .4) - dt; if (w.knockT <= 0){ w.knockT = T.knockEvery; this.knock(m, c); if (++w.knocks >= T.knockN){ w.phase = 'peek'; w.goal = null; w.knocks = 0; } }
      return [0, 0]; }
    if (w.phase === 'peek' && w.piece && gd <= .6){ const c = w.piece; m.g.rotation.y = Math.atan2(W.wx(c.x) - m.body.x, W.wx(c.z) - m.body.z); w.look = (w.look || 0) + dt; if (w.look < T.peekSec) return [0, 0]; w.look = 0; }
    w.phase = w.phase === 'door' ? 'peek' : w.phase === 'peek' ? 'wander' : 'door'; w.goal = null; return [0, 0]; },
  /* is there a wall between this hunter and its player? (a straight line at knee and chest height meets a block) */
  walled(m, p){ const W = this.g.world, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const h of [.4, 1]){ a.set(m.body.x, m.body.y + h, m.body.z); b.set(p.x, p.y + h, p.z); if (W.lineHit(a, b) !== null) return true; } return false; },
  /* the nearest shut piece of these kinds near the player, and the spot in front of it on the hunter's side */
  shutPiece(p, m, kinds){ const W = this.g.world, R = Math.ceil(TUNING.night.prowlR), [px, py, pz] = W.cellOf(p.x, p.y + .05, p.z); let best = null;
    for (let x = px - R; x <= px + R; x++) for (let z = pz - R; z <= pz + R; z++) for (let y = py - 2; y <= py + 3; y++){
      const P = BLOCKS[W.get(x, y, z)]?.piece; if (!P || P.upper || P.open || !kinds.includes(P.kind)) continue;
      const [nx, nz] = P.kind === 'window' ? (P.f & 1 ? [1, 0] : [0, 1]) : normalOf(P.f);
      const sides = [[x + nx, z + nz], [x - nx, z - nz]].filter(([sx, sz]) => !W.solid(sx, y, sz) && !W.solid(sx, y + 1, sz));
      const far = sides.sort((u, v) => Math.hypot(W.wx(v[0]) - p.x, W.wx(v[1]) - p.z) - Math.hypot(W.wx(u[0]) - p.x, W.wx(u[1]) - p.z))[0];   /* the side away from the player (outside) */
      if (!far) continue; const sy = P.kind === 'window' ? y - 1 : y, dd = Math.hypot(W.wx(far[0]) - m.body.x, W.wx(far[1]) - m.body.z);
      if (!best || dd < best.dd) best = { dd, cell: { x, y, z }, stand: { x: W.wx(far[0]), z: W.wx(far[1]), y: sy } }; }
    return best; },
  /* one knock: the club swing, the door rocks, a hollow knock (friends see and hear it too) */
  knock(m, c, remote){ const g = this.g, U = m && m.g.userData; if (U){ U.want = 'attack'; U.play('attack'); }
    g.pieces && g.pieces.wobble(c.x, c.y, c.z); g.sound.piece && g.sound.piece('knock', g.world.center(c.x, c.y, c.z));
    if (!remote && g.net && g.net.on) g.net.send({ k: 'knock', x: c.x, y: c.y, z: c.z }); },

  /* what a beaten mob leaves where it fell; a hunter rolls the night loot table, the night card goes to whoever beat it */
  dropLoot(m, pos, byGuest){ const g = this.g;
    if (!m.hunter){ if (m.K.drop) g.drops.spawn(m.K.drop, pos.x, pos.y, pos.z); return; }
    for (const [id, n] of rollLoot(!!m.isBig, m.loot || 1, Math.random, TUNING.night)){
      if (id === 'card_nightbone'){ if (byGuest && g.net) g.net.send({ k: 'card', id: 'nightbone', to: byGuest }); else this.gotCard('nightbone', pos); }
      else if (id === 'bone_bundle') g.drops.spawn('bone_bundle', pos.x, pos.y, pos.z, { hop: TUNING.juice?.rareHop || 1.4 });
      else g.drops.spawn(id, pos.x, pos.y, pos.z, { n }); } },
  gotCard(id, pos){ const g = this.g, fresh = !cards.has(id); cards.own(id);
    if (g.floaters && pos) g.floaters.add(pos.clone ? pos.clone() : new THREE.Vector3(pos.x, pos.y + 1, pos.z), fresh ? 'การ์ดใหม่! New card!' : 'การ์ด Card', 'dmg crit', 1.2);
    g.sound.play && g.sound.play('pop'); }
};
