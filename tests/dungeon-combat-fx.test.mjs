import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const modules = {
  '../world/voxel.js': 'export const BLOCKS = []; export const BLOCK = {};',
  '../entity/things.js': 'export const KINDS = {};',
  '../core/core.js': 'export const store = {};'
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (Object.hasOwn(modules, specifier))
      return { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { advanceChain, crossings, LinePicker, placeNumber } =
  await import('../engine/ui/combat-fx-logic.js').finally(() => hooks.deregister());

test('chains are per attacker, inclusive at 900 ms, and keep counting beyond badge cap', () => {
  const hits = new Map();
  for (let i = 0; i < 5; i++) assert.deepEqual(advanceChain(hits, 'a', i * 900), { count: i + 1, badge: Math.min(i + 1, 3) });
  assert.equal(advanceChain(hits, 'b', 3600).count, 1);
  assert.equal(advanceChain(hits, 'a', 4501).count, 1);
});

test('crossings honor the exact thresholds and fire once per encounter', () => {
  const seen = new Set();
  assert.deepEqual(crossings(.51, .5, seen), ['half']);
  assert.deepEqual(crossings(.5, .2, seen), []);
  assert.deepEqual(crossings(.2, .19, seen), ['low']);
  assert.deepEqual(crossings(1, .1, seen), []);
  assert.deepEqual(crossings(1, 0, new Set()), []);
});

test('line priority, shared/hit cooldowns, blocking and alternate rotation', () => {
  const lines = new LinePicker();
  assert.equal(lines.pick(0, ['chain3', 'back'], true), null);
  assert.equal(lines.pick(0, ['chain3', 'back', 'half', 'low']), '08');
  assert.equal(lines.pick(4999, ['back']), null);
  assert.equal(lines.pick(5000, ['back']), '04');
  assert.equal(lines.pick(11999, ['chain5']), null);
  assert.equal(lines.pick(12000, ['back']), '05');
  assert.equal(lines.pick(19000, ['back']), '04');
});

test('number tries the opposite side with clearance, then declines if both sides are blocked', () => {
  const right = { left: 220, right: 350, top: 0, bottom: 240 };
  const left = { left: 50, right: 180, top: 0, bottom: 240 };
  const args = [200, 120, 60, 40, 400, 240];
  assert.equal(placeNumber(...args, [right]).side, 'left');
  assert.equal(placeNumber(...args, [right, left]), null);
});

test('placeNumber slides down below a top HUD bar instead of giving up', () => {
  const hud = [{ left: 353, top: 20, right: 826, bottom: 96 }, { left: 14, top: 12, right: 266, bottom: 260 }];
  const spot = placeNumber(520, 99, 138, 262, 1180, 620, hud, 8);
  assert.ok(spot, 'a spot must be found');
  assert.ok(spot.top >= 96 + 8, 'below the HP bar');
});
