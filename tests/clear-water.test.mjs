// Clear water (owner 2026-12-16: "น้ำตื้นต้องเห็นตัวละครบ้าง"): water is see-through by depth. A player wading in the knee-deep
// upper creek or at the beach edge shows through the water; in the deep sea the legs fade away. Numbers live in TUNING.water with
// Thai labels in admin.html. Legs are measured on screen: the same view with and without the player (no shadow), around the legs.
// Before this change (2026-12-16): creek 7.9, beach 1.3, deep 0 (the soft look cut every character off at the water surface); after: ~15, ~13, ~3.
// Saves pictures in $SHOTS. Run: BASE=http://127.0.0.1:8831/ node tests/clear-water.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', SHOTS = process.env.SHOTS || '/tmp';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage(); await p.setCacheEnabled(false); await p.setViewport({ width: 1280, height: 720 }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout: 90000 }); await new Promise(r => setTimeout(r, 1500));
const facts = await p.evaluate(async () => { const g = window.__g, W = g.world, L = await import('./engine/rooms/island-layout.js'), { TUNING } = await import('./engine/data/tuning.js');
  const w = g.scene.getObjectByName('water'), a = w && w.geometry.getAttribute('aDepth'); let up = 0, upOk = 0, deepOk = 0, deep = 0, i = 0;
  for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++){ if (L.waterTop(x, z) == null) continue; const d = a ? a.array[i++] : 0; if (L.upperCreek(x, z)){ up++; if (Math.abs(d - .6) < .01) upOk++; } else { deep++; if (d >= 1) deepOk++; } }
  const admin = await (await fetch('./admin.html')).text();
  return { up, upOk, deep, deepOk, look: !!g.look?.on, tuning: ['clear', 'deep', 'fade', 'angle', 'tint', 'seaShore', 'seaSlope', 'inland'].every(k => typeof TUNING.water?.[k] === 'number'),
    admin: /waterFields:\{[^}]*clear:[^}]*seaSlope:[^}]*inland:/.test(admin) }; });
/* how much the player changes the picture around the legs: same view, player shown vs hidden (mean colour difference, 0-255) */
async function legs(name, x, z, yaw){
  await p.evaluate((x, z, yaw) => { const g = window.__g, W = g.world, pb = g.player.body; g.player.buff = { id: 'swim', until: 99 };
    pb.x = W.wx(x); pb.z = W.wx(z); pb.y = W.top(x, z); pb.vx = pb.vz = 0; Object.assign(g.cam, { yaw, pitch: .45, dist: 5, cur: 5 }); g.player.model.traverse(o => { o.castShadow = false; }); }, x, z, yaw);   /* no shadow: only the body itself is measured */
  await new Promise(r => setTimeout(r, 1500));
  const box = await p.evaluate(() => { const g = window.__g, pb = g.player.body, c = g.renderer.domElement.getBoundingClientRect(); const V = g.player.model.position.clone(); const pt = (y) => { V.set(pb.x, pb.y + y, pb.z).project(g.camera); return [(V.x + 1) / 2 * c.width, (1 - V.y) / 2 * c.height]; };
    const [x0, y0] = pt(.05), [, y1] = pt(.5); return { x: Math.round(x0 - 14), y: Math.round(y1), w: 28, h: Math.max(6, Math.round(y0 - y1)) }; });
  const shot = async () => 'data:image/png;base64,' + await p.screenshot({ encoding: 'base64' });
  const on = await shot(); await p.screenshot({ path: SHOTS + '/clear-water-' + name + '.png' });
  await p.evaluate(() => { window.__g.player.model.visible = false; }); await new Promise(r => setTimeout(r, 300)); const off = await shot(); await p.evaluate(() => { window.__g.player.model.visible = true; });
  return p.evaluate(async (on, off, b) => { const px = async src => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(b.x, b.y, b.w, b.h).data; };
    const A = await px(on), B = await px(off); let s = 0; for (let i = 0; i < A.length; i += 4) s += (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; return +(s / (A.length / 4)).toFixed(1); }, on, off, box);
}
const creek = await legs('creek', 42, 58, .6), beach = await legs('beach', 36, 92, 3.14), deepSea = await legs('deep', 40, 150, 3.14);
const C = { upperCreekIsKneeDeep: facts.up > 0 && facts.upOk === facts.up, deepCreekAndPondLookDeep: facts.deep > 0 && facts.deepOk === facts.deep, softLookOn: facts.look,
  legsShowInCreek: creek > 11, legsShowAtBeach: beach > 8, legsFadeInDeepSea: deepSea < 5 && deepSea < creek / 2, tuning: facts.tuning, adminLabels: facts.admin, noErrors: !errs.length };
const failed = Object.keys(C).filter(k => !C[k]); console.log(JSON.stringify({ ...facts, creek, beach, deepSea }), errs.slice(0, 2).join(' | '));
console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : '');
await b.close(); process.exit(failed.length ? 1 : 0);
