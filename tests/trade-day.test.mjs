// Daily trading boat rules (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md). Run: node tests/trade-day.test.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
/* tuning.js pulls in browser modules (three.js, the store): stub them, like tests/boss-logic.test.mjs */
const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href;
const stub = { '../world/voxel.js': 'export const BLOCKS = []; export const BLOCK = {};', '../core/core.js': 'export const store = {};', '../entity/things.js': 'export const KINDS = {};' };
const hooks = registerHooks({ resolve(spec, ctx, next){ if (Object.hasOwn(stub, spec) && (ctx.parentURL === tuningUrl || spec === '../world/voxel.js')) return { url: 'data:text/javascript,' + encodeURIComponent(stub[spec]), shortCircuit: true }; return next(spec, ctx); } });
const { TUNING } = await import(tuningUrl);
const { boatPhase, dailyStock, newOrder, applyDelivery, sellValue, canBuy, CROPS } = await import('../engine/world/trade-day.js');
hooks.deregister();
const T = TUNING.tradeBoat, C = TUNING.crops;
assert.equal(boatPhase(3, T), 'away'); assert.equal(boatPhase(6.2, T), 'arriving'); assert.equal(boatPhase(12, T), 'docked');
assert.equal(boatPhase(18.2, T), 'leavingSoon'); assert.equal(boatPhase(18.7, T), 'leaving'); assert.equal(boatPhase(20, T), 'away');
assert.deepEqual(dailyStock(7, T), dailyStock(7, T));
assert.notDeepEqual(dailyStock(7, T).map(s => s.id), dailyStock(8, T).map(s => s.id));
assert.equal(new Set(dailyStock(7, T).map(s => s.id)).size, 4);   // three of the day + the special fertiliser, always on offer (crop harvest Task 3)
assert.equal(dailyStock(7, T).at(-1).id, 'fertiliser');
assert.ok(dailyStock(7, T).every(s => s.price > 0));
for (let d = 1; d < 40; d++){ const o = newOrder(d, T), total = Object.values(o.need).reduce((a, b) => a + b, 0), k = Object.keys(o.need).length;
  assert.ok(total >= T.orderMin && total <= T.orderMax, 'total ' + total); assert.ok(k >= 1 && k <= 2); assert.ok(Object.keys(o.need).every(id => CROPS.includes(id))); assert.equal(o.done, false); }
const o = newOrder(5, T), ids = Object.keys(o.need);
assert.equal(applyDelivery(o, ids[0], 100), o.need[ids[0]]);
assert.equal(applyDelivery(o, ids[0], 5), 0);
assert.equal(applyDelivery(o, 'gel', 5), 0);
assert.equal(applyDelivery(o, ids[0], -3), 0);
for (const id of ids.slice(1)) applyDelivery(o, id, 1), applyDelivery(o, id, 100);
assert.equal(o.done, true);
assert.equal(sellValue('corn', 3, C), 3 * C.sellPrice.corn); assert.equal(sellValue('corn', 0, C), 0); assert.equal(sellValue('gel', 3, C), 0);
assert.equal(canBuy(5, 5), true); assert.equal(canBuy(4, 5), false);
console.log('trade-day ok');
