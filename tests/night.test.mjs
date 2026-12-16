// Night hunters rules (docs/superpowers/specs/2026-12-16-night-hunters-design.md). Run: node tests/night.test.mjs
import assert from 'node:assert/strict';
import { nearest, huntHour, modeOf, needHunter, okSpawn, rollLoot, MODES } from '../engine/entity/night.js';

const T = { from: 21, to: 4.5, homeSafe: 7, hardOn: 0,
  offPer: 0, offMax: 0, easyPer: 1, easyMax: 3, normalPer: 2, normalMax: 5, hardPer: 4, hardMax: 10, normalHp: 8, easyLoot: 1, hardLoot: 1.5, normalLoot: 1,
  boneChance: .85, boneMin: 1, boneMax: 2, coinChance: .4, coinMin: 1, coinMax: 2, bundleChance: .05, cardChance: .01,
  bigBoneMin: 3, bigBoneMax: 5, bigCoinMin: 4, bigCoinMax: 6, bigBundleChance: .3, bigCardChance: .05 };
let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };

t('nearestPicksGuest', () => {
  const r = nearest({ x: 9, z: 0 }, [{ id: 'host', x: 0, y: 0, z: 0 }, { id: 'guest', x: 10, y: 0, z: 0 }]);
  assert.equal(r.p.id, 'guest'); assert.equal(r.d, 1); });
t('nearestEmpty', () => assert.equal(nearest({ x: 0, z: 0 }, []).p, null));

t('huntHourWraps', () => {
  for (const h of [21, 23.99, 0, .5, 4.49]) assert.equal(huntHour(h, 21, 4.5), true, 'h=' + h);
  for (const h of [20.99, 4.51, 12, 19.7]) assert.equal(huntHour(h, 21, 4.5), false, 'h=' + h); });

t('modeOfReadsFlatKeys', () => { const m = modeOf('normal', T); assert.equal(m.hp, 8); assert.equal(m.per, 2); assert.equal(m.max, 5); });
t('hardHiddenFallsBackToNormal', () => { assert.equal(modeOf('hard', T).name, 'normal'); assert.equal(modeOf('hard', { ...T, hardOn: 1 }).name, 'hard'); });
t('unknownModeIsNormal', () => assert.equal(modeOf('banana', T).name, 'normal'));
t('modesList', () => assert.deepEqual(MODES, ['off', 'easy', 'normal', 'hard']));

const P = [{ id: 'a' }, { id: 'b' }];
t('quotaEasyOneEach', () => {
  const m = modeOf('easy', T);
  assert.equal(needHunter(P, [], m), 'a');
  assert.equal(needHunter(P, [{ target: 'a' }], m), 'b');
  assert.equal(needHunter(P, [{ target: 'a' }, { target: 'b' }], m), null); });
t('quotaRoomMax', () => {
  const m = modeOf('normal', T), three = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const five = [{ target: 'a' }, { target: 'a' }, { target: 'b' }, { target: 'b' }, { target: 'c' }];
  assert.equal(needHunter(three, five, m), null); });
t('quotaOff', () => assert.equal(needHunter(P, [], modeOf('off', T)), null));
t('quotaLeftPlayerFreesSlot', () => assert.equal(needHunter([{ id: 'a' }], [{ target: 'gone' }], modeOf('easy', T)), 'a'));

t('homeSafe', () => {
  assert.equal(okSpawn({ x: 3, z: 4 }, [0, 0], 7), false);
  assert.equal(okSpawn({ x: 7, z: 0 }, [0, 0], 7), true); });

const fixed = v => () => v;
t('lootAllHits', () => { const l = Object.fromEntries(rollLoot(false, 1, fixed(0), T)); assert.deepEqual(l, { bone: 1, coin: 1, bone_bundle: 1, card_nightbone: 1 }); });
t('lootNoneHits', () => assert.deepEqual(rollLoot(false, 1, fixed(.99), T), []));
t('lootBig', () => { const l = Object.fromEntries(rollLoot(true, 1, fixed(.99), T)); assert.equal(l.bone, 5); assert.equal(l.coin, 6); assert.equal(l.bone_bundle, undefined); });
t('lootHardMultiplies', () => { const l = Object.fromEntries(rollLoot(true, 1.5, fixed(0), T)); assert.equal(l.bone, 5); assert.equal(l.coin, 6); assert.equal(l.bone_bundle, 1); });
console.log(pass + ' passed');
