import * as THREE from 'three';
import { TUNING } from '../../data/tuning.js';
import { playYear, yearBand } from '../../core/school-year.js';
import { i18n } from '../../core/i18n.js';
import { leverInReach, pullAction } from './lever.js';
import { reachableChests } from './chests.js';
import { EXPLORE } from './explore-data.js';
import { acceptsExploreSnapshot, ExploreState } from './explore-state.js';
import { ExploreView, tr, words } from './explore-view.js';
import { Journal } from './journal.js';
import { contains, FLOOR } from './layout.js';

const RETRY_MS = 1000; // Resend unacknowledged actions over the event transport.
const door = EXPLORE.secretDoors[0];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const isEditor = target => target?.closest?.('input,textarea,[contenteditable]');
const runId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-');

export class DungeonExplore {
  constructor(room){
    this.room = room;
    this.game = room.game;
    this.net = this.game.net;
    this.state = new ExploreState(runId(), TUNING.dungeonExplore, () => ({ '4-6': 'a', '7-9': 'b', '10-12': 'c' })[yearBand(playYear(this.game))]);
    this.snapshot = null;
    this.pending = new Map();
    this.retryAt = 0;
    this.req = 0;
    this.lease = null;
    this.projected = new THREE.Vector3();
    const world = this.game.world;
    this.targets = [...EXPLORE.interactables, door].map(def => {
      const [x, z] = def.at || def.accessAt;
      return { def, x: world.wx(x), z: world.wx(z) };
    });
    this.view = new ExploreView(this);
    room.journal = new Journal(room, this.view.hud);
    i18n.onChange(() => this.view.render());
    addEventListener('keydown', e => this.key(e), { capture: true });
    const pull = event => {
      if (!this.use()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const action = document.getElementById('bMine');
    action.addEventListener('pointerdown', pull, true);
    action.addEventListener('click', event => { if (!event.detail) pull(event); });
    this.view.updateHud();
  }
  get door(){ return this.snapshot?.doors[door.id]; }
  get playerId(){ return this.net.on ? this.net.id : 'me'; }
  get puzzlePending(){ return [...this.pending.values()].some(m => m.k === 'dPuzzle' && m.op !== 'close'); }
  blocked(){
    const { game } = this;
    return game.player.balloon || game.talking || game.minimap?.state === 'full' ||
      !!document.querySelector('dialog[open], #set.on, #bagP.on, #craftP.on, #tog.on, #bossIntro:not([hidden])');
  }
  mount(){
    const material = new THREE.MeshBasicMaterial({ color: '#FFC94D', toneMapped: false });
    const clay = new THREE.MeshStandardMaterial({ color: '#B57A4E', roughness: .8 });
    const cream = new THREE.MeshBasicMaterial({ color: '#F5E6D3', toneMapped: false });
    const world = this.game.world, group = this.room.group;
    const place = (parent, geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    for (const target of this.targets){
      if (target.def === door) continue;
      const [x, y, z] = target.def.mark;
      const badge = place(group, new THREE.BoxGeometry(.27, .25, .08), clay, world.wx(x), FLOOR + y, world.wx(z));
      target.mark = place(badge, new THREE.OctahedronGeometry(.1), material, 0, .16, -.09);
      target.mark.visible = false;
    }
    const gate = this.room.doors[door.layoutDoor].model;
    const labels = document.createElement('canvas');
    labels.width = 192; labels.height = 48;
    const ctx = labels.getContext('2d');
    ctx.font = 'bold 32px system-ui';
    ctx.fillStyle = '#3A1F08';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < door.clues.length; i++) ctx.fillText(String(i + 1), (i + .5) * 64, 24);
    const numbers = new THREE.CanvasTexture(labels);
    numbers.colorSpace = THREE.SRGBColorSpace;
    const digits = new THREE.MeshBasicMaterial({ map: numbers, transparent: true, toneMapped: false });
    const seal = place(gate, new THREE.BoxGeometry(1.15, .48, .12), clay, 0, 1.5, -.2);
    for (let slot = 0; slot < door.clues.length; slot++){
      const x = (1 - slot) * .36;
      place(seal, new THREE.BoxGeometry(.3, .36, .04), cream, x, 0, -.07);
      for (let i = 0; i <= slot; i++)
        place(seal, new THREE.SphereGeometry(.028, 8, 6), clay, x + (i - slot / 2) * .072, -.085, -.1);
    }
    place(seal, new THREE.PlaneGeometry(1.08, .27), digits, 0, .06, -.101).rotation.y = Math.PI;
    this.targets.at(-1).mark = place(seal, new THREE.OctahedronGeometry(.16), material, 0, .4, -.08);
  }
  allowed(target, p){
    if (!p || ![p.x, p.y, p.z].every(Number.isFinite) || !target) return false;
    const world = this.game.world, [x, , z] = world.cellOf(p.x, p.y, p.z);
    const def = target.def, room = this.room.roomById(def.room);
    if (!contains(room, x, z) || Math.abs(p.y - FLOOR) >= TUNING.dungeonExplore.reach ||
        distance(target, p) > TUNING.dungeonExplore.reach) return false;
    if ((def === door || def.requires === 'roomClear') && !room.cleared) return false;
    if (def.room === 'chest' && !this.room.doors[door.layoutDoor].open) return false;
    const origin = new THREE.Vector3(p.x, FLOOR + .75, p.z);
    const dir = new THREE.Vector3(target.x, origin.y, target.z).sub(origin);
    return dir.lengthSq() === 0 || !world.raycast(origin, dir, dir.length());
  }
  allowedLever(p){
    return leverInReach(this.room.lever, p, TUNING.dungeonRoom.reach);
  }
  key(event){
    if (this.view.mode){
      if (event.code !== 'Escape') event.stopImmediatePropagation();
      return;
    }
    if (event.code !== 'KeyE' || event.repeat || isEditor(event.target) || this.blocked()) return;
    if (!this.use()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  nearby(){
    if (this.blocked()) return null;
    const p = this.game.player.body, room = this.room;
    if (this.allowedLever(p)) return { id:'lever', text:words('ดึงคันโยก','Pull lever'),
      mark:room.handle.children.at(-1), use:() => pullAction(this) };
    const choices = reachableChests(room).map(chest => ({ id:'secretChest', text:words('เปิดหีบลับ','Open chest'),
      point:chest.position, height:TUNING.dungeonUi.chestAnchor, use:chest.open }));
    const target = this.pick(p);
    if (target) choices.push({ id:target.def.id, text:tr(target.def.name), point:target,
      mark:target.mark, height:TUNING.dungeonUi.doorAnchor, use:() => this.activate(target) });
    if (choices.length) return choices.sort((a,b) => distance(p,a.point)-distance(p,b.point))[0];
    if (room.prompt === 'dunLocked') return { id:'locked', text:words('ประตูล็อกอยู่','Door locked'),
      point:room.doors.bigDoor, height:TUNING.dungeonUi.doorAnchor };
    return null;
  }
  use(id){
    const action = this.nearby();
    if (!action?.use || (id && action.id !== id)) return false;
    action.use();
    this.room.journal.position(this.nearby());
    return true;
  }
  visible(target){
    const { camera } = this.game;
    this.projected.set(target.x, FLOOR + .65, target.z).project(camera);
    const { x, y, z } = this.projected;
    return Math.abs(x) <= 1 && Math.abs(y) <= 1 && z >= -1 && z <= 1;
  }
  pick(p){
    return this.targets.filter(target => (this.snapshot || !this.net.guest) &&
      !(target.def === door && this.room.doors[door.layoutDoor].open) &&
      this.allowed(target, p) && this.visible(target)).sort((a, b) => distance(p, a) - distance(p, b))[0];
  }
  position(){
    const action = this.nearby();
    for (const target of this.targets) if (target.mark) target.mark.visible = target.mark === action?.mark;
    this.room.journal.position(action);
  }
  activate(target){
    if (this.blocked() || !target || !this.allowed(target, this.game.player.body) || !this.visible(target)) return;
    if (target.def === door){
      const open = () => { if (!this.puzzlePending && !this.blocked()) this.puzzle('open'); };
      const year = this.game.ensureSchoolYear?.();
      if (year) void year.then(open);
      else open();
    } else if (![...this.pending.values()].some(m => m.id === target.def.id)){
      this.send({ k: 'dExplore', id: target.def.id });
    }
  }
  send(message){
    const run = this.net.guest ? this.snapshot?.run : this.state.run;
    if (!run) return;
    const m = { ...message, run, req: ++this.req };
    this.pending.set(m.req, m);
    if (this.net.guest){
      this.retryAt = performance.now() + RETRY_MS;
      this.net.send(m);
      this.view.render();
    } else this.handle(m, this.playerId);
  }
  puzzle(op, fields){
    this.send({ k: 'dPuzzle', door: door.id, op, lease: this.lease, ...fields });
  }
  close(){
    const lease = this.lease;
    this.lease = null;
    this.view.hide();
    if (lease !== null) this.puzzle('close', { lease });
  }
  remotePlayer(id){
    if (id === this.playerId) return this.game.player.balloon ? null : this.game.player.body;
    const player = this.net.remotes.get(id);
    return player?.balloon ? null : player?.s;
  }
  handle(message, sender){
    const { k, id, op, req, run } = message;
    if (run !== this.state.run || !Number.isSafeInteger(req) || req < 1) return;
    const rev = this.state.rev;
    const target = this.targets.find(t => t.def.id === (k === 'dExplore' ? id : door.id));
    const result = this.state.request(sender, message, () => {
      if (k === 'dExplore' && id === 'lever') return this.allowedLever(this.remotePlayer(sender));
      return op === 'close' && k === 'dPuzzle' || this.allowed(target, this.remotePlayer(sender));
    }, () => this.room.pullLever());
    const reply = { ...this.state.snapshot(), to: sender, req, result, ...this.state.reply(sender, req) };
    if (rev !== this.state.rev) this.publish();
    if (sender === this.playerId) this.receive(reply);
    else this.net.send(reply);
  }
  publish(){
    const snapshot = this.state.snapshot();
    this.receive(snapshot);
    if (this.net.host) this.net.send(snapshot);
  }
  receive(snapshot, initial = false){
    const previous = this.snapshot;
    if (snapshot?.to && snapshot.to !== this.playerId) return;
    const accept = acceptsExploreSnapshot(previous, snapshot, initial);
    // An acknowledgement may be older than a broadcast that arrived first.
    if (!accept && !(snapshot?.to === this.playerId && previous?.run === snapshot.run &&
        Number.isSafeInteger(snapshot.rev))) return;
    if (previous && previous.run !== snapshot.run){
      this.pending.clear();
      this.lease = null;
      this.view.hide();
    }
    if (accept && (!previous || previous.run !== snapshot.run || snapshot.rev > previous.rev)){
      const lastBand = this.door?.band;
      this.snapshot = snapshot;
      const s = this.door;
      if (s.open) this.room.open(door.layoutDoor);
      if (this.lease !== null && s.solver !== this.playerId){
        this.lease = null;
        this.view.hide();
      }
      if (lastBand !== s.band && this.lease !== null){
        this.view.input = [];
        this.view.feedback = '';
      }
      if (previous && previous.run === snapshot.run){
        const found = EXPLORE.interactables.find(spot => snapshot.found.includes(spot.id) && !previous.found.includes(spot.id));
        if (found && !initial) this.room.journal.found(found);
      }
      this.view.render();
    }
    const request = this.pending.get(snapshot.req);
    if (!snapshot.to || !request) return;
    this.pending.delete(snapshot.req);
    const { result } = snapshot;
    if (result === 'found' || result === 'read'){
      const target = this.targets.find(t => t.def.id === request.id);
      if (!this.blocked()){
        this.game.sound.play('pop');
        this.view.show('spot', target.def);
      }
    }
    if (result === 'opened' && this.door.solver === this.playerId && Number.isSafeInteger(snapshot.lease)){
      this.lease = snapshot.lease;
      if (this.blocked()) this.close();
      else this.view.show('code');
    }
    if (result === 'busy' && !this.blocked()) this.view.show('clues');
    if (result === 'wrong' && this.lease === request.lease){
      this.view.input = [];
      this.view.feedback = words('ลองเรียงใหม่อีกครั้ง', 'Try a different order.');
    }
    if (result === 'help' && this.lease === request.lease && snapshot.fill){
      this.view.input = snapshot.fill;
      this.view.feedback = '';
    }
    this.view.render();
  }
  update(){
    if (this.game.player.balloon && this.view.mode) this.close();
    if (this.net.guest){
      if (this.pending.size && performance.now() >= this.retryAt){
        this.retryAt = performance.now() + RETRY_MS;
        for (const message of this.pending.values()) this.net.send(message);
      }
      return;
    }
    if (!this.snapshot) this.publish();
    const solver = this.state.door.solver;
    if (solver !== null && !this.allowed(this.targets.at(-1), this.remotePlayer(solver))){
      this.state.release(solver);
      this.publish();
    }
  }
}
