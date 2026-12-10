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
import { RobotsQuest } from './quest-robots.js';
import { buildRobotYard } from './robot-yard.js';
import { createYardSound } from './robot-yard-sound.js';
import { robotSpots } from './island-layout.js';
import { ISLAND, locked, buildTerrain, scatter, buildPier, buildRacePlot, buildWater, buildSites, buildYard, buildCatPads, foxSpots, TREE_GROUND, addOres, skullProxy, islandSign, TRADE_BOAT } from './home-island.js';
import { LAYOUT } from './island-layout.js';
import { leadTravel } from './dungeon/travel.js';
import { partyRing } from './party-ring.js';
import { buildBoat, boatCells } from '../world/boat.js';
import { SEA } from '../physics/body.js';
import { TradeBoatDay } from './trade-boat-day.js';
import { TradeShop } from './trade-shop.js';

export default {
  id: 'home', persist: true, size: ISLAND.size, height: ISLAND.height, saveVer: ISLAND.ver,   // v4: the 96 x 96 island, Layout A (island-layout.js)
  words: { th: { home_hint: 'เดินตามทางไม้ขึ้นเกาะ แล้วไปหาจิ้งจอกซิ่ง', home_done: 'เก็บดาวครบแล้ว เก่งมาก', home_locked: 'ตรงนี้เป็นที่ของชาวเกาะ ขุดหรือสร้างไม่ได้' },
           en: { home_hint: 'Follow the boardwalk and find Zoomy Fox', home_done: 'All stars collected. Well done', home_locked: 'This spot belongs to an islander. No digging or building here' } },
  rules: { build: true, damage: true },
  carry: ['fox', 'cropSeedsGift'],   // a rebuilt island starts a fresh world but keeps the inventory and Zoomy Fox's progress (game.js, save version mismatch)
  get newCropSeeds(){
    const n = Math.round(TUNING.crops.newSeeds);
    return { seeds_waterspinach: n, seeds_tomato: n, seeds_corn: n };
  },
  get start(){
    return { pickaxe: 1, axe: 1, shovel: 1, sword: 1, hoe: 1, can: 1, seeds: Math.round(TUNING.crops.startSeeds), planks: 8, apple: 2, ...this.newCropSeeds };
  },
  spawn: [ISLAND.spawn[0] - (ISLAND.size - 1) / 2, ISLAND.spawn[1] - (ISLAND.size - 1) / 2], spawnFace: Math.PI,   // on the pier, looking north up the boardwalk
  locked,
  spawners: ISLAND.spawners,   // critters live in their own meadow, far from the pier and the islanders (respawn times come from KINDS)
  stars: [],   // collectible stars are out for now (owner, 2026-11-26): coins will replace them. ISLAND.stars keeps the designed spots.

  terrain(game){ buildTerrain(game, this.tree); scatter(game, 7); },
  tree(W, x, z, h, r){
    const tb = W.topBlock(x, z); if (!tb || !TREE_GROUND.includes(tb.b)) return; const y0 = tb.y + 1;
    for (let y = 0; y < h; y++) W.set(x, y0 + y, z, BLOCK.log);
    for (let dy = -2; dy <= 1; dy++){ const rad = dy === 1 ? 1 : 2; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++){
      if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === 1 || r() < .6)) continue; const yy = y0 + h + dy; if (!W.get(x + dx, yy, z + dz)) W.set(x + dx, yy, z + dz, BLOCK.leaves); } }
  },
  build(game, saved){ this.saved = saved;
    const W = game.world;
    game.day.set(saved && saved.clock != null ? saved.clock : TUNING.clock.startHour); if (saved && saved.world){ W.load(saved.world); scatter(game, 9); if (!saved.ores) addOres(W); }   // islands saved before ores get them once
    else this.terrain(game);
    W.lock = (x, z) => locked(x, z) || (this.boatBuilt && this.deckCell(x, z));   /* islanders' plots, the pier and the green cannot be dug or built on (owner, 2026-11-26); nor can the boat deck */
    this.spawners.forEach(s => game.mobs.add(s.x, s.z, s));
    // the creek and the pond hold water quads just above their beds (the sea plane only reaches the island's edge)
    this.water = buildWater(game);
    this.pier = buildPier(game); this.racePlot = buildRacePlot(game);
    this.trade = new TradeBoatDay(game, this.pier, saved && saved.trade);   /* the daily trading boat comes at dawn, leaves at dusk */
    this.shop = new TradeShop(game, this);   /* Boss Otter and his shop on it */
    const progress = store.get(HOME_SAVE) || {};
    this.bonebudWon = progress.bonebud_won === true;
    this.dungeonChestOpened = progress.dungeonChestOpened === true;
    this.caveBest = progress.bonebud_best || Number(localStorage.getItem('bonebud_best')) || 0;
    this.dungeonLoot = {};
    const joining = /^[A-Za-z]{4}$/.test(new URLSearchParams(location.search).get('join') || '');
    for (const [id, n] of Object.entries(progress.dungeonLoot || {})){
      const added = game.inv.add(id, n);
      if (added < n) this.dungeonLoot[id] = n - added;
    }
    if (!joining && Object.keys(progress.dungeonLoot || {}).length) game.saveSoon();
    // places that wait for their islanders (mole, pangolin, frog sites; the rabbit and turtle arch: its robots stand beside it, see below), the boatyard and the cat shelves: props only, no NPCs yet
    this.sites = buildSites(game); this.robotYard = buildRobotYard(game); this.yardSound = createYardSound(game.sound); this.robotYard.onPress = () => this.yardSound.press();   /* the robots' tinker yard replaces the trail arch (owner 2026-12-10) */ this.yard = buildYard(game); this.catPads = buildCatPads(game);
    /* the family boat (owner 2026-12-05): built at the yard from planks and rope, moored at the end of the yard's jetty, sails to the skull island */
    this.boatBuilt = !!(saved && saved.boat); this.skull = skullProxy(game); this.buildBoard(game);
    if (this.boatBuilt) this.placeBoat(game);
    const arrive = sessionStorage.getItem('fc-arrive'); sessionStorage.removeItem('fc-arrive');
    const sp = saved && saved.player, off = sp && (Math.abs(sp.x) > W.H0 - 1 || Math.abs(sp.z) > W.H0 - 1 || this.deckCell(Math.round(sp.x + W.H0), Math.round(sp.z + W.H0)));
    if (arrive === 'skull' || off){   /* back from the skull island, or a save left out at sea or on the deck: step off onto the jetty beside the boat */   /* back from the skull island: step off onto the jetty beside the boat */
      const { x, z } = this.jetty(game); this.spawn = [x, z];
      if (saved && saved.player) Object.assign(saved.player, { x, z, face: -Math.PI / 2 });
      game.cam.yaw = -Math.PI / 2; game.player.face = -Math.PI / 2;
    }
    const F = ISLAND.hosts.sing; this.fox = null; game.npcs.add('sing', F.at[0], F.at[1], { face: F.face, prop: F.kart, propFace: 0 }).then(n => { if (n) this.fox = new FoxQuest(game, n, this.racePlot, saved && saved.fox, foxSpots()); });
    this.racePlot.userData.banner.visible = false;
    // Uncle Beaver and his workshop (bridge game); his real bridge spans the creek east of his plot (cells x36-39, row z58)
    const B = ISLAND.hosts.beaver; this.beaver = null; game.npcs.add('beaver', B.at[0], B.at[1], { face: B.face, prop: [B.at[0] + 1, B.at[1] - 2], propFace: B.face }).then(n => { if (n) this.beaver = new BeaverQuest(game, n, saved && saved.beaver, [ISLAND.bridge.span[0], ISLAND.bridge.span[1], ISLAND.bridge.span[2]]); });
    // Robobit + TurBot at the rabbit-and-turtle arch: their unlock quest, then their code room (owner 2026-12-10: open from day one, no order)
    const RS = robotSpots(); this.robots = null;
    Promise.all([game.npcs.add('robobit', RS.robobit[0], RS.robobit[1], { face: 0 }), game.npcs.add('turbot', RS.turbot[0], RS.turbot[1], { face: 0 })])
      .then(([r, tt]) => { if (r && tt) this.robots = new RobotsQuest(game, r, tt, saved && saved.robots, RS); });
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
  deckCell(x, z){ const [cx, cz] = this.dock; return x >= cx - 2 && x <= cx + 2 && z >= cz && z <= cz + 1; },
  get dock(){ const [ex, ez] = LAYOUT.yard.dockEnd; return [ex + 4, ez]; },   /* the middle of the deck: five cells long, its stern against the jetty's end */
  deckY(game){ const [ex, ez] = LAYOUT.yard.dockEnd; return game.world.top(ex + 1, ez) - 1; },   /* one step down from the jetty */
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
    const b = this.board = islandSign(lines, 2.1, this.boatBuilt ? .7 : .95, .6); b.position.set(this.boardAt.x, this.boardAt.y, this.boardAt.z); b.rotation.y = -Math.PI / 2; game.scene.add(b);
  },
  tryBuildBoat(game){
    if (this.boatBuilt) return false; const T = TUNING.boat, I = game.inv, P = game.player.body;
    const miss = [['planks', T.planks, 'ไม้แผ่น', 'planks'], ['rope', T.rope, 'เชือก', 'rope']].filter(([id, n]) => I.count(id) < n).map(([id, n, th, en]) => ({ n: n - I.count(id), th, en }));
    if (miss.length){ game.hud.say('ยังขาด ' + miss.map(m => m.th + ' ' + m.n).join(', ') + ' / Still need ' + miss.map(m => m.n + ' ' + m.en).join(', '), 2800); game.sound.play('no'); return false; }
    I.remove('planks', T.planks); I.remove('rope', T.rope); game.bus.emit('inv', { gained: -1, slot: -1 });
    this.boatBuilt = true; this.placeBoat(game); const f = this.yard.getObjectByName('boat frame'); if (f) f.visible = false; this.drawBoard(game);
    game.particles.burst(this.boat.position.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#fff6c8', shape: 'star', n: 18, speed: 3 }); game.sound.play('star');
    if (game.net.on && game.net.host) game.net.send({ k: 'boat' });
    game.hud.say('ต่อเรือเสร็จแล้ว! ยืนบนเรือเพื่อออกเดินทาง / The boat is ready! Stand on it to sail', 3500); game.track('boat_build', {}); game.saveSoon(); return true;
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
    const rider = this.boatRing.inside(P);
    this.sail = { t: 0, d: 0, lead, rider, ox: P.x - this.boat.position.x, oz: P.z - this.boat.position.z, dir: new THREE.Vector2(1, .4).normalize() };
    const lk = W.lock; W.lock = null; for (const [x, z] of boatCells(cx, cz)) for (let h = 0; h < this.boatY; h++) W.set(x, h, z, 0); W.lock = lk;   /* the deck blocks stay behind; the boat's own mesh carries the riders */
    this.boatRing.first.hidden = true; if (this.boatRing.mesh) this.boatRing.mesh.visible = false;
    if (rider) game.talking = true; game.sound.play('jump');
  },
  updateSail(game, dt){
    const s = this.sail; if (!s) return; const T = TUNING.boat, m = this.boat, P = game.player.body, step = T.speed * dt;
    const far = Math.min(T.sail, T.offshore), mv = Math.max(0, Math.min(step, far - s.d));   /* the boat stops at its far point if the trip has not started yet */
    s.t += dt; s.d += mv; m.position.x += s.dir.x * mv; m.position.z += s.dir.y * mv; m.rotation.z = Math.sin(s.t * 2.2) * .03;
    if (s.rider){ P.x = m.position.x + s.ox; P.z = m.position.z + s.oz; P.y = this.boatY + .01; P.vy = 0; }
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
  update(game, dt, t){
    if (this.boatRing && !this.sail) this.boatRing.update(dt); this.updateSail(game, dt); this.trade && this.trade.update(dt);
    if (this.buildBtn){ const Q = game.player.body, near = !this.boatBuilt && !game.net.guest && Math.hypot(Q.x - this.boardAt.x, Q.z - this.boardAt.z) < 2.6 && Math.abs(Q.y - this.boardAt.y) < 1.5; this.buildBtn.hidden = !near; if (near) this.drawBoard(game); }
    const P = game.player.body; this.fox && this.fox.update(dt, t); this.beaver && this.beaver.update(dt, t); this.robots && this.robots.update(dt, t); if (this.robotYard){ this.robotYard.update(dt, t); const B = game.player.body, Y = this.robotYard.center; this.yardSound.update(dt, Math.hypot(B.x - Y.x, B.z - Y.z)); }
    // the pier's rope rails hold: on the deck you cannot step off the sides (the open south end, the boardwalk and the trading boat's gangplank stay free)
    const W = game.world, pz = P.z + W.H0, [qx0, qx1, qz0, qz1] = ISLAND.pier; if (pz > qz0 - .4 && pz < qz1 + .6 && P.y > 2.6){ const gap = !!(this.trade && this.trade.deck) && Math.abs(pz - TRADE_BOAT.plankZ) < .32, a = W.wx(qx0) - .22, b = W.wx(qx1) + .22; if (P.x > a - .5 && P.x < b + .5) P.x = gap ? Math.min(b, P.x) : Math.max(a, Math.min(b, P.x)); }
    // the trading boat's gangplank meets the pier one block up: a little hop, like a step, when walking from the plank towards the pier
    { const T = TRADE_BOAT, px = P.x + W.H0; if (Math.abs(pz - T.plankZ) < .5 && px > qx0 - 1.9 && px < qx0 - .5 && P.ground && P.y < 2.5 && P.vx > .5) P.vy = Math.max(P.vy, 7.2); }
    // protected ground shows its darker tone only around the player, so the island keeps its normal colours
    const cx = Math.round(P.x + W.H0), cz = Math.round(P.z + W.H0); if (cx !== W.px || cz !== W.pz){ W.px = cx; W.pz = cz; W.dirty = true; }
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
    const W = game.world; W.cells.fill(0); W.load(m.world); game.deco.clearAll();
    this.got = new Set(m.stars || []); this.meshes.forEach(s => s.visible = !this.got.has(s.userData.k)); game.hud.goal(this.got.size + '/' + this.total);
    game.drops.clear(); for (const [uid, id, n, x, y, z] of m.drops || []) game.drops.spawn(id, x, y, z, { uid, n, remote: true, pop: false });
    for (const c of [...game.farm.crops.values()]) game.farm.remove(c); game.farm.wet.clear(); game.farm.load(m.farm);
    /* a guest sees the host's boat, built or not (the deck blocks came with the host's world) */
    if (this.trade) this.trade.deck = null; if (m.trade && this.shop) this.shop.onTrade(m.trade);   /* the host's world came with its own deck blocks: lay ours again from the clock */
    if (m.boat) this.showBoat(game);
    else if (!m.boat && this.boatBuilt){ this.boatBuilt = false; if (this.boat) this.boat.visible = false; if (this.boatRing){ this.boatRing.dispose(); this.boatRing = null; } const f = this.yard.getObjectByName('boat frame'); if (f) f.visible = true; this.drawBoard(game); }
  },
  jetty(game){ const W = game.world, [ex, ez] = LAYOUT.yard.dockEnd; return { x: W.wx(ex - 1), z: W.wx(ez) + .5 }; },
  save(game){ const P = game.player;
    return { ...(this.sail && { player: { ...this.jetty(game), hp: P.hp, sp: Math.min(P.sp, TUNING.player.stamina), face: -Math.PI / 2 } }), boat: !!this.boatBuilt, bonebud_won: this.bonebudWon, bonebud_best: this.caveBest,
    dungeonChestOpened: this.dungeonChestOpened, dungeonLoot: this.dungeonLoot, clock: Math.round(game.day.h * 100) / 100, ores: 1, stars: [...this.got], fox: this.fox ? this.fox.save() : (this.saved && this.saved.fox), beaver: this.beaver ? this.beaver.save() : (this.saved && this.saved.beaver), robots: this.robots ? this.robots.save() : (this.saved && this.saved.robots), trade: this.trade ? this.trade.save() : (this.saved && this.saved.trade) }; }
};
