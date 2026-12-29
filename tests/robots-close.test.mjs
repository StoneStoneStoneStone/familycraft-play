// Robobit + TurBot "job done" close on the island. Run: node tests/robots-close.test.mjs
import assert from 'node:assert/strict';
let fails = 0;
const check = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ' -> ' + e.message); } };
const mod = () => import('../engine/rooms/quest/robots-close.js');
const LEVELS = { a: ['a1', 'a2', 'a3'].map(id => ({ id })), b: ['b1', 'b2'].map(id => ({ id })), c: [{ id: 'c1' }] };

await check('cleared: reads the code room progress (one entry per band, best stars by level index)', async () => {
  const { clearedJobs } = await mod();
  assert.deepEqual(clearedJobs([{ best: { 0: 1, 2: 3 } }, { best: { 1: 0 } }, {}], LEVELS), ['a1', 'a3']);
  assert.deepEqual(clearedJobs(null, LEVELS), []);
  assert.deepEqual(clearedJobs('junk', LEVELS), []);
});

await check('settle: each level pays once, on its first clear', async () => {
  const { settle } = await mod();
  const s = { paid: [], closed: [] };
  let r = settle(s, ['a1', 'a2'], LEVELS, { wage: 5, bonus: 30 });
  assert.deepEqual(r, { jobs: ['a1', 'a2'], coins: 10, closed: [] });
  r = settle(s, ['a1', 'a2'], LEVELS, { wage: 5, bonus: 30 });
  assert.deepEqual(r, { jobs: [], coins: 0, closed: [] });
  assert.deepEqual(s.paid, ['a1', 'a2']);
});

await check('settle: clearing a whole band closes the job once, with the bonus', async () => {
  const { settle } = await mod();
  const s = { paid: ['a1'], closed: [] };
  let r = settle(s, ['a1', 'a2', 'a3', 'b1'], LEVELS, { wage: 5, bonus: 30 });
  assert.deepEqual(r, { jobs: ['a2', 'a3', 'b1'], coins: 15 + 30, closed: ['a'] });
  assert.deepEqual(s.closed, ['a']);
  r = settle(s, ['a1', 'a2', 'a3', 'b1'], LEVELS, { wage: 5, bonus: 30 });
  assert.deepEqual(r, { jobs: [], coins: 0, closed: [] });
});

await check('settle: an old save without paid/closed lists still works', async () => {
  const { settle } = await mod();
  const s = {};
  const r = settle(s, ['c1'], LEVELS, { wage: 2, bonus: 7 });
  assert.deepEqual(r, { jobs: ['c1'], coins: 9, closed: ['c'] });
  assert.deepEqual(s, { paid: ['c1'], closed: ['c'] });
});

await check('settle: bad numbers in tuning pay nothing rather than NaN', async () => {
  const { settle } = await mod();
  const r = settle({}, ['a1'], LEVELS, { wage: -3, bonus: NaN });
  assert.equal(r.coins, 0);
});

if (fails) { console.log(fails + ' failed'); process.exit(1); } else console.log('all passed');
