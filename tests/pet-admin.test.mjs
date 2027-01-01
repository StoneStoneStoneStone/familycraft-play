import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Tuning imports browser rendering modules; stub them (same pattern as boss-logic.test.mjs).
const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href;
const itemsUrl = new URL('../engine/items/items.js', import.meta.url).href;
const browserModules = {
  '../core/core.js': 'export const store = {};',
  '../entity/things.js': 'export const KINDS = {};',
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((context.parentURL === tuningUrl || context.parentURL === itemsUrl) && specifier === '../world/voxel.js') {
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    }
    if (context.parentURL === tuningUrl && Object.hasOwn(browserModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(browserModules[specifier]), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { TUNING } = await import(tuningUrl).finally(() => hooks.deregister());

test('admin TUNE_TH has a Thai label for the pet group and every pet number', () => {
  const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const block = admin.match(/^Object\.assign\(TUNE_TH, \{ pet:[^\n]*\}\);/m)?.[0];
  assert.ok(block, 'pet TUNE_TH Object.assign block not found');
  const keys = ['pet', ...Object.keys(TUNING.pet)];
  assert.ok(keys.length > 20);
  for (const key of keys) {
    assert.match(block, new RegExp(`\\b${key}\\s*:\\s*'[^']*[\\u0E00-\\u0E7F][^']*'`), `Missing Thai label for pet.${key}`);
  }
});
