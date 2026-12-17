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
import { mineLosses, takeFrom } from '../engine/rooms/mine-bag.js';
// review 2026-12-17: crafting or placing lights in the mine must come off the home bag too, or every visit copies items
test('craftInputsAreLost', () => assert.deepEqual(mineLosses(S(['iron', 5], ['copper', 5]), S(['battery_small', 5])), [{ id: 'iron', n: 5 }, { id: 'copper', n: 5 }]));
test('placedTorchIsLost', () => assert.deepEqual(mineLosses(S(['torch', 4]), S(['torch', 1])), [{ id: 'torch', n: 3 }]));
test('wornToolsNeverLost', () => assert.deepEqual(mineLosses(S(['pickaxe', 1, 10]), S()), []));
test('takeFromEmptiesSlots', () => { const inv = S(['iron', 2], ['iron', 3], ['copper', 1]); takeFrom(inv, [{ id: 'iron', n: 4 }, { id: 'copper', n: 1 }]); assert.deepEqual(inv, [null, { id: 'iron', n: 1 }, null]); });
