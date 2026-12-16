// Fishing reel, bite cue and islander voice blips (owner 2026-12-16): the recipes run on a fake AudioContext, the blip plan, the tuning keys and their admin labels.
// Run: node --test tests/sounds.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { REEL, BITE, VOICES, blipPlan, playLine } from '../engine/fx/voices.js';

const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href, itemsUrl = new URL('../engine/items/items.js', import.meta.url).href;
const stubs = { '../core/core.js': 'export const store = {};', '../entity/things.js': 'export const KINDS = {};' };
const hooks = registerHooks({ resolve(spec, ctx, next){
  if ((ctx.parentURL === tuningUrl || ctx.parentURL === itemsUrl) && spec === '../world/voxel.js') return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
  if (ctx.parentURL === tuningUrl && Object.hasOwn(stubs, spec)) return { url: 'data:text/javascript,' + encodeURIComponent(stubs[spec]), shortCircuit: true };
  return next(spec, ctx); } });
const { TUNING, apply } = await import(tuningUrl).finally(() => hooks.deregister());

/* a fake AudioContext that records every node and its start time */
function fakeCtx(){
  const param = v => ({ value: v, setValueAtTime(){}, linearRampToValueAtTime(){}, exponentialRampToValueAtTime(x){ assert.ok(x > 0, 'exponential ramp to 0'); }, cancelScheduledValues(){} });
  const c = { currentTime: 0, sampleRate: 8000, starts: [], connects: 0 };
  const node = extra => Object.assign({ connect(){ c.connects++; }, disconnect(){} }, extra);
  c.createGain = () => node({ gain: param(1) });
  c.createOscillator = () => node({ type: 'sine', frequency: param(440), start(t){ c.starts.push(t); }, stop(){} });
  c.createBiquadFilter = () => node({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) });
  c.createBuffer = (ch, n) => ({ getChannelData: () => new Float32Array(n) });
  c.createBufferSource = () => node({ buffer: null, start(t){ c.starts.push(t); } });
  return c;
}

test('every reel, bite and voice option plays without errors on its own schedule', () => {
  for (const [k, fn] of Object.entries(REEL)){ const c = fakeCtx(); fn(c, c.createGain(), 1, .3, { dur: .5, speed: 1, rate: 16 }); assert.ok(c.starts.length > 0, 'reel ' + k); assert.ok(c.starts.every(t => t >= 1 && t < 1.7), 'reel ' + k + ' stays inside its pull'); }
  for (const [k, fn] of Object.entries(BITE)){ const c = fakeCtx(); fn(c, c.createGain(), 2, .5); assert.ok(c.starts.length >= 3, 'bite ' + k); assert.ok(Math.max(...c.starts) < 2.5, 'bite ' + k + ' is short'); }
  for (const [id, V] of Object.entries(VOICES)) for (const [k, fn] of Object.entries(V)){ const c = fakeCtx(); fn(c, c.createGain(), 0, .3, { m: 1, first: true }); assert.ok(c.starts.length > 0, id + ' ' + k); }
});

test('the reel clicks faster when the reel is faster, and a bigger fish (slower speed) clicks less', () => {
  const n = speed => { const c = fakeCtx(); return REEL.A(c, c.createGain(), 0, .3, { dur: .6, speed, rate: 16 }); };
  assert.ok(n(1.3) > n(1) && n(1) > n(.85 * .85), `${n(1.3)} > ${n(1)} > ${n(.72)}`);
  assert.ok(n(1) >= 5 && n(4) <= 80);
});

