// Zoomy Fox battery step (owner 2026-12-16, S1): make a toy cell at the bench, then complete the circuit at the kart.
// Pure rules, no browser. Run: node tests/battery.test.mjs
import assert from 'node:assert/strict';
let fails = 0;
const check = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ' -> ' + e.message); } };
import { registerHooks } from 'node:module';
globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop(){} }), fillRect(){} }) }) };
const stub = {
  three: 'export class CanvasTexture {} export class SpriteMaterial {} export class MeshStandardMaterial {} export class Raycaster {} export class Vector2 {} export class Vector3 { constructor(x,y,z){ Object.assign(this,{x,y,z}); } }',
  'three/addons/geometries/RoundedBoxGeometry.js': 'export class RoundedBoxGeometry {}',
  'three/addons/loaders/GLTFLoader.js': 'export class GLTFLoader {}',   // things.js (island v6 scarecrow / props)
  '../world/voxel.js': 'export const BLOCK = {}, BLOCKS = [];',
  './voxel.js': 'export const BLOCK = {}, BLOCKS = [];',   // farm.js (player.js reads its CROPS)
  'three/addons/utils/BufferGeometryUtils.js': 'export const mergeGeometries = null;',
  '../core/core.js': 'export const store = {}, angDiff = (a,b) => b-a;',
  './critter-models.js': 'export const critterModel = null, upgrade = null;',
  '../fx/materials.js': 'export const clay = null, shadowAll = null;',
  './character.js': 'export const heldMesh = null;',
  '../entity/things.js': 'export const KINDS = {};'
};
const hooks = registerHooks({ resolve(spec, ctx, next){ return Object.hasOwn(stub, spec) ? { url: 'data:text/javascript,' + encodeURIComponent(stub[spec]), shortCircuit: true } : next(spec, ctx); } });
const L = await import('../engine/rooms/battery-logic.js');
const { TUNING } = await import('../engine/data/tuning.js');
const { ITEMS } = await import('../engine/items/items.js');
hooks.deregister();

await check('item battery_small exists and stacks', () => { assert.ok(ITEMS.battery_small); assert.ok(ITEMS.battery_small.stack >= 1); });
await check('recipe lives in TUNING.mine.battery.small (item battery_small, shared with the mine lift)', () => {
  const t = TUNING.mine.battery.small; assert.ok(t.iron >= 1 && t.copper >= 1);
  assert.deepEqual(L.batteryNeed(), { iron: t.iron, copper: t.copper });
});
await check('bench order: copper, paste, iron, lid (the paste sits BETWEEN the two metals)', () => {
  assert.deepEqual(L.BENCH.map(s => s.id), ['copper', 'paste', 'iron', 'lid']);
});
await check('bench: only the next part is accepted, then done', () => {
  let s = L.benchStart(); assert.equal(s.step, 0);
  let r = L.benchTap(s, 'iron'); assert.equal(r.ok, false); assert.equal(r.s.step, 0);
  for (const id of ['copper', 'paste', 'iron']){ r = L.benchTap(r.s, id); assert.equal(r.ok, true); assert.equal(r.done, false); }
  r = L.benchTap(r.s, 'lid'); assert.equal(r.ok, true); assert.equal(r.done, true);
});
await check('circuit: wire conducts, wood and plastic are insulators', () => {
  assert.deepEqual(L.PIECES.map(p => p.id), ['wire', 'wood', 'plastic']);
  assert.equal(L.circuitPick('wire').ok, true);
  for (const id of ['wood', 'plastic']){ const r = L.circuitPick(id); assert.equal(r.ok, false); assert.equal(r.why, 'insulator'); }
});
await check('circuit: the lamp lights only with the wire in AND the switch on', () => {
  assert.equal(L.lit({ piece: null, on: true }), false);
  assert.equal(L.lit({ piece: 'wire', on: false }), false);
  assert.equal(L.lit({ piece: 'wood', on: true }), false);
  assert.equal(L.lit({ piece: 'wire', on: true }), true);
});
await check('race gate: new karts need the lamps lit; karts built before the battery step keep racing (bonus job)', () => {
  assert.equal(L.canRace({ stage: 2 }), false);
  assert.equal(L.canRace({ stage: 3, batReq: true, lit: false }), false);
  assert.equal(L.canRace({ stage: 3, batReq: true, lit: true }), true);
  assert.equal(L.canRace({ stage: 3 }), true);   // old save: no batReq flag
});
await check('words use the KS2 terms: no ถ่าน words, electricity/ไฟฟ้า, circuit/วงจร, no "power"', () => {
  const W = L.WORDS; for (const [k, v] of Object.entries(W.th)) assert.ok(!/ถ่าน(?!หิน|ไฟฉาย)/.test(v), 'th ' + k + ': ' + v);
  for (const [k, v] of Object.entries(W.en)) assert.ok(!/\bpower\b/i.test(v), 'en ' + k + ': ' + v);
  assert.deepEqual(Object.keys(W.th).sort(), Object.keys(W.en).sort());
});
await check('admin labels exist for the new numbers', async () => {
  const fs = await import('node:fs'); const a = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const k of ['mine:', 'battery:', 'small:', 'iron:']) assert.ok(a.includes(k), k);
});
await check('no coal left in the battery words (recipe is iron + copper, owner 2026-12-17)', () => {
  assert.ok(!/coal|ถ่าน/i.test(JSON.stringify(L.WORDS)), "coal word left");
});
await check("every new Fox battery line has its voice clip in both languages (ElevenLabs 2026-12-17)", async () => {
  const fs = await import('node:fs');
  for (const id of ['B1', 'B2', 'H1', 'H2', 'B3', 'B5', 'B6', 'B7', 'J1']) for (const l of ['th', 'en'])
    assert.ok(fs.statSync(new URL(`../music/voice/jingjok-sing/quest/${id}-${l}.mp3`, import.meta.url)).size > 8000, id + '-' + l);
});
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
