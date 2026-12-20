// Monster zones on the home island (v6, owner 2026-12-09; design/zones/zones-spec.md, mockups design/zones/).
// Ragnarok style: each kind lives in its own zone and, when beaten, comes back at a random free spot of that zone, never close to a player.
//   moss cubes in the moss forest, lava rocks on the volcano, corn critters in the corn field, water drops in the knee-deep upper creek.
// Each zone also has one mini-boss: the same critter, bigger (owner: "just bigger, add nothing"), tougher, slower, coming back after longer.
// Also here: the corn field (free corn for anyone: picking takes a plant back to a young one, watering grows it again; a fence round it), the scarecrow training dummy (wobbles, never falls),
// and the lava, which flows and glows: stepping on it costs lavaDamage hearts, a hot puff and a hop back to where you stood.
// Every number is TUNING.zone (tuning.js, admin.html).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TUNING } from '../data/tuning.js';
import { BLOCK } from '../world/voxel.js';
import { LAYOUT, zoneCells, fieldRow, topAt, cellKind } from './island-layout.js';
import { holdFence } from './fence-hold.js';

// who gets a beaten mini-boss's coins: hit it within bossAssistSec and stand within bossAssistRange cells of it now ('me' = this device)
export function bossHelpers(m, g, T = TUNING.zone, now = performance.now()){
  if (!(T.bossCoins > 0) || !m.helpers) return [];
  const W = g.world, range = Math.max(0, T.bossAssistRange) * (W?.bs || 1), out = [];
  for (const [id, at] of m.helpers){ if (now - at > Math.max(0, T.bossAssistSec) * 1000) continue;
    const pos = id === 'me' ? g.player?.body : g.net?.remotes?.get(id)?.pos; if (!pos) continue;
    if (Math.hypot(pos.x - m.body.x, pos.z - m.body.z) <= range) out.push(id); }
  return out;
}
const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
// zone -> the critter that lives there and the ground it never leaves
const ZONES = [
  { id: 'moss',  kind: 'moss',   home: (x, z) => inRect(LAYOUT.zones.moss.rect, x, z) && (cellKind(x, z) === 'land' || cellKind(x, z) === 'hill') },
  { id: 'lava',  kind: 'beetle', home: (x, z) => cellKind(x, z) === 'volcano' },
  { id: 'corn',  kind: 'spiky',  home: (x, z) => cellKind(x, z) === 'field' },
  { id: 'water', kind: 'jelly',  home: (x, z) => cellKind(x, z) === 'creek' && topAt(x, z) >= LAYOUT.shallow.bed }
];

