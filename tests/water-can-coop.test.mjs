import { useLocalRelay } from './use-local-relay.mjs';
// Watering-can water in co-op (owner 2026-12-16): each player's can holds its own water; soil a friend waters turns wet for everyone.
// Two devices through the home Wi-Fi relay in serve.mjs. Run: BASE=http://127.0.0.1:8901/ node tests/water-can-coop.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [];
async function open(url){ const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await useLocalRelay(p);
  p.on('pageerror', e => errs.push(String(e))); await p.goto(url, { waitUntil: 'networkidle0', timeout: 90000 }); await new Promise(r => setTimeout(r, 3500)); return p; }
const Wt = ms => new Promise(r => setTimeout(r, ms));
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, I=g.inv, N=g.net, F=g.farm; const V=await import("./engine/world/voxel.js"); const L=await import("./engine/rooms/island-layout.js"); ' + code + '})()')).catch(e => 'ERR ' + String(e).slice(0, 160));
const A = await open(BASE + 'game.html?debug&fresh&skin=c'), G = await open(BASE + 'game.html?debug&fresh&skin=c');
const C = {};
const code = await run(A, `await N.make(); return N.code`);
await run(G, `await N.join('${code}')`); await Wt(2500);
C.together = (await run(A, `return N.status`)) === 'together' && (await run(G, `return N.status`)) === 'together';
// a dry spot well away from water, the same on both islands
const spot = await run(A, `for (let x = 20; x < 80; x++) for (let z = 20; z < 80; z++){ let dry = true; for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (L.isWater(x + dx, z + dz)) dry = false; const top = W.top(x, z) - 1, id = V.BLOCKS[W.get(x, top, z)]?.id; if (dry && (id === 'grass' || id === 'soil') && !(W.lock && W.lock(x, z)) && !W.get(x, top + 1, z)) return [x, z, top]; }`);
const [x, z, y] = spot;
await run(A, `I.slots[0] = { id: 'can', n: 1, d: 150, w: 5 }; I.select(0);`);
// the guest tills (shared), then pours from its own can
await run(G, `F.till(${x}, ${y}, ${z}) && F.share(${x}, ${y}, ${z}, 'till', null); W.set(${x}, ${y} + 1, ${z}, 0);`); await Wt(800);
C.hostSeesTilled = await run(A, `return V.BLOCKS[W.get(${x}, ${y}, ${z})]?.id === 'farmland'`);
await run(G, `I.slots[0] = { id: 'can', n: 1, d: 150, w: 3 }; I.select(0); B.x = W.wx(${x}); B.z = W.wx(${z} - 1); B.y = ${y} + 1.01; P.face = 0; P.action = null; P.waterStrike(0, { x: ${x}, y: ${y}, z: ${z}, n: [0, 1, 0] });`); await Wt(800);
C.guestUsedOwnWater = (await run(G, `return I.slots[0].w`)) === 2;
C.hostSeesWet = await run(A, `return V.BLOCKS[W.get(${x}, ${y}, ${z})]?.id === 'farmwet'`);
C.hostCanUntouched = (await run(A, `return I.slots[0].w`)) === 5;
// the guest refills at the water on its own device
C.guestRefills = await run(G, `let s = null; for (let x = 4; x < 90 && !s; x++) for (let z = 4; z < 90 && !s; z++){ if (L.isWater(x, z) || g.room.fishBlocked?.(x, z) || L.isWater(x, z - 1)) continue; if (L.isWater(x, z + 1) && L.isWater(x, z + 2) && !g.room.fishBlocked?.(x, z + 1)) s = [x, z]; }
  B.x = W.wx(s[0]); B.z = W.wx(s[1]); B.y = W.top(s[0], s[1]) + .01; P.face = 0; P.action = null; P.use(); return I.slots[0].w === 5`);
C.noErrors = errs.length === 0 || errs;
await b.close();
let bad = 0; for (const [k, v] of Object.entries(C)){ const ok = v === true; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + k + (ok ? '' : ' ' + JSON.stringify(v))); }
process.exit(bad ? 1 : 0);
