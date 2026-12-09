// Monster zones on the home island (v6, owner 2026-12-09; design/zones/zones-spec.md, mockups design/zones/).
// Ragnarok style: each kind lives in its own zone and, when beaten, comes back at a random free spot of that zone, never close to a player.
//   moss cubes in the moss forest, lava rocks on the volcano, corn critters in the corn field, water drops in the knee-deep upper creek.
// Each zone also has one mini-boss: the same critter, bigger (owner: "just bigger, add nothing"), tougher, slower, coming back after longer.
// Also here: the corn field (rows of real corn that grow back after picking), the scarecrow training dummy (wobbles, never falls),
// and the lava, which flows and glows: stepping on it costs lavaDamage hearts, a hot puff and a hop back to where you stood.
// Every number is TUNING.zone (tuning.js, admin.html).
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { BLOCK, lavaTick } from '../world/voxel.js';
import { LAYOUT, zoneCells, fieldRow, topAt, cellKind } from './island-layout.js';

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
    game.farm.CROPS.corn.grow = T.cornStageSec; game.farm.wildAt = (x, z) => fieldRow(x, z);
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
    // the lava's warm light on the rock round the crater and the pool (brighter at night, flickering)
    const W = game.world, V = LAYOUT.volcano, at = (x, z) => new THREE.Vector3(W.wx(x), topAt(Math.round(x), Math.round(z)) + 1.2, W.wx(z));
    this.lavaLights = [at(V.peak[0], V.peak[1]), at((V.pool[0] + V.pool[1]) / 2, (V.pool[2] + V.pool[3]) / 2)].map(p => { const l = new THREE.PointLight('#ff7a2a', 0, 8, 1.6); l.position.copy(p); game.scene.add(l); return l; });
  }
  dispose(){ (this.lavaLights || []).forEach(l => l.removeFromParent()); }
  // a random cell of the pool that no player stands near and no other critter sits on
  pick(pool){
    const g = this.g, W = g.world, T = TUNING.zone, P = g.player && g.player.body, peers = g.net && g.net.remotes ? [...g.net.remotes.values()].map(r => r.pos).filter(Boolean) : [];
    const far = (x, z) => { const wx = W.wx(x), wz = W.wx(z); if (P && Math.hypot(wx - P.x, wz - P.z) < T.playerClear) return false; for (const p of peers) if (p && p.x !== undefined && Math.hypot(wx - p.x, wz - p.z) < T.playerClear) return false; return true; };
    const free = (x, z) => !g.mobs.list.some(o => !o.dead && o.body && Math.hypot(o.body.x - W.wx(x), o.body.z - W.wx(z)) < 1.5);
    for (let k = 0; k < 24 && pool.length; k++){ const c = pool[Math.random() * pool.length | 0]; if (W.top(c[0], c[1]) && far(...c) && free(...c)) return c; }
    return null;
  }
  // the host's reward for a beaten mini-boss: a handful of its kind's drop and some coins for whoever beat it
  down(m, local){ if (!m.boss) return; const T = TUNING.zone, g = this.g, p = m.body;
    if (m.K.drop) g.drops.spawn(m.K.drop, p.x, p.y + .5, p.z, { n: Math.max(0, T.bossDrops | 0) });
    if (local && T.bossCoins > 0) g.coins.add(T.bossCoins, 'miniboss_' + m.zone);
    g.particles.burst(new THREE.Vector3(p.x, p.y + .6, p.z), { color: '#ffd21f', n: 18, shape: 'star', speed: 5 }); g.track('miniboss_defeat', { zone: m.zone, mob: m.kind }); }
  update(dt, t){
    const g = this.g, W = g.world, T = TUNING.zone, owner = !(g.net && g.net.guest);
    // the corn field: plant it once (after the save's crops are back), then a picked plant grows back from stubble
    if (owner){ const F = g.farm;
      for (const [x, z] of this.field){ const y = topAt(x, z) - 1, b = W.get(x, y, z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet){ this.empty.delete(x + ',' + z); continue; }
        if (F.at(x, y, z) || W.get(x, y + 1, z)){ this.empty.delete(x + ',' + z); continue; }
        const k = x + ',' + z, left = this.planted ? (this.empty.has(k) ? this.empty.get(k) - dt : T.cornRegrowSec) : 0;
        if (left <= 0){ if (F.plant(x, y, z, 'corn', this.planted ? 0 : 3)) F.share(x, y, z, 'crop', F.at(x, y, z)); this.empty.delete(k); } else this.empty.set(k, left); }
      this.planted = true; }
    // lava: a hot puff and a hop back to the last safe footing
    lavaTick(t); const night = (g.day && g.day.night) || 0; this.lavaLights.forEach((l, i) => l.intensity = (T.lavaLight + night * T.lavaLight * 2) * (.85 + Math.sin(t * 5.1 + i * 2) * .1 + Math.sin(t * 13 + i) * .05));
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
