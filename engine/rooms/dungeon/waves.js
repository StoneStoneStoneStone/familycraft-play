import { cue } from './audio.js';
import * as THREE from 'three';
import { eyes } from '../../entity/things.js';
import { TUNING } from '../../data/tuning.js';
import { FLOOR, contains } from './layout.js';
import { lineTo, pointOnRun } from './wave-geometry.js';

const spots = {
  m1: [
    [['jelly', 18, 17], ['jelly', 22, 19]],
    [['spiky', 18, 20], ['spiky', 22, 17]]
  ],
  m2: [
    [['beetle', 4, 28]],
    [['beetle', 4, 30], ['beetle', 10, 26], ['jelly', 8, 30]]
  ]
};
const plane = new THREE.PlaneGeometry(1, 1);
const ring = new THREE.RingGeometry(.88, 1, 32);
const chevron = new THREE.Shape();
chevron.moveTo(-.35, -.19); chevron.lineTo(0, .16); chevron.lineTo(.35, -.19);
chevron.lineTo(0, -.04); chevron.closePath();
const directionMark = new THREE.ShapeGeometry(chevron).rotateZ(Math.PI);
const cream = new THREE.MeshBasicMaterial({ color: '#F5E6D3', toneMapped: false });
const berry = new THREE.MeshBasicMaterial({ color: '#E5484D', toneMapped: false });
const mix = THREE.MathUtils.lerp;

function makeWarning(group, kind){
  const strip = new THREE.Group();
  for (const [material, width, level] of [[cream, 1, .001], [berry, .84, .004]]){
    const band = new THREE.Mesh(plane, material);
    band.rotation.x = -Math.PI / 2;
    band.position.y = level;
    band.scale.set(width, material === berry ? .93 : 1, 1);
    strip.add(band);
  }
  const direction = new THREE.Mesh(directionMark, cream);
  direction.rotation.x = -Math.PI / 2;
  direction.position.set(0, .007, .2);
  strip.add(direction);
  strip.name = 'Dungeon wave warning';
  strip.visible = false;
  group.add(strip);
  let outline;
  if (kind === 'spiky'){
    outline = new THREE.Mesh(ring, berry);
    outline.rotation.x = -Math.PI / 2;
    outline.visible = false;
    group.add(outline);
  }
  return { strip, outline };
}

export class DungeonWaves {
  constructor(room, tintSpiky){
    this.room = room;
    this.game = room.game;
    const { mobs, world } = this.game;
    this.critters = [];
    this.rooms = Object.fromEntries(Object.entries(spots).map(([id, waves]) => {
      const area = room.roomById(id);
      const roster = waves.map(slots => slots.map(([kind, x, z]) => {
        const mob = mobs.add(x, z, { kind, respawn: Infinity });
        const [x0, z0, x1, z1] = area.box.map(n => world.wx(n));
        const inset = mob.body.r + .02;
        const slot = { mob, box: [x0 - .5 + inset, z0 - .5 + inset, x1 + .5 - inset, z1 + .5 - inset],
          ...makeWarning(room.group, kind), phase: 'seek', cue: 0 };
        if (kind === 'spiky'){
          const onUpgrade = mob.g.userData.onUpgrade;
          mob.g.userData.onUpgrade = () => { onUpgrade(); tintSpiky(mob); };
          tintSpiky(mob);
        }
        if (kind === 'beetle'){
          mob.maxHp = mob.hp = TUNING.dungeonWaves.redHp;
          eyes(mob, true);
        }
        this.critters.push(mob);
        mobs.kill(mob);
        return slot;
      }));
      return [id, { area, roster, wave: -1, active: [], rest: null }];
    }));
    this.slots = Object.values(this.rooms).flatMap(state => state.roster.flat());
    this.cueTime = 0;
    this.sendTime = 0;
    this.damageID = 0;
    // Keep the normal list and indexed damage/pose protocol. Only replace wave AI in this room.
    const update = mobs.update.bind(mobs);
    mobs.update = dt => {
      const all = mobs.list;
      mobs.list = all.slice(this.critters.length);
      try { update(dt); }
      finally { mobs.list = all; }
      if (this.game.net.guest){
        for (const { mob } of this.slots){
          if (mob.dead || !mob.net) continue;
          const blend = Math.min(1, dt * 10);
          for (const [i, axis] of ['x', 'y', 'z'].entries()) mob.body[axis] = mix(mob.body[axis], mob.net[i], blend);
          mob.g.position.set(mob.body.x, mob.body.y, mob.body.z);
          mob.g.rotation.y = mob.net[3];
        }
      } else this.step(dt);
      for (const slot of this.slots) if (!slot.mob.dead) this.pose(slot, dt);
    };
  }

  party(){
    const { player, net } = this.game;
    const party = [...net.remotes.values()].filter(r => r.s && !r.balloon).map(r => [r.id, r.s]);
    if (!player.balloon) party.unshift([net.on ? net.id : 'me', player.body]);
    return party;
  }

