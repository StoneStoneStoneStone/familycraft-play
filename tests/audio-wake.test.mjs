// Sound effects stay on after the phone sleeps or the player switches apps (owner 2026-12-18: "เสียงในเกมหายหมด เหลือแต่เพลง").
// The effects run on one Web Audio context; the music is an mp3 <audio> that resumes by itself. A context that was suspended
// or interrupted (lock screen, app switch, a call) must wake on the next touch, key or return to the page, not only on the first touch.
// Run: node --test tests/audio-wake.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { keepAwake, needsWake, playThroughSilentSwitch } from '../engine/fx/audio-wake.js';

function fakeTarget(){ const on = {}; return { on, addEventListener(t, f){ (on[t] ??= []).push(f); }, removeEventListener(t, f){ on[t] = (on[t] || []).filter(x => x !== f); }, fire(t){ (on[t] || []).forEach(f => f()); } }; }
function fakeCtx(state){ return { state, resumes: 0, resume(){ this.resumes++; this.state = 'running'; return Promise.resolve(); } }; }

test('needsWake: only a suspended or interrupted context is woken', () => {
  assert.equal(needsWake(null), false);
  assert.equal(needsWake(fakeCtx('running')), false);
  assert.equal(needsWake(fakeCtx('closed')), false);
  assert.equal(needsWake(fakeCtx('suspended')), true);
  assert.equal(needsWake(fakeCtx('interrupted')), true);
});

test('a context suspended later (after the first touch) wakes again on the next touch, key and return to the page', () => {
  const win = fakeTarget(), doc = fakeTarget(); doc.hidden = false; let ctx = null, made = 0;
  keepAwake(() => ctx, () => { made++; ctx = fakeCtx('running'); }, win, doc);
  win.fire('pointerdown'); assert.equal(made, 1, 'first touch makes the context');
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']){
    ctx.state = 'suspended'; win.fire(ev); assert.equal(ctx.state, 'running', 'woken by ' + ev);
  }
  ctx.state = 'interrupted'; doc.fire('visibilitychange'); assert.equal(ctx.state, 'running', 'woken on return to the page');
  ctx.state = 'suspended'; win.fire('pageshow'); assert.equal(ctx.state, 'running', 'woken on pageshow');
  assert.equal(made, 1, 'the context is made only once');
});

test('nothing is resumed while the page is hidden, and a running context is left alone', () => {
  const win = fakeTarget(), doc = fakeTarget(); doc.hidden = true; const ctx = fakeCtx('suspended');
  keepAwake(() => ctx, () => {}, win, doc);
  doc.fire('visibilitychange'); assert.equal(ctx.resumes, 0);
  doc.hidden = false; ctx.state = 'running'; win.fire('pointerdown'); assert.equal(ctx.resumes, 0);
});

test('on iPhone the page asks for playback audio so the silent switch does not mute the effects; other browsers are left alone', () => {
  const nav = { audioSession: { type: 'auto' } }; assert.equal(playThroughSilentSwitch(nav), true); assert.equal(nav.audioSession.type, 'playback');
  assert.equal(playThroughSilentSwitch({}), false);
  const win = fakeTarget(); win.navigator = { audioSession: { type: 'auto' } }; keepAwake(() => null, () => {}, win, fakeTarget());
  assert.equal(win.navigator.audioSession.type, 'playback', 'set as soon as the sound system starts');
});
