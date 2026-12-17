import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TUNING } from '../../data/tuning.js';
import { FLOOR, KEY_PLATE, KEY_PEDESTAL } from './layout.js';
import { clayKey } from './key.js';
import { KeySpotState, revealPose, plateGlow } from './key-spot-logic.js';
import { tintProp } from './breakables.js';

const tuning = TUNING.dungeonKeySpot;
const stone = new THREE.MeshStandardMaterial({ color: '#786B61', roughness: .88 });
const cream = new THREE.MeshStandardMaterial({ color: '#F5E6D3', roughness: .77 });
const oak = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .78 });
const gold = new THREE.MeshStandardMaterial({
  color: '#B57A4E', emissive: TUNING.dungeonLight.runeColor, emissiveIntensity: TUNING.dungeonLight.runeGlow, roughness: .78
});
const lerp = THREE.MathUtils.lerp;

function clayBox(parent, material, width, height, depth, radius, y){
  const box = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
  box.position.y = y;
  parent.add(box);
  return box;
}

function glowRing(){
  // Fade both edges of the band with vertex alpha.
  const segments = 48, geometry = new THREE.RingGeometry(.54, .84, segments, 4);
  const colors = [];
  for (const alpha of [0, .35, 1, .35, 0]){
    for (let i = 0; i <= segments; i++) colors.push(1, 1, 1, alpha);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: '#FFC94D', vertexColors: true, transparent: true, depthWrite: false, toneMapped: false
  }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .025;
  ring.visible = false;
  return ring;
}

export class DungeonKeySpot {
  constructor(room){
    this.room = room;
    this.state = new KeySpotState(tuning);
    const at = ([x, z]) => ({ x: room.game.world.wx(x), z: room.game.world.wx(z) });
    this.plate = at(KEY_PLATE);
    this.pedestal = at(KEY_PEDESTAL);
    this.restY = FLOOR + .012;
    this.plateModel = new THREE.Group();
    this.plateModel.name = 'Key pressure plate';
    this.plateModel.position.set(this.plate.x, this.restY, this.plate.z);
    const emblem = clayKey(oak, cream);
    emblem.scale.set(.9, .9, .45);
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.y = .115;
    this.pulseTime = 0;
    this.glow = glowRing();
    this.plateModel.add(emblem, this.glow);

    const pedestal = new THREE.Group();
    pedestal.name = 'Split key pedestal';
    pedestal.position.set(this.pedestal.x, FLOOR, this.pedestal.z);
    this.halves = [-1, 1].map(side => {
      const half = new THREE.Group();
      half.position.x = side * .255;
      clayBox(half, stone, .49, .58, .87, .09, .29);
      clayBox(half, cream, .49, .1, .87, .044, .49);
      pedestal.add(half);
      return half;
    });
    gold.emissiveIntensity = TUNING.dungeonLight.runeGlow;
    this.seam = clayBox(pedestal, gold.clone(), .052, .566, .81, .023, .29);
    room.group.add(this.plateModel, pedestal);
  }

  mount(pieces, wall){
    const base = pieces.floor_tile_small_decorated.clone();
    base.scale.set(.43, .15, .43);
    tintProp(base, wall, false);
    this.plateModel.add(base);
  }

  press(){
    if (this.room.game.net.guest || !this.room.doors.key.open || !this.state.press()) return false;
    this.glow.visible = false;
    this.sound();
    return true;
  }

  receive(elapsed){
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < tuning.pressSec && this.state.elapsed === null) this.sound();
    this.state.receive(elapsed);
    if (this.state.elapsed !== null) this.glow.visible = false;
  }

  sound(){
    const { sound } = this.room.game;
    sound.play('place', { cue: 'keyPlate', rate: tuning.placeRate, vol: tuning.placeVolume });
    sound.tone(tuning.seamStartHz, tuning.seamEndHz, tuning.seamToneSec, 'sine',
      tuning.seamVolume, tuning.pressSec);
  }

  update(dt){
    this.state.advance(dt);
    this.pulseTime += dt;
    const glow = plateGlow(this.room.doors.key.open, this.state.elapsed, this.pulseTime, tuning.platePulseSec);
    this.glow.visible = glow > 0;
    this.glow.material.opacity = tuning.plateGlowOpacity * glow;
    const { press, split } = revealPose(this.state);
    this.plateModel.position.y = this.restY - tuning.plateDrop * press;
    this.halves.forEach((half, i) => {
      half.position.x = (i ? 1 : -1) * (.255 + tuning.splitDistance * split);
    });
    this.seam.material.emissiveIntensity = lerp(TUNING.dungeonLight.runeGlow, tuning.seamGlow, press);
    this.seam.scale.y = lerp(1, .13, split);
    this.seam.position.y = lerp(.29, .044, split);
  }

  reveal(height){
    const { rise, glide } = revealPose(this.state);
    const { key } = this.room;
    return {
      x: lerp(this.pedestal.x, key.x, glide),
      y: FLOOR + lerp(lerp(.37, tuning.riseHeight, rise), height, glide),
      z: lerp(this.pedestal.z, key.z, glide),
      yaw: lerp(Math.PI / 2, tuning.broadsideYaw, rise)
    };
  }
}
