// Watering-can water (owner pick 2026-12-16: "ฝักบัว ต้องไปกดที่น้ำ ... เวลารดก็มีวันหมด ... อัปเกรดเท่าไหร่ ก็ใส่น้ำได้เยอะขึ้น").
// The can holds water by tier, every pour uses some, tapping the sea/creek/pond refills it; a ring round the main button shows
// the water left, and the same ring shows the wear left on any item that wears out.
// Needs the local server: PORT=8901 HOST=127.0.0.1 node serve.mjs. Run: URL=http://127.0.0.1:8901/game.html?debug&fresh&skin=c node tests/water-can.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { readFileSync } from 'node:fs';
const URL = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = []; const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
p.on('pageerror', e => errs.push(String(e)));
await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 }); await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 }); await new Promise(r => setTimeout(r, 1500));
const C = {};
const run = async code => p.evaluate(new Function('return (async()=>{const g=window.__g, P=g.player, B=P.body, W=g.world, I=g.inv; const wait=ms=>new Promise(r=>setTimeout(r,ms)); const TUNING=(await import("./engine/data/tuning.js")).TUNING; const M=await import("./engine/items/items.js"); const V=await import("./engine/world/voxel.js"); ' + code + '})()')).catch(e => 'ERR ' + String(e).slice(0, 160));

// 1. the numbers live in tuning (owner OK'd 2026-12-16): pours per full can by tier, water per charge level, refill seconds
C.tuning = await run(`const c = TUNING.can; return !!c && c.capWood === 5 && c.capStone === 7 && c.capIron === 9 && c.capCopper === 11 && c.capSilver === 13 && c.capGold === 16 && c.capDiamond === 20 && c.perPour === 1 && c.fillSec === .6`);
C.capByTier = await run(`return M.canCap(M.ITEMS.can) === 5 && M.canCap(M.ITEMS.can_stone) === 7 && M.canCap(M.ITEMS.can_diamond) === 20 && M.canCap(M.ITEMS.sword) === 0`);
// 2. a can starts full, an old save without water is full, and the water is saved
C.startsFull = await run(`const inv = new M.Inventory({ emit(){} }, []); inv.add('can_iron'); const s = inv.slots[0]; return s.w === 9`);
C.oldSaveFull = await run(`const inv = new M.Inventory({ emit(){} }, [{ id: 'can', n: 1, d: 100 }]); return inv.slots[0].w === 5 && inv.slots[0].d === 100`);
C.saveKeeps = await run(`const inv = new M.Inventory({ emit(){} }, [{ id: 'can_gold', n: 1, w: 3 }]); return inv.slots[0].w === 3 && inv.save()[0].w === 3`);
// 3. pouring on soil uses water; a charged pour uses its level; nothing watered = nothing used
const soil = `const L = await import("./engine/rooms/island-layout.js"); let sx = 0, sz = 0; for (let x = 20; x < 80 && !sx; x++) for (let z = 20; z < 80 && !sx; z++){ let dry = true; for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (L.isWater(x + dx, z + dz)) dry = false; if (dry && !(W.lock && W.lock(x, z))){ sx = x; sz = z; } }
  const t = { x: sx, y: W.top(sx, sz) - 1, z: sz, n: [0, 1, 0] }; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++){ W.set(t.x + dx, t.y, t.z + dz, V.BLOCK.farmland); W.set(t.x + dx, t.y + 1, t.z + dz, 0); }
  I.slots[0] = { id: 'can', n: 1, d: 150, w: 5 }; I.select(0); B.x = W.wx(t.x); B.z = W.wx(t.z - 1); B.y = t.y + 1.01; P.face = 0; P.target = t; P.action = null;`;
C.tapUses1 = await run(soil + `P.waterStrike(0, t); return I.slots[0].w === 4`);
C.chargedUsesLevel = await run(soil + `P.waterStrike(2, t); return I.slots[0].w === 3`);
C.chargedCapped = await run(soil + `I.slots[0].w = 1; P.waterStrike(3, t); const wet = V.BLOCK.farmwet ?? 0; return I.slots[0].w === 0`);
C.dryNoUse = await run(soil + `I.slots[0].w = 0; const before = W.get(t.x, t.y, t.z); P.action = null; P.waterStrike(0, t); const h = document.getElementById('hint'); return I.slots[0].w === 0 && W.get(t.x, t.y, t.z) === before && /น้ำ|water/i.test(h.textContent) && h.style.opacity === '1'`);
// 4. facing water refills to full, with a splash and the fill sound
C.refill = await run(`const L = await import("./engine/rooms/island-layout.js"); let spot = null;
  for (let x = 4; x < 90 && !spot; x++) for (let z = 4; z < 90 && !spot; z++){ if (L.isWater(x, z) || g.room.fishBlocked?.(x, z) || L.isWater(x, z - 1)) continue; if (L.isWater(x, z + 1) && L.isWater(x, z + 2) && !g.room.fishBlocked?.(x, z + 1)) spot = [x, z]; }
  if (!spot) return 'no spot'; const [x, z] = spot; B.x = W.wx(x); B.z = W.wx(z); B.y = W.top(x, z) + .01; P.face = 0; P.action = null; P.target = null;
  I.slots[0] = { id: 'can_silver', n: 1, d: 300, w: 2 }; I.select(0); const played = []; const sp = g.sound.play.bind(g.sound); g.sound.play = n => { played.push(n); return sp(n); };
  const near = P.nearWater(); P.use(); g.sound.play = sp; return near && I.slots[0].w === 13 && played.includes('fill')`);
