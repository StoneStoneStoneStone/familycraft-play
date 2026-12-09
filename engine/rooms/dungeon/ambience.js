import * as THREE from 'three';
import { TUNING } from '../../data/tuning.js';
import { BOSS, BOSS_RADIUS, FLOOR } from './layout.js';

import { fireBowl, warmFire } from './palette.js';
const bossTorches = [-3, 3].flatMap(dz => [1, -1].map(facing =>
  [BOSS[0] - facing * (BOSS_RADIUS - 1), BOSS[1] + dz, facing]));
const wallSpots = {
  mouth: [[16, 5, 1], [24, 5, -1], [16, 10, 1], [24, 10, -1]],
  m1: [[16, 15, 1], [24, 16, -1], [16, 21, 1], [24, 21, -1]],
  m2: [[2, 26, 1], [11, 25, -1], [2, 30, 1], [11, 31, -1]],
  lever: [[16, 26, 1], [24, 26, -1], [16, 31, 1], [24, 31, -1]],
  chest: [[26, 16, 1], [32, 20, -1]],
  key: [[26, 27, 1], [32, 31, -1]],
  boss: bossTorches
};

let spawnPuff;
export function puffAt(x, z, scale = 1){ spawnPuff?.(x, z, scale); }

const BLUE = '#5FB8FF';
const palette = {
  warm: warmFire,
  blue: { core: '#D6F3FF', body: BLUE, edge: '#367EDB' }
};

function fireTexture(colors, round = false){
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!round){
    ctx.translate(32, 42);
    ctx.scale(.67, 1.45);
    ctx.transform(1, 0, -.12, 1, 0, 0);
  } else ctx.translate(32, 32);
  const gradient = ctx.createRadialGradient(0, 4, 0, 0, -4, 29);
  gradient.addColorStop(0, colors.core);
  gradient.addColorStop(.35, colors.body);
  gradient.addColorStop(.65, colors.edge + '90');
  gradient.addColorStop(1, colors.edge + '00');
  ctx.fillStyle = gradient;
  if (round) ctx.fillRect(-32, -32, 64, 64);
  else {
    const shape = new Path2D();
    shape.moveTo(0, -27);
    shape.bezierCurveTo(4, -15, 24, -6, 23, 6);
    shape.bezierCurveTo(20, 22, -23, 22, -24, 5);
    shape.bezierCurveTo(-24, -8, -7, -17, 0, -27);
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = 5;
    ctx.fill(shape);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = gradient;
    ctx.fillRect(-48, -48, 96, 96);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mistTexture(){
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const lobes = [[.32, .45, .17, .25], [.51, .54, .25, .28], [.69, .46, .18, .22]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    const u = x / (size - 1), v = y / (size - 1);
    let transmission = 1;
    for (const [cx, cy, rx, ry] of lobes){
      const distanceSquared = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2;
      transmission *= 1 - Math.exp(-4 * distanceSquared);
    }
    pixels.set([255, 255, 255, Math.round((1 - transmission) * 255)], (y * size + x) * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function mistInRooms(parent, rooms, wx, tuning, dust){
  const map = mistTexture();
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map, color: dust,
    transparent: true, blending: THREE.NormalBlending, depthWrite: false });
  const count = Math.max(8, Math.min(12, Math.round(tuning.mistCount)));
  const clamp = THREE.MathUtils.clamp;
  const bossX = wx(BOSS[0]), bossZ = wx(BOSS[1]);
  const planes = rooms.flatMap(({ id, box }, room) => {
    const [x0, z0, x1, z1] = box.map(wx);
    const left = x0 + .5, right = x1 - .5, front = z0 + .5, back = z1 - .5;
    const aspect = .52;
    const diagonal = Math.hypot(1, aspect);
    const maxRadius = id === 'boss' ? Math.min(bossX - left, right - bossX,
      bossZ - front, back - bossZ) : Math.min(right - left, back - front) / 2;
    const maxWidth = 2 * maxRadius / diagonal;
    return Array.from({ length: count }, (_, i) => {
      const o = new THREE.Mesh(geometry, material.clone());
      o.name = 'Dungeon ground mist';
      const phase = room + i * 2.4;
      const width = Math.min(maxWidth, 5 + 4 * i / (count - 1));
      const radius = width * diagonal / 2;
      const x = THREE.MathUtils.lerp(left, right, .5 + Math.cos(phase) * .38);
      const z = THREE.MathUtils.lerp(front, back, .5 + Math.sin(phase) * .38);
      const y = FLOOR + .07 + .27 * i / (count - 1);
      o.scale.set(width, 1, width * aspect);
      parent.add(o);
      return { o, x, y, z, phase, radius, left, right, front, back, boss: id === 'boss' };
    });
  });

  function update(t){
    for (const { o, x, y, z, phase, radius, left, right, front, back, boss } of planes){
      const drift = t * tuning.mistDrift + phase;
      let px = clamp(x + Math.sin(drift) * .62, left + radius, right - radius);
      let pz = clamp(z + Math.cos(drift) * .4, front + radius, back - radius);
      if (boss){
        const dx = px - bossX, dz = pz - bossZ;
        const limit = BOSS_RADIUS - .5 - radius;
        const distance = Math.hypot(dx, dz);
        if (distance > limit){
          px = bossX + dx * limit / distance;
          pz = bossZ + dz * limit / distance;
        }
      }
      o.position.set(px, y, pz);
      o.rotation.y = phase + t * tuning.mistDrift * .15;
      o.material.opacity = clamp(tuning.mistOpacity * (1 + .2 * Math.sin(drift * .8)), .06, .12);
    }
  }
  update(0);
  return update;
}

function torchHead(torch){
  torch.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(torch, true);
  const vertices = new THREE.Vector3(), rim = new THREE.Box3();
  const centre = bounds.getCenter(new THREE.Vector3());
  const width = bounds.max.x - bounds.min.x;
  // The narrow bracket rises above the head. Measure the wide upper rim.
  torch.traverse(o => {
    if (!o.isMesh) return;
    const positions = o.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++){
      vertices.fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld);
      if (vertices.y > centre.y && Math.abs(vertices.x - centre.x) >= width * .375)
        rim.expandByPoint(vertices);
    }
  });
  const top = rim.isEmpty() ? bounds : rim;
  const anchor = top.getCenter(new THREE.Vector3());
  anchor.y = top.max.y;
  return anchor;
}

