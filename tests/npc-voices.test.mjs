// Boss Otter + Fishy Cat speak their Thai lines (ElevenLabs, owner's order 2026-12-16: Thai only, voices Otter 1 / Cat 3).
// Thai: each talk card and shop line plays music/voice/<npc>/<key>-th.mp3; English: no recording, the typed blips stay; sound off: silent.
// Run with a server: BASE=http://127.0.0.1:8861/ node tests/npc-voices.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const KRADOK = ['hi', 'back', 'rod', 'rodFull', 'shopLine', 'awayTalk', 'full', 'short', 'got', 'sold', 'guest', 'none'];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(), errs = [];
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && /music\/voice\//.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
await p.evaluateOnNewDocument(() => { const A = window.Audio; window.__clips = []; window.Audio = function (src){ window.__clips.push(String(src).replace(/^.*?music\/voice\//, '')); return new A(src); }; });
try {
  await p.setViewport({ width: 844, height: 390 });
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => { const g = window.__g; return g && g.player && g.npcs && ['kradok', 'otter'].every(id => g.npcs.list.some(n => n.def.id === id)) && g.room.kradokShop; }, { timeout: 90000 });
  const run = (lang, sound) => p.evaluate(async (lang, sound) => {
    const { i18n } = await import('./engine/core/i18n.js'), { NPCS } = await import('./engine/entity/npc.js'), g = window.__g, N = g.npcs;
    i18n.set(lang); g.sound.set(sound); window.__clips.length = 0;
    const talk = id => { N.end(); const n = N.list.find(n => n.def.id === id); n.hidden = false; N.talk(n, id === 'otter' ? [{ face: 'greet', text: 'x', voice: 'first-0' }, { face: 'story', text: 'y', voice: 'chat-3' }] : null); };
    talk('otter'); N.next(); N.next(); talk('kradok'); N.end();
    const S = g.room.kradokShop; S.say('x', null, 'sold'); S.close();
    return { clips: window.__clips.slice(), otterVoiced: !!NPCS.otter.voice };
  }, lang, sound);
  const th = await run('th', true);
  assert.ok(th.otterVoiced, 'Boss Otter has a voice folder');
  assert.deepEqual(th.clips, ['otter/first-0-th.mp3', 'otter/chat-3-th.mp3', 'kradok/hi-th.mp3', 'kradok/sold-th.mp3'], 'Thai: talk cards and shop lines play the recordings in order');
  const en = await run('en', true);
  assert.deepEqual(en.clips, [], 'English: no recordings (Thai only), blips stay');
  const off = await run('th', false);
  assert.deepEqual(off.clips, [], 'sound off: silent');
  /* every line the game can ask for has its file */
  const missing = await p.evaluate(async (K) => { const { NPCS } = await import('./engine/entity/npc.js'), want = [];
    for (const [k, L] of Object.entries(NPCS.otter.say.th)) L.forEach((_, i) => want.push('otter/' + k + '-' + i + '-th.mp3'));
    K.forEach(k => want.push('kradok/' + k + '-th.mp3'));
    const bad = []; for (const f of want){ const r = await fetch('music/voice/' + f, { method: 'HEAD' }); if (!r.ok) bad.push(f); } return { n: want.length, bad }; }, KRADOK);
  assert.equal(missing.n, 34); assert.deepEqual(missing.bad, [], 'every recording exists');
  await p.evaluate(async () => { const { i18n } = await import('./engine/core/i18n.js'); i18n.set('th'); window.__g.sound.set(true); });
  assert.deepEqual(errs, []);
  console.log('npc voices ok: Thai', th.clips.length, 'clips, English none, sound off none, 34 files');
} finally { await b.close(); }
