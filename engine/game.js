// The game: owns renderer, scene, loop and every system, and runs one room at a time.
// Order each frame: input -> player -> world things -> room rules -> effects -> camera -> render.
import { wear } from './entity/wearables.js';
import * as THREE from 'three';
import { Bus, store } from './core/core.js';
import { i18n } from './core/i18n.js';
import { Input } from './core/input.js';
import { BLOCKS, VoxelWorld } from './world/voxel.js';
import { SEA } from './physics/body.js';
import { FollowCamera } from './camera/follow.js';
import { Particles, Floaters, Sound } from './fx/fx.js';
import { Npcs } from './entity/npc.js';
import { TUNING } from './data/tuning.js';
import { setCardTracker, cards } from './data/cards.js';
import { CardPopup } from './ui/card-popup.js';
import { Music } from './fx/music.js';
import { Ambience } from './fx/ambience.js';
import { clay } from './fx/materials.js';
import { SoftLook } from './fx/softlook.js';
import { SoftGrass } from './fx/softgrass.js';
import { Inventory, ITEMS, HOTBAR } from './items/items.js';
import { CHARACTERS, OLD_AVATAR, loadCharacter, bagLevel, Animator } from './entity/character.js';
import { SwordFx } from './fx/sword-fx.js';
import { DownedUI } from './ui/downed-ui.js';
import { Recovery } from './entity/recovery.js';
import { Player } from './entity/player.js';
import { Drops, Mobs, Deco } from './entity/things.js';
import { Farm, CROPS } from './world/farm.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { Readouts } from './ui/readouts.js';
import { NightCue } from './ui/night-cue.js';
import { Telemetry } from './telemetry/telemetry.js';
import { Net } from './net/net.js';
import { resolveReap, Pulls } from './world/harvest.js';
import { PullBar } from './ui/pull-bar.js';
import { Pieces } from './world/pieces.js';

import { Coins } from './core/coins.js';
import { Clock } from './world/clock.js';
import { Rain } from './world/rain.js';
import { boot } from './core/boot.js';
import { Lights } from './world/lights.js';
const SAVE = 'fc-save2-';
i18n.add({ th: { together_bad_snapshot: 'เข้าเกาะของเพื่อนไม่ได้ ตอนนี้ยังเล่นบนเกาะของตัวเองได้' },
  en: { together_bad_snapshot: 'Couldn’t join your friend’s island. You can keep playing on your own island.' } });