function firesInRooms(parent, room, torch, wx, tuning, braziers){
  const lighting = TUNING.dungeonLight;
  const art = Object.fromEntries(Object.entries(palette).map(([id, colors]) =>
    [id, { flame: fireTexture(colors), glow: fireTexture(colors, true) }]));
  const bowl = new THREE.CylinderGeometry(.38, .24, .25, 8);
  const foot = new THREE.CylinderGeometry(.24, .3, .19, 8);
  const clay = new THREE.MeshStandardMaterial({ color: fireBowl, roughness: .93 });
  const fires = [];
  const flameLayers = [[.86, 1.12, .26], [.43, .76, .85], [.25, .45, .88]];
  const emberCount = THREE.MathUtils.clamp(Math.round(tuning.emberCount), 3, 5);

  function sprite(map, name, parent){
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    o.name = name; parent.add(o); return o;
  }

  function flame(fixture, anchor, color, outward = false, intensity = lighting.torchIntensity){
    const style = art[color];
    const flame = new THREE.Group();
    flame.name = 'Dungeon flame'; flame.position.copy(anchor); fixture.add(flame);
    const layers = flameLayers.map(([width, height, opacity], i) => {
      const o = sprite(i === 0 ? style.glow : style.flame, 'Dungeon flame layer', flame);
      o.center.set(.5, i === 0 ? .43 : .27);
      return { o, width, height, opacity };
    });
    const embers = Array.from({ length: emberCount }, () => sprite(style.glow, 'Dungeon ember', parent));
    const pos = flame.getWorldPosition(new THREE.Vector3());
    // The light floats just in front of and above its flame: inside the torch head it washed the torch out to white.
    const glowAt = pos.clone().add(new THREE.Vector3(0, tuning.fireLightLift, outward ? tuning.fireLightOut : 0)
      .applyQuaternion(outward ? fixture.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion()));
    fires.push({ layers, embers, intensity,
      pos, local: parent.worldToLocal(pos.clone()), glow: parent.worldToLocal(glowAt), phase: fires.length * 2.3 });
  }

  const head = torchHead(torch);
  for (const { id } of room.rooms) for (const [x, z, facing] of wallSpots[id]){
    const fixture = new THREE.Group();
    fixture.position.set(wx(x) - facing * .38, FLOOR + 1.5, wx(z));
    fixture.rotation.y = facing * Math.PI / 2;
    parent.add(fixture);
    fixture.add(torch.clone());
    flame(fixture, head, 'warm', true);
  }
  const bowls = [[18, 19], [18, 32], [22, 32]];
  const bowlOffset = BOSS_RADIUS / 2;
  for (const dx of [-bowlOffset, bowlOffset])
    for (const dz of [-bowlOffset, bowlOffset])
      bowls.push([BOSS[0] + dx, BOSS[1] + dz]);
  for (const [x, z] of bowls){
    const fixture = new THREE.Group();
    fixture.position.set(wx(x), FLOOR, wx(z));
    const base = new THREE.Mesh(foot, clay), dish = new THREE.Mesh(bowl, clay);
    base.position.y = .095; dish.position.y = .28;
    fixture.add(base, dish); parent.add(fixture);
    flame(dish, new THREE.Vector3(0, bowl.parameters.height / 2, 0), 'warm');
  }
  for (const fixture of braziers)
    flame(fixture, new THREE.Vector3(0, fixture.geometry.parameters.height / 2, 0), 'warm', false, lighting.brazierIntensity);

  const pool = Array.from({ length: 8 }, () => {
    const light = new THREE.PointLight(lighting.torchColor, 0, lighting.torchDistance, lighting.torchDecay);
    light.name = 'Dungeon flame light';
    parent.add(light);
    return { light, fire: null, strength: 0 };
  });
  const player = room.game.player;
  const nearest = new Set();
  let pickAt = -Infinity;
  room.firePositions = fires.map(fire => fire.pos);
  return (t, dt) => {
    for (const fire of fires){
      const { layers, embers, local, phase } = fire;
      fire.flicker = Math.sin(t * 9 + phase) * .65 + Math.sin(t * 17 + phase) * .35;
      layers.forEach(({ o, width, height, opacity }, i) => {
        const wave = Math.sin(t * (7 + i * 2) + phase + i * 1.7);
        const flicker = wave * tuning.flameFlicker;
        o.scale.set(width * (1 - flicker * .5), height * (1 + flicker), 1);
        o.position.x = width * flicker * .35;
        o.material.opacity = opacity * (1 + flicker * .65);
      });
      embers.forEach((o, i) => {
        const age = (t * .8 + phase + i / emberCount) % 1;
        const angle = phase + i * 2.4 + age * 1.5;
        const spread = .05 + age * .18;
        o.position.set(local.x + Math.cos(angle) * spread, local.y + .18 + age * tuning.emberRise,
          local.z + Math.sin(angle) * spread);
        o.scale.setScalar(tuning.emberSize * (1 - age * .65));
        o.material.opacity = .9 * (1 - age);
      });
    }
    if (t >= pickAt){
      const { x, y, z } = player.body;
      const distance = ({ pos }) => (pos.x - x) ** 2 + (pos.y - y) ** 2 + (pos.z - z) ** 2;
      nearest.clear();
      for (const fire of [...fires].sort((a, b) => distance(a) - distance(b)).slice(0, pool.length))
        nearest.add(fire);
      pickAt = t + .25;
    }
    const fade = dt / Math.max(.01, tuning.fireLightFade);
    const queued = [...nearest].filter(fire => !pool.some(slot => slot.fire === fire));
    for (const slot of pool){
      const { light } = slot;
      if (!nearest.has(slot.fire)){
        slot.strength = Math.max(0, slot.strength - fade);
        if (slot.strength === 0){
          slot.fire = queued.shift() ?? null;
          if (slot.fire){
            light.position.copy(slot.fire.glow);
          }
        }
      } else slot.strength = Math.min(1, slot.strength + fade);
      const fire = slot.fire;
      light.intensity = fire ? fire.intensity * slot.strength ** 2 * (1 + fire.flicker * lighting.torchFlicker) : 0;
    }
  };
}

