import { cue } from './audio.js';
import * as THREE from 'three';
import { TUNING } from '../../data/tuning.js';
import { recoveryTarget, rescueStep } from './boss-ko-logic.js';
import { showBossKO } from '../../ui/boss-ko.js';
import { FLOOR } from './layout.js';

const cream = new THREE.MeshBasicMaterial({ color: '#F5E6D3' });
const ink = new THREE.MeshBasicMaterial({ color: '#3A1F08' });
const outline = new THREE.MeshBasicMaterial({ color: '#3A1F08', side: THREE.BackSide });
const teal = new THREE.MeshBasicMaterial({ color: '#2FB39E', side: THREE.DoubleSide });
const globe = new THREE.SphereGeometry(.35, 24, 16);
const eye = new THREE.SphereGeometry(.027, 10, 8);
const string = new THREE.CylinderGeometry(.009, .009, 1, 8);
const smile = new THREE.TorusGeometry(.059, .01, 6, 16, Math.PI);
const states = new WeakMap();

export const balloonWords = {
  th: { balloonDown: 'กลายเป็นลูกโป่งแล้ว! รอเพื่อนมาช่วย', balloonHelp: 'ช่วยเพื่อน! ยืนในวง' },
  en: { balloonDown: "You're a balloon! Wait for a friend", balloonHelp: 'Stand in the ring to help' }
};

const localId = g => g.net.on ? g.net.id : 'me';
const party = g => [g.player, ...g.net.remotes.values()];
const position = p => p.body ?? p.balloonPos ?? p.pos;
const inRing = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) <= TUNING.dungeonRoom.reach;