export class Zones {
  constructor(game){
    this.g = game; const T = TUNING.zone, M = game.mobs;
    game.farm.wildAt = (x, z) => fieldRow(x, z);   /* free corn: picking takes it back to a young plant; farm.js grows it by TUNING.zone.cornStageSec / cornDryGrow (read live, so admin changes apply) */
    this.field = []; for (let z = 0; z < LAYOUT.size; z++) for (let x = 0; x < LAYOUT.size; x++) if (fieldRow(x, z)) this.field.push([x, z]);
    this.empty = new Map(); this.planted = false; this.lavaCd = 0; this.safe = null;
    // residents, in a fixed order so a friend's list matches the host's (mobs are synced by list position)
    for (const Z of ZONES){
      const cells = zoneCells(Z.id), lair = cells.filter(c => inRect(LAYOUT.zones[Z.id].lair, ...c)), n = Math.max(0, Math.round(T[Z.id] || 0));
      for (let i = 0; i < n; i++){
        const boss = i === 0 && T.bossOn, pool = boss && lair.length ? lair : cells, c = this.pick(pool) || pool[0]; if (!c) break;
        const m = M.add(c[0], c[1], { kind: Z.kind, respawn: T.respawnMin, roam: boss ? 6 : 8 }); if (!m) continue;
        m.zone = Z.id; m.stay = Z.home; m.pick = () => this.pick(pool); m.respawnFn = () => boss ? T.bossRespawnSec : T.respawnMin + Math.random() * Math.max(0, T.respawnMax - T.respawnMin);
        if (boss){ m.boss = true; m.big = T.bossScale; m.speedK = T.bossSpeed; m.maxHp = m.hp = Math.round(m.K.hp * T.bossHp); M.place(m); }
      }
    }
    // the scarecrow: a training dummy in the corn field
    const [sx, sz] = LAYOUT.field.scarecrow; this.dummy = M.add(sx, sz, { kind: 'dummy', respawn: 1e9, roam: 0 });
    if (this.dummy){ this.dummy.body.x += .5; this.dummy.body.z += .5; this.dummy.g.rotation.y = 0; }   /* in the very middle of the clearing, facing south (the gate you come in by) */
    this.fence = fieldFence(game.world); game.scene.add(this.fence); this.fence.add(fieldProps(game.world));
    // the lava's warm light on the rock round the crater and the pool (brighter at night, flickering)
    const W = game.world, V = LAYOUT.volcano, at = (x, z) => new THREE.Vector3(W.wx(x), topAt(Math.round(x), Math.round(z)) + 1.2, W.wx(z));
    this.lavaLights = [at(V.peak[0], V.peak[1]), at((V.pool[0] + V.pool[1]) / 2, (V.pool[2] + V.pool[3]) / 2)].map(p => { const l = new THREE.PointLight('#ff7a2a', 0, 8, 1.6); l.position.copy(p); game.scene.add(l); return l; });
  }
  dispose(){ (this.lavaLights || []).forEach(l => l.removeFromParent()); this.fence && this.fence.removeFromParent(); }
  // a random cell of the pool that no player stands near and no other critter sits on
  pick(pool){
    const g = this.g, W = g.world, T = TUNING.zone, P = g.player && g.player.body, peers = g.net && g.net.remotes ? [...g.net.remotes.values()].map(r => r.pos).filter(Boolean) : [];
    const far = (x, z) => { const wx = W.wx(x), wz = W.wx(z); if (P && Math.hypot(wx - P.x, wz - P.z) < T.playerClear) return false; for (const p of peers) if (p && p.x !== undefined && Math.hypot(wx - p.x, wz - p.z) < T.playerClear) return false; return true; };
    const free = (x, z) => !g.mobs.list.some(o => !o.dead && o.body && Math.hypot(o.body.x - W.wx(x), o.body.z - W.wx(z)) < 1.5);
    for (let k = 0; k < 24 && pool.length; k++){ const c = pool[Math.random() * pool.length | 0]; if (W.top(c[0], c[1]) && far(...c) && free(...c)) return c; }
    return null;
  }
  /* the corn field fence holds (owner 2026-12-18: everyone walked through it): the player and the critters stop at the rails and go in and out
     by the two gates. The fence is a drawn mesh, so it is held here like the pier's rope rails; a body whose feet are 1.5 above the field
     ground (on a hay bale, say) is over it, the same height the built fence pieces stop walking at. */
  holdFieldFence(g, W){ const F = LAYOUT.field, top = (this.fenceY ??= topAt(F.rect[0], F.rect[2])) + 1.5, H = W.H0;
    const hold = B => { if (!B) return; const o = B.fenceLast, x = B.x + H, z = B.z + H; B.fenceLast = [x, z];
      if (!o || B.y >= top || Math.hypot(x - o[0], z - o[1]) > 1.5) return;   /* a warp, respawn or seat move is a jump, not a step through the rails */
      const [nx, nz] = holdFence(o[0], o[1], x, z, F.rect, F.gates); if (nx === x && nz === z) return;
      B.x = nx - H; B.z = nz - H; if (nx !== x) B.vx = 0; if (nz !== z) B.vz = 0; B.fenceLast = [nx, nz]; };
    hold(g.player.body); for (const m of g.mobs ? g.mobs.list : []) if (m.body && !m.dead) hold(m.body); }
  // the host's reward for a beaten mini-boss: a handful of its kind's drop, and coins for EVERY player who hit it in the last bossAssistSec
  // and still stands within bossAssistRange cells (bug hunt 2 economy, owner 2026-12-20: "ทุกคนที่ช่วยตีได้รางวัล"; before, only the host's own last hit paid)
  down(m){ if (!m.boss) return; const T = TUNING.zone, g = this.g, p = m.body;
    if (m.K.drop) g.drops.spawn(m.K.drop, p.x, p.y + .5, p.z, { n: Math.max(0, T.bossDrops | 0) });
    for (const id of bossHelpers(m, g, T)){ if (id === 'me') g.coins.add(T.bossCoins, 'miniboss_' + m.zone); else g.net?.send({ k: 'coins', to: id, n: T.bossCoins, why: 'miniboss_' + m.zone, uid: g.net.id + ':' + m.zone + ':' + (this.awards = (this.awards || 0) + 1) + ':' + Date.now() }); }
    m.helpers = null;
    g.particles.burst(new THREE.Vector3(p.x, p.y + .6, p.z), { color: '#ffd21f', n: 18, shape: 'star', speed: 5 }); g.track('miniboss_defeat', { zone: m.zone, mob: m.kind }); }
  update(dt, t){
    const g = this.g, W = g.world, T = TUNING.zone, owner = !(g.net && g.net.guest);
    this.holdFieldFence(g, W);
    // the corn field: plant it once (after the save's crops are back), then a picked plant grows back from stubble
    if (owner && !this.planted){ const F = g.farm, R = [64, 87, 40, 51];   /* a save from an older field layout (it covered all of R): put its soil back the way this layout wants it */
      for (const c of [...F.crops.values()]) if (c.type === 'corn' && inRect(R, c.x, c.z) && !fieldRow(c.x, c.z)){ F.remove(c); F.share(c.x, c.y, c.z, 'crop', { type: 'corn', stage: -1 }); }
      const lk = W.lock; W.lock = null;   /* the field is locked now; this is the layout putting its soil right, not digging */
      for (let z = R[2]; z <= R[3]; z++) for (let x = R[0]; x <= R[1]; x++){ const row = fieldRow(x, z), y0 = topAt(x, z) - 1;
        for (let y = y0 - 1; y <= y0 + 1; y++){ const b = W.get(x, y, z), soil = b === BLOCK.farmland || b === BLOCK.farmwet;
          if (!row && soil) W.set(x, y, z, y > y0 ? BLOCK.air : BLOCK.grass);
          if (row && y === y0 && b === BLOCK.grass) W.set(x, y, z, BLOCK.farmland); } }
      W.lock = lk; }
    if (owner){ const F = g.farm;
      for (const [x, z] of this.field){ const y = topAt(x, z) - 1, b = W.get(x, y, z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet){ this.empty.delete(x + ',' + z); continue; }
        if (F.at(x, y, z) || W.get(x, y + 1, z)){ this.empty.delete(x + ',' + z); continue; }
        const k = x + ',' + z, left = this.planted ? (this.empty.has(k) ? this.empty.get(k) - dt : T.cornRegrowSec) : 0;
        if (left <= 0){ if (F.plant(x, y, z, 'corn', this.planted ? 1 : 3)) F.share(x, y, z, 'crop', F.at(x, y, z)); this.empty.delete(k); } else this.empty.set(k, left); }
      this.planted = true; }
    // lava: a hot puff and a hop back to the last safe footing
    const night = (g.day && g.day.night) || 0; this.lavaLights.forEach((l, i) => l.intensity = (T.lavaLight + night * T.lavaLight * 2) * (.85 + Math.sin(t * 5.1 + i * 2) * .1 + Math.sin(t * 13 + i) * .05));
    const P = g.player.body; this.lavaCd -= dt;
    if (P.ground){ const x = Math.round(P.x + W.H0), z = Math.round(P.z + W.H0), under = W.get(x, Math.round(P.y) - 1, z);
      if (under === BLOCK.lava){ if (this.lavaCd <= 0 && this.safe){ this.lavaCd = T.lavaCooldown; P.x = this.safe[0]; P.z = this.safe[1]; P.y = this.safe[2] + .05; P.vy = 5; P.vx = P.vz = 0;
          g.particles.burst(new THREE.Vector3(W.wx(x), Math.round(P.y), W.wx(z)), { color: '#FFB347', n: 12, speed: 2.5, up: 2 }); g.particles.burst(new THREE.Vector3(W.wx(x), Math.round(P.y) + .4, W.wx(z)), { color: '#F5E6D3', n: 8, speed: 1.5, up: 2.5 });
          g.player.hurt(Math.max(0, T.lavaDamage | 0), 'lava'); g.hud.say(g.t('lava_hot'), 1800); } }
      else this.safe = [P.x, P.z, P.y]; }
    // the scarecrow wobbles back to upright after a hit
    const D = this.dummy; if (D && D.g){ D.wv = (D.wv || 0) + (-(D.wa || 0) * 60 - (D.wv || 0) * 5) * dt; D.wa = Math.max(-.45, Math.min(.45, (D.wa || 0) + D.wv * dt)); D.g.rotation.z = D.wa; D.g.rotation.x = D.wa * .4; }
  }
}

