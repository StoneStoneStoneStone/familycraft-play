import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Keep the production tuning, catalogs and combat methods. Stub browser rendering only.
globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop(){} }), fillRect(){} }) }) };
const voxel = 'export const BLOCK = new Proxy({}, { get: (o,k) => o[k] ??= Object.keys(o).length + 1 }), BLOCKS = [], blockMaterials = null;';
const browser = {
  'three/addons/utils/SkeletonUtils.js': 'export const clone = null;',
  three: 'export class Quaternion {} export class Matrix4 {} export class CanvasTexture {} export class SpriteMaterial {} export class MeshStandardMaterial {} export class Raycaster {} export class Vector2 {} export class Vector3 { constructor(x,y,z){ Object.assign(this,{x,y,z}); } }',
  'three/addons/geometries/RoundedBoxGeometry.js': 'export class RoundedBoxGeometry {}',
  'three/addons/loaders/GLTFLoader.js': 'export class GLTFLoader {}',   // things.js (island v6 scarecrow / props)
  '../world/voxel.js': voxel,
  './voxel.js': voxel,   // farm.js (player.js reads its CROPS)
  'three/addons/utils/BufferGeometryUtils.js': 'export const mergeGeometries = null;',
  '../core/core.js': 'export const store = {}, angDiff = (a,b) => b-a;',
  './critter-models.js': 'export const critterModel = null, upgrade = null;',
  '../fx/materials.js': 'export const clay = null, shadowAll = null;',
  './character.js': 'export const heldMesh = null;'
};
const hooks = registerHooks({ resolve(spec, ctx, next){
  return Object.hasOwn(browser, spec) ? { url: 'data:text/javascript,' + encodeURIComponent(browser[spec]), shortCircuit: true } : next(spec, ctx);
} });
const { TUNING, apply, snapshot } = await import('../engine/data/tuning.js');
const { ITEMS, Inventory } = await import('../engine/items/items.js');
hooks.deregister();

let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };
const admin = readFileSync('admin.html','utf8');
const original = snapshot();
t('defaults', () => {
  const expected = { dazeSec:1.5, waitSec:45, soloSec:5, allDownSec:4,
    helpRange:2.5, holdSec:3, holdGrace:2, reviveHp:5, reviveShield:3,
    bankCells:5, starCount:5, starSpin:.5, camPush:.08, confetti:12,
    cheerSec:.8, thanksSec:2, pinPx:22 };
  assert.deepEqual(TUNING.downed, expected);
  assert.deepEqual(snapshot().tuning.downed, expected);
  const fields = admin.match(/downedFields\s*:\s*\{([^}]+)\}/)?.[1] || '';
  for (const k of Object.keys(expected)) assert.match(fields, new RegExp(k+"\\s*:\\s*['\"][ก-๙]"));
  const data = snapshot(); data.tuning.downed.holdSec = 4; apply(data);
  assert.equal(TUNING.downed.holdSec, 4); });
apply(original);

const { pouchable } = await import('../engine/entity/downed.js');
t('catalog', () => {
  for (const id of ['log','iron','bone','bone_bundle','apple','corn','gel','rope','seeds','bone_meal'])
    assert.equal(pouchable(ITEMS[id]),true,id);
  for (const id of ['hand','coin','plan_beaver','can','sickle','rod_wood','sword_bone','pickaxe_iron'])
    assert.equal(pouchable(ITEMS[id]),false,id); });

const { Pouches } = await import('../engine/entity/pouches.js');
t('partialReturn', () => {
  const inv = new Inventory({emit(){}});
  inv.slots[0]={id:'apple',n:4}; inv.slots[8]={id:'log',n:7};
  inv.slots[9]={id:'can',n:1,d:12,w:2};
  const pos={x:1,y:2,z:3}, bags=new Pouches(ITEMS);
  bags.put('one','a',pos,inv);
  assert.deepEqual(inv.slots[9],{id:'can',n:1,d:12,w:2});
  assert.equal(inv.count('apple')+inv.count('log'),0);
  inv.add('bone',1); bags.put('two','a',pos,inv);
  const copy=new Pouches(ITEMS,JSON.parse(JSON.stringify(bags.save())));
  assert.equal(copy.list.length,2); assert.equal(copy.take('one','b',inv),0);
  inv.slots=inv.slots.map(()=>({id:'stone',n:64})); inv.slots[0]={id:'apple',n:15};
  assert.equal(copy.take('one','a',inv),1);
  assert.deepEqual(copy.list[0].items,[{id:'apple',n:3},{id:'log',n:7}]);
  inv.slots.fill(null); assert.equal(copy.take('one','a',inv),10);
  assert.equal(copy.take('one','a',inv),0); assert.equal(copy.list[0].uid,'two'); });
console.log(pass + ' passed');
