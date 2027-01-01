// One language on screen (owner 2027-01-01: "ถ้าปุ่มไทยก็ไทยไปเลย ไม่ใช่มา ปน ไทยอังกิด"): a label shows the chosen language only,
// never 'ไทย / English' together. i18n.one('ไทย / English') picks the half for the chosen language; this test also scans the game's
// source for pair labels that are not passed through it. The harbour's labels are left to the harbour room (allow list below).
// Run: node --test tests/one-language.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

globalThis.localStorage ??= { getItem: () => null, setItem(){}, removeItem(){} };
const { i18n } = await import('../engine/core/i18n.js');

test('i18n.one picks one half of a "ไทย / English" pair', () => {
  assert.equal(i18n.one('เข้าก่อน / Go in first', 'th'), 'เข้าก่อน');
  assert.equal(i18n.one('เข้าก่อน / Go in first', 'en'), 'Go in first');
  assert.equal(i18n.one('ไม่มีคู่', 'en'), 'ไม่มีคู่', 'a label with no pair is left alone');
  assert.equal(i18n.one('เข้าก่อน / Go in first'), i18n.lang === 'en' ? 'Go in first' : 'เข้าก่อน', 'defaults to the chosen language');
});

const ROOT = new URL('..', import.meta.url).pathname;
const HARBOUR = [['engine/ui/tug-hud.js', ''], ['engine/rooms/voyage.js', ''], ['game.html', 'data-tug='], ['engine/rooms/home.js', 'เรือ']];   /* [file, the line must contain] */
const PAIR = /[\u0E00-\u0E7F][^'"`\n]{0,40} \/ [A-Za-z]|[A-Za-z][^'"`\n]{0,40} \/ [\u0E00-\u0E7F]/;
const files = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.js$/.test(n) ? [p] : []; });

test('no label in the game shows Thai and English together', () => {
  const bad = [];
  for (const p of [...files(join(ROOT, 'engine')), join(ROOT, 'game.html')]){ const rel = p.slice(ROOT.length);
    readFileSync(p, 'utf8').split('\n').forEach((line, i) => { if (!PAIR.test(line) || /^\s*(\/\/|\/\*|\*)/.test(line)) return;
      const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/ .*$/, ''); if (!PAIR.test(code)) return;   /* a pair inside a comment is fine */
      if (/\bone\(|partyRing\(/.test(code) || HARBOUR.some(([f, has]) => rel === f && code.includes(has))) return;
      bad.push(rel + ':' + (i + 1) + ' ' + code.trim().slice(0, 90)); }); }
  assert.deepEqual(bad, []);
});

test('the boss victory panel and the battery games no longer print the second language', () => {
  const v = readFileSync(join(ROOT, 'engine/ui/victory.js'), 'utf8'), b = readFileSync(join(ROOT, 'engine/ui/battery-games.js'), 'utf8');
  assert.ok(!/<span lang="th">\$\{th\}<\/span> <span lang="en">/.test(v), 'victory pair() prints both');
  assert.ok(!/const other = /.test(b), 'battery-games other() prints the second language');
});