export function buildAmbience(room, torch, braziers, mood){
  const { game: { scene, world, player, net }, group, rooms } = room;
  const tuning = TUNING.dungeonFx;
  scene.fog = new THREE.Fog(TUNING.dungeonLight.fogColor, tuning.fogNear, tuning.fogFar);
  const parent = new THREE.Group(); parent.name = 'Dungeon ambience'; group.add(parent);
  const wx = i => world.wx(i);
  const updateMist = mistInRooms(parent, rooms, wx, tuning, mood.dust);
  const updateFires = firesInRooms(parent, room, torch, wx, tuning, braziers);
  const clay = new THREE.MeshStandardMaterial({ color: mood.dust, roughness: 1,
    transparent: true, depthWrite: false });
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const puffs = Array.from({ length: Math.max(1, Math.min(40, Math.round(tuning.puffMax))) }, () => {
    const o = new THREE.Mesh(geometry, clay.clone());
    o.visible = false; parent.add(o);
    return o;
  });
  const steps = new WeakMap();
  let next = 0;
  function spawn(x, z, scale, dx = 0, dz = 0){
    const o = puffs[next];
    next = (next + 1) % puffs.length;
    o.visible = true;
    o.userData = { x, z, dx, dz, scale, age: 0 };
    o.position.set(x, FLOOR + .1, z);
    o.rotation.y = Math.random() * Math.PI;
    o.scale.setScalar(tuning.puffSize * scale);
    o.material.opacity = .8;
  }
  spawnPuff = spawn;

  function walk(actor, pos, ground, speed, dt){
    let step = steps.get(actor);
    if (!step){
      step = { x: pos.x, z: pos.z, time: 0 };
      steps.set(actor, step);
    }
    const dx = pos.x - step.x, dz = pos.z - step.z, distance = Math.hypot(dx, dz);
    step.x = pos.x; step.z = pos.z;
    if (!ground || speed <= 0 || distance < .001 || distance > 1){ step.time = 0; return; }
    step.time += dt;
    const interval = Math.max(.01, tuning.puffInterval);
    if (step.time < interval) return;
    step.time %= interval;
    if (actor !== player){
      const distance = Math.hypot(pos.x - player.body.x, pos.z - player.body.z);
      const loud = 1 - distance / tuning.friendStepRange;
      if (loud > 0) room.game.sound.step('stone', loud);
    }
    spawn(pos.x - dx / distance * .15, pos.z - dz / distance * .15, 1, dx / distance, dz / distance);
  }

  updateFires(0, 0);
  return { puffs, fireDistance(pos){
    return Math.min(...room.firePositions.map(fire => Math.hypot(pos.x - fire.x, pos.z - fire.z)));
  }, update(dt, t){
    for (const o of puffs){
      if (!o.visible) continue;
      const p = o.userData, age = (p.age += dt) / Math.max(.01, tuning.puffLife);
      if (age >= 1){ o.visible = false; continue; }
      o.position.set(p.x - p.dx * age * tuning.puffTrail, FLOOR + .1 + age * tuning.puffRise,
        p.z - p.dz * age * tuning.puffTrail);
      o.scale.setScalar(tuning.puffSize * p.scale * (1 + age * .6));
      o.material.opacity = .8 * (1 - age);
    }
    walk(player, player.body, player.body.ground, player.speed, dt);
    for (const remote of net.remotes.values())
      walk(remote, remote.pos, remote.s?.g, remote.s?.sp || 0, dt);
    updateMist(t);
    updateFires(t, dt);
  } };
}
