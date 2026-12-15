// What a family brings home from the mine (engine/rooms/mine-bag.js). Run: node tests/mine-bag.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mineGains } from '../engine/rooms/mine-bag.js';
const S = (...a) => a.map(e => e || []).map(([id, n, d]) => id ? { id, n, ...(d != null ? { d } : {}) } : null);

test('gainsOnlyPositive', () => assert.deepEqual(mineGains(S(['stone', 3], ['coal_ore', 2]), S(['stone', 9], ['coal_ore', 2])), [{ id: 'stone', n: 6 }]));
test('coinsNotStaged', () => assert.deepEqual(mineGains(S(['coins', 1]), S(['coins', 40])), []));
test('usedItemsNotNegative', () => assert.deepEqual(mineGains(S(['pickaxe', 1, 10], ['apple', 2]), S(['pickaxe', 1, 3], ['apple', 1])), []));
test('newStackCounted', () => assert.deepEqual(mineGains(S(['pickaxe', 1]), S(['pickaxe', 1], ['coal_ore', 7])), [{ id: 'coal_ore', n: 7 }]));
test('splitStacksAdded', () => assert.deepEqual(mineGains(S(['stone', 60]), S(['stone', 64], null, ['stone', 10])), [{ id: 'stone', n: 14 }]));
test('badInputGivesNothing', () => { assert.deepEqual(mineGains(null, undefined), []); assert.deepEqual(mineGains({ sword: 1 }, S(['stone', 2])), [{ id: 'stone', n: 2 }]); });
