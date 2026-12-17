import test from 'node:test';
import assert from 'node:assert/strict';
import { BladeHistory, sampleFade, weaponSwing, activeStroke, strokeStyle, swingFlags, releaseFade } from '../engine/fx/slash-logic.js';

test('history copies world points, wraps oldest first and reuses slots', () => {
  const h = new BladeHistory(3), tip = { x: 0, y: 2, z: 3 }, inner = { x: 1, y: 0, z: -1 };
  h.push(tip, inner);
  const first = h.at(0);
  for (let i = 1; i <= 3; i++){ tip.x = i; h.push(tip, inner); }
  inner.z = 8;
  assert.equal(h.count, 3);
  assert.deepEqual([0,1,2].map(i => h.at(i).tip.x), [1,2,3]);
  assert.equal(h.at(2).inner.z, -1);
  assert.equal(h.at(2), first);
  h.clear();
  assert.equal(h.count, 0);
  h.push(inner, tip);
  assert.equal(h.at(0), first);
});
test('sample opacity rises from transparent to opaque and expires after release', () => {
  assert.equal(sampleFade(0, 1, 0), 0);
  assert.deepEqual([0,1,2].map(i => sampleFade(i, 3, 0)), [0,.5,1]);
  assert.equal(sampleFade(2, 3, .5), .5);
  assert.equal(sampleFade(2, 3, 1.1), 0);
});
test('only weapon slashes and charged combat strikes qualify', () => {
  const sword = { kind:'sword', melee:{} }, axe = { tool:'axe', melee:{} };
  assert.ok(weaponSwing({ type:'slash', effect:'none' }, sword));
  assert.ok(weaponSwing({ type:'strike', level:2 }, sword));
  assert.ok(weaponSwing({ type:'strike', level:1, effect:'combat' }, axe));
  for (const type of ['eat','punch','mine','charge','tap','till']) assert.ok(!weaponSwing({ type, level:1 }, sword));
  for (const effect of ['dig','legacyDig','till']) assert.ok(!weaponSwing({ type:'strike', effect, level:1 }, axe));
  assert.ok(!weaponSwing({ type:'slash' }, {}));
  assert.ok(!weaponSwing({ type:'strike', level:0 }, sword));
  assert.ok(!weaponSwing(null, sword));
});
test('window follows contact on the swing clock and excludes windup and recovery', () => {
  const a = { dur:.5, contactPhase:.6 };
  assert.deepEqual([0,.45,.6,.7,.95].map(phase => activeStroke({ ...a, phase }, { leadMs:100, followMs:80 })), [false,true,true,true,false]);
});

test('charged and confirmed critical strokes widen and split, reduced motion shortens and dims', () => {
  const cfg = { samples:10, lifeMs:160, opacity:1, calmScale:.5, calmOpacity:.4, width:.6, heavyScale:1.3 };
  const normal = strokeStyle({}, cfg, false);
  assert.deepEqual(normal, { samples:10, lifeMs:160, opacity:1, width:.6, split:false });
  for (const a of [{ level:2 }, { crit:true }, { back:true }]){
    const heavy = strokeStyle(a, cfg, true);
    assert.ok(heavy.split && heavy.width > normal.width);
    assert.deepEqual([heavy.samples, heavy.lifeMs, heavy.opacity], [5,80,.4]);
  }
});
test('remote combat flags are explicit and cannot promote digging or string-valued crits', () => {
  const axe = { melee:{}, tool:'axe' };
  const action = { type:'strike', level:1 };
  assert.ok(weaponSwing({ ...action, ...swingFlags({ combat:true }) }, axe));
  assert.ok(!weaponSwing({ ...action, ...swingFlags({ combat:'false' }) }, axe));
  assert.equal(swingFlags({ crit:'true' }).crit, false);
  assert.equal(swingFlags({ crit:true }).crit, true);
});

test('ribbon starts fading in recovery and expires one lifetime after the swing ends', () => {
  assert.equal(releaseFade(0, 135, 160), 0);
  assert.ok(releaseFade(135, 135, 160) > 0 && releaseFade(135, 135, 160) < 1);
  assert.equal(releaseFade(295, 135, 160), 1);
  assert.equal(releaseFade(80, 0, 160), .5);
});

import { crescentFrame, cutPlane } from '../engine/fx/slash-logic.js';
const arc = { wipeMs:80, holdMs:40, fadeMs:130, expand:1.12, arcOpacity:.95, calmOpacity:.6, calmScale:.6 };
test('crescent wipes across contact, holds, expands and expires', () => {
  const frame = ms => crescentFrame(ms, arc, false);
  assert.equal(frame(-41).opacity, 0);
  assert.equal(frame(0).wipe, .5);
  assert.deepEqual(frame(40), { wipe:1, opacity:.95, scale:1 });
  assert.deepEqual(frame(80), frame(40));
  assert.equal(frame(145).opacity, .475);
  assert.equal(frame(145).scale, 1.06);
  assert.equal(frame(210).opacity, 0);
  assert.equal(crescentFrame(24, arc, true).opacity, .6);
  assert.equal(crescentFrame(90, arc, true).scale, 1);
  assert.equal(crescentFrame(127, arc, true).opacity, 0);
});
test('pose overrides cut index, including airborne chop and remote spin', () => {
  assert.equal(cutPlane({cut:1}), 'horizontal');
  assert.equal(cutPlane({pose:'straight',cut:1}), 'vertical');
  assert.equal(cutPlane({pose:'chop'}), 'vertical');
  assert.equal(cutPlane({pose:'spin'}), 'horizontal');
  assert.equal(cutPlane({pose:'stab'}), 'diagonal');
});

import { projectedRadius, arcBands } from '../engine/fx/slash-logic.js';
const display = { radiusHeights:1.8, chargedScale:1.3, maxRadius:.22, outlinePx:2.5, creamWidth:.23 };
test('local radius tracks projected height and caps even the expanded echo at 22% of the viewport', () => {
  assert.equal(projectedRadius(70,620,false,1,display),126);
  assert.equal(projectedRadius(50,620,true,1,display),117);
  assert.equal(projectedRadius(70,620,true,1.12,display),136.4);
  assert.equal(projectedRadius(70,390,false,1,display),85.8);
});
test('Ink is confined to the outside and tapers away before the Sun and Cream bands cross', () => {
  assert.deepEqual(arcBands(0,display), [0,0,0,0]);
  for (const width of [.1,1,5,15,32]){
    const [outer,ink,sun,core] = arcBands(width,display);
    assert.ok(outer < ink && ink < sun && sun < core);
    assert.equal(core,width);
    assert.ok(ink <= 2.5);
    if (width >= 15) assert.equal(ink,2.5);
  }
});
