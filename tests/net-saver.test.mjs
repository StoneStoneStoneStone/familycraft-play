// The traffic saver between Net and Supabase (engine/net/saver.js). Run: node --test tests/net-saver.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { netSaver } from '../engine/net/saver.js';

const OPTS = { on: 1, p2p: 1, aloneSec: 4, idleSec: 1, stallSec: 2.5 };
/* a room: every raw message reaches every other device, and is billed 1 + receivers, as Supabase does */
function room({ p2p = false } = {}){
  const R = { t: 0, billed: 0, devices: [], wires: [], blocked: false };
  const makeLink = me => ({ offer, signal, onOpen, onData, onClose }) => {   /* a stand-in for rtcLink: the 'sdp' is the wire number */
    let w; const L = { up: false, onOpen, onData, onClose, me };
    const api = { ready: () => L.up && !R.dead, send: s => { if (R.dead) return true; const o = w.a === L ? w.b : w.a; if (R.silent) return true; o.onData(s); return true; },
      answer(){ if (!R.blocked){ w.a.up = w.b.up = true; w.a.onOpen(); w.b.onOpen(); } }, fail(){ if (L.gone) return; L.gone = 1; L.up = false; onClose(); }, close(){ L.up = false; L.gone = 1; } };
    if (offer){ w = R.wires[+offer]; w.b = L; queueMicrotask(() => signal('answer', offer)); }
    else { w = { a: L }; R.wires.push(w); const n = String(R.wires.length - 1); queueMicrotask(() => signal('offer', n)); }
    return api; };
  R.add = (id, o = {}) => { const d = { id, got: [] };
    const raw = m => { const text = JSON.stringify(m), to = R.devices.filter(x => x !== d); R.billed += 1 + to.length; for (const x of to) x.old ? x.got.push(JSON.parse(text)) : x.s.receive(JSON.parse(text)); };
    if (o.old){ d.old = true; d.send = m => raw({ ...m, f: id }); }
    else { d.s = netSaver({ id, raw, onMsg: m => d.got.push(m), opts: { ...OPTS, ...o }, now: () => R.t, rtc: p2p, link: makeLink(id), epoch: 1000 }); d.send = m => d.s.send({ ...m, f: id }); }
    R.devices.push(d); return d; };
  R.step = async (ms = 100) => { R.t += ms; for (let i = 0; i < 8; i++) await Promise.resolve(); };
  return R; }
const st = x => ({ k: 'st', x, a: null }), mobs = x => ({ k: 'mobs', l: [[x, 0, 0]] }), of = (d, k) => d.got.filter(m => m.k === k);
const meet = async (R, a, b) => { a.send({ k: 'hello' }); b.send({ k: 'hello' }); a.send({ k: 'hello' }); await R.step(); };

test('alone in a room: a minute costs 15 messages, not 600', async () => {
  const R = room(), a = R.add('A'); for (let i = 0; i < 600; i++){ a.send(st(i)); a.send({ k: 'boss', st: 'on', i }); await R.step(); }
  assert.equal(R.billed, 15);
});

test('one frame is one message, in order, and every moving state arrives', async () => {
  const R = room(), a = R.add('A'), b = R.add('B'); await meet(R, a, b); R.billed = 0; b.got.length = 0;
  for (let i = 0; i < 50; i++){ a.send(st(i)); a.send(mobs(i)); if (i === 7){ a.send({ k: 'blk', x: 1 }); a.send({ k: 'drop', uid: 'u' }); } await R.step(); }
  assert.equal(R.billed, 100); assert.deepEqual(of(b, 'st').map(m => m.x), [...Array(50).keys()]); assert.equal(of(b, 'mobs').length, 50);
  const i = b.got.findIndex(m => m.k === 'blk'); assert.deepEqual(b.got.slice(i - 2, i + 2).map(m => m.k), ['st', 'mobs', 'blk', 'drop']); assert.ok(b.got.every(m => m.f === 'A'));
});

test('standing still sends once a second; the last position always arrives; only the clock moving is no news', async () => {
  const R = room(), a = R.add('A'), b = R.add('B'); await meet(R, a, b); a.send(st(1)); await R.step(); a.send(st(2)); await R.step(); R.billed = 0;
  for (let i = 0; i < 100; i++){ a.send({ ...st(2), hr: 6 + i / 1000 }); await R.step(); }
  assert.equal(of(b, 'st').at(-1).x, 2); assert.ok(R.billed >= 16 && R.billed <= 22, String(R.billed));
});

