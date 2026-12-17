// Robobit + TurBot unlock quest (plan docs/superpowers/plans/2026-12-10-robots-unlock-quest.md).
// Logic checks run in node; the island checks need the server: BASE=http://127.0.0.1:8794/ node --test tests/robots-quest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partOf, PARTS, TPARTS, legCorner } from '../engine/rooms/quest-robots-parts.js';
import { robotSpots, isWater, cellKind, LAYOUT } from '../engine/rooms/island-layout.js';
// tuning.js pulls in three.js, so read the robots line as text
const ROBOTS = Function('return ' + readFileSync(new URL('../engine/data/tuning.js', import.meta.url), 'utf8').match(/\n  robots: (\{[^}]*\})/)[1])();

const meshNames = file => { const b = readFileSync(new URL('../' + file, import.meta.url)), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len));
  return j.nodes.filter(n => n.mesh !== undefined).map(n => n.name); };

test('every robot mesh belongs to head, body or legs, and each part has meshes', () => {
  for (const [robot, file] of [['rabbit', 'models/robobit-anim.glb'], ['turtle', 'models/turbot-anim.glb']]){
    const names = meshNames(file), got = Object.fromEntries(PARTS.map(p => [p, 0]));
    for (const n of names){ const p = partOf(robot, n); assert.ok(PARTS.includes(p), n); got[p]++; }
    for (const p of PARTS) assert.ok(got[p] > 0, robot + ' has no ' + p);
  }
  assert.equal(partOf('rabbit', 'rb_boot.001'), 'legs'); assert.equal(partOf('rabbit', 'rb_ear_tall'), 'head'); assert.equal(partOf('rabbit', 'rb_body'), 'body');
  assert.equal(partOf('turtle', 'wood_foot.002'), 'legs'); assert.equal(partOf('turtle', 'neck_fold.004'), 'head'); assert.equal(partOf('turtle', 'shell_flank'), 'body');
});

test('robots stand in their plot, TurBot parts lie on dry land off the islanders\' plots', () => {
  const s = robotSpots(), P = LAYOUT.rabbitTurtle.plot, inR = (r, [x, z]) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
  for (const k of ['robobit', 'turbot']) assert.ok(inR(P, s[k]), k + ' outside plot ' + s[k]);
  for (const k of TPARTS.filter(k => k !== 'head')){   // the head lies on its rock (a stone block), so only the ground parts need dry land
    assert.ok(!isWater(...s[k]), k + ' in water ' + s[k] + ' ' + cellKind(...s[k]));
    for (const h of Object.values(LAYOUT.hosts)) assert.ok(!inR(h.plot, s[k]), k + ' on a host plot');
  }
  // owner 2026-12-17: the rock stays clear of the code yard, and the four feet lie apart round the island
  const C = [(P[0] + P[1]) / 2, (P[2] + P[3]) / 2], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  assert.ok(d(s.head, C) >= 15, 'rock too close to the yard ' + s.head);
  // owner 2026-12-18 (option A): the rock sits at the east woods' edge beside the boatyard trail, out of the big open meadow
  const L = LAYOUT.rabbitTurtle.ledge, M = LAYOUT.meadow;
  assert.deepEqual(L, [73, 75, 76, 78]);
  assert.ok(L[0] > M[1] || L[1] < M[0] || L[2] > M[3] || L[3] < M[2], 'rock still inside the open meadow ' + L);
  const parts = TPARTS.map(k => s[k]);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) assert.ok(d(parts[i], parts[j]) >= 8, TPARTS[i] + ' and ' + TPARTS[j] + ' too close');
});

test('robots tuning numbers all have Thai admin labels', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const k of ['robots', ...Object.keys(ROBOTS)]) assert.match(html, new RegExp('[{ ,]' + k + ":'"), 'no label for ' + k);
  assert.deepEqual([ROBOTS.headPlanks, ROBOTS.bodyStone, ROBOTS.legsRope], [2, 1, 1]);
});

test('TurBot\'s feet split into four corners, one foot each', () => {
  assert.deepEqual(TPARTS, ['head', 'body', 'leg1', 'leg2', 'leg3', 'leg4']);
  assert.deepEqual([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => legCorner(x, z)), ['leg1', 'leg2', 'leg3', 'leg4']);
});
