// Night hunters in the real game (docs/superpowers/specs/2026-12-16-night-hunters-design.md).
// Needs the local server: PORT=8761 HOST=127.0.0.1 node serve.mjs. Run: URL='http://127.0.0.1:8761/game.html?debug&fresh&skin=c' node tests/night-browser.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8761/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
p.on('pageerror', e => errs.push(String(e)));
await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 0 }); await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 }); await new Promise(r => setTimeout(r, 1500));
const C = {};
// stand on dry grass in the middle of the island (a fresh game starts on the pier, by the sea)
await p.evaluate(async () => { const g = window.__g, W = g.world, V = await import('./engine/world/voxel.js'), c0 = W.N >> 1;
  for (let r = 0; r < 25; r++) for (let dx = -r; dx <= r; dx++) for (const dz of [-r, r]){ const x = c0 + dx, z = c0 + dz; let y = -1; for (let k = 40; k > 0; k--) if (W.get(x, k, z)){ y = k; break; }
    if (y > 0 && W.get(x, y, z) === V.BLOCK.grass){ const B = g.player.body; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .05; B.vx = B.vy = B.vz = 0; return; } } });
await new Promise(r => setTimeout(r, 800));
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const TUNING=(await import("./engine/data/tuning.js")).TUNING; const H=await import("./engine/entity/hunters.js"); ' + code + '})()')).catch(e => 'ERR ' + String(e).slice(0, 300));
const live = 'g.mobs.list.filter(m => m.hunter && !m.dead)';

// 1. evening, not yet hunting hours: no hunter
C.noneBefore21 = await run(`H.setNightMode('normal'); g.day.set(20); g.mobs.huntT = 0; await wait(600); return ${live}.length === 0`);
// 2. 22:00 Normal: one rises within near..far cells of me, has the mode's HP, and walks toward me
C.rises = await run(`g.day.set(22); g.mobs.huntT = 0; await wait(800); const h = ${live}; if (h.length !== 1) return 'count ' + h.length;
  const m = h[0], d = Math.hypot(m.body.x - B.x, m.body.z - B.z); return d > 6 && d < TUNING.night.far + 2 && (m.maxHp === TUNING.night.normalHp || m.maxHp === Math.round(TUNING.night.normalHp * TUNING.night.bigHp)) ? true : 'd ' + d.toFixed(1) + ' hp ' + m.maxHp`);
C.modelLoaded = await run(`for (let i = 0; i < 40; i++){ const m = ${live}[0]; if (m && m.g.userData.ready) return true; await wait(250); } return false`);
// 2b. it climbs fully out of the ground before it walks: never walking with its hips below the ground (owner 2026-12-17 "ไม่ควรจมเข้าไปในดิน")
C.noSinkWalk = await run(`const me = g.net && g.net.on ? g.net.id : 'me', THREE = await import('three'), v = new THREE.Vector3(); const m = g.mobs.makeHunter(Math.round(B.x + W.H0) + 9, Math.round(B.z + W.H0), { target: me });
  for (let i = 0; i < 20 && !m.g.userData.ready; i++) await wait(100); let bad = 0, moved = 0, x0 = m.body.x, z0 = m.body.z, ex = '';
  for (let i = 0; i < 60; i++){ await wait(80); const hip = m.g.getObjectByName('hips'); if (!hip) continue; m.g.updateMatrixWorld(true); hip.getWorldPosition(v);
    const low = v.y - m.body.y < .15, moving = Math.hypot(m.body.x - x0, m.body.z - z0) > .05; if (low && moving){ bad++; ex = ex || (v.y - m.body.y).toFixed(2) + '@' + i; } x0 = m.body.x; z0 = m.body.z; }
  g.mobs.kill(m); return bad === 0 ? true : 'walked sunk ' + bad + ' frames, first ' + ex`);
C.walksToMe = await run(`const m = ${live}[0], d0 = Math.hypot(m.body.x - B.x, m.body.z - B.z); await wait(3500); const d1 = Math.hypot(m.body.x - B.x, m.body.z - B.z); return d1 < d0 - 2 ? true : d0.toFixed(1) + ' -> ' + d1.toFixed(1)`);
// 3. right next to me it swings and I lose hearts (after the respawn shield)
C.bites = await run(`const m = ${live}[0]; P.safe = 0; P.shieldT = 0; const hp0 = P.hp; m.body.x = B.x + .5; m.body.z = B.z; m.body.y = B.y; m.riseT = 0; m.biteT = 0;
  for (let i = 0; i < 30 && P.hp === hp0; i++){ m.body.x = B.x + .5; m.body.z = B.z; await wait(100); } return P.hp < hp0 ? true : 'hp ' + P.hp`);
// 4. beating it drops loot from the night table (bone or coin most of the time; forced roll here)
C.loot = await run(`const m = ${live}[0], n0 = g.drops.list.length, R = Math.random; Math.random = () => 0; g.mobs.dropLoot(m, { x: m.body.x, y: m.body.y + .5, z: m.body.z }); Math.random = R;
  const ids = g.drops.list.slice(n0).map(d => d.id); return ids.includes('bone') && ids.includes('coin') ? true : ids.join(',')`);
