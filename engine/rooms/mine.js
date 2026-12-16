// Room: the mine under Uncle Buffy's forge (owner picks 2026-12-10, design/mine/MINE-SPEC.md). Reached through the timber portal beside his lot.
// Floors 1-2 so far: stone and coal to dig, Coal Bats, lanterns where you come back after a fall, and a ladder home at F1's entry.
// Dig zone A (owner 2026-12-16, "Fixed, keep it"): one fixed map (mine-layout.js, MINE.fixedKey) of hard rock; only coal pockets and rubble dig.
// The room is rebuilt every visit (persist: false) but the family's mine is kept for good (mine-save.js, this device): dug rubble stays open, the
// lights stay where they were set, and a dug coal pocket grows back at the first sunrise (00:00 Bangkok) after TUNING.mine.pocketNights nights.
// The family brings the home bag; what they gain here is staged for the next home load (mine-bag.js, the home's dungeonLoot path).
import * as THREE from 'three';
import { BLOCK, BLOCKS } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { store } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { leadTravel } from './dungeon/travel.js';
import { partyRing } from './party-ring.js';
import { mineLayout, bangkokDate, MINE } from './mine-layout.js';
import { mineGains } from './mine-bag.js';
import { MINE_KEY, loadMine, recordDig, regrow } from './mine-save.js';
import { MineLift } from './mine-lift.js';
import { propInto } from '../world/props.js';

