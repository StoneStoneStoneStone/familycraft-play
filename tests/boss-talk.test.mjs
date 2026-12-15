import test from 'node:test';
import assert from 'node:assert/strict';
import { playYear, yearBand } from '../engine/core/school-year.js';
import { factBag, quizOutcome, canSpeak } from '../engine/rooms/dungeon/boss-talk-logic.js';

test('youngest local or remote kid determines curriculum band', () => {
  const game = { profile: { role: 'dad' }, net: { remotes: new Map() } };
  assert.equal(playYear(game), 'Y7');
  game.profile = { role: 'daughter', year: 'Y5' };
  game.net.remotes.set('child', { s: { year: 'Y2' } });
  assert.equal(playYear(game), 'Y2');
  assert.deepEqual(['R', 'Y1', 'Y2', 'Y4', 'Y5', 'Y7', 'mix'].map(yearBand),
    ['4-6', '4-6', '7-9', '7-9', '10-12', '10-12', '4-6']);
});

test('facts prefer exact year, then band, then mix without repeats across reloads', () => {
  const data = [['A', 'Y4', '7-9'], ['B', 'Y3', '7-9'], ['C', 'mix', '4-6'], ['D', 'Y7', '10-12']]
    .map(([id, year, band]) => ({ id, year, band }));
  const saved = new Map();
  const storage = { getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v) };
  for (const id of ['A', 'B', 'C', 'A']){
    const bag = factBag(data, 'Y4', storage, () => 0);
    assert.equal(bag.peek().id, id);
    assert.equal(bag.peek().id, id);
    bag.consume(id);
  }
});

test('two incorrect answers restore quarter HP, then the boss collapses', () => {
  const tuning = { maxSprings: 2, springHp: .25 };
  assert.deepEqual(quizOutcome(0, false, 101, tuning), { kind: 'spring', hp: 26 });
  assert.deepEqual(quizOutcome(1, false, 100, tuning), { kind: 'spring', hp: 25 });
  assert.deepEqual(quizOutcome(2, false, 100, tuning), { kind: 'collapse' });
  assert.deepEqual(quizOutcome(0, true, 100, tuning), { kind: 'win', bonus: true });
  assert.deepEqual(quizOutcome(1, true, 100, tuning), { kind: 'win', bonus: false });
});

test('combat lines need recovery time and an expired cooldown', () => {
  const bounds = { next: 8, now: 8, remaining: 2.5, lineSec: 2.5 };
  assert.equal(canSpeak({ ...bounds, state: 'dizzy' }), true);
  assert.equal(canSpeak({ ...bounds, state: 'telegraph' }), false);
  assert.equal(canSpeak({ ...bounds, state: 'dizzy', now: 7 }), false);
  assert.equal(canSpeak({ ...bounds, state: 'dizzy', remaining: 2 }), false);
});

test('the family shares completed facts across school years', () => {
  const data = [['A', 'Y4'], ['B', 'Y3'], ['C', 'Y3']].map(([id, year]) => ({ id, year, band: '7-9' }));
  let saved;
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const first = factBag(data, 'Y4', storage, () => 0);
  first.consume(first.peek().id);
  const second = factBag(data, 'Y3', storage, () => 0);
  const id = second.peek().id;
  assert.notEqual(id, 'A');
  second.consume(id);
  assert.notEqual(second.peek().id, id);
  second.consume(second.peek().id);
  assert.equal(second.peek().year, 'Y3');
});

test('all picture answers resolve to shipped clay WebPs', async () => {
  const { readFileSync } = await import('node:fs');
  const { boneBudIcon } = await import('../engine/ui/bonebud-icons.js');
  const facts = JSON.parse(readFileSync('engine/data/bonebud-facts.json'));
  const keys = new Set(facts.flatMap(f => f.choices.map(c => c.icon)).filter(Boolean));
  assert.equal(keys.size, 52);
  for (const key of keys){
    assert.equal(boneBudIcon(key), 'img/quiz/' + key + '.webp');
    const bytes = readFileSync(boneBudIcon(key));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(boneBudIcon(undefined), '');
});