// 5. dawn: it crumbles (plays the death clip), sinks, and is gone after dawnSec, with no drops
C.dawn = await run(`const n0 = g.drops.list.length; const m = g.mobs.list.find(o => o.hunter && !o.dead); if (!m) return 'no hunter'; g.day.set(5); for (let i = 0; i < 30 && !m.leaving; i++) await wait(100); if (!m.leaving) return 'not leaving';
  for (let i = 0; i < 60 && !m.dead; i++) await wait(100); return m.dead && g.drops.list.length <= n0 ? true : 'dead ' + m.dead`);
// 6. Off: none rise at night
C.offNone = await run(`H.setNightMode('off'); g.day.set(23); g.mobs.huntT = 0; await wait(2500); const n = ${live}.length; H.setNightMode('normal'); return n === 0`);
// 7. Hard works now that doors exist (Part 2)
C.hardOn = await run(`H.setNightMode('hard'); const n = H.nightNow().name; H.setNightMode('normal'); return n === 'hard' ? true : n`);
// 8. co-op: an ordinary critter at night goes for the nearest player, a friend who stands next to it
C.coopNearest = await run(`const ps = g.mobs.players.bind(g.mobs); g.mobs.players = () => [...ps(), { id: 'friend', x: 0, y: 0, z: 0 }];
  const m = g.mobs.list.find(o => !o.hunter && !o.dead && !o.K.dummy && o.kind !== 'bonelet'); if (!m){ g.mobs.players = ps; return 'no critter'; }
  const fake = g.mobs.players().at(-1); fake.x = m.body.x + 3; fake.y = m.body.y; fake.z = m.body.z; g.mobs.players = () => [...ps(), fake]; B.x = m.body.x + 30;
  const d0 = Math.hypot(m.body.x - fake.x, m.body.z - fake.z); await wait(1500); const d1 = Math.hypot(m.body.x - fake.x, m.body.z - fake.z); g.mobs.players = ps; return d1 < d0 ? true : d0.toFixed(1) + ' -> ' + d1.toFixed(1)`);
// 9. bone items: recipes, and bone meal grows a crop one stage
C.boneRecipes = await run(`const M = await import('./engine/items/items.js'); return !!M.ITEMS.bone && M.RECIPES.some(r => r.out === 'bone_meal' && r.n === 2 && r.need.bone === 1) && M.RECIPES.some(r => r.out === 'bone' && r.n === 3 && r.need.bone_bundle === 1)`);
C.boneMeal = await run(`const M = await import('./engine/items/items.js'), F = g.farm; g.day.set(12);
  const V = await import('./engine/world/voxel.js'), c0 = W.N >> 1;
  for (let r = 0; r < 20; r++) for (let dx = -r; dx <= r; dx++) for (const dz of [-r, r]){ const x = c0 + dx, z = c0 + dz; let y = -1; for (let k = 40; k > 0; k--) if (W.get(x, k, z)){ y = k; break; }
    if (y < 0 || W.get(x, y, z) !== V.BLOCK.grass || (W.lock && W.lock(x, z))) continue; g.deco.clear(x, z); if (!F.till(x, y, z) || !F.plant(x, y, z, 'carrot')) continue; const c = F.at(x, y, z), s0 = c.stage, take = g.inv.takeSel; g.inv.takeSel = () => {};
    P.farmUse(M.ITEMS.bone_meal, { x, y, z }); g.inv.takeSel = take; return F.at(x, y, z).stage === s0 + 1 ? true : 'stage ' + s0 + ' -> ' + F.at(x, y, z).stage; } return 'no farm spot'`);
// 10. the edge chip: a skeleton hunting me behind the camera shows one chip; one in front of me shows none
C.chip = await run(`g.day.set(22); H.setNightMode('normal'); const f = new (await import('three')).Vector3(); g.camera.getWorldDirection(f); f.y = 0; f.normalize();
  const cx = c => Math.round(c + W.H0), me = g.net && g.net.on ? g.net.id : 'me';
  const m = g.mobs.makeHunter(cx(B.x - f.x * 10), cx(B.z - f.z * 10), { target: me }); m.riseT = 9; await wait(400);
  const behind = document.querySelectorAll('.nightChip.on').length; m.body.x = B.x + f.x * 5; m.body.z = B.z + f.z * 5; await wait(400);
  const front = document.querySelectorAll('.nightChip.on').length; g.mobs.leave(m); return behind === 1 && front === 0 ? true : behind + '/' + front`);
// 11. Settings: Off / Easy / Normal / Hard show; tapping Easy saves it
C.settings = await run(`const bs = [...document.querySelectorAll('#nightMode button')]; const shown = bs.filter(b => !b.hidden).map(b => b.dataset.v).join(',');
  bs.find(b => b.dataset.v === 'easy').click(); const v = localStorage.getItem('fc-night'), on = document.querySelector('#nightMode button.on')?.dataset.v; H.setNightMode('normal');
  return shown === 'off,easy,normal,hard' && v === 'easy' && on === 'easy' ? true : shown + ' ' + v + ' ' + on`);
C.noErrors = errs.length === 0 || errs.slice(0, 3).join(' | ');
console.log(JSON.stringify(C, null, 1)); await b.close();
process.exit(Object.values(C).every(v => v === true) ? 0 : 1);
