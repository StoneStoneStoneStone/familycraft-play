import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playYear, yearBand } from '../engine/core/school-year.js';
import { makePuzzle } from '../engine/rooms/quest/escape-logic.js';
import { EXPLORE, validateExplore } from '../engine/rooms/dungeon/explore-data.js';
import { acceptsExploreSnapshot, ExploreState } from '../engine/rooms/dungeon/explore-state.js';

test('layout and all three clue codes use the classroom puzzles', () => {
  assert.equal(validateExplore(EXPLORE), true);
  assert.deepEqual(EXPLORE.interactables.map(s => s.at), [[22,11],[23,23],[4,27],[16,30],[28,22]]);
  for (const [band, level] of Object.entries(EXPLORE.secretDoors[0].puzzle.bands)){
    const state = new ExploreState('run', { hintAfterTries: 2, assistAfterTries: 3 });
    for (const id of ['lever-note', 'm1-crest', 'm2-note']) state.apply('a', { k:'dExplore', id });
    state.apply('a', { op:'open' });
    const lease = state.door.lease;
    state.apply('a', { op:'band', band, lease });
    assert.equal(state.snapshot().doors.chest.clues.filter(Boolean).length, 3);
    assert.equal(state.apply('a', { op:'submit', lease, input:makePuzzle(band, level).answer.map(id => band === 'a' ? id.split('-')[1] : id) }), 'solved');
    assert.equal(state.snapshot().doors.chest.open, true);
  }
});

test('host serializes discoveries and leases, preserves help and replays requests', () => {
  const state = new ExploreState('run', { hintAfterTries: 2, assistAfterTries: 3 });
  const send = (id, req, message, allowed = true) => state.request(id, { run:'run', req, k:'dPuzzle', door:'chest', ...message }, () => allowed);
  assert.equal(send('a', 1, { k:'dExplore', id:'m1-crest' }, false), 'denied');
  assert.equal(send('a', 2, { k:'dExplore', id:'m1-crest' }), 'found');
  assert.equal(send('b', 1, { k:'dExplore', id:'m1-crest' }), 'read');
  assert.equal(state.snapshot().found.length, 1);
  assert.equal(send('a', 3, { op:'open' }), 'opened');
  assert.equal(send('b', 2, { op:'open' }), 'busy');
  let lease = state.door.lease;
  assert.equal(send('a', 4, { op:'submit', lease, input:[] }), 'denied');
  assert.equal(state.snapshot().doors.chest.clues.filter(Boolean).length, 1);
  assert.equal(state.snapshot().doors.chest.lease, undefined);
  for (const [i,id] of ['m2-note', 'lever-note'].entries()) send('a', 5+i, { k:'dExplore', id });
  const puzzle = makePuzzle('a', 0);
  const wrong = { op:'submit', lease, input:Array(3).fill(puzzle.plates.find(p => p.id !== puzzle.answer[0]).shape) };
  for (const req of [7,7,8]) assert.equal(send('a', req, wrong), 'wrong');
  assert.equal(state.snapshot().doors.chest.tries, 2);
  assert.equal(send('c', 1, { op:'open' }), 'busy');
  assert.equal(send('d', 1, { op:'open' }), 'busy');
  assert.equal(state.snapshot().doors.chest.hint, 1);
  assert.equal(send('a', 9, wrong), 'wrong');
  state.release('a');
  assert.equal(send('b', 3, { op:'open' }), 'opened');
  assert.notEqual(state.door.lease, lease);
  assert.equal(send('b', 4, { op:'close', lease }), 'denied');
  lease = state.door.lease;
  for (let slot = 0; slot < 3; slot++) assert.equal(send('b', 5+slot, { op:'help', lease, input:slot }), 'help');
  assert.equal(state.snapshot().doors.chest.assisted, 3);
  assert.equal(send('b', 5, { op:'help', lease, input:0 }), 'help');
  assert.equal(state.reply('b', 5).fill.length, 1);
  assert.equal(state.snapshot().doors.chest.assisted, 3);
  assert.equal(send('b', 8, { op:'submit', lease, input:puzzle.answer.map(id => id.split('-')[1]) }), 'solved');
});

