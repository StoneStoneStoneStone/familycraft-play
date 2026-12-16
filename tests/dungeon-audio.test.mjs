import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === '../../data/tuning.js')
      return { url: 'data:text/javascript,export const TUNING = { dungeonFx: { dripMinSec: 2, dripMaxSec: 6, ambientFadeSec: .25, fireLightRange: 6 } };', shortCircuit: true };
    if (specifier === '../../core/core.js')
      return { url: 'data:text/javascript,export const store = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { DungeonAudio } = await import('../engine/rooms/dungeon/audio.js').finally(() => hooks.deregister());

test('starts one ambient bed, picks a random first drip, and fades out on departure', t => {
  t.mock.method(Math, 'random', () => .5);
  const starts = [], stops = [];
  const gain = () => ({
    value: 0,
    setTargetAtTime(value){ this.value = value; },
    setValueAtTime(value){ this.value = value; },
    linearRampToValueAtTime(value){ this.value = value; },
    cancelScheduledValues(){}
  });
  const node = () => ({ gain: gain(), frequency: gain(), connect(other){ return other; }, disconnect(){} });
  const ctx = {
    currentTime: 3, state: 'running', sampleRate: 10,
    createGain: node, createBiquadFilter: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(20) }),
    createBufferSource: () => ({
      ...node(),
      start(at){ starts.push(at); },
      stop(at){ stops.push(at); }
    })
  };
  const calls = [], sound = { ctx, master: node(), on: true, play: name => calls.push(name) };
  const room = { game: { sound, net: {}, player: { body: {} } } };
  room.game.room = room;
  const audio = new DungeonAudio(room);
  audio.update(.1);
  assert.equal(audio.drip, 3.9);
  room.boss = { hp: 1, maxHp: 40, reset(){} };
  audio.update(.1);
  assert.equal(audio.bed.wind.gain.gain.value, 0);   // the wind layer is a gain node: smooth() sets its .gain param
  assert.deepEqual(starts, [3, 3, 3]);
  assert.deepEqual(calls, ['pickup']);
  sound.on = false;
  audio.update(.1);
  assert.equal(audio.bed.out.gain.value, 0);
  audio.update(.1);
  assert.equal(audio.bed.out.gain.value, 0);
  room.game.room = {};
  audio.update(.1);
  assert.deepEqual(stops, [3.25, 3.25, 3.25]);
  assert.equal(audio.bed, null);
});
