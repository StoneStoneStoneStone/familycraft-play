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
import { mineLayout, mineFrames, bangkokDate, MINE } from './mine-layout.js';
import { mineGains, mineLosses, takeFrom } from './mine-bag.js';
import { rekey, batDown, batsLeft, MINE_KEY, loadMine, recordDig, regrow } from './mine-save.js';
import { MineLift } from './mine-lift.js';
import { propInto } from '../world/props.js';

const RING_BACK = 'mine-ladder-return', OLD_KEYS = ['fc-mine-mined-', 'fc-mine-lights-'], BAT = 'coalbat';
const C = { oak: '#B57A4E', oakL: '#E0A86C', iron: '#4A4F55', sun: '#FFC94D', glow: '#FFB347', cave: '#2A211C' };
const homeBag = () => { const s = store.get(HOME_SAVE), inv = s?.inv; if (!(Array.isArray(inv) && inv.some(x => x && x.n > 0))) return { sword: 1, pickaxe: 1 };
  /* crops already handed in to a friend's boat order (trade-shop.js guestTrade, settled at home) are not in the bag here either */
  const take = s.guestTrade?.take; return take ? takeFrom(JSON.parse(JSON.stringify(inv)), Object.entries(take).map(([id, n]) => ({ id, n }))) : inv; };

