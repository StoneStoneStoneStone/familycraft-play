import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Exercise the dungeon loop without a GPU, sound device or DOM.
const modules = {
  three: `class Object3D {
    position={set(){}}; scale={set(){}}; rotation={};
    add(){} rotateX(){} removeFromParent(){} dispose(){}
  }
  export { Object3D as MeshBasicMaterial, Object3D as SphereGeometry, Object3D as CylinderGeometry,
    Object3D as TorusGeometry, Object3D as RingGeometry, Object3D as Group, Object3D as Mesh };`,
  './audio.js': 'export function cue(){}',
  '../../ui/boss-ko.js': 'export const showBossKO = choose => globalThis.makeCard(choose)',
  '../world/voxel.js': 'export const BLOCKS = []; export const BLOCK = {};',
  '../entity/things.js': 'export const KINDS = {};',
  '../core/core.js': 'export const store = {};'
};
const hooks = registerHooks({
  resolve(specifier, context, next){
    if (Object.hasOwn(modules, specifier))
      return { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true };
    return next(specifier, context);
  }
});
const { default: balloons } = await import('../engine/rooms/dungeon/balloon.js').finally(() => hooks.deregister());

function setup(friend, fight = 'on'){
  const player = { body: { x: 0, z: 5 }, maxHp: 10, root: {}, shadow: {}, cursor: {}, mineUp(){},
    spawn(x, z){ this.target = [x,z]; } };
  const card = { update(s){ this.remaining = s.remaining; this.compact = s.compact; }, remove(){ this.closed = true; } };
  globalThis.makeCard = choose => { card.choose = choose; return card; };
  const room = { fight, doors: { bigDoor: { x: 0, z: 0 } }, spawn: [0,-10], lastDoor: () => ({ x: 0, z: -4 }),
    boss: { inRoom: p => p.z > 0, reset(){}, gate(open){ room.doors.bigDoor.open = open; }, ui: { bar: {} } } };
  const remotes = new Map();
  if (friend) remotes.set('friend', friend);
  const game = { room, player, net: { on: !!friend, remotes }, cam: {}, scene: { add(){} }, camera: { position: {} },
    sound: { tone(){} }, bus: { emit(){} }, hud: { hearts(){}, hideHint(){}, say(){} }, track(){}, t: k => k };
  balloons.init(game);
  balloons.down(game, player);
  const tick = dt => balloons.update(game, dt);
  tick(0);
  return { player, room, tick, card, remotes };
}

test('a wipe reopens the door and waits for a full-heart return choice', () => {
  for (const action of ['retry','spawn']){
    const { player, room, tick, card } = setup();
    tick(10);
    assert.equal(room.fight, 'wait');
    assert.ok(room.doors.bigDoor.open && player.balloon);
    card.choose(action);
    tick(0);
    assert.deepEqual(player.target, action === 'retry' ? [0,0] : [0,-10]);
    assert.equal(player.hp, 10);
    assert.ok(card.closed && !player.balloon);
  }
});

test('a live friend can rescue on the final tick even with a pending respawn tap', () => {
  const friend = { pos: { x: 0, z: 20 } };
  const { player, room, tick, card } = setup(friend);
  assert.equal(card.remaining, 8);
  card.choose('wait');
  tick(6);
  assert.ok(card.compact);
  friend.pos.z = 5;
  tick(1);
  card.choose('spawn');
  tick(1);
  assert.equal(room.fight, 'on');
  assert.ok(card.closed && !player.balloon);
  assert.equal(player.hp, 5);
  assert.equal(player.target, undefined);
});

test('after expiry the rescue ring closes and retry joins the running fight', () => {
  const friend = { pos: { x: 0, z: 20 } };
  const { player, room, tick, card } = setup(friend);
  tick(8);
  assert.equal(player.rescueClosed, true);
  friend.pos.z = 5;
  tick(2);
  assert.ok(player.balloon);
  card.choose('retry');
  tick(0);
  assert.deepEqual(player.target, [0,1]);
  assert.equal(room.fight, 'on');
  assert.equal(player.rescueClosed, false);
});

test('ordinary solo dungeon deaths still use four seconds and half health', () => {
  const { player, tick, card } = setup(null, 'wait');
  tick(3);
  assert.ok(player.balloon && !card.choose);
  tick(1);
  assert.equal(player.hp, 5);
  assert.deepEqual(player.target, [0,-4]);
});
