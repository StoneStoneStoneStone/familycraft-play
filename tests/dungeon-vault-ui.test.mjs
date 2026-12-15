import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === '../world/voxel.js')
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    if (specifier === '../entity/things.js')
      return { url: 'data:text/javascript,export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { vaultIcon, toastIcon } = await import('../engine/rooms/dungeon/vault-ui.js');
const { TUNING } = await import('../engine/data/tuning.js').finally(() => hooks.deregister());

test('Hearthstone Vault uses distinct drawn icons for contextual prompts', () => {
  const icons = ['dunLocked', 'dunLever', 'dunKey', 'dunFight'].map(key => vaultIcon(toastIcon[key]));
  assert.equal(new Set(icons).size, 4);
  for (const icon of icons) assert.match(icon, /^<svg .*aria-hidden="true".*<path /);
});

test('Vault sizes match the art direction and the shared stylesheet is linked', () => {
  const ui = TUNING.dungeonUi;
  assert.deepEqual([ui.signWidth, ui.signHeight, ui.chipWidth, ui.chipHeight, ui.toastWidth, ui.toastHeight],
    [360, 56, 220, 52, 312, 56]);
  assert.deepEqual([ui.spotWidth, ui.spotHeight, ui.codeWidth, ui.codeHeight, ui.rewardWidth, ui.rewardHeight],
    [560, 240, 864, 368, 568, 344]);
  const page = readFileSync(new URL('../game.html', import.meta.url), 'utf8');
  assert.match(page, /href="css\/vault\.css"/);
});

test('Vault quest scroll has two rolled ends, an Ink outline and a Leaf check', () => {
  const scroll = vaultIcon('quest');
  assert.equal((scroll.match(/<ellipse /g) ?? []).length, 2);
  assert.match(scroll, /stroke-width="2\.5"/);
  assert.match(scroll, /stroke="#6BAF5D"/);
});

test('Vault HP updates semantic progress and keeps the damage trail through identical guest poses', async () => {
  const { updateVaultHp } = await import('../engine/rooms/dungeon/vault-ui.js');
  const widths = new Map();
  const classes = new Map();
  const hp = {
    value: 0, max: 1, hasAttribute: () => true,
    parentElement: {
      style: { setProperty: (key, value) => widths.set(key, value) },
      classList: { toggle: (key, value) => classes.set(key, value) }
    }
  };
  updateVaultHp(hp, 40, 40);
  assert.deepEqual([hp.value, hp.max, widths.get('--vault-hp')], [40, 40, '100%']);
  updateVaultHp(hp, 30, 40);
  updateVaultHp(hp, 30, 40);
  assert.deepEqual([hp.value, widths.get('--vault-hp'), classes.get('vault-damage')], [30, '75%', true]);
  updateVaultHp(hp, 60, 60);
  assert.deepEqual([hp.value, hp.max, widths.get('--vault-hp'), classes.get('vault-damage')], [60, 60, '100%', false]);
});
