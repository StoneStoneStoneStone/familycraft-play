// The player: movement, aiming at blocks, digging (hold), using the held item (place / eat), fighting,
// hearts and damage. Rooms can change the rules through `game.rules` (build, damage).
//
// Aiming: the block under the mouse (desktop), the block at the screen centre (first person), the block
// the player tapped (phones), or else the block just in front of the feet. Reach is 4.5 blocks.
import { vibrate } from '../rooms/dungeon/audio.js';
import { mobColor } from './things.js';
import { CROPS, cropModel, liftCrop, placeLift } from '../world/farm.js';
import { applyDef, critChance, currentWear, gearBonus, maxStamina, playerStats, rollDodge } from '../data/gear.js';
import { TUNING } from '../data/tuning.js';
import * as THREE from 'three';
import { Body, SEA } from '../physics/body.js';
import { ITEMS, toolTier, sickleCells } from '../items/items.js';
import { BLOCKS, BLOCK } from '../world/voxel.js';
import { angDiff } from '../core/core.js';
import { levelAt, maxLevelFor, cellsFor, swingProfile } from './charge.js';
import { BuildGuide } from './build-guide.js';
import { harvestAction, keepCell, sickleRow } from '../world/harvest.js';
import { pieceName, facingFor } from '../world/piece-ids.js';
/* charge swing comes with the new family, which everyone plays since 2026-12-05; game.html?fam=old brings back the old models and hold-to-dig */
/* how fast the held item digs a block: its own tool fast, any other tool slow, a sword very slow (owner 2026-12-10: the sword can cut blocks too, just not worth it) */
const digSpeed = (it, b) => it.tool && it.tool === b.tool ? (it.dig || 4) : it.kind === 'sword' ? (TUNING.dig.swordDig ?? .25) : TUNING.dig.wrongTool;
const CHARGE_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('fam') !== 'old';

const REACH = 4.5, ray = new THREE.Raycaster(), v2 = new THREE.Vector2();