test('blip plan: one as the line starts, then every few letters, capped; spaces get none; a question ends higher', () => {
  const p = blipPlan('Hello there, friend of mine!', { id: 'beaver', charMs: 24, every: 4, max: 8 });
  assert.equal(p[0].at, 0); assert.ok(p[0].first); assert.ok(p.at(-1).last); assert.ok(p.length <= 8 && p.length >= 5);
  assert.ok(p.every((b, i) => !i || b.at > p[i - 1].at));
  assert.equal(blipPlan('a'.repeat(200), { every: 4, max: 8 }).length, 8);
  assert.equal(blipPlan('a'.repeat(200), { every: 4, max: 1 }).length, 1);
  assert.equal(blipPlan('   ...   ', {}).length, 0);
  const thai = blipPlan('สวัสดีจ้ะ ลุงบีเวอร์เอง ช่างสร้างสะพานประจำเกาะ', { id: 'beaver', every: 4, max: 8 }); assert.equal(thai.length, 8);
  const q = blipPlan('Dare to take me on?', { id: 'sing', every: 4, max: 20 }), s = blipPlan('Dare to take me on.', { id: 'sing', every: 4, max: 20 });
  assert.ok(q.at(-1).m > s.at(-1).m);
});

test('playLine: an unknown islander (Fishy Cat meows instead) plays nothing; stop() is safe twice', () => {
  const c = fakeCtx(); assert.equal(playLine(c, c.createGain(), 'kradok', 'A', 'Meow there!', {}), null);
  const h = playLine(c, c.createGain(), 'buffy', 'C', 'Bring me iron!', { vol: .3, every: 4, max: 3 }); assert.equal(h.n, 3); h.stop(); h.stop();
});

test('tuning: options default to the AD picks and the admin can publish another letter (never a bad value)', () => {
  const F = TUNING.fishing, V = TUNING.npcVoice;
  assert.equal(F.reelSound, 'A'); assert.equal(F.biteSound, 'A'); assert.deepEqual([V.beaver, V.sing, V.otter, V.buffy], ['A', 'A', 'A', 'C']);
  for (const k of ['reelVolume', 'reelClickRate', 'reelSpeedCatch', 'reelSpeedEmpty', 'reelSecCatch', 'biteVolume']) assert.equal(typeof F[k], 'number', k);
  assert.ok(REEL[F.reelSound] && BITE[F.biteSound]); for (const id of ['beaver', 'sing', 'otter', 'buffy']) assert.ok(VOICES[id][V[id]], id);
  apply({ tuning: { fishing: { reelSound: 'B', biteSound: 'zz' }, npcVoice: { buffy: 'A', otter: '#FFFFFF' } } });
  assert.equal(F.reelSound, 'B'); assert.equal(F.biteSound, 'A'); assert.equal(V.buffy, 'A'); assert.equal(V.otter, 'A');
  apply({ tuning: { fishing: { reelSound: 'A' }, npcVoice: { buffy: 'C' } } });
});

test('admin: Thai labels for every new sound number and a pick list for every option', () => {
  const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8'), th = /[฀-๿]/;
  const fish = admin.match(/^Object\.assign\(TUNE_TH, \{ fishing:[^\n]*\}\);/m)[0];
  for (const k of ['reelSound', 'reelVolume', 'reelClickRate', 'reelSpeedCatch', 'reelSpeedEmpty', 'reelSecCatch', 'biteSound', 'biteVolume']) assert.match(fish, new RegExp(`\\b${k}:'[^']*[\\u0E00-\\u0E7F]`), k);
  const nv = admin.match(/^Object\.assign\(TUNE_TH, \{ npcVoice:[^\n]*\}\);/m); assert.ok(nv, 'npcVoice labels'); assert.ok(th.test(nv[0]));
  for (const k of Object.keys(TUNING.npcVoice)) assert.match(nv[0], new RegExp(`\\b${k}:'[^']*[\\u0E00-\\u0E7F]`), 'npcVoice.' + k);
  const opts = admin.match(/const SOUND_OPTS = (\{[^\n]*?\});/)[1];
  for (const [k, list] of Object.entries({ reelSound: REEL, biteSound: BITE, ...Object.fromEntries(Object.entries(VOICES)) })) assert.match(opts, new RegExp(`\\b${k}:\\[${Object.keys(list).map(x => `'${x}'`).join(', ')}\\]`), k);
  assert.match(admin, /href="sounds\.html"/);
});
