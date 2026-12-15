import { BossTalk } from './boss-talk.js';
import { BossAura } from './boss-aura.js';
import { auraAttack } from './boss-aura-logic.js';
import { cue, vibrate } from './audio.js';
import { finishBoss, showBossChest } from './chests.js';
// Beat          Rig_Medium clip
// Show-off      Skeletons_Taunt_Longer
// Idle / chase  Skeletons_Idle / Skeletons_Walking
// Bone / spin   Throw / Melee_2H_Attack_Spinning
// Dizzy         Sit_Floor_Idle, with wobble and orbiting stars
// Back hit      Jump_Full_Short, with a quick hop
// Cheer / sulk  Cheering / Sit_Floor_Down
// Defeat        Skeletons_Death, then Skeletons_Death_Pose
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TUNING } from '../../data/tuning.js';
import { clay } from '../../fx/materials.js';
import { BLOCK } from '../../world/voxel.js';
import { BossBrain, isBackHit, hitDamage, inArea, pickTarget } from './boss-logic.js';
import { puffAt } from './ambience.js';
import { bossUI, arenaCamera } from './intro.js';
import { updateVaultHp } from './vault-ui.js';
import { BOSS, BOSS_RADIUS, contains, FLOOR } from './layout.js';

const GOLD = '#FFC94D', BERRY = '#E5484D';
const CREAM = new THREE.Color('#F5E6D3');
const SUN = new THREE.Color(GOLD), AMBER = new THREE.Color('#F28C28');
const clips = {
  intro: 'Skeletons_Taunt_Longer', idle: 'Skeletons_Idle', walk: 'Skeletons_Walking',
  bone: 'Throw', spin: 'Melee_2H_Attack_Spinning', dizzy: 'Sit_Floor_Idle',
  back: 'Jump_Full_Short', cheer: 'Cheering', sulk: 'Sit_Floor_Down',
  stomp: 'Jump_Land', dead: 'Skeletons_Death', fallen: 'Skeletons_Death_Pose'
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yaw = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

function decal(geometry, color, opacity){
  geometry.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide
  }));
}

function telegraphEdge(event, width, border){
  if (event.move === 'spin') return new THREE.RingGeometry(event.r - border, event.r, 48);
  const rectangle = (path, x, y) => path.moveTo(-x, -y).lineTo(x, -y)
    .lineTo(x, y).lineTo(-x, y).closePath();
  const shape = rectangle(new THREE.Shape(), width / 2, event.len / 2);
  shape.holes.push(rectangle(new THREE.Path(), width / 2 - border, event.len / 2 - border));
  return new THREE.ShapeGeometry(shape);
}

function makeBone(){
  const bone = new THREE.Group(), material = clay('#F5E6D3');
  const shaft = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .45, 5, 12), material);
  shaft.rotation.z = Math.PI / 2;
  bone.add(shaft);
  const end = new THREE.SphereGeometry(.115, 12, 8);
  for (const x of [-.26, .26]) for (const y of [-.072, .072]){
    const knob = new THREE.Mesh(end, material);
    knob.position.set(x, y, 0); bone.add(knob);
  }
  bone.visible = false;
  return bone;
}

