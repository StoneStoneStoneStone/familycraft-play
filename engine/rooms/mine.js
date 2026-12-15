// Room: the mine under Uncle Buffy's forge (owner picks 2026-12-10, design/mine/MINE-SPEC.md). Reached through the timber portal beside his lot.
// Floors 1-2 so far: stone and coal to dig, Coal Bats, lanterns where you come back after a fall, and a ladder home at F1's entry.
// The layout is the day's (mine-layout.js, new at 00:00 Bangkok, the same for everyone). The room is rebuilt every visit (persist: false), but the
// blocks dug today stay dug (kept per date on this device), so walking out and back in does not refill the coal.
// The family brings the home bag; what they gain here is staged for the next home load (mine-bag.js, the home's dungeonLoot path).
import * as THREE from 'three';
import { BLOCK, BLOCKS } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { store } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { leadTravel } from './dungeon/travel.js';
import { partyRing } from './party-ring.js';
import { islandSign } from './home-island.js';
import { mineLayout, bangkokDate, MINE } from './mine-layout.js';
import { mineGains } from './mine-bag.js';

const RING_BACK = 'mine-ladder-return', MINED = 'fc-mine-mined-', LIT = 'fc-mine-lights-', BAT = 'coalbat';
const C = { oak: '#B57A4E', oakL: '#E0A86C', iron: '#4A4F55', sun: '#FFC94D', glow: '#FFB347', cave: '#2A211C' };
const homeBag = () => { const inv = store.get(HOME_SAVE)?.inv; return Array.isArray(inv) && inv.some(s => s && s.n > 0) ? inv : { sword: 1, pickaxe: 1 }; };