test('a late snapshot initializes a run and stale broadcasts cannot rewind it', () => {
  const last = { run: 'current', rev: 4 };
  assert.equal(acceptsExploreSnapshot(null, last, true), true);
  assert.equal(acceptsExploreSnapshot(last, { run: 'current', rev: 3 }), false);
  assert.equal(acceptsExploreSnapshot(last, { run: 'current', rev: 5 }), true);
  assert.equal(acceptsExploreSnapshot(last, { run: 'other', rev: 5 }), false);
  assert.equal(acceptsExploreSnapshot(last, { run: 'next', rev: 0 }, true), true);
});

test('year-based code and attempts survive a disconnected solver', () => {
  const game = { profile: { year: 'Y7' }, net: { remotes: new Map() } };
  const state = new ExploreState('run', { hintAfterTries: 2, assistAfterTries: 3 }, () =>
    ({ '4-6': 'a', '7-9': 'b', '10-12': 'c' })[yearBand(playYear(game))]);
  const guest = { s: { year: 'Y3' } };
  game.net.remotes.set('guest', guest);
  for (const id of ['m1-crest', 'm2-note', 'lever-note']) state.apply('host', { k: 'dExplore', id });
  assert.equal(state.apply('guest', { op: 'open' }), 'opened');
  const first = state.snapshot().doors.chest;
  assert.equal(first.band, 'b');
  assert.ok(first.clues.every(clue => clue.glyph && !clue.id));
  const wrong = Array(first.slots).fill(first.options[0].id);
  assert.equal(state.apply('guest', { op: 'submit', lease: state.door.lease, input: wrong }), 'wrong');

  game.net.remotes.delete('guest');
  assert.equal(state.release('guest'), true);
  assert.equal(state.apply('host', { op: 'open' }), 'opened');
  const handedOff = state.snapshot().doors.chest;
  assert.equal(handedOff.band, first.band);
  assert.equal(handedOff.tries, 1);
  const level = EXPLORE.secretDoors[0].puzzle.bands[handedOff.band];
  const input = makePuzzle(handedOff.band, level).answer;
  assert.equal(state.apply('host', { op: 'submit', lease: state.door.lease, input }), 'solved');
  assert.equal(state.snapshot().doors.chest.open, true);
});

test('lever action covers the full prompt range and validates guest requests once', async () => {
  const { leverInReach, pullAction } = await import('../engine/rooms/dungeon/lever.js');
  const lever = { x: 0, z: 0, on: false }, p = { x: 2.69, y: 2, z: 0 };
  const allowed = () => leverInReach(lever, p, 1.35);
  const state = new ExploreState('run', {});
  let sent, pulls = 0;
  const action = { send: m => { sent = m; }, room: { pullLever: () => pulls++ },
    allowedLever: allowed, game: { player: { body: p } }, blocked: () => false };
  assert.equal(pullAction(action), true);
  assert.deepEqual(sent, { k: 'dExplore', id: 'lever' });
  const request = req => state.request('guest', { ...sent, req, run: 'run' }, allowed, action.room.pullLever);
  p.x = 2.71;
  assert.equal(pullAction(action), false);
  assert.equal(request(1), 'denied');
  p.x = 2.69;
  assert.equal(request(2), 'pulled');
  assert.equal(request(2), 'pulled');
  assert.equal(pulls, 1);
  assert.equal(state.found.size, 0);
  lever.on = true;
  assert.equal(pullAction(action), false);
});

test('dungeon has no lever trail or key path dots', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['dungeon.js', 'dungeon/key-spot.js']){
    const source = await readFile(new URL('../engine/rooms/' + file, import.meta.url), 'utf8');
    assert.equal(/keyLights|leverTrailTime|this\.path\b/.test(source), false, file);
  }
});