export class DungeonBoss {
  constructor(room, runeMaterials){
    this.room = room;
    this.g = room.game;
    this.T = TUNING.boss;
    this.V = TUNING.bossFx;
    this.scale = this.T.scale;
    this.hitRadius = this.V.touchRange * this.scale;
    const w = this.g.world;
    this.center = { x: w.wx(BOSS[0]), z: w.wx(BOSS[1]) };
    this.runeMaterials = runeMaterials;
    this.minions = [];
    this.model = new THREE.Group();
    this.model.scale.setScalar(this.scale);
    this.model.name = 'Bone Bud';
    this.figure = new THREE.Group();
    this.model.add(this.figure);
    const backArc = THREE.MathUtils.degToRad(this.T.backDeg);
    this.back = decal(new THREE.RingGeometry(1.15, 1.53, 48, 1, (Math.PI - backArc) / 2, backArc), GOLD, .35);
    this.back.scale.setScalar(this.scale);
    this.shadow = decal(new THREE.CircleGeometry(this.V.touchRange, 32), '#3A1F08', .35);
    this.shadow.scale.setScalar(this.scale);
    this.shadow.name = 'Bone Bud floor shadow';
    this.back.name = 'Bone Bud back zone';
    this.back.visible = false;
    this.bone = makeBone();
    this.bone.scale.setScalar(this.scale);
    this.stars = new THREE.Group();
    this.stars.visible = false;
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++){
      const a = i * Math.PI / 5, r = i % 2 ? .058 : .125;
      star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
    }
    star.closePath();
    const geometry = new THREE.ShapeGeometry(star);
    const material = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) this.stars.add(new THREE.Mesh(geometry, material));
    room.group.add(this.model, this.back, this.shadow, this.bone, this.stars);
    this.aura = new BossAura(room.group, TUNING.bossAura);
    this.aura.camera = this.g.camera;
    this.talk = new BossTalk(this);
    this.ui = bossUI(() => this.finishIntro(this.g.clock.elapsedTime));
    room.ringStart = t => {
      if (room.fight !== 'wait') return;
      room.fight = 'ring';
      this.ringAt = t;
    };
    this.brain = new BossBrain(this.T, Math.random, 1);
    this.recenter();
    this.ready = this.load();
    this.g.bus.on('balloon_down', ({ id }) => {
      if (room.fight === 'on' && this.brain.hp > 0){
        this.brain.balloons.add(id);
        this.react('cheer');
      }
    });
  }

  async load(){
    const loader = new GLTFLoader(), root = new URL('../../../assets/free/', import.meta.url);
    const [model, ...packs] = await Promise.all([
      loader.loadAsync(new URL('dungeon/bonebud.glb', root).href),
      ...['Special', 'General', 'CombatMelee', 'MovementBasic', 'Simulation'].map(
        pack => loader.loadAsync(new URL('anim/Rig_Medium_' + pack + '.glb', root).href))
    ]);
    this.figure.add(model.scene);
    this.model.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(this.figure, true);
    this.auraHeight = bounds.max.y - bounds.min.y;
    this.aura.bodyHalfWidth = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2;
    this.eyes = new Set();
    this.flashMaterials = new Map();
    model.scene.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.frustumCulled = false;
      for (const material of [o.material].flat()){
        material.fog = false;
        if (material.name === 'Orange eyes') this.eyes.add(material);
        if (material.name === 'Bone Bud B'){
          material.color.set(0xffffff);
          material.emissive.set(0x000000);
          this.flashMaterials.set(material, [material.emissive.clone(), material.emissiveIntensity]);
        }
      }
    });
    this.mixer = new THREE.AnimationMixer(model.scene);
    const actions = packs.flatMap(pack => pack.animations
      .filter(clip => Object.values(clips).includes(clip.name))
      .map(source => {
        const clip = source.clone();
        // Child translations target the stock skeleton, and the death clip
        // pulls some of its limbs apart. Keep the fitted joint offsets.
        clip.tracks = clip.tracks.filter(track => {
          const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
          return propertyName !== 'position' || nodeName === 'root' || nodeName === 'hips';
        });
        for (const track of clip.tracks){
          const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
          if (propertyName !== 'position') continue;
          const original = pack.scene.getObjectByName(nodeName);
          const fitted = model.scene.getObjectByName(nodeName);
          if (!original || !fitted?.isBone) continue;
          const offset = fitted.position.clone().sub(original.position);
          for (let i = 0; i < track.values.length; i += 3){
            track.values[i] += offset.x;
            track.values[i + 1] += offset.y;
            track.values[i + 2] += offset.z;
          }
        }
        return [clip.name, this.mixer.clipAction(clip)];
      }));
    this.actions = Object.fromEntries(actions);
    const introducing = this.room.fight === 'intro';
    this.play(introducing ? 'intro' : 'idle', !introducing);
  }

  play(beat, loop = false){
    const action = this.actions?.[clips[beat]];
    if (!action || action === this.action) return;
    action.reset().setEffectiveWeight(1).setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    if (this.action) action.crossFadeFrom(this.action, .12, false);
    action.play();
    this.action = action;
  }

  react(beat, fallback = this.V.reactSec){
    this.reaction = beat;
    const action = this.actions?.[clips[beat]];
    if (action && this.action === action) action.reset().play();
    this.reactFor = action?.getClip().duration || fallback;
    this.reactionDuration = this.reactFor;
  }

  party(){
    const { player, net } = this.g;
    return [{ ...player.body, id: net.on ? net.id : 'me', balloon: !!player.balloon },
      ...Array.from(net.remotes, ([id, remote]) => ({
        x: remote.pos.x, y: remote.pos.y, z: remote.pos.z, id, balloon: !!remote.balloon
      }))];
  }

  gate(open){
    const door = this.room.doors.bigDoor;
    if (open){ this.room.open('bigDoor'); return; }
    door.open = this.room.bigDoor.open = false;
    door.model.visible = true;
    for (const cell of door.cells) this.g.world.set(...cell, BLOCK.bedrock);
  }

  startIntro(t){
    const { room } = this;
    // Pull anyone still outside in before the gate occupies its collision cells.
    const player = this.g.player;
    if (!this.inRoom(player.body)) player.spawn(this.center.x, this.center.z - this.V.runeRadius);
    for (const m of this.runeMaterials) m.color.set(TUNING.dungeonFx.floorWarn ? BERRY : GOLD);
    this.gate(false);
    this.introAt = t;
    room.fight = 'intro';
    this.play('intro');
    void this.talk.start();
  }

  finishIntro(t){
    if (this.g.net.guest){
      this.ui.intro.hidden = true;
      return;
    }
    if (this.room.fight !== 'intro') return;
    const players = this.party().filter(p => this.inRoom(p)).length;
    this.brain = new BossBrain(this.T, Math.random, players);
    this.room.fight = 'on';
    this.g.track('boss_start', { players });
    this.startedAt = t;
    this.ui.intro.hidden = true;
    this.updateHp();
    this.ui.bar.hidden = false;
  }

  camera(camera, t){
    const fight = this.room.fight;
    const body = this.g.player.body;
    if ((fight !== 'intro' && fight !== 'on') || !this.inRoom(body)){
      if (this.cameraFrame){
        camera.zoom = this.arenaPreviousZoom;
        camera.updateProjectionMatrix();
        this.cameraFrame = null;
      }
      return;
    }
    if (!this.cameraFrame) this.arenaPreviousZoom = camera.zoom;
    // The game can change its base FOV on resize. Preserve the arena's effective FOV.
    const zoom = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) /
      Math.tan(THREE.MathUtils.degToRad(this.V.cameraFov / 2));
    if (camera.zoom !== zoom){
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const progress = fight === 'intro' ? (t - this.introAt) / this.V.introSec : 0;
    arenaCamera(camera, this, body, this.g.cam?.yaw ?? 0, progress, t);
    const left = (this.shakeUntil ?? 0) - performance.now();
    if (left > 0) camera.translateX(Math.sin(left * .21) * TUNING.dungeonFx.heavyShake *
      (left / TUNING.dungeonFx.bossFlashMs) ** 2);
  }

  inRoom(p){
    const [x, , z] = this.g.world.cellOf(p.x, FLOOR, p.z);
    return contains(this.room.roomById('boss'), x, z);
  }

  updateHp(){
    updateVaultHp(this.ui.hp, this.brain.hp, this.brain.maxHp);
  }

  clearTelegraph(){
    if (!this.telegraph) return;
    for (const mesh of this.telegraph.children){
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.telegraph.removeFromParent();
    this.telegraph.geometry.dispose();
    this.telegraph.material.dispose();
    this.telegraph = null;
  }

  clearMinions(){
    for (const m of this.minions){
      m.g.removeFromParent();
      const list = this.g.mobs.list, index = list.indexOf(m);
      if (index !== -1) list.splice(index, 1);
    }
    this.minions.length = 0;
  }

  recenter(){
    Object.assign(this, this.center, { face: Math.PI });
    this.model.position.set(this.x, FLOOR, this.z);
    this.model.rotation.y = this.face;
  }

  reset(reentryIds){
    this.talk.reset();
    this.aura.clear();
    this.brain = new BossBrain(this.T, Math.random, this.party().filter(p => this.inRoom(p)).length);
    this.brain.state = 'chase';
    this.lastHitBy = null;
    this.reactFor = this.puffFor = 0;
    this.flight = null;
    this.bone.visible = this.stars.visible = false;
    this.figure.position.y = this.figure.rotation.z = 0;
    this.clearTelegraph();
    this.clearMinions();
    this.recenter();
    this.updateHp();
    this.reentryIds = reentryIds;
    this.reentry = !!reentryIds || this.room.allBalloons();
    if (this.reentry) this.gate(true);
  }

  pose(){
    let tele;
    if (this.telegraph && this.brain.area){
      const { x, z } = this.brain.area;
      tele = { x, z, face: this.telegraph.rotation.y };
    }
    return { k: 'boss', x: this.x, z: this.z, fa: this.face, hp: this.brain.hp, max: this.brain.maxHp,
      st: this.room.fight, first: this.room.rewardFirst, mv: this.brain.move, brain: this.brain.state, gate: this.room.bigDoor.open,
      dialogue: this.talk.scene || { seq: this.talk.seq, kind: 'none' }, quizCoins: this.room.quizCoins,
      walk: this.walking, tele, cheer: this.cheerCount, minions: this.minions.map(m => [m.body.x, m.body.z, m.bossTarget?.id ?? null]) };
  }

  receivePose(pose){
    const { room, g } = this;
    if (!['wait', 'ring', 'intro', 'on', 'won'].includes(pose.st)) return;
    this.talk.receive(pose.dialogue);
    room.quizCoins = pose.quizCoins;
    if (['intro', 'chase', 'telegraph', 'bone', 'boneReturn', 'spin', 'dizzy', 'summon', 'hold', 'sulk', 'dead'].includes(pose.brain))
      this.brain.state = pose.brain;
    this.brain.maxHp = Math.max(1, pose.max);
    this.brain.hp = Math.max(0, Math.min(this.brain.maxHp, pose.hp));
    if (!this.brain.hp || pose.st === 'won') this.aura.clear();
    this.updateHp();
    if (!this.hostPose) Object.assign(this, { x: pose.x, z: pose.z, face: pose.fa });
    if (pose.st !== room.fight){
      if (pose.st === 'intro' && this.hostPose){
        if (!this.inRoom(g.player.body)) g.player.spawn(this.center.x, this.center.z - this.V.runeRadius);
        this.ui.intro.hidden = true;
        this.ui.intro.removeAttribute('data-card');
        this.introAt = g.clock.elapsedTime;
      } else this.ui.intro.hidden = true;
      if (pose.st === 'won'){
        room.roomById('boss').cleared = true;
        room.resetBalloon();
        if (room.fight === 'intro' || room.fight === 'on') showBossChest(room, pose.first);
      }
    }
    if (pose.brain === 'sulk' && this.hostPose?.brain !== 'sulk') cue(g, 'sulk');
    if (pose.cheer > (this.hostPose?.cheer ?? 0)) cue(g, 'cheer');
    room.fight = pose.st;
    this.hostPose = pose;
    if (pose.minions.length < this.minions.length) this.clearMinions();
    for (const [x, z] of pose.minions.slice(this.minions.length, this.T.minions)){
      const spawn = this.inRoom({ x, z }) ? { x, z } : this.center;
      const [cx, , cz] = g.world.cellOf(spawn.x, FLOOR, spawn.z);
      const m = g.mobs.add(cx, cz, { kind: 'bonelet', respawn: 1e9 });
      if (m){ cue(g, 'minion', this.minions.length); this.minions.push(m); }
    }
    this.minions.forEach((m, i) => {
      const id = pose.minions[i]?.[2];
      const pos = id === g.net.id ? g.player.body : (g.net.remotes.get(id)?.s ?? m.body);
      m.bossTarget = id ? { id, x: pos.x, z: pos.z } : null;
    });
    for (const material of this.runeMaterials) material.color.set(TUNING.dungeonFx.floorWarn && ['intro', 'on'].includes(pose.st) ? BERRY : GOLD);
    if (pose.gate !== room.bigDoor.open) this.gate(pose.gate);
    this.ui.bar.hidden = pose.st !== 'on' || !this.inRoom(g.player.body);
    const tele = pose.tele;
    if (tele && ['bone', 'spin'].includes(pose.mv)){
      const pass = pose.brain === 'boneReturn' ? 2 : 1;
      const stamp = [pose.mv, tele.x, tele.z, tele.face, pass].join(',');
      if (stamp !== this.teleStamp){
        this.teleStamp = stamp;
        this.handle({ type: 'tele', move: pose.mv, ...tele, pass, r: this.T.spinRange, len: this.T.boneRange }, []);
      }
    } else {
      this.teleStamp = null;
      this.clearTelegraph();
    }
  }

  receiveAttack(move, x, z, face, pass, seq){
    if (this.room.fight !== 'on' || this.talk.paused || !['bone', 'spin'].includes(move)) return;
    if (seq > 0){
      if (seq <= (this.attackReceived ?? 0)) return;
      this.attackReceived = seq;
    }
    const area = move === 'spin' ? { x, z, r: this.T.spinRange } :
      { x, z, face, len: this.T.boneRange, w: this.T.boneWidth };
    this.handle({ type: 'attack', move, area, pass: pass === 2 ? 2 : 1 }, this.party());
  }

  hitEffect(back, heavy, local){
    this.g.sound.mobHit('boss');
    if (back) cue(this.g, 'back');
    if (!heavy && !back) return;
    const T = TUNING.dungeonFx, now = performance.now();
    this.flashUntil = now + T.bossFlashMs;
    if (!local) return;
    this.freezeUntil = now + T.heavyFreezeMs;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.shakeUntil = this.flashUntil;
    vibrate(this.g, T.heavyVibrateMs);
  }

  hitFrom(amount, from, who, bonus = 1, charged = who === 'me' && this.g.player.action?.level > 0){
    if (this.room.fight !== 'on' || this.talk.paused || this.reentry || this.brain.hp <= 0 || !(amount > 0)) return { dmg: 0, back: false };
    const back = this.brain.state === 'dizzy' && isBackHit(this, from, this.T.backDeg);
    if (this.g.net.guest){
      this.g.net.send({ k: 'bhit', dmg: amount, x: from.x, z: from.z, b: bonus, charged });
      this.hitEffect(back, charged, true);
      return { dmg: amount, back };
    }
    const dmg = hitDamage(this.T, amount, back, bonus, this.brain.state);
    this.lastHitBy = who === 'me' && this.g.net.on ? this.g.net.id : who;
    const pos = new THREE.Vector3(this.x, FLOOR + 1.7 * this.scale, this.z);
    this.g.floaters.add(pos, '-' + dmg, back ? 'boss-back' : 'dmg');
    this.hitEffect(back, charged, who === 'me');
    if (this.g.net.host) this.g.net.send({ k: 'bhfx', id: this.lastHitBy, back, charged,
      seq: this.hitSeq = (this.hitSeq ?? 0) + 1 });
    if (back){
      this.g.floaters.add(pos.clone().add(new THREE.Vector3(0, .38 * this.scale, 0)), 'ตีหลัง! / Back hit!', 'boss-back');
      this.react('back');
    }
    const party = this.party();
    for (const event of this.brain.hurt(dmg)) this.handle(event, party);
    this.updateHp();
    if (this.brain.hp > 0) this.talk.hit(this.g.clock.elapsedTime);
    else if (this.talk.bag) this.talk.zero();
    return { dmg, back };
  }

  handle(event, party){
    const { g, room, T } = this;
    if (event.type === 'tele'){
      this.talk.cancelLine();
      this.clearTelegraph();
      const spin = event.move === 'spin';
      cue(g, spin ? 'spinWarn' : event.pass === 2 ? 'returnWarn' : 'throwWarn');
      this.telegraph = decal(spin ? new THREE.CircleGeometry(event.r, 48) :
        new THREE.PlaneGeometry(T.boneWidth, event.len), BERRY, this.V.teleOpacityMin);
      const edge = decal(telegraphEdge(event, T.boneWidth, this.V.teleEdgeWidth), '#FFAD83', 1);
      edge.renderOrder = 2;
      this.telegraph.add(edge);
      if (!spin){
        const width = T.boneWidth / 3, length = width * 2;
        const arrow = new THREE.Shape().moveTo(-width, length).lineTo(width, length)
          .lineTo(0, -length).closePath();
        for (const fraction of [-.25, 0, .25]){
          const marker = decal(new THREE.ShapeGeometry(arrow), GOLD, 1);
          marker.position.z = event.len * fraction;
          marker.rotation.y = event.pass === 2 ? Math.PI : 0;
          marker.renderOrder = 3;
          this.telegraph.add(marker);
        }
      }
      const offset = spin ? 0 : event.len / 2;
      this.telegraph.name = 'Bone Bud attack telegraph';
      this.telegraph.visible = !!TUNING.dungeonFx.floorWarn;   // hidden until the GPT art pass (owner 2026-12-09); timing and sounds stay
      this.telegraph.position.set(event.x + Math.sin(event.face) * offset, FLOOR + .065, event.z + Math.cos(event.face) * offset);
      this.telegraph.rotation.y = event.face;
      this.face = event.face;
      room.group.add(this.telegraph);
    } else if (event.type === 'attack'){
      cue(g, event.move === 'spin' ? 'spin' : event.pass === 2 ? 'throwReturn' : 'throwOut');
      if (g.net.host) g.net.send({ k: 'batt', mv: event.move, x: event.area.x, z: event.area.z,
        fa: event.area.face, pass: event.pass, seq: this.attackSeq = (this.attackSeq ?? 0) + 1 });
      this.clearTelegraph();
      this.react(event.move);
      const local = party[0];
      if (!local.balloon && this.inRoom(local) && inArea(event.area, local))
        g.player.hurt(event.move === 'bone' ? T.boneDmg : T.spinDmg, 'boss_' + event.move);
      if (event.move === 'bone') this.flight = { area: event.area, pass: event.pass, age: 0 };
    } else if (event.type === 'summon'){
      const spawnRadius = BOSS_RADIUS / 2;
      for (let i = 0; i < event.n; i++){
        const a = i * Math.PI * 2 / event.n, w = g.world;
        const [x, , z] = w.cellOf(this.center.x + Math.sin(a) * spawnRadius, FLOOR,
          this.center.z + Math.cos(a) * spawnRadius);
        const m = g.mobs.add(x, z, { kind: 'bonelet', respawn: 1e9 });
        if (m){ cue(g, 'minion', this.minions.length); this.minions.push(m); }
      }
    } else if (event.type === 'cheer'){
      if (this.brain.hp > 0){
        this.react('cheer');
        this.cheerCount = (this.cheerCount ?? 0) + 1;
        cue(g, 'cheer');
      }
    } else if (event.type === 'sulk'){
      this.aura.clear();
      cue(g, 'sulk');
      this.react('sulk');
      this.clearTelegraph();
      this.flight = null;
      this.clearMinions();
    } else if (event.type === 'dead'){
      this.aura.clear();
      this.react('dead');
      room.fight = 'won';
      room.roomById('boss').cleared = true;
      this.gate(true);
      this.ui.bar.hidden = true;
      this.clearMinions();
      room.resetBalloon();
      finishBoss(room, g.clock.elapsedTime - this.startedAt);
      g.track('boss_win', { time: Math.max(0, g.clock.elapsedTime - this.startedAt) });
    }
  }

  separatePlayer(){
    const { player, world } = this.g, body = player.body;
    if (player.balloon || !this.inRoom(body)) return false;
    const range = this.hitRadius + body.r;
    const d = distance(this, body);
    const contact = range + Number.EPSILON * Math.max(Math.abs(this.x), Math.abs(this.z), range);
    if (d > contact) return false;
    if (d < range){
      const angle = d ? yaw(this, body) : this.face;
      // Try sliding along the boundary if the direct push would put the body in a wall.
      for (const turn of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI]){
        const x = this.x + Math.sin(angle + turn) * range;
        const z = this.z + Math.cos(angle + turn) * range;
        if (body.hits(world, x, body.y, z)) continue;
        body.x = x;
        body.z = z;
        if (player.root) Object.assign(player.root.position, { x, z });
        break;
      }
    }
    return true;
  }

  update(dt, t){
    const { room, T, V } = this, party = this.party();
    this.talk.tick(t);
    if (this.talk.paused){
      this.walking = false;
      this.draw(dt, t, false);
      return;
    }
    if (this.g.net.guest){
      const pose = this.hostPose;
      if (pose){
        const mix = Math.min(1, dt * 20);
        this.x = THREE.MathUtils.lerp(this.x, pose.x, mix);
        this.z = THREE.MathUtils.lerp(this.z, pose.z, mix);
        const turn = pose.fa - this.face;
        this.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * mix;
        if (room.fight === 'on' && this.brain.hp > 0 && this.separatePlayer() && T.touchDmg > 0)
          this.g.player.hurt(T.touchDmg, 'boss_touch', this);
      }
      this.draw(dt, t, pose?.walk);
      return;
    }
    const insideRune = p => !p.balloon && Math.abs(p.y - FLOOR) < 1.5 && distance(p, this.center) <= V.runeRadius;
    let walking = false;
    if (room.fight === 'wait'){
      if (room.bigDoor.open && party.some(insideRune)) room.ringStart(t);
    } else if (room.fight === 'ring'){
      if (party.every(insideRune) || t - this.ringAt >= TUNING.dungeon.ringSec) this.startIntro(t);
    } else if (room.fight === 'on'){
      if (this.reentry){
        const returning = this.reentryIds ? party.filter(p => this.reentryIds.has(p.id)) : party;
        if ((returning.length ? returning : party).every(p => this.inRoom(p))){
          this.gate(false);
          this.reentry = false;
          const players = party.filter(p => this.inRoom(p)).length;
          this.brain = new BossBrain(T, Math.random, players);
          this.updateHp();
        }
      }
      const active = party.filter(p => this.inRoom(p));
      if (!this.reentry){
        const minionsAlive = this.minions.some(m => !m.dead);
        for (const e of this.brain.step(dt, { boss: this, players: active, lastHitBy: this.lastHitBy, minionsAlive }))
          this.handle(e, party);
      }
      if (!['telegraph', 'boneReturn', 'spin'].includes(this.brain.state)) this.clearTelegraph();
      const targetId = pickTarget(this, active, this.lastHitBy);
      const target = active.find(p => p.id === targetId);
      if (target && !this.reentry && this.brain.state === 'chase'){
        const d = distance(this, target);
        const step = Math.min(this.brain.speed * dt, d - this.hitRadius - (target.r ?? this.g.player.body.r));
        if (d > T.spinRange && step > 0){
          this.face = yaw(this, target);
          const x = this.x + Math.sin(this.face) * step;
          const z = this.z + Math.cos(this.face) * step;
          if (active.every(p => p.balloon || p === target ||
              distance({ x, z }, p) >= this.hitRadius + (p.r ?? this.g.player.body.r))){
            this.x = x;
            this.z = z;
            walking = true;
          }
        }
      }
      const alive = active.filter(p => !p.balloon);
      this.minions.forEach((m, i) => { m.bossTarget = alive[i % alive.length] || null; });
    }
    if (this.brain.hp > 0 && (room.fight === 'intro' || room.fight === 'on') &&
        this.separatePlayer() && room.fight === 'on' && T.touchDmg > 0)
      this.g.player.hurt(T.touchDmg, 'boss_touch', this);
    this.walking = walking;
    this.draw(dt, t, walking);
  }

  draw(dt, t, walking){
    const { brain, room, V } = this;
    this.reactFor = Math.max(0, this.reactFor - dt);
    const reaction = this.reactFor > 0 ? this.reaction : '';
    const dizzy = brain.state === 'dizzy';
    const stomping = brain.state === 'summon';
    if (stomping && this.drawnState !== 'summon'){
      this.stompAt = t;
      cue(this.g, 'summon');
      puffAt(this.x, this.z, this.scale);
    }
    if (dizzy && this.drawnState !== 'dizzy') cue(this.g, 'dizzy');
    this.drawnState = brain.state;
    const now = performance.now();
    for (const [material, [color, intensity]] of this.flashMaterials ?? []){
      const flash = now < this.flashUntil;
      material.emissive.copy(flash ? CREAM : color);
      material.emissiveIntensity = flash ? 1 : intensity;
    }
    const phase = stomping ? THREE.MathUtils.clamp((t - this.stompAt) / this.T.phase2PauseSec, 0, 1) :
      Number(brain.summoned || (this.g.net.guest && this.minions.length > 0));
    for (const material of this.eyes ?? []){
      material.color.copy(SUN).lerp(AMBER, phase);
      material.emissive.copy(material.color);
    }
    const beat = room.fight === 'intro' ? 'intro' : stomping ? 'stomp' : reaction ||
      (brain.state === 'dead' ? 'fallen' : brain.state === 'sulk' ? 'sulk' : dizzy ? 'dizzy' : walking ? 'walk' : 'idle');
    const frozen = now < this.freezeUntil;
    if (!frozen) this.model.position.set(this.x, FLOOR, this.z);
    const auraVisible = this.auraHeight > 0 && this.model.visible && brain.hp > 0 &&
      (room.fight === 'intro' || room.fight === 'on');
    this.aura.update(dt, this.model, this.auraHeight, auraVisible,
      auraAttack(brain.state) || reaction === 'bone' || reaction === 'spin');
    if (frozen) return;
    this.play(beat, ['idle', 'dizzy', 'walk', 'fallen'].includes(beat));
    this.mixer?.update(dt);
    // The intro shows off to whoever is watching: on every device he faces that device's player (looks only, no game effect).
    this.model.rotation.y = room.fight === 'intro' ? yaw(this, this.g.player.body) : this.face;
    this.figure.position.y = reaction === 'back' ? Math.sin(Math.PI * Math.min(1, this.reactFor / this.reactionDuration)) * .25 : 0;
    this.figure.rotation.z = dizzy && !reaction ? Math.sin(t * 12) * .13 : 0;
    this.shadow.position.set(this.x, FLOOR + .03, this.z);
    this.back.position.set(this.x, FLOOR + .059, this.z);
    this.back.rotation.y = this.face;
    this.back.visible = room.fight === 'on' && dizzy;
    this.stars.visible = dizzy;
    if (dizzy) this.stars.children.forEach((star, i) => {
      const a = t * 5 + i * Math.PI * 2 / 3;
      star.position.set(this.x + Math.sin(a) * .49 * this.scale, FLOOR + (1.8 + Math.sin(a * 2) * .08) * this.scale,
        this.z + Math.cos(a) * .49 * this.scale);
      star.scale.setScalar(this.scale);
      star.quaternion.copy(this.g.camera.quaternion);
    });
    if (this.telegraph){
      const pulse = (1 + Math.sin(t * V.telePulseRate)) / 2;
      this.telegraph.material.opacity = THREE.MathUtils.lerp(V.teleOpacityMin, V.teleOpacityMax, pulse);
    }
    this.bone.visible = !!this.flight;
    if (this.flight){
      const f = this.flight, a = f.area;
      f.age += dt;
      const u = Math.min(1, f.age / this.T.restSec);
      const along = a.len * (f.pass === 1 ? u : 1 - u);
      this.bone.position.set(a.x + Math.sin(a.face) * along, FLOOR + (.8 + Math.sin(u * Math.PI) * .55) * this.scale,
        a.z + Math.cos(a.face) * along);
      this.bone.rotation.set(0, a.face, t * 19);
      if (u === 1 && (f.pass === 2 || !['bone', 'boneReturn'].includes(brain.state))) this.flight = null;
    }
    this.puffFor = Math.max(0, (this.puffFor || 0) - dt);
    if ((walking || reaction === 'spin') && this.puffFor === 0){
      puffAt(this.x, this.z, 1.6 * this.scale);
      this.puffFor = TUNING.dungeonFx.puffInterval;
    }
  }
}
