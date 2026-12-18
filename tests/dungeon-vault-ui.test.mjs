import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === 'three') return { url:'data:text/javascript,export class Vector3 {}', shortCircuit:true };
    if (specifier === '../../core/i18n.js') return { url:'data:text/javascript,export const i18n = {lang:"en"}', shortCircuit:true };
    if (specifier === '../world/voxel.js')
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    if (specifier === '../entity/things.js')
      return { url: 'data:text/javascript,export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { journalDock, bubblePosition, questId } = await import('../engine/rooms/dungeon/vault-ui.js');
const { Journal } = await import('../engine/rooms/dungeon/journal.js');
const { TUNING } = await import('../engine/data/tuning.js').finally(() => hooks.deregister());

test('journal copies actual hero bounds, including fractional widths and safe insets', () => {
  for (const [width, height, left, bottom] of [[1180,620,14,105],[844,390,34,72],[972,467,19,80]]){
    const hero = { width: width / 4.3, left, bottom };
    assert.deepEqual(journalDock(hero, 8), { width: hero.width+'px', left: left+'px', top: bottom+8+'px' });
  }
});

test('bubble prefers above, then beside and falls back when controls block placement', () => {
  const place = obstacles => bubblePosition(400,200,150,56,844,390,obstacles,12);
  assert.deepEqual(place([]), { left:325, top:132, side:'above' });
  const hero = {left:370,right:430,top:120,bottom:270};
  assert.equal(place([hero]), null);
  assert.equal(place([{...hero,bottom:150}]).side, 'right');
});

test('durable objectives follow lever, plate, pickup and combat state', () => {
  const room = { fight:'wait', lever:{on:false}, keySpot:{state:{elapsed:null}}, key:{carrier:null}, bigDoor:{open:false} };
  assert.equal(questId(room,false),'find');
  assert.equal(questId(room,true),'fight');
  room.lever.on=true;
  assert.equal(questId(room,false),'plate');
  room.keySpot.state.elapsed=0;
  assert.equal(questId(room,false),'grab');
  room.key.carrier='me';
  assert.equal(questId(room,false),'door');
  room.fight='on';
  assert.equal(questId(room,false),'boss');
});

test('Vault sizes match the art direction and the shared stylesheet is linked', () => {
  const ui = TUNING.dungeonUi;
  assert.deepEqual([ui.questNewMs,ui.questDoneMs,ui.questRiseMs,ui.questRise,ui.cluePopMs,ui.bubbleGap],
    [2200,1800,160,8,240,12]);
  assert.deepEqual([ui.spotWidth, ui.spotHeight, ui.codeWidth, ui.codeHeight, ui.rewardWidth, ui.rewardHeight],
    [560, 240, 864, 368, 568, 344]);
  const page = readFileSync(new URL('../game.html', import.meta.url), 'utf8');
  assert.match(page, /href="css\/vault\.css"/);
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

test('journal keeps the active objective through temporary feedback and suppressed discoveries', t => {
  const journal = Object.create(Journal.prototype);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.matchMedia = () => ({ matches:true });
  t.after(() => { delete globalThis.matchMedia; });
  Object.assign(journal, { room:{fight:'wait', lever:{on:true}, keySpot:{state:{elapsed:null}},
    key:{carrier:null}, bigDoor:{open:false}}, card:{dataset:{}}, task:{dataset:{}}, text:{}, icon:{}, label:{} });
  const read = () => { journal.draw(); return [journal.label.textContent,journal.text.textContent]; };
  journal.update(false);
  assert.deepEqual(read(), ['New quest','Step on the plate']);
  now = 2200;
  journal.update(false);
  assert.deepEqual(read(), ['Quest','Step on the plate']);
  const spot = { gives:{clue:{slot:3}} };
  journal.found(spot);
  assert.deepEqual(read(), ['Complete!','Found clue 3']);
  now += 1800;
  assert.deepEqual(read(), ['Quest','Step on the plate']);
  journal.active = {id:'lever'};
  journal.found(spot);
  assert.deepEqual(read(), ['In reach','Step on the plate']);
  journal.active = null;
  journal.room.key.carrier = 'me';
  journal.update(false);
  assert.deepEqual(read(), ['Complete!','Key collected']);
  now += 1800;
  assert.deepEqual(read(), ['Quest','Go to the boss door']);
  journal.room.fight = 'on';
  journal.update(false);
  journal.found(spot);
  journal.hint = 'Old notice';
  assert.deepEqual(read(), ['Boss fight','Beat Bone Bud']);
});
