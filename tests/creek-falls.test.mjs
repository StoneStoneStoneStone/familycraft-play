// The creek's little falls (owner 2026-12-09: water was not continuous where the creek steps down): every step face between two
// creek cells gets (style 'a', owner 2026-12-18: one curved clay-water piece per step, puffy foam, engine/fx/creek-falls.js) a falling-water sheet with foam below, its streaks move, and the numbers live in TUNING.creekFall.
// Saves a picture of the steps above Beaver's bridge in $SHOTS. Run: BASE=http://127.0.0.1:8797/ node tests/creek-falls.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', SHOTS = process.env.SHOTS || '/tmp';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage(); await p.setCacheEnabled(false); await p.setViewport({ width: 1180, height: 620 }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout: 90000 }); await new Promise(r => setTimeout(r, 2000));
const r = await p.evaluate(async () => { const g = window.__g, W = g.world, L = await import('./engine/rooms/island-layout.js'), { TUNING } = await import('./engine/data/tuning.js');
  const grp = g.scene.getObjectByName('creek-falls'), sheet = grp && grp.children[0];
  let steps = 0; for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++){ const y = L.waterTop(x, z); if (y == null) continue; for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]){ const y2 = L.waterTop(x + dx, z + dz); if (y2 != null && y - y2 >= .3) steps++; } }
  g.player.spawn(W.wx(46), W.wx(70)); await new Promise(r => setTimeout(r, 600)); g.cam.update = () => {}; g.camera.position.set(W.wx(43), 9.5, W.wx(70)); g.camera.lookAt(W.wx(37.5), 3, W.wx(62)); await new Promise(r => setTimeout(r, 600));
  /* streaks only move while the falls are on screen (onBeforeRender), so measure after the camera looks at them: new players now start at the warp cube, not facing the creek */
  const sh2 = g.scene.getObjectByName('creek-falls-sheet'), rd = () => sh2 ? sh2.material.userData.u.uFT.value : sheet && sheet.material.map.offset.y; const o0 = rd(); await new Promise(r => setTimeout(r, 400)); const o1 = rd();
  return { steps, count: grp && grp.userData.count, curved: !!sh2, moves: o0 !== o1, tuning: ['speed', 'opacity', 'foam'].every(k => typeof TUNING.creekFall?.[k] === 'number') }; });
await p.screenshot({ path: SHOTS + '/creek-falls.png' });
const C = { everyStepHasAFall: r.steps > 0 && r.count > 0 && (r.curved ? r.count <= r.steps : r.count === r.steps), curvedStyle: r.curved, streaksMove: r.moves, tuning: r.tuning, noErrors: !errs.length };
const failed = Object.keys(C).filter(k => !C[k]); console.log(JSON.stringify(r), errs.slice(0, 2).join(' | '));
console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : '');
await b.close(); process.exit(failed.length ? 1 : 0);