export class Game {
  constructor(canvas){
    this.canvas = canvas; this.bus = new Bus(); this.t = (k, v) => i18n.t(k, v);
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); const sky = new THREE.Color('#7ed2f8'); this.scene.background = sky; this.scene.fog = new THREE.Fog(sky, 36, 70);   // a little bluer, haze starts further out (owner 2026-11-27: colours looked washed out)
    this.camera = new THREE.PerspectiveCamera(42, 1, .1, 200);
    this.hemi = new THREE.HemisphereLight('#fff1dc', '#7fcf9a', 1.3); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffe2b8', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); this.scene.add(sun, sun.target);
    const water = this.water = new THREE.Mesh(new THREE.CircleGeometry(90, 48), new THREE.MeshStandardMaterial({ color: '#0fb0dd', roughness: .25, transparent: true, opacity: .86 })); water.rotation.x = -Math.PI / 2; water.position.y = SEA; water.receiveShadow = true; this.scene.add(water);
    const bed = this.seabed = new THREE.Mesh(new THREE.CircleGeometry(90, 48), clay('#ffd98a')); bed.rotation.x = -Math.PI / 2; bed.position.y = -.02; this.scene.add(bed);
    this.sound = new Sound(); this.sound.game = this; this.music = new Music(this.sound); this.ambience = new Ambience(this); this.particles = new Particles(this.scene); this.floaters = new Floaters(this.camera); this.npcs = new Npcs(this); this.anim = new Animator(this.scene); this.swordFx = new SwordFx(this); this.readouts = new Readouts(this); this.nightCue = new NightCue(this);
    const $ = id => document.getElementById(id);
    { const J = TUNING.joy || {}, st = document.documentElement.style; st.setProperty('--joy-idle', J.idleOpacity ?? .4); st.setProperty('--joy-fade', (J.fadeMs ?? 180) + 'ms'); }   /* walk stick look from tuning */
    this.input = new Input({ joy: $('joy'), knob: $('knob'), canvas, buttons: { jump: $('bJump'), bag: $('bUse'), sit: $('bSit') }, holds: { main: $('bMine') }, onAny: () => this.telemetry && this.telemetry.input() });
    addEventListener('resize', () => this.fit()); this.fit(); this.look = new SoftLook(this);   /* graphics style + quality from Settings (Classic = the plain render below) */
    this.clock = new THREE.Clock(); this.saveT = 0;
    this.avatarIdx = Math.max(0, CHARACTERS.findIndex(c => { const a = store.get('fc-avatar', 'boy'); return c.id === (OLD_AVATAR[a] || a); }));
  }
  fit(){ const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 56 : 42; this.camera.updateProjectionMatrix(); if (this.look) this.look.resize(); this.room?.onViewportFit?.(); }
  track(type, data){ this.telemetry.track(type, data); }

  async enter(room){
    this.room = room; i18n.add(room.words || {}); this.rules = Object.assign({ build: true, harvest: true, damage: true }, room.rules);
    this.world = new VoxelWorld(this.scene, { size: room.size, height: room.height });
    this.pieces = this.pieces || new Pieces(this); this.mobs = new Mobs(this); this.drops = new Drops(this); this.deco = new Deco(this); this.softGrass = new SoftGrass(this); this.farm = new Farm(this);
    this.cam = new FollowCamera(this.camera, this.world, this.scene);
    let saved = room.persist ? store.get(SAVE + room.id) : null;
    this.learnedCrops = new Set(saved?.learnedCrops || []);
    const cardsMigrated = !saved || !!saved.cardsMigrated;   /* the legacy card step runs once per save (crop harvest 2026-12-16): a find still waiting for its card is never owned quietly on a reload */
    // A dungeon visit can record progress before the home world has ever been created.
    if (room.id === 'home' && saved && !saved.world && !saved.rv)
      saved = saved.inv ? { inv:saved.inv, rv:room.saveVer, cropSeedsGift:true, gotSickle:true } : null;
    if (saved && room.migrate){ const m = room.migrate(saved); if (m !== saved){ store.set(SAVE + room.id + '-old' + (saved.rv || 1), saved); saved = m; } }   /* a room that can carry an old save forward (home v5 -> v6 keeps what the family built) */
    if (saved && (saved.rv || 1) !== (room.saveVer || 1)){ store.set(SAVE + room.id + '-old' + (saved.rv || 1), saved); const kept = { inv: saved.inv === undefined ? room.start : saved.inv }; for (const k of room.carry || []) if (saved[k] !== undefined) kept[k] = saved[k]; saved = kept; }   // the room was rebuilt bigger: keep the old save aside, start a fresh world, but carry the inventory and the room's carry keys (no world, player, drops, farm or clock, so the player spawns on the pier)
    this.inv = new Inventory(this.bus, saved ? saved.inv : room.start);
    this.coins = this.coins || new Coins(this); this.day = this.day || new Clock(this); this.rain = this.rain || new Rain(this); this.day.show(room.id === 'home' || room.id === 'skull'); this.net = new Net(this); this.player = new Player(this); this.hud = new Hud(this);
    this.inv.collectCoins = n => { this.coins.add(n, 'dungeon_loot'); return n; };
    this.telemetry = new Telemetry({ profile: store.get('fc-profile', 'child'), room: room.id });
    setCardTracker((type, data) => this.track(type, data));
    boot.progress(.5, 'island'); room.build(this, saved); if (saved) this.farm.load(saved.farm); this.lights?.dispose(); this.lights = new Lights(this, saved?.lights || room.lightFaces || {}); this.world.rebuild(); this.minimap = new Minimap(this); boot.progress(.62, 'hero');
    if (saved && saved.player){ this.player.spawn(saved.player.x, saved.player.z); this.player.hp = saved.player.hp ?? this.player.maxHp; this.player.sp = Math.min(this.player.maxSp, saved.player.sp ?? this.player.maxSp); this.player.face = saved.player.face || 0; this.cam.yaw = this.player.face; }   /* the camera starts behind you, looking where you were facing (it is not saved itself) */
    else { this.player.spawn(...room.spawn); if (room.spawnFace !== undefined) this.player.face = room.spawnFace; }
    if (room.id === 'home' && saved && !saved.cropSeedsGift){
      const { x, y, z } = this.player.body;
      for (const [id, n] of Object.entries(room.newCropSeeds)){
        const left = n - this.inv.add(id, n, true);
        if (left > 0) this.drops.spawn(id, x + .5, y + .3, z, { n: left, pop: false });
      }
      this.saveSoon();
    }
    if (room.id === 'home' && saved && !saved.gotSickle){   /* crop harvest (2026-12-16): every save gets one wood sickle, once; a full bag drops it beside the player */
      const { x, y, z } = this.player.body;
      if (!this.inv.add('sickle', 1, true)) this.drops.spawn('sickle', x, y + .3, z, { n: 1, pop: false });   /* at his feet, not beside: on the narrow pier a side offset rolls it into the sea */
      this.saveSoon();
    }
    this.cardPopup = this.cardPopup || new CardPopup(this);   /* the first-find lift + teaching card (crop harvest 2026-12-16) */
    this.pulls = new Pulls(this); this.pullBar = this.pullBar || new PullBar(this); this.pullBar.close();   /* the giant pull: host-run sessions + this device's bar (crop harvest Task 3) */
    if (!cardsMigrated){ for (const id of this.learnedCrops) if (CROPS[id] && !cards.has('crop_' + id)) cards.own('crop_' + id); this.saveSoon(); }   /* crops learned before the cards existed are owned quietly, no popup; once (the save then carries cardsMigrated) */
    this.downedUI?.dispose();
    this.recovery = new Recovery(this);
    this.downedUI = new DownedUI(this);
    this.recovery.load(saved);
    this.hud.hearts(this.player.hp, this.player.maxHp);
    this.input.locked = () => !!this.player.down;
    const onFoot = (key, fn) => this.input.on(key, arg => { if (this.player.mode === 'walk') fn(arg); });
    onFoot('jump', () => this.talking || this.held() || this.player.jump()); onFoot('use', () => this.talking || this.cardHeld() || this.pullBar.press() || this.player.use()); onFoot('mineDown', () => this.talking || this.cardHeld() || this.recovery.press() || this.pullBar.press() || this.player.mineDown()); onFoot('mineUp', () => this.player.mineUp());
    onFoot('mainDown', () => { if (this.talking || this.cardHeld() || this.recovery.press() || this.pullBar.press()) return; this.hud.mainUses ? this.player.use() : this.player.mineDown(); }); onFoot('mainUp', () => this.player.mineUp());   // the on-screen main button: use what is held, or dig / hit
    onFoot('tap', p => this.cardHeld() || this.player.tap(p.x, p.y)); onFoot('slot', i => this.inv.select(i)); onFoot('view', () => this.cardHeld() || this.toggleView()); onFoot('sit', () => this.cardHeld() || this.player.sit()); onFoot('craft', () => this.cardHeld() || this.hud.craft(!document.getElementById('craftP').classList.contains('on'))); onFoot('bag', () => this.cardHeld() || this.hud.bag(!document.getElementById('bagP').classList.contains('on')));
    this.bus.on('block_place', () => this.saveSoon()); this.bus.on('block_break', () => this.saveSoon()); this.bus.on('inv', () => this.saveSoon());
    const shareBlock = e => { if (!e.remote && this.net.on) this.net.send({ k: 'blk', x: e.x, y: e.y, z: e.z, b: e.b && this.world.get(e.x, e.y, e.z) ? e.b : 0, ...(e.n && { n: e.n }) }); };   /* n: the side a placed light sits on */
    this.bus.on('block_place', shareBlock); this.bus.on('block_break', e => shareBlock({ ...e, b: 0 }));
    addEventListener('pagehide', () => this.save());
    document.addEventListener('combat-back-hit', ({ detail:{ attacker, local } }) => {
      const peer = local ? this.player : this.net.remotes.get(attacker);
      const anim = local ? (this.cam.mode === 'first' ? this.handAnim : this.anim) : peer?.anim;
      const action = local ? peer.action : peer?.act;
      if (action && action !== anim?.trail?.action) return;
      anim?.trail?.impact(true, anim === this.handAnim ? this.cam.vmCam : this.camera);
    });
    addEventListener('pagehide', () => {
      this.anim.disposeSlash();
      this.handAnim?.disposeSlash();
      for (const r of this.net.remotes.values()) r.anim.disposeSlash();
    });
    await this.setAvatar(this.avatarIdx, false);
    // Joining starts after enter(). Wait for the matching island before choosing water or shore.
    if (!/[?&]join=[A-Za-z]{4}(?:&|$)/.test(location.search)) room.afterSpawn?.(this);
    this.track('room_enter', { room: room.id, mode: 'solo' }); this.roomTime = 0; i18n.apply();
    this.frame = this.loop.bind(this); this.frame(); boot.play();
  }
  async setAvatar(i, track = true){
    this.avatarIdx = (i + CHARACTERS.length) % CHARACTERS.length; const def = CHARACTERS[this.avatarIdx];
    const m = await loadCharacter(def, store.get('fc-top', null)); if (!m) return this.setAvatar(i + 1, track); bagLevel(m, store.get('fc-bag-lv', 0));   /* fc-bag-lv: the backpack's material level 0-6 (look only until the bag ladder lands; ?baglv=N to try) · fc-top: the outfit worn (leaf set), set by the dressing room */
    this.player.setModel(m, def); this.cam && this.cam.sleeve(def.sleeve); if (m) wear(m, m.userData.bones, store.get('fc-wear', null)); this.hud.who(); store.set('fc-avatar', def.id); if (track) this.track('avatar_change', { avatar: def.id });
  }
  nextAvatar(){ return this.setAvatar(this.avatarIdx + 1); }
  hitStop(ms){ if (ms > 0) this.stopT = Math.max(this.stopT || 0, Math.min(ms, 200) / 1000); }   // mining juice: the world holds still for a blink so a hit lands with weight (camera shake keeps going)
  pickup(id, n, pos){ this.bus.emit('inv', { id, gained: n, slot: this.inv.slots.findIndex(s => s && s.id === id) }); const now = performance.now(); this.streak = now - (this.streakT || 0) < TUNING.pickup.streakWindow * 1000 ? (this.streak || 0) + 1 : 0; this.streakT = now;
    const step = [0, 2, 4, 7, 9, 12][Math.min(this.streak, 5)];   // up a pentatonic scale, at most one octave (recorded sounds turn squeaky above that)
    this.sound.pickup(id, ITEMS[id], step);   // sounds like the item, a little higher for each pickup in a row
    this.particles.burst(pos, { color: '#fff6c8', shape: 'star', n: 5 + Math.min(this.streak, 6) * 2, speed: 1.8, up: 2.2 });
    this.floaters.add(pos.clone().add(new THREE.Vector3(0, .6, 0)), '+' + n, 'gain');   // loot label (mining juice step 5)
    this.hud.fly(id, pos, this.inv.slots.findIndex(s => s && s.id === id)); this.track('item_pickup', { item: id, n }); }
  toggleView(){ return;   // first-person view is off for now (owner, 2026-11-26)
    const m = this.cam.toggle(); if (m === 'first') this.cam.yaw = this.player.face; this.hud.view(m); this.track('setting_change', { key: 'view', value: m }); }
  saveSoon(){ this.saveT = 1.5; }
  held(){ const R = this.room && this.room.fishing && this.room.fishing.reveal; return !!(R && R.active) || this.cardHeld(); }   /* the catch reveal (final review 2, M4) or the first-find card is on screen: no walking, turning or jumping behind it */
  cardHeld(){ return !!this.cardPopup?.holding(); }   /* the first-find lift or card is up: no walking, swinging or using underneath (crop harvest 2026-12-16) */
  discover(id, opts){ this.cardPopup?.discover(id, opts); }   /* a first find on this device: queue the lift + card (engine/ui/card-popup.js) */
  // crop harvest (2026-12-16): the host resolves every reap (each cell once, produce addressed to `by`); a guest only asks and waits for the host's farm/drop messages
  reap(req){ const n = this.net; if (n.guest){ n.send({ k: 'reap', kind: req.kind, cells: req.cells, ...(req.tree && { tree: req.tree }) }); return 0; } return resolveReap(this, { ...req, by: req.by || n.id }); }
  holding(){ if (this.player.mode === 'boat') return 'hand'; const s = this.inv.slots[this.inv.sel]; return s ? s.id : 'hand'; }
  applySnapshot(m){
    const W = this.world, rle = m.world, size = W.N * W.N * W.H;
    if (m.room !== this.room.id) return false;
    const ready = () => {
      this.recovery.arrive(m); // never collect local-world rows on a visit
      if (!this.player.down && this.player.mode !== 'boat') this.player.spawn(...this.room.spawn);
      this.hud.say(this.t('together_in'), 3000); return true;
    };
    if (!this.room.applySnapshot) return ready();   // rooms that share no world (skull island, dungeon) only need the right room
    if (m.saveVer !== this.room.saveVer || m.N !== W.N || !Array.isArray(rle) || rle.length % 2 || rle.length > 2 * size) return false;
    let total = 0;
    for (let i = 0; i < rle.length; i += 2){ const b = rle[i], n = rle[i + 1];
      if (!Number.isInteger(b) || b < 0 || b >= BLOCKS.length || !Number.isSafeInteger(n) || n <= 0 || (total += n) > size) return false; }
    if (total !== size) return false;
    this.room.applySnapshot(this, m); this.world.dirty = true; return ready();
  }
  save(){
    if (!this.room.persist) return;
    const key = SAVE + this.room.id, learnedCrops = [...this.learnedCrops];
    if (this.guest || this.net.guest){
      if (learnedCrops.length){
        const local = store.get(key) || {};
        const learned = new Set([...(local.learnedCrops || []), ...learnedCrops]);
        if (learned.size !== local.learnedCrops?.length || !local.cardsMigrated) store.set(key, { ...local, learnedCrops: [...learned], cardsMigrated: true });
      }
      return;
    }
    const P = this.player;
    store.set(key, { v: 2, rv: this.room.saveVer || 1, world: this.world.save(), inv: this.inv.save(), drops: this.drops.save(),
      player: { x: P.seatSpot?.standX ?? P.body.x, z: P.body.z, hp: P.hp, sp: Math.min(P.sp, TUNING.player.stamina), face: P.face },
      pouches: this.pouches.save(), bed: P.bed,
      down: P.down && { pos: this.recovery.pos, cause: this.recovery.cause, elapsed: P.down.elapsed, left: P.down.left, hadCompany: P.down.hadCompany },
      farm: this.farm.save(), lights: this.lights.save(), learnedCrops, cardsMigrated: true, ...(this.room.id === 'home' && { cropSeedsGift: true, gotSickle: true }), ...this.room.save(this) });
  }
  loop(){
    if (this.dressing){ this.clock.getDelta(); requestAnimationFrame(() => this.loop()); return; }   /* start screen or dressing room is up: the island holds still and is not drawn */
    let dt = Math.min(this.clock.getDelta(), .05); const t = this.clock.elapsedTime, impactPaused = this.stopT > 0; if (this.stopT > 0){ this.stopT -= dt; dt *= .03; } this.roomTime += dt;   // stopT: a freeze frame when a hit lands (hitStop)
    this.recovery.update(dt);
    this.input.update(); const look = this.input.takeLook(); if (this.talking || this.held()){ this.input.move.x = this.input.move.y = 0; look.dx = look.dy = look.zoom = 0; }
    const FA = this.room && this.room.fishing; if (FA){ FA.stick = FA.state === 'aim' ? { x: this.input.move.x, y: this.input.move.y } : null; if (FA.stick) this.input.move.x = this.input.move.y = 0; }   /* aiming a cast: the stick turns the child, the feet stay put */
    this.player.update(dt, t, impactPaused);   /* a swing that has landed holds its contact pose through the freeze frame */ this.net.update(dt, t); this.drops.update(dt, t); this.mobs.update(dt); this.farm.update(dt, t);
    this.room.update && this.room.update(this, dt, t); this.lights.update(dt); this.npcs.update(dt, t); this.cardPopup?.update(dt); this.pulls?.update(); this.pullBar?.update();
    this.world.rebuild(); this.pieces.update(dt); this.particles.update(dt); this.swordFx.update(dt); this.floaters.update(dt); this.readouts.update(dt); this.nightCue.update(); this.minimap && this.minimap.update(dt);
    this.cam.update(dt, this.player.body, this.player.body.h, look, this.player.down ? TUNING.downed.camPush : 0);
    this.downedUI.update(dt);
    this.npcs.frame(dt); this.hud.headTag(); this.cam.viewModel(this.holding(), Math.max(this.player.swing || 0, this.player.action && ['mine', 'punch', 'slash'].includes(this.player.action.type) ? (Math.sin(t * 14) + 1) / 2 * .5 : 0), t, this.player.speed > 0); this.water.position.y = SEA + Math.sin(t * .9) * .03;
    if (this.cam.mode === 'first' && this.cam.vmItem){
      const hand = this.handAnim ??= new Animator(this.cam.vmScene);
      hand.held[this.cam.vmId] = this.cam.vmItem;
      hand.updateSlash(dt, this.player.action, this.cam.vmId);
    } else this.handAnim?.updateSlash(dt, null, null);
    this.room.boss?.camera?.(this.camera, t);
    this.room.positionChests?.();
    this.day.update(dt); this.rain.update(dt); this.ambience.update(dt); const p = this.player.body, D = this.day.dir; this.day.follow(this.camera, p); this.sun.position.set(p.x + D.x * 27, D.y * 27, p.z + D.z * 27); this.sun.target.position.set(p.x, 0, p.z);
    this.telemetry.tick(dt); if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save();
    if (this.anim.trail?.arc.visible){
      this.camera.updateMatrixWorld();
      this.anim.trail.present(this.camera);
    }
    if (!this.room.shouldRender || this.room.shouldRender()){
      if (this.look.on) this.look.render(t); else this.renderer.render(this.scene, this.camera); this.swordFx.render(this.renderer);
      this.cam.renderHand(this.renderer);
    }
    requestAnimationFrame(this.frame);
  }
}
