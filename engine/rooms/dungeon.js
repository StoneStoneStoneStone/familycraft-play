import { mountSecretChest, positionChests } from './dungeon/chests.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLOCK } from '../world/voxel.js';
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { ITEMS } from '../items/items.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { islandSign } from './home-island.js';
import { leadTravel } from './dungeon/travel.js';
import Balloons, { balloonWords } from './dungeon/balloon.js';
import { DungeonBoss } from './dungeon/boss.js';
import { buildAmbience } from './dungeon/ambience.js';
import { loadDecor } from './dungeon/decor.js';
import { SIZE, HEIGHT, FLOOR, ROOF, SPAWN, BOSS, LEVER, KEY, ROOMS, DOORS, contains, doorFootprint, footprint } from './dungeon/layout.js';

const ASSETS = new URL('../../assets/free/dungeon/', import.meta.url);
const STONE = '#2B3A55', BLUE = '#5FB8FF', GOLD = '#FFC94D';
const stone = new THREE.MeshStandardMaterial({ color: STONE, roughness: .95 });
const gold = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide });
const arrowGold = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide, toneMapped: false });
const edges = [[0, -1, 0], [-1, 0, Math.PI / 2], [0, 1, Math.PI], [1, 0, -Math.PI / 2]];
const kinds = ['jelly', 'beetle', 'spiky'];
const nubMaterial = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .65 });

function tintSpikyNubs(mob){
  if (mob?.kind !== 'spiky') return;
  mob.g.traverse(part => {
    if (part.isMesh && /nub$/i.test(part.userData.part || part.name)) part.material = nubMaterial;
  });
}

