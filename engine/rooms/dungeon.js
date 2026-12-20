import { clayKey, DungeonKeyView } from './dungeon/key.js';
import { DungeonKeySpot } from './dungeon/key-spot.js';
import { cue, DungeonAudio } from './dungeon/audio.js';
import { near, leverAngle } from './dungeon/lever.js';
import { DungeonExplore } from './dungeon/explore.js';
import { mountVault } from './dungeon/vault-ui.js';
import { mountSecretChest } from './dungeon/chests.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLOCK } from '../world/voxel.js';
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { ITEMS } from '../items/items.js';
import { HOME_SAVE, foldBag, stageBag } from './dungeon/rewards.js';
import { islandSign } from './home-island.js';
import { leadTravel } from './dungeon/travel.js';
import Balloons, { balloonWords } from './dungeon/balloon.js';
import { DungeonBoss } from './dungeon/boss.js';
import { buildAmbience } from './dungeon/ambience.js';
import { arenaLight, dungeonPalette } from './dungeon/palette.js';
import { DungeonWaves } from './dungeon/waves.js';
import { loadDecor } from './dungeon/decor.js';
import { DungeonBreakables } from './dungeon/breakables.js';
import { mountVoxelStyle } from './dungeon/voxel-style.js';
import { dungeonStyle, SIZE, HEIGHT, FLOOR, ROOF, SPAWN, BOSS, LEVER, KEY, KEY_PLATE, ROOMS, DOORS, contains, doorFootprint, footprint } from './dungeon/layout.js';

const ASSETS = new URL('../../assets/free/dungeon/', import.meta.url);
const mood = dungeonPalette(globalThis.location?.search);
const GOLD = '#FFC94D';
const stone = new THREE.MeshStandardMaterial({ color: mood.wall, roughness: .95 });
const gold = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide });
const light = TUNING.dungeonLight;
const arrowGold = new THREE.MeshStandardMaterial({
  color: GOLD, emissive: light.goldColor, emissiveIntensity: light.goldGlow, side: THREE.DoubleSide, toneMapped: false
});
const edges = [[0, -1, 0], [-1, 0, Math.PI / 2], [0, 1, Math.PI], [1, 0, -Math.PI / 2]];
const nubMaterial = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .65 });

function tintSpikyNubs(mob){
  if (mob?.kind !== 'spiky') return;
  mob.g.traverse(part => {
    if (part.isMesh && /nub$/i.test(part.userData.part || part.name)) part.material = nubMaterial;
  });
}