// the fence round the corn field: oak posts and two rails on the field's edge, taller gate posts with sun-gold caps beside the two gates
function fieldFence(W){
  const F = LAYOUT.field, [x0, x1, z0, z1] = F.rect, parts = [], y0 = topAt(x0, z0);
  const put = (geo, col, x, y, z, ry = 0) => { geo.rotateY(ry); geo.translate(x, y, z); const c = new THREE.Color(col), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); parts.push(geo.index ? geo.toNonIndexed() : geo); };
  const gate = (x, z) => F.gates.some(r => inRect(r, x, z));
  const edge = (ax, az, bx, bz, cellOf) => {   // one side, a post at every cell corner, rails over cells that are not a gate
    const n = Math.round(Math.hypot(bx - ax, bz - az)), ux = (bx - ax) / n, uz = (bz - az) / n, ry = Math.abs(ux) > .5 ? 0 : Math.PI / 2;
    for (let i = 0; i <= n; i++){ const px = ax + ux * i, pz = az + uz * i, gp = (i > 0 && gate(...cellOf(i - 1))) !== (i < n && gate(...cellOf(i)));
      if (gp){ put(new THREE.BoxGeometry(.22, 1.1, .22), '#B57A4E', W.wx(px), y0 + .55, W.wx(pz)); put(new THREE.SphereGeometry(.15, 10, 8), '#FFC94D', W.wx(px), y0 + 1.15, W.wx(pz)); }
      else if (!(i > 0 && i < n && gate(...cellOf(i - 1)) && gate(...cellOf(i)))) put(new THREE.BoxGeometry(.16, .72, .16), '#B57A4E', W.wx(px), y0 + .36, W.wx(pz));   /* no post in the middle of a gate */
      if (i < n && !gate(...cellOf(i))) for (const h of [.3, .58]){ put(new THREE.BoxGeometry(1, .1, .07), '#B57A4E', W.wx(px + ux * .5), y0 + h, W.wx(pz + uz * .5), ry);
        put(new THREE.BoxGeometry(1, .025, .07), '#E0A86C', W.wx(px + ux * .5), y0 + h + .06, W.wx(pz + uz * .5), ry); } } };
  const a = x0 - .5, b = x1 + .5, c = z0 - .5, d = z1 + .5;
  edge(a, c, b, c, i => [x0 + i, z0]); edge(a, d, b, d, i => [x0 + i, z1]); edge(a, c, a, d, i => [x0, z0 + i]); edge(b, c, b, d, i => [x1, z0 + i]);
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })); m.castShadow = m.receiveShadow = true; m.name = 'field-fence'; return m;
}

