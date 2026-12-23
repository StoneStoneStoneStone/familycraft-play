// The host tells its guests about the dungeon key once per change (it went out every frame, 60 a second). Run: node --test tests/dungeon-key-once.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('dungeon: the key and an opened door are told once, not every frame', () => {
  const src = fs.readFileSync(new URL('../engine/rooms/dungeon.js', import.meta.url), 'utf8'), at = src.indexOf('  syncParty(game, dt){'), body = src.slice(at, src.indexOf('\n  },\n', at)) + '\n  }';
  const room = new Function('return {' + body + '}')(), sent = [], door = { open: false };
  Object.assign(room, { netState: {}, key: { carrier: null, x: 1, z: 2 }, keySpot: { state: { elapsed: null, ready: false } }, doors: { m1: { open: false }, m2: { open: false }, key: door, bigDoor: { open: false } },
    boss: { pose: () => ({ k: 'boss' }) }, explore: { publish(){} }, keySnapshot(){ return { c: this.key.carrier, x: this.key.x, z: this.key.z, reveal: null }; }, receiveKey(){} });
  const game = { net: { on: true, host: true, id: 'A', beat: false, remotes: new Map([['B', { pos: { x: 0, z: 0 } }]]), send: m => sent.push(m) }, player: { body: { x: 0, z: 0 } } };
  for (let i = 0; i < 120; i++){ if (i === 60) door.open = true; if (i === 90) room.key.carrier = 'B'; room.syncParty(game, 1 / 60); }
  assert.equal(sent.filter(m => m.k === 'key').length, 2); assert.deepEqual(sent.filter(m => m.k === 'door'), [{ k: 'door', id: 'key' }]);
});
