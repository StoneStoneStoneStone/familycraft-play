// The captain invites the kids along. Talking never buys a boat or unlocks the recipe.
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const fresh = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh'), reload = new URL(fresh);
reload.searchParams.delete('fresh');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  async function load(url, lang){
    await p.goto(url.href, { waitUntil: 'networkidle0', timeout: 90000 });
    await p.waitForFunction(() => window.__g?.player?.model && window.__g.room.walrus && window.__g.npcs.list.some(n => n.def.id === 'walrus' && n.act), { timeout: 60000 });
    await p.evaluate(async l => (await import('./engine/core/i18n.js')).i18n.set(l), lang);
  }
  const put = (planks, rope) => p.evaluate((planks, rope) => {
    const I = window.__g.inv;
    for (const [id, n] of Object.entries({ planks, rope })){
      const have = I.count(id); if (have > n) I.remove(id, have - n); else if (have < n) I.add(id, n - have, true);
    }
  }, planks, rope);
  // Finish the typewriter with a real tap before reading the note or advancing.
  const card = action => p.evaluate(action => {
    const g = window.__g, N = g.npcs, n = N.list.find(n => n.def.id === 'walrus');
    if (action === 'talk') N.talk(n); else N.dlg.querySelector(action).click();
    if (!N.dlg) return null;
    const el = s => N.dlg.querySelector(s);
    if (N.tw) el('.next').click();
    return { face: el('.bust').getAttribute('src'), clip: n.act.getClip().name, line: el('.line').textContent, note: el('.note').innerText,
      next: el('.next').innerText, later: el('.later').getBoundingClientRect().width && getComputedStyle(el('.later')).visibility === 'visible' ? el('.later').innerText : null };
  }, action);
  function portrait(c, face){
    assert.equal(c?.face, 'img/npc/walrus/' + face + '.webp'); assert.equal(c.clip, face === 'fuss' ? 'Fuss' : 'Talk');
  }
  async function state(accepted, planks, rope){
    await p.waitForFunction(() => window.__g.npcs.list.find(n => n.def.id === 'walrus').act.getClip().name === 'Idle', { timeout: 5000 });
    const r = await p.evaluate(() => {
      const g = window.__g;
      return { closed: !g.talking && !g.npcs.talking && !document.querySelector('.npc-dlg'), accepted: g.room.walrus.save().accepted, planks: g.inv.count('planks'), rope: g.inv.count('rope') };
    });
    assert.deepEqual(r, { closed: true, accepted, planks, rope });
  }
  async function offer(th){
    const a = await card('talk'), help = th ? 'ช่วย' : 'Help';
    const w = await card('.next');
    const c = w && await card('.next');
    assert.equal(c?.next, help, 'Captain must offer ' + help + ' on the third card');
    assert.equal(c.later, th ? 'ไว้ก่อน' : 'Not now');
    portrait(a, 'fuss'); portrait(w, 'worry'); portrait(c, 'point');
    assert.match(a.line, th ? /พายุ/ : /storm/i); assert.match(a.line, th ? /ท่าเรือ|ท่าของ|อู่เรือ/ : /harbou?r|dock|port|pier/i);
    assert.match(w.line, th ? /ผจญภัย/ : /adventur/i);
    assert.match(w.line, th ? /ไม่มีใคร|ไม่มีคน/ : /no one|nobody|no help|didn.t help/i);
    assert.ok(c.line.includes(th ? 'ช่วยต่อเรือไปเกาะหัวกะโหลกกันเถอะ' : 'Build the boat to go to Skull Island!'));
  }
  function recipe(c, face, th, planks, rope){
    portrait(c, face);
    const text = c.line + ' ' + c.note;
    for (const count of [planks + '/12', rope + '/3']) assert.match(text.replace(/\s*\/\s*/g, "/"), new RegExp('(?:^|[^0-9])' + count + '(?![0-9])'), text);
    for (const re of th ? [/ไม้แผ่น|แผ่นไม้/, /เชือก/] : [/planks/i, /rope/i]) assert.match(text, re);
    if (face === 'cheer') for (const re of th ? [/ท่อนไม้|ไม้ท่อน/, /ใบไม้/, /ประดิษฐ์|คราฟ/, /นาก/, /ซื้อ|ขาย/] : [/logs?/i, /leaves/i, /craft/i, /Boss Otter/i, /buy|sell/i]) assert.match(text, re);
  }
  async function ready(th){
    const c = await card('talk'); portrait(c, 'wink');
    assert.ok((c.line + ' ' + c.note).includes(th ? 'เรือพร้อมแล้ว!' : 'The boat is ready!'));
    assert.ok(c.later, 'the built-boat card offers Board / Not now'); assert.equal(await card('.later'), null);
  }
  async function build(th){
    await put(12, 2);
    const r = await p.evaluate(() => {
      const g = window.__g, R = g.room, I = g.inv;
      const counts = () => ({ planks: I.count('planks'), rope: I.count('rope'), boats: g.scene.children.filter(o => o.name === 'family boat').length });   /* Task 9: no walk-on family boat any more; building unlocks personal tugs */
      const short = R.tryBuildBoat(g), afterShort = counts();
      I.add('rope', 1, true);
      const built = R.tryBuildBoat(g), afterBuild = counts(), boat = R.boat;
      // Give them a whole second kit so an accidental second charge cannot hide behind an empty bag.
      I.add('planks', 12, true); I.add('rope', 3, true);
      const repeat = R.tryBuildBoat(g);
      return { short, afterShort, built, afterBuild, repeat, afterRepeat: counts(), same: boat === R.boat && R.boatBuilt };
    });
    assert.equal(r.short, false); assert.deepEqual(r.afterShort, { planks: 12, rope: 2, boats: 0 });
    assert.equal(r.built, true); assert.deepEqual(r.afterBuild, { planks: 0, rope: 0, boats: 0 });
    assert.equal(r.repeat, false); assert.ok(r.same); assert.deepEqual(r.afterRepeat, { planks: 12, rope: 3, boats: 0 });
    await ready(th);
  }
  for (const lang of ['th','en']){
    const th = lang === 'th';
    await load(fresh, lang); await put(5, 1); await offer(th);
    assert.equal(await card('.later'), null); await state(false, 5, 1);
    await offer(th); recipe(await card('.next'), 'cheer', th, 5, 1);
    assert.equal(await card('.next'), null); await state(true, 5, 1);
    assert.equal(await p.evaluate(() => { window.__g.save(); return JSON.parse(localStorage.getItem('fc-save2-home')).walrus?.accepted; }), true);
    await load(reload, lang); await state(true, 5, 1);
    await put(9, 2); recipe(await card('talk'), 'talk', th, 9, 2);
    assert.equal(await card('.next'), null); await state(true, 9, 2);
    await p.evaluate(() => { const g = window.__g; g.room.showBoat(g); }); await ready(th);
  }
  await load(fresh, 'en'); await build(false);
  await load(fresh, 'th'); await offer(true); assert.equal(await card('.later'), null); await build(true);
  for (const key of ['boat','boatBuilt']){
    // Keep a real home save, but prevent the outgoing page from writing the captain back into it.
    await p.evaluate(key => {
      const g = window.__g; g.save(); g.save = () => {};
      const s = JSON.parse(localStorage.getItem('fc-save2-home'));
      delete s.walrus; delete s.boat; delete s.boatBuilt; s[key] = true;
      localStorage.setItem('fc-save2-home', JSON.stringify(s));
    }, key);
    await load(reload, 'en'); await ready(false);
    assert.equal(await p.evaluate(() => { const g = window.__g; g.save(); return g.room.boatBuilt && JSON.parse(localStorage.getItem('fc-save2-home')).boat; }), true);
  }
  const harbour = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const admin = readFileSync('admin.html', 'utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key, v] of Object.entries(harbour)) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS bilingual Captain quest, optional boat build and old saves');
} finally { await b.close(); }
