import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, statSync } from 'node:fs';

const modules = {
  '../../core/i18n.js': 'export const i18n = globalThis.locale;',
  '../core/i18n.js': 'export const i18n = globalThis.locale;',
  '../world/voxel.js': 'export const BLOCKS = []; export const BLOCK = {};',
  '../entity/things.js': 'export const KINDS = {};',
  '../core/core.js': 'export const store = {};'
};
const hooks = registerHooks({
  resolve(specifier, context, next){
    if (Object.hasOwn(modules, specifier))
      return { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true };
    return next(specifier, context);
  }
});
globalThis.locale = { lang: 'en', t: key => key };
globalThis.fetch = async url => ({ ok: true, json: () => JSON.parse(readFileSync(url)) });
globalThis.window = { addEventListener(){}, removeEventListener(){} };
globalThis.document = {
  body: { append(){} },
  createElement: () => ({ firstChild: {}, lastChild: {}, style: { setProperty(){} }, remove(){} })
};
const played = [];
globalThis.Audio = class {
  constructor(src){ this.src = src; }
  play(){ played.push(this); return Promise.resolve(); }
  pause(){ this.paused = true; }
};
const { attachSpeaker } = await import('../engine/ui/bonebud-lectern.js');
const { BossTalk, BONE_BUD } = await import('../engine/rooms/dungeon/boss-talk.js').finally(() => hooks.deregister());
const game = { net: {}, npcs: {}, sound: { on: true }, clock: { elapsedTime: 0 } };
const talk = new BossTalk({ g: game, room: {}, ui: { bar: { getBoundingClientRect: () => ({ bottom: 0 }) } } });
await talk.ready;

test('combat strips and phase cues play each localized recording once without pausing', () => {
  for (const lang of ['th', 'en']){
    locale.lang = lang;
    for (const id of ['01','02','03','04','05','06','07','08','09','10','roar','pant']){
      played.length = 0;
      if (id === 'roar' || id === 'pant') talk.combatVoice(id);
      else talk.joke(id, 0);
      talk.render();
      assert.equal(talk.paused, false);
      const src = 'music/voice/bonebud/combat-' + id + '-' + lang + '.mp3';
      assert.deepEqual(played.map(clip => clip.src), [src]);
      assert.ok(statSync(src).size);
      played[0].onended();
      talk.set(null);
    }
  }
});

test('combat skips busy and muted voices, and reset stops playback', () => {
  played.length = 0;
  game.sound.on = false;
  talk.combatVoice('pant');
  assert.equal(played.length, 0);
  game.sound.on = true;
  talk.combatVoice('roar');
  talk.joke('06', 0);
  talk.combatVoice('pant');
  assert.equal(played.length, 1);
  assert.equal(played[0].paused, undefined);
  talk.reset();
  assert.equal(played[0].paused, true);
});

test('dialogue takes priority and a late combat callback cannot release its voice', () => {
  played.length = 0;
  talk.combatVoice('pant');
  const button = { setAttribute(){} };
  const stop = attachSpeaker({ querySelector: () => button }, game, BONE_BUD, 'intro-1', 'Intro');
  assert.equal(played[0].paused, true);
  played[0].onended();
  talk.combatVoice('roar');
  assert.equal(played.length, 2);
  assert.equal(played[1].src, 'music/voice/bonebud/intro-1-en.mp3');
  stop();
  talk.combatVoice('roar');
  assert.equal(played.length, 3);
  game.sound.on = false;
  talk.tick(0);
  assert.equal(played[2].paused, true);
  game.sound.on = true;
});

test('a lethal hit holds the quiz until the current fact finishes', () => {
  const boss = { g: game, room: { fight: 'on' }, brain: { hp: 0 } };
  const dialogue = new BossTalk(boss);
  dialogue.scene = { kind: 'line', seq: 1, fact: 'lesson' };
  dialogue.shown = true;
  dialogue.lineEnd = 1;
  dialogue.lineVoice = { busy: () => true };
  dialogue.bag = { consume(){}, peek(){} };
  dialogue.facts = new Map([['lesson', { choices: [{}, {}, {}] }]]);
  dialogue.open = kind => { dialogue.opened = kind; };
  dialogue.zero();
  assert.equal(dialogue.paused, true);
  dialogue.tick(2);
  assert.equal(dialogue.opened, undefined);
  dialogue.lineVoice = { busy: () => false };
  dialogue.tick(3);
  assert.equal(dialogue.opened, 'quiz');
  assert.ok(dialogue.taught.has('lesson'));
});
