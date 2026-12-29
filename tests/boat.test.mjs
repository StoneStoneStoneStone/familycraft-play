// Family boat (owner 2026-12-05): build it at the yard from 12 planks + 3 rope, sail to the skull island, sail back.
// Needs the local server: node serve.mjs (port 8901). Run: node tests/boat.test.mjs [built.jpg] [sailing.jpg]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const W = ms => new Promise(r => setTimeout(r, ms)), C = {}, errs = [];
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm|supabase\.co/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ready = async () => { await p.waitForFunction(() => window.__g && window.__g.player && window.__g.player.model, { timeout: 60000 }); await W(2500); };
const roomIs = async id => { try { await p.waitForFunction(id => window.__g && window.__g.room && window.__g.room.id === id && window.__g.player.model, { timeout: 30000 }, id); await W(2000); return true; } catch { return false; } };
const put = (id, n) => p.evaluate((id, n) => { const I = window.__g.inv, have = I.count(id); if (have > n) I.remove(id, have - n); else if (have < n) I.add(id, n - have, true); }, id, n);
try {
  const fresh = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh'), reload = new URL(fresh);
  reload.searchParams.delete('fresh');
  await p.goto(fresh.href, { waitUntil: 'networkidle0', timeout: 90000 }); await ready();
  const H = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
  const fields = readFileSync('admin.html','utf8').match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const [key,v] of Object.entries({ ...H, ...H.camp })) if (typeof v === 'number')
    assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
  C.towerWash = await p.evaluate(H => {
    const g = __g, V = g.room.voyage, night = g.day.night;
    const towers = V.gate.children.filter(o => o.name === 'lighthouse');
    const sample = n => {
      g.day.night = n; V.update(0,0);
      return towers.every(t => t.children.filter(o => o.material?.emissiveMap && o.material.emissiveMap === o.material.map &&
        o.material.emissiveIntensity === n * H.towerWash).length === H.towerDrums);
    };
    const ok = towers.length === 2 && sample(0) && sample(1) && sample(0);
    g.day.night = night; V.update(0,0); return ok;
  },H);
  C.noCaveRing = await p.evaluate(() => window.__g.room.caveRing === undefined);
  C.notBuiltAtStart = await p.evaluate(() => window.__g.room.boatBuilt === false);
  await put('planks', 11); await put('rope', 3);
  C.shortSpendsNothing = await p.evaluate(() => { const g = window.__g; g.room.tryBuildBoat(g); return g.room.boatBuilt === false && g.inv.count('planks') === 11 && g.inv.count('rope') === 3; });
  await put('planks', 12);
  C.builds = await p.evaluate(async () => { const g = window.__g; g.room.tryBuildBoat(g); return g.room.boatBuilt === true && g.inv.count('planks') === 0 && g.inv.count('rope') === 0; });
  C.readyBerth = await p.evaluate(() => __g.room.voyage.pad.visible && !__g.room.boatRing && __g.player.mode === 'walk');
  if (process.argv[2]){ await p.evaluate(() => { const g = window.__g, W = g.world, B = g.player.body; B.x = W.wx(83); B.z = W.wx(82) + .5; B.y = W.top(83, 82) + .01; g.cam.yaw = -Math.PI / 2 - .5; g.player.face = Math.PI / 2; }); await W(1200); await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 85 }); }
  await p.evaluate(() => window.__g.save()); await p.goto(reload.href, { waitUntil: 'networkidle0' }); await ready();
  C.keptAfterReload = await p.evaluate(() => __g.room.boatBuilt && __g.room.voyage.pad.visible);
  await p.waitForFunction(() => __g.room.walrus?.npc.act);
  C.board = await p.evaluate(() => {
    const g = __g, n = g.room.walrus.npc; g.player.spawn(n.p.x,n.p.z); g.npcs.tryTalk(n);
    const btn = g.npcs.dlg.querySelector('.next'); if (g.npcs.tw) btn.click(); btn.click();
    return g.player.mode === 'boat' && !g.room.voyage.inbound;
  });
  // Task 9 exercises steering and the room handoff separately. Gate gathering follows in Task 10.
  const drive = inbound => p.evaluate(inbound => {
    const g = __g, V = g.room.voyage, P = g.player, stick = g.input.move;
    if (!V.tug || V.inbound !== inbound) return false;
    const there = () => inbound ? V.canDock() : V.insideGate(P.body,P.mode);
    stick.x = 0; stick.y = -1;
    for (let i = 0; i < 900 && !there(); i++) P.update(1/60,i/60);
    stick.y = 0; V.update(0,0);
    if (!there()) return false;
    if (inbound) V.button.click();
    return !inbound || P.mode === 'walk';
  },inbound);
  const cross = () => p.evaluate(async () => (await import('./engine/rooms/dungeon/travel.js')).leadTravel(__g,__g.room.voyage.target));
  C.steers = await drive(false);
  if (process.argv[3]) await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 85 });
  await cross(); C.reachesSkull = await roomIs('skull');
  C.lands = await drive(true);
  C.reboards = await p.evaluate(() => { const V = __g.room.voyage; V.update(0,0); if (!V.button.hidden) V.button.click(); return !!V.tug; });
  C.steersBack = await drive(false); await cross(); C.backHome = await roomIs('home');
  C.besideDock = await drive(true);
} finally {
  console.log(JSON.stringify(C, null, 1)); console.log('errors', errs.slice(0, 5)); await b.close();
}
const failed = Object.entries(C).filter(([, v]) => !v).map(([k]) => k);
console.log(failed.length || errs.length ? 'FAILED: ' + failed.join(', ') : 'PASS ' + Object.keys(C).length);
assert.equal(failed.length, 0); assert.equal(errs.length, 0);
