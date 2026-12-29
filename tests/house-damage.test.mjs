// Skeletons crack and slowly break house blocks (owner 2026-12-17). Run: node tests/house-damage.test.mjs
import assert from 'node:assert/strict';
import { breakHits, crackStage, pickSpot } from '../engine/entity/house-damage.js';
let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };
const T = { wallHits: 12, bigBash: 1.5 };   // rule math only; game value in TUNING.night.wallHits
const S = (x, z, wy = 1, extra = {}) => ({ x, y: 1, z, wall: { x: x + 1, y: wy, z }, d: Math.hypot(x, z), ...extra });

t('hitsByMaterial', () => { assert.equal(breakHits(.75, T), 9); assert.equal(breakHits(2.5, T), 30); assert.equal(breakHits(5, T), 60); assert.equal(breakHits(Infinity, T), Infinity); assert.equal(breakHits(undefined, T), Infinity); });
t('stages', () => { assert.equal(crackStage(1, 30), 0); assert.equal(crackStage(15, 30), 2); assert.equal(crackStage(29.9, 30), 4); assert.equal(crackStage(0, 30), -1); });
t('wallsBeforePieces', () => { const sp = [S(0, 0), S(1, 0), S(2, 0)], info = w => ({ piece: w.x !== 3, hard: 2.5, frac: 0 });
  for (let i = 0; i < 20; i++) assert.equal(pickSpot(sp, info, { rand: Math.random }).wall.x, 3); });
t('piecesWhenNothingElse', () => { const sp = [S(0, 0), S(1, 0)], info = () => ({ piece: true, hard: 2, frac: 0 }); assert.ok(pickSpot(sp, info, { rand: () => .5 })); });
t('finishTheHole', () => { const sp = [S(0, 0), S(4, 0, 2), S(1, 0)], info = () => ({ piece: false, hard: 2.5, frac: 0 }); assert.equal(pickSpot(sp, info, { rand: () => .1 }).wall.y, 2); });
t('finishHoleUnderWindow', () => { const sp = [S(0, 0), S(4, 0, 2), S(1, 0)], info = w => ({ piece: w.y === 2, hard: 2, frac: 0 }); assert.equal(pickSpot(sp, info, { rand: () => .1 }).wall.y, 2); });
t('focusOnCracked', () => { const sp = [S(0, 0), S(1, 0), S(2, 0), S(3, 0)], info = w => ({ piece: false, hard: 2.5, frac: w.x === 3 ? .4 : w.x === 2 ? .1 : 0 });
  assert.equal(pickSpot(sp, info, { focus: true, rand: () => .9 }).wall.x, 3); });
t('notFocusSpreads', () => { const sp = [S(0, 0), S(1, 0), S(2, 0), S(3, 0)], info = w => ({ piece: false, hard: 2.5, frac: w.x === 3 ? .4 : 0 }), seen = new Set();
  for (let i = 0; i < 60; i++) seen.add(pickSpot(sp, info, { focus: false, rand: Math.random }).wall.x); assert.ok(seen.size >= 3); });
t('skipsClaimedAndRecent', () => { const sp = [S(0, 0), S(1, 0), S(5, 0)], info = w => ({ piece: false, hard: 2.5, frac: 0, claimed: w.x === 1, recent: w.x === 2 });
  for (let i = 0; i < 20; i++) assert.equal(pickSpot(sp, info, { rand: Math.random }).wall.x, 6); });
t('softerMoreOften', () => { const sp = [S(0, 0), S(1, 0)], info = w => ({ piece: false, hard: w.x === 1 ? .75 : 5, frac: 0 }); let soft = 0;
  for (let i = 0; i < 400; i++) if (pickSpot(sp, info, { rand: Math.random }).wall.x === 1) soft++; assert.ok(soft > 280, 'soil picked ' + soft); });
t('unbreakableSkipped', () => { const sp = [S(0, 0), S(1, 0)], info = w => ({ piece: false, hard: w.x === 1 ? Infinity : 2, frac: 0 }); for (let i = 0; i < 20; i++) assert.equal(pickSpot(sp, info, { rand: Math.random }).wall.x, 2); });
t('emptyGivesNull', () => { assert.equal(pickSpot([], () => ({}), {}), null); });
console.log(pass, 'passed');
