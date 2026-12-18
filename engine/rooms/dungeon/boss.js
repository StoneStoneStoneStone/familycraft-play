import { CombatFx, reducedCombatMotion, warningMaterial } from '../../ui/combat-fx.js';
import { advanceChain, crossings, LinePicker } from '../../ui/combat-fx-logic.js';
import { i18n } from '../../core/i18n.js';
import { BossTalk } from './boss-talk.js';
import { BossAura } from './boss-aura.js';
import { auraAttack } from './boss-aura-logic.js';
import { strike, attack, windup, hurtFeedback } from './boss-punch.js';
import { cue, vibrate } from './audio.js';
import { finishBoss, showBossChest } from './chests.js';
import { clips, bossMotion } from './boss-motion.js';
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
const CREAM = new THREE.Color('#F5E6D3'), BERRY_LIGHT = new THREE.Color(BERRY);
const SUN = new THREE.Color(GOLD), AMBER = new THREE.Color('#F28C28');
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
    const P = TUNING.bossPunch;
    this.rim = new THREE.PointLight(BERRY, 0, P.rimRange * this.scale);
    this.rim.position.set(0, P.rimHeight, -P.rimBehind);
    this.model.add(this.rim);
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
    this.combat = new CombatFx({
      bar: this.ui.bar,
      language: (th, en) => i18n.lang === 'en' ? en : th,
      bust: face => 'img/npc/bonebud/' + face + '.webp',
      project: point => this.project(point)
    });
    this.resetCombat();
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
      loader.loadAsync(new URL('anim/BoneBud_Custom.glb', root).href).catch(() => ({ animations: [] })),
      ...['Special', 'General', 'CombatMelee', 'MovementBasic', 'Simulation'].map(
        pack => loader.loadAsync(new URL('anim/Rig_Medium_' + pack + '.glb', root).href))
    ]);
    this.figure.add(model.scene);
    this.joints = [];
    model.scene.traverse(node => {
      if (node.isBone && /^(hand|forearm)[._ -]/i.test(node.name)) this.joints.push(node);
    });
    this.joints = this.joints.slice(0, 2);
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
    // Death_Pose is half a rig unit forward of the fitted death endpoint.
    // Keep the last root/hips translations while holding the static rotations.
    const fallen = this.actions[clips.fallen].getClip();
    for (const track of this.actions[clips.dead].getClip().tracks){
      if (!track.name.endsWith('.position')) continue;
      fallen.tracks.find(t => t.name === track.name)?.values.set(track.values.slice(-3));
    }
    const introducing = this.room.fight === 'intro';
    this.play(introducing ? 'intro' : 'idle', !introducing);
  }

  play(beat, loop = false, time){
    const action = this.actions?.[clips[beat]];
    if (!action) return;
    const M = TUNING.bossMotion;
    if (action !== this.action || this.beat !== beat){
      const fade = beat === 'dead' || this.beat === 'intro' ? M.poseBlendMs :
        beat === 'spin' ? M.spinLeadMs : beat === 'stomp' ? M.landBlendMs :
        ['stomp','customStomp'].includes(this.beat) ? M.recoverMs :
        ['hit','back'].includes(beat) ? M.recoilInMs :
        ['hit','back'].includes(this.beat) ? M.recoilOutMs : M.blendMs;
      action.reset().setEffectiveWeight(1).setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      action.clampWhenFinished = !loop;
      if (this.action && action !== this.action) action.crossFadeFrom(this.action, fade / 1000, false);
      this.action = action.play();
      this.beat = beat;
    }
    action.paused = time !== undefined;
    if (action.paused) action.time = Math.min(action.getClip().duration, time);
    action.timeScale = beat === 'walk' && this.brain.summoned ? this.T.phase2SpeedMult : 1;
  }

  react(beat){
    const M = TUNING.bossMotion;
    if (this.brain.hp <= 0 || ['telegraph','spin','boneReturn','summon'].includes(this.brain.state)) return;
    const motion = this.motion();
    if (motion?.beat === 'spin' || motion?.beat === 'bone' || (this.reaction === 'reach' && this.reactFor > 0)) return;
    this.reaction = beat;
    this.reactFor = this.reactionDuration = beat === 'hit' ? M.recoilMs / 1000 :
      beat === 'back' ? M.backHitMs / 1000 : this.actions?.[clips[beat]]?.getClip().duration || this.V.reactSec;
  }

  phaseDuration(){
    const T = this.T;
    if (this.room.fight === 'won') return 2; // Skeletons_Death duration
    return { telegraph: T.telegraph, bone: T.restSec, boneReturn: T.returnWarnSec, dizzy: T.dizzySec,
      summon: T.phase2PauseSec, sulk: Math.min(T.restSec, 2) }[this.brain.state];
  }

  phase(){
    if (this.g.net.guest) return this.remotePhase ?? 0;
    if (this.room.fight === 'intro') return THREE.MathUtils.clamp((this.g.clock.elapsedTime - this.introAt) / this.V.introSec, 0, 1);
    const duration = this.phaseDuration();
    if (!duration) return 0;
    return THREE.MathUtils.clamp(this.room.fight === 'won' ?
      (this.g.clock.elapsedTime - this.deathAt) / duration : 1 - this.brain.remaining / duration, 0, 1);
  }

  motion(){
    return bossMotion(this.room.fight === 'won' ? 'dead' : this.brain.state, this.phase(), this.brain.move, this.actions);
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
    this.resetCombat();
    this.g.track('boss_start', { players });
    this.startedAt = t;
    this.ui.intro.hidden = true;
    this.updateHp();
    this.ui.bar.hidden = false;
  }

  camera(camera, t){
    const fight = this.room.fight;
    const body = this.g.player.body;
    const victory = fight === 'won' && this.room.rewardClosed === false;
    if ((fight !== 'intro' && fight !== 'on' && !victory) || !this.inRoom(body)){
      if (this.cameraFrame){
        camera.zoom = this.arenaPreviousZoom;
        camera.updateProjectionMatrix();
        this.cameraFrame = null;
      }
      return;
    }
    if (!this.cameraFrame) this.arenaPreviousZoom = camera.zoom;
    // The game can change its base FOV on resize. Preserve the arena's effective FOV.
    let zoom = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) /
      Math.tan(THREE.MathUtils.degToRad(this.V.cameraFov / 2));
    const now = performance.now(), C = TUNING.combatFx;
    if (!reducedCombatMotion() && fight === 'on' && this.brain.hp > 0 && this.brain.state === 'summon'){
      const age = now - (this.pushAt ?? now);
      const ramp = age < C.pushInMs ? 1 - (1 - age / C.pushInMs) ** 3 :
        1 - THREE.MathUtils.smoothstep(age, C.pushInMs + C.pushHoldMs, C.pushInMs + C.pushHoldMs + C.pushOutMs);
      zoom *= 1 + C.pushFraction * ramp;
    }
    if (camera.zoom !== zoom){
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    const focus = (victory || this.brain.state === 'sulk') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!focus) this.focusAt = undefined;
    const progress = focus ? (t - (this.focusAt ??= t)) * 1000 / TUNING.victory.cameraMs : fight === 'intro' ? (t - this.introAt) / this.V.introSec : 0;
    arenaCamera(camera, this, body, this.g.cam?.yaw ?? 0, progress, t);
    // movement is camera-relative (player.js uses g.cam.yaw): keep it in step with the arena camera's real facing
    if (this.g.cam && this.cameraFrame) this.g.cam.yaw = this.cameraFrame.angle;
    const remaining = (this.shakeUntil ?? 0) - now;
    if (remaining > 0 && !reducedCombatMotion()){
      const depth = camera.position.distanceTo(this.model.getWorldPosition(new THREE.Vector3()));
      const pixel = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (zoom * innerHeight);
      camera.translateX(Math.sin(remaining * .21) * C.localShakePx * pixel * (remaining / C.localShakeMs) ** 2);
    }
  }

  inRoom(p){
    const [x, , z] = this.g.world.cellOf(p.x, FLOOR, p.z);
    return contains(this.room.roomById('boss'), x, z);
  }

  project(point){
    const camera = this.g.camera;
    camera.updateWorldMatrix(true, false);
    const ndc = this.room.group.localToWorld(point.clone()).project(camera);
    if (ndc.z < -1 || ndc.z > 1) return null;
    const rect = document.getElementById('c').getBoundingClientRect();
    return { x: rect.left + (ndc.x + 1) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
  }

  combatPoint(height = 1.7){
    return new THREE.Vector3(this.x, FLOOR + height * this.scale, this.z);
  }

  resetCombat(){
    this.combatEncounter = (this.combatEncounter ?? 0) + 1;
    this.combat.clear();
    this.clearPhaseSprites();
    this.clearWorldCombat();
    this.combatPrevious = 1;
    this.combatPhases = new Set();
    this.combatChains = new Map();
    this.linePicker = new LinePicker();
    this.phaseAt = this.recoil = this.pushAt = this.lowAt = null;
    this.ouchUntil = this.flashUntil = this.freezeUntil = this.shakeUntil = 0;
    this.rim.intensity = 0; this.nextBreath = 0;
    this.debugWarning = null;
  }

  updateHp(){
    const { hp, maxHp } = this.brain;
    const now = performance.now(), C = TUNING.combatFx;
    updateVaultHp(this.ui.hp, hp, maxHp);
    this.combat.meter(hp, maxHp, now);
    const ratio = hp / maxHp;
    const beats = crossings(this.combatPrevious, ratio, this.combatPhases);
    this.combatPrevious = ratio;
    if (beats.includes('half')){
      this.phaseAt = now;
      this.talk.combatVoice('roar');
      this.keepPhaseSprites(this.combat.voice(this.combatPoint(2.4), this.combat.language('กร๊าซ!', 'ROAR!'), C.roarMs));
    }
    if (beats.includes('low')){
      this.nextBreath = this.lowAt = now;
    }
    if (hp <= 0){
      this.rim.intensity = 0; this.nextBreath = 0;
      this.clearPhaseSprites();
    }
    return beats;
  }

  clearPhaseSprites(){
    for (const item of this.phaseSprites ?? []) this.combat.release(item);
    this.phaseSprites = [];
  }

  combatLine(triggers){
    if (this.g.net.guest || this.room.fight !== 'on') return;
    const t = this.g.clock.elapsedTime;
    const blocked = !!this.talk.scene || this.g.talking || this.g.npcs.talking ||
      this.reentry || this.g.player.balloon || this.brain.hp <= 0 || this.talk.factDue(t);
    const id = this.linePicker.pick(performance.now(), triggers, blocked);
    if (id) this.talk.joke(id, t);
  }

  debugHit(side = 'front'){
    if (!['front', 'back'].includes(side) || this.g.net.guest) return;
    const old = this.brain.state;
    if (side === 'back') this.brain.state = 'dizzy';
    const direction = side === 'back' ? -1 : 1;
    const hit = this.hitFrom(this.T.hitDamageCap, { x: this.x + direction * Math.sin(this.face),
      z: this.z + direction * Math.cos(this.face) }, 'me');
    if (side === 'back' && this.brain.state === 'dizzy') this.brain.state = old;
    return hit;
  }

  debugSetHp(percent){
    if (!Number.isFinite(percent) || this.g.net.guest) return;
    const value = THREE.MathUtils.clamp(percent > 1 ? percent / 100 : percent, 0, 1) * this.brain.maxHp;
    if (value === 0 && this.brain.hp > 0){
      for (const e of this.brain.hurt(this.brain.hp)) this.handle(e, this.party());
      if (this.talk.bag) this.talk.zero();
    } else this.brain.hp = value;
    this.combatLine(this.updateHp());
  }

  debugTelegraph(kind){
    if (!['spin', 'throw', 'stomp'].includes(kind)) return;
    this.clearTelegraph();
    if (kind === 'stomp'){ this.stompFx(); return; }
    this.handle({ type: 'tele', move: kind === 'spin' ? 'spin' : 'bone', x: this.x, z: this.z,
      face: this.face, r: this.T.spinRange, len: this.T.boneRange }, []);
    this.debugWarning = performance.now();
    if (kind === 'spin') this.telegraphMs = TUNING.combatFx.spinBoundaryMs;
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
    this.debugWarning = null;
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
    this.resetCombat();
    this.aura.clear();
    this.brain = new BossBrain(this.T, Math.random, this.party().filter(p => this.inRoom(p)).length);
    this.brain.state = 'chase';
    this.room.victoryStarted = false;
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
      tele = { x, z, face: this.face };
    }
    return { phase: this.phase(), encounter: this.combatEncounter, summoned: this.brain.summoned, k: 'boss', x: this.x, z: this.z, fa: this.face, hp: this.brain.hp, max: this.brain.maxHp,
      st: this.room.fight, first: this.room.rewardFirst, mv: this.brain.move, brain: this.brain.state, gate: this.room.bigDoor.open,
      dialogue: this.talk.scene || { seq: this.talk.seq, kind: 'none' }, quizCoins: this.room.quizCoins,
      walk: this.walking, tele, cheer: this.cheerCount, minions: this.minions.map(m => [m.body.x, m.body.z, m.bossTarget?.id ?? null]) };
  }

  receivePose(pose){
    const { room, g } = this;
    if (!['wait', 'ring', 'intro', 'on', 'won'].includes(pose.st)) return;
    this.talk.receive(pose.dialogue);
    room.quizCoins = pose.quizCoins;
    this.remotePhase = pose.phase ?? 0;
    this.brain.move = pose.mv;
    this.brain.summoned = pose.summoned;
    if (['intro', 'chase', 'telegraph', 'bone', 'boneReturn', 'spin', 'dizzy', 'summon', 'hold', 'sulk', 'dead'].includes(pose.brain))
      this.brain.state = pose.brain;
    if (pose.st === 'on' && (room.fight !== 'on' || pose.encounter !== this.hostPose?.encounter)) this.resetCombat();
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
    if (pose.cheer > (this.hostPose?.cheer ?? 0)){ this.react('cheer'); cue(g, 'cheer'); }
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
    this.handle({ type: 'attack', move, area, pass: pass === 2 ? 2 : 1, seq }, this.party());
  }

  hitEffect(back, heavy, local, badge, from = this.g.player.body){
    this.react(back ? 'back' : 'hit');
    strike(this.g.sound, badge, back || heavy);
    const C = TUNING.combatFx, now = performance.now();
    this.flashUntil = now + C.creamFlashMs;
    if (reducedCombatMotion()) return;
    const strong = heavy || back;
    this.recoil = { now, angle: yaw(from, this) - this.face, strong };
    if (!local) return;
    this.freezeUntil = now + (strong ? C.heavyStopMs : C.stopMs);
    if (strong){
      this.shakeUntil = now + C.localShakeMs;
      vibrate(this.g, TUNING.dungeonFx.heavyVibrateMs);
    }
  }

  showConfirmedHit(damage, back, charged, local, attacker, badge, from){
    if (!(damage > 0)) return;
    const point = this.combatPoint();
    const angle = yaw(this, from);
    point.x += Math.sin(angle) * this.hitRadius / 2;
    point.z += Math.cos(angle) * this.hitRadius / 2;
    const now = performance.now();
    this.ouchUntil = now + (back ? TUNING.combatFx.settleHeavyMs : TUNING.combatFx.settleNormalMs);
    this.combat.hit({ point, head: this.combatPoint(2), attacker, damage, back,
      heavy: charged || back, local, badge, now });
  }

  receiveHitFx({ seq, attacker, damage, badge, back, charged, from }){
    if (seq <= (this.hitReceived ?? 0)) return;
    this.hitReceived = seq;
    const local = attacker === this.g.net.id;
    if (!local) this.hitEffect(back, charged, false, badge, from);
    this.showConfirmedHit(damage, back, charged, local, attacker, badge, from);
  }

  hitFrom(amount, from, who, bonus = 1, charged = who === 'me' && this.g.player.action?.level > 0){
    if (this.room.fight !== 'on' || this.talk.paused || this.reentry || this.brain.hp <= 0 || !(amount > 0)) return { dmg: 0, back: false };
    const back = this.brain.state === 'dizzy' && isBackHit(this, from, this.T.backDeg);
    if (this.g.net.guest){
      this.g.net.send({ k: 'bhit', dmg: amount, x: from.x, z: from.z, b: bonus, charged });
      const { badge } = advanceChain(this.combatChains, this.g.net.id, performance.now());
      this.hitEffect(back, charged, true, badge, from);
      return { dmg: amount, back };
    }
    const dmg = hitDamage(this.T, amount, back, bonus, this.brain.state);
    if (!(dmg > 0)) return { dmg: 0, back };
    const local = who === 'me';
    const attacker = this.lastHitBy = local && this.g.net.on ? this.g.net.id : who;
    const lethal = dmg >= this.brain.hp;
    const { count, badge } = advanceChain(this.combatChains, attacker, performance.now());
    this.hitEffect(back, charged, local, badge, from);
    this.showConfirmedHit(dmg, back, charged, local, attacker, badge, from);
    if (this.g.net.host) this.g.net.send({ k: 'bhfx', id: attacker, back, charged, lethal,
      dmg, badge, x: from.x, z: from.z, seq: this.hitSeq = (this.hitSeq ?? 0) + 1 });
    const party = this.party();
    for (const event of this.brain.hurt(dmg)) this.handle(event, party);
    const beats = this.updateHp();
    if (this.brain.hp > 0){
      if (back) beats.push('back');
      if (count === 3 || count === 5) beats.push('chain' + count);
      this.combatLine(beats);
      this.talk.hit(this.g.clock.elapsedTime);
    } else if (this.talk.bag) this.talk.zero();
    return { dmg, back };
  }

  playerHurt(hp){
    const { ms, kick } = hurtFeedback(this.g.sound, hp, reducedCombatMotion());
    this.g.cam.shake = kick;
    const edge = document.getElementById('hurt');
    edge.classList.remove('on');
    this.hurtFlash?.cancel();
    if (ms) this.hurtFlash = edge.animate([
      { opacity:1, boxShadow:'inset 0 0 12vh #E5484D' },
      { opacity:0, boxShadow:'inset 0 0 12vh #E5484D' }
    ], ms);
  }

  hurtPlayer(amount, cause, from, seq){
    const player = this.g.player, hearts = Math.ceil(player.hp / 2);
    player.hurt(amount, cause, from);
    if (player.hp <= 0 || player.balloon || Math.ceil(player.hp / 2) >= hearts) return;
    if (this.g.net.guest){
      if (seq > 0 && !this.talk.scene) this.g.net.send({ k: 'bheart', seq });
    } else this.combatLine(['player']);
  }

  receiveHeartLoss(attacker, seq){
    const peer = this.g.net.remotes.get(attacker);
    if (!peer || peer.balloon || !this.inRoom(peer.pos) || seq !== this.attackSeq ||
      seq <= (this.heartLossSeq?.get(attacker) ?? 0)) return;
    (this.heartLossSeq ??= new Map()).set(attacker, seq);
    this.combatLine(['player']);
  }

  handle(event, party){
    const { g, room, T } = this;
    if (event.type === 'tele'){
      this.reactFor = 0;
      this.talk.cancelLine();
      this.clearTelegraph();
      const spin = event.move === 'spin';
      windup(g.sound, event.pass === 2 ? T.returnWarnSec : T.telegraph);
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
      this.telegraph.rotation.y = spin && TUNING.combatFx.bossPreview ? 0 : event.face;
      if (TUNING.combatFx.bossPreview){
        this.telegraph.visible = true;
        this.telegraph.material.dispose();
        this.telegraph.material = warningMaterial(spin, event.pass === 2, this.V.teleEdgeWidth / (spin ? event.r : T.boneWidth));
        for (const child of this.telegraph.children) child.visible = false;
      }
      this.telegraphAt = performance.now();
      this.telegraphMs = (event.pass === 2 ? T.returnWarnSec : T.telegraph) * 1000;
      this.face = event.face;
      room.group.add(this.telegraph);
    } else if (event.type === 'attack'){
      attack(g.sound, event.move, event.pass === 2);
      if (g.net.host) g.net.send({ k: 'batt', mv: event.move, x: event.area.x, z: event.area.z,
        fa: event.area.face, pass: event.pass, seq: this.attackSeq = (this.attackSeq ?? 0) + 1 });
      this.clearTelegraph();
      if (event.pass === 2){
        this.reaction = 'reach';
        this.reactFor = this.reactionDuration = .7; // remaining Interact keys after the reach
      }
      const local = party[0];
      if (!local.balloon && this.inRoom(local) && inArea(event.area, local))
        this.hurtPlayer(event.move === 'bone' ? T.boneDmg : T.spinDmg, 'boss_' + event.move, undefined, event.seq);
      if (event.move === 'bone'){
        this.clearBoneTrail();
        this.flight = { area: event.area, pass: event.pass, age: 0 };
      }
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
      this.reactFor = this.freezeUntil = 0;
      this.clearTelegraph();
      this.flight = null;
      this.clearMinions();
    } else if (event.type === 'dead'){
      this.aura.clear();
      if (room.fight === 'won') return;
      this.deathAt = g.clock.elapsedTime;
      this.reactFor = this.freezeUntil = 0;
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
    const sulking = room.fight === 'on' && this.brain.state === 'sulk' && !this.talk.paused;
    if (sulking !== this.sulking){
      this.sulking = sulking;
      document.body.classList.toggle('boss-sulk', sulking);
    }
    if (this.talk.paused){
      this.walking = false;
      this.draw(dt, t, false);
      return;
    }
    if (this.g.net.guest){
      const duration = room.fight === 'intro' ? V.introSec : this.phaseDuration();
      if (duration) this.remotePhase = Math.min(1, (this.remotePhase ?? 0) + dt / duration);
      const pose = this.hostPose;
      if (pose){
        const mix = Math.min(1, dt * 20);
        this.x = THREE.MathUtils.lerp(this.x, pose.x, mix);
        this.z = THREE.MathUtils.lerp(this.z, pose.z, mix);
        const turn = pose.fa - this.face;
        this.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * mix;
        if (room.fight === 'on' && this.brain.hp > 0 && this.separatePlayer() && T.touchDmg > 0)
          this.hurtPlayer(T.touchDmg, 'boss_touch', this);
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
      if (this.debugWarning == null && !['telegraph', 'boneReturn', 'spin'].includes(this.brain.state)) this.clearTelegraph();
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
      this.hurtPlayer(T.touchDmg, 'boss_touch', this);
    this.walking = walking;
    this.draw(dt, t, walking);
  }

  keepPhaseSprites(...items){
    this.phaseSprites = (this.phaseSprites ?? []).filter(item => this.combat.sprites.has(item));
    this.phaseSprites.push(...items.filter(Boolean));
  }

  clearJointOffsets(){
    for (const [joint, rotation] of this.jointOffsets ?? []) joint.rotation.z = rotation;
    this.jointOffsets = [];
  }

  drawCombat(now, protectedBeat){
    const C = TUNING.combatFx, active = this.room.fight === 'on' && this.brain.hp > 0;
    const low = active && this.combat.ratio < C.lowHp;
    const angry = active && this.phaseAt != null;
    this.combat.update();
    this.combat.face(active && now < this.ouchUntil ? 'ouch' : low ? 'panic' : angry ? 'brag' : 'shock');
    this.figure.position.x = this.figure.position.z = this.figure.rotation.x = this.figure.rotation.z = 0;
    this.rim.intensity = angry ? TUNING.bossPunch.rimPower * THREE.MathUtils.smoothstep(now - this.phaseAt, 0, C.eyeMs) : 0;
    if (!active) return;
    if (low && now >= this.nextBreath){
      this.nextBreath = now + C.breathMs;
      this.talk.combatVoice('pant');
      this.keepPhaseSprites(...this.combat.scatter('dust', this.combatPoint(1.85), C.breathCount,
        4, C.exhaleMs, 4, C.dustScale, .65, -4));
      this.keepPhaseSprites(this.combat.voice(this.combatPoint(2.4), this.combat.language('แฮ่ก…', 'Puff…'), C.exhaleMs, true));
    }
    if (reducedCombatMotion() || protectedBeat) return;

    if (low){
      this.figure.rotation.z = THREE.MathUtils.degToRad(C.shoulderDeg) * Math.sin((now - this.lowAt) * Math.PI * 2 / C.breathMs);
      (this.joints ?? []).forEach((joint, i) => {
        this.jointOffsets.push([joint, joint.rotation.z]);
        joint.rotation.z += (i ? -1 : 1) * THREE.MathUtils.degToRad(C.jointDeg) *
          Math.sin((now - this.lowAt) * Math.PI * 2 / C.jointMs);
      });
    }
    const r = this.recoil;
    if (!r) return;
    const age = now - r.now;
    const length = r.strong ? C.settleHeavyMs : C.settleNormalMs;
    if (age >= length){ this.recoil = null; return; }
    const peak = r.strong ? C.leanHeavy : C.leanNormal;
    const attack = 1 - (1 - Math.min(1, age / C.recoilOutMs)) ** 3;
    const progress = Math.max(0, (age - C.recoilOutMs) / (length - C.recoilOutMs));
    const move = attack * (1 - THREE.MathUtils.smoothstep(progress, 0, 1));
    const lean = progress <= .5 ? THREE.MathUtils.lerp(peak * attack, -C.reboundDeg, THREE.MathUtils.smoothstep(progress, 0, .5)) :
      THREE.MathUtils.lerp(-C.reboundDeg, 0, THREE.MathUtils.smoothstep(progress, .5, 1));
    const shift = move * (r.strong ? C.recoilHeavy : C.recoilNormal) / this.scale;
    this.figure.position.x = Math.sin(r.angle) * shift;
    this.figure.position.z = Math.cos(r.angle) * shift;
    this.figure.rotation.z += THREE.MathUtils.degToRad(lean * Math.cos(r.angle));
    this.figure.rotation.x = THREE.MathUtils.degToRad(lean * Math.sin(r.angle));
  }

  releaseWorldMesh(mesh){
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }

  clearWorldCombat(){
    this.clearBoneTrail();
    for (const mesh of [this.crack?.mesh, ...(this.wind ?? [])])
      if (mesh) this.releaseWorldMesh(mesh);
    this.crack = this.wind = null;
  }

  clearBoneTrail(){
    for (const entry of this.boneTrail ?? []) this.releaseWorldMesh(entry.sprite);
    this.boneTrail = null;
    this.nextBoneSample = 0;
  }

  atlasTile(x, y){
    const texture = new THREE.TextureLoader().load(new URL('../../../img/fx/boss-combat.webp', import.meta.url).href);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.repeat.set(.5, .5);
    texture.offset.set(x, y);
    return texture;
  }

  stompFx(){
    attack(this.g.sound, 'stomp');
    if (!TUNING.combatFx.bossPreview) return;
    if (this.crack) this.releaseWorldMesh(this.crack.mesh);
    const radius = this.hitRadius;
    const mesh = decal(new THREE.PlaneGeometry(radius * 2, radius * 2), '#F5E6D3', 1);
    mesh.material.map = this.crackAtlas ??= this.atlasTile(.5, 0);
    mesh.position.set(this.x, FLOOR + .065, this.z);
    this.room.group.add(mesh);
    this.crack = { mesh, now: performance.now() };
    this.combat.scatter('dust', this.combatPoint(0), TUNING.combatFx.stompDustCount, 7, TUNING.combatFx.dustMs, 7,
      TUNING.combatFx.dustScale);
  }

  drawWorldCombat(now){
    const C = TUNING.combatFx;
    if (!C.bossPreview || this.brain.hp <= 0){
      this.clearWorldCombat();
      return;
    }
    if (this.crack){
      const { mesh, now: start } = this.crack, age = now - start;
      if (age >= C.crackMs){ this.releaseWorldMesh(mesh); this.crack = null; }
      else {
        mesh.scale.setScalar(reducedCombatMotion() ? 1 : 1 - (1 - Math.min(1, age / C.crackExpandMs)) ** 3);
        mesh.material.opacity = 1 - THREE.MathUtils.smoothstep(age, C.crackExpandMs, C.crackMs);
      }
    }

    if (this.motion()?.beat === 'spin' && !reducedCombatMotion()){
      if (!this.wind){
        const radius = this.T.spinRange;
        this.wind = ['#FFC94D', '#F5E6D3'].map((color, i) => {
          const outer = radius - i * this.V.teleEdgeWidth * 2;
          const mesh = decal(new THREE.RingGeometry(outer - this.V.teleEdgeWidth, outer, 48, 1, 0, Math.PI / 2), color, .8);
          this.room.group.add(mesh);
          return mesh;
        });
      }
      this.wind.forEach((mesh, i) => {
        mesh.position.set(this.x, FLOOR + .08, this.z);
        mesh.rotation.y = now / C.windTurnMs * Math.PI * 2 + i * Math.PI;
      });
    } else if (this.wind){
      this.wind.forEach(mesh => this.releaseWorldMesh(mesh));
      this.wind = null;
    }

    if (!this.flight || reducedCombatMotion()){
      this.clearBoneTrail();
      return;
    }
    if (!this.boneTrail){
      this.boneTrail = Array.from({ length: C.boneSamples }, () => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.boneAtlas ??= this.atlasTile(0, .5), color: '#FFC94D',
          transparent: true, depthWrite: false, toneMapped: false
        }));
        sprite.visible = false;
        sprite.scale.setScalar(this.scale / 3);
        this.room.group.add(sprite);
        return { sprite, now: -Infinity };
      });
    }
    if (now >= this.nextBoneSample){
      const entry = this.boneTrail.shift();
      entry.sprite.position.copy(this.bone.position);
      entry.now = now;
      this.boneTrail.push(entry);
      this.nextBoneSample = now + C.boneSampleMs;
    }
    for (const entry of this.boneTrail){
      const opacity = Math.max(0, 1 - (now - entry.now) / C.boneTrailMs);
      entry.sprite.visible = opacity > 0;
      entry.sprite.material.opacity = opacity;
    }
  }

  draw(dt, t, walking){
    const { brain, room, V } = this;
    const now = performance.now(), motion = this.motion();
    const protectedBeat = motion && !['down','dizzy','up','dazed'].includes(motion.beat);
    if ((protectedBeat && this.reaction !== 'reach') || brain.hp <= 0) this.reactFor = 0;
    const frozen = now < this.freezeUntil && !protectedBeat && !reducedCombatMotion();
    if (!frozen) this.reactFor = Math.max(0, (this.reactFor || 0) - dt);
    const reaction = this.reactFor > 0 ? this.reaction : '';
    const beat = room.fight === 'intro' ? 'intro' : protectedBeat ? motion.beat :
      reaction || motion?.beat || (walking ? 'walk' : 'idle');
    const time = beat === 'intro' ? this.phase() * 3 : beat === motion?.beat ? motion.time : beat === 'reach' ? 1.3 - this.reactFor :
      ['hit','back','cheer'].includes(beat) ? (1 - this.reactFor / this.reactionDuration) *
        (this.actions?.[clips[beat]]?.getClip().duration || this.reactionDuration) : undefined;
    const dizzy = room.fight === 'on' && brain.state === 'dizzy';
    const stomping = room.fight === 'on' && brain.state === 'summon';
    if (stomping && this.drawnState !== 'summon'){
      this.pushAt = now;
      windup(this.g.sound, this.T.phase2PauseSec - TUNING.bossMotion.landMs / 1000);
    }
    if (brain.state === 'hold' && this.drawnState === 'summon') puffAt(this.x, this.z, this.scale);
    if (dizzy && this.drawnState !== 'dizzy') cue(this.g, 'dizzy');
    const landed = stomping && this.phase() >= 1 - TUNING.bossMotion.landMs / (this.T.phase2PauseSec * 1000);
    if ((landed && !this.stompLanded) || (!stomping && this.drawnState === 'summon' && !this.stompLanded))
      this.stompFx();
    this.stompLanded = landed;
    this.drawnState = brain.state;
    for (const [material, [color, intensity]] of this.flashMaterials ?? []){
      const flash = now < this.flashUntil;
      material.emissive.copy(flash ? CREAM : color);
      material.emissiveIntensity = flash ? 1 : intensity;
    }
    const phase = stomping ? this.phase() :
      Number(brain.summoned || (this.g.net.guest && this.minions.length > 0));
    for (const material of this.eyes ?? []){
      material.color.copy(SUN).lerp(AMBER, phase);
      const angry = brain.hp > 0 && this.phaseAt != null ?
        THREE.MathUtils.smoothstep(now - this.phaseAt, 0, TUNING.combatFx.eyeMs) : 0;
      material.color.lerp(CREAM, angry);
      material.emissive.copy(material.color).lerp(BERRY_LIGHT, angry * .5);
    }
    this.model.position.set(this.x, FLOOR, this.z);
    const auraVisible = this.auraHeight > 0 && this.model.visible && brain.hp > 0 &&
      (room.fight === 'intro' || room.fight === 'on');
    this.aura.update(dt, this.model, this.auraHeight, auraVisible,
      auraAttack(brain.state) || beat === 'bone' || beat === 'spin');
    this.stars.visible = dizzy;
    this.clearJointOffsets();
    if (!frozen){
      this.play(beat, beat === 'idle' || beat === 'walk', time);
      this.mixer?.update(dt);
    }
    this.drawCombat(now, protectedBeat || room.fight === 'intro');
    // The intro shows off to whoever is watching: on every device he faces that device's player (looks only, no game effect).
    this.model.rotation.y = room.fight === 'intro' ? yaw(this, this.g.player.body) : this.face;
    this.shadow.position.set(this.x, FLOOR + .03, this.z);
    this.back.position.set(this.x, FLOOR + .059, this.z);
    this.back.rotation.y = this.face;
    this.back.visible = room.fight === 'on' && dizzy;
    if (dizzy) this.stars.children.forEach((star, i) => {
      const a = t * 5 + i * Math.PI * 2 / 3;
      star.position.set(this.x + Math.sin(a) * .49 * this.scale, FLOOR + (1.8 + Math.sin(a * 2) * .08) * this.scale,
        this.z + Math.cos(a) * .49 * this.scale);
      star.scale.setScalar(this.scale);
      star.quaternion.copy(this.g.camera.quaternion);
    });
    if (this.debugWarning != null && now - this.debugWarning > this.telegraphMs) this.clearTelegraph();
    if (this.telegraph?.material.uniforms){
      this.telegraph.material.uniforms.elapsed.value = this.debugWarning != null ?
        Math.min(1, (now - this.debugWarning) / this.telegraphMs) :
        brain.state === 'spin' ? 1 : this.phase();
    } else if (this.telegraph){
      const pulse = (1 + Math.sin(t * V.telePulseRate)) / 2;
      this.telegraph.material.opacity = THREE.MathUtils.lerp(V.teleOpacityMin, V.teleOpacityMax, pulse);
    }
    this.bone.visible = !!this.flight;
    if (this.flight?.pass === 1 && !['bone', 'boneReturn'].includes(brain.state) && !this.g.net.guest)
      this.flight = null;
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
    this.drawWorldCombat(now);
    this.puffFor = Math.max(0, (this.puffFor || 0) - dt);
    if ((walking || beat === 'spin') && this.puffFor === 0){
      puffAt(this.x, this.z, 1.6 * this.scale);
      this.puffFor = TUNING.dungeonFx.puffInterval;
    }
  }
}