// Keep the atlas detail while giving architecture its own grey balance.
function gradeStructure(material, clones){
  if (clones.has(material)) return clones.get(material);
  const graded = material.clone();
  graded.color.set(mood.structure);
  graded.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec3 structureTint = diffuseColor.rgb;
        diffuseColor.rgb = vec3(1.0);
      #endif
      #include <map_fragment>
      #ifdef USE_MAP
        float structureLuminance = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = structureTint * structureLuminance;
      #endif
    `);
  };
  clones.set(material, graded);
  return graded;
}

async function loadPieces(style){
  const response = await fetch(new URL('pieces.json', ASSETS));
  if (!response.ok) throw new Error('Dungeon pieces: HTTP ' + response.status);
  const manifest = await response.json(), loader = new GLTFLoader();
  const structuralMaterials = new Map();
  const used = Object.entries(manifest).filter(([id]) => {
    if (id === 'floor') return style !== 'voxel';
    if (id === 'wall' || id === 'pillar' || id === 'gate') return style === 'kit';
    return true;
  });
  const entries = await Promise.all(used.map(async ([id, file]) => {
    const { scene } = await loader.loadAsync(new URL(file, ASSETS).href);
    if (/^(floor|wall|pillar|gate|stairs?|arch)([_.-]|$)/.test(id)) scene.traverse(o => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material)
        ? o.material.map(material => gradeStructure(material, structuralMaterials))
        : gradeStructure(o.material, structuralMaterials);
    });
    return [id, scene];
  }));
  return Object.fromEntries(entries);
}

function mesh(parent, geometry, material, x, y, z){
  const o = new THREE.Mesh(geometry, material);
  o.position.set(x, y, z); parent.add(o); return o;
}

function place(parent, source, x, y, z, yaw = 0, scale = [1, 1, 1]){
  const o = source.clone();
  o.position.set(x, y, z); o.rotation.y = yaw; o.scale.set(...scale);
  parent.add(o); return o;
}

function instances(parent, source, transforms, name){
  source.updateMatrixWorld(true);
  const transform = new THREE.Object3D(), matrix = new THREE.Matrix4();
  source.traverse(o => {
    if (!o.isMesh) return;
    const batch = new THREE.InstancedMesh(o.geometry, o.material, transforms.length);
    batch.name = name;
    transforms.forEach(([x, y, z, yaw, sx, sy, sz], i) => {
      transform.position.set(x, y, z); transform.rotation.y = yaw; transform.scale.set(sx, sy, sz);
      transform.updateMatrix();
      batch.setMatrixAt(i, matrix.multiplyMatrices(transform.matrix, o.matrixWorld));
    });
    parent.add(batch);
  });
}

function shell(world, walk, style){
  const walls = [], floors = [];
  // World.cells is the live dungeon block grid for rendering and collision.
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++){
    world.set(x, 0, z, BLOCK.bedrock);
    world.set(x, ROOF, z, BLOCK.bedrock);
    const inside = walk(x, z);
    if (inside){
      world.set(x, FLOOR - 1, z, BLOCK.bedrock);
      if (style !== 'voxel')
        floors.push([world.wx(x), FLOOR, world.wx(z), ((x + z) % 4) * Math.PI / 2, .5, .45, .5]);
      if (style === 'kit'){
        for (const [dx, dz, yaw] of edges) if (!walk(x + dx, z + dz))
          walls.push([world.wx(x) + dx * .61, FLOOR, world.wx(z) + dz * .61, yaw, .255, (ROOF - FLOOR) / 4, .22]);
      }
    } else if (x === 0 || z === 0 || x === SIZE - 1 || z === SIZE - 1 ||
      edges.some(([dx, dz]) => walk(x + dx, z + dz))){
      for (let y = 1; y < ROOF; y++) world.set(x, y, z, BLOCK.bedrock);
    }
  }
  // Spawn, respawn and character shadows need the highest surface below the ceiling.
  world.top = (x, z) => {
    for (let y = ROOF - 1; y >= 0; y--) if (world.solid(x, y, z)) return y + 1;
    return 0;
  };
  for (const batch of Object.values(world.meshes)) batch.visible = false;
  world.core.visible = false;
  return { walls, floors };
}

function arrow(parent, x, z, to){
  const s = new THREE.Shape();
  s.moveTo(0, -.28); s.lineTo(.27, -.09); s.lineTo(0, .42); s.lineTo(-.27, -.09);
  s.closePath();
  const geometry = new THREE.ShapeGeometry(s);
  geometry.rotateX(Math.PI / 2); // shape +Y becomes world +Z
  const o = mesh(parent, geometry, arrowGold, x, FLOOR + .07, z);
  o.rotation.y = Math.atan2(to.x - x, to.z - z);
  o.userData.target = { x: to.x, z: to.z };
  return o;
}

function decorate(room, pieces, surfaces, style){
  const { group, game } = room, w = v => game.world.wx(v);
  if (style !== 'voxel') instances(group, pieces.floor, surfaces.floors, 'Dungeon tiled floor');
  if (style === 'kit') instances(group, pieces.wall, surfaces.walls, 'Dungeon KayKit walls');
  if (style === 'kit') for (const [x, z] of [[16, 12], [24, 12], [17, 23], [23, 23], [16, 32], [24, 32]]){
    place(group, pieces.pillar, w(x), FLOOR, w(z), 0, [.62, 1.1, .62]);
  }
  for (const [x, z] of [[17, 23], [23, 23], [17, 32], [23, 32]])
    place(group, pieces.banner, w(x), FLOOR + 1.35, w(z), Math.PI, [.75, .75, .75]);
  if (style === 'kit') for (const door of Object.values(room.doors)){
    if (!door.open) place(door.model, pieces.gate, 0, 0, 0, 0, [.75, 1, 1]);
  }
  place(group, pieces.chest, w(30), FLOOR, w(19), -Math.PI / 2);
}

function brazier(group, x, z){
  mesh(group, new THREE.CylinderGeometry(.23, .34, 1, 8), stone, x, FLOOR + .5, z);
  return mesh(group, new THREE.CylinderGeometry(.38, .22, .22, 8), stone, x, FLOOR + 1, z);
}

function arena(group, x, z){
  const ink = new THREE.MeshStandardMaterial({ color: arenaLight.rune, emissive: light.runeColor, emissiveIntensity: light.runeGlow, transparent: true, opacity: .85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const r = TUNING.bossFx.runeRadius;
  mesh(group, new THREE.RingGeometry(r - TUNING.bossFx.runeWidth, r, 48), ink, x, FLOOR + .04, z).rotation.x = -Math.PI / 2;
  const markRadius = r - TUNING.bossFx.runeWidth / 2;
  for (let i = 0; i < 12; i++){
    const a = i * Math.PI / 6, mark = mesh(group, new THREE.PlaneGeometry(.13, .2), ink,
      x + markRadius * Math.sin(a), FLOOR + .041, z + markRadius * Math.cos(a));
    mark.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 4);
  }
  const glow = mesh(group, new THREE.ConeGeometry(2.1, ROOF - FLOOR, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: arenaLight.shaft, transparent: true, opacity: .085,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    x, (ROOF + FLOOR) / 2, z);
  glow.name = 'Bone Bud light shaft';
  // the flat additive cone read as a grey triangle of fog (owner 2026-12-16): hidden unless TUNING.bossFx.lightShaft
  glow.visible = !!TUNING.bossFx.lightShaft;
  return [ink];
}

const point = (world, [x, z]) => ({ x: world.wx(x), z: world.wx(z) });

export default {
  id: 'dungeon', persist: false, size: SIZE, height: HEIGHT,
  rules: { build: false, harvest: false, damage: true, balloon: true },
  words: {
    th: { ...balloonWords.th, bossSubtitle: 'เจ้ากระดูกขี้โม้', dunGoal: 'ปราบมอนสเตอร์เพื่อเปิดประตู', dunFight: 'ปราบมอนสเตอร์ก่อน', dunLever: 'ดึงคันโยก', dunPlate: 'เหยียบแผ่นหินเพื่อปลุกกุญแจ', dunGrab: 'เดินไปเก็บกุญแจ', dunKey: 'ได้กุญแจแล้ว', dunLocked: 'ประตูล็อกอยู่' },
    en: { ...balloonWords.en, bossSubtitle: 'the bragging bone', dunGoal: 'Defeat monsters to open the door', dunFight: 'Defeat the monsters first', dunLever: 'Pull the lever', dunPlate: 'Step on the stone plate to wake the key', dunGrab: 'Walk over to grab the key', dunKey: 'Key acquired', dunLocked: 'Door is locked' }
  },
  get start(){
    const savedItems = store.get(HOME_SAVE)?.inv;
    const swords = Array.isArray(savedItems) ?
      savedItems.filter(slot => slot?.n > 0 && ITEMS[slot.id]?.kind === 'sword') : [];
    // Inventory copies the slots. Only chest rewards are staged for the trip home.
    return swords.length ? swords : { sword: 1 };
  },
  spawn: [0, 0], spawnFace: 0,
  build(game){
    this.game = game;
    this.breakables = new DungeonBreakables(this);
    this.audio = new DungeonAudio(this);
    game.sound.dungeon = true;
    this.bossFightSound = 'wait';
    this.runeParty = new Set();
    addEventListener('pagehide', () => this.audio.stop());
    /* rope, gel and seeds picked up here are staged for home a moment after each change and on the way out (rewards.js stageBag) */
    { const home = store.get(HOME_SAVE); if (foldBag(home)) store.set(HOME_SAVE, home); }
    game.bus.on('inv', () => { clearTimeout(this.bagT); this.bagT = setTimeout(() => stageBag(game.inv), 1000); });
    addEventListener('pagehide', () => stageBag(game.inv));
    Balloons.init(game);
    const W = game.world, at = cell => point(W, cell);
    const spawn = at(SPAWN); this.spawn = [spawn.x, spawn.z];
    this.rooms = ROOMS.map(r => ({ ...r, box: [...r.box], cleared: r.id === 'mouth' }));
    this.key = { ...at(KEY), carrier: null };
    this.lever = { ...at(LEVER), on: false };
    this.bigDoor = { open: false };
    this.boss = null; this.fight = 'wait';
    this.quizCoins = 0;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.heroFill = new THREE.PointLight(light.torchColor, light.heroFill, light.heroFillDistance, light.torchDecay);
    this.heroFill.name = 'Dungeon hero fill';
    this.group.add(this.heroFill);
    this.exitPoint = at([SPAWN[0], ROOMS[0].box[1] + 1]);
    mountVault();
    this.arrival = spawn; this.currentRoom = 'mouth'; this.prompt = '';
    this.mapFloor = footprint();
    const style = dungeonStyle(globalThis.location?.search);
    const surfaces = shell(W, this.mapFloor, style);
    mesh(this.group, new THREE.PlaneGeometry(SIZE, SIZE), stone, 0, ROOF, 0).rotation.x = Math.PI / 2;

    const tuning = TUNING.dungeonRoom;
    arrowGold.emissiveIntensity = light.goldGlow;
    game.sun.visible = false;
    game.hemi.color.set(light.hemiSky); game.hemi.groundColor.set(light.hemiGround);
    game.hemi.intensity = tuning.fillLight * light.hemiScale;
    game.scene.traverse(source => {
      if (source.isAmbientLight) source.intensity *= light.ambientScale;
    });
    game.scene.background.set(mood.background); game.scene.fog.color.set(light.fogColor);
    game.scene.fog.near = tuning.loadingFogNear; game.scene.fog.far = tuning.loadingFogFar;
    game.water.visible = false;
    Object.assign(game.cam, { yaw: 0, pitch: .39, dist: 7, cur: 7 });

    this.doors = Object.fromEntries(DOORS.map(def => {
      const door = { ...def, ...at(def.at), open: !!def.open, cells: [], model: new THREE.Group() };
      for (const [x, z] of doorFootprint(def)) for (let y = FLOOR; y < ROOF; y++){
        if (y < FLOOR + 4) door.cells.push([x, y, z]);
        else W.set(x, y, z, BLOCK.bedrock);
      }
      if (!door.open) for (const c of door.cells) W.set(...c, BLOCK.bedrock);
      door.model.position.set(door.x, FLOOR, door.z);
      door.model.rotation.y = def.axis === 'x' ? Math.PI / 2 : 0;
      door.model.visible = !door.open;
      this.group.add(door.model);
      return [def.id, door];
    }));
    if (style !== 'kit') mountVoxelStyle(W, this.mapFloor, style);

    this.arrows = [[19, 10, at([20, 13])], [20, 18, this.doors.m1], [17, 18, this.doors.m1],
      [12, 18, at([6, 18])], [6, 18, at([6, 25])], [6, 23, at([6, 25])],
      [6, 28, this.doors.m2], [10, 28, this.doors.m2], [14, 28, this.lever],
      [20, 28, this.lever], [23, 29, at(KEY_PLATE)], [20, 31, this.doors.bigDoor]].map(([x, z, to]) =>
      arrow(this.group, W.wx(x), W.wx(z), to));
    [this.leverArrow, this.keyArrow, this.bossArrow] = this.arrows.slice(-3);
    this.keyArrow.visible = this.bossArrow.visible = false;
    this.waves = new DungeonWaves(this, tintSpikyNubs);
    this.critters = this.waves.critters;

    this.keySpot = new DungeonKeySpot(this);
    this.keyView = new DungeonKeyView(this);
    this.keyModel = this.keyView.model;
    const base = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .65 });
    mesh(this.group, new THREE.BoxGeometry(.72, .46, .64), base, this.lever.x, FLOOR + .23, this.lever.z);
    this.handle = new THREE.Group(); this.handle.position.set(this.lever.x, FLOOR + .4, this.lever.z);
    this.handle.rotation.z = leverAngle(0, TUNING.dungeonKeySpot.leverSwingSec); this.group.add(this.handle);
    mesh(this.handle, new THREE.CylinderGeometry(.04, .055, .55, 8), stone, 0, .22, 0);
    mesh(this.handle, new THREE.SphereGeometry(.11, 10, 8), gold, 0, .51, 0);
    this.makeLeverGuides();
    const fires = [[17, 10], [23, 15], [17, 21], [23, 31]];
    const braziers = fires.map(([x, z]) => brazier(this.group, W.wx(x), W.wx(z)));
    const gate = this.doors.bigDoor;
    this.fightingSign = islandSign(['ครอบครัวกำลังสู้บอส', 'Your family is fighting the boss'], 3.1, .72, .7);
    this.fightingSign.position.set(gate.x, FLOOR, gate.z - 1);
    this.fightingSign.rotation.y = Math.PI;
    this.fightingSign.visible = false;
    this.group.add(this.fightingSign);
    this.exit = document.createElement('button');
    this.exit.className = 'hud boss-exit';   /* was .wide (width:100%): the fixed button filled the screen (owner 2026-12-17); now the dlg-kit pill, css/npc.css */
    this.exit.type = 'button';
    this.exit.hidden = true;
    this.exit.textContent = 'กลับเกาะกระดูก / Back to Skull Island';
    Object.assign(this.exit.style, { position: 'fixed', left: '50%', bottom: '22%', transform: 'translateX(-50%)' });
    this.exit.onclick = () => {
      if (game.player.balloon || !this.canExit(game.player.body)) return;
      if (game.net.guest) game.net.send({ k: 'dexit' });
      else leadTravel(game, 'skull');   /* the dungeon lies under the skull island (owner 2026-12-05) */
    };
    document.body.append(this.exit);
    this.explore = new DungeonExplore(this);
    this.netState = {};
    this.boss = new DungeonBoss(this, arena(this.group, W.wx(BOSS[0]), W.wx(BOSS[1])));
    if (window.__g === game && new URLSearchParams(location.search).has("bossTest"))
      import("../../tests/boss-counter-debug.js").then(module => module.installCounterDebug(game));
    this.ready = Promise.all([loadPieces(style), this.boss.ready]).then(([pieces]) => {
      this.ambience = buildAmbience(this, pieces.torch, braziers, mood);
      decorate(this, pieces, surfaces, style);
      mountSecretChest(this);
      this.explore.mount();
      loadDecor(this, pieces, mood.wall);
      this.keySpot.mount(pieces, mood.wall);
      this.breakables.mount(pieces, mood.wall);
    });
  },
  makeLeverGuides(){
    const symbol = (x, z, y, yaw) => {
      const tag = clayKey(gold, gold);
      tag.position.set(x, y, z);
      tag.rotation.y = yaw;
      tag.scale.setScalar(.8);
      this.group.add(tag);
    };
    symbol(this.lever.x, this.lever.z - .33, FLOOR + .25, Math.PI);
    symbol(this.doors.key.x - .52, this.doors.key.z, FLOOR + 1.55, -Math.PI / 2);
  },
  positionChests(){ this.game.camera.updateMatrixWorld(); this.explore.position(); },
  canExit(p){
    return !!p && (this.fight === 'won' ? this.rewardClosed : near(p, this.exitPoint, TUNING.dungeonRoom.reach));
  },
  receiveBalloon(remote, on, x, z, closed){ Balloons.receive(remote, on, x, z, this.game, closed); },
  resetBalloon(x, z){ Balloons.resetLocal(this.game, x === undefined ? undefined : { x, z }); },
  receiveKey(carrier, x, z, revealElapsed){
    const previous = this.key.carrier;
    const wasReady = this.keySpot.state.ready;
    this.keySpot.receive(revealElapsed);
    if (!wasReady && this.keySpot.state.ready) this.keyView.update(0, this.keyView.time);
    if (carrier !== null && carrier !== previous) cue(this.game, 'key');
    Object.assign(this.key, { carrier, x, z });
    this.keyView.change(previous);
    this.keyArrow.visible = carrier === null && this.lever.on;
    this.bossArrow.visible = carrier !== null;
    if (carrier !== null) this.roomById('key').cleared = true;
  },
  dropKey(remote){
    if (!remote || remote.id !== this.key.carrier) return;
    const { x, z } = remote.balloonPos || remote.s || remote.pos;
    this.receiveKey(null, x, z);
  },
  pullLever(){
    if (this.lever.on) return;
    cue(this.game, 'lever');
    this.lever.on = true;
    this.lever.elapsed = 0;
    this.leverArrow.visible = false;
    this.keyArrow.visible = this.key.carrier === null;
    this.roomById('lever').cleared = true;
    this.open('key');
  },
  receiveDoor(id){
    if (id === 'm1' || id === 'm2'){
      this.roomById(id).cleared = true;
      this.open(id);
    }
    if (id === 'key') this.pullLever();
    // Boss poses also carry the gate's current state, including when it closes.
    if (id === 'bigDoor' && (this.fight === 'wait' || this.fight === 'ring')) this.open(id);
  },
  keySnapshot(){
    const { carrier: c, x, z } = this.key;
    return { c, x, z, reveal: this.keySpot.state.elapsed, door: this.doors.key.open };
  },
  syncParty(game, dt){
    const { net, player } = game, last = this.netState;
    if (!net.on) return;
    const peers = [...net.remotes.keys()].join(',');
    const changed = peers !== last.peers;
    last.peers = peers;
    const on = !!player.balloon;
    const closed = !!player.rescueClosed;
    if (on !== last.balloon || closed !== last.rescueClosed || changed){
      last.rescueClosed = closed;
      last.balloon = on;
      net.send({ k: 'ball', id: net.id, on, closed, x: player.body.x, z: player.body.z });
    }
    if (!net.host) return;
    if (changed) this.explore.publish();
    if ((last.bossIn = (last.bossIn ?? 0) - dt) <= 0){
      last.bossIn = .1;
      net.send(this.boss.pose());
    }
    if (!net.remotes.has(this.key.carrier) && this.key.carrier !== net.id && this.key.carrier !== null){
      this.receiveKey(null, last.carrierPos?.x ?? this.key.x, last.carrierPos?.z ?? this.key.z);
    }
    const carrier = net.remotes.get(this.key.carrier);
    if (carrier) last.carrierPos = carrier.balloonPos || carrier.s || carrier.pos;
    const { c, x, z, reveal } = this.keySnapshot();
    const spot = this.keySpot.state;
    const phase = spot.ready ? 'arrived' : spot.elapsed === null ? 'sealed' : 'opening';
    const key = JSON.stringify([c, x, z, phase]);
    if (changed || key !== last.key){
      last.key = key;
      net.send({ k: 'key', c, x, z, reveal });
    }
    for (const id of ['m1', 'm2', 'key', 'bigDoor']){
      const open = this.doors[id].open;
      if (open && (changed || !last[id])) net.send({ k: 'door', id });
      last[id] = open;
    }
  },
  open(id){
    const door = this.doors[id];
    if (!door || door.open) return;
    for (const c of door.cells) this.game.world.set(...c, 0);
    door.open = true; door.model.visible = false;
    cue(this.game, id === 'key' ? 'keyDoor' : id === 'bigDoor' ? 'bigDoor' : 'clear');
    if (id === 'bigDoor') this.bigDoor.open = true;
    if (this.game.minimap) this.game.minimap.dirty = true;
  },
  heroFillPoint(out){
    const eye = this.game.player.eye(), cam = this.game.camera.position;
    out.copy(cam).sub(eye).setY(0);
    const d = out.length();
    return out.multiplyScalar(d ? TUNING.dungeonLight.heroFillToCamera / d : 0).add(eye);
  },
  give(id){
    if (this.game.net.guest || !this.doors.key.open || !this.keySpot.state.ready || this.key.carrier !== null) return false;
    this.receiveKey(id, this.key.x, this.key.z);
    return true;
  },
  roomById(id){ return this.rooms.find(room => room.id === id); },
  lastDoor(playerPos){
    const [x, , z] = this.game.world.cellOf(playerPos.x, FLOOR, playerPos.z);
    const room = this.rooms.find(r => contains(r, x, z));
    if (room && room.id !== this.currentRoom){
      const door = Object.values(this.doors).find(d =>
        d.open && d.joins.includes(room.id) && d.joins.includes(this.currentRoom));
      if (door) this.arrival = { x: door.x, z: door.z };
      if (room.id === 'm2' && this.currentRoom === 'm1') this.arrival = point(this.game.world, [6, 25]);
      this.currentRoom = room.id;
      if (this.waves.rooms[room.id] && !room.cleared) cue(this.game, 'fightRoom');
    }
    return { ...this.arrival };
  },
  showPrompt(game, p){
    this.lastDoor(p);
    let prompt = '';
    const fightRoom = this.waves.rooms[this.currentRoom];
    const fighting = fightRoom && !this.roomById(this.currentRoom).cleared;
    this.journal.update(fighting);
    const reach = TUNING.dungeonRoom.reach;
    if (this.explore.allowedLever(p)) prompt = 'dunLever';
    if (this.fight === 'wait' && !this.bigDoor.open && near(p, this.doors.bigDoor, reach))
      prompt = 'dunLocked';
    if (prompt === 'dunLocked' && prompt !== this.prompt) cue(game, 'locked');
    this.prompt = prompt;
  },
  balloon: Balloons.down,
  allBalloons(){ return Balloons.allDown(this.game); },
  update(game, dt, t){
    this.breakables.update(game.player.body, dt);
    this.ambience?.update(dt, t);
    if (this.lever.on){
      this.lever.elapsed += dt;
      this.handle.rotation.z = leverAngle(this.lever.elapsed, TUNING.dungeonKeySpot.leverSwingSec);
    }
    this.keySpot.update(dt);
    this.keyView.update(dt, t);
    this.waves.showCues();
    if (!this.boss?.talk?.paused) Balloons.update(game, dt);
    this.boss?.update?.(dt, t);
    this.audio.update(dt);
    if (this.fight !== this.bossFightSound){
      const id = { ring: 'ring', intro: 'intro' }[this.fight];
      if (id) cue(game, id);
      if (this.fight === 'wait') this.runeParty.clear();
      this.bossFightSound = this.fight;
    }
    if (this.fight === 'ring' || this.fight === 'intro'){
      for (const p of this.boss.party()){
        if (p.balloon || Math.hypot(p.x - this.boss.center.x, p.z - this.boss.center.z) > TUNING.bossFx.runeRadius ||
            this.runeParty.has(p.id)) continue;
        this.runeParty.add(p.id);
        cue(game, 'ready');
      }
    }
    const inArena = this.boss?.inRoom?.(game.player.body);
    game.hemi.intensity = (TUNING.dungeonRoom.fillLight + (inArena ? TUNING.bossFx.arenaFill : 0)) * light.hemiScale;
    const p = game.player.body;
    this.heroFillPoint(this.heroFill.position);   // a little toward the camera, so it lights the face side and not the top of the hair
    this.exit.hidden = game.player.balloon || !this.canExit(p);
    /* the gold rune ring only marks "stand here to start"; during the fight it just sat there (owner 2026-12-17): hidden unless TUNING.bossFx.runeInFight. fight is synced, so host and guests agree */
    const runeShown = !['intro', 'on'].includes(this.fight) || !!TUNING.bossFx.runeInFight;
    for (const material of this.boss?.runeMaterials ?? []) material.visible = runeShown;
    this.fightingSign.visible = game.net.guest && this.fight === 'on' && !this.bigDoor.open && !inArena;
    this.explore.update();
    this.syncParty(game, dt);
    // Dungeon music: the cave song while exploring, the boss song from the intro until the fight ends (every device, host or guest).
    game.music?.theme(['intro', 'on'].includes(this.fight) ? 'bossfight' : 'cave');
    game.music?.setDuck(this.fight === 'on' &&
      ['telegraph', 'boneReturn'].includes(this.boss?.brain?.state) ? TUNING.dungeonFx.warningMusic : 1);
    if (game.net.guest){
      if (!game.player.balloon) this.showPrompt(game, p);
      return;
    }
    const id = game.net.on ? game.net.id : 'me';
    const party = [...game.net.remotes.values()].filter(r => r.s && !r.balloon).map(r => [r.id, r.s]);
    if (!game.player.balloon) party.unshift([id, p]);
    for (const [playerId, location] of party){
      if (near(location, this.lever, TUNING.dungeonRoom.reach)) this.pullLever();
      if (Math.abs(location.y - FLOOR) < TUNING.dungeonKeySpot.plateFootHeight &&
          near(location, this.keySpot.plate, TUNING.dungeonKeySpot.plateReach)) this.keySpot.press();
      if (near(location, this.key, TUNING.dungeonRoom.reach)) this.give(playerId);
      if (this.fight === 'wait' && this.key.carrier === playerId && near(location, this.doors.bigDoor, TUNING.dungeonRoom.reach))
        this.open('bigDoor');
    }
    if (!game.player.balloon) this.showPrompt(game, p);
  },
  save(){ return {}; }
};
