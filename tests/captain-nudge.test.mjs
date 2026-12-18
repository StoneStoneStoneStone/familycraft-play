// The first finished build points each child to the captain once. Robobit alone is only halfway.
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  // Listen before the first home update, including on reload. Hold just the captain on the robots run.
  await p.evaluateOnNewDocument(() => {
    window.hints = [];
    Object.defineProperty(window, '__g', { configurable: true, set(g){
      Object.defineProperty(window, '__g', { value: g, writable: true, configurable: true });
      const add = g.npcs.add;
      g.npcs.add = async function(id, ...args){
        if (id === 'walrus'){
          const say = g.hud.say;
          g.hud.say = function(text, ...rest){
            if (/กัปตันวอลรัส|Captain Walrus/.test(text)) window.hints.push([text, rest[0]]);
            return say.call(this, text, ...rest);
          };
          if (new URLSearchParams(location.search).has('slow')) await new Promise(resolve => { window.releaseCaptain = resolve; });
        }
        return add.call(this, id, ...args);
      };
    } });
  });
  async function load(url){
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await p.waitForFunction(() => {
      const g = window.__g, R = g?.room;
      return !!(g?.player?.model && R.fox && R.beaver && R.robots && (R.walrus || window.releaseCaptain));
    }, { timeout: 60000 });
  }
  const r = { hintsByFirstQuest: {}, runs: {} };
  for (const first of ['fox','beaver','robots']){
    await load(URL + (first === 'robots' ? '&slow' : ''));   /* a query, not a #hash: a hash-only change does not reload the page */
    const run = r.runs[first] = await p.evaluate(async first => {
      const g = window.__g, R = g.room, N = g.npcs, map = g.minimap, hints = window.hints;
      const { i18n } = await import('./engine/core/i18n.js'), { TUNING } = await import('./engine/data/tuning.js'), H = TUNING.harbour;
      i18n.set(first === 'beaver' ? 'en' : 'th');
      const tick = () => R.update(g, 0, g.clock.elapsedTime), clear = () => { g.hud.holdUntil = 0; tick(); };
      for (const q of [R.fox,R.beaver,R.robots]) q.s.accepted = true;
      clear(); R.fox.s.stage = R.beaver.s.stage = 2; R.robots.s.stage = 3; clear();
      const early = hints.length;
      N.talk(R.beaver.npc, [{ face: 'smug', text: R.beaver.npc.def[i18n.lang] }]);
      if (first === 'robots') R.robots.s.done = true; else R[first].s.stage = 3;
      clear();
      const slow = !R.walrus;
      if (slow){
        window.releaseCaptain();
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Captain did not load')), 30000);
          function check(){ if (!R.walrus) return requestAnimationFrame(check); clearTimeout(timer); resolve(); }
          check();
        });
        clear();
      }
      const talking = hints.length;
      N.end(); g.hud.holdUntil = Infinity; tick();
      const held = hints.length; clear();
      const firstHints = hints.slice(), radii = { walrus: [], beaver: [] }, face = map.face;
      map.set('mini', false);
      map.face = function(c, def, x, y, radius){ radii[def.id]?.push(radius); return face.call(this, c, def, x, y, radius); };
      // Sample real map draws across frames, including when the start screen holds the game loop.
      try {
        for (let i = 0; i < 4; i++){
          await new Promise(requestAnimationFrame); tick(); map.draw();
        }
      } finally { map.face = face; }
      R[first === 'fox' ? 'beaver' : 'fox'].s.stage = 3; clear(); g.save();
      return { early, talking, held, slow, firstHints, total: hints.length, radii, harbour: H };
    }, first);
    r.hintsByFirstQuest[first] = run.firstHints.length;
  }
  assert.deepEqual(errs, []);
  assert.deepEqual(r.hintsByFirstQuest, {fox:1,beaver:1,robots:1});
  for (const [first, run] of Object.entries(r.runs)){
    assert.deepEqual([run.early, run.talking, run.held, run.total], [0,0,0,1], first);
    assert.equal(run.slow, first === 'robots');
    assert.deepEqual(run.firstHints[0], [first === 'beaver' ? 'Meet Captain Walrus at the boatyard' : 'ไปหากัปตันวอลรัสที่อู่เรือ', run.harbour.nudgeMs]);
    assert.ok(new Set(run.radii.walrus).size > 1, 'captain pulses after ' + first);
    assert.equal(new Set(run.radii.beaver).size, 1, 'Beaver stays still');
  }

  const saved = new globalThis.URL(URL); saved.searchParams.delete('fresh'); await load(saved.href);
  r.reload = await p.evaluate(() => {
    const g = window.__g, R = g.room, N = g.npcs, W = R.walrus;
    g.hud.holdUntil = 0; R.update(g, 0, g.clock.elapsedTime);
    const before = W.save(), completed = R.robots.s.done && R.fox.s.stage >= 3;
    N.talk(W.npc);
    for (let i = 0; i < N.cards.length - 1; i++){
      if (N.tw) N.dlg.querySelector('.next').click();   // finish typing before advancing
      N.dlg.querySelector('.next').click();
    }
    const offered = N.dlg.querySelector('.later').style.visibility !== 'hidden';
    N.dlg.querySelector('.later').click();
    R.update(g, 0, g.clock.elapsedTime);
    return { completed, before, after: W.save(), closed: offered && !g.talking, hints: window.hints, scales: [0,.3,.6].map(t => W.faceScale(t)) };
  });
  assert.deepEqual(r.reload, { completed: true, before: { accepted: false, nudged: true, met: false },
    after: { accepted: false, nudged: true, met: true }, closed: true, hints: [], scales: [1,1,1] });

  await load(URL);
  r.built = await p.evaluate(() => {
    const g = window.__g, R = g.room;
    R.showBoat(g); R.fox.s.stage = 3; g.hud.holdUntil = 0; R.update(g, 0, g.clock.elapsedTime);
    return { built: R.boatBuilt, hints: window.hints, scales: [0,.3,.6].map(t => R.walrus.faceScale(t)) };
  });
  assert.deepEqual(r.built, { built: true, hints: [], scales: [1,1,1] });
  const admin = readFileSync('admin.html', 'utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1], H = r.runs.fox.harbour;
  assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
  for (const [key, v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
  assert.deepEqual(errs, []); console.log('PASS one captain hint after the first build');
} finally { await b.close(); }