  inRoom(area, pos){
    const [x, , z] = this.game.world.cellOf(pos.x, FLOOR, pos.z);
    return contains(area, x, z) && Math.abs(pos.y - FLOOR) < 2;
  }

  selected(state, wave){
    const T = TUNING.dungeonWaves, large = state.large;
    const count = state.area.id === 'm1'
      ? wave === 0 ? (large ? T.largeJellies : T.smallJellies) : (large ? T.largeSpikies : T.smallSpikies)
      : wave === 0 ? T.firstReds : (large ? T.largeReds : T.smallReds);
    const slots = state.roster[wave];
    if (state.area.id === 'm2' && wave === 1)
      return [...slots.slice(0, 2).slice(0, count), ...slots.slice(2).slice(0, T.mixedJellies)];
    return slots.slice(0, count);
  }

  spawn(state){
    state.wave++;
    cue(this.game, 'wave');
    state.active = this.selected(state, state.wave);
    for (const slot of state.active){
      this.game.mobs.place(slot.mob);
      const { body, g } = slot.mob;
      g.position.set(body.x, body.y, body.z);
      if (slot.mob.kind === 'beetle'){
        this.cue(slot, 'pop');
        this.cueTime = Math.max(this.cueTime, TUNING.dungeonWaves.cueGapSec);
      }
    }
  }

  step(dt){
    const T = TUNING.dungeonWaves, { net } = this.game;
    const party = this.party();
    this.cueTime -= dt;
    for (const state of Object.values(this.rooms)){
      if (state.area.cleared) continue;
      const inside = party.filter(([, p]) => this.inRoom(state.area, p));
      if (state.wave < 0){
        if (inside.length){
          state.large = 1 + [...net.remotes.values()].filter(r => r.s).length >= T.largeParty;
          this.spawn(state);
        }
      } else if (state.rest !== null){
        state.rest -= dt;
        if (state.rest <= 0){
          state.rest = null;
          this.spawn(state);
        }
      } else if (state.active.every(({ mob }) => mob.dead)){
        if (state.wave + 1 < state.roster.length){
          state.rest = T.waveRestSec;
          cue(this.game, 'clear');
        }
        else this.room.receiveDoor(state.area.id);
      }
      for (const slot of state.active) if (!slot.mob.dead) this.move(slot, inside, dt);
    }
    if (net.host && net.remotes.size && (this.sendTime -= dt) <= 0){
      this.sendTime = .1;
      net.send({ k: 'dWaves', cues: this.slots.map(s => [s.cue, s.event, s.phase, s.line]),
        rests: Object.values(this.rooms).map(s => [s.rest, s.rest > 0 ? this.selected(s, s.wave + 1).length : 0, s.wave]) });
    }
  }

  move(slot, inside, dt){
    const T = TUNING.dungeonWaves, { mob, box } = slot, { body } = mob;
    const [x0, z0, x1, z1] = box;
    const red = mob.kind === 'beetle';
    const reach = red ? T.redChargeCells : mob.kind === 'jelly' ? T.jellyLeapCells : T.spikyRushCells;
    const target = inside.reduce((best, [, p]) => {
      const d = Math.hypot(p.x - body.x, p.z - body.z);
      return d < best.d ? { p, d } : best;
    }, { d: Infinity });
    slot.time = (slot.time ?? 0) - dt;
    body.vx = body.vz = 0;
    if (slot.phase === 'seek'){
      if (target.d <= reach && this.cueTime <= 0){
        slot.line = lineTo(body, { ...target.p, face: mob.g.rotation.y }, reach, box);
        slot.phase = 'warn';
        slot.time = red ? T.redWarnSec : mob.kind === 'jelly' ? T.jellyWarnSec : T.spikyWarnSec;
        this.cueTime = T.cueGapSec;
        this.cue(slot, 'warn');
      } else {
        const goal = target.p || { x: mob.home[0], z: mob.home[1] };
        const dx = goal.x - body.x, dz = goal.z - body.z, d = Math.hypot(dx, dz);
        if (d > body.r){
          const step = Math.min(d, mob.K.speed * dt) / d;
          body.vx = dx * step / dt; body.vz = dz * step / dt;
          mob.g.rotation.y = Math.atan2(dx, dz);
        }
      }
    } else if (slot.phase === 'warn'){
      if (slot.time <= 0){
        slot.phase = 'charge';
        slot.progress = 0;
        slot.hit = new Set();
        if (mob.kind === 'jelly') body.vy = T.jellyLeapLift;
        this.cue(slot, 'charge');
      }
    } else if (slot.phase === 'charge'){
      const [ax, az, bx, bz] = slot.line;
      const length = Math.hypot(bx - ax, bz - az);
      slot.progress = length ? Math.min(1, slot.progress + dt * (red ? T.redChargeSpeed : mob.K.speed * T.waveRushSpeedFactor) / length) : 1;
      const x = mix(ax, bx, slot.progress), z = mix(az, bz, slot.progress);
      for (const [id, p] of inside){
        if (slot.hit.has(id) || Math.abs(body.y - p.y) >= T.waveHitHeight ||
            !pointOnRun(p, body.x, body.z, x, z, body.r + this.game.player.body.r)) continue;
        slot.hit.add(id);
        this.damage(id, red);
      }
      body.x = x; body.z = z;
      if (slot.progress === 1){
        slot.phase = 'rest';
        slot.time = red ? T.redRestSec : T.cueGapSec;
        if (red) this.cue(slot, 'land');
      }
    } else if (slot.time <= 0) slot.phase = 'seek';

    if (slot.phase === 'warn' || slot.phase === 'charge'){
      body.kx = body.kz = 0;
      mob.g.rotation.y = slot.line[4];
    }
    body.step(this.game.world, dt);
    body.x = THREE.MathUtils.clamp(body.x, x0, x1);
    body.z = THREE.MathUtils.clamp(body.z, z0, z1);
    mob.g.position.set(body.x, body.y, body.z);
  }