C.fullStillPours = await run(soil + `I.slots[0].w = 5; return P.nearWater() === false`);
// 5. the ring round the main button: water for the can, wear for anything that wears out, hidden when nothing to show
const ring = `g.hud.slots(); const r = document.getElementById('actRing'); const k = parseFloat(r.style.getPropertyValue('--k')); return { shown: !r.hidden && getComputedStyle(r).display !== 'none', k: +k.toFixed(3), kind: r.dataset.kind };`;
C.ringCan = await run(`I.slots[0] = { id: 'can', n: 1, d: 150, w: 2 }; I.select(0); ` + ring).then(r => r.shown && r.k === .4 && r.kind === 'water' || r);
C.ringSwordWorn = await run(`I.slots[0] = { id: 'sword', n: 1, d: 6 }; I.select(0); ` + ring).then(r => r.shown && r.k === .1 && r.kind === 'wear' || r);
C.ringSwordNew = await run(`I.slots[0] = { id: 'sword', n: 1, d: M.ITEMS.sword.dur }; I.select(0); ` + ring).then(r => !r.shown || r);
C.ringHand = await run(`I.slots[0] = null; I.select(0); ` + ring).then(r => !r.shown || r);
C.ringEmptyGrey = await run(`I.slots[0] = { id: 'can', n: 1, d: 150, w: 0 }; I.select(0); g.hud.slots(); return document.getElementById('bMine').classList.contains('dry')`);
// 6. admin shows every can number with a Thai label
const admin = readFileSync(new globalThis.URL('../admin.html', import.meta.url), 'utf8');
C.adminLabels = ['capWood', 'capStone', 'capIron', 'capCopper', 'capSilver', 'capGold', 'capDiamond', 'perPour', 'fillSec'].every(k => new RegExp(k + "\\s*:\\s*'").test(admin));
// 7. both languages have the empty and full words
C.words = await run(`const { i18n } = await import("./engine/core/i18n.js"); return ['can_empty', 'can_fill', 'can_full'].every(k => i18n.t(k, null, 'th') !== k && i18n.t(k, null, 'en') !== k && i18n.t(k, null, 'th') !== i18n.t(k, null, 'en'))`);
// 8. the pond is waded like the upper creek, the sea still sends you home with a heart less (owner 2026-12-16)
C.pondWades = await run(`const L = await import("./engine/rooms/island-layout.js"); let pond = null, sea = null; for (let x = 0; x < W.N && !(pond && sea); x++) for (let z = 0; z < W.N; z++){ const k = L.cellKind(x, z); if (k === 'pond' && !pond && !g.room.fishBlocked?.(x, z)) pond = [x, z]; if (k === 'sea' && !sea && !g.room.fishBlocked?.(x, z)) sea = [x, z]; }
  return g.room.wades(...pond) === true && g.room.wades(...sea) === false`);
C.pondNoHurt = await run(`const L = await import("./engine/rooms/island-layout.js"); let s = null; for (let x = 0; x < W.N && !s; x++) for (let z = 0; z < W.N && !s; z++) if (L.cellKind(x, z) === 'pond' && !g.room.fishBlocked?.(x, z) && L.cellKind(x + 1, z) === 'pond' && L.cellKind(x, z + 1) === 'pond') s = [x, z];
  P.hp = P.maxHp; B.x = W.wx(s[0]); B.z = W.wx(s[1]); B.y = W.top(s[0], s[1]) + .01; B.vy = 0; B.peak = B.y; await wait(2000); const [cx, , cz] = W.cellOf(B.x, 0, B.z); return P.hp === P.maxHp && L.cellKind(cx, cz) === "pond" || JSON.stringify([s, P.hp, P.maxHp, cx, cz, B.y, P.lastHurt ?? null])`);
C.noErrors = errs.length === 0 || errs;
await b.close();
let bad = 0; for (const [k, v] of Object.entries(C)){ const ok = v === true; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + k + (ok ? '' : ' ' + JSON.stringify(v))); }
process.exit(bad ? 1 : 0);
