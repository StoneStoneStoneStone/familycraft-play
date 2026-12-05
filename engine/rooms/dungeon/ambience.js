import * as THREE from 'three';
import { TUNING } from '../../data/tuning.js';
import { BOSS, FLOOR } from './layout.js';

const ORANGE = '#FF9A2E', SUN = '#FFC94D';
const wallSpots = {
  mouth: [[16, 5, 1], [24, 5, -1], [16, 10, 1], [24, 10, -1]],
  m1: [[16, 15, 1], [24, 16, -1], [16, 21, 1], [24, 21, -1]],
  lever: [[16, 26, 1], [24, 26, -1], [16, 31, 1], [24, 31, -1]],
  chest: [[26, 16, 1], [32, 20, -1]],
  key: [[26, 27, 1], [32, 31, -1]],
  boss: [[15, 38, 1], [25, 38, -1], [15, 41, 1], [25, 41, -1]]
};

let spawnPuff;
export function puffAt(x, z, scale = 1){ spawnPuff?.(x, z, scale); }

function softTexture(lobes){
  const size = 32, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++){
    let alpha = 0;
    for (const [cx, cy, rx, ry] of lobes){
      const falloff = Math.max(0, 1 - ((x / size - cx) / rx) ** 2 - ((y / size - cy) / ry) ** 2);
      alpha = Math.max(alpha, falloff ** 2);
    }
    pixels.set([255, 255, 255, Math.round(alpha * 255)], (y * size + x) * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function mistInRooms(parent, rooms, wx, tuning){
  const map = softTexture([[.28, .48, .28, .31], [.51, .55, .34, .42], [.73, .42, .26, .29]]);
  const mat = new THREE.SpriteMaterial({ map, color: '#8CA9C1', opacity: tuning.mistOpacity,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const count = Math.max(3, Math.min(6, Math.round(tuning.mistCount)));
  return rooms.flatMap(({ box: [x0, z0, x1, z1] }, room) =>
    Array.from({ length: count }, (_, i) => {
      const o = new THREE.Sprite(mat);
      const x = wx(x0 + (x1 - x0) * (.25 + .5 * (i % 2)));
      const z = wx(z0 + (z1 - z0) * ((i + 1) / (count + 1)));
      o.position.set(x, FLOOR + .23, z);
      o.scale.set(3 + i % 3 * .6, .75, 1);
      parent.add(o);
      return { o, x, z, phase: room + i * 2 };
    }));
}

function firesInRooms(parent, room, torch, wx, tuning){
  const shape = new THREE.IcosahedronGeometry(1, 1);
  const outer = new THREE.MeshBasicMaterial({ color: ORANGE });
  const core = new THREE.MeshBasicMaterial({ color: SUN });
  const glow = new THREE.SpriteMaterial({ map: softTexture([[.5, .5, .5, .5]]),
    color: ORANGE, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false });
  const bowl = new THREE.CylinderGeometry(.38, .24, .25, 8);
  const foot = new THREE.CylinderGeometry(.24, .3, .19, 8);
  const clay = new THREE.MeshStandardMaterial({ color: '#725440', roughness: .93 });
  const fires = [];

  function flame(fixture, x, y, z, lit){
    const flame = new THREE.Group();
    flame.name = 'Dungeon flame'; flame.position.set(x, y, z); fixture.add(flame);
    const base = new THREE.Mesh(shape, outer);
    base.position.y = .1; base.scale.set(.19, .33, .19); base.rotation.z = -.17;
    const tip = new THREE.Mesh(shape, core);
    tip.position.set(.02, -.105, 0); tip.scale.set(.14, .19, .14);
    const halo = new THREE.Sprite(glow);
    halo.position.copy(flame.position); halo.scale.set(1.65, 1.65, 1);
    fixture.add(halo); flame.add(base, tip);
    let light;
    if (lit){
      light = new THREE.PointLight(ORANGE, tuning.fireLight, 6);
      light.position.set(x, y + .2, z); fixture.add(light);
    }
    fires.push({ flame, light, phase: fires.length * 2.3 });
  }

  for (const { id } of room.rooms) for (const [x, z, facing] of wallSpots[id]){
    const fixture = new THREE.Group();
    fixture.position.set(wx(x) - facing * .38, FLOOR + 1.5, wx(z));
    fixture.rotation.y = facing * Math.PI / 2;
    parent.add(fixture);
    fixture.add(torch.clone());
    flame(fixture, .16, .78, .39, false);
  }
  const bowls = [[18, 19, true], [18, 32, true], [22, 32, true]];
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]])
    bowls.push([BOSS[0] + dx, BOSS[1] + dz, false]);
  for (const [x, z, lit] of bowls){
    const fixture = new THREE.Group();
    fixture.position.set(wx(x), FLOOR, wx(z));
    const base = new THREE.Mesh(foot, clay), dish = new THREE.Mesh(bowl, clay);
    base.position.y = .095; dish.position.y = .28;
    fixture.add(base, dish); parent.add(fixture);
    flame(fixture, 0, .56, 0, lit);
  }

  // One draw call for all embers. Their brightness tapers as they rise.
  const positions = new THREE.BufferAttribute(new Float32Array(fires.length * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = positions.clone();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions); geometry.setAttribute('color', colors);
  const embers = new THREE.Points(geometry, new THREE.PointsMaterial({ size: .065, map: glow.map,
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false; parent.add(embers);
  const sun = new THREE.Color(SUN), pos = new THREE.Vector3();
  return t => {
    fires.forEach(({ flame, light, phase }, i) => {
      const flicker = Math.sin(t * 9 + phase) * .65 + Math.sin(t * 17 + phase) * .35;
      flame.scale.y = 1 + flicker * tuning.flameFlicker;
      flame.scale.x = flame.scale.z = 1 - flicker * tuning.flameFlicker * .5;
      if (light) light.intensity = tuning.fireLight * (1 + flicker * tuning.flameFlicker);
      pos.copy(flame.position).applyQuaternion(flame.parent.quaternion).add(flame.parent.position);
      for (let j = 0; j < 2; j++){
        const age = (t * .8 + phase + j * .5) % 1;
        const index = i * 2 + j;
        positions.setXYZ(index, pos.x + Math.sin(phase + age * 5 + j) * .13,
          pos.y + age * tuning.emberRise, pos.z + (j - .5) * .18);
        colors.setXYZ(index, sun.r * (1 - age), sun.g * (1 - age), sun.b * (1 - age));
      }
    });
    positions.needsUpdate = colors.needsUpdate = true;
  };
}

export function buildAmbience(room, torch){
  const { game: { scene, world, player, net }, group, rooms } = room;
  const tuning = TUNING.dungeonFx;
  scene.fog = new THREE.Fog('#1E2A40', tuning.fogNear, tuning.fogFar);
  const parent = new THREE.Group(); parent.name = 'Dungeon ambience'; group.add(parent);
  const wx = i => world.wx(i);
  const mist = mistInRooms(parent, rooms, wx, tuning);
  const updateFires = firesInRooms(parent, room, torch, wx, tuning);
  const clay = new THREE.MeshStandardMaterial({ color: '#D9D2C5', roughness: 1,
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
    spawn(pos.x - dx / distance * .15, pos.z - dz / distance * .15, 1, dx / distance, dz / distance);
  }

  return { puffs, update(dt, t){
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
    for (const { o, x, z, phase } of mist){
      const drift = t * tuning.mistDrift + phase;
      o.position.set(x + Math.sin(drift) * .62, FLOOR + .23 + Math.sin(drift * .8) * .07,
        z + Math.cos(drift) * .4);
    }
    updateFires(t);
  } };
}