export default {
  id: 'mine', persist: false, addressDrops: true, hostDigs: true, hostBites: true,   /* co-op: a dug lump or a bat's coal flies to whoever earned it, so two players never both take it */ size: MINE.size, height: MINE.height,
  rules: { build: true, harvest: true, damage: true, place: 'light' },   /* dig anything; only lights (torch, lantern...) can be set down */
  words: {
    th: { mine_hint: 'ขุดหินกับถ่าน เดินตามทางลงไปชั้น 2', mine_lantern: 'ถึงตะเกียงแล้ว ถ้าล้มจะกลับมาที่นี่', mine_floor2: 'ชั้น 2', mine_back: 'กลับบ้าน' },
    en: { mine_hint: 'Dig stone and coal. Follow the way down to floor 2', mine_lantern: 'Lantern reached. If you fall, you come back here', mine_floor2: 'Floor 2', mine_back: 'Back home' }
  },
  get start(){ return homeBag(); },
  spawn: [0, 0], spawnFace: 0,

  build(game){
    this.g = game; const W = game.world, T = TUNING.mine, date = this.date = bangkokDate();
    const L = this.layout = mineLayout(MINE.fixedKey, [1, 2], { coal: [T.coalF1, T.coalF2], bats: [T.batsF1, T.batsF2] });
    const ids = { stone: BLOCK.stone, coal_ore: BLOCK.coal_ore, pebble_bed: BLOCK.pebble_bed, bedrock: BLOCK.bedrock, mine_rock: BLOCK.mine_rock, mine_floor: BLOCK.mine_floor, rubble: BLOCK.rubble };
    let sig = 0;   /* the map's signature (FNV-style over every cell): saved cells only mean something on the same map */
    for (let y = 0; y < L.height; y++) for (let z = 0; z < L.size; z++) for (let x = 0; x < L.size; x++){ const c = L.cellAt(x, y, z); if (c !== 'air') W.set(x, y, z, ids[c]);
      sig = Math.imul(sig ^ (c === 'air' ? 1 : ids[c] + 2), 16777619) >>> 0; }
    /* the family's mine: yesterday's per-date keys go (the map was new each day then); dug cells stay dug, coal pockets grow back */
    for (let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if (k && OLD_KEYS.some(o => k.startsWith(o))) localStorage.removeItem(k); }
    /* a guest (joined through a host's link) plays in the host's mine: the room is built before the network joins, so the link says it, and nothing
       of the guest's own mine is changed or saved this visit (its dug cells, lights and bats are replaced by the host's snapshot) */
    const joining = this.joining = /^[A-Za-z]{4}$/.test(new URLSearchParams(location.search).get('join') || '');
    const st = this.st = loadMine(store.get(MINE_KEY)), save = () => { if (!joining && !game.net.guest) store.set(MINE_KEY, st); };
    const back = joining ? [] : rekey(st, String(sig));   /* the map changed since the last visit: the lights placed then come back to the bag (after the bag is built) */
    const litAt = new Set(st.lit.map(([x, y, z]) => x + ',' + y + ',' + z));
    if (!joining) regrow(st, date, T.pocketNights ?? 1, k => litAt.has(k));
    for (const k of Object.keys(st.dug)){ const [x, y, z] = k.split(',').map(Number); const b = W.get(x, y, z); if (b === BLOCK.coal_ore || b === BLOCK.rubble) W.set(x, y, z, 0); }
    /* the lights the family set down stay where they were put (game.js builds them from these cells and faces) */
    this.lightFaces = {};
    for (const [x, y, z, b, n] of st.lit) if (!W.get(x, y, z)){ W.set(x, y, z, b); this.lightFaces[x + ',' + y + ',' + z] = n; }
    save();
    this.off?.(); this.off = game.bus.on('block_break', e => { if (game.room !== this || joining || game.net.guest) return; const k = e.x + ',' + e.y + ',' + e.z;
      if (e.was === BLOCK.coal_ore || e.was === BLOCK.rubble) recordDig(st, k, BLOCKS[e.was].id, bangkokDate());
      st.lit = st.lit.filter(([x, y, z]) => x !== e.x || y !== e.y || z !== e.z); save(); });
    this.offPlace?.(); this.offPlace = game.bus.on('block_place', e => { if (game.room !== this || joining || game.net.guest || !BLOCKS[e.b]?.light) return; st.lit.push([e.x, e.y, e.z, e.b, e.n || [0, 1, 0]]); save(); });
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
    /* bats come back once a day, not on every visit (they drop coal; review 2026-12-17) */
    for (const f of L.floors){ const ids = f.bats.map((_, i) => f.n + ':' + i), left = new Set(batsLeft(st, ids, date));
      f.bats.forEach(([x, z], i) => { if (!left.has(ids[i])) return; const m = game.mobs.add(x, z, { kind: BAT, respawn: Infinity });
        if (m){ m.batId = ids[i]; m.respawnFn = () => { batDown(st, ids[i], bangkokDate()); save(); return Infinity; }; } }); }
    /* the bag: what we started with, and the gains staged for home a moment after each change and on the way out */
    this.startBag = JSON.parse(JSON.stringify(game.inv.save()));   /* the bag as the game built it (old item names and wear already fixed), before staged gains go back in */
    this.over = {}; for (const [id, n] of Object.entries(store.get(HOME_SAVE)?.mineLoot || {})) if (n > 0){ const got = game.inv.add(id, n, true); if (got < n) this.over[id] = n - got; }   /* a reload inside the mine: what was already staged for home is back in the bag, or the next stage() would drop it */
    if (!joining) for (const b of back){ const id = BLOCKS[b]?.id; if (id && !game.inv.add(id, 1, true)) this.over[id] = (this.over[id] || 0) + 1; }   /* (a full bag: on its way home all the same) lights from an older map: back in the bag, home on the way out */
    /* the lift (D5B): a battery in F1's panel powers it for the day */
    this.liftArgs = [L, at, this.group];
    this.lift?.dispose(); this.lift = L.lift ? (joining ? new MineLift(game, L, { power: null }, () => {}, at, this.group, true) : new MineLift(game, L, st, save, at, this.group)) : null;   /* a guest rides on the host's power and never spends a battery (owner pick 2026-12-20) */
    this.offInv?.(); this.offInv = game.bus.on('inv', () => { clearTimeout(this.stageT); this.stageT = setTimeout(() => this.stage(game), 1500); });
    this.onHide = () => this.stage(game); addEventListener('pagehide', this.onHide);
    game.hud.say(game.t('mine_hint'), 4000);
  },
  // the gains so far replace the last staged gains (never added twice); the home adds them to the bag on its next load
  /* gains wait for the next home load; what was used up here (crafting, lights placed for good) comes off the home bag now, once: the start bag
     takes the same cut, so calling this again changes nothing (review 2026-12-17: every visit copied crafted inputs and placed torches) */
  stage(game){ const save = store.get(HOME_SAVE) || {};   /* a first-time guest has no home save yet: a bare one with only this is kept (game.js reads a save with no world as no island) */ const now = game.inv.save(), lost = mineLosses(this.startBag, now);
    if (lost.length){ if (Array.isArray(save.inv)) takeFrom(save.inv, lost); takeFrom(this.startBag, lost); }   /* a guest's bag here is a copy of its own home bag too: what it used comes off its own save (GPT ideas 2026-12-20: torches and crafting inputs were copied) */
    save.mineLoot = Object.fromEntries(mineGains(this.startBag, now).map(g => [g.id, g.n])); for (const [id, n] of Object.entries(this.over || {})) save.mineLoot[id] = (save.mineLoot[id] || 0) + n;   /* what a full bag could not take back after a reload is still on its way home */ store.set(HOME_SAVE, save); },
  leave(game){ this.stage(game); leadTravel(game, 'home'); },
  /* co-op (net.js snapshot): the host sends which Coal Bats are still up, in its own order, so a guest's critter list lines up with the host's ('mobs' goes by index) */
  mineSnapshot(){ return { bats: this.batRoster?.() || [], power: this.st?.power || null }; },
  batRoster(){ return (this.g?.mobs.list || []).filter(m => m.kind === BAT && m.batId).map(m => [m.batId, m.spawn[0], m.spawn[1], m.dead ? 1 : 0]); },
  /* co-op messages for the mine (net.js 'mine'): the host's lift power to guests; a guest's dig to the host, which breaks the block once and sends the
     find to that guest (owner pick 2026-12-20: two players digging one coal at the same moment both got it) */
  onMineMsg(game, m){ const net = game.net, W = game.world;
    if (m.ev === 'power' && !net.host && m.f === net.hostId) return this.lift?.hostPower(m.d);
    if (m.ev !== 'dig' || !net.host) return;
    const x = m.x | 0, y = m.y | 0, z = m.z | 0, r = net.remotes.get(m.f); if (!W.inside(x, y, z) || !r?.pos) return;
    const b = BLOCKS[W.get(x, y, z)]; if (!b || !b.solid && !b.light || b.id === 'bedrock' || !(b.hard < Infinity)) return;   /* gone already (someone else got it first) or not diggable */
    const c = W.center(x, y, z); if (Math.hypot(r.pos.x - c.x, r.pos.z - c.z) > TUNING.mine.guestDigReach || Math.abs(r.pos.y - c.y) > TUNING.mine.guestDigReach) return;
    W.set(x, y, z, 0); game.deco.clear(x, z); game.particles?.burst(c, { color: '#8a7a6a', n: 6, speed: 2.5 });
    game.bus.emit('block_break', { x, y, z, b: 0, was: BLOCK[b.id] });   /* shared with everyone as 'blk' (game.js), remembered in the host's mine */
    const item = m.d ? (typeof b.drop === 'function' ? b.drop() : b.drop) : null;
    if (item) game.drops.spawn(item, c.x, c.y, c.z, { to: m.f, hop: /_ore$/.test(b.id) ? TUNING.juice.rareHop : 1 }); },
  // a guest takes the host's mine: its world (dug cells, lights), the drops lying about, and the host's bats in the host's order
  applySnapshot(game, m){
    game.world.load(m.world);
    game.drops.clear(); for (const [uid, id, n, x, y, z, to] of m.drops || []) game.drops.spawn(id, x, y, z, { uid, n, remote: true, pop: false, ...(typeof to === 'string' && to && to.length <= 40 && { to }) });
    const bats = m.mine?.bats, ok = Array.isArray(bats) && bats.length <= 512 && bats.every(b => Array.isArray(b) && typeof b[0] === 'string' && Number.isInteger(b[1]) && Number.isInteger(b[2]));
    if (this.lift && !this.lift.guest){ this.lift.dispose(); const [L, at, grp] = this.liftArgs; this.lift = new MineLift(game, L, { power: null }, () => {}, at, grp, true); }   /* joined from inside my own mine (Settings): the lift becomes the host's */
    this.lift?.hostPower(m.mine?.power);
    if (!ok) return;   /* a bad roster is not half used: the list must line up with the host's one for one */
    for (const b of game.mobs.list) game.scene.remove(b.g); game.mobs.list = [];
    for (const [id, x, z, dead] of bats){ const b = game.mobs.add(x, z, { kind: BAT, respawn: Infinity }) || game.mobs.add(...this.layout.floors[0].entry, { kind: BAT, respawn: Infinity }); if (!b) continue; b.batId = id; if (dead) game.mobs.kill(b); }
  },
  // where you come back after a fall: F1's entry, lit by the sculpted lantern hanging beside the ladder (ladder()); this adds only its glow
  lantern(p){ const light = new THREE.PointLight(C.glow, TUNING.mine.lanternLight, 9, 1.4); light.position.set(p.x, p.y + 2, p.z); this.group.add(light); },
  // timber frames over tunnel mouths (mine-layout.js mineFrames, owner 2026-12-17: fewer, spaced out, posts against the rock): one marks each rubble plug
  doorFrames(L, at){
    for (const c of mineFrames(L)){ const g = new THREE.Group(); g.position.copy(at([c.x, c.z], c.y)); g.rotation.y = c.along === 'x' ? 0 : Math.PI / 2; this.group.add(g);
      propInto(g, 'prop-frame', { axis: 'x', size: c.w + .6, glow: .3 }); }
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