export default {
  id: 'mine', persist: false, size: MINE.size, height: MINE.height,
  rules: { build: true, harvest: true, damage: true, place: 'light' },   /* dig anything; only lights (torch, lantern...) can be set down */
  words: {
    th: { mine_hint: 'ขุดหินกับถ่าน เดินตามทางลงไปชั้น 2', mine_lantern: 'ถึงตะเกียงแล้ว ถ้าล้มจะกลับมาที่นี่', mine_floor2: 'ชั้น 2', mine_back: 'กลับบ้าน' },
    en: { mine_hint: 'Dig stone and coal. Follow the way down to floor 2', mine_lantern: 'Lantern reached. If you fall, you come back here', mine_floor2: 'Floor 2', mine_back: 'Back home' }
  },
  get start(){ return homeBag(); },
  spawn: [0, 0], spawnFace: 0,

  build(game){
    const W = game.world, T = TUNING.mine, date = this.date = bangkokDate();
    const L = this.layout = mineLayout(date, [1, 2], { coal: [T.coalF1, T.coalF2], bats: [T.batsF1, T.batsF2] });
    const ids = { stone: BLOCK.stone, coal_ore: BLOCK.coal_ore, pebble_bed: BLOCK.pebble_bed, bedrock: BLOCK.bedrock };
    for (let y = 0; y < L.height; y++) for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++){ const c = L.cellAt(x, y, z); if (c !== 'air') W.set(x, y, z, ids[c]); }
    /* what was dug today stays dug; older days are forgotten */
    for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && (k.startsWith(MINED) || k.startsWith(LIT)) && !k.endsWith(date)) localStorage.removeItem(k); }
    this.mined = store.get(MINED + date, []); for (const k of this.mined){ const [x, y, z] = k.split(',').map(Number); if (W.get(x, y, z) !== BLOCK.bedrock) W.set(x, y, z, 0); }
    /* the lights the family set down today stay where they were put (game.js builds them from these cells and faces) */
    this.lit = store.get(LIT + date, []); this.lightFaces = {};
    for (const [x, y, z, b, n] of this.lit) if (!W.get(x, y, z)){ W.set(x, y, z, b); this.lightFaces[x + ',' + y + ',' + z] = n; }
    this.off?.(); this.off = game.bus.on('block_break', e => { if (game.room !== this || game.net.guest) return; this.mined.push(e.x + ',' + e.y + ',' + e.z); store.set(MINED + date, this.mined);
      const before = this.lit.length; this.lit = this.lit.filter(([x, y, z]) => x !== e.x || y !== e.y || z !== e.z); if (this.lit.length !== before) store.set(LIT + date, this.lit); });
    this.offPlace?.(); this.offPlace = game.bus.on('block_place', e => { if (game.room !== this || game.net.guest || !BLOCKS[e.b]?.light) return; this.lit.push([e.x, e.y, e.z, e.b, e.n || [0, 1, 0]]); store.set(LIT + date, this.lit); });
    /* a cave: no sun, warm low fill, dark background; the lanterns carry the light */
    game.sun.visible = false; game.water.visible = false;
    game.hemi.color.set('#FFE2B8'); game.hemi.groundColor.set('#3A2A20'); game.hemi.intensity = T.mineFill;
    game.scene.traverse(o => { if (o.isAmbientLight) o.intensity *= .55; });
    game.scene.background.set(C.cave); game.scene.fog.color.set(C.cave); game.scene.fog.near = 14; game.scene.fog.far = 34;
    this.group = new THREE.Group(); game.scene.add(this.group);
    const at = ([x, z], y) => new THREE.Vector3(W.wx(x), y, W.wx(z));
    this.lanterns = L.floors.flatMap(f => f.lanterns.map((c, i) => { const p = at(c, f.y); this.lantern(p); return { p, f: f.n, lit: f.n === 1 && i === 0 }; }));   /* F1's entry lantern is where we start: already lit, no toast over the welcome hint */
    /* the ladder home at F1's entry, with its ring; arriving players stand in it, so it waits until they step out once */
    const F1 = L.floors[0], [ex, ez] = F1.entry;
    /* against the nearest wall from the entry: walk each way until the floor ends */
    const ways = [[0, -1, 0], [1, 0, -Math.PI / 2], [0, 1, Math.PI], [-1, 0, Math.PI / 2]].map(([dx, dz, rot]) => { let n = 0; while (n < 12 && L.surface(ex + dx * (n + 1), ez + dz * (n + 1)) === F1.y) n++; return { n, dx, dz, rot }; });
    const wall = ways.reduce((a, b) => b.n < a.n ? b : a), lc = [ex + wall.dx * wall.n, ez + wall.dz * wall.n], ladder = at(lc, F1.y);
    this.ladder(ladder, wall.rot); const front = at([lc[0] - wall.dx, lc[1] - wall.dz], F1.y);
    sessionStorage.setItem(RING_BACK, '1');
    this.ring = partyRing(game, { x: front.x, y: F1.y, z: front.z, radius: 1, returnedKey: RING_BACK, label: 'กลับก่อน / Go home first', onGo: () => this.leave(game) });
    const room0 = F1.rooms[0], sp = at([Math.floor((room0[0] + room0[1]) / 2), Math.floor((room0[2] + room0[3]) / 2) + 1], F1.y);
    /* face the way that leaves the most open floor behind us, so the camera has room; and look down steeply over the open-top tunnels */
    const sc = [Math.round(sp.x + W.H0), Math.round(sp.z + W.H0)], run = yaw => { const dx = -Math.round(Math.sin(yaw)), dz = -Math.round(Math.cos(yaw)); let n = 0; while (n < 8 && L.surface(sc[0] + dx * (n + 1), sc[1] + dz * (n + 1)) === F1.y) n++; return n; };
    this.spawn = [sp.x, sp.z]; this.spawnFace = [0, Math.PI / 2, Math.PI, -Math.PI / 2].reduce((a, b) => run(b) > run(a) ? b : a);
    Object.assign(game.cam, { yaw: this.spawnFace, pitch: 1, dist: 10, cur: 10 });
    /* Coal Bats (sculpted from design/mine/img/critters.jpg) */
    for (const f of L.floors) for (const [x, z] of f.bats) game.mobs.add(x, z, { kind: BAT, respawn: Infinity });
    /* the bag: what we started with, and the gains staged for home a moment after each change and on the way out */
    this.startBag = JSON.parse(JSON.stringify(homeBag()));
    this.offInv?.(); this.offInv = game.bus.on('inv', () => { clearTimeout(this.stageT); this.stageT = setTimeout(() => this.stage(game), 1500); });
    this.onHide = () => this.stage(game); addEventListener('pagehide', this.onHide);
    game.hud.say(game.t('mine_hint'), 4000);
  },
  // the gains so far replace the last staged gains (never added twice); the home adds them to the bag on its next load
  stage(game){ const save = store.get(HOME_SAVE); if (!save) return; save.mineLoot = Object.fromEntries(mineGains(this.startBag, game.inv.save()).map(g => [g.id, g.n])); store.set(HOME_SAVE, save); },
  leave(game){ this.stage(game); leadTravel(game, 'home'); },
  lantern(p){
    const g = new THREE.Group(); g.position.copy(p); this.group.add(g);
    const post = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.5, .14), clay(C.oak)); post.position.set(.38, .75, .38); post.castShadow = true; g.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.4, .08, .08), clay(C.iron)); arm.position.set(.2, 1.45, .38); g.add(arm);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(.24, .32, .24), new THREE.MeshStandardMaterial({ color: C.sun, emissive: C.glow, emissiveIntensity: 1.5, roughness: .5 })); cage.position.set(.05, 1.22, .38); g.add(cage);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.3, .06, .3), clay(C.iron)); cap.position.set(.05, 1.41, .38); g.add(cap);
    const light = new THREE.PointLight(C.glow, TUNING.mine.lanternLight, 9, 1.4); light.position.set(.05, 1.3, .38); g.add(light);
    return g;
  },
  // the ladder up to the portal, leaning on the wall behind it (local -z is the wall), with its sign beside it
  ladder(p, rot = 0){
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = rot; this.group.add(g);
    [-.32, .32].forEach(x => { const r = new THREE.Mesh(new THREE.BoxGeometry(.1, 4.2, .1), clay(C.oak)); r.position.set(x, 2.1, -.38); r.rotation.x = -.08; r.castShadow = true; g.add(r); });
    for (let i = 0; i < 8; i++){ const s = new THREE.Mesh(new THREE.BoxGeometry(.62, .07, .08), clay(C.oakL)); s.position.set(0, .35 + i * .5, -.35 - i * .04 + .16); g.add(s); }
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .9), new THREE.MeshBasicMaterial({ color: '#FFE2B8' })); hole.position.set(0, 4.3, -.45); g.add(hole);   /* daylight at the top */
    const sign = islandSign(['กลับบ้าน', 'Back home'], 1.1, .5, .3); sign.position.set(.95, 0, -.2); g.add(sign);
  },
  update(game, dt){
    this.ring.update(dt);
    const P = game.player.body;
    for (const l of this.lanterns){ if (Math.abs(P.y - l.p.y) > 1.5 || Math.hypot(P.x - l.p.x, P.z - l.p.z) > 1.6) continue;
      if (this.spawn[0] !== l.p.x || this.spawn[1] !== l.p.z){ this.spawn = [l.p.x, l.p.z]; if (!l.lit){ l.lit = true; game.hud.say(game.t('mine_lantern'), 2500); game.sound.play?.('star'); } } }
  },
  leaveRoom(){ removeEventListener('pagehide', this.onHide); this.off?.(); this.offPlace?.(); this.offInv?.(); }
};