  pose(slot, dt){
    const { mob } = slot;
    if (mob.kind === 'beetle') eyes(mob, true);
    const squash = slot.phase === 'warn' ? .82 : 1;
    const flash = mob.flash > 0 ? 1.2 : 1;
    mob.flash -= dt;
    mob.g.scale.set(flash / Math.sqrt(squash), flash * squash, flash / Math.sqrt(squash));
  }

  damage(id, red){
    const { net } = this.game;
    const amount = red ? TUNING.dungeonWaves.redHeartDamage : TUNING.dungeonWaves.waveRushDamage;
    if (id === (net.on ? net.id : 'me')) this.receiveImpact(amount);
    else net.send({ k: 'dWaveHit', id, amount, seq: ++this.damageID });
  }

  receiveImpact(amount, seq){
    if (seq !== undefined){
      if (!Number.isInteger(seq) || seq <= (this.lastImpact ?? 0)) return;
      this.lastImpact = seq;
    }
    const { player } = this.game;
    if (!player.balloon) player.hurt(amount, 'critter');
  }

  cue(slot, event){
    slot.cue++;
    slot.event = event;
    this.play(slot);
  }

  play({ mob, event }){
    const { player, particles } = this.game;
    if (Math.hypot(player.body.x - mob.body.x, player.body.z - mob.body.z) > TUNING.dungeonFx.fogFar) return;
    if (event === 'pop') particles.burst(mob.g.position, { color: '#F5E6D3', n: 10, speed: 2 });
    const warning = mob.kind === 'jelly' ? 'jellyWarn' : mob.kind === 'spiky' ? 'spikyWarn' : 'redWarn';
    const sound = { pop: 'scrape', warn: warning, charge: 'charge', land: 'bump' }[event];
    if (sound) this.room.audio.mob(sound);
  }

  receive({ cues, rests }){
    if (!Array.isArray(cues) || !Array.isArray(rests)) return;
    this.slots.forEach((slot, i) => {
      const data = cues[i];
      if (!Array.isArray(data)) return;
      const [cue, event, phase, line] = data;
      slot.phase = phase;
      slot.line = Array.isArray(line) && line.length === 5 && line.every(Number.isFinite) ? line : null;
      if (cue > slot.cue){
        slot.cue = cue; slot.event = event;
        this.play(slot);
      }
    });
    Object.values(this.rooms).forEach((state, i) => {
      const [rest, remaining, wave] = rests[i] || [0, 0];
      if (wave > state.wave) cue(this.game, 'wave');
      if (rest > 0 && !(state.rest > 0)) cue(this.game, 'clear');
      state.rest = rest; state.remaining = remaining;
      if (Number.isInteger(wave)) state.wave = wave;
    });
  }

  showCues(){
    const { player, hud, net } = this.game;
    for (const { strip, outline, line, phase, mob } of this.slots){
      strip.visible = !!TUNING.dungeonFx.floorWarn && !!line && !mob.dead && phase === 'warn';
      if (outline) outline.visible = strip.visible;
      if (!strip.visible) continue;
      const [x, z, endX, endZ, angle] = line;
      if (outline){
        outline.position.set(x, FLOOR + .042, z);
        outline.scale.setScalar(TUNING.dungeonWaves.spikyRushCells);
      }
      strip.position.set((x + endX) / 2, FLOOR + .045, (z + endZ) / 2);
      strip.rotation.y = angle;
      strip.scale.set(mob.body.r * 2, 1, Math.max(.12, Math.hypot(endX - x, endZ - z)));
    }
    const rest = Object.values(this.rooms).find(s => s.rest > 0 && this.inRoom(s.area, player.body));
    if (rest && rest !== this.lastRest){
      const n = net.guest ? rest.remaining : this.selected(rest, rest.wave + 1).length;
      hud.say(`เหลือ ${n} ตัว / ${n} left`, rest.rest * 1000);
    }
    this.lastRest = rest;
  }
}