// round the corn field: straw bales (two stacked here and there), wooden crates and leafy bushes, chunky toy props on the new grass
function fieldProps(W){
  const P = LAYOUT.field.props, parts = [], put = (geo, col, x, y, z, ry = 0) => { geo.rotateY(ry); geo.translate(x, y, z); const c = new THREE.Color(col), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (geo.attributes.uv) geo.deleteAttribute('uv'); parts.push(geo.index ? geo.toNonIndexed() : geo); };
  const at = (x, z) => [W.wx(x), topAt(x, z), W.wx(z)], spin = (x, z) => ((x * 7 + z * 13) % 5 - 2) * .12;
  P.hay.forEach(([x, z, lv, ry]) => { const X = W.wx(x), Z = W.wx(z), y = topAt(Math.round(x), Math.round(z)) + .3 + lv * .58;   /* a bale lies long side across, two cords round it */
    put(new RoundedBoxGeometry(1, .58, .64, 3, .12), '#F2C14E', X, y, Z, ry);
    for (const s of [-.26, .26]) put(new THREE.BoxGeometry(.06, .6, .66), '#B57A4E', X + Math.cos(ry) * s, y, Z - Math.sin(ry) * s, ry); });
  P.crates.forEach(([x, z], i) => { const [X, Y, Z] = at(x, z), ry = spin(x, z); put(new RoundedBoxGeometry(.7, .7, .7, 2, .06), '#E0A86C', X, Y + .35, Z, ry);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(.72, .1, .1), '#B57A4E', X, Y + .35 + s * .27, Z + .32 * Math.cos(ry), ry);
    if (!i) put(new RoundedBoxGeometry(.6, .5, .6, 2, .06), '#E0A86C', X + .05, Y + .95, Z, ry + .5); });
  P.bushes.forEach(([x, z]) => { const [X, Y, Z] = at(x, z), ry = spin(x, z);
    put(new RoundedBoxGeometry(.9, .7, .9, 2, .14), '#5FA552', X, Y + .35, Z, ry); put(new RoundedBoxGeometry(.6, .5, .6, 2, .12), '#6BAF5D', X + .18, Y + .78, Z - .1, ry + .4); });
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 })); m.castShadow = m.receiveShadow = true; m.name = 'field-props'; return m;
}
