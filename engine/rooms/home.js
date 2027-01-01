import { HOME_SAVE } from './dungeon/rewards.js';
import { TUNING } from '../data/tuning.js';
// Room: the family's home island. Grass on soil on stone, block trees, beaches, stars to find, and
// critter spawn points that refill after a while. The world is saved, so what the family builds stays.
// A room is just this object: words, rules, size, start kit, spawn points, build(), update().
import * as THREE from 'three';
import { BLOCK } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { rng, store } from '../core/core.js';
import { FoxQuest } from './quest-fox.js';
import { BeaverQuest } from './quest-beaver.js';
import { WALRUS, WalrusQuest } from './quest-walrus.js';
import { RobotsQuest } from './quest-robots.js';
import { buildRobotYard } from './robot-yard.js';
import { createYardSound } from './robot-yard-sound.js';
import { fishSign } from './fishing-look.js';
import { Fishing } from './fishing.js';
import { Kradok, KradokShop, KRADOK, KRADOK_PROPS } from './kradok.js';
import { registerNpc } from '../entity/npc.js';
import { Pet } from '../entity/pet.js';
import { PetBag } from '../ui/pet-bag.js';
import { SPOT_HABITAT } from './fishing-rules.js';
import { ISLAND, locked, deckLocked, columnNatural, buildTerrain, scatter, buildPier, buildRacePlot, buildHostScenes, buildWater, buildSites, buildTrailArch, buildYard, buildCaptainCamp, buildJetty, buildPlatform, platformTop, signSpots, foxSpots, TREE_GROUND, addOres, buildMinePortal, skullProxy, islandSign, TRADE_BOAT } from './home-island.js';
import { LAYOUT, isWater, lockedBase, topAt, bankLocked, robotSpots } from './island-layout.js';
import { layoutEnv, castCell, stopPlans, jettyPlans, stopRing, treeShade, aimCells } from './stop-ring.js';
import { WarpCube } from '../world/warp-cube.js';
import { WarpBoard } from '../ui/warp-board.js';
import { glowNear, respawnCell } from '../world/warp-logic.js';
import { i18n } from '../core/i18n.js';
import { leadTravel } from './dungeon/travel.js';
import { partyRing } from './party-ring.js';
import { buildBoat, boatCells } from '../world/boat.js';
import { SEA } from '../physics/body.js';
import { TradeBoatDay } from './trade-boat-day.js';
import { TradeShop } from './trade-shop.js';
import { Regrow, crossed, NIGHT_HOUR, DAWN_HOUR, liftTrees } from '../world/regrow.js';
import { OreRegrow } from '../world/ore-regrow.js';
import { FruitTrees, MAX_TREES } from '../world/fruit-trees.js';
import { islandTrees, relayFieldArea, relayBeachArea, relayBanks } from './home-island.js';
import { columnAt, lavaAt } from './island-layout.js';
import { migrateSave, overlayV5 } from './island-migrate.js';
import { Zones } from './island-zones.js';
import { buildLava } from '../world/lava.js';

