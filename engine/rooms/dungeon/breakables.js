import * as THREE from 'three';
import { ITEMS } from '../../items/items.js';
import { TUNING } from '../../data/tuning.js';
import { FLOOR } from './layout.js';
import { BREAKABLES, rollLoot } from './breakable-logic.js';

const cream = new THREE.Color('#F5E6D3');
const sun = new THREE.Color('#FFC94D');
const knobs = () => TUNING.dungeonLoot;
const health = () => Math.max(1, Math.round(knobs().propHits));

export function tintProp(model, stone, breakable, rim){
  const tint = new THREE.Color(stone), materials = new Map();
  const grade = source => {
    if (materials.has(source)) return materials.get(source);
    const mat = source.clone();
    mat.color.lerp(breakable ? cream : tint, breakable ? knobs().creamMix : knobs().stoneMix);
    if (breakable){
      mat.emissive.copy(cream);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = knobs().woodGlow;
      mat.onBeforeCompile = shader => {
        shader.uniforms.propRim = rim;
        shader.uniforms.propSun = { value: sun };
        shader.uniforms.propWood = { value: source.color };
        shader.uniforms.propCream = { value: cream };
        shader.uniforms.propCreamMix = { value: knobs().creamMix };
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
          #include <common>
          uniform float propRim;
          uniform vec3 propSun;
          uniform vec3 propWood;
          uniform vec3 propCream;
          uniform float propCreamMix;
        `);
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          diffuseColor.rgb = propWood;
          #include <map_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, propCream, propCreamMix);
        `);
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float rimEdge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          outgoingLight += propSun * propRim * rimEdge * rimEdge * rimEdge;
          #include <opaque_fragment>
        `);
      };
    }
    materials.set(source, mat);
    return mat;
  };
  model.traverse(o => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(grade) : grade(o.material);
  });
}

export class DungeonBreakables {
  constructor(room){
    this.room = room;
    this.g = room.game;
    this.random = Math.random;
    this.lastSwing = new Map();
    const w = this.g.world;
    this.props = Object.entries(BREAKABLES).flatMap(([room, entries]) => entries.map(([piece, x, z]) => ({
      room, piece, position: new THREE.Vector3(w.wx(x), FLOOR, w.wx(z)), hits: 0, wobble: 0, rim: { value: 0 }
    })));
  }
  mount(pieces, stone){
    for (const prop of this.props){
      if (prop.hits >= health()) continue;
      prop.model = pieces[prop.piece].clone();
      prop.model.name = 'Dungeon breakable';
      prop.model.position.copy(prop.position);
      tintProp(prop.model, stone, true, prop.rim);
      this.room.group.add(prop.model);
      prop.model.scale.setScalar(.5);
    }
  }
  distance(prop, body){
    return Math.hypot(prop.position.x - body.x, prop.position.z - body.z);
  }
  inReach(prop, body, reach){
    return this.distance(prop, body) <= reach && Math.abs(body.y - FLOOR) <= knobs().propHitHeight;
  }
  target(body, face, reach, spin){
    let closest = reach, index = -1;
    this.props.forEach((prop, i) => {
      if (!prop.model || prop.hits >= health() || !this.inReach(prop, body, closest)) return;
      const dx = prop.position.x - body.x, dz = prop.position.z - body.z;
      if (!spin && dx * Math.sin(face) + dz * Math.cos(face) <= 0) return;
      closest = this.distance(prop, body);
      index = i;
    });
    return index >= 0 ? index : null;
  }
  swing(index, player, action){
    const prop = this.props[index];
    if (!prop?.model || prop.hits >= health() || !this.inReach(prop, player.body, action.propReach)) return false;
    const { net } = this.g;
    if (net.guest) net.send({ k: 'propHit', i: index, seq: action.id, lv: action.level });
    else this.hit(index);
    return true;
  }
  guestHit(index, peer, seq, level){
    const pose = this.g.net.remotes.get(peer)?.s, prop = this.props[index];
    const reach = [knobs().propReach, knobs().propReach, TUNING.charge.spinReach, TUNING.charge.spinReachL3][level];
    if (!prop || ITEMS[pose?.h]?.kind !== 'sword' || !Number.isFinite(reach) || !Number.isSafeInteger(seq) || seq <= (this.lastSwing.get(peer) ?? 0)) return;
    if (!this.inReach(prop, pose, reach + knobs().remoteReachPad)) return;
    this.lastSwing.set(peer, seq);
    this.hit(index);
  }
  hit(index){
    const prop = this.props[index];
    if (!prop || prop.hits >= health()) return;
    this.apply(index, prop.hits + 1, true);
    this.g.net.send({ k: 'propState', i: index, hits: prop.hits });
    if (prop.hits < health()) return;
    const loot = rollLoot(knobs(), this.random);
    if (loot){
      const [id, n] = loot, { x, y, z } = prop.position;
      this.g.drops.spawn(id, x, y + knobs().lootLift, z, { n, uid: this.g.net.id + ':crate:' + index });
    }
  }
  apply(index, hits, effects = false){
    const prop = this.props[index];
    if (!prop || !Number.isSafeInteger(hits) || hits <= prop.hits || hits > health()) return;
    prop.hits = hits;
    if (effects) this.g.sound.play(hits === health() ? 'breakWood' : 'place');
    if (hits < health()){
      if (effects) prop.wobble = knobs().wobbleSec;
      return;
    }
    prop.model?.removeFromParent();
    if (effects){
      const at = prop.position.clone();
      at.y += knobs().lootLift;
      const { chunkCount, chunkSize, chunkSec } = knobs();
      this.g.particles.woodChunks(at, chunkCount, chunkSize, chunkSec);
    }
  }
  snapshot(){
    return this.props.map(p => p.hits);
  }
  sync(hits){
    if (Array.isArray(hits)) hits.forEach((count, i) => this.apply(i, count));
  }
  update(body, dt){
    for (const prop of this.props){
      if (!prop.model || prop.hits >= health()) continue;
      prop.rim.value = this.inReach(prop, body, knobs().rimRange) ? knobs().rimGlow : 0;
      if (prop.wobble <= 0) continue;
      prop.wobble = Math.max(0, prop.wobble - dt);
      const k = prop.wobble / knobs().wobbleSec;
      const wave = Math.cos((1 - k) * Math.PI * 2) * k * knobs().wobbleSize;
      prop.model.scale.set(.5 * (1 + wave), .5 * (1 - wave), .5 * (1 + wave));
      prop.model.rotation.z = wave;
    }
  }
}
