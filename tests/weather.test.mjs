// node tests/weather.test.mjs — rainy days are a pure function of the island day, so every player in a room sees the same sky.
import assert from 'node:assert/strict';
import { rainy, roll } from '../engine/world/weather.js';

const C = { chance: .35, firstDay: 2 };
// before firstDay it never rains (a new island starts sunny)
for (let d = 0; d < C.firstDay; d++) assert.equal(rainy(d, C), false, 'day ' + d + ' must be dry');
// never two rainy days in a row, over a long run
let n = 0, prev = false; for (let d = 0; d < 5000; d++){ const r = rainy(d, C); assert.ok(!(r && prev), 'two rainy days in a row at ' + d); prev = r; n += r; }
// roughly chance*(1-chance) of days are rainy (about 1 in 4-5)
const share = n / 5000; assert.ok(share > .17 && share < .29, 'rainy share ' + share);
// same answer every call (deterministic, no Math.random)
for (let d = 0; d < 200; d++) assert.equal(rainy(d, C), rainy(d, C));
assert.ok(roll(7) >= 0 && roll(7) < 1);
// chance 0 = never, chance 1 = every other day at most
for (let d = 0; d < 300; d++) assert.equal(rainy(d, { chance: 0, firstDay: 0 }), false);
assert.equal(rainy(10, { chance: 1, firstDay: 0 }) && rainy(11, { chance: 1, firstDay: 0 }), false);
console.log('weather ok, rainy share', share.toFixed(3));