const RING_BACK = 'mine-ladder-return', OLD_KEYS = ['fc-mine-mined-', 'fc-mine-lights-'], BAT = 'coalbat';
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
    const L = this.layout = mineLayout(MINE.fixedKey, [1, 2], { coal: [T.coalF1, T.coalF2], bats: [T.batsF1, T.batsF2] });
    const ids = { stone: BLOCK.stone, coal_ore: BLOCK.coal_ore, pebble_bed: BLOCK.pebble_bed, bedrock: BLOCK.bedrock, mine_rock: BLOCK.mine_rock, mine_floor: BLOCK.mine_floor, rubble: BLOCK.rubble };
    for (let y = 0; y < L.height; y++) for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++){ const c = L.cellAt(x, y, z); if (c !== 'air') W.set(x, y, z, ids[c]); }
    /* the family's mine: yesterday's per-date keys go (the map was new each day then); dug cells stay dug, coal pockets grow back */
    for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && OLD_KEYS.some(o => k.startsWith(o))) localStorage.removeItem(k); }
    const st = this.st = loadMine(store.get(MINE_KEY)), save = () => { if (!game.net.guest) store.set(MINE_KEY, st); };
    const litAt = new Set(st.lit.map(([x, y, z]) => x + ',' + y + ',' + z));
    regrow(st, date, T.pocketNights ?? 1, k => litAt.has(k));
    for (const k of Object.keys(st.dug)){ const [x, y, z] = k.split(',').map(Number); const b = W.get(x, y, z); if (b === BLOCK.coal_ore || b === BLOCK.rubble) W.set(x, y, z, 0); }
    /* the lights the family set down stay where they were put (game.js builds them from these cells and faces) */
    this.lightFaces = {};
    for (const [x, y, z, b, n] of st.lit) if (!W.get(x, y, z)){ W.set(x, y, z, b); this.lightFaces[x + ',' + y + ',' + z] = n; }
    save();
    this.off?.(); this.off = game.bus.on('block_break', e => { if (game.room !== this || game.net.guest) return; const k = e.x + ',' + e.y + ',' + e.z;
      if (e.was === BLOCK.coal_ore || e.was === BLOCK.rubble) recordDig(st, k, BLOCKS[e.was].id, bangkokDate());
      st.lit = st.lit.filter(([x, y, z]) => x !== e.x || y !== e.y || z !== e.z); save(); });
    this.offPlace?.(); this.offPlace = game.bus.on('block_place', e => { if (game.room !== this || game.net.guest || !BLOCKS[e.b]?.light) return; st.lit.push([e.x, e.y, e.z, e.b, e.n || [0, 1, 0]]); save(); });
    /* a cave: no sun, warm low fill, dark background; the lanterns carry the light */
    game.sun.visible = false; game.water.visible = false;
    game.hemi.color.set('#FFE2B8'); game.hemi.groundColor.set('#3A2A20'); game.hemi.intensity = T.mineFill;
    game.scene.traverse(o => { if (o.isAmbientLight) o.intensity *= .55; });
    game.scene.background.set(C.cave); game.scene.fog.color.set(C.cave); game.scene.fog.near = 14; game.scene.fog.far = 34;
    this.group = new THREE.Group(); game.scene.add(this.group);
    const at = ([x, z], y) => new THREE.Vector3(W.wx(x), y, W.wx(z));
    /* only F1's entry has a lantern set up (owner 2026-12-16): further in, the family lights the way with their own torches */
    this.lanterns = L.floors.flatMap(f => f.lanterns.slice(0, f.n === 1 ? 1 : 0).map((c, i) => { const p = at(c, f.y); this.lantern(p); return { p, f: f.n, lit: f.n === 1 && i === 0 }; }));
    this.doorFrames(L, at);   /* F1's entry lantern is where we start: already lit, no toast over the welcome hint */
    /* the ladder home at F1's entry, with its ring; arriving players stand in it, so it waits until they step out once */
    const F1 = L.floors[0], [ex, ez] = F1.entry;
    /* against the nearest wall from the entry: walk each way until the floor ends */
    const ways = [[0, -1, 0], [1, 0, -Math.PI / 2], [0, 1, Math.PI], [-1, 0, Math.PI / 2]].map(([dx, dz, rot]) => { let n = 0; while (n < 12 && L.surface(ex + dx * (n + 1), ez + dz * (n + 1)) === F1.y) n++; return { n, dx, dz, rot }; });
    const wall = ways.reduce((a, b) => b.n < a.n ? b : a), lc = [ex + wall.dx * wall.n, ez + wall.dz * wall.n], ladder = at(lc, F1.y);
    this.ladder(ladder, wall.rot); const front = at([lc[0] - wall.dx, lc[1] - wall.dz], F1.y);
    /* a coal barrel and a crate in the two corners of the entry room farthest from the ladder (design/mine/img/interior-a.png) */
    const r0 = F1.rooms[0], corners = [[r0[0], r0[2]], [r0[1], r0[2]], [r0[0], r0[3]], [r0[1], r0[3]]].filter(c => L.surface(...c) === F1.y)
      .sort((a, b) => Math.hypot(b[0] - lc[0], b[1] - lc[1]) - Math.hypot(a[0] - lc[0], a[1] - lc[1]));
    [['prop-barrel', 'y', .85], ['prop-crate', 'y', .75]].forEach(([name, ax, size], i) => { const c = corners[i]; if (!c) return; const d = new THREE.Group(); d.position.copy(at(c, F1.y)); d.rotation.y = i * .6 - .3; this.group.add(d); propInto(d, name, { axis: ax, size }); });
    sessionStorage.setItem(RING_BACK, '1');
    this.ring = partyRing(game, { x: front.x, y: F1.y, z: front.z, radius: 1, ring: false, returnedKey: RING_BACK, label: 'กลับก่อน / Go home first', onGo: () => this.leave(game) });
    const room0 = F1.rooms[0], sp = at([Math.floor((room0[0] + room0[1]) / 2), Math.floor((room0[2] + room0[3]) / 2) + 1], F1.y);
    /* face the way that leaves the most open floor behind us, so the camera has room; and look down steeply over the open-top tunnels */
    const sc = [Math.round(sp.x + W.H0), Math.round(sp.z + W.H0)], run = yaw => { const dx = -Math.round(Math.sin(yaw)), dz = -Math.round(Math.cos(yaw)); let n = 0; while (n < 8 && L.surface(sc[0] + dx * (n + 1), sc[1] + dz * (n + 1)) === F1.y) n++; return n; };
    this.spawn = [sp.x, sp.z]; this.spawnFace = [0, Math.PI / 2, Math.PI, -Math.PI / 2].reduce((a, b) => run(b) > run(a) ? b : a);
    Object.assign(game.cam, { yaw: this.spawnFace, pitch: 1, dist: 10, cur: 10 });
    /* Coal Bats (sculpted from design/mine/img/critters.jpg) */
    for (const f of L.floors) for (const [x, z] of f.bats) game.mobs.add(x, z, { kind: BAT, respawn: Infinity });
    /* the bag: what we started with, and the gains staged for home a moment after each change and on the way out */
    this.startBag = JSON.parse(JSON.stringify(homeBag()));
    /* the lift (D5B): a battery in F1's panel powers it for the day */
    this.lift?.dispose(); this.lift = L.lift ? new MineLift(game, L, st, save, at, this.group) : null;
    this.offInv?.(); this.offInv = game.bus.on('inv', () => { clearTimeout(this.stageT); this.stageT = setTimeout(() => this.stage(game), 1500); });
    this.onHide = () => this.stage(game); addEventListener('pagehide', this.onHide);
    game.hud.say(game.t('mine_hint'), 4000);
  },
  // the gains so far replace the last staged gains (never added twice); the home adds them to the bag on its next load
  stage(game){ const save = store.get(HOME_SAVE); if (!save) return; save.mineLoot = Object.fromEntries(mineGains(this.startBag, game.inv.save()).map(g => [g.id, g.n])); store.set(HOME_SAVE, save); },
  leave(game){ this.stage(game); leadTravel(game, 'home'); },
  // where you come back after a fall: F1's entry, lit by the sculpted lantern hanging beside the ladder (ladder()); this adds only its glow
  lantern(p){ const light = new THREE.PointLight(C.glow, TUNING.mine.lanternLight, 9, 1.4); light.position.set(p.x, p.y + 2, p.z); this.group.add(light); },
  // timber frames over every tunnel mouth (2-3 wide openings in a room's edge), posts against the rock either side
  doorFrames(L, at){
    /* one frame per mouth: skip one closer than 3 blocks to another frame or to F1's ladder (two rooms sharing a short tunnel made twin frames) */
    const placed = L.floors.filter(f => f.n === 1).map(f => f.entry.map(v => v + .5)), clear = c => placed.every(([x, z]) => Math.hypot(x - c[0], z - c[1]) >= 3);
    for (const f of L.floors) for (const r of f.rooms){
      const sides = [[r[0], r[1], r[2] - 1, 'x', 0], [r[0], r[1], r[3] + 1, 'x', 0], [r[2], r[3], r[0] - 1, 'z', Math.PI / 2], [r[2], r[3], r[1] + 1, 'z', Math.PI / 2]];
      for (const [a0, a1, fixed, along, rot] of sides){ let run = [];
        const flush = () => { if (run.length >= 2 && run.length <= 3){ const mid = (run[0] + run[run.length - 1]) / 2, inside = along === 'x' ? (fixed < r[2] ? r[2] : r[3]) : (fixed < r[0] ? r[0] : r[1]);
            const edge = (fixed + inside) / 2, c = along === 'x' ? [mid, edge] : [edge, mid]; if (!clear(c)){ run = []; return; } placed.push(c); const g = new THREE.Group(); g.position.copy(at(c, f.y)); g.rotation.y = rot; this.group.add(g);
            propInto(g, 'prop-frame', { axis: 'x', size: run.length + .6, glow: .3 }); } run = []; };
        for (let k = a0; k <= a1 + 1; k++){ const [x, z] = along === 'x' ? [k, fixed] : [fixed, k]; if (k <= a1 && L.surface(x, z) === f.y) run.push(k); else flush(); } } }
  },
  // the ladder up to the portal, leaning on the wall behind it (local -z is the wall); no sign (owner 2026-12-16: not needed)
  ladder(p, rot = 0){
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = rot; this.group.add(g); const stand = new THREE.Group(); g.add(stand);
    [-.32, .32].forEach(x => { const r = new THREE.Mesh(new THREE.BoxGeometry(.1, 4.2, .1), clay(C.oak)); r.position.set(x, 2.1, -.38); r.rotation.x = -.08; r.castShadow = true; stand.add(r); });
    for (let i = 0; i < 8; i++){ const s = new THREE.Mesh(new THREE.BoxGeometry(.62, .07, .08), clay(C.oakL)); s.position.set(0, .35 + i * .5, -.35 - i * .04 + .16); stand.add(s); }
    /* the sculpted ladder with its hatch frame (models/prop-ladder.glb, design/mine/img/props-a.png) */
    const lad = new THREE.Group(); lad.position.z = -.12; lad.rotation.y = Math.PI; g.add(lad);   /* the sculpt's hatch is on its -z side: turn it so the hatch sits over the wall */ propInto(lad, 'prop-ladder', { axis: 'y', size: 4.5, stand });
    /* the entry lantern (models/light-lantern.glb, the owner's pick lights-a) hangs on an iron arm beside the ladder */
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .5), clay(C.iron)); arm.position.set(.85, 2.55, -.25); g.add(arm);
    const lan = new THREE.Group(); lan.position.set(.85, 1.95, 0); g.add(lan); propInto(lan, 'light-lantern', { axis: 'y', size: .55, glow: .6 });
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .9), new THREE.MeshBasicMaterial({ color: '#FFE2B8' })); hole.position.set(0, 4.3, -.45); g.add(hole);   /* daylight at the top */
  },
  update(game, dt){
    this.ring.update(dt); this.lift?.update(dt, this.startBag);
    const P = game.player.body;
    for (const l of this.lanterns){ if (Math.abs(P.y - l.p.y) > 1.5 || Math.hypot(P.x - l.p.x, P.z - l.p.z) > 1.6) continue;
      if (this.spawn[0] !== l.p.x || this.spawn[1] !== l.p.z){ this.spawn = [l.p.x, l.p.z]; if (!l.lit){ l.lit = true; game.hud.say(game.t('mine_lantern'), 2500); game.sound.play?.('star'); } } }
  },
  leaveRoom(){ removeEventListener('pagehide', this.onHide); this.lift?.dispose(); this.lift = null; this.off?.(); this.offPlace?.(); this.offInv?.(); }
};
