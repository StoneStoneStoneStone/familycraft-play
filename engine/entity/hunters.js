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
import { plan, standCell } from './night-path.js';
import { breakHits, crackStage, pickSpot } from './house-damage.js';
import { WallCracks } from '../world/wall-cracks.js';
import { tint } from './player.js';

/* the kind's fixed parts (its numbers come from the night mode when it rises) */
export const NIGHTBONE = { hp: 8, speed: 2.6, hop: false, drop: null, r: .3, h: 1.1, sight: 99, respawn: 1e9, roam: 999, look: 'skeleton', hunter: true, top: '#F2E6CF', base: '#F2E6CF', dark: '#8A5A2E' };
const SEA_Y = 0;   // world.top is above the sea surface on land; a spot lower than this + .4 is water

/* the Settings mode on this device ('off' | 'easy' | 'normal' | 'hard'); in a shared game only the host's counts */
export function nightMode(){ try { return localStorage.getItem('fc-night') || 'normal'; } catch(e){ return 'normal'; } }
export function setNightMode(v){ try { localStorage.setItem('fc-night', v); } catch(e){} }
export const nightNow = () => modeOf(nightMode(), TUNING.night);

export const HunterMethods = {
  /* everyone playing in this room: me + friends (net.js remotes), as { id, x, y, z } */
  players(){ const g = this.g, P = g.player.body, me = { id: g.net && g.net.on ? g.net.id : 'me', x: P.x, y: P.y, z: P.z }, out = g.player.down ? [] : [me];
    for (const r of g.net && g.net.on ? g.net.remotes.values() : []) if (!r.down && r.s && (!r.s.rm || r.s.rm === g.room.id)) out.push({ id: r.id, x: r.pos.x, y: r.pos.y, z: r.pos.z });
    return out; },

  /* host, every frame on the island: start hunters for players still short of theirs, send them home at dawn */
  hunt(dt){ const g = this.g, T = TUNING.night, mode = nightNow(), on = !!(g.day && g.day.on) && huntHour(g.day.h, T.from, T.to) && mode.per > 0;
    const live = this.list.filter(m => m.hunter && !m.dead && !m.leaving);
    if (!on){ live.forEach(m => this.leave(m)); this.huntT = 3; return; }
    const ps = this.players();
    for (const m of live) if (!ps.some(p => p.id === m.target)){
      m.target = nearest(m.body, ps).p?.id ?? null; m.nav = null; m.swingT = 0;
    }
    if (g.talking || !ps.length) return;
    this.huntT = (this.huntT ?? 3) - dt; if (this.huntT > 0) return; this.huntT = Math.max(2, mode.every / Math.max(1, ps.length));
    const pid = needHunter(ps, live, mode); if (!pid) return; const p = ps.find(q => q.id === pid);
    if (p.id === (g.net?.on ? g.net.id : 'me') && (g.player.shieldT || 0) > 0) return;   /* just got up after a knock-out: a moment's peace */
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
    m.biteT = 1; m.moanT = T.moanMin * Math.random(); m.riseT = T.riseSec; m.g.userData.want = 'rise'; m.g.userData.play('rise');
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
      const pr = p && !m.riseT ? this.seek(m, p, dt) : null;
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
    if (g.player.down) m.swingT = 0;
    else if (!m.riseT && Math.hypot(P.x - m.body.x, P.z - m.body.z) < .9 * (m.big || 1) && Math.abs(m.body.y - P.y) < 1.4){
      if (!m.biteT){ m.biteT = m.atkEvery || 1.5; U.want = 'attack'; U.play('attack'); m.swingT = .35; } }
    if (m.swingT > 0 && (m.swingT -= dt) <= 0 && Math.hypot(P.x - m.body.x, P.z - m.body.z) < 1.1 * (m.big || 1)) this.bite(m);   /* the club lands a moment into the swing */
    if (!m.riseT && !(m.swingT > 0) && U.want !== 'attack' || (U.want === 'attack' && m.biteT < (m.atkEvery || 1.5) - .9)){ const w = moving ? 'walk' : 'idle'; if (U.want !== w){ U.want = w; U.play(w); } }
    m.moanT = (m.moanT ?? 0) - dt; if (m.moanT <= 0){ m.moanT = T.moanMin + Math.random() * (T.moanMax - T.moanMin); const d = this.dist(m); if (d < T.moanRange) g.sound.mobCry('nightbone', 'moan', d); }
    m.g.position.set(m.body.x, m.body.y, m.body.z); m.g.scale.setScalar(m.flash > 0 ? 1.12 : 1); },

  /* Part 2 (owner 2026-12-17, refined same day: "find a way in to the player first; only when there is truly no way in, walk,
     hit, walk, hit, with the sound of the house being hit"). While a wall stands between a hunter and its player it plans a
     way on the block grid (engine/entity/night-path.js: steps up one block, never over a fence or a shut gate) and follows it
     through any gap or open door. With no way in it lays siege: walks to a spot by the house, knocks on a shut door (knockN
     times, every knockEvery s, the door rocks), peeks in at a window (peekSec), or hits the wall siegeHits times (every
     siegeHitEvery s, dust and a thwack), then walks to another spot. It never changes a block. Returns the walk [vx, vz], or
     null to chase straight. Host only (knocks and hits are sent to friends). */
  seek(m, p, dt){ const T = TUNING.night, W = this.g.world, d = Math.hypot(p.x - m.body.x, p.z - m.body.z), n = m.nav || (m.nav = { t: 99, mode: null, wallT: 0 });
    n.t += dt; n.wallT -= dt;
    if (d < 1.6 && Math.abs(p.y - m.body.y) < 1.4){ m.nav = null; return null; }   /* right by them: swing */
    if (n.wallT <= 0){ n.wallT = .25; n.walled = this.walled(m, p); if (!n.walled){ n.mode = null; n.route = null; } }
    if (!n.walled) return null;   /* nothing in the way: straight at them */
    if (!n.mode || n.t >= T.pathEvery || n.redo){ n.t = 0; n.redo = false; const r = this.planTo(m, p);
      if (r && r.path){ n.mode = 'path'; n.route = r.path; n.i = 0; n.act = null; }
      else if (r && r.spots.length){ n.plan = r; if (n.mode !== 'siege' || !n.route){ n.mode = 'siege'; this.nextSpot(m, n); } }
      else if (!r) { if (!n.mode) return null; }
      else { n.mode = null; return null; } }
    if (n.act) return this.act(m, n, dt);
    if (!n.route) return [0, 0];
    /* walk the route, cell centre to cell centre */
    while (n.i < n.route.length && Math.hypot(W.wx(n.route[n.i].x) - m.body.x, W.wx(n.route[n.i].z) - m.body.z) < .22) n.i++;
    if (n.i >= n.route.length){ if (n.mode === 'siege' && n.spot){ n.act = { t: 0, hits: 0, hitT: .35 }; return [0, 0]; } n.redo = true; return null; }
    const c = n.route[n.i], gx = W.wx(c.x) - m.body.x, gz = W.wx(c.z) - m.body.z, gd = Math.hypot(gx, gz) || 1, spd = m.stats.spd * (n.mode === 'siege' ? .8 : 1);
    n.slow = Math.hypot(m.body.x - (n.lx ?? 1e9), m.body.z - (n.lz ?? 1e9)) < spd * dt * .1 ? (n.slow || 0) + dt : 0; n.lx = m.body.x; n.lz = m.body.z;
    if (n.slow > 1.5){ n.slow = 0; n.redo = true; }   /* blocked (a friend, a new block): plan again */
    m.g.rotation.y = Math.atan2(gx, gz); return [gx / gd * spd, gz / gd * spd]; },
  /* plan from the hunter's cell to the player's (null while either is in mid-air) */
  planTo(m, p){ const W = this.g.world, w = { solid: (x, y, z) => W.solid(x, y, z), tall: (x, y, z) => !!(BLOCKS[W.get(x, y, z)] || {}).tall };
    const a = W.cellOf(m.body.x, m.body.y + .05, m.body.z), b = W.cellOf(p.x, p.y + .05, p.z), from = standCell(w, ...a), to = standCell(w, ...b);
    return from && to ? plan(w, from, to, { wallR: TUNING.night.prowlR }) : null; },
  /* the next place to stand by the house: knock on a shut door first, peek in at a window, then hit the walls (pickSpot in
     house-damage.js: walls before doors and windows, finish a hole it started, every other visit back to the most cracked
     block, softer blocks more often, never a block another skeleton is on) */
  nextSpot(m, n){ const W = this.g.world, T = TUNING.night, sp = n.plan.spots, kindOf = s => (BLOCKS[W.get(s.wall.x, s.wall.y, s.wall.z)] || {}).piece, K = w => w.x + ',' + w.y + ',' + w.z;
    const recent = n.recent || (n.recent = []), go = (s, hit) => { n.spot = s; n.hitIt = hit; recent.push(s.wall); if (recent.length > 2) recent.shift(); n.route = n.plan.pathTo(s) || []; n.i = 0; n.act = null; };
    const door = !n.knocked && sp.find(s => { const P = kindOf(s); return P && (P.kind === 'door' || P.kind === 'gate') && !P.open; });
    if (door){ n.knocked = true; return go(door, false); }
    const win = !n.peeked && sp.find(s => kindOf(s)?.kind === 'window'); if (win){ n.peeked = true; return go(win, false); }
    const claimed = new Set(this.list.filter(o => o !== m && o.hunter && !o.dead && o.nav && o.nav.spot).map(o => K(o.nav.spot.wall)));
    n.turn = (n.turn || 0) + 1;
    const s = pickSpot(sp, w => { const id = W.get(w.x, w.y, w.z), b = BLOCKS[id] || {}, e = this.dmg.get(W.idx(w.x, w.y, w.z));
      return { piece: !!b.piece, hard: b.hard, frac: e && e.id === id ? e.h / breakHits(b.hard, T) : 0, claimed: claimed.has(K(w)), recent: recent.some(r => K(r) === K(w)) }; }, { focus: n.turn % 2 === 0 });
    if (Math.random() < .2){ n.knocked = false; n.peeked = false; }   /* comes back to knock and peek now and then */
    if (!s){ n.spot = null; n.route = []; return; }
    go(s, true); },
  /* at a spot: knock on a door, peek in at a window or hit the block, then move on. A door or window only takes damage when
     the skeleton picked it to hit (nothing else left to break) */
  act(m, n, dt){ const T = TUNING.night, W = this.g.world, c = n.spot.wall, a = n.act, id = W.get(c.x, c.y, c.z), P = (BLOCKS[id] || {}).piece;
    m.g.rotation.y = Math.atan2(W.wx(c.x) - m.body.x, W.wx(c.z) - m.body.z); a.t += dt;
    if (!W.solid(c.x, c.y, c.z)){ n.act = null; n.redo = true; n.route = null; return [0, 0]; }   /* opened or broken: maybe a way in now */
    if (P && P.kind === 'window' && !n.hitIt){ if (a.t >= T.peekSec) this.nextSpot(m, n); return [0, 0]; }
    const door = P && (P.kind === 'door' || P.kind === 'gate'), every = door ? T.knockEvery : T.siegeHitEvery, times = door ? T.knockN : T.siegeHits;
    a.hitT -= dt; if (a.hitT <= 0){ a.hitT = every; if (door) this.knock(m, c, false, n.hitIt); else this.bash(m, c); if (++a.hits >= times){ a.hitT = 1e9; a.done = a.t + .7; } }
    if (a.done && a.t >= a.done) this.nextSpot(m, n);
    return [0, 0]; },
  /* is there a wall between this hunter and its player? (a straight line at knee and chest height meets a block) */
  walled(m, p){ const W = this.g.world, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const h of [.4, 1]){ a.set(m.body.x, m.body.y + h, m.body.z); b.set(p.x, p.y + h, p.z); if (W.lineHit(a, b) !== null) return true; } return false; },
  /* one knock: the club swing, the door rocks, a hollow knock (friends see and hear it too) */
  knock(m, c, remote, hurt){ const g = this.g, U = m && m.g.userData; if (U){ U.want = 'attack'; U.play('attack'); }
    g.pieces && g.pieces.wobble(c.x, c.y, c.z); g.sound.piece && g.sound.piece('knock', g.world.center(c.x, c.y, c.z));
    if (hurt && !remote) this.hurtBlock(m, c);   /* nothing else left to break: the door takes it */
    if (!remote && g.net && g.net.on) g.net.send({ k: 'knock', x: c.x, y: c.y, z: c.z }); },

  /* one hit on a wall: the club swing, a puff of dust off the block and a heavy thwack (the house never breaks) */
  bash(m, c, remote, from, st){ const g = this.g, U = m && m.g.userData, pos = g.world.center(c.x, c.y, c.z); if (U){ U.want = 'attack'; U.play('attack'); }
    const f = m ? m.body : from; if (f && f.x !== undefined) pos.lerp(new THREE.Vector3(f.x, pos.y, f.z), .45);   /* the face of the block it hit */
    const b = BLOCKS[g.world.get(c.x, c.y, c.z)] || {}; g.particles.burst(pos, { color: b.piece ? '#CDB892' : tint(b.id), n: 9, speed: 1.7 }); g.sound.piece && g.sound.piece('bash', pos);
    if (remote){ if (st !== undefined) this.cracks.set(c.x, c.y, c.z, st); return; }
    const s = this.hurtBlock(m, c);
    if (g.net && g.net.on) g.net.send({ k: 'bash', x: c.x, y: c.y, z: c.z, s, mx: m ? +m.body.x.toFixed(2) : undefined, mz: m ? +m.body.z.toFixed(2) : undefined }); },
  /* host: one hit's damage on a block (a big skeleton hits bigBash times as hard); shows the crack stage, breaks it when done */
  hurtBlock(m, c){ const g = this.g, W = g.world, T = TUNING.night, id = W.get(c.x, c.y, c.z), b = BLOCKS[id] || {}, need = breakHits(b.hard, T), i = W.idx(c.x, c.y, c.z);
    if (!Number.isFinite(need) || !b.solid) return -1;
    let e = this.dmg.get(i); if (!e || e.id !== id){ e = { id, h: 0 }; this.dmg.set(i, e); }
    e.h += m && m.big ? T.bigBash : 1; const st = crackStage(e.h, need);
    if (e.h >= need){ this.dmg.delete(i); this.breakWall(c, b); return -1; }
    this.cracks.set(c.x, c.y, c.z, st); return st; },
  /* host: a block gives way (a door goes with its other half): chunks, the crumble, it drops as an item; the world edit is shared and saved like any break */
  breakWall(c, b){ const g = this.g, W = g.world, p = W.center(c.x, c.y, c.z), cells = [[c.x, c.y, c.z]];
    if (b.piece && b.piece.kind === 'door'){ const oy = b.piece.upper ? c.y - 1 : c.y + 1; if ((BLOCKS[W.get(c.x, oy, c.z)] || {}).piece?.kind === 'door') cells.push([c.x, oy, c.z]); }
    for (const [x, y, z] of cells){ const was = W.get(x, y, z); W.set(x, y, z, 0); this.cracks.set(x, y, z, -1); g.bus.emit('block_break', { x, y, z, b: 0, was }); }
    g.deco && g.deco.clear(c.x, c.z);
    g.particles.bigChunks && g.particles.bigChunks(p, b.piece ? '#d29a5c' : tint(b.id), 6, .8); g.particles.burst(p, { color: b.piece ? '#d29a5c' : tint(b.id), n: 8, speed: 2.5 });
    g.sound.crumble && g.sound.crumble(b.id, false);
    const item = typeof b.drop === 'function' ? b.drop() : b.drop === undefined ? b.id : b.drop; if (item && g.drops) g.drops.spawn(item, p.x, p.y, p.z); },
  /* every frame, host and friends: cracks follow the world, gone by day; the host forgets the damage at dawn */
  houseTick(dt){ const g = this.g, T = TUNING.night, night = !!(g.day && g.day.on) && huntHour(g.day.h, T.from, T.to);
    if (!this.cracks) this.cracks = new WallCracks(g); this.cracks.update(dt, night); if (!night && this.dmg.size) this.dmg.clear(); },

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
