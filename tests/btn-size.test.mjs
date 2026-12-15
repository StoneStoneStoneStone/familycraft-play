// Touch-button size (owner pick A 2026-12-16): the Settings picker scales the walk stick and the action buttons per player,
// shows at once, survives a reload, and at every size on phone screens nothing goes off-screen or onto the hotbar / map / top bar.
// Needs the local server: node serve.mjs. Run: BASE=http://127.0.0.1:8787/ node tests/btn-size.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [], C = {}, notes = {};
const check = async (name, fn) => { try { const r = await fn(); C[name] = r === true; if (r !== true) notes[name] = r; } catch (e){ C[name] = false; notes[name] = String(e.stack || e).slice(0, 400); } };
const PHONES = [[844, 390], [740, 360], [667, 375], [568, 320]];
const p = await b.newPage();
await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true });
p.on('pageerror', e => errs.push(String(e)));
const boot = async (q = '&fresh') => { await p.goto(BASE + 'game.html?debug' + q, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout: 90000 }); await new Promise(r => setTimeout(r, 2500)); };
const M = (code, ...a) => p.evaluate(new Function('...a', 'return (async()=>{ const B = await import("./engine/ui/btn-size.js"); ' + code + ' })()'), ...a);
try {
  await boot();
  await check('starts at today\'s size (M) and the picker shows it', () => M(`const s = B.apply(), on = [...document.querySelectorAll('#bsize button.on')].map(b => b.dataset.k).join();
    return s.joy === 1 && s.act === 1 && on === 'medium,medium' || JSON.stringify({ s, on }); `));
  await check('tapping XL in Settings grows the stick at once', async () => { await p.evaluate(() => document.getElementById('set').classList.add('on'));
    const w0 = await p.evaluate(() => document.getElementById('joy').getBoundingClientRect().width);
    await p.evaluate(() => document.querySelector('#bsJoy button[data-k=xlarge]').click()); await new Promise(r => setTimeout(r, 100));
    const w1 = await p.evaluate(() => document.getElementById('joy').getBoundingClientRect().width);
    await p.evaluate(() => document.getElementById('set').classList.remove('on'));
    return Math.abs(w1 / w0 - 1.3) < .02 || { w0, w1 }; });
  const bad = [], sizes = [];
  for (const [w, h] of PHONES){ await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, isLandscape: true }); await new Promise(r => setTimeout(r, 400));
    for (const j of ['small', 'medium', 'large', 'xlarge']) for (const a of ['small', 'medium', 'large', 'xlarge']){
      const r = await M(`B.choose('joy', a[0]); B.choose('act', a[1]); return { clash: B.clash(true), s: { ...B.state } };`, j, a);
      if (r.clash) bad.push(`${w}x${h} ${j}/${a}: ${r.clash}`);
      if (r.s.joy > r.s.want.joy + 1e-6 || r.s.act > r.s.want.act + 1e-6) bad.push(`${w}x${h} ${j}/${a}: grew past the pick`);
      if (w === 844 && (r.s.joy !== r.s.want.joy || r.s.act < Math.min(r.s.want.act, 1.15) - 1e-6)) bad.push(`844x390 ${j}/${a}: had to shrink to ${r.s.joy}/${r.s.act}`);
      if (j === 'xlarge' && a === 'xlarge') sizes.push(`${w}x${h} XL/XL -> stick ${r.s.joy.toFixed(2)} buttons ${r.s.act.toFixed(2)} hotbar ${r.s.bar.toFixed(2)}`); } }
  console.log('  ' + sizes.join('\n  '));
  await check('every size fits on phone screens (no overlap, nothing off-screen; 844x390 needs no shrinking)', () => bad.length ? bad.slice(0, 12).join(' | ') : true);
  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true }); await new Promise(r => setTimeout(r, 400));
  await check('knob follows the finger at XL and stops at the rim like at today\'s size', async () => { await M(`B.choose('joy', 'xlarge');`); await new Promise(r => setTimeout(r, 200));
    const r = await p.evaluate(() => { const j = document.getElementById('joy').getBoundingClientRect(); return { x: j.left + j.width / 2, y: j.top + j.height / 2, R: j.width / 2 }; });
    /* the same pointer events a thumb sends (puppeteer's touch moves stop reaching a captured element after the first) */
    const drag = x => p.evaluate((x, y) => { const j = document.getElementById('joy'); j.setPointerCapture = () => {}; const ev = (t, X) => j.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: X, clientY: y, bubbles: true }));
      ev('pointerdown', x); ev('pointermove', x); const k = document.getElementById('knob').getBoundingClientRect(), r = j.getBoundingClientRect();
      const o = { kx: k.left + k.width / 2 - (r.left + r.width / 2), R: r.width / 2, z: r.width / j.offsetWidth, stick: window.__g.input.stick.x }; ev('pointerup', x); return o; }, x, r.y);
    const half = await drag(r.x + r.R * .5), far = await drag(r.x + r.R * 3);
    return Math.abs(half.kx - r.R * .5) < 3 && Math.abs(far.kx - (far.R - 18 * far.z)) < 2 && Math.abs(far.stick - 1) < .02 && half.stick > .5 || JSON.stringify({ r, half, far }); });
  await check('saved per player and kept after a reload', async () => { await M(`B.choose('joy', 'large'); B.choose('act', 'small');`);
    const saved = await p.evaluate(() => localStorage.getItem('fc-btnsize')); await boot('');
    const s = await M(`return { ...B.state, on: [...document.querySelectorAll('#bsize button.on')].map(b => b.dataset.k).join() };`);
    const other = await M(`return B.pick('someone-else');`);
    return s.want.joy === 1.15 && s.want.act === .85 && s.on === 'large,small' && other.joy === 'medium' && other.act === 'medium' || JSON.stringify({ saved, s, other }); });
  await check('labels are Thai and English together', () => p.evaluate(() => { const t = document.getElementById('bsize').innerText; return /ขนาดปุ่ม/.test(t) && /Button size/.test(t) && /Walk stick/.test(t) && /จอยเดิน/.test(t) && /ใหญ่มาก/.test(t) && /XL/.test(t) || t; }));
  await check('admin numbers: tuning has the steps and limits', () => M(`const T = (await import('./engine/data/tuning.js')).TUNING.btnSize; return T && T.small < T.medium && T.medium < T.large && T.large < T.xlarge && T.min <= T.small && T.max >= T.xlarge || JSON.stringify(T);`));
} finally {
  await b.close();
  const ok = Object.values(C).every(Boolean) && !errs.length;
  for (const [k, v] of Object.entries(C)) console.log((v ? 'PASS ' : 'FAIL ') + k + (notes[k] ? '\n     ' + String(notes[k]).slice(0, 900) : ''));
  if (errs.length) console.log('PAGE ERRORS\n  ' + errs.slice(0, 8).join('\n  '));
  console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
}
