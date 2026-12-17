import * as THREE from 'three';
import { TUNING } from '../../data/tuning.js';
import { vaultIcon } from './vault-ui.js';
import { FLOOR } from './layout.js';
import { keyIdle, keyFlight, slotNdc } from './key-motion.js';

const SUN = '#FFC94D', CREAM = '#F5E6D3';
const clay = new THREE.MeshStandardMaterial({
  color: SUN, emissive: TUNING.dungeonLight.goldColor, emissiveIntensity: TUNING.dungeonLight.goldGlow, roughness: .66
});
const rim = new THREE.MeshBasicMaterial({ color: CREAM });
const sparkleMaterial = new THREE.MeshBasicMaterial({ color: SUN, toneMapped: false });
const sparkleGeometry = new THREE.OctahedronGeometry(.028);
const twoPi = Math.PI * 2;

function part(group, geometry, material, x, y, z){
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
}

export function clayKey(main = clay, edge = rim){
  const key = new THREE.Group();
  part(key, new THREE.TorusGeometry(.126, .041, 10, 24), main, -.15, 0, 0);
  part(key, new THREE.TorusGeometry(.126, .014, 8, 24), edge, -.15, 0, .036);
  part(key, new THREE.TorusGeometry(.126, .014, 8, 24), edge, -.15, 0, -.036);
  part(key, new THREE.CapsuleGeometry(.043, .31, 5, 12).rotateZ(Math.PI / 2), main, .145, 0, 0);
  part(key, new THREE.CapsuleGeometry(.035, .074, 5, 10), main, .27, -.065, 0);
  part(key, new THREE.CapsuleGeometry(.033, .045, 5, 10), main, .16, -.05, 0);
  return key;
}

function haloSprite(){
  const canvas = document.createElement('canvas');
  canvas.style.position = 'static';
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'), glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,201,77,.68)');
  glow.addColorStop(.45, 'rgba(255,201,77,.25)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  }));
  sprite.scale.setScalar(1.65);
  return sprite;
}

function hudSlot(){
  const slot = document.createElement('span');
  slot.id = 'dungeon-key-slot';
  slot.hidden = true;
  slot.className = 'hud vault-key';
  slot.title = 'กุญแจ 1 ดอก / 1 key';
  slot.setAttribute('aria-label', slot.title);
  slot.setAttribute('role', 'img');
  slot.innerHTML = vaultIcon('key') + '<b aria-hidden="true">1</b>';
  document.body.append(slot);
  return slot;
}

export class DungeonKeyView {
  constructor(room){
    this.room = room;
    clay.emissiveIntensity = TUNING.dungeonLight.goldGlow;
    this.model = clayKey();
    this.marker = document.createElement('span');
    this.marker.className = 'vault-carrier';
    this.marker.innerHTML = vaultIcon('key');
    this.halo = haloSprite();
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.3, .35, 36), new THREE.MeshBasicMaterial({
      color: SUN, transparent: true, opacity: .4, depthWrite: false, toneMapped: false
    }));
    this.ring.rotation.x = -Math.PI / 2;
    this.sparkles = Array.from({ length: 8 }, () => new THREE.Mesh(sparkleGeometry, sparkleMaterial));
    this.slot = hudSlot();
    room.group.add(this.model, this.halo, this.ring, ...this.sparkles);
    this.update(0, 0);
  }

  change(previous){
    const { carrier, x, z } = this.room.key;
    if (previous === carrier) return;
    const { net } = this.room.game;
    const local = carrier !== null && (carrier === net.id || (!net.on && carrier === 'me'));
    this.flight = !local ? null : {
      elapsed: 0, from: previous === null ? this.model.position.clone() : new THREE.Vector3(x, FLOOR + TUNING.dungeonFx.keyHeight, z)
    };
    if (this.flight){
      // Measure the responsive slot before paint, keeping it hidden until arrival.
      this.slot.hidden = false;
      this.flight.slot = this.slot.getBoundingClientRect();
    }
    this.slot.hidden = true;
    this.update(0, this.time);
  }

  update(dt, time){
    this.time = time;
    const { game, key } = this.room, { carrier, x, z } = key;
    const fx = TUNING.dungeonFx;
    const idle = carrier === null;
    const spot = this.room.keySpot;
    const arrived = spot.state.ready;
    const revealing = idle && !arrived && spot.state.elapsed !== null && spot.state.elapsed >=
      TUNING.dungeonKeySpot.pressSec + TUNING.dungeonKeySpot.splitSec;
    if (arrived && this.arrivedAt === undefined) this.arrivedAt = time;
    const pose = keyIdle(time - (this.arrivedAt ?? time), fx.keyHeight, fx.keyBob, fx.keyBobSec, fx.keySpin);
    const local = carrier !== null && (carrier === game.net.id || (!game.net.on && carrier === 'me'));
    const remote = idle || local ? null : game.net.remotes.get(carrier);

    if (this.flight){
      this.flight.elapsed += dt;
      const { camera, renderer } = game;
      const centre = slotNdc(this.flight.slot, renderer.domElement.getBoundingClientRect());
      const target = this.flight.from.clone().project(camera);
      target.set(centre.x, centre.y, target.z).unproject(camera);
      const flight = keyFlight(this.flight.elapsed, fx.keyFlySec, fx.keyArc, this.flight.from, target);
      this.model.position.set(flight.x, flight.y, flight.z);
      this.model.scale.setScalar(flight.scale);
      if (flight.done) this.flight = null;
    } else if (idle){
      this.model.position.set(x, FLOOR + pose.y, z);
      this.model.scale.setScalar(1);
    }
    this.model.rotation.y = TUNING.dungeonKeySpot.broadsideYaw + pose.yaw;
    if (revealing){
      const reveal = spot.reveal(fx.keyHeight);
      this.model.position.set(reveal.x, reveal.y, reveal.z);
      this.model.rotation.y = reveal.yaw;
    }
    this.model.visible = (idle && arrived) || revealing || !!this.flight;
    this.halo.visible = this.model.visible;
    this.halo.position.copy(this.model.position);
    this.halo.material.opacity = this.model.visible ? this.model.scale.x : 0;
    this.ring.visible = idle && arrived;
    this.ring.position.set(x, FLOOR + .065, z);

    const burst = this.flight && 1 - this.model.scale.x;
    this.sparkles.forEach((sparkle, i) => {
      sparkle.visible = idle ? arrived && i < 4 : !!this.flight;
      if (!sparkle.visible) return;
      const angle = i * twoPi / this.sparkles.length + (idle ? time : 0);
      const radius = idle ? .32 : .14 + burst * .68;
      const origin = idle ? this.model.position : this.flight.from;
      const lift = idle ? .14 * Math.sin(time * 3 + i) : burst * (.32 + .09 * (i % 3));
      sparkle.position.set(origin.x + Math.cos(angle) * radius, origin.y + lift,
        origin.z + Math.sin(angle) * radius);
      sparkle.scale.setScalar(idle ? .7 + .3 * Math.sin(time * 4 + i) : 1 - burst);
    });

    // Remote.set replaces the tag's text whenever a pose arrives.
    if (remote?.tag){
      if (this.marker.parentNode !== remote.tag) remote.tag.append(this.marker);
    } else if (this.marker.parentNode) this.marker.remove();
    if (local && !this.flight && this.slot.hidden){
      this.slot.hidden = false;
      this.slot.animate([{ transform: 'scale(.65)' }, { transform: 'scale(1.15)', offset: .65 },
        { transform: 'scale(1)' }], fx.keyHudPopMs);
    }
  }
}