// the level to stand on in a column: the free two-high gap over a solid block that is nearest to y (the lower one on a tie); with no y (or none found) the top of the column
export function standLevel(W, cx, cz, y){
  if (Number.isFinite(y)){ const ok = L => L >= 1 && L < W.H && W.solid(cx, L - 1, cz) && !W.solid(cx, L, cz) && !W.solid(cx, L + 1, cz); let best = null;
    for (let L = 1; L < W.H; L++) if (ok(L) && (best === null || Math.abs(L - y) < Math.abs(best - y))) best = L;
    if (best !== null) return best; }
  return W.top(cx, cz);
}
export class Player {
  constructor(game){
    this.g = game; this.body = new Body({ r: .28, h: 1.2 }); this.face = 0; this.phase = 0; this.speed = 0; this.action = null;
    this.hp = this.maxHp = TUNING.player.hp; this.sp = this.maxSp = maxStamina(TUNING.player.stamina, playerStats().sta); this.sitting = false; this.restT = 0; this.safe = 0; this.wetT = 0; this.buff = null; this.guardCarry = 0; this.lastSafe = null; this.stepT = 0;   /* lastSafe null: a fall in the water before any safe step goes back to the room's spawn */
    this.target = null; this.tapped = null; this.mining = false; this.mineT = 0; this.mineKey = ''; this.swingT = 0; this.swing = 0; this.swingTime = 0; this.swingN = 0;
    this.root = new THREE.Group(); game.scene.add(this.root); this.model = null; this.avatar = null;
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(.42, 20), new THREE.MeshBasicMaterial({ color: '#3a2a1a', transparent: true, opacity: .22, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; game.scene.add(this.shadow);
    this.cursor = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: '#1b1208', transparent: true, opacity: .75 })); this.cursor.visible = false; game.scene.add(this.cursor); this.guide = new BuildGuide(game.scene);
    this.crackTex = cracks(); this.glowTex = {}; this.crackMat = new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); this.glowMat = new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }); this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), this.crackMat); this.crack.visible = false; game.scene.add(this.crack);
  }
  setModel(m, def){ if (this.model) this.root.remove(this.model); this.model = m; this.avatar = def; if (m){ this.root.add(m); this.body.h = def.size * .95; } }
  /* y (optional) = the height the player stood at: come back on the standing place nearest to it (under the roof, under the tree, in the tunnel), not on the highest block of the column */
  spawn(x, z, y){ if (this.seatSpot) this.stand(); const W = this.g.world, [cx, , cz] = W.cellOf(x, 0, z); this.body.x = x; this.body.z = z; const rim = i => i === W.N ? W.N - 1 : i === -1 ? 0 : i, B = this.body;
    /* the saved spot itself when the body fits there and has something under it (the edge of a floor, a half step, beside a fence): the physics' own test; else the nearest level of the column */
    const fits = Number.isFinite(y) && y > 0 && !B.hits(W, x, y + .01, z) && B.hits(W, x, y - .2, z), pull = (v, c) => c === W.N ? W.wx(W.N - 1) + .5 + B.r - .03 : c === -1 ? W.wx(0) - .5 - B.r + .03 : v;
    if (!fits){ B.x = x = pull(x, cx); B.z = z = pull(z, cz); }   /* past the last cell with nothing under the feet: a toe back onto the last cell, or the body dropped in the sea */
    B.y = fits ? y + .01 : standLevel(W, rim(cx), rim(cz), y) + .01;   /* rim: half a step past the last cell the body still stands on it (the end of the pier) */ this.body.vy = 0; this.body.peak = this.body.y; if (!(this.g.room.isWater?.(cx, cz) ?? (this.body.y < SEA + .1))) this.lastSafe = [x, z, this.body.y]; }
  eye(){ return new THREE.Vector3(this.body.x, this.body.y + this.body.h * .85, this.body.z); }
  // reach is counted in cells around the body: 1 = the ring of blocks touching the player, in every direction,
  // from one below the feet to one above the head. Items may set `reach` (cells) later; default 1 (user, 2026-11-22).
  /* the block a sword cut lands on (owner 2026-12-10): one the player picked (tapped, under the mouse, first person) or a block standing in front;
     never the default aim at the ground ahead, or every swing in the open would chip the floor */
  swordAim(){ const t = this.target, g = this.g, tp = this.tapped, W = g.world; if (!t || !g.rules.build || !this.inReach(t)) return false;
    if (W.lock && W.lock(t.x, t.z, t.y)) return false; const bk = BLOCKS[W.get(t.x, t.y, t.z)]; if (!bk || !bk.solid || bk.hard === Infinity) return false;   /* nothing the sword can cut: it swings in the air, never the wooden 'กร้อก' bounce (owner 2026-12-16) */
    return t.n[1] !== 1 || !!g.input.hover || g.cam.mode === 'first' || !!(tp && tp.x === t.x && tp.y === t.y && tp.z === t.z); }
  inReach(t){ if (!t) return false; const W = this.g.world, b = this.body, R = this.g.inv.item.reach || 1,
    [cx, cy, cz] = W.cellOf(b.x, b.y + .05, b.z), top = W.cellOf(b.x, b.y + b.h - .05, b.z)[1];
    return Math.abs(t.x - cx) <= R && Math.abs(t.z - cz) <= R && t.y >= cy - R && t.y <= top + R; }

  aim(){
    const g = this.g, W = g.world, inp = g.input, cam = g.camera; let t = null;
    if (g.cam.mode === 'first'){ ray.setFromCamera(v2.set(0, 0), cam); t = W.raycast(ray.ray.origin, ray.ray.direction, REACH + 1); }
    else if (inp.hover){ ray.setFromCamera(v2.set(inp.hover.x / innerWidth * 2 - 1, -inp.hover.y / innerHeight * 2 + 1), cam); t = W.raycast(ray.ray.origin, ray.ray.direction, 40); if (t && !this.inReach(t)) t = null; }
    if (!t && this.tapped && this.inReach(this.tapped) && (W.solid(this.tapped.x, this.tapped.y, this.tapped.z) || W.lit(this.tapped.x, this.tapped.y, this.tapped.z))) t = this.tapped;
    if (!t && g.cam.mode !== 'first' && !inp.hover){ const d = new THREE.Vector3(Math.sin(this.face), -this.body.h * .85, Math.cos(this.face)).normalize(); t = W.raycast(this.eye(), d, 3); }   /* no pointer: look at the ground one cell ahead, whatever the character's height (a fixed angle overshot the reach of the taller son, so the hoe and shovel did nothing, 2026-12-04) */
    if (t && !this.inReach(t)) t = null;
    this.target = t;
    /* holding a block: show where it would go and whether it fits (build-guide.js); otherwise the outline on the aimed block */
    const it = g.inv && g.inv.item, c = t && g.rules.build && it && it.place != null && !it.farm ? this.placeCell(t) : null;
    if (c && it.piece){ const f = facingFor(Math.atan2(W.wx(c.x) - this.body.x, W.wx(c.z) - this.body.z)), up = it.piece !== 'door' || (W.inside(c.x, c.y + 1, c.z) && !W.get(c.x, c.y + 1, c.z));
      this.guide.show(W, c.x, c.y, c.z, BLOCK[pieceName(it.piece, f)], c.ok && up); this.cursor.visible = false; }   /* a piece's guide is the piece itself, facing me */
    else if (c){ this.guide.show(W, c.x, c.y, c.z, it.place, c.ok); this.cursor.visible = false; }
    else { this.guide.hide(); this.cursor.visible = !!t; if (t) this.cursor.position.copy(W.center(t.x, t.y, t.z)); }
  }
  /* the cell a held block would be built in when aiming at t, and whether it can go there (the same checks place() makes) */
  placeCell(t){ const g = this.g, W = g.world, B = this.body, inBody = (x, y, z) => Math.abs(B.x - W.wx(x)) < .5 + B.r && Math.abs(B.z - W.wx(z)) < .5 + B.r && y < B.y + B.h && y + 1 > B.y;
    let x = t.x + t.n[0], y = t.y + t.n[1], z = t.z + t.n[2];
    // aiming at the side of a block at your feet would build into yourself: build on top of it instead
    if (inBody(x, y, z) && t.n[1] === 0 && !W.solid(t.x, t.y + 1, t.z) && !inBody(t.x, t.y + 1, t.z)){ x = t.x; y = t.y + 1; z = t.z; }
    if (!W.inside(x, y, z) || W.solid(x, y, z) || W.lit(x, y, z) || y < 1 || inBody(x, y, z)) return { x, y, z, ok: false };   /* a placed light is not solid but takes its cell */
    if (W.lock && W.lock(x, z, y)) return { x, y, z, ok: false, locked: true };
    if (g.farm.guarded(x, y - 1, z) || g.farm.at(x, y - 1, z)) return { x, y, z, ok: false };   /* no building on a giant crop, nor on any planted plot (a block there deleted the crop and its seed without a word) */
    const bx = W.wx(x), bz = W.wx(z);
    for (const m of g.mobs.list) if (!m.dead && Math.abs(m.body.x - bx) < .5 + m.body.r && Math.abs(m.body.z - bz) < .5 + m.body.r && y < m.body.y + m.body.h && y + 1 > m.body.y) return { x, y, z, ok: false };
    return { x, y, z, ok: true }; }
  tap(sx, sy){ const g = this.g; ray.setFromCamera(v2.set(sx / innerWidth * 2 - 1, -sy / innerHeight * 2 + 1), g.camera); const t = g.world.raycast(ray.ray.origin, ray.ray.direction, 40); if (t && this.swingable(t) && this.nearPiece(t)){ this.toggle(t); this.tapped = null; return; } this.tapped = t && this.inReach(t) ? t : null; }
  /* door / gate pieces (night hunters Part 2): a tap on either face, or the main button aimed at one, opens or shuts it; an axe digs it out instead */
  swingable(t){ const P = t && BLOCKS[this.g.world.get(t.x, t.y, t.z)]?.piece; return !!P && (P.kind === 'door' || P.kind === 'gate'); }
  nearPiece(t){ const W = this.g.world, b = this.body; return Math.hypot(W.wx(t.x) - b.x, W.wx(t.z) - b.z) <= TUNING.night.doorReach && Math.abs(t.y - b.y) < 2.5; }
  /* something standing in cell (x, y, z): me, a friend, a critter (a door never shuts on anyone) */
  occupied(x, y, z){ const W = this.g.world, cx = W.wx(x), cz = W.wx(z), inCell = (p, r, h) => Math.abs(p.x - cx) < .5 + r && Math.abs(p.z - cz) < .5 + r && y < p.y + h && y + 1 > p.y;
    return this.g.mobs.players().some(p => inCell(p, .28, 1.2)) || this.g.mobs.list.some(m => !m.dead && inCell(m.body, m.body.r, m.body.h)); }
  toggle(t){ const g = this.g, W = g.world; let { x, y, z } = t, P = BLOCKS[W.get(x, y, z)].piece; if (P.upper){ y--; P = BLOCKS[W.get(x, y, z)]?.piece; } if (!P) return;
    const cells = P.kind === 'door' ? [y, y + 1] : [y], open = !P.open;
    if (!open && cells.some(cy => this.occupied(x, cy, z))) return this.nope();
    cells.forEach((cy, k) => { W.set(x, cy, z, BLOCK[pieceName(P.kind, P.f, open, k === 1)]); if (g.net && g.net.on) g.net.send({ k: 'blk', x, y: cy, z, b: W.get(x, cy, z) }); });
    g.saveSoon && g.saveSoon(); g.sound.piece && g.sound.piece(P.kind === 'gate' ? 'latch' : open ? 'open' : 'shut', W.center(x, y, z)); this.swing = .2;
    g.track('piece_toggle', { kind: P.kind, open }); }
  /* building a piece: it faces me; a door takes the cell above too */
  placePiece(it, t){ const g = this.g, W = g.world, B = this.body, c = this.placeCell(t), { x, y, z } = c;
    if (!c.ok){ if (c.locked) this.lockedSay(); return this.nope(); }
    const f = facingFor(Math.atan2(W.wx(x) - B.x, W.wx(z) - B.z)), cells = it.piece === 'door' ? [y, y + 1] : [y];
    if (it.piece === 'door' && (!W.inside(x, y + 1, z) || W.get(x, y + 1, z) || (W.lock && W.lock(x, z, y)) || this.occupied(x, y + 1, z))){ g.hud.say(g.t('noDoorRoom'), 2000); return this.nope(); }
    g.inv.takeSel(); g.deco.clear(x, z);
    cells.forEach((cy, k) => { const b = BLOCK[pieceName(it.piece, f, false, k === 1)]; W.set(x, cy, z, b); g.bus.emit('block_place', { x, y: cy, z, b }); });
    g.particles.burst(W.center(x, y, z), { color: '#EFA043', n: 8, speed: 1.5, up: 1.5 }); g.sound.piece ? g.sound.piece('place', W.center(x, y, z)) : g.sound.play('place'); this.swing = .25;
    g.track('block_place', { block: it.piece, x, y, z }); }

  jump(){ if (this.body.ground){ this.stand(); this.body.vy = this.sp > 0 ? TUNING.player.jump : TUNING.player.tiredJump; this.body.ground = false; this.tire(TUNING.stamina.jump); this.g.sound.play('jump'); } }
  // stamina: running uses a little, digging and fighting more; at zero you walk slowly until you rest
  tire(n){ if (this.g.rules.damage === false) return; if (this.wading) n *= TUNING.wade.tire; const was = this.sp; this.sp = Math.max(0, this.sp - n); if (was > 0 && this.sp === 0){ this.g.hud.say(this.g.t('tired'), 2500); this.g.sound.play('no'); } }
  sit(){ if (this.sitting){ this.stand(); return; } const b = this.body; if (!b.ground) return; this.sitting = true; this.restT = 0; this.mineUp(); this.g.sound.play('pop');
    // Reserve the nearest known-free anchor (owner 2026-12-09).
    const seats = this.g.room.pier?.userData.seats; if (!seats) return;
    const peers = Array.from(this.g.net?.remotes.values() ?? [], r => r.s).filter(s => s?.a === 'sit' && s.chair);
    let best = TUNING.pier.seatReach;
    for (const spot of seats){ const d = Math.hypot(b.x - spot.x, b.z - spot.z);
      if (d > best || (this.seatSpot && d === best) || peers.some(s => Math.hypot(s.x - spot.x, s.z - spot.z) < b.r)) continue;
      best = d; this.seatSpot = spot;
    }
    if (this.seatSpot){ const s = this.seatSpot; this.face = s.face; this.speed = 0;
      Object.assign(b, { x: s.x, y: s.y, z: s.z, peak: s.y, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, ground: true }); }
  }
  stand(){ if (!this.sitting) return; this.sitting = false;
    if (this.seatSpot){ const s = this.seatSpot; this.seatSpot = null;
      Object.assign(this.body, { x: s.standX, y: s.deckY, z: s.z, peak: s.deckY, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, ground: true }); }
    if (this.restT > 1) this.g.track('rest', { kind: 'sit', sec: Math.round(this.restT) }); }
  get sitPose(){ return this.sitting ? { type: 'sit', chair: !!this.seatSpot, t: 0, dur: 1 } : null; }
  hayRest(t){ const W = this.g.world, c = W.center(t.x, t.y, t.z);
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => W.get(t.x + dx, t.y, t.z + dz) === BLOCK.hay && !W.get(t.x + dx, t.y + 1, t.z + dz))) return this.sleep();
    this.stand(); const b = this.body; b.x = c.x; b.z = c.z; b.y = c.y + .5; b.vy = 0; this.sitting = true; this.restT = 0; this.mineUp(); this.g.sound.play("pop"); }
  sleep(){ const g = this.g; this.stand(); this.setBuff(null); g.hud.fade(() => { this.sp = this.maxSp; this.hp = Math.min(this.maxHp, this.hp + 4); g.hud.hearts(this.hp, this.maxHp); g.hud.stamina(this.sp, this.maxSp); g.room.spawn = [this.body.x, this.body.z, this.body.y]; g.hud.say(g.t('slept'), 2500); g.track('rest', { kind: 'sleep', sec: 0 }); }); }
  // mine button / left mouse: hit a critter in front if there is one, otherwise dig the aimed block while held
  mineDown(){ this.stand(); const it = this.g.inv.item; if (this.target && this.swingable(this.target) && it.tool !== 'axe' && !this.g.mobs.list.some(m => !m.dead && m.hunter && Math.hypot(m.body.x - this.body.x, m.body.z - this.body.z) < 1.6)) return this.toggle(this.target);
    if (it.farm && !(CHARGE_ON && (it.farm === 'till' || it.farm === 'water'))){ this.use(); return; }
    if (CHARGE_ON){ this.chg = { t: 0, level: 0, max: maxLevelFor(it), item: it }; return; } this.mining = true; this.strikeMob(); }
  mineUp(){ const FR = this.g.room && this.g.room.fishing; if (FR && FR.release && FR.release()) return;   /* lifting the rod button casts at the aim ring (fishing.js) */
    if (this.chg){ const c = this.chg; this.chg = null; const it = this.g.inv.item;
      if (c.item !== it && (c.item.farm === 'water' || it.farm === 'water')){ if (this.action?.type === 'charge') this.action = null; return; }
      this.release(c.t < TUNING.charge.dead ? 0 : c.level); return; }
    this.mining = false; this.stopDig(); if (this.action && this.action.type === 'mine' && !this.action.hit) this.action.effect = 'none'; }   /* the chop in the air finishes its stroke, but lands nothing */
  // ---- charge swing: a short press is one quick hit, a held press winds up through the levels, letting go strikes ----
  chargeTick(dt){ const c = this.chg, C = TUNING.charge, g = this.g; if (!c) return; c.t += dt; if (c.t < C.dead) return;
    if (this.action && this.action.type !== 'charge') return;   /* busy: eating, hurt, or still swinging */
    if (!this.action) this.action = { type: 'charge', t: 0, dur: 9999, at: 9999, level: 0, max: c.max };
    const lv = this.sp > 0 ? levelAt(c.t, c.max) : c.level;
    if (lv > c.level){ c.level = lv; this.action.level = lv; g.sound.charge(lv); g.particles.ring(new THREE.Vector3(this.body.x, this.body.y + .05, this.body.z), '#fff6dc', .8 + lv * .5); }
    this.action.full = c.max > 0 && c.level >= c.max; }
  release(lv){ const g = this.g, it = g.inv.item, C = TUNING.charge, sword = it.kind === 'sword';
    if (this.action && this.action.type !== 'charge') return; this.action = null;
    if (it.farm === 'till'){ if (!lv){ this.use(); return; } this.tire(C['staminaL' + lv]); this.beginSwing({ type: 'strike', kind: 'strike', level: lv, effect: 'till', target: this.target }); return; }   /* hoe: a tap tills one cell as before, a charged swing tills 1, 3 in a row or 3x3 */
    if (it.farm === 'water'){ if (!lv) this.use(); else { this.tire(C['staminaL' + lv]); this.waterStrike(lv); } return; }   /* charged cans pour on release (owner 2026-12-05) */
    if (sword && !lv){ if (this.strikeMob()) return;   /* a tapped sword keeps KayKit's three cuts in turn (owner 2026-12-03) */
      if (this.swordAim()){ this.tire(TUNING.stamina.hit); this.beginSwing({ type: 'slash', effect: 'dig', target: this.target }); g.sound.play('slash'); }   /* nothing to fight: the cut lands on the block in front (owner 2026-12-10) */
      else this.airSwing(); return; }
    if (!it.tool && !sword){ if (!this.strikeMob()) this.airSwing(); return; }   /* bare hands keep the punch; a tapped sword keeps KayKit's three cuts in turn (owner 2026-12-03) */
    this.tire(lv ? C['staminaL' + lv] : TUNING.stamina.hit);
    const melee = this.activeMelee(it), near = r => g.mobs.list.filter(c => !c.dead && Math.hypot(c.body.x - this.body.x, c.body.z - this.body.z) < r && Math.abs(c.body.y - this.body.y) < 1.3);
    const m = near(melee.reach).sort((a, b) => Math.hypot(a.body.x - this.body.x, a.body.z - this.body.z) - Math.hypot(b.body.x - this.body.x, b.body.z - this.body.z))[0] || null;
    if (m) this.face = Math.atan2(m.body.x - this.body.x, m.body.z - this.body.z);
    const spin = sword && lv >= 2, dmg = Math.max(TUNING.gear.damageFloor, Math.round(melee.dmg * (lv ? C['dmgL' + lv] : 1)));
    const boss = g.room.fight === 'on' && g.room.boss?.brain.hp > 0 && this.bossInReach(g.room.boss, melee.reach);
    this.beginSwing({ type: lv ? 'strike' : 'tap', kind: spin ? 'spin' : lv ? 'strike' : 'tap', level: lv, effect: !m && !boss && (it.tool || (sword && this.swordAim() && !(spin && near(lv >= 3 ? C.spinReachL3 : C.spinReach).length))) ? 'dig' : 'combat', target: this.target,
      combat: { mob: m, melee: { ...melee, dmg }, mobs: spin ? near(lv >= 3 ? C.spinReachL3 : C.spinReach) : null, boss } });
    if (sword && g.room.breakables){
      const reach = spin ? (lv >= 3 ? C.spinReachL3 : C.spinReach) : TUNING.dungeonLoot.propReach;
      this.action.propReach = reach;
      this.action.prop = g.room.breakables.target(this.body, this.face, reach, spin);
    }
    g.sound.play(spin ? 'spin' : sword ? 'slash' : 'punch'); }
  /* ---- tool swings (Codex design 2026-12-05, scratchpad codex-swing-design.md): every accepted swing is one record in this.action
     with its own id, the clip and pose it keeps to the end (through jumps and landings), and one clock (this.swingTime) that drives
     both the clip (character.js samples it) and the hit: the step that crosses the contact moment stops exactly on it, the pose is
     drawn there, then the hit lands. The target is fixed when the swing starts and checked again at contact. ---- */
  beginSwing({ type, kind = 'tap', level = 0, effect = 'none', target = null, combat = null, whiff = false }){
    const g = this.g, W = g.world, it = g.inv.item, tool = it.kind === 'sword' ? 'sword' : it.tool || 'hand', air = !this.body.ground;
    let cut = tool === 'sword' && type === 'slash' && !air ? (this.cutN = ((this.cutN || 0) + 1) % 3) : 0;   /* KayKit 1H cuts in turn, as before */
    if (cut === 1 && effect === 'dig' && target && target.n[1] === 1) cut = this.cutN = 2;   /* the sideways slice passes over the floor, so a cut at the ground uses a downward one */
    const pr = swingProfile({ tool, type, kind, cut, airborne: air, whiff });
    const t = target ? { x: target.x, y: target.y, z: target.z, n: [...target.n], b: W.get(target.x, target.y, target.z) } : null;
    /* the ground under his feet (owner 2026-12-10: a charged chop broke the floor before the pickaxe reached it): the keyed chop meets a block
       in front at chest height first and only reaches the floor later in the clip, so a hit on the floor waits for that later moment */
    if (t && !air && tool === 'pickaxe' && pr.clip === 'FC_Chop' && t.n[1] === 1 && t.y < Math.floor(this.body.y + .01)){ const gc = TUNING.swing?.profiles?.pickaxe?.groundContactSec;
      pr.clip = 'FC_Hoe'; if (gc > 0 && gc > pr.clipStart) pr.clipContact = gc; }   /* FC_Hoe is FC_Chop up to the strike, then comes down to the floor in front of the right foot */
    const a = { ...(combat || {}), id: ++this.swingN, type, kind, tool: pr.tool, itemId: it.id, level, effect, target: t, face: this.face, cut, jump: air,
      clip: pr.clip, pose: pr.pose, dur: pr.dur * this.wadeK('swing'), contactPhase: pr.contactPhase, clipStart: pr.clipStart, clipContact: pr.clipContact, clipEnd: pr.clipEnd,
      startTime: this.swingTime, t: 0, at: pr.dur * this.wadeK('swing') * pr.contactPhase, phase: 0, hit: false, fresh: true, air: whiff };
    if (t && (pr.pose === 'scoop' || pr.pose === 'fcshovel')){ const c = W.center(t.x, t.y, t.z), fx = Math.sin(this.face), fz = Math.cos(this.face), top = !!t.n[1];   /* where the shovel blade goes in: just inside the near edge of the cell's top (or the middle of the face it was swung at) */
      a.aimPt = top ? [c.x - fx * .2, c.y + .5 - .02, c.z - fz * .2] : [c.x + t.n[0] * .45, c.y + t.n[1] * .45, c.z + t.n[2] * .45];
      if (pr.pose === 'fcshovel'){ const B = this.body, dx = c.x - B.x, dz = c.z - B.z, dl = Math.hypot(dx, dz) || 1;   /* a cell picked beside or behind him (owner 2026-12-10): the shovel still digs in front of his right foot, it never bends round to reach it */
        if ((dx * fx + dz * fz) / dl < Math.cos(25 * Math.PI / 180)) a.aimPt = [B.x + fx * .57 - fz * .09, top ? c.y + .5 - .02 : B.y - .02, B.z + fz * .57 + fx * .09]; } }
    if (pr.tool === 'sword') g.swordFx.begin(toolTier(it));   /* sword trail + swing ring (owner pick B, 2026-12-09) */
    this.action = a; return a; }
  /* moves the swing clock by dt, but never past the contact moment in one step; the first call only shows phase 0 */
  advanceSwing(dt){ const a = this.action; let contact = false;
    if (a.fresh) a.fresh = false;
    else { let next = this.swingTime + dt; const ct = a.startTime + a.dur * a.contactPhase; if (!a.hit && next >= ct){ next = ct; contact = true; } this.swingTime = next; }
    a.t = this.swingTime - a.startTime; a.phase = Math.max(0, Math.min(1, a.t / a.dur));
    return { contact, finished: !contact && a.hit && a.t >= a.dur - 1e-9 }; }
  finishSwing(a){ if (this.action === a) this.action = null; }
  // one swing lands on the aimed block: a tap is one strike, a charged swing is strikesL1 strikes at once; levels 2 and 3 also reach the cells around
  digStrike(a){ const g = this.g, W = g.world, t = a.target, lv = a.level || 0, face = a.face, C = TUNING.charge, J = TUNING.juice; if (!t || !g.rules.build) return;
    if (!this.inReach(t) || W.get(t.x, t.y, t.z) !== t.b) return;   /* the block it was swung at moved away or changed: a miss */
    if (W.lock && W.lock(t.x, t.z, t.y)){ this.bonk(t); this.lockedSay(); return; }
    const crop = g.farm.at(t.x, t.y, t.z); if (crop){ this.cropHit(crop, t, true); return; }   /* this is a swing's contact already: a ripe crop is reaped now */
    const b = BLOCKS[W.get(t.x, t.y, t.z)]; if (b && b.solid && b.hard === Infinity) return this.bonk(t, b); if (!b || !(b.solid || b.light)) return;   /* a placed light is picked up like a block */
    const key = t.x + ',' + t.y + ',' + t.z + ',' + b.id; if (key !== this.mineKey){ this.mineKey = key; this.mineT = 0; this.crackK = 0; this.glowing = false; this.digProxy(t); }
    const it = g.inv.item, cyc = TUNING.dig.chopSec || .5, n = lv ? C.strikesL1 : 1, need = bb => bb.hard / digSpeed(it, bb) * (this.sp > 0 ? 1 : TUNING.dig.tiredSlow);
    const time = need(b), right = !!it.tool && it.tool === b.tool; this.mineT += cyc * n; this.crackUntil = performance.now() + C.crackHold * 1000;
    const nv = new THREE.Vector3(...t.n), at = W.center(t.x, t.y, t.z).add(nv.clone().multiplyScalar(.51)); this.crackK = Math.min(.999, this.mineT / time);
    g.sound.dig(b.id, this.crackK, J.pitchRise); if (it.kind === 'sword') g.sound.swordCut(toolTier(it));   /* a sword on a block uses the same blade cut as on a monster (owner 2026-12-15) */ if (lv >= 2) g.sound.play('slam'); g.cam.shake = Math.max(g.cam.shake, J.strikeShake * (1 + lv * .8)); g.hitStop(J.strikeStopMs * (1 + lv)); g.particles.chips(at, nv, tint(b.id), b.id); this.wobT = 0; this.wearTool();
    const st = Math.min(4, this.crackK * 5 | 0); this.crack.visible = true; this.crack.position.copy(W.center(t.x, t.y, t.z)); this.crack.material = this.crackMat; this.crackMat.map = this.crackTex[st];
    if (this.mineT >= time - 1e-6){ this.stopDig(); this.breakBlock(t, b, right || !b.needs); }
    if (lv >= 2) for (const c of cellsFor(t, face, lv).slice(1)){ if ((W.lock && W.lock(c.x, c.z, c.y)) || keepCell(g, c.x, c.y, c.z)) continue;   /* a ripe crop or a giant plot is never dug out by the swing's reach (crop harvest 2026-12-16) */ const bb = BLOCKS[W.get(c.x, c.y, c.z)]; if (!bb || !bb.solid || bb.hard === Infinity) continue;
      if (cyc * n >= need(bb) - 1e-6) this.breakBlock({ x: c.x, y: c.y, z: c.z, n: t.n }, bb, (it.tool && it.tool === bb.tool) || !bb.needs); } }
  // a charged hoe swing tills the aimed cell and, from level 2, the cells around it (same reach as digging)
  tillStrike(a){ const g = this.g, F = g.farm, W = g.world, t = a.target, lv = a.level || 0, J = TUNING.juice; if (!t || !g.rules.build || !this.inReach(t)) return this.nope(); let n = 0;
    for (const c of cellsFor(t, a.face, lv)){ if (W.lock && W.lock(c.x, c.z, c.y)) continue; if (!F.till(c.x, c.y, c.z)) continue; n++;
      g.particles.burst(W.center(c.x, c.y, c.z).add(new THREE.Vector3(0, .5, 0)), { color: '#b47a46', n: 8, speed: 1.5, up: 1.5, size: .7 }); F.share(c.x, c.y, c.z, 'till', null); }
    if (!n) return this.nope(); this.wearTool(); g.sound.play('dig'); if (lv >= 2) g.sound.play('slam'); if (!lv) this.tire(TUNING.stamina.till);
    g.cam.shake = Math.max(g.cam.shake, J.strikeShake * (1 + lv * .8)); g.hitStop(J.strikeStopMs * (1 + lv)); g.track('farm', { action: 'till', crop: '', n, level: lv }); g.saveSoon(); }
  // A charged pour shares every watered cell and uses one can charge (owner 2026-12-05).
  waterStrike(lv, t = this.target){ const g = this.g, F = g.farm, W = g.world, I = g.inv, c = I.water(), per = Math.max(1, TUNING.can.perPour); let n = 0;
    if (c && c.w < c.cap && this.nearWater()) return this.refillCan();   /* facing the sea, creek or pond: fill up instead (owner 2026-12-16) */
    if (c && c.w < per) return this.canEmpty();
    if (c) lv = Math.min(lv, Math.floor(c.w / per));   /* a charged pour bigger than the water left pours what is left */
    if (t && g.rules.build){
      const shut = (x, z, y) => W.lock && W.lock(x, z, y) && !(F.wildAt && F.wildAt(x, z));   /* the corn field is locked, but its corn can always be watered */
      if (!lv && shut(t.x, t.z, t.y)){ this.lockedSay(); return this.nope(); }
      for (const { x, y, z } of cellsFor(t, this.face, lv)){ if (shut(x, z, y) || !F.water(x, y, z)) continue; n++;
        g.particles.burst(W.center(x, y, z).add(new THREE.Vector3(0, 1, 0)), { color: '#7fd7ff', n: 12, speed: 1.2, up: .2, size: .5, gravity: 14 });
        F.share(x, y, z, 'water', null); } }
    if (n || !this.action){ this.action = { type: 'water', t: 0, dur: .9, at: 99 }; g.sound.play('water'); }
    if (n){ if (c) I.pour(per * Math.max(1, lv)); this.wearTool(); this.swing = .3; g.track('farm', { action: 'water', crop: '', n, level: lv }); g.saveSoon(); }
    else if (c && c.w >= c.cap && this.nearWater()) g.hud.say(g.t('can_full'), 1500); }
  // Watering-can water (owner 2026-12-16): the cell ahead (or two ahead, past a bank) is open sea, creek or pond, not a deck or a boat
  nearWater(){ const g = this.g, R = g.room, W = g.world; if (!R.isWater) return false; const b = this.body, fx = Math.sin(this.face), fz = Math.cos(this.face);
    for (const d of [0, .9, 1.8]){ const [x, , z] = W.cellOf(b.x + fx * d, 0, b.z + fz * d); if (R.isWater(x, z) && !R.fishBlocked?.(x, z)){ this.waterCell = [x, z]; return true; } } return false; }
  refillCan(){ const g = this.g, b = this.body, C = TUNING.can; if (this.action && this.action.type !== 'charge') return; g.hud.filling = true; if (!g.inv.refill()) return;
    this.action = { type: 'water', t: 0, dur: Math.max(.2, C.fillSec), at: 99 }; this.swing = .3; g.sound.play('fill');
    const [wx, wz] = this.waterCell, at = new THREE.Vector3(g.world.wx(wx) + Math.sin(this.face) * 1.1, (g.room.waterHeight?.(wx, wz) ?? SEA) + .1, g.world.wx(wz) + Math.cos(this.face) * 1.1);   /* the splash sits on the open water nearWater found, a little out from the bank so his body does not hide it */
    g.particles.ring(at, '#e6fbff', 2.2); g.particles.burst(at, { color: '#7fd7ff', n: 16, speed: 2, up: 7, size: 1.7, life: .8, gravity: 14 }); g.particles.burst(at, { color: '#f4fdff', n: 8, speed: 1.2, up: 5.5, size: 1.3, life: .7, gravity: 12 });   /* tall enough to clear a creek bank 1.5 blocks up */   /* big enough to read from the follow camera on a phone */
    g.hud.canFull(); g.track('farm', { action: 'refill', crop: '', n: g.inv.water()?.cap || 0, level: 0 }); g.saveSoon(); }
  canEmpty(){ const g = this.g; this.nope(g.inv.sel); const n = performance.now(); if (this.dryT && n - this.dryT < 3000) return; this.dryT = n; g.hud.say(g.t('can_empty'), 3500); }
  // the block being dug is drawn by a stand-in copy (world.proxy) so it can squash and flash on every strike (mining juice step 1)
  stopDig(){ this.mineT = 0; this.mineKey = ''; this.crackK = 0; this.glowing = false; this.crack.visible = false; this.dropProxy(); }
  dropProxy(){ if (this.proxy){ this.g.scene.remove(this.proxy); this.proxy.material.forEach(m => m.emissiveIntensity = 0); this.proxy = null; } this.g.world.hide(); }
  digProxy(t){ this.dropProxy(); const W = this.g.world, m = W.proxy(t.x, t.y, t.z); if (!m) return; this.g.scene.add(m); W.hide(t.x, t.y, t.z); this.proxy = m; this.proxyN = t.n; this.wobT = 9; }
  wobble(dt){ const P = this.proxy; if (!P) return; const J = TUNING.juice; this.wobT = (this.wobT || 0) + dt; const w = this.wobT;
    const s = J.wobble * Math.exp(-w * 16) * Math.cos(w * 38), n = this.proxyN || [0, 1, 0];   // squash along the struck face, bulge the other two ways, then spring back
    P.scale.set(n[0] ? 1 - s : 1 + s * .5, n[1] ? 1 - s : 1 + s * .5, n[2] ? 1 - s : 1 + s * .5);
    const f = J.flash * Math.max(0, 1 - w / .08); P.material.forEach(m => m.emissiveIntensity = f); this.crack.scale.copy(P.scale); }
  bossInReach(boss, reach){ const dx = boss.x - this.body.x, dz = boss.z - this.body.z; return Math.hypot(dx, dz) < reach && dx * Math.sin(this.face) + dz * Math.cos(this.face) >= 0; }
  // Extend the existing directional reach check to the edge of the boss body.
  bossInReach = (boss, reach) => Player.prototype.bossInReach.call(this, boss, reach + boss.hitRadius);
  activeMelee(it){ return { reach: 1.5, ...it.melee, dmg: playerStats(it.melee?.dmg).atk }; }
  strikeMob(){
    const g = this.g, it = g.inv.item, melee = this.activeMelee(it), fwd = new THREE.Vector3(Math.sin(this.face), 0, Math.cos(this.face));
    let m = null, best = 1e9;   // nearest critter within one cell on any side; turn to face it
    for (const c of g.mobs.list){ if (c.dead) continue; const dx = c.body.x - this.body.x, dz = c.body.z - this.body.z, d = Math.hypot(dx, dz); if (d < melee.reach && d < best && Math.abs(c.body.y - this.body.y) < (this.body.ground ? 1.3 : TUNING.crit.airReachY)){ best = d; m = c; } }
    /* a stroke already under way (a dig chop, an air swing) finishes first; then the attack starts as its own swing */
    if (g.room.fight === 'on' && g.room.boss?.brain.hp > 0 && this.bossInReach(g.room.boss, melee.reach)){ if (!this.action){ this.tire(TUNING.stamina.hit); const sword = it.kind === 'sword'; this.beginSwing({ type: sword ? 'slash' : 'punch', effect: 'combat', combat: { boss: true, mob: m, melee } }); g.sound.play(this.action.type); } return true; }
    if (!m && it.kind === 'sword' && g.room.breakables){
      const reach = TUNING.dungeonLoot.propReach;
      const prop = g.room.breakables.target(this.body, this.face, reach, false);
      if (prop !== null){
        if (!this.action){
          this.tire(TUNING.stamina.hit);
          this.beginSwing({ type: 'slash', effect: 'combat', combat: { prop, propReach: reach } });
          g.sound.play('slash');
        }
        return true;
      }
    }
    if (!m) return false; this.face = Math.atan2(m.body.x - this.body.x, m.body.z - this.body.z); if (this.action) return true;
    this.tire(TUNING.stamina.hit); const sword = it.kind === 'sword'; this.beginSwing({ type: sword ? 'slash' : 'punch', effect: 'combat', combat: { mob: m, melee } });
    g.sound.play(this.action.type); return true;
  }
  dig(dt){
    const g = this.g, W = g.world, t = this.target; if (!t || !g.rules.build){ this.stopDig(); return; }
    if (W.lock && W.lock(t.x, t.z, t.y)){ this.bonk(t); this.lockedSay(); this.stopDig(); return; }
    /* swords dig too, very slowly (owner 2026-12-10; was fight-only from 2026-11-22); other weapons still only fight */
    const held = g.inv.item; if (held.melee && !held.tool && held.kind !== 'sword'){ if (!this.noDigT || performance.now() - this.noDigT > 900){ this.noDigT = performance.now(); g.sound.play('no'); } this.stopDig(); return; }
    const crop = g.farm.at(t.x, t.y, t.z); if (crop){ this.cropHit(crop, t); this.mining = false; return; }
    const b = BLOCKS[W.get(t.x, t.y, t.z)]; if (!b || !(b.solid || b.light) || b.hard === Infinity){ if (b && b.solid) this.bonk(t, b); this.stopDig(); return; }
    const key = t.x + ',' + t.y + ',' + t.z + ',' + b.id; if (key !== this.mineKey){ this.mineKey = key; this.mineT = 0; this.crackK = 0; this.glowing = false; this.digProxy(t); }
    const J = TUNING.juice;
    const it = g.inv.item, right = !!it.tool && it.tool === b.tool, time = b.hard / digSpeed(it, b) * (this.sp > 0 ? 1 : TUNING.dig.tiredSlow);
    this.mineT += dt; this.tire(dt * TUNING.stamina.digPerSec);
    if (!this.action) this.beginSwing({ type: 'mine', kind: 'tap', effect: 'legacyDig', target: t });   /* one chop = one swing record; the next starts once this one has recovered */
    this.wobble(dt);
    const k = this.crackK || 0, glow = k > 0 && this.glowing, st = Math.min(4, k * 5 | 0); this.crack.visible = k > 0; this.crack.position.copy(W.center(t.x, t.y, t.z));
    if (glow){ this.crack.material = this.glowMat; const gc = GLOW[b.id] || '#ffd98a'; this.glowMat.map = (this.glowTex[gc] || (this.glowTex[gc] = cracks(gc)))[st]; this.glowMat.opacity = .85 + Math.sin(performance.now() / 70) * .15; }   // cracks light up just before the break (step 3)
    else { this.crack.material = this.crackMat; this.crackMat.map = this.crackTex[st]; }
  }
  /* the contact of one hold-to-dig chop: cracks grow, the block flashes, and it breaks only here, so the break lines up with the tool touching it */
  legacyDigContact(a){ const g = this.g, W = g.world, t = a.target, J = TUNING.juice; if (!t || !g.rules.build || !this.mining) return;
    const b = BLOCKS[W.get(t.x, t.y, t.z)]; if (!b || W.get(t.x, t.y, t.z) !== t.b || this.mineKey !== t.x + ',' + t.y + ',' + t.z + ',' + b.id) return;   /* aim moved on: this chop lands on nothing */
    const it = g.inv.item, right = !!it.tool && it.tool === b.tool, time = b.hard / digSpeed(it, b) * (this.sp > 0 ? 1 : TUNING.dig.tiredSlow), cyc = TUNING.dig.chopSec || .5;
    const n = new THREE.Vector3(...t.n), at = W.center(t.x, t.y, t.z).add(n.clone().multiplyScalar(.51));
    if (!n.y){ at.y += .1; } else { const f = new THREE.Vector3(Math.sin(a.face), 0, Math.cos(a.face)).multiplyScalar(-.18); at.add(f); }
    this.crackK = Math.min(.999, this.mineT / time);   // cracks grow on each strike, not between them (mining juice step 2)
    this.glowing = Math.ceil((time - this.mineT) / cyc - 1e-9) <= J.glowHits;   // strikes left before the break
    g.sound.dig(b.id, this.crackK, J.pitchRise); g.cam.shake = Math.max(g.cam.shake, J.strikeShake); g.hitStop(J.strikeStopMs); g.particles.chips(at, n, tint(b.id), b.id); this.wobT = 0; this.wearTool();
    if (this.mineT >= time){ this.stopDig(); this.breakBlock(t, b, right || !b.needs); }
  }
  breakBlock(t, b, drops){
    const g = this.g, W = g.world, p = W.center(t.x, t.y, t.z), J = TUNING.juice, rare = /_ore$|^gold$/.test(b.id);
    if (g.farm.guarded(t.x, t.y, t.z)) return;   /* a giant plot stays whatever hits it (crop harvest spec 3) */
    if (g.room.hostDigs && g.net?.guest){   /* the mine with friends: the host breaks it and sends the find (mine.js onMineMsg); here only the crunch */
      g.net.send({ k: 'mine', ev: 'dig', x: t.x, y: t.y, z: t.z, d: drops ? 1 : 0 }); g.particles.burst(p, { color: tint(b.id), n: 6, speed: 2.5 }); g.sound.crumble(b.id, rare); return; }
    if (this.proxy) this.dropProxy(); W.set(t.x, t.y, t.z, 0);
    if (b.piece && b.piece.kind === 'door'){ const oy = b.piece.upper ? t.y - 1 : t.y + 1; const was = W.get(t.x, oy, t.z); if (BLOCKS[was]?.piece?.kind === 'door'){ W.set(t.x, oy, t.z, 0); g.bus.emit('block_break', { x: t.x, y: oy, z: t.z, b: 0, was }); } } g.deco.clear(t.x, t.z); if (this.tapped && this.tapped.x === t.x && this.tapped.y === t.y && this.tapped.z === t.z) this.tapped = null;
    // the break (mining juice steps 4-5): a freeze frame, big chunks, a ring along the ground, a material crunch; rare blocks sparkle and throw their loot higher
    g.particles.bigChunks(p, tint(b.id), Math.round(J.chunks), J.chunkSize); g.particles.burst(p, { color: tint(b.id), n: 6, speed: 2.5 }); g.particles.ring(p, '#fff6dc', J.ring);
    if (rare) g.particles.burst(p, { color: GLOW[b.id] || '#ffd84a', shape: 'star', n: 10, speed: 3, up: 3 });
    g.sound.crumble(b.id, rare); g.cam.shake = Math.max(g.cam.shake, J.breakShake); g.hitStop(J.breakStopMs);
    const item = drops ? (typeof b.drop === 'function' ? b.drop() : b.drop) : null; if (item) g.drops.spawn(item, p.x, p.y, p.z, { hop: rare ? J.rareHop : 1, ...(g.room.addressDrops && g.net?.on && { to: g.net.id }) });
    if (b.id === 'grass' && Math.random() < .3) g.drops.spawn('seeds', p.x, p.y, p.z);
    if (b.id === 'leaves' && drops && !item && Math.random() < (TUNING.leaves?.drop ?? .6)) g.drops.spawn('leaves', p.x, p.y, p.z);   /* leaves give leaves (unless an apple fell), so rope can be twisted as Uncle Beaver teaches (2026-12-17: they never did) */
    const crop = g.farm.at(t.x, t.y, t.z); if (crop){ g.drops.spawn((g.farm.CROPS[crop.type] || {}).seeds || 'seeds', p.x, p.y + .5, p.z); g.farm.remove(crop); g.farm.clearFert(t.x, t.y, t.z); }
    g.track('block_break', { block: b.id, x: t.x, y: t.y, z: t.z, tool: g.inv.item.id, dropped: !!item }); g.bus.emit('block_break', { x: t.x, y: t.y, z: t.z, b: 0, was: BLOCK[b.id] });
  }
  // use button / right mouse: place the held block on the aimed face, or eat
  use(){
    const g = this.g, it = g.inv.item, t0 = this.target;
    const rod = it.kind === 'rod', F = rod && g.room.fishing; if (F && F.press()) return;   /* a rod casts at a fishing spot (fishing.js) first; away from one, beds and ripe crops still work */
    if (t0 && this.swingable(t0) && !it.piece) return this.toggle(t0);
    if (t0 && g.world.get(t0.x, t0.y, t0.z) === BLOCK.bed) return this.sleep();
    if (t0 && g.world.get(t0.x, t0.y, t0.z) === BLOCK.hay && !(g.inv.item && g.inv.item.place != null) && !g.world.get(t0.x, t0.y + 1, t0.z)) return this.hayRest(t0);   /* tap a hay bale (not holding a block to build): two side by side are a bed, one is a seat */
    if (this.reapWith(harvestAction(this, t0))) return;   /* a ripe crop (or a fruit trunk): the one harvest resolver decides (crop harvest 2026-12-16) */
    if (rod){ if (F && !F.panelOpen()) F.say('fish_far'); return this.nope(g.inv.sel); }   /* nothing to fish here: say where to go (not when a panel is what stopped it) */
    if (it.farm) return this.farmUse(it, t0);
    if (it.food){ if (this.action || (this.hp >= this.maxHp && !it.food.buff)) return this.nope(g.inv.sel); this.action = { type: 'eat', t: 0, dur: .9, at: .62, food: it }; g.sound.play('eat'); return; }
    if (it.place === undefined) return this.nope(g.inv.sel);
    const W = g.world, t = this.target; if (!g.rules.build || !t) return this.nope();
    if (g.rules.place === 'light' && !it.light) return this.nope();   /* the mine: dig anything, but only lights can be set down */
    if (W.lit(t.x, t.y, t.z)) return this.nope();   /* nothing is built against a placed light */
    if (it.piece) return this.placePiece(it, t);
    const c = this.placeCell(t), { x, y, z } = c;
    if (!c.ok){ if (c.locked) this.lockedSay(); return this.nope(); }
    g.inv.takeSel(); W.set(x, y, z, it.place); g.deco.clear(x, z);
    g.particles.burst(W.center(x, y, z), { color: tint(BLOCKS[it.place].id), n: 6, speed: 1.5, up: 1.5 }); g.sound.play('place'); this.swing = .25;
    g.track('block_place', { block: BLOCKS[it.place].id, x, y, z }); g.bus.emit('block_place', { x, y, z, b: it.place, n: [x - t.x, y - t.y, z - t.z] });   /* n: which side of its neighbour it sits on (a torch on a wall faces out) */
  }
  farmUse(it, t){
    if (it.farm === 'water') return this.waterStrike(0, t);
    if (it.farm === 'fert') return this.fertUse(t);
    const g = this.g, F = g.farm;
    if (!t || !g.rules.build) return this.nope();
    if (g.world.lock && g.world.lock(t.x, t.z, t.y)){ this.lockedSay(); return this.nope(); }
    const p = g.world.center(t.x, t.y, t.z).add(new THREE.Vector3(0, .5, 0)); let ok = false, what = it.farm;
    if (it.farm === 'till'){ if (this.action && this.action.type !== 'charge') return; this.beginSwing({ type: 'till', kind: 'tap', effect: 'till', target: t }); this.swing = .3; return; }   /* the soil turns when the hoe touches it (tillStrike at contact) */
    if (it.farm === 'plant'){ ok = F.plant(t.x, t.y, t.z, it.crop); if (ok){ g.inv.takeSel(); g.sound.play('plant'); } }
    if (it.farm === 'grow'){ const c = F.at(t.x, t.y, t.z); if (c && !F.ripe(c)){ F.set(t.x, t.y, t.z, c.type, c.stage + 1); ok = true; what = 'plant'; g.inv.takeSel(); g.sound.play('plant'); g.particles.burst(p, { color: '#F2E6CF', n: 10, speed: 2, up: 2 }); } }   /* bone meal: the crop grows one stage at once (night hunters, owner 2026-12-16) */
    if (!ok) return this.nope(); this.swing = .3;
    F.share(t.x, t.y, t.z, what === 'plant' ? 'crop' : what, what === 'plant' ? F.at(t.x, t.y, t.z) : null);
    g.track('farm', { action: what, crop: it.crop || '' }); g.saveSoon();
  }
  /* the dig paths meet a crop: a ripe one (or a giant plot) is the harvest resolver's; an unripe one is dug up for its seeds as before.
     now: called at a swing's contact (digStrike), so a reap lands at once instead of starting its own swing */
  cropHit(crop, t, now = false){ const g = this.g, F = g.farm;
    if (F.ripe(crop) || crop.giant){ if (!this.reapWith(harvestAction(this, t), now)) this.nope(); return; }
    if (F.wild(crop)) return this.nope();
    const p = crop.m.position; F.remove(crop); F.clearFert(t.x, t.y, t.z); F.share(t.x, t.y, t.z, 'crop', { type: crop.type, stage: -1 }); g.drops.spawn((F.CROPS[crop.type] || {}).seeds || 'seeds', p.x, p.y + .2, p.z); }
  /* act on what harvestAction said: no sickle says so, a giant opens the pull bar (Task 3), a trunk shakes (Task 4). hand and sickle
     (crop harvest Task 1) are swings: a hand pull (FC_Pick, about .3 s) or a sickle sweep (FC_Sickle) whose contact frame asks game.reap
     (the host resolves it), so the produce appears when the hand or blade reaches the crop, not at the press. A sickle cuts the row
     ahead (sickleRow, TUNING.harvest.sickleCells by tier). false = nothing to harvest here. */
  reapWith(a, now = false){ const g = this.g;
    if (!a || !a.kind) return false;
    if (a.kind === 'need_sickle'){ this.needSickle(); return true; }
    if (a.kind === 'giant'){ g.pulls?.request(...a.cells[0]); return true; }   /* a giant opens the pull bar (crop harvest Task 3): the host runs the session */
    if (a.kind === 'shake'){ if (!now && this.action && this.action.type !== 'charge') return true;   /* the shake (Task 4): he turns to the trunk and plays the pick (FC_Pick) at it; the contact asks game.reap */
      const c = g.world.center(...a.tree), yaw = Math.atan2(c.x - this.body.x, c.z - this.body.z);
      if (now){ g.reap({ kind: 'shake', tree: a.tree, by: g.net.id }); return true; }
      this.action = null; const sw = this.beginSwing({ type: 'pick', effect: 'shake' }); sw.shake = a.tree; sw.step = { yaw, ux: 0, uz: 0, d: 0, s: 0 }; sw.face = yaw; return true; }
    const c0 = a.cells[0], busy = !now && this.action && this.action.type !== 'charge', st = now || busy ? null : this.stepPlan(c0, a.kind);
    const reap = { kind: a.kind, cells: a.kind === 'sickle' ? sickleRow(g, { x: c0[0], y: c0[1], z: c0[2] }, this.face, sickleCells(g.inv.item)) : a.cells };
    if (now){ this.reapStrike({ reap }); return true; }
    if (busy) return true;   /* still busy (a swing, eating): this press is spent */
    this.action = null; const sw = this.beginSwing({ type: a.kind === 'sickle' ? 'reap' : 'pick', effect: 'reap' }); sw.reap = reap;
    if (st){ sw.step = st; sw.face = st.yaw; } return true; }
  /* the step-in (owner 2026-12-17: the blade and the hands must reach the crop): he turns to the first cell and slides up to TUNING.harvest.stepMax
     toward it over stepSec, so the blade at contact (reachReap) or the hands at the pull (reachPick) land on the cell centre. Only forward, only
     onto a free spot with ground under it, not into water or onto another player; blocked = the clip plays where he stands (the turn still happens).
     The slide is ordinary body movement (update), so the usual position message shows it to friends. */
  stepPlan(cell, kind){ const g = this.g, W = g.world, B = this.body, H = TUNING.harvest, c = W.center(cell[0], cell[1], cell[2]);
    const dx = c.x - B.x, dz = c.z - B.z, dist = Math.hypot(dx, dz); if (dist < .05) return null;
    const yaw = Math.atan2(dx, dz), ux = dx / dist, uz = dz / dist, reach = kind === 'sickle' ? H.reachReap ?? .55 : H.reachPick ?? .2;
    let d = Math.max(0, Math.min(H.stepMax ?? .5, dist - reach));
    if (d > .02 && B.ground){ const x = B.x + ux * d, z = B.z + uz * d, [cx, , cz] = W.cellOf(x, 0, z);
      const blocked = B.hits(W, x, B.y + .01, z) || !B.hits(W, x, B.y - .12, z)   /* a block in the way / no ground under the new spot */
        || (g.room.isWater?.(cx, cz) && !g.room.wades?.(cx, cz))
        || [...(g.net?.remotes?.values() || [])].some(r => r.pos && Math.hypot(r.pos.x - x, r.pos.z - z) < B.r * 2 && Math.abs(r.pos.y - B.y) < 1.5);
      if (blocked) d = 0; } else d = 0;
    return { yaw, ux, uz, d, s: 0 }; }
  /* the contact of a reap or pick: the cells still ripe go to game.reap; one wear per accepted sickle swing (not per cell). A guest only
     asks; it remembers the cells so the harvest rustle plays when the host's farm message for one of them comes back (reapHeard). */
  reapStrike(a){ const g = this.g, F = g.farm, R = a.reap; if (!R) return;
    const cells = R.cells.filter(([x, y, z]) => { const c = F.at(x, y, z); return c && F.ripe(c) && !c.giant; }); if (!cells.length) return;
    if (R.kind === 'hand' && a.type === 'pick' && this.action === a) this.pickHold(a, F.at(...cells[0]));
    if (R.kind === 'sickle') this.cutFx(cells.map(c => F.at(...c)));
    if (g.net.guest){ const now = performance.now(); for (const [x, y, z] of cells) this.reapAsk.set(x + ',' + y + ',' + z, now); g.reap({ kind: R.kind, cells, by: g.net.id }); if (R.kind === 'sickle') this.wearTool(); return; }
    if (g.reap({ kind: R.kind, cells, by: g.net.id }) && R.kind === 'sickle') this.wearTool(); }
  /* the hand pull (owner 2026-12-17: the carrot comes out in his hands): from the pull to the end of FC_Pick a copy of the plant sits between
     his hands (on the right hand slot, kept at the middle of both hands, pickFollow); the plot plant goes at the same moment (the host's harvest;
     a guest hides it until the host's answer). The produce addressed to me is held back unseen until the pull ends (Drops.spawn asks
     pickHoldsAt), then goes into the bag from his hands as the held copy goes. */
  pickHold(a, c){ const slot = this.model?.userData.bones?.slotR?.b; if (!c || !slot) return;
    const m = cropModel(c.type); m.scale.setScalar(.75); slot.add(m); a.held = { m, x: c.x, y: c.y, z: c.z }; this.pickOn = a;
    const now = performance.now(); this.pulled = (this.pulled || []).filter(p => p.until > now).slice(-7); this.pulled.push({ x: c.x, y: c.y, z: c.z, until: now + (a.dur - a.t) * 1000 + 1000 });   /* a host answer arriving after the pull ended (ping): its produce still goes in from his hands, never from the plot */
    if (this.g.net.guest && c.m){ c.m.visible = false; setTimeout(() => { if (this.g.farm.at(c.x, c.y, c.z) === c && c.m) c.m.visible = true; }, 2500); } }   /* the host said no (or never answered): the plant comes back */
  pickFollow(){ const a = this.action, L = this.pickOn;
    if (L && L !== a){ L.held.m.removeFromParent(); this.pickOn = null; return; }
    if (!L) return; const B = this.model.userData.bones, m = L.held.m, slot = m.parent, v = this._pv || (this._pv = new THREE.Vector3());
    this.handsMid(v); v.y -= .12; slot.updateWorldMatrix(true, false); slot.worldToLocal(v); m.position.copy(v); m.scale.setScalar(.75 / (slot.getWorldScale(new THREE.Vector3()).x || 1));   /* the plant's root end just under the fists, the same size in the world whatever the rig's scale */
    m.quaternion.copy(slot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.root.quaternion)); m.visible = !this.g.cam || this.g.cam.mode !== 'first'; }
  handsMid(v){ const B = this.model?.userData.bones; if (!B?.slotR || !B?.slotL) return v.set(this.body.x, this.body.y + .4, this.body.z);
    const l = B.slotL.b.getWorldPosition(new THREE.Vector3()); return B.slotR.b.getWorldPosition(v).add(l).multiplyScalar(.5); }
  /* the sickle's cut (owner 2026-12-17: the blade must be seen going through the stalk): each cut plant stays as a copy for a moment after the
     contact, tips over away from him and shrinks away, so the blade is seen in the stalk on the contact frame. A guest hides the real plant at once
     (the host's answer removes it; no answer = it comes back). */
  cutFx(list){ const g = this.g, fx = Math.sin(this.face), fz = Math.cos(this.face);
    for (const c of list){ if (!c?.m) continue; const m = c.m.clone(true); m.position.copy(c.m.position); m.quaternion.copy(c.m.quaternion); m.scale.copy(c.m.scale); g.scene.add(m);
      (this.cuts || (this.cuts = [])).push({ m, t: 0, ax: new THREE.Vector3(fz, 0, -fx), q0: m.quaternion.clone(), s0: m.scale.clone() });
      if (g.net.guest){ c.m.visible = false; setTimeout(() => { if (g.farm.at(c.x, c.y, c.z) === c && c.m) c.m.visible = true; }, 2500); } } }
  cutFollow(dt){ if (!this.cuts?.length) return; const q = this._cq || (this._cq = new THREE.Quaternion());
    this.cuts = this.cuts.filter(k => { k.t += dt; const u = Math.min(1, k.t / .3), w = Math.max(0, 1 - Math.max(0, k.t - .08) / .3);
      k.m.quaternion.copy(q.setFromAxisAngle(k.ax, 1.3 * u * u)).multiply(k.q0); k.m.scale.copy(k.s0).multiplyScalar(w);
      if (w > 0) return true; k.m.removeFromParent(); return false; }); }
  /* seconds left of a hand pull holding the plant of the cell at (x, z), or 0 */
  pickHoldsAt(x, z){ const a = this.pickOn, W = this.g.world, near = p => { const c = W.center(p.x, p.y, p.z); return Math.hypot(c.x - x, c.z - z) < 1; };
    if (a && a === this.action && near(a.held)) return Math.max(.01, a.dur - a.t);
    const now = performance.now(); this.pulled = (this.pulled || []).filter(p => p.until > now);
    return this.pulled.some(near) ? .01 : 0; }   /* pulled a moment ago (within ~1 s after the pull): straight from his hands into the bag */
  get reapAsk(){ return this._reapAsk || (this._reapAsk = new Map()); }
  /* a guest: the host's farm message for a cell this player asked to reap (within 5 s): now the plant rustles */
  reapHeard(x, y, z, type){ const k = x + ',' + y + ',' + z, t = this._reapAsk?.get(k); if (t === undefined) return; this._reapAsk.delete(k); if (performance.now() - t > 5000) return;
    const g = this.g; if (type) g.discover(type);   /* the guest's own first find is discovered here, on the guest's device (the host skips the card for a harvest by someone else) */ g.sound.play('harvest'); g.particles.burst(g.world.center(x, y, z).add(new THREE.Vector3(0, .8, 0)), { color: '#ff8a2a', n: 10, speed: 2 }); }
  /* a critter (or the boss) within melee reach: combat keeps the main button even when a ripe crop is aimed at (same reach as strikeMob) */
  mobInReach(){ const g = this.g, b = this.body, reach = this.activeMelee(g.inv.item).reach;
    if (g.room.fight === 'on' && g.room.boss?.brain.hp > 0 && this.bossInReach(g.room.boss, reach)) return true;
    return !!g.mobs?.list.some(c => !c.dead && Math.hypot(c.body.x - b.x, c.body.z - b.z) < reach && Math.abs(c.body.y - b.y) < (b.ground ? 1.3 : TUNING.crit.airReachY)); }
  /* the first-find lift (crop harvest 2026-12-16/17): the keyed FC_Lift hop (character.js) with a big copy of the ripe plant above the head
     for TUNING.harvest.liftSec and the 'find' cue; the held tool is hidden meanwhile (update). Returns the action, so the card popup knows when it ends.
     The chibi arms cannot reach over the big head (Blender 2026-12-17), so the plant is not pinned to the hands: it pops in over the head at the
     hold (.25 s), large enough to read from the camera behind him, and pops out at the end. */
  lift(id, giant = false){ const g = this.g, L = liftCrop(id, giant, this.model, this.root.getWorldPosition(new THREE.Vector3()).y); g.scene.add(L.mesh);
    this.action = { type: 'lift', t: 0, dur: TUNING.harvest.liftSec, at: 1e9, crop: id, giant, deg: 165, liftMesh: L.mesh, lift: L };
    g.sound.play('find'); return this.action; }
  /* the lifted plant: large above the head during the hold (farm.js placeLift); gone once the lift ends (or a hurt cuts it short) */
  liftFollow(){ const a = this.action, L = this.liftOn;
    if (L && L !== a){ L.liftMesh.removeFromParent(); this.liftOn = null; }
    if (!a || a.type !== 'lift' || !a.liftMesh) return; this.liftOn = a; const v = this.root.getWorldPosition(this._lv || (this._lv = new THREE.Vector3()));
    const dur = a.dur || TUNING.harvest.liftSec, t = a.t; placeLift(a.lift, v, t, dur, !this.g.cam || this.g.cam.mode !== 'first');
    const turn = Math.min(1, t / Math.max(.01, dur * .3)), e = 1 - (1 - turn) ** 3, cam = this.g.cam;
    if (cam && cam.mode !== 'first') this.root.rotation.y = this.face + angDiff(this.face, cam.yaw + Math.PI) * e; }   /* he turns to show it to the camera (the body only: his facing and aim stay, so a row cut right after still goes the way he faced) */
  /* special fertiliser (crop harvest Task 3): one sack on one plot for one growing round. The host applies it (farm.fertilise) and the sack is used
     only when that works; a guest asks (net 'fert') and its sack goes when the host's farm 'fert' answer for this plot comes back (fertHeard). */
  fertUse(t){ const g = this.g, F = g.farm; if (!t || !g.rules.build) return this.nope();
    if (g.world.lock && g.world.lock(t.x, t.z)){ this.lockedSay(); return this.nope(); }
    const why = F.fertWhy(t.x, t.y, t.z); if (why !== 'ok'){ this.nope(); if (why !== 'no') g.hud.say(g.t(why === 'ripe' ? 'fert_ripe' : 'fert_already'), 2200); return; }
    this.swing = .3;
    if (g.net.guest){ this.fertAsk = { k: F.key(t.x, t.y, t.z), at: performance.now() }; g.net.send({ k: 'fert', x: t.x, y: t.y, z: t.z }); return; }
    if (!F.fertilise(t.x, t.y, t.z)) return this.nope();
    this.fertDone(t.x, t.y, t.z, true); }
  fertDone(x, y, z, fromSel){ const g = this.g, I = g.inv;
    if (fromSel && I.slots[I.sel]?.id === 'fertiliser') I.takeSel(); else I.remove('fertiliser', 1);
    g.sound.play('plant'); g.particles.burst(g.world.center(x, y, z).add(new THREE.Vector3(0, .6, 0)), { color: '#e8c13a', n: 10, speed: 1.4, up: 1.6, size: .6 });
    g.particles.burst(g.world.center(x, y, z).add(new THREE.Vector3(0, .6, 0)), { color: '#9ccc3c', n: 6, speed: 1.2, up: 1.4, size: .5 });
    g.hud.say(g.t('fert_done'), 2200); g.track('farm', { action: 'fert', crop: g.farm.at(x, y, z)?.type || '' }); g.saveSoon(); }
  fertHeard(x, y, z){ const a = this.fertAsk; if (!a || a.k !== x + ',' + y + ',' + z || performance.now() - a.at > 5000) return; this.fertAsk = null; this.fertDone(x, y, z, false); }
  needSickle(){ this.nope(); const n = performance.now(); if (this.sickleT && n - this.sickleT < 2500) return; this.sickleT = n; this.g.hud.say(this.g.t('need_sickle'), 2500); }
  /* the host's harvest of one ripe crop; `by` (a peer id, default me) gets the produce: it flies to them and only they can take it */
  harvest(c, by = this.g.net.id){
    const g = this.g, F = g.farm, K = CROPS[c.type], H = TUNING.crops.harvest, mine = by === g.net.id;
    if (F.at(c.x, c.y, c.z) !== c || !F.ripe(c)) return;
    const p = c.m.position.clone().add(new THREE.Vector3(0, c.type === 'corn' ? 1 : .3, 0)), wild = F.wild(c);
    F.useFert(c.x, c.y, c.z);   /* the special fertiliser lasted this growing round (crop harvest Task 3) */
    if (wild){ c.stage = 1; c.t = 0; c.regrowing = false; F.draw(c); F.share(c.x, c.y, c.z, 'crop', c); }   // free field corn (island v6) is never pulled up: it goes back to a young plant
    else if (K.regrow){
      F.set(c.x, c.y, c.z, c.type, 2, true);
      F.share(c.x, c.y, c.z, 'crop', c);
    } else {
      F.remove(c); F.share(c.x, c.y, c.z, 'crop', { type: c.type, stage: -1 });
    }
    const Z = TUNING.zone, n = Math.round(wild ? Z.wildCornYield : K.regrow ? H.regrowProduce : H.produce), seeds = Math.round(wild ? Z.wildCornSeeds : H.seed);   /* free field corn: wild corn, fewer, no seed (economy fix 2026-12-20) */
    if (n) g.drops.spawn(wild ? 'corn_wild' : K.give, p.x, p.y, p.z, { n, to: by });
    if (!K.regrow && seeds > 0) g.drops.spawn(K.seeds, p.x, p.y, p.z, { n: seeds, to: by });
    if (mine){ g.learnedCrops.add(c.type); g.discover(c.type); }   /* a first find on this device: the lift + teaching card (engine/ui/card-popup.js, deduped by card id) */
    g.particles.burst(p, { color: '#ff8a2a', n: 10, speed: 2 }); g.sound.play('harvest'); if (mine) this.swing = .3;   // pulling the plant: a leafy rustle (the loot then sounds as it lands in the bag)
    if (mine){ g.track('farm', { action: 'harvest', crop: c.type, n }); g.track('skill', { skill: 'growing', detail: c.type }); } g.saveSoon();
  }
  // holding the button with nothing to hit still swings (sword slashes the air, tools chop, hands punch)
  airSwing(){ if (this.action) return; const it = this.g.inv.item, sword = it.melee && !it.tool;
    this.beginSwing({ type: sword ? 'slash' : it.tool ? 'mine' : 'punch', whiff: !!it.tool && !sword });
    if (!it.tool) this.g.sound.play(sword ? 'slash' : 'punch'); this.tire(TUNING.stamina.airSwing); }
  strike(a){
    const g = this.g;
    if (a.effect === 'till'){ this.tillStrike(a); return; }
    if (a.effect === 'reap'){ this.reapStrike(a); return; }
    if (a.effect === 'shake'){ this.g.reap({ kind: 'shake', tree: a.shake, by: this.g.net.id }); return; }   /* the hands reach the trunk: the host shakes it (fruit-trees.js) */   /* crop harvest: the hand or blade reaches the crop */
    if (a.prop != null){
      const prop = a.prop;
      a.prop = null;
      if (g.room.breakables?.swing(prop, this, a) && !a.mob && !a.boss && !a.mobs?.length) this.wearTool();
    }
    if (a.effect === 'dig'){ this.digStrike(a); return; }
    if (a.effect === 'legacyDig'){ this.legacyDigContact(a); return; }
    if (a.boss){ a.boss = false; const boss = g.room.boss; if (boss && this.bossInReach(boss, a.melee.reach) && (a.bossHit = boss.hitFrom(a.melee.dmg, { x: this.body.x, z: this.body.z }, 'me', g.inv.item.backBonus || 1)).dmg){ this.wearTool(); if (g.inv.item.kind === 'sword') g.swordFx.hit(new THREE.Vector3((this.body.x + boss.x) / 2, this.body.y + 1.1, (this.body.z + boss.z) / 2), toolTier(g.inv.item), !!(a.crit || a.bossHit.back), 'boss'); } }   /* the owner's sword 'โช๊ะ' cut + cut line on the boss too, the boss's punch take plays under it (owner 2026-12-18) */
    if (a.mobs){ const L = a.mobs; a.mobs = null; for (const m of L) this.strike({ ...a, mob: m }); return; }   /* sword spin: everything around is hit */
    if (a.type === 'eat'){ const s = g.inv.slots[g.inv.sel]; if (s && s.id === a.food.id){ g.inv.takeSel(); this.heal(a.food.food.heal); if (a.food.food.buff) this.setBuff(a.food.food.buff); g.track('item_use', { item: a.food.id, effect: 'heal', amount: a.food.food.heal }); } return; }
    const m = a.mob; if (!m || m.dead) return; if (a.id && Math.hypot(m.body.x - this.body.x, m.body.z - this.body.z) > (a.melee.reach || 1.5) + .6) return;   /* it got away before the blow landed */ const pos = new THREE.Vector3(m.body.x, m.body.y + .5, m.body.z);
    const CR = TUNING.crit, wear = currentWear(), crit = a.crit ?? (Math.random() < critChance((a.id ? a.jump : a.jump || !this.body.ground) ? CR.jumpChance : CR.chance, playerStats(undefined, wear).luk, gearBonus(wear).critChance)); a.crit = crit;   /* critical hit (gameplay.html item 9, option A): 10% on the ground, 30% when the swing starts in the air; LUK and gear add to it */
    const swordHit = g.inv.item.kind === 'sword';   /* swords: cut line + ring + spark streaks instead of stars (owner 2026-12-09) */
    if (crit && !a.critDone){ a.critDone = true; a = { ...a, melee: { ...a.melee, dmg: Math.round(a.melee.dmg * CR.mult) } }; g.hitStop(CR.stopMs); if (!swordHit) g.particles.burst(pos, { color: '#ffd21f', n: CR.stars, shape: 'star', speed: 5.5 }); }
    if (swordHit) g.swordFx.hit(pos, toolTier(g.inv.item), a.crit, m.kind); else g.particles.burst(pos, { color: '#fff6c8', n: 8, shape: 'star', speed: 3.5 }); g.sound.mobHit(m.kind, a.crit, swordHit); if ((a.level || 0) >= 2) g.sound.play('slam'); g.cam.shake = a.crit ? TUNING.crit.shake : .3; g.floaters.add(pos, (a.crit ? '★' : '-') + a.melee.dmg, a.crit ? 'dmg crit' : 'dmg', (.9 + Math.min(a.melee.dmg, 6) * .12) * (a.crit ? TUNING.crit.textSize : 1));
    g.readouts && g.readouts.fight(m, true); if (g.net && g.net.guest){ m.flash = .2; g.sound.mobCry(m.kind, 'ouch') || g.sound.play('mob-hurt'); if (m.K.dummy) g.mobs.hit(m, a.melee.dmg, this.body); g.net.send({ k: 'hit', i: g.mobs.list.indexOf(m), dmg: a.melee.dmg, x: this.body.x, z: this.body.z }); return; }
    this.wearTool(); const down = g.mobs.hit(m, a.melee.dmg, this.body, a.crit ? TUNING.crit.knock : 1); g.sound.mobCry(m.kind, down ? 'die' : 'ouch') || g.sound.play(down ? 'mob-die' : 'mob-hurt'); if (down){ g.mobs.dropLoot(m, pos); g.particles.burst(pos, { color: mobColor(m), n: 14, speed: 4 }); g.particles.burst(pos, { color: '#FFF8EC', n: 6, speed: 3 }); g.track('mob_defeat', { mob: m.kind, weapon: g.inv.item.id, hits: m.hits }); g.bus.emit('mob_defeat', m); }
  }
  setBuff(id){
    const g = this.g, B = TUNING.crops.buff;
    if (!id && !this.buff) return;
    this.buff = id ? { id, until: B.sunrise % 24 } : null;
    this.guardCarry = 0;
    this.maxSp = maxStamina(TUNING.player.stamina, playerStats().sta) + (id === 'energy' ? B.energyStamina : 0);   /* gear stamina + the corn energy buff */
    this.sp = Math.min(this.maxSp, this.sp + (id === 'energy' ? B.energyStamina : 0));
    if (id === 'swim') this.wetT = 0;
    g.hud.stamina(this.sp, this.maxSp); g.hud.buff();
  }
  hurt(n, cause, from){
    const g = this.g; if (this.safe > 0 || !g.rules.damage || (cause === 'water' && this.buff?.id === 'swim')) return; this.safe = TUNING.gear.hurtCooldownSec;
    if (cause === 'critter' || cause?.startsWith('boss_')){ const stats = playerStats(); if (rollDodge(stats.dodge)) return; n = applyDef(n, stats.def); }
    if (this.buff?.id === 'guard'){
      this.guardCarry += n * Math.min(1, TUNING.crops.buff.guardReduction);
      const blocked = Math.floor(this.guardCarry);
      this.guardCarry -= blocked; n -= blocked;
      if (n <= 0) return;
    }
    if (g.room.id === 'dungeon' && Math.ceil(this.hp / 2) > Math.ceil(Math.max(0, this.hp - n) / 2))
      vibrate(g, TUNING.dungeonFx.hurtVibrateMs);
    if (this.seatSpot) this.stand(); this.hp -= n; this.action = { type: 'hurt', t: 0, dur: .35, at: 9 };
    if (from){ const d = Math.hypot(this.body.x - from.x, this.body.z - from.z) || 1; this.body.kx = (this.body.x - from.x) / d * 6; this.body.kz = (this.body.z - from.z) / d * 6; this.body.vy = 4.5; }
    g.sound.play('hurt'); g.cam.shake = .5; g.hud.hurt(); g.floaters.add(new THREE.Vector3(this.body.x, this.body.y + 1.7, this.body.z), '-' + n, 'hurt', .9 + Math.min(n, 6) * .12); g.track('hurt', { cause, amount: n, hp: Math.max(0, this.hp) });
    if (g.room.fight === 'on') g.room.boss?.playerHurt?.(this.hp);
    if (this.hp <= 0){
      if (g.rules.balloon && g.room.balloon) return g.room.balloon(g, this);
      g.track('respawn', { cause }); this.hp = this.maxHp; this.spawn(...g.room.spawn); this.shieldT = TUNING.night.respawnShield; this.safe = Math.max(this.safe || 0, TUNING.night.respawnShield);   /* night hunters: a few seconds' peace after getting up (owner 2026-12-16) */ g.hud.say(g.t('rest'), 3000); }
    g.hud.hearts(this.hp, this.maxHp);
  }
  heal(n){ this.hp = Math.min(this.maxHp, this.hp + n); this.g.hud.hearts(this.hp, this.maxHp); this.g.floaters.add(new THREE.Vector3(this.body.x, this.body.y + 1.6, this.body.z), '+' + n, 'heal', 1 + Math.min(n, 6) * .1); this.g.sound.tone(660, 990, .18, 'sine', .3); }
  /* the tool bounces off something it can't dig (bedrock, paths, boat deck, locked ground): a clear clang, a few sparks, a small shake (owner 2026-12-09) */
  bonk(t, b){ const g = this.g, B = TUNING.blockedSfx, now = performance.now(); if (this.bonkT && now - this.bonkT < B.everyMs) return; this.bonkT = now;
    const id = b ? b.id : g.world.get(t.x, t.y, t.z), bb = b || BLOCKS[id], it = g.inv.item; g.sound.blocked(bb ? bb.id : 'stone', it.tool || it.melee ? toolTier(it) : '');
    g.particles.burst(g.world.center(t.x, t.y, t.z), { color: '#FFE9A8', n: B.sparks, speed: 3.2, up: 1.2 }); g.cam.shake = Math.max(g.cam.shake, B.shake); }
  lockedSay(){ const n = performance.now(); if (this.lockT && n - this.lockT < 2500) return; this.lockT = n; this.g.sound.play('no'); this.g.hud.say(this.g.t('home_locked'), 2500); }
  wearTool(bite){ const g = this.g, id = g.inv.item.icon; if (g.inv.item.kind === 'rod' && !bite) return;   /* a rod only wears on a real bite (fishing.js), never on a punch or dig (final review I4) */
    if (g.inv.wear(1)){ g.sound.play('no'); g.sound.tone(520, 180, .3, 'triangle', .3); g.cam.shake = .15;
      const p = new THREE.Vector3(this.body.x, this.body.y + .9, this.body.z); g.particles.burst(p, { color: '#c9d1d9', n: 10, speed: 3 }); g.hud.say(g.t('tool_broke'), 2500); g.track('tool_break', { item: id }); this.mineUp(); } }
  nope(slot){ this.g.sound.play('no'); this.g.hud.shake(slot); }

  update(dt, t, impactPaused = false){
    if (this.g.room.boss?.talk?.paused) return;
    const g = this.g, inp = g.input, b = this.body, first = g.cam.mode === 'first';
    g.hud.mainButton();   /* the main button follows the aim too: a hand at a ripe carrot, a sickle at ripe corn (first, so a picture change never hides the Fill tag for a frame) */
    { const w = g.inv.water(); g.hud.fillChip(!!w && w.w < w.cap && this.nearWater()); }   /* facing water with a can that is not full: the main button says Fill */
    const stats = playerStats(), maxSp = maxStamina(TUNING.player.stamina, stats.sta) + (this.buff?.id === 'energy' ? TUNING.crops.buff.energyStamina : 0);
    if (maxSp !== this.maxSp){ this.maxSp = maxSp; this.sp = Math.min(this.sp, maxSp); g.hud.stamina(this.sp, maxSp); }
    const mag = Math.min(1, Math.hypot(inp.move.x, inp.move.y));
    if (mag > .12 && this.sitting) this.stand();
    const P = TUNING.player, swinging = !!this.action?.tool; this.running = mag > .12 && mag >= P.runAt && this.sp > 0 && !this.mining && !swinging;   /* mid-swing: no running, and the walk slows to P.swingMove so the body never glides under the swing (owner 2026-12-16) */   /* stick pushed (almost) all the way = run (owner 2026-12-05) */
    if (mag > .12){ const dir = g.cam.yaw + Math.atan2(-inp.move.x, -inp.move.y), sp = (this.running ? P.run : (this.sp > 0 ? P.walk : P.tiredWalk) * mag) * stats.spd * this.wadeK('speed') * (swinging ? (P.swingMove ?? .3) : 1); this.tire(dt * (this.running ? TUNING.stamina.sprintPerSec : TUNING.stamina.runPerSec * mag)); b.vx = Math.sin(dir) * sp; b.vz = Math.cos(dir) * sp;
      if (!first) this.face += angDiff(this.face, dir) * Math.min(1, dt * 12); this.speed = sp; this.phase += dt * Math.min(1, mag * 1.4) * 7.6 * (this.running ? P.runSteps : 1); }   /* about 2.4 steps a second whatever the speed; the foot plants at each half turn of the phase */
    else { b.vx = b.vz = 0; this.speed = 0; }
    if (first && !this.seatSpot) this.face = g.cam.yaw;
    const lim = g.world.H0 + 3; b.x = Math.max(-lim, Math.min(lim, b.x)); b.z = Math.max(-lim, Math.min(lim, b.z));
    if (mag > .12 && this.action?.step) this.action.step = null;   /* the stick takes over: the step-in is called off for good (never resumed later from wherever he walked) */
    const st = this.action && this.action.step, x0 = b.x, z0 = b.z;   /* reap / pick step-in (stepPlan): turn to the crop, slide toward it */
    if (st){ if (!first) this.face += angDiff(this.face, st.yaw) * Math.min(1, dt * 30);
      if (st.d > 0 && st.s < st.d){ const u = Math.min(1, (this.action.t + dt) / Math.max(.01, TUNING.harvest.stepSec ?? .12)), want = st.d * (u * u * (3 - 2 * u)) - st.s; b.vx = st.ux * want / dt; b.vz = st.uz * want / dt; } }
    const wasGround = b.ground, vy0 = b.vy, r = this.seatSpot ? null : b.step(g.world, dt);
    if (st && st.d > 0){ const moved = (b.x - x0) * st.ux + (b.z - z0) * st.uz; st.s += moved; if (r?.bumped) st.d = st.s; b.vx = b.vz = 0; }   // Chair anchors support the body (owner 2026-12-09).
    if (r?.landed > 3.4) this.hurt(Math.min(6, Math.floor(r.landed - 2.4)), 'fall');
    const wasWade = this.wading; this.waterCheck();
    /* into the water (owner 2026-12-16): a splash when the feet go through the surface from the air, sized by how fast they came down; landing in the water splashes, never thuds */
    if (this.wading && !wasWade && !wasGround){ this.splashT = t; g.sound.splash(.6 + Math.min(1.2, -vy0 * .09)); this.splashFx(1 + Math.min(1, -vy0 * .08)); }
    if (!wasGround && b.ground){ if (!this.wading) g.sound.play('land'); else if (!(this.splashT > t - .5)){ g.sound.splash(.55); this.splashFx(.7); } }
    // footsteps sound when a foot lands (each half walk cycle), with the sound of the ground under it
    const fall = Math.floor((this.phase + .25) / Math.PI); if (!this.feetOK && b.ground && this.speed > 0 && fall !== this.lastFall){ const [fx, fy, fz] = g.world.cellOf(b.x, b.y - .05, b.z), gb = BLOCKS[g.world.get(fx, fy, fz)]; if (this.wading) this.wadeStep(b.x, b.z); else g.sound.step(gb ? gb.id : 'grass'); } this.lastFall = fall;
    const [cx, , cz] = g.world.cellOf(b.x, 0, b.z), water = g.room.isWater?.(cx, cz) ?? (b.y < SEA + .1);
    if (b.ground){
      if (water && !g.room.wades?.(cx, cz) && b.y < (g.room.waterHeight?.(cx, cz) ?? SEA) + .1){
        if (this.buff?.id === 'swim') this.wetT = 0;
        else { this.wetT += dt; if (this.wetT > .7){ this.wetT = 0; this.hurt(1, 'water'); this.spawn(...(this.lastSafe ?? g.room.spawn)); } }
      }
      else { this.wetT = 0; if (!water) this.lastSafe = [b.x, b.z, b.y]; }
    }
    // recover: a little while standing still, fast while sitting
    const rec = this.sitting ? TUNING.stamina.restSit : (this.speed === 0 && !this.mining ? TUNING.stamina.restIdle : 0); if (rec && this.sp < this.maxSp){ this.sp = Math.min(this.maxSp, this.sp + rec * dt); }
    if (this.sitting){ const was = this.restT / 6 | 0; this.restT += dt; if ((this.restT / 6 | 0) > was && this.hp < this.maxHp){ this.hp++; this.g.hud.hearts(this.hp, this.maxHp); } }   /* one point each 6 s of sitting (the old check was true on every frame of a 0.1 s window, so several points came at once) */
    if ((this.spShown | 0) !== (this.sp | 0)){ this.spShown = this.sp; g.hud.stamina(this.sp, this.maxSp); }
    this.aim();
    if (this.mining && !(this.action && this.action.type !== 'mine')){ if (!this.strikeMob()){ this.dig(dt); if (!this.mineT) this.airSwing(); } }
    if (CHARGE_ON && !this.kitDone){ this.kitDone = true;   /* test kit for the owner: game.html?fam=A&kit adds better tools, so charge levels 2 and 3 can be tried */
      if (new URLSearchParams(location.search).has('kit')) for (const id of ['pickaxe_iron', 'pickaxe_diamond', 'shovel_diamond', 'hoe_iron', 'hoe_diamond', 'sword_iron', 'sword_diamond']) if (ITEMS[id] && !this.g.inv.count(id)) this.g.inv.add(id, 1, true); }
    this.chargeTick(dt); if (CHARGE_ON){ if (this.proxy) this.wobble(dt); if (this.mineKey && performance.now() > (this.crackUntil || 0)) this.stopDig(); }
    /* swings: one clock (advanceSwing); while a hit's freeze frame holds, the swing and its pose hold too. Other actions keep their timers. */
    let sw = null, contact = false, done = false, hold = false;
    if (this.action && this.action.id){ sw = this.action;
      if (!sw.hit && sw.itemId !== g.inv.item.id && sw.type !== 'pick') { this.action = null; sw = null; }   /* changed item before the blow landed: the swing is called off (not a hand pull: produce landing in an empty hand slot must not stop the next pick) */
      else if (impactPaused && sw.hit) hold = true;
      else ({ contact, finished: done } = this.advanceSwing(dt)); }
    else if (this.action){ const a = this.action; a.t += dt; if (!a.hit && a.t >= a.at){ a.hit = true; this.strike(a); } if (a.t >= a.dur) this.action = null; }
    if (this.swing > 0) this.swing -= dt;
    if (this.shieldT > 0) this.shieldT -= dt;
    if (this.safe > 0){ this.safe -= dt; this.root.visible = !first && Math.sin(t * 40) > -.2; } else this.root.visible = !first;
    const hop = 0;   // the walk bob now comes from the Animator
    if (!hold){ this.root.position.set(b.x, b.y + hop, b.z); this.root.rotation.y = this.face; }
    const [sx, , sz] = g.world.cellOf(b.x, 0, b.z); this.shadow.position.set(b.x, g.world.top(sx, sz) + .03, b.z); this.shadow.visible = false;
    if (!hold) g.anim.update(dt, { model: this.model, speed: this.speed, phase: this.phase, ground: b.ground, vy: b.vy, action: this.seatSpot ? this.sitPose : this.action || this.sitPose, hold: sw ? sw.itemId : g.holding(), face: this.face, t, hideHeld: first || this.action?.type === 'lift' });
    this.liftFollow(); this.pickFollow(); this.cutFollow(dt);
    if (contact){ sw.hit = true; if (sw.effect !== 'none') this.strike(sw); }   /* the pose above is the contact pose: the hit lands now */
    if (contact && sw.crit && g.anim.trail?.action === sw) g.anim.trail.impact(false);
    if (done) this.finishSwing(sw);
    this.feet(dt);
  }
  /* in the water (owner 2026-12-16): feet below the surface of the creek, the pond or the sea. Slower walk and swings, more tiring, water sounds (TUNING.wade) */
  waterCheck(){ const g = this.g, b = this.body, [cx, , cz] = g.world.cellOf(b.x, 0, b.z), h = g.room.waterHeight?.(cx, cz);
    this.waterY = h; this.wading = h != null && b.y < h - .05 && !this.seatSpot; }
  wadeK(k){ return this.wading ? TUNING.wade[k] : 1; }
  splashFx(k = 1){ const g = this.g, b = this.body; if (this.waterY == null) return; const p = new THREE.Vector3(b.x, this.waterY + .05, b.z);
    g.particles.burst(p, { color: '#d8f6ff', n: Math.round(10 + 10 * k), speed: 1.6 + k, up: 2.2 + k * 1.4, size: .55, gravity: 14 }); }
  wadeStep(x, z){ const g = this.g; g.sound.slosh(this.running); if (this.waterY == null) return;
    g.particles.burst(new THREE.Vector3(x, this.waterY + .04, z), { color: '#d8f6ff', n: this.running ? 7 : 4, speed: this.running ? 1.4 : .9, up: this.running ? 1.8 : 1.1, size: .4, gravity: 14 }); }
  /* footsteps from the real feet (owner 2026-12-05): each foot bone that comes down onto the ground plays a step in the sound of the
     ground under it, and when running kicks up a little puff of ground-coloured cubes from that foot (TUNING.runDust) */
  feet(dt){ const g = this.g, b = this.body, B = this.model && this.model.userData.bones; this.feetOK = !!(B && B.footl && B.footr); if (!this.feetOK) return;
    const F = this.footSt || (this.footSt = { l: { lo: 9, up: false }, r: { lo: 9, up: false } }), D = TUNING.runDust, v = this._fv || (this._fv = new THREE.Vector3());
    for (const k of ['l', 'r']){ const f = F[k]; B['foot' + k].b.getWorldPosition(v); const h = v.y - b.y;
      f.lo = Math.min(f.lo + dt * .05, h);
      if (!b.ground || this.speed <= 0){ f.up = false; continue; }
      if (h > f.lo + D.lift) f.up = true;
      else if (f.up && h < f.lo + D.plant){ f.up = false; const [cx, cy, cz] = g.world.cellOf(v.x, b.y - .05, v.z), gb = BLOCKS[g.world.get(cx, cy, cz)], id = gb ? gb.id : 'grass';
        if (this.wading){ this.wadeStep(v.x, v.z); continue; }   /* in the water: a slosh and a little spray instead of a footstep and dust */
        g.sound.step(id, this.running ? D.runVol : 1);
        if (this.running){ const s = Math.hypot(b.vx, b.vz) || 1; g.particles.runDust(new THREE.Vector3(v.x, b.y, v.z), b.vx / s, b.vz / s, tint(id), dustFor(id, D)); } } } }
}