export default {
  id: 'home', persist: true, size: ISLAND.size, height: ISLAND.height, saveVer: ISLAND.ver,   // v5: the 104 x 104 island with the monster zones (island-layout.js); a v4 save is carried over (island-migrate.js)
  migrate: s => migrateSave(s, ISLAND.ver),
  words: { th: { home_hint: 'เดินตามทางไม้ขึ้นเกาะ แล้วไปหาจิ้งจอกซิ่ง', lava_hot: 'ร้อน! โดนลาวาเลือดลดนะ', home_done: 'เก็บดาวครบแล้ว เก่งมาก', home_locked: 'ตรงนี้เป็นที่ของชาวเกาะ ขุดหรือสร้างไม่ได้' },
           en: { home_hint: 'Follow the boardwalk and find Zoomy Fox', lava_hot: 'Hot! Lava hurts', home_done: 'All stars collected. Well done', home_locked: 'This spot belongs to an islander. No digging or building here' } },
  rules: { build: true, damage: true },
  carry: ['fox', 'cropSeedsGift', 'gotSickle', 'fishing', 'pet'],   // a rebuilt island starts a fresh world but keeps the inventory, Zoomy Fox's progress and the fishing book (game.js, save version mismatch)
  get newCropSeeds(){
    const n = Math.round(TUNING.crops.newSeeds);
    return { seeds_waterspinach: n, seeds_tomato: n, seeds_corn: n };
  },
  get start(){
    return { pickaxe: 1, axe: 1, shovel: 1, sword: 1, hoe: 1, can: 1, sickle: 1, seeds: Math.round(TUNING.crops.startSeeds), planks: 8, apple: 2, ...this.newCropSeeds };
  },
  spawn: [ISLAND.spawn[0] - (ISLAND.size - 1) / 2, ISLAND.spawn[1] - (ISLAND.size - 1) / 2], spawnFace: Math.PI,   // on the pier, looking north up the boardwalk
  locked,
  spawners: ISLAND.spawners,   // critters live in their own meadow, far from the pier and the islanders (respawn times come from KINDS)
  stars: [],   // collectible stars are out for now (owner, 2026-11-26): coins will replace them. ISLAND.stars keeps the designed spots.

  terrain(game){ buildTerrain(game, this.tree.bind(this)); this.levelMine(game.world); scatter(game, 7); },
  tree(W, x, z, h, r){
    const tb = W.topBlock(x, z); if (!tb || !TREE_GROUND.includes(tb.b)) return; this.treeAt(W, x, tb.y + 1, z, h, r);
  },
  trunkExtra(){ return Math.max(0, Math.round(TUNING.trees.trunkExtra)); },
  /* an island saved with shorter trunks: raise its whole trees to today's height once (saved.trunkExtra = the extra it was built with) */
  liftOld(W, saved){
    const was = saved.trunkExtra || 0, now = this.trunkExtra(); if (now <= was) return;
    const skip = new Set(Object.keys(saved.regrow || {}));
    const n = liftTrees({ world: W, trees: islandTrees(), groundTop: (x, z) => columnAt(x, z).top, B: { log: BLOCK.log, leaves: BLOCK.leaves, fruit: BLOCK.fruit_leaves }, ground: [...TREE_GROUND, BLOCK.soil],
      build: (w, x, y0, z, h) => this.treeAt(w, x, y0, z, h), oldH: h => h + was, newH: h => h + now, skip });
    console.info('[trees] raised', n, 'trees by', now - was);
  },
  // islands saved before the mine portal: clear any tree off its pad and trail, and lay the trail's packed earth (once, `minePad`)
  minePad(W){ const M = LAYOUT.mine;
    for (const r of [M.pad, M.trail]) for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++){ const c = columnAt(x, z);
      for (let y = c.top; y < W.H; y++){ const b = W.get(x, y, z); if (b === BLOCK.log || b === BLOCK.leaves) W.set(x, y, z, 0); }
      if (r === M.trail && W.get(x, c.top - 1, z)) W.set(x, c.top - 1, z, BLOCK.packed_trail); } },
  // the way in, level with the Long Way (owner 2026-12-16: "a proper road in, nothing in the way"): trail and pad rows z28-33 (arch row too) stand flat at y 4;
  // the old ground bulged a block over the trail and hid the gate from the road
  levelMine(W){ const M = LAYOUT.mine, y0 = 4, [x0, x1] = M.pad;
    /* brick all the way to the gate (owner 2026-12-16): pad, trail and the arch row are one level brick road. The arch row used to be a step
       lower, which sank the gate's feet under the bricks and made it look squat */
    for (let z = M.pad[2]; z <= M.trail[3]; z++) for (let x = x0; x <= x1; x++){
      for (let y = y0 + 1; y < W.H; y++) W.set(x, y, z, 0);
      for (let y = 1; y < y0; y++) if (!W.get(x, y, z)) W.set(x, y, z, BLOCK.soil);
      W.set(x, y0, z, BLOCK.packed_trail); }
    /* the mine goes INTO the volcano (owner 2026-12-16: "behind the mine should run on into the volcano", then "more mountain, symmetric"):
       a basalt mound centred on the gate (x 47.5), 12 high behind it, the same steps down each side, its west side sinking into the volcano's
       own flank; the row right behind the arch is a 9-high rock face, and a rock shoulder (6) stands at each outer corner of the pad */
    const [cx] = LAYOUT.mine.arch;
    for (let z = 14; z <= 28; z++) for (let x = 39; x <= 56; x++){ let y = W.H - 1; while (y > 0 && !W.get(x, y, z)) y--;
      if (!y) continue;   /* open sea: leave it */
      const d = Math.max(0, Math.abs(x + .5 - cx - .5) - 1.5), north = z < 23 ? (23 - z) * 1.3 : 0;
      let h = z === 28 ? (Math.abs(x + .5 - cx - .5) === 3.5 ? 6 : 0) : Math.round(Math.min(z === 27 ? 9 : z === 26 ? 11 : 12, 12 - d * 1.5 - north));
      if (z < 28 && x >= 40 && x < cx) h = Math.max(h, Math.round(8 - north));   /* west of the gate it runs on into the volcano's flank: no ditch between them */
      if (h <= y) continue; for (let k = 1; k <= h; k++) W.set(x, k, z, BLOCK.basalt); } },
  // islands saved before the wide way in (owner 2026-12-16): fell every tree whose trunk stands in the mine's clearing, crown and all, and lay the wider trail (once, `mineRoad`)
  // islands saved before 2026-12-18 (owner removed the plank slip over the sea): lift its one-block planks at y2 and the old boat berth (dockEnd+2..+6, h0-1), once (`slip3`)
  oldSlip(W){ const [dx, dz] = LAYOUT.yard.dockEnd, lk = W.lock; W.lock = null;
    for (let x = LAYOUT.yard.slip[0]; x <= dx + 6; x++) for (let z = dz; z <= dz + 1; z++) for (let h = 0; h <= 2; h++) if (W.get(x, h, z) === BLOCK.planks && !W.get(x, 3, z)) W.set(x, h, z, 0);
    W.lock = lk; },
  mineRoad(W){ const [x0, x1, z0, z1] = LAYOUT.mine.clear, gone = (x, y, z) => { const b = W.get(x, y, z); return b === BLOCK.log || b === BLOCK.leaves; };
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++){ const c = columnAt(x, z); if (W.get(x, c.top, z) !== BLOCK.log) continue;
      for (let y = c.top; y < W.H; y++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (gone(x + dx, y, z + dz) && (dx === 0 && dz === 0 || W.get(x + dx, y, z + dz) === BLOCK.leaves)) W.set(x + dx, y, z + dz, 0);
      if (W.get(x, c.top - 1, z) === BLOCK.soil) W.set(x, c.top - 1, z, BLOCK.grass); }
    this.minePad(W); this.levelMine(W); },
  treeAt(W, x, y0, z, h, r = rng(x * 131 + z)){   /* a block tree whose trunk starts at y0 (the regrowth calls it too) */
    h += this.trunkExtra();   /* taller trunks (owner 2026-12-08: from a high camera the short trunks hid under the crowns) */
    for (let y = 0; y < h; y++) W.set(x, y0 + y, z, BLOCK.log);
    for (let dy = -2; dy <= 1; dy++){ const rad = dy === 1 ? 1 : 2; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++){
      if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === 1 || r() < .6)) continue; const yy = y0 + h + dy; if (!W.get(x + dx, yy, z + dz)) W.set(x + dx, yy, z + dz, BLOCK.leaves); } }
  },
  /* apple trees (crop harvest Task 4, engine/world/fruit-trees.js): TUNING.fruitTree.count island trees near the middle, drawn by a fixed seed the first
     time (an island saved before them has no fruitTreesV1: it gets its fruit once, on the trees standing whole); the list is saved and sent in the snapshot */
  setupFruit(game, saved){ const W = game.world, ground = ['grass', 'moss_turf', 'ochre_clay'], B = { log: BLOCK.log, leaves: BLOCK.leaves, fruit: BLOCK.fruit_leaves };
    const opts = { world: W, groundTop: (x, z) => columnAt(x, z).top, trunkH: h => h + this.trunkExtra(), B, g: game }, done = !!(saved && saved.fruitTreesV1 && FruitTrees.cleanTrees(saved.fruitTrees?.t));
    if (done){ this.fruitTrees = new FruitTrees({ ...opts, trees: [], saved: saved.fruitTrees }); this.fruitTrees.dress(); W.dirty = true; return; }
    /* the first load with apple trees: pick among the trees the island really built (standing whole, or felled and waiting to grow back) */
    const all = islandTrees().filter(([x, z]) => ground.includes(columnAt(x, z).surface)), probe = new FruitTrees({ ...opts, trees: all, g: null }), felled = new Set(Object.keys((saved && saved.regrow) || {}));
    const trees = FruitTrees.pick(all, Math.max(0, Math.min(MAX_TREES, Math.round(TUNING.fruitTree?.count ?? 3))), { near: [ISLAND.size / 2, ISLAND.size / 2], ok: t => probe.intact(probe.cols.get(t[0] + ',' + t[1])) || felled.has(t[0] + ',' + t[1]) });
    this.fruitTrees = new FruitTrees({ ...opts, trees });
    console.info('[fruit] apple trees', this.fruitTrees.migrate(), 'of', trees.length); W.dirty = true; },
  build(game, saved){ this.saved = saved;
    const W = game.world;
    game.day.set(saved && saved.clock != null ? saved.clock : TUNING.clock.startHour); game.day.d = Math.max(0, (saved && saved.day) | 0);   /* the island day: picks the Fishy Cat's stall stop */
    if (saved && saved.world){ W.load(saved.world); if (!saved.field3) relayFieldArea(game, this.tree.bind(this)); if (!saved.beach2) relayBeachArea(game); if (!saved.banks1) relayBanks(game); scatter(game, 9); if (!saved.ores) addOres(W); if (!saved.mineRoad) this.mineRoad(W); if (!saved.slip3) this.oldSlip(W); this.liftOld(W, saved); }   // islands saved before ores get them once
    else { this.terrain(game); if (saved && saved.v5world){ const n = overlayV5(W.cells, W.N, W.H, saved.v5world); W.dirty = true; this.liftOld(W, saved); console.info('[island] carried', n, 'v5 columns into v6'); } }
    W.lock = (x, z, y) => lockedBase(x, z) || (bankLocked(x, z, y) && W.solid(x, topAt(x, z) - 1, z) && (y != null || !W.solid(x, topAt(x, z), z))) ||   /* a bank locks while its ground is intact: an older save's own hole or block on it stays free to undo */ deckLocked(W, x, z) || this.ringLocked(W, x, z) || (this.boatBuilt && this.deckCell(x, z)) || !!(this.kradok && this.kradok.routeLocked(x, z, y));   /* the Fishy Cat's walk between stops (kradok.js lockRoutes) */   /* the fishing decks lock cell by cell (home-island.js deckLocked); the ring round each fishing stop the same way (fix6, stop-ring.js) */   /* islanders' plots, the pier and the green cannot be dug or built on (owner, 2026-11-26); nor can the boat deck */
    this.spawners.forEach(s => game.mobs.add(s.x, s.z, s));
    this.zones = new Zones(game);   /* monster zones, the corn field, the scarecrow and the lava (island-zones.js) */
    /* felled trees grow back (owner 2026-12-08): a sapling at the sunrise after a night, the full tree a night later (engine/world/regrow.js) */
    this.regrow = new Regrow({ world: W, trees: islandTrees(), groundTop: (x, z) => columnAt(x, z).top, B: { log: BLOCK.log, leaves: BLOCK.leaves, fruit: BLOCK.fruit_leaves }, ground: [...TREE_GROUND, BLOCK.soil],   /* under a trunk the grass turns to soil */
      build: (w, x, y0, z, h) => this.treeAt(w, x, y0, z, h), grown: (x, z) => this.fruitTrees?.regrown(x, z) || [], tuning: TUNING.regrow, saved: saved && saved.regrow }); this.lastHour = null; this.growT = 0;
    this.setupFruit(game, saved);
    /* mined ores grow back in the same cell (owner pick D8A 2026-12-10, engine/world/ore-regrow.js): buried ores after some nights, the volcano coal seam on a timer */
    this.oreRegrow = new OreRegrow({ world: W, B: { coal_ore: BLOCK.coal_ore, iron_ore: BLOCK.iron_ore, copper_ore: BLOCK.copper_ore, silver_ore: BLOCK.silver_ore, diamond_ore: BLOCK.diamond_ore },
      seams: LAYOUT.volcano.coal, tuning: TUNING.oreRegrow, saved: saved && saved.oreRegrow });
    this.offFell?.(); this.offFell = game.bus.on('block_break', e => { if (game.room !== this || game.net.guest) return; const a = this.regrow.felled(e.x, e.y, e.z), b = e.was != null && this.oreRegrow.mined(e.x, e.y, e.z, e.was); if (a || b) game.saveSoon(); });   /* a guest's chop reaches the host as a blk message, which emits block_break there too */
    // the creek and the pond hold water quads just above their beds (the sea plane only reaches the island's edge)
    this.water = buildWater(game);
    { const W = game.world, cells = []; for (let z = 0; z < W.N; z++) for (let x = 0; x < W.N; x++) if (lavaAt(x, z)) cells.push([x, z]); this.lava = buildLava(W, cells, (x, z) => W.top(x, z)); game.scene.add(this.lava); }   /* liquid lava on the volcano */
    this.pier = buildPier(game); this.racePlot = buildRacePlot(game); this.hostScenes = buildHostScenes(game);
    /* the mine portal beside Uncle Buffy's lot (owner pick D7A 2026-12-10): its gold ring takes the family into the mine room */
    { this.minePortal = buildMinePortal(game); const [rx, rz] = LAYOUT.mine.ring, cx = Math.floor(rx), cz = Math.floor(rz);
      this.mineRing = partyRing(game, { x: W.wx(rx - .5) + .5, y: W.top(cx, cz), z: W.wx(cz), radius: 1.1, ring: false, returnedKey: 'mine-ring-return', label: 'เข้าก่อน / Go in first', onGo: () => leadTravel(game, 'mine') }); }
    this.trade = new TradeBoatDay(game, this.pier, saved && saved.trade);   /* the daily trading boat comes at dawn, leaves at dusk */
    this.shop = new TradeShop(game, this);   /* Boss Otter and his shop on it */
    const progress = store.get(HOME_SAVE) || {};
    this.roomPouches = progress.roomPouches;
    this.bonebudWon = progress.bonebud_won === true;
    this.dungeonChestOpened = progress.dungeonChestOpened === true;
    this.caveBest = progress.bonebud_best || Number(localStorage.getItem('bonebud_best')) || 0;
    this.dungeonLoot = {};
    const joining = /^[A-Za-z]{4}$/.test(new URLSearchParams(location.search).get('join') || '');
    const pending = { ...(progress.dungeonLoot || {}) };   /* the mine's gains (mine.js stage) wait beside the dungeon's */
    for (const [id, n] of Object.entries(progress.mineLoot || {})) if (n > 0) pending[id] = (pending[id] || 0) + n;
    for (const [id, n] of Object.entries(pending)){
      const added = game.inv.add(id, n);
      if (added < n) this.dungeonLoot[id] = n - added;
    }
    if (!joining && Object.keys(pending).length) game.saveSoon();
    if (joining && progress.mineLoot){ delete progress.mineLoot; store.set(HOME_SAVE, progress); }   /* a guest never saves the home, so the mine's gains are taken off once they are in the bag (never added twice) */
    // places that wait for their islanders (mole, pangolin, frog sites; the rabbit and turtle plot: the robots' tinker yard stands there, see below), the boatyard and the cat shelves: props only, no NPCs yet
    this.sites = TUNING.sites.show ? buildSites(game) : []; this.robotYard = buildRobotYard(game); this.yardSound = createYardSound(game.sound); this.robotYard.onPress = () => this.yardSound.press();   /* the robots' tinker yard replaces the trail arch (owner 2026-12-10) */ this.yard = buildYard(game); this.skull = skullProxy(game); buildCaptainCamp(game);
    this.fishJetty = buildJetty(game); this.platforms = LAYOUT.platforms.map(p => p && buildPlatform(game, p));   /* fishing stop 1's beach jetty and the platforms at stops 2-5 (owner 2026-12-10) */
    this.buildFishSpots(game);
    this.fishing = new Fishing(game, saved && saved.fishing, LAYOUT.catPads);   /* the fishing loop (owner 2026-12-09): cast, nibbles, bite, catch card, fish book */
    /* the family boat (owner 2026-12-05): built at the yard from planks and rope, moored at the end of the yard's jetty, sails to the skull island */
    this.boatBuilt = !!(saved?.boat ?? saved?.boatBuilt); this.buildBoard(game);
    if (this.boatBuilt) this.placeBoat(game);
    const arrive = sessionStorage.getItem('fc-arrive'); sessionStorage.removeItem('fc-arrive');
    const sp = saved && saved.player, off = sp && (Math.abs(sp.x) > W.H0 - 1 || Math.abs(sp.z) > W.H0 - 1 || this.deckCell(Math.round(sp.x + W.H0), Math.round(sp.z + W.H0)) || (!saved.slip3 && !W.top(Math.floor(sp.x + W.H0), Math.floor(sp.z + W.H0))));   /* saved standing on the lifted slip or old berth */
    if (arrive === 'mine'){ sessionStorage.setItem('mine-ring-return', '1');   /* back from the mine: on the trail in front of the portal, facing the Long Way */
      const [tx, , tz] = LAYOUT.mine.trail, x = W.wx(tx) + .5, z = W.wx(tz); this.spawn = [x, z];
      if (saved && saved.player) Object.assign(saved.player, { x, z, face: 0 }); game.cam.yaw = 0; game.player.face = 0; }
    if (arrive === 'skull' || off){   /* back from the skull island, or a save left out at sea or on the deck: step off onto the jetty beside the boat */   /* back from the skull island: step off onto the jetty beside the boat */
      const { x, z } = this.jetty(game); this.spawn = [x, z];
      if (saved && saved.player) Object.assign(saved.player, { x, z, face: -Math.PI / 2 });
      game.cam.yaw = -Math.PI / 2; game.player.face = -Math.PI / 2;
    }
    this.buildWarp(game, saved, (arrive === 'skull' || off) && !(saved && saved.player));
    const F = ISLAND.hosts.sing; this.fox = null; game.npcs.add('sing', F.at[0], F.at[1], { face: F.face, prop: F.kart, propFace: 0 }).then(n => { if (n) this.fox = new FoxQuest(game, n, this.racePlot, saved && saved.fox, foxSpots(), F.lap); });
    this.racePlot.userData.banner.visible = false;
    // Uncle Beaver and his workshop (bridge game); his real bridge spans the creek east of his plot (cells x36-39, row z58)
    const B = ISLAND.hosts.beaver; this.beaver = null; game.npcs.add('beaver', B.at[0], B.at[1], { face: B.face, prop: B.hut, propFace: Math.PI }).then(n => { if (n) this.beaver = new BeaverQuest(game, n, saved && saved.beaver, [ISLAND.bridge.span[0], ISLAND.bridge.span[1], ISLAND.bridge.span[2]]); });
    const [fx, fz] = LAYOUT.yard.frame, H = TUNING.harbour; this.walrus = null; registerNpc(WALRUS);
    game.npcs.add('walrus', fx + H.captainDx, fz + H.captainDz, { face: H.captainYaw }).then(n => { if (n) this.walrus = new WalrusQuest(game, n, saved && saved.walrus); });
    /* the Fishy Cat (code name kradok) and his basket stall (Task 6): today's fishing stop, a new stop each dawn (Kradok.stopFor) */
    const kp = LAYOUT.catPads[game.day.d % LAYOUT.catPads.length]; this.kradok = this.kradokShop = null; registerNpc(KRADOK, KRADOK_PROPS); game.npcs.add('kradok', kp[0], kp[1], { prop: [kp[0], kp[1] - 1] }).then(n => { if (!n) return;
      this.kradokShop = n.quest = new KradokShop(game, n, this.fishing); this.kradok = new Kradok(game, n, this);
      this.kradok.onMove = () => { this.kradokShop.close(); if (game.npcs.talking === n) game.npcs.end(); };   /* dawn moves him: his shop and talk close */ });
    // Robobit + TurBot at the rabbit-and-turtle arch: their unlock quest, then their code room (owner 2026-12-10: open from day one, no order)
    const RS = robotSpots(); this.robots = null;
    Promise.all([game.npcs.add('robobit', RS.robobit[0], RS.robobit[1], { face: 0 }), game.npcs.add('turbot', RS.turbot[0], RS.turbot[1], { face: 0 })])
      .then(([r, tt]) => { if (r && tt) this.robots = new RobotsQuest(game, r, tt, saved && saved.robots, RS); });
    /* the pet dog (engine/entity/pet.js): follows its owner and carries items; TUNING.pet.show hides it */
    this.pet?.dispose(); this.petBag?.dispose(); this.pet = new Pet(game, this, saved && saved.pet); this.petBag = new PetBag(game, this.pet);
    if (!saved || !saved.player){ game.cam.yaw = Math.PI; game.cam.pitch = .38; game.player.face = Math.PI; }
    if (saved) for (const [id, n, x, y, z] of saved.drops || []) game.drops.spawn(id, x, y, z, { n, pop: false });
    this.got = new Set(saved ? saved.stars || [] : []); this.meshes = [];
    const shape = new THREE.Shape(); for (let i = 0; i < 10; i++){ const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? .2 : .46; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .12, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 3 }); geo.center();
    this.stars.forEach(([x, z], k) => { const m = new THREE.Mesh(geo, clay('#ffc94d', { emissive: '#ff9d00', emissiveIntensity: .25, roughness: .5 }));
      m.position.set(W.wx(x), Math.max(W.top(x, z), 1) + 1.1, W.wx(z)); m.castShadow = true; m.userData.k = k; m.visible = !this.got.has(k); game.scene.add(m); this.meshes.push(m); });
    this.total = this.meshes.length; game.hud.goal(this.total ? this.got.size + '/' + this.total : '');
    /* no opening 'find Zoomy Fox' sign (owner 2026-12-03: open world, nobody is sent anywhere) */
  },
  fishBlocked(x, z){   /* cells that read as sea to isWater but are a deck or a boat (the pier, the berth, the trading boat, the boardwalk, the fishing jetty and platforms): nobody casts there */
    const r = ([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
    return r(LAYOUT.pier) || r(LAYOUT.berth) || r(TRADE_BOAT.area) || LAYOUT.boardwalk.some(r) || r(LAYOUT.jetty.deck) || LAYOUT.platforms.some(p => p && r(p.deck));
  },
  /* fishing (owner 2026-12-09, stops reworked 2026-12-10): at each stop the child's stand cell, a cast cell out in open water and the fish-board post.
     Stop 1 is the beach jetty (LAYOUT.jetty: cast east along the south row), stops 2-5 a small platform (LAYOUT.platforms: cast straight out over the water).
     The arrival pier has no fishing spot any more. The sign faces the land, so it reads from the lane behind. */
  buildFishSpots(game){
    const W = game.world, R = TUNING.fishing.castRange, blocked = (x, z) => this.fishBlocked(x, z), shade = treeShade(); this.fishSpots = []; this.stopRing = new Set();
    /* the deck props (benches, seats, lamps, pot, rails): built from the layout at every load, so host and guests see the same */
    const keepBoxes = [...((this.pier && this.pier.userData.keepOut) || []), ...((this.fishJetty && this.fishJetty.userData.keepOut) || [])], FR = .6;
    const keep = (x, z) => { const wx = W.wx(x), wz = W.wx(z); return keepBoxes.some(k => Math.hypot(Math.max(k.x0 - wx, 0, wx - k.x1), Math.max(k.z0 - wz, 0, wz - k.z1)) < FR); };
    this.stopEnv = layoutEnv(blocked, keep);
    LAYOUT.catPads.forEach(([cx, cz], i) => {
      const J = LAYOUT.jetty, P = i === 0 ? J : LAYOUT.platforms[i], stand = P.stand, post = P.post;
      const wet = []; if (i) for (let x = P.deck[0]; x <= P.deck[1]; x++) for (let z = P.deck[2]; z <= P.deck[3]; z++) if (isWater(x, z)) wet.push([x, z]);
      const out = i === 0 ? [1, 0] : (() => { const mx = wet.reduce((a, c) => a + c[0], 0) / wet.length, mz = wet.reduce((a, c) => a + c[1], 0) / wet.length, lx = (P.deck[0] + P.deck[1]) / 2, lz = (P.deck[2] + P.deck[3]) / 2; return [Math.sign(mx - lx), Math.sign(mz - lz)]; })();
      /* the cast cell (stop-ring.js castCell): from the layout (open water, not under a tree), so the ring's cast lane is the same everywhere;
         water a player has built in (an older save: the ring keeps new builds out) is skipped, as before (final review 2, M8) */
      const S = { stand, out, castRow: i === 0 && !!J.castRow }, layoutCast = castCell(S, blocked, R, (x, z) => !shade.has(x + ',' + z));
      const cast = castCell(S, blocked, R, (x, z) => !shade.has(x + ',' + z) && W.top(x, z) <= topAt(x, z)) || layoutCast;
      if (!cast){ console.warn('fishing spot', i, 'has no open water within', R); return; }
      /* the fish signs (fix7, design A): two on the jetty's side edges, one on each platform's water lip; spot.post stays the layout cell beside the child */
      const signs = signSpots(W, i).map(o => { const m = fishSign(); m.position.set(o.x, o.y, o.z); m.rotation.y = o.yaw; game.scene.add(m); return m; }), marker = signs[0];
      const spot = { signs, i, pad: [cx, cz], stand, half: 0, top: i === 0 ? 1 : platformTop(P), out, deck: i === 0 ? J.deck : P.deck, habitat: SPOT_HABITAT[i], cast: [cast[0], cast[1]], post: [post[0], post[1]], at: [post[0], post[1]], marker };
      /* the Fishy Cat's plan and fallbacks, from the layout only (fix6: host and guests always agree), and the protected ring round the stop */
      const F = TUNING.fishing; spot.aim = aimCells(S, blocked, F.aimReach ?? 6, F.aimFanDeg ?? 65, (x, z) => W.top(x, z) <= topAt(x, z));
      if (!spot.aim.some(c => c[0] === cast[0] && c[1] === cast[1])) spot.aim.push([cast[0], cast[1]]);   /* the old cast cell always stays a choice */
      spot.plans = i === 0 ? jettyPlans(keep) : stopPlans(spot, this.stopEnv);
      stopRing(spot, spot.plans[0], layoutCast, this.stopEnv).forEach(c => this.stopRing.add(c));
      this.fishSpots.push(spot);
    });
  },
  /* a ring cell (stop-ring.js) is locked while it is as the island laid it; a player's block or hole there from an older save stays free to dig and build */
  ringLocked(W, x, z){ return !!this.stopRing && this.stopRing.has(x + ',' + z) && columnNatural(W, x, z); },
  /* may the cat or his stall stand on this planned cell? The jetty deck as laid, or the island's own ground (no player's block or hole) */
  stopCellFree(W, x, z){ const J = LAYOUT.jetty.deck;
    return x >= J[0] && x <= J[1] && z >= J[2] && z <= J[3] ? deckLocked(W, x, z) : columnNatural(W, x, z); },
  /* the warp cube (owner 2026-12-10, design/warp-cube): glows as you come near, tap it (or its tag) for the board; Save spot = wake here after fainting.
     New players start beside it (TUNING.warpCube.startAtCube). Its plot is protected in the layout; old worlds get the plot cleared above the grass. */
  buildWarp(game, saved, jettyOnly){
    const W = game.world, L = LAYOUT.warpCube, [px0, px1, pz0, pz1] = L.plot, H0 = (ISLAND.size - 1) / 2;
    for (let x = px0; x <= px1; x++) for (let z = pz0; z <= pz1; z++) for (let y = topAt(x, z); y < W.H; y++) if (W.get(x, y, z)) W.cells[W.idx(x, y, z)] = 0;
    W.dirty = true; this.warpSpawn = [L.spawn[0] - H0, L.spawn[1] - H0];
    const [cx, cz] = L.at; this.warp = new WarpCube(game, { x: W.wx(cx), y: topAt(cx, cz), z: W.wx(cz) });
    this.warpSaved = store.get('fc-warp-home', false) === true;
    if (!jettyOnly && (this.warpSaved || TUNING.warpCube.startAtCube)){ const [x, z] = respawnCell(LAYOUT, { startAtCube: 1 }); this.spawn = [x - H0, z - H0]; }
    this.warpBoard = new WarpBoard(game, { onSave: () => { this.warpSaved = true; this.spawn = [...this.warpSpawn]; game.player.bed = null;   /* saving at the cube replaces a saved bed as the get-up spot (downed.js getUpSpot) */ store.set('fc-warp-home', true); this.warp.saved(); game.track('warp_save', { room: 'home' }); } });
    const tag = this.warpTag = document.createElement('button'); tag.type = 'button'; tag.className = 'npc-tag warp-tag'; tag.style.display = 'none';
    tag.innerHTML = `<i style="width:26px;height:26px;flex:none;background:url(${new URL('../../img/ui/warp/crest.png', import.meta.url).href}) center/contain no-repeat"></i><span></span>`;
    tag.onclick = () => this.tryWarp(game); document.body.appendChild(tag);
    game.canvas.addEventListener('pointerdown', e => { if (game.talking || !this.warp || !this.warp.hit(e.clientX, e.clientY)) return; e.stopImmediatePropagation(); e.preventDefault(); this.tryWarp(game); }, true);
  },
  warpDist(game){ const P = game.player.body, p = this.warp.group.position; return Math.hypot(P.x - p.x, P.z - p.z); },
  tryWarp(game){ if (game.talking) return; const T = TUNING.warpCube;
    if (this.warpDist(game) > T.interactRadiusBlocks + 1.2){ game.sound.play('pop'); game.hud.say(i18n.lang === 'en' ? 'Walk a little closer to the cube' : 'เดินเข้าไปใกล้ลูกบาศก์อีกนิด', 2200); return; }
    this.warp.touch(); setTimeout(() => this.warpBoard.open(this.warpSaved), 300); game.track('warp_open', { room: 'home' }); },
  updateWarp(game, dt, t){
    const T = TUNING.warpCube, d = this.warpDist(game), near = glowNear(d, T); this.warp.update(dt, t, near);
    const hp = game.player.hp; if (this.warpBoard.isOpen && hp < (this.warpHp ?? hp)) this.warpBoard.close(); this.warpHp = hp;   /* a critter hit closes the board, so the blur never sticks */
    const tag = this.warpTag, show = d < T.glowRadiusBlocks && !game.talking;
    if (!show){ if (tag.style.display !== 'none') tag.style.display = 'none'; return; }
    const v = this.warp.cubeRoot.getWorldPosition(new THREE.Vector3()); v.y += .75; v.project(game.camera);
    if (v.z > 1){ tag.style.display = 'none'; return; }
    const label = this.warpBoard.w('name'); if (tag.lastChild.textContent !== label) tag.lastChild.textContent = label;
    tag.style.display = 'flex'; tag.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`; },
  deckCell(x, z){ const [cx, cz] = this.dock; return x >= cx - 2 && x <= cx + 2 && z >= cz && z <= cz + 1; },
  get dock(){ const [ex, ez] = LAYOUT.yard.dockEnd; return [ex, ez]; },   /* the middle of the deck: five cells long, its stern against the yard's shore (the old plank slip is gone, owner 2026-12-18) */
  deckY(game){ const [ex, ez] = LAYOUT.yard.dockEnd; return game.world.top(ex - 3, ez) + 1; },   /* one step up from the shore cell at its stern */
  buildBoard(game){
    const W = game.world, [fx, fz] = LAYOUT.yard.frame, bx = fx - 1, bz = fz + 1;
    this.boardAt = { x: W.wx(bx), y: W.top(bx, bz), z: W.wx(bz) + .3 };
    this.buildBtn = document.createElement('button'); this.buildBtn.className = 'hud clay wide'; this.buildBtn.type = 'button'; this.buildBtn.hidden = true;
    this.buildBtn.textContent = 'ต่อเรือ / Build the boat'; Object.assign(this.buildBtn.style, { position: 'fixed', left: '50%', bottom: '22%', transform: 'translateX(-50%)' });
    this.buildBtn.onclick = () => this.tryBuildBoat(game); document.body.append(this.buildBtn);
    this.drawBoard(game);
    if (this.boatBuilt){ const f = this.yard.getObjectByName('boat frame'); if (f) f.visible = false; }
  },
  drawBoard(game){   /* the recipe with what you have, redrawn when the counts change */
    const T = TUNING.boat, I = game.inv, p = Math.min(I.count('planks'), T.planks), r = Math.min(I.count('rope'), T.rope), key = this.boatBuilt ? 'done' : p + '/' + r;
    if (key === this.boardKey) return; this.boardKey = key;
    if (this.board){ this.board.removeFromParent(); this.board.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); }); }
    const lines = this.boatBuilt ? ['เรือครอบครัว / Family boat', 'พร้อมออกเรือ / Ready to sail'] : ['ต่อเรือ / Build a boat', `ไม้แผ่น Planks ${p}/${T.planks}`, `เชือก Rope ${r}/${T.rope}`];
    /* no recipe sign any more (owner 2026-12-18: it looked bad); Captain Walrus tells the counts and the Build button still shows beside the frame */ void lines;
  },
  tryBuildBoat(game){
    const N = game.net, T = TUNING.boat, I = game.inv;
    if (this.boatBuilt || this.boatPending || this.boatRefund || (N.guest && !N.shared)) return false;
    const miss = [['planks', T.planks, 'ไม้แผ่น', 'planks'], ['rope', T.rope, 'เชือก', 'rope']].filter(([id, n]) => I.count(id) < n).map(([id, n, th, en]) => ({ n: n - I.count(id), th, en }));
    if (miss.length){ game.hud.say('ยังขาด ' + miss.map(m => m.th + ' ' + m.n).join(', ') + ' / Still need ' + miss.map(m => m.n + ' ' + m.en).join(', '), 2800); game.sound.play('no'); return false; }
    I.remove('planks', T.planks); I.remove('rope', T.rope); game.bus.emit('inv', { gained: -1, slot: -1 });
    const q = this.boatSeq = (this.boatSeq || 0) + 1;
    if (!N.guest) return this.commitBoat(game, N.id, q);
    /* The child's own bag holds the cost until the island tells us who paid. Retry only the message. */
    const request = { k: 'bbuild', q, planks: T.planks, rope: T.rope };
    this.boatPending = { request, retry: T.buildRetrySec }; this.buildBtn.disabled = true; N.send({ ...request }); return true;
  },
  commitBoat(game, builder, q){
    if (this.boatBuilt || game.net.guest) return false;
    this.boatWinner = { builder, q }; this.showBoat(game); game.save();
    if (game.net.on) game.net.send({ k: 'boat', builder, q });
    game.particles.burst(this.boat.position.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#fff6c8', shape: 'star', n: 18, speed: 3 }); game.sound.play('star');
    game.hud.say('ต่อเรือเสร็จแล้ว! ยืนบนเรือเพื่อออกเดินทาง / The boat is ready! Stand on it to sail', 3500); game.track('boat_build', {}); return true;
  },
  onBoatBuild(game, m){
    const N = game.net, T = TUNING.boat, { f, q } = m;
    if (!N.host || this.id !== 'home' || !N.remotes.has(f) || !Number.isSafeInteger(q) || q <= 0) return;
    const decisions = this.boatDecisions ??= new Map(), key = f + ':' + q;
    if (!decisions.has(key)) decisions.set(key, m.planks === T.planks && m.rope === T.rope && this.commitBoat(game, f, q));
    N.send({ k: 'bbok', to: f, q, ok: decisions.get(key) });
  },
  settleBoatBuild(game, m){
    const N = game.net, request = this.boatPending?.request;
    if (!N.guest || m.f !== N.hostId) return;
    const receipt = m.k === 'bbok';
    if (receipt && (!request || m.to !== N.id || m.q !== request.q || typeof m.ok !== 'boolean')) return;
    if (!receipt || m.ok) this.showBoat(game);
    if (!request) return;
    /* A broadcast or a later snapshot can beat the receipt, including when two children press together. */
    const won = receipt ? m.ok : m.builder === N.id && m.q === request.q;
    this.boatPending = null;
    if (!won){ this.boatRefund = { planks: request.planks, rope: request.rope }; this.refundBoat(game); }
    this.buildBtn.disabled = !!this.boatRefund;
  },
  refundBoat(game){
    const left = this.boatRefund;
    for (const id of ['planks', 'rope']) if (left[id]){
      const n = game.inv.add(id, left[id], true); left[id] -= n;
      if (n) game.bus.emit('inv', { id, gained: n, slot: -1 });
    }
    if (!left.planks && !left.rope) this.boatRefund = null;
  },
  showBoat(game){ if (this.boatBuilt && this.boatRing) return; this.boatBuilt = true; if (this.boat) this.boat.visible = true; this.placeBoat(game); const f = this.yard.getObjectByName('boat frame'); if (f) f.visible = false; this.drawBoard(game); },
  placeBoat(game){
    const W = game.world, [cx, cz] = this.dock, y = this.deckY(game), lk = W.lock; W.lock = null;
    for (const [x, z] of boatCells(cx, cz)) for (let h = 0; h < y; h++) W.set(x, h, z, BLOCK.planks);
    W.lock = lk;
    if (!this.boat){ this.boat = buildBoat({ depth: y - SEA + .45 }); game.scene.add(this.boat); }
    this.boat.position.set(W.wx(cx), y, W.wx(cz) + .5); this.boatY = y;
    if (!this.boatRing) this.boatRing = partyRing(game, { x: W.wx(cx), y, z: W.wx(cz) + .5, radius: TUNING.boat.ring, label: 'ออกเรือก่อน / Sail first', onGo: () => this.setSail(game, true) });
  },
  /* the trip: the boat and everyone on it glide east-southeast; the host (or a lone player) then leads everyone into the skull island room */
  setSail(game, lead){
    if (this.sail || !this.boatBuilt || !this.boat || !this.boatRing) return; const W = game.world, [cx, cz] = this.dock, P = game.player.body, net = game.net;
    if (lead && net.on && net.host) net.send({ k: 'sail' });
    const rider = !game.player.down && this.boatRing.inside(P);
    this.sail = { t: 0, d: 0, lead, rider, ox: P.x - this.boat.position.x, oz: P.z - this.boat.position.z, dir: new THREE.Vector2(1, .4).normalize() };
    const lk = W.lock; W.lock = null; for (const [x, z] of boatCells(cx, cz)) for (let h = 0; h < this.boatY; h++) W.set(x, h, z, 0); W.lock = lk;   /* the deck blocks stay behind; the boat's own mesh carries the riders */
    this.boatRing.first.hidden = true; if (this.boatRing.mesh) this.boatRing.mesh.visible = false;
    if (rider) game.talking = true; game.sound.play('jump');
  },
  updateSail(game, dt){
    const s = this.sail; if (!s) return; const T = TUNING.boat, m = this.boat, P = game.player.body, step = T.speed * dt;
    const far = Math.min(T.sail, T.offshore), mv = Math.max(0, Math.min(step, far - s.d));   /* the boat stops at its far point if the trip has not started yet */
    s.t += dt; s.d += mv; m.position.x += s.dir.x * mv; m.position.z += s.dir.y * mv; m.rotation.z = Math.sin(s.t * 2.2) * .03;
    if (s.rider && !game.player.down){ P.x = m.position.x + s.ox; P.z = m.position.z + s.oz; P.y = this.boatY + .01; P.vy = 0; }
    const net = game.net; if (net.traveling) return;
    if (s.lead && !s.gone && (s.d >= far || s.t >= 6)){ s.gone = true; leadTravel(game, 'skull').then(() => { if (!net.traveling) setTimeout(() => { s.gone = false; }, 1500); }); }   /* a failed hand-off is tried again */
    if (s.t >= T.giveUp) this.dockBoat(game);
  },
  dockBoat(game){   /* the trip never started: bring the boat and its riders back to the jetty and give back control */
    const s = this.sail; if (!s) return; this.sail = null; const W = game.world, [cx, cz] = this.dock;
    if (s.rider){ const P = game.player.body, j = this.jetty(game); P.x = j.x; P.z = j.z; P.y = W.top(Math.round(j.x + W.H0), Math.round(j.z + W.H0)) + .01; P.vy = 0; game.talking = false; }
    this.boat.rotation.z = 0; this.placeBoat(game); this.boatRing.first.hidden = true; if (this.boatRing.mesh) this.boatRing.mesh.visible = true;
    game.hud.say('ออกเรือไม่ได้ ลองอีกครั้งนะ / Could not sail, try again', 3000);
  },
  // the night and the sunrise for the regrowth: only the host (or a lone player) decides; guests get the blocks like any block edit
  updateRegrow(game, dt){
    const R = this.regrow, h = game.day.h, last = this.lastHour; this.lastHour = h; if (!R || game.net.guest || last == null) return;
    const O = this.oreRegrow;
    if (crossed(last, h, NIGHT_HOUR)){ R.dusk(); O.dusk(); game.saveSoon(); }
    if (crossed(last, h, DAWN_HOUR)){ R.dawn(); O.dawn(); this.growT = 0; this.ripenFruit(game); }
    if ((this.growT -= dt) > 0) return; const step = 1 - this.growT; this.growT = 1;
    const W = game.world, near = (p, x, z) => p && Math.abs(p.x - W.wx(x)) < 1.3 && Math.abs(p.z - W.wx(z)) < 1.3;
    const standing = (x, z) => near(game.player.body, x, z) || [...(game.net.remotes || new Map()).values()].some(r => near(r.pos, x, z));
    this.growOres(game, [...O.grow(standing), ...O.tick(step, standing)]);
    if (!R.pending.length) return;
    const cells = R.grow(standing); if (!cells.length) return;
    const P = game.player.body, seen = new Set();
    for (const [x, y, z, b] of cells){ game.deco.clear(x, z); if (game.net.on) game.net.send({ k: 'blk', x, y, z, b });
      const k = x + ',' + z; if (b === BLOCK.log && !seen.has(k)){ seen.add(k); const p = W.center(x, y, z); if (Math.hypot(p.x - P.x, p.z - P.z) < 18) game.particles.burst(p.setY(y + 1), { color: '#9be07a', shape: 'star', n: 10, speed: 2 }); } }
    game.saveSoon();
  },
  // sunrise: bare apple trees count a night; those that waited TUNING.fruitTree.regrowNights get their fruit back (the blocks and the state go to the others)
  ripenFruit(game){ const F = this.fruitTrees; if (!F) return; const { cells, ids } = F.dawn(), n = game.net;
    if (n.on){ for (const [x, y, z, b] of cells) n.send({ k: 'blk', x, y, z, b }); for (const id of ids) n.send({ k: 'fruit', id, r: 1 }); }
    game.saveSoon(); },
  // ore that grew back: tell the others, a little cream sparkle when it is close to us
  growOres(game, cells){
    if (!cells.length) return; const P = game.player.body, W = game.world;
    for (const [x, y, z, b] of cells){ if (game.net.on) game.net.send({ k: 'blk', x, y, z, b });
      const p = W.center(x, y, z); if (Math.hypot(p.x - P.x, p.z - P.z) < 12) game.particles.burst(p, { color: '#F5E6D3', shape: 'star', n: 8, speed: 1.6 }); }
    game.saveSoon();
  },
  update(game, dt, t){
    this.updateRegrow(game, dt); this.fruitTrees?.update(dt); this.zones && this.zones.update(dt, t);
    if (game.player.down){
      if (this.mineRing) this.mineRing.first.hidden = true;
      if (this.boatRing) this.boatRing.first.hidden = true;
    } else this.mineRing?.update(dt);
    this.warp && this.updateWarp(game, dt, t);
    if (!game.player.down && this.boatRing && !this.sail) this.boatRing.update(dt); this.updateSail(game, dt); this.trade && this.trade.update(dt);
    const pending = this.boatPending;
    if (pending && (pending.retry -= dt) <= 0){ pending.retry = TUNING.boat.buildRetrySec; game.net.send({ ...pending.request }); }
    if (this.boatRefund) this.refundBoat(game);
    if (this.buildBtn){ this.buildBtn.disabled = !!(this.boatPending || this.boatRefund);
      const Q = game.player.body, near = !game.player.down && !this.boatBuilt && (!game.net.guest || game.net.shared) && Math.hypot(Q.x - this.boardAt.x, Q.z - this.boardAt.z) < 2.6 && Math.abs(Q.y - this.boardAt.y) < 1.5; this.buildBtn.hidden = !near; if (near) this.drawBoard(game); }
    const P = game.player.body; this.fox && this.fox.update(dt, t); this.beaver && this.beaver.update(dt, t); this.fishing && this.fishing.update(dt, t); this.kradok && this.kradok.update(dt); this.robots && this.robots.update(dt, t); this.pet && this.pet.update(dt, t); this.petBag && this.petBag.update(); if (this.robotYard){ this.robotYard.update(dt, t); const B = game.player.body, Y = this.robotYard.center; this.yardSound.update(dt, Math.hypot(B.x - Y.x, B.z - Y.z)); }
    if (this.walrus){ this.walrus.update(dt, t); this.walrus.updateNudge(t); }
    if (game.player.down){
      // Zone hazards and deck rails must not displace the sitting player.
      Object.assign(P, game.recovery.pos, { vx:0, vy:0, vz:0 });
      return;
    }
    // the pier's rope rails hold: on the deck you cannot step off the sides (the open south end, the boardwalk and the trading boat's gangplank stay free)
    const W = game.world, pz = P.z + W.H0, [qx0, qx1, qz0, qz1] = ISLAND.pier; if (pz > qz0 - .4 && pz < qz1 + .6 && P.y > 2.6){ const gap = !!(this.trade && this.trade.deck) && Math.abs(pz - TRADE_BOAT.plankZ) < .32, a = W.wx(qx0) - .22, b = W.wx(qx1) + .22; if (P.x > a - .5 && P.x < b + .5) P.x = gap ? Math.min(b, P.x) : Math.max(a, Math.min(b, P.x)); }
    /* the fishing jetty's rope rails hold too: on its deck you stay on the boards (the north edge to the plaza is open) */
    { const b = this.fishJetty && this.fishJetty.userData.bounds; if (b && P.y > .9 && P.y < 1.6 && P.z > b.z0 + .3 && P.z < b.z1 + .6 && P.x > b.x0 - .6 && P.x < b.x1 + .6){ P.x = Math.max(b.x0, Math.min(b.x1, P.x)); P.z = Math.min(b.z1, P.z); } }
    // the trading boat's gangplank meets the pier one block up: a little hop, like a step, when walking from the plank towards the pier
    { const T = TRADE_BOAT, px = P.x + W.H0; if (Math.abs(pz - T.plankZ) < .5 && px > qx0 - 1.9 && px < qx0 - .5 && P.ground && P.y < 2.5 && P.vx > .5) P.vy = Math.max(P.vy, 7.2); }
    // protected ground shows its darker tone only around the player, so the island keeps its normal colours
    const cx = Math.round(P.x + W.H0), cz = Math.round(P.z + W.H0); W.setFocus(cx, cz);
    for (const s of this.meshes){ if (!s.visible) continue; s.rotation.y = t * 1.6;
      if (Math.hypot(s.position.x - P.x, s.position.z - P.z) < .9 && Math.abs(s.position.y - P.y - .8) < 1.4) this.collect(game, s.userData.k, false); }
  },
  collect(game, k, remote){
    const s = this.meshes.find(s => s.userData.k === k); if (!s || !s.visible) return;
    s.visible = false; this.got.add(k); game.sound.play('star'); game.particles.burst(s.position, { color: '#ffc94d', shape: 'star', n: 14, speed: 3 });
    game.floaters.add(s.position, '+1', 'star'); game.hud.goal(this.got.size + '/' + this.total);
    if (!remote && game.net && game.net.on) game.net.send({ k: 'star', n: k });
    game.track('goal_progress', { goal: 'stars', value: this.got.size, target: this.total, together: !!(game.net && game.net.on) });
    if (this.got.size === this.total){ game.track('goal_complete', { goal: 'stars', sec: Math.round(game.roomTime) }); game.hud.say(game.t('home_done'), 4000); }
    game.saveSoon();
  },
  applySnapshot(game, m){
    game.world.load(m.world); game.deco.clearAll();
    this.got = new Set(m.stars || []); this.meshes.forEach(s => s.visible = !this.got.has(s.userData.k)); game.hud.goal(this.total ? this.got.size + '/' + this.total : '');   /* no stars on this island: no '0/0' plate on the guest (bug 2026-12-17) */
    game.drops.clear(); for (const [uid, id, n, x, y, z, to] of m.drops || []) game.drops.spawn(id, x, y, z, { uid, n, remote: true, pop: false, ...(typeof to === 'string' && to && to.length <= 40 && { to }) });
    for (const c of [...game.farm.crops.values()]) game.farm.remove(c); game.farm.wet.clear(); game.farm.load(m.farm);
    if (this.fruitTrees && m.fruit && typeof m.fruit === 'object'){ this.fruitTrees.setTrees([]); this.fruitTrees.load(m.fruit); }   /* the host's apple trees (their crowns came with the world) */
    /* a guest sees the host's boat, built or not (the deck blocks came with the host's world) */
    if (this.trade) this.trade.deck = null; if (m.trade && this.shop) this.shop.onTrade(m.trade);   /* the host's world came with its own deck blocks: lay ours again from the clock */
    if (m.boat) this.settleBoatBuild(game, m);
    else if (!m.boat && this.boatBuilt){ this.boatBuilt = false; if (this.boat) this.boat.visible = false; if (this.boatRing){ this.boatRing.dispose(); this.boatRing = null; } const f = this.yard.getObjectByName('boat frame'); if (f) f.visible = true; this.drawBoard(game); }
  },
  jetty(game){ const W = game.world, [ex, ez] = LAYOUT.yard.dockEnd; return { x: W.wx(ex - 4), z: W.wx(ez) + .5 }; },   /* the yard shore beside the boat */
  save(game){ const P = game.player;
    return { roomPouches: this.roomPouches, ...(this.sail && { player: { ...this.jetty(game), hp: P.hp, sp: Math.min(P.sp, TUNING.player.stamina), face: -Math.PI / 2 } }), boat: !!this.boatBuilt, walrus: this.walrus?.save() ?? this.saved?.walrus, bonebud_won: this.bonebudWon, bonebud_best: this.caveBest,
    dungeonChestOpened: this.dungeonChestOpened, dungeonLoot: this.dungeonLoot, clock: Math.round(game.day.h * 100) / 100, day: game.day.d, regrow: this.regrow ? this.regrow.save() : undefined, fruitTrees: this.fruitTrees ? this.fruitTrees.save() : undefined, fruitTreesV1: 1, oreRegrow: this.oreRegrow ? this.oreRegrow.save() : undefined, trunkExtra: this.trunkExtra(), ores: 1, slip3: 1, field3: 1, beach2: 1, minePad: 1, mineRoad: 1, banks1: 1, stars: [...this.got], fox: this.fox ? this.fox.save() : (this.saved && this.saved.fox), beaver: this.beaver ? this.beaver.save() : (this.saved && this.saved.beaver), robots: this.robots ? this.robots.save() : (this.saved && this.saved.robots), trade: this.trade ? this.trade.save() : (this.saved && this.saved.trade), fishing: this.fishing ? this.fishing.save() : (this.saved && this.saved.fishing), pet: this.pet ? this.pet.save() : (this.saved && this.saved.pet) }; }
};
