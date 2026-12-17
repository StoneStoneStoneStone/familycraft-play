// The family's mine save (engine/rooms/mine-save.js): node tests/mine-save.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMine, recordDig, regrow, powered, powerUp, daysBetween } from '../engine/rooms/mine-save.js';

test('daysBetween', () => { assert.equal(daysBetween('2026-12-16', '2026-12-17'), 1); assert.equal(daysBetween('2026-12-31', '2027-01-02'), 2); });
test('regrowAfterOneNight', () => { const s = loadMine(); recordDig(s, '1,14,2', 'coal_ore', '2026-12-16');
  assert.deepEqual(regrow(s, '2026-12-17', 1), ['1,14,2']); assert.deepEqual(s.dug, {}); });
test('notSameDay', () => { const s = loadMine(); recordDig(s, '1,14,2', 'coal_ore', '2026-12-16'); assert.deepEqual(regrow(s, '2026-12-16', 1), []); assert.ok('1,14,2' in s.dug); });
test('rubbleNeverRegrows', () => { const s = loadMine(); recordDig(s, '5,14,5', 'rubble', '2026-12-16'); assert.deepEqual(regrow(s, '2027-06-01', 1), []); assert.equal(s.dug['5,14,5'], 0); });
test('occupiedWaits', () => { const s = loadMine(); recordDig(s, 'k', 'coal_ore', '2026-12-10'); assert.deepEqual(regrow(s, '2026-12-16', 1, () => true), []); assert.deepEqual(regrow(s, '2026-12-16', 1), ['k']); });
test('badSaveIsEmpty', () => { for (const raw of [null, 3, 'x', { dug: 5, lit: 'no', power: 7 }]) assert.deepEqual(loadMine(raw), { dug: {}, lit: [], power: null, sig: null, bats: null }); });
test('powerLastsTheDate', () => { const s = loadMine(); assert.ok(!powered(s, '2026-12-16')); assert.ok(powerUp(s, '2026-12-16')); assert.ok(!powerUp(s, '2026-12-16'));
  assert.ok(powered(s, '2026-12-16')); assert.ok(!powered(s, '2026-12-17')); });
import { rekey, batDown, batsLeft } from '../engine/rooms/mine-save.js';
// review 2026-12-17: a changed map (new code or admin numbers) must not leave saved cells pointing at the wrong blocks
test('firstVisitJustSigns', () => { const st = loadMine({ dug: { '1,2,3': 0 } }); assert.deepEqual(rekey(st, 'A'), []); assert.equal(st.sig, 'A'); assert.deepEqual(st.dug, { '1,2,3': 0 }); });
test('sameMapKeepsAll', () => { const st = loadMine({ sig: 'A', dug: { k: 0 }, lit: [[1, 2, 3, 40, [0, 1, 0]]] }); assert.deepEqual(rekey(st, 'A'), []); assert.equal(st.lit.length, 1); });
test('newMapGivesLightsBack', () => { const st = loadMine({ sig: 'A', dug: { k: 0 }, lit: [[1, 2, 3, 40, [0, 1, 0]]] }); assert.deepEqual(rekey(st, 'B'), [40]); assert.deepEqual(st.dug, {}); assert.deepEqual(st.lit, []); assert.equal(st.sig, 'B'); });
// bats come back once a day, not on every visit (they drop coal)
test('batsOncePerDay', () => { const st = loadMine({}); batDown(st, '1:0', '2026-12-17'); assert.deepEqual(batsLeft(st, ['1:0', '1:1'], '2026-12-17'), ['1:1']); assert.deepEqual(batsLeft(st, ['1:0', '1:1'], '2026-12-18'), ['1:0', '1:1']); });
test('batsSurviveLoad', () => { const st = loadMine({ bats: { date: 'd', k: ['2:1'] } }); assert.deepEqual(batsLeft(st, ['2:1'], 'd'), []); });