function addMesh(parent, geometry, material, x, y, z){
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function makeGhost(g){
  const root = new THREE.Group(), head = new THREE.Group();
  root.name = 'Dungeon ghost balloon';
  root.add(head);
  addMesh(head, globe, cream, 0, 0, 0).scale.y = 1.14;
  addMesh(head, globe, outline, 0, 0, 0).scale.set(1.08, 1.22, 1.08);
  for (const x of [-.095, .095]) addMesh(head, eye, ink, x, .066, .334);
  addMesh(head, smile, ink, 0, -.018, .346).rotation.z = Math.PI;
  const tether = addMesh(root, string, ink, 0, 0, 0);
  const ring = new THREE.Group();
  const radius = TUNING.dungeonRoom.reach;
  const dash = new THREE.RingGeometry(radius - .055, radius, 6, 1, 0, Math.PI / 12);
  dash.rotateX(-Math.PI / 2);
  for (let i = 0; i < 16; i++)
    addMesh(ring, dash, teal, 0, 0, 0).rotation.y = i * Math.PI / 8;
  root.add(ring);
  g.scene.add(root);
  return { root, head, tether, ring, dash };
}

function drawGhost(g, visual, p, t){
  const { root, head, tether, ring } = visual;
  const y = p.y ?? FLOOR;
  root.position.set(p.x, y, p.z);
  head.position.y = 1.36 + Math.sin(t * 3.7) * .14;
  const camera = g.camera.position;
  head.rotation.y = Math.atan2(camera.x - p.x, camera.z - p.z);
  tether.scale.y = head.position.y - .39;
  tether.position.y = tether.scale.y / 2;
  ring.position.y = FLOOR + .045 - y;
}

function clearGhost(state, player){
  const visual = state.ghosts.get(player);
  if (!visual) return;
  visual.root.removeFromParent();
  visual.dash.dispose();
  state.ghosts.delete(player);
  if (player !== state.local && player.root) player.root.visible = true;
}

function showGhost(g, state, player){
  if (!state.ghosts.has(player)) state.ghosts.set(player, makeGhost(g));
  if (player.root) player.root.visible = false;
  const visual = state.ghosts.get(player);
  visual.ring.visible = !player.rescueClosed;
  drawGhost(g, visual, position(player), state.time);
}

function up(g, player, id, how, door){
  const state = states.get(g);
  player.balloon = false;
  player.rescueClosed = false;
  clearGhost(state, player);
  if (player === g.player){
    state.ko?.card.remove();
    state.ko = null;
    if (door) player.spawn(door.x, door.z, FLOOR);   /* a door column has a lintel, so the column top is the roof */
    player.hp = how === 'retry' || how === 'spawn' ? player.maxHp : Math.ceil(player.maxHp / 2);
    player.root.visible = g.cam.mode !== 'first';
    g.hud.hearts(player.hp, player.maxHp);
    g.hud.hideHint();
  } else if (door){
    player.pos.set(door.x, player.pos.y, door.z);
    if (player.s) Object.assign(player.s, door);
    if (player.maxHp !== undefined) player.hp = Math.ceil(player.maxHp / 2);
  }
  cue(g, 'revive');
  g.bus.emit('balloon_up', { id, how });
}

const Balloons = {
  init(g){
    const player = g.player;
    states.set(g, { local: player, ghosts: new Map(), time: 0, help: false });
    // Guard the dungeon player's input entry points and simulation while down.
    for (const method of ['update', 'jump', 'mineDown', 'use', 'sit', 'hurt']){
      const original = player[method];
      player[method] = function (...args){
        if (!this.balloon) return original.apply(this, args);
      };
    }
  },
  down(g, player){
    if (player.balloon) return;
    const state = states.get(g);
    cue(g, 'balloon');
    player.balloon = true;
    player.hp = 0;
    player.chg = null;
    player.mineUp();
    player.action = null;
    player.speed = player.swing = 0;
    player.sitting = false;
    player.cursor.visible = player.shadow.visible = false;
    Object.assign(player.body, { vx: 0, vy: 0, vz: 0, kx: 0, kz: 0 });
    state.revive = state.solo = 0;
    state.help = false;
    showGhost(g, state, player);
    g.hud.hearts(player.hp, player.maxHp);
    if (g.room.fight === 'on' && g.room.boss.inRoom?.(player.body)){
      const ko = state.ko = { remaining: TUNING.bossKO.rescueWindowSec, compact: false };
      ko.card = showBossKO(action => { ko.action ??= action; });
    } else g.hud.say(g.t('balloonDown'));
    g.bus.emit('balloon_down', { id: localId(g) });
  },
  receive(remote, on, x, z, game, closed){
    if (remote && on !== !!remote.balloon && game) cue(game, on ? 'balloon' : 'revive');
    if (!remote) return;
    remote.balloon = on;
    remote.rescueClosed = on && closed === true;
    remote.balloonPos = on ? { x, y: remote.s?.y ?? FLOOR, z } : null;
  },
  resetLocal(g, door){
    if (g.player.balloon) up(g, g.player, localId(g), 'solo', door);
  },
  allDown(g, players = party(g)){
    return players.length > 0 && players.every(player => player.balloon === true);
  },
  update(g, dt, players = party(g)){
    const { room, player } = g, state = states.get(g);
    state.time += dt;
    const friends = players.filter(p => p !== player);
    const fighters = g.net.on ? players.filter(p => room.boss?.inRoom?.(position(p))) : players;
    if (!g.net.guest && room.fight === 'on' && room.boss?.reset && this.allDown(g, fighters)){
      // Reset the shared encounter once. Each player still chooses their own return.
      room.boss.reset();
      room.boss.reentry = false;
      room.boss.gate?.(true);
      if (room.boss.ui) room.boss.ui.bar.hidden = true;
      room.fight = 'wait';
      g.bus.emit('boss_reset');
    }
    for (const p of state.ghosts.keys())
      if (!p.balloon || !players.includes(p)) clearGhost(state, p);
    for (const p of players)
      if (p.balloon) showGhost(g, state, p);

    if (!player.balloon){
      const help = friends.some(p => p.balloon && !p.rescueClosed && inRing(player.body, position(p)));
      if (help && !state.help) g.hud.say(g.t('balloonHelp'), TUNING.boss.reviveSec * 1000);
      state.help = help;
      return;
    }

    const ko = state.ko;
    const helpers = ko ? friends.filter(p => room.fight === 'on' && room.boss.inRoom?.(position(p))) : friends;
    const assisted = !player.rescueClosed && helpers.some(p => !p.balloon && inRing(player.body, position(p)));
    const previous = state.revive;
    state.revive = assisted ? state.revive + dt : 0;
    if (assisted){
      const ticks = 3 / TUNING.boss.reviveSec;
      const beat = Math.floor(state.revive * ticks);
      if (!previous || beat > Math.floor(previous * ticks))
        g.sound.tone(380 + beat * 120, 450 + beat * 120, .12, 'sine', .1);
    }
    if (ko){
      const rescued = assisted && state.revive >= TUNING.boss.reviveSec;
      const next = rescueStep(ko, dt, helpers.some(p => !p.balloon), rescued, ko.action);
      if (!next) return up(g, player, localId(g), 'revive');
      const target = recoveryTarget(room, ko.action);
      if (target){
        if (ko.action === 'spawn'){
          g.track('respawn', { cause: 'boss' });
          g.hud.say(g.t('rest'));
        }
        return up(g, player, localId(g), ko.action, target);
      }
      player.rescueClosed = !next.remaining;
      Object.assign(ko, next);
      ko.action = null;
      ko.card.update(ko);
      return;
    }
    state.solo = friends.length === 0 ? state.solo + dt : 0;
    if (assisted && state.revive >= TUNING.boss.reviveSec)
      up(g, player, localId(g), 'revive');
    else if (!g.net.guest && !friends.length && state.solo >= TUNING.boss.soloReturnSec)
      up(g, player, localId(g), 'solo', room.lastDoor(player.body));
  }
};

export default Balloons;