async function loadPieces(){
  const response = await fetch(new URL('pieces.json', ASSETS));
  if (!response.ok) throw new Error('Dungeon pieces: HTTP ' + response.status);
  const manifest = await response.json(), loader = new GLTFLoader();
  const entries = await Promise.all(Object.entries(manifest).map(async ([id, file]) => {
    const { scene } = await loader.loadAsync(new URL(file, ASSETS).href);
    if (id === 'floor' || id === 'wall') scene.traverse(o => {
      if (o.isMesh){
        o.material = o.material.clone();
        o.material.color.set('#7799d4');
      }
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

function instances(parent, source, transforms){
  source.updateMatrixWorld(true);
  const transform = new THREE.Object3D(), matrix = new THREE.Matrix4();
  source.traverse(o => {
    if (!o.isMesh) return;
    const batch = new THREE.InstancedMesh(o.geometry, o.material, transforms.length);
    transforms.forEach(([x, y, z, yaw, sx, sy, sz], i) => {
      transform.position.set(x, y, z); transform.rotation.y = yaw; transform.scale.set(sx, sy, sz);
      transform.updateMatrix();
      batch.setMatrixAt(i, matrix.multiplyMatrices(transform.matrix, o.matrixWorld));
    });
    parent.add(batch);
  });
}

function shell(world){
  const walk = footprint(), walls = [], floors = [];
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++){
    world.set(x, 0, z, BLOCK.bedrock);
    world.set(x, ROOF, z, BLOCK.bedrock);
    const inside = walk(x, z);
    if (inside){
      world.set(x, FLOOR - 1, z, BLOCK.bedrock);
      floors.push([world.wx(x), FLOOR, world.wx(z), ((x + z) % 4) * Math.PI / 2, .5, .45, .5]);
      for (const [dx, dz, yaw] of edges) if (!walk(x + dx, z + dz))
        walls.push([world.wx(x) + dx * .61, FLOOR, world.wx(z) + dz * .61, yaw, .255, (ROOF - FLOOR) / 4, .22]);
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

function decorate(room, pieces, surfaces){
  const { group, game } = room, w = v => game.world.wx(v);
  instances(group, pieces.floor, surfaces.floors);
  instances(group, pieces.wall, surfaces.walls);
  for (const [x, z] of [[16, 12], [24, 12], [17, 23], [23, 23], [16, 32], [24, 32]]){
    place(group, pieces.pillar, w(x), FLOOR, w(z), 0, [.62, 1.1, .62]);
  }
  for (const [x, z] of [[17, 23], [23, 23], [17, 32], [23, 32]])
    place(group, pieces.banner, w(x), FLOOR + 1.35, w(z), Math.PI, [.75, .75, .75]);
  for (const door of Object.values(room.doors)){
    if (!door.open) place(door.model, pieces.gate, 0, 0, 0, 0, [.75, 1, 1]);
  }
  place(group, pieces.chest, w(30), FLOOR, w(19), -Math.PI / 2);
  place(room.keyModel, pieces.key, -.2, 0, 0, 0, [1.4, 1.4, 1.4]);
}

function brazier(group, x, z){
  mesh(group, new THREE.CylinderGeometry(.23, .34, 1, 8), stone, x, FLOOR + .5, z);
  return mesh(group, new THREE.CylinderGeometry(.38, .22, .22, 8), stone, x, FLOOR + 1, z);
}

function arena(group, x, z){
  const ink = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: .85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const r = TUNING.bossFx.runeRadius;
  mesh(group, new THREE.RingGeometry(r - TUNING.bossFx.runeWidth, r, 48), ink, x, FLOOR + .04, z).rotation.x = -Math.PI / 2;
  const markRadius = r - TUNING.bossFx.runeWidth / 2;
  for (let i = 0; i < 12; i++){
    const a = i * Math.PI / 6, mark = mesh(group, new THREE.PlaneGeometry(.13, .2), ink,
      x + markRadius * Math.sin(a), FLOOR + .041, z + markRadius * Math.cos(a));
    mark.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 4);
  }
  const glow = mesh(group, new THREE.ConeGeometry(2.1, ROOF - FLOOR, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: .085,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    x, (ROOF + FLOOR) / 2, z);
  glow.name = 'Bone Bud light shaft';
  return [ink];
}

const point = (world, [x, z]) => ({ x: world.wx(x), z: world.wx(z) });
const near = (p, q, radius) => Math.abs(p.y - FLOOR) < 1.5 && Math.hypot(p.x - q.x, p.z - q.z) < radius;

export default {
  id: 'dungeon', persist: false, size: SIZE, height: HEIGHT,
  rules: { build: false, harvest: false, damage: true, balloon: true },
  words: {
    th: { ...balloonWords.th, bossSubtitle: 'เจ้ากระดูกขี้โม้', dunFight: 'ปราบมอนสเตอร์เพื่อเปิดประตู', dunLever: 'ดึงคันโยก', dunKey: 'ได้กุญแจ!', dunLocked: 'ประตูล็อก ต้องใช้กุญแจ' },
    en: { ...balloonWords.en, bossSubtitle: 'the bragging bone', dunFight: 'Defeat the critters to open the door', dunLever: 'Pull the lever', dunKey: 'Got the key!', dunLocked: 'Locked: find the key' }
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
    Balloons.init(game);
    const W = game.world, at = cell => point(W, cell);
    const spawn = at(SPAWN); this.spawn = [spawn.x, spawn.z];
    this.rooms = ROOMS.map(r => ({ ...r, box: [...r.box], cleared: r.id === 'mouth' }));
    this.key = { ...at(KEY), carrier: null };
    this.lever = { ...at(LEVER), on: false };
    this.bigDoor = { open: false };
    this.boss = null; this.fight = 'wait';
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.exitPoint = at([SPAWN[0], ROOMS[0].box[1] + 1]);
    this.arrival = spawn; this.currentRoom = 'mouth'; this.prompt = '';
    const surfaces = shell(W);
    mesh(this.group, new THREE.PlaneGeometry(SIZE, SIZE), stone, 0, ROOF, 0).rotation.x = Math.PI / 2;

    const tuning = TUNING.dungeonRoom;
    game.sun.visible = false;
    game.hemi.color.set('#a7c6ff'); game.hemi.groundColor.set(STONE);
    game.hemi.intensity = tuning.fillLight;
    game.scene.background.set('#141e31'); game.scene.fog.color.copy(game.scene.background);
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

    this.arrows = [[19, 10, this.doors.m1], [20, 15, this.doors.m1], [20, 21, this.doors.m1],
      [20, 26, this.lever], [23, 29, this.doors.key], [20, 31, this.doors.bigDoor]].map(([x, z, to]) =>
      arrow(this.group, W.wx(x), W.wx(z), to));
    const [, , , leverArrow, keyArrow, bossArrow] = this.arrows;
    keyArrow.visible = bossArrow.visible = false;
    this.leverArrow = leverArrow; this.keyArrow = keyArrow; this.bossArrow = bossArrow;
    this.critters = [];
    const spots = [[18, 17], [22, 19], [20, 21], [18, 20], [22, 17]];
    for (let i = 0; i < Math.max(0, Math.round(TUNING.dungeon.critters)); i++)
      this.critters.push(game.mobs.add(...spots[i % spots.length], { kind: kinds[i % kinds.length], respawn: 1e9, roam: 3 }));

    this.critters.forEach(tintSpikyNubs);

    this.keyModel = new THREE.Group(); this.keyModel.position.set(this.key.x, FLOOR + 1, this.key.z);
    this.group.add(this.keyModel);
    mesh(this.group, new THREE.CylinderGeometry(.37, .48, .73, 8), stone, this.key.x, FLOOR + .365, this.key.z);
    const base = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .65 });
    mesh(this.group, new THREE.BoxGeometry(.72, .46, .64), base, this.lever.x, FLOOR + .23, this.lever.z);
    this.handle = new THREE.Group(); this.handle.position.set(this.lever.x, FLOOR + .4, this.lever.z);
    this.handle.rotation.z = .55; this.group.add(this.handle);
    mesh(this.handle, new THREE.CylinderGeometry(.04, .055, .55, 8), stone, 0, .22, 0);
    mesh(this.handle, new THREE.SphereGeometry(.11, 10, 8), gold, 0, .51, 0);
    const fires = [[17, 10], [23, 15], [17, 21], [23, 31]];
    const blueFixtures = fires.map(([x, z]) => brazier(this.group, W.wx(x), W.wx(z)));
    const gate = this.doors.bigDoor;
    this.fightingSign = islandSign(['ครอบครัวกำลังสู้บอส', 'Your family is fighting the boss'], 3.1, .72, .7);
    this.fightingSign.position.set(gate.x, FLOOR, gate.z - 1);
    this.fightingSign.rotation.y = Math.PI;
    this.fightingSign.visible = false;
    this.group.add(this.fightingSign);
    this.exit = document.createElement('button');
    this.exit.className = 'hud clay wide';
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
    this.netState = {};
    this.boss = new DungeonBoss(this, arena(this.group, W.wx(BOSS[0]), W.wx(BOSS[1])));
    this.ready = Promise.all([loadPieces(), this.boss.ready]).then(([pieces]) => {
      this.ambience = buildAmbience(this, pieces.torch, blueFixtures);
      decorate(this, pieces, surfaces);
      mountSecretChest(this);
      loadDecor(this, pieces);
    });
  },
  positionChests(){ positionChests(this); },
  canExit(p){
    return !!p && (this.fight === 'won' ? this.rewardClosed : near(p, this.exitPoint, TUNING.dungeonRoom.reach));
  },
  receiveBalloon(remote, on, x, z){ Balloons.receive(remote, on, x, z); },
  resetBalloon(x, z){ Balloons.resetLocal(this.game, x === undefined ? undefined : { x, z }); },
  receiveKey(carrier, x, z){
    if (carrier === this.game.net.id && carrier !== this.key.carrier)
      this.game.hud.say(this.game.t('dunKey'), 2000);
    Object.assign(this.key, { carrier, x, z });
    this.keyModel.position.set(x, FLOOR + 1, z);
    this.keyModel.visible = carrier === null;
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
    this.lever.on = true;
    this.handle.rotation.z *= -1;
    this.leverArrow.visible = false;
    this.keyArrow.visible = this.key.carrier === null;
    this.roomById('lever').cleared = true;
    this.open('key');
  },
  receiveDoor(id){
    if (id === 'm1'){
      this.roomById('m1').cleared = true;
      this.open(id);
    }
    if (id === 'key') this.pullLever();
    // Boss poses also carry the gate's current state, including when it closes.
    if (id === 'bigDoor' && (this.fight === 'wait' || this.fight === 'ring')) this.open(id);
  },
  syncParty(game, dt){
    const { net, player } = game, last = this.netState;
    if (!net.on) return;
    const peers = [...net.remotes.keys()].join(',');
    const changed = peers !== last.peers;
    last.peers = peers;
    const on = !!player.balloon;
    if (on !== last.balloon || changed){
      last.balloon = on;
      net.send({ k: 'ball', id: net.id, on, x: player.body.x, z: player.body.z });
    }
    if (!net.host) return;
    if ((last.bossIn = (last.bossIn ?? 0) - dt) <= 0){
      last.bossIn = .1;
      net.send(this.boss.pose());
    }
    if (!net.remotes.has(this.key.carrier) && this.key.carrier !== net.id && this.key.carrier !== null){
      this.receiveKey(null, last.carrierPos?.x ?? this.key.x, last.carrierPos?.z ?? this.key.z);
    }
    const carrier = net.remotes.get(this.key.carrier);
    if (carrier) last.carrierPos = carrier.balloonPos || carrier.s || carrier.pos;
    const { carrier: c, x, z } = this.key;
    const key = JSON.stringify([c, x, z]);
    if (changed || key !== last.key){
      last.key = key;
      net.send({ k: 'key', c, x, z });
    }
    for (const id of ['m1', 'key', 'bigDoor']){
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
    if (id === 'bigDoor') this.bigDoor.open = true;
  },
  give(id){
    if (!this.doors.key.open || this.key.carrier !== null) return false;
    this.key.carrier = id; this.keyModel.visible = false;
    this.keyArrow.visible = false; this.bossArrow.visible = true;
    this.roomById('key').cleared = true;
    this.game.hud.say(this.game.t('dunKey'), 2000);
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
      this.currentRoom = room.id;
    }
    return { ...this.arrival };
  },
  showPrompt(game, p, m1){
    this.lastDoor(p);
    let prompt = '';
    if (this.currentRoom === 'm1' && !m1.cleared) prompt = 'dunFight';
    const reach = TUNING.dungeonRoom.reach;
    if (!this.lever.on && near(p, this.lever, reach * 2)) prompt = 'dunLever';
    if (this.fight === 'wait' && !this.bigDoor.open && near(p, this.doors.bigDoor, reach))
      prompt = 'dunLocked';
    if (prompt && prompt !== this.prompt) game.hud.say(game.t(prompt), 2300);
    this.prompt = prompt;
  },
  balloon: Balloons.down,
  allBalloons(){ return Balloons.allDown(this.game); },
  update(game, dt, t){
    this.ambience?.update(dt, t);
    Balloons.update(game, dt);
    this.boss?.update?.(dt, t);
    const inArena = this.boss?.inRoom?.(game.player.body);
    game.hemi.color.set(inArena ? '#FFE6C2' : '#a7c6ff');
    game.hemi.groundColor.set(inArena ? '#8B725C' : STONE);
    game.hemi.intensity = TUNING.dungeonRoom.fillLight + (inArena ? TUNING.bossFx.arenaFill : 0);
    const p = game.player.body, m1 = this.roomById('m1');
    this.exit.hidden = game.player.balloon || !this.canExit(p);
    this.fightingSign.visible = game.net.guest && this.fight === 'on' && !this.bigDoor.open && !inArena;
    this.syncParty(game, dt);
    // Dungeon music: the cave song while exploring, the boss song from the intro until the fight ends (every device, host or guest).
    game.music?.theme(['intro', 'on'].includes(this.fight) ? 'bossfight' : 'cave');
    if (game.net.guest){
      if (!game.player.balloon) this.showPrompt(game, p, m1);
      return;
    }
    if (!m1.cleared && this.critters.every(m => m.dead)){
      m1.cleared = true; this.open('m1');
    }
    const id = game.net.on ? game.net.id : 'me';
    const party = [...game.net.remotes.values()].filter(r => r.s && !r.balloon).map(r => [r.id, r.s]);
    if (!game.player.balloon) party.unshift([id, p]);
    for (const [playerId, location] of party){
      if (near(location, this.lever, TUNING.dungeonRoom.reach)) this.pullLever();
      if (near(location, this.key, TUNING.dungeonRoom.reach)) this.give(playerId);
      if (this.fight === 'wait' && this.key.carrier === playerId && near(location, this.doors.bigDoor, TUNING.dungeonRoom.reach))
        this.open('bigDoor');
    }
    if (!game.player.balloon) this.showPrompt(game, p, m1);
  },
  save(){ return {}; }
};
