import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { wifiQueue } from '../engine/net/wifi-queue.js';

test('a slow Wi-Fi POST keeps only the latest state and preserves one-off order', async () => {
  const ticks = [], posts = [], done = [];
  const { send } = wifiQueue((messages, keepalive) => new Promise(resolve => {
    posts.push({ messages, keepalive });
    done.push(resolve);
  }), tick => ticks.push(tick));

  send({ k: 'hello' });
  await ticks.shift()();
  for (const k of ['st', 'mobs', 'boss']) send({ k, value: 1 });
  send({ k: 'hit' });
  send({ k: 'reward' });
  for (const k of ['st', 'mobs', 'boss']) send({ k, value: 2 });
  send({ k: 'key' });
  send({ k: 'bye' });
  assert.equal(ticks.length, 0);
  assert.equal(posts.length, 1);

  done.shift()();
  await setImmediate();
  await ticks.shift()();
  assert.deepEqual(posts[1], {
    messages: [
      { k: 'hit' }, { k: 'reward' }, { k: 'st', value: 2 }, { k: 'mobs', value: 2 },
      { k: 'boss', value: 2 }, { k: 'key' }, { k: 'bye' }
    ],
    keepalive: true
  });
  done.shift()();
});

test('pagehide sends pending events with the keepalive bye', async () => {
  const ticks = [], posts = [];
  const { send, unload } = wifiQueue(async (messages, keepalive) => {
    posts.push({ messages, keepalive });
  }, tick => ticks.push(tick));

  send({ k: 'hit' });
  send({ k: 'key' });
  await unload({ k: 'bye' });
  await ticks.shift()();
  assert.deepEqual(posts, [{
    messages: [{ k: 'hit' }, { k: 'key' }, { k: 'bye' }],
    keepalive: true
  }]);
});
