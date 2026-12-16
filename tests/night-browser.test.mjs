// Night hunters in the real game (docs/superpowers/specs/2026-12-16-night-hunters-design.md).
// Needs the local server: PORT=8761 HOST=127.0.0.1 node serve.mjs. Run: URL='http://127.0.0.1:8761/game.html?debug&fresh&skin=c' node tests/night-browser.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8761/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
p.on('pageerror', e => errs.push(String(e)));
await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 }); await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 }); await new Promise(r => setTimeout(r, 1500));
const C = {};
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const TUNING=(await import("./engine/data/tuning.js")).TUNING; const H=await import("./engine/entity/hunters.js"); ' + code + '})()')).catch(e => 'ERR ' + String(e).slice(0, 300));
const live = 'g.mobs.list.filter(m => m.hunter && !m.dead)';

// 1. evening, not yet hunting hours: no hunter
C.noneBefore21 = await run(`H.setNightMode('normal'); g.day.set(20); g.mobs.huntT = 0; await wait(600); return ${live}.length === 0`);
// 2. 22:00 Normal: one rises within near..far cells of me, has the mode's HP, and walks toward me
C.rises = await run(`g.day.set(22); g.mobs.huntT = 0; await wait(800); const h = ${live}; if (h.length !== 1) return 'count ' + h.length;
  const m = h[0], d = Math.hypot(m.body.x - B.x, m.body.z - B.z); return d > 6 && d < TUNING.night.far + 2 && m.maxHp === TUNING.night.normalHp ? true : 'd ' + d.toFixed(1) + ' hp ' + m.maxHp`);
C.modelLoaded = await run(`for (let i = 0; i < 40; i++){ const m = ${live}[0]; if (m && m.g.userData.ready) return true; await wait(250); } return false`);
C.walksToMe = await run(`const m = ${live}[0], d0 = Math.hypot(m.body.x - B.x, m.body.z - B.z); await wait(3500); const d1 = Math.hypot(m.body.x - B.x, m.body.z - B.z); return d1 < d0 - 2 ? true : d0.toFixed(1) + ' -> ' + d1.toFixed(1)`);
// 3. right next to me it swings and I lose hearts (after the respawn shield)
C.bites = await run(`const m = ${live}[0]; P.safe = 0; P.shieldT = 0; const hp0 = P.hp; m.body.x = B.x + .5; m.body.z = B.z; m.body.y = B.y; m.riseT = 0; m.biteT = 0;
  for (let i = 0; i < 30 && P.hp === hp0; i++){ m.body.x = B.x + .5; m.body.z = B.z; await wait(100); } return P.hp < hp0 ? true : 'hp ' + P.hp`);
// 4. beating it drops loot from the night table (bone or coin most of the time; forced roll here)
C.loot = await run(`const m = ${live}[0], n0 = g.drops.list.length, R = Math.random; Math.random = () => 0; g.mobs.dropLoot(m, { x: m.body.x, y: m.body.y + .5, z: m.body.z }); Math.random = R;
  const ids = g.drops.list.slice(n0).map(d => d.id); return ids.includes('bone') && ids.includes('coin') ? true : ids.join(',')`);
// 5. dawn: it crumbles (plays the death clip), sinks, and is gone after dawnSec, with no drops
C.dawn = await run(`const n0 = g.drops.list.length; g.day.set(5); await wait(300); const m = g.mobs.list.find(o => o.hunter && !o.dead); if (!m || !m.leaving) return 'not leaving';
  await wait(TUNING.night.dawnSec * 1000 + 600); return m.dead && g.drops.list.length <= n0 ? true : 'dead ' + m.dead`);
// 6. Off: none rise at night
C.offNone = await run(`H.setNightMode('off'); g.day.set(23); g.mobs.huntT = 0; await wait(800); const n = ${live}.length; H.setNightMode('normal'); return n === 0`);
// 7. Hard stays hidden (falls back to Normal) until doors exist
C.hardHidden = await run(`H.setNightMode('hard'); const n = H.nightNow().name; H.setNightMode('normal'); return n === 'normal'`);
// 8. co-op: an ordinary critter at night goes for the nearest player, a friend who stands next to it
C.coopNearest = await run(`const ps = g.mobs.players.bind(g.mobs); g.mobs.players = () => [...ps(), { id: 'friend', x: 0, y: 0, z: 0 }];
  const m = g.mobs.list.find(o => !o.hunter && !o.dead && !o.K.dummy && o.kind !== 'bonelet'); if (!m){ g.mobs.players = ps; return 'no critter'; }
  const fake = g.mobs.players().at(-1); fake.x = m.body.x + 3; fake.y = m.body.y; fake.z = m.body.z; g.mobs.players = () => [...ps(), fake]; B.x = m.body.x + 30;
  const d0 = Math.hypot(m.body.x - fake.x, m.body.z - fake.z); await wait(1500); const d1 = Math.hypot(m.body.x - fake.x, m.body.z - fake.z); g.mobs.players = ps; return d1 < d0 ? true : d0.toFixed(1) + ' -> ' + d1.toFixed(1)`);
C.noErrors = errs.length === 0 || errs.slice(0, 3).join(' | ');
console.log(JSON.stringify(C, null, 1)); await b.close();
process.exit(Object.values(C).every(v => v === true) ? 0 : 1);
