import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const modules = {
  '../world/voxel.js': 'export const BLOCKS = []; export const BLOCK = {};',
  '../entity/things.js': 'export const KINDS = {};',
  '../core/core.js': 'export const store = {};'
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (Object.hasOwn(modules, specifier))
      return { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { strike, hurtFeedback, attack, windup, duckVoice } =
  await import('../engine/rooms/dungeon/boss-punch.js').finally(() => hooks.deregister());

function recorder(loaded = true){
  const calls = [], sound = { on:true, calls };
  for (const key of ['tone','noise','play']) sound[key] = (...args) => calls.push([key,...args]);
  sound.sample = (...args) => { calls.push(['sample',...args]); return loaded; };
  return sound;
}

test('strikes use one arcade take (crit = heavier take), pitch climbs through x3, never the wooden hit-bone', () => {
  function hit(badge, heavy, random){
    const sound = recorder();
    strike(sound, badge, heavy, random);
    assert.equal(sound.calls.length, 1);
    const [, name, opts] = sound.calls[0];
    assert.equal(name, heavy ? 'boss-crit' : 'boss-hit');
    return opts;
  }
  const rate = (n,r) => hit(n,false,r).rate;
  assert.ok(rate(1,0) < rate(1,1));
  assert.ok(rate(1,1) < rate(2,0) && rate(2,1) < rate(3,0));
  assert.ok(hit(1,true,0).vol > hit(1,false,0).vol);
  const fallback = recorder(false);
  strike(fallback, 1, false, .5);
  assert.ok(fallback.calls.some(c => c[0] === 'tone'));
});

test('hurt lasts 250 ms, uses the player-hurt take, last heart is louder; reduced motion keeps sound', () => {
  const sound = recorder();
  const normal = hurtFeedback(sound, 3, false);
  const last = hurtFeedback(sound, 2, false);
  assert.equal(normal.ms, 250);
  assert.equal(sound.calls[0][1], 'player-hurt');
  assert.ok(last.kick > normal.kick && sound.calls[1][2].vol > sound.calls[0][2].vol);
  assert.deepEqual(hurtFeedback(sound, 1, true), {ms:0,kick:0});
  assert.equal(sound.calls.length, 3);
});

test('no wooden knock anywhere; attacks have their own takes and mute is respected', () => {
  const sound = recorder();
  windup(sound,.5);
  for (const move of ['spin','bone','stomp']) attack(sound, move);
  strike(sound,1,false); strike(sound,1,true); hurtFeedback(sound,3,false);
  assert.ok(!sound.calls.some(c => c[1] === 'hit-bone'));
  for (const [move, sample] of [['spin','spin'],['bone','slash'],['stomp','boss-stomp']]){
    sound.calls.length = 0;
    attack(sound,move);
    assert.ok(sound.calls.some(c => c[1] === sample));
  }
  sound.calls.length = 0;
  windup(sound,.5);
  assert.equal(sound.calls[0][1], 'boss-wind');
  sound.calls.length = 0;
  sound.on = false;
  strike(sound,1,true); attack(sound,'spin'); windup(sound,.5); hurtFeedback(sound,2,false);
  assert.deepEqual(sound.calls,[]);
});

test('speech halves SFX gain and restores it on release', () => {
  const levels = [];
  const sound = { ctx:{currentTime:1,createGain:()=>({connect(){},gain:{setTargetAtTime:v=>levels.push(v)}})},
    master:{disconnect(){},connect(){}} };
  duckVoice(sound,true);
  duckVoice(sound,false);
  assert.deepEqual(levels,[.5,1]);
});