test('a boss fight and a waiting quiz answer are never thinned out', async () => {
  const R = room(), a = R.add('A'), b = R.add('B'); await meet(R, a, b); b.got.length = 0;
  for (let i = 0; i < 20; i++){ a.send({ ...st(1), bq: { seq: 1, choice: 2 } }); a.send({ k: 'boss', st: 'on', x: 1 }); await R.step(); }
  assert.equal(of(b, 'st').length, 20); assert.equal(of(b, 'boss').length, 20);
});

test('a newcomer hears a still player at once', async () => {
  const R = room(), a = R.add('A'), b = R.add('B'); await meet(R, a, b); for (let i = 0; i < 5; i++){ a.send(st(1)); await R.step(); }
  const c = R.add('C'); c.send({ k: 'hello' }); await R.step(50); a.send(st(1)); await R.step(50); assert.equal(of(c, 'st').length, 1);
});

test('an old client in the room gets plain messages', async () => {
  const R = room({ p2p: true }), a = R.add('A'), o = R.add('O', { old: true }); a.send({ k: 'hello' }); o.send({ k: 'hello' }); a.send(st(1)); a.send(mobs(1)); a.send({ k: 'blk' }); await R.step();
  assert.deepEqual(o.got.map(m => m.k), ['hello', 'st', 'mobs', 'blk']);
});

test('on: 0 is the old way', async () => {
  const R = room(), a = R.add('A', { on: 0 }), b = R.add('B', { on: 0 }); for (let i = 0; i < 10; i++){ a.send(st(1)); a.send(mobs(1)); await R.step(); } assert.equal(R.billed, 40); assert.equal(b.got.length, 20);
});

test('bye leaves before the page does, after what was waiting', async () => {
  const R = room(), a = R.add('A'), b = R.add('B'); await meet(R, a, b); b.got.length = 0; a.send({ k: 'blk' }); a.send({ k: 'bye' }); assert.deepEqual(b.got.map(m => m.k), ['blk', 'bye']);
});

test('direct link: states are free, an event is used once, and each side still gets 10 a second', async () => {
  const R = room({ p2p: true }), a = R.add('A'), b = R.add('B'); await meet(R, a, b); for (let i = 0; i < 5; i++){ a.send(st(-i)); b.send(st(-i)); await R.step(); }
  assert.ok(a.s.direct && b.s.direct); R.billed = 0; b.got.length = 0;
  for (let i = 0; i < 100; i++){ a.send(st(i)); a.send(mobs(i)); b.send(st(i)); if (i === 50) a.send({ k: 'blk' }); await R.step(); }
  assert.equal(R.billed, 2); assert.equal(of(b, 'blk').length, 1); assert.equal(of(b, 'st').length, 100); assert.equal(of(b, 'mobs').length, 100);
});

test('a link that goes silent hands over to Supabase; no event is lost', async () => {
  const R = room({ p2p: true }), a = R.add('A'), b = R.add('B'); await meet(R, a, b); for (let i = 0; i < 5; i++){ a.send(st(-i)); b.send(st(-i)); await R.step(); }
  R.silent = true; b.got.length = 0;
  for (let i = 0; i < 60; i++){ a.send(st(i)); b.send(st(i)); if (i % 10 === 0) a.send({ k: 'blk', i }); await R.step(); }
  assert.deepEqual(of(b, 'blk').map(m => m.i), [0, 10, 20, 30, 40, 50]); assert.equal(of(b, 'st').at(-1).x, 59);
  const xs = of(b, 'st').map(m => m.x); assert.ok(xs.every((x, i) => !i || x > xs[i - 1]), 'an older state never comes after a newer one');
  assert.ok(xs[0] <= 26, 'the gap is at most stallSec, first state ' + xs[0]);
});

test('a blocked network stays on Supabase and gives up after three tries', async () => {
  const R = room({ p2p: true }); R.blocked = true; const a = R.add('A'), b = R.add('B'); await meet(R, a, b); b.got.length = 0;
  for (let i = 0; i < 1500; i++){ a.send(st(i)); b.send(st(i)); await R.step(); }
  assert.equal(R.wires.length, 3); assert.equal(of(b, 'st').length, 1500);
});

test('broken packets are ignored', () => {
  const R = room(), a = R.add('A'); for (const m of [null, 5, {}, { f: 'B' }, { k: 'batch', f: 'B' }, { k: 'batch', f: 'B', q: 1, messages: [null, 3, { k: 'batch', messages: [] }] }]) a.s.receive(m);
  assert.equal(a.got.filter(m => m.k).length, 0);
});
