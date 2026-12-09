// Robobit + TurBot unlock quest (plan docs/superpowers/plans/2026-12-10-robots-unlock-quest.md).
// Logic checks run in node; the island checks need the server: BASE=http://127.0.0.1:8794/ node --test tests/robots-quest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partOf, PARTS } from '../engine/rooms/quest-robots-parts.js';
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
  for (const k of ['body', 'head', 'legs']){
    assert.ok(!isWater(...s[k]), k + ' in water ' + s[k] + ' ' + cellKind(...s[k]));
    for (const h of Object.values(LAYOUT.hosts)) assert.ok(!inR(h.plot, s[k]), k + ' on a host plot');
  }
  assert.notDeepEqual(s.body, s.head); assert.notDeepEqual(s.head, s.legs);
});

test('robots tuning numbers all have Thai admin labels', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const k of ['robots', ...Object.keys(ROBOTS)]) assert.match(html, new RegExp('[{ ,]' + k + ":'"), 'no label for ' + k);
  assert.deepEqual([ROBOTS.headPlanks, ROBOTS.bodyStone, ROBOTS.legsRope], [2, 1, 1]);
});