/* bigger puffs on loose ground (owner fix7, 2026-12-10): sand and dirt use their own cube count and size (TUNING.runDust nSand/sizeSand, nDirt/sizeDirt); grass, stone, wood keep n/size */
const DUST_SAND = new Set(['sand', 'chalk_sand', 'ripple_sand']), DUST_DIRT = new Set(['soil', 'farmland', 'farmwet', 'packed_trail', 'ochre_clay']);
export function dustFor(id, D){ const k = DUST_SAND.has(id) ? 'Sand' : DUST_DIRT.has(id) ? 'Dirt' : ''; return k ? { ...D, n: D['n' + k] ?? D.n, size: D['size' + k] ?? D.size, light: D['light' + k] ?? D.light } : D; }
export function tint(id){ return { grass: '#62c24a', soil: '#c98a52', stone: '#9aa3ad', log: '#8a5530', planks: '#d29a5c', leaves: '#3fae4a', fruit_leaves: '#3fae4a', sand: '#f2d68c', brick: '#d4553a', gold: '#ffd23f', iron_ore: '#9aa3ad', copper_ore: '#9aa3ad', silver_ore: '#9aa3ad', diamond_ore: '#9aa3ad', bed: '#d29a5c', farmland: '#b47a46', farmwet: '#8a5a34', packed_trail: '#c9563f', ochre_clay: '#d49a4a', moss_turf: '#4f9a3e', pebble_bed: '#8d9aa6', basalt: '#5e5650', shell_limestone: '#efe4cc', chalk_sand: '#f3e6c8', ripple_sand: '#e3c98e', coal_ore: '#2e2a27', lava: '#f47b32' }[id] || '#fff3df'; }
// glow colour of the cracks just before a block breaks: ores glow in their own colour, everything else warm cream
const GLOW = { iron_ore: '#ffc58a', copper_ore: '#ff9b5c', silver_ore: '#e4f6ff', diamond_ore: '#7ff3ff', gold: '#ffd84a' };
function cracks(glow){   /* finer cracks (owner 2026-12-05): one branching crack drawn at 128 px that grows with each stage; each line is a thin dark groove with a pale lip under it, thinner towards its tips. glow: the main lines get a lit core in the glow colour */
  const S = 128, C = S / 2; let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, segs = [];
  const grow = (x, y, ang, len, w, d, main) => { for (let k = 0; k < len; k++){ ang += (r() - .5) * .9; const step = 5 + r() * 5, nx = x + Math.cos(ang) * step, ny = y + Math.sin(ang) * step; segs.push({ x, y, nx, ny, w, d: d + k, main });
      if (r() < .22 && w > 1) grow(nx, ny, ang + (r() < .5 ? -1 : 1) * (.6 + r() * .6), Math.max(2, len - k - 2), w * .6, d + k + 1, false);
      x = nx; y = ny; w = Math.max(.8, w * .9); if (x < 2 || y < 2 || x > S - 2 || y > S - 2) break; } };
  for (let i = 0; i < 5; i++) grow(C + (r() - .5) * 6, C + (r() - .5) * 6, i / 5 * 6.283 + r() * .8, 8 + (r() * 4 | 0), 3, 0, true);
  const maxD = Math.max(...segs.map(q => q.d)) + 1;
  return [1, 2, 3, 4, 5].map(stage => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round';
    const vis = segs.filter(q => q.d < maxD * stage / 5), line = (q, w, col, o = 0) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(q.x + o, q.y + o); g.lineTo(q.nx + o, q.ny + o); g.stroke(); };
    vis.forEach(q => line(q, q.w * .9, 'rgba(255,246,228,.35)', 1.2));
    vis.forEach(q => line(q, q.w, 'rgba(38,20,6,.78)'));
    if (glow) vis.filter(q => q.main).forEach(q => line(q, Math.max(.8, q.w * .45), glow));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
}
