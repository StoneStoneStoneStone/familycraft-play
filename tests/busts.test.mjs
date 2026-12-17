// Talk-card busts of every islander (owner 2026-12-16): one size of head across Boss Otter, Uncle Beaver, Zoomy Fox and Fishy Cat,
// the bottom tucked behind the card the same way, nothing clipped, clear sky above the tallest hat or ear (>= 12 px to the screen top).
// Run with a server: BASE=http://127.0.0.1:8837/ node tests/busts.test.mjs [--shots]   (--shots: tests/out/busts-<npc>-<pose>.jpg + busts-compare.jpg at 844x390)
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://127.0.0.1:8787/', SHOTS = process.argv.includes('--shots');
const out = f => new URL('./out/' + f, import.meta.url).pathname;
/* where each islander's head (top of the skull under any hat, to the chin) sits in the picture, as a share of its height (measured from the art) */
const HEAD = { otter: [.14, .52], beaver: [.10, .48], sing: [.10, .53], kradok: [.16, .56] };
const POSES = { otter: ['greet', 'point', 'story'], beaver: ['smug', 'point', 'stop'], sing: ['smug', 'point', 'stop'], kradok: ['greet', 'smug', 'cheeky', 'give', 'point', 'proud', 'shock', 'sorry'] };
const LONG = 'สวัสดี ฉันเหมียวฟิชชี่ แมวตกปลาประจำเกาะ ทุกเช้ากับบ่ายฉันหาบร้านไปจุดตกปลาจุดใหม่';   /* the longest talk line: the tallest card */
const W = ms => new Promise(r => setTimeout(r, ms)), errs = [], rows = [];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && /img\/npc/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
try {
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => { const g = window.__g; return g && g.player && g.player.model && g.npcs && ['sing', 'beaver', 'kradok', 'otter'].every(id => g.npcs.list.some(n => n.def.id === id)); }, { timeout: 90000 });
  await p.evaluate(() => window.__g.day.set(12)); await W(1500);
  const card = async (id, face, vp) => {
    await p.setViewport({ ...vp, deviceScaleFactor: 2 }); await W(150);
    await p.evaluate((id, face, text) => { const g = window.__g, N = g.npcs; N.end(); const n = N.list.find(n => n.def.id === id), P = g.player.body; n.hidden = false; P.x = n.p.x + 1.4; P.z = n.p.z; N.talk(n, [{ face, text }]); N.next(); }, id, face, LONG);
    await p.waitForFunction(() => { const i = document.querySelector('.npc-dlg .bust'); return i && i.complete && i.naturalWidth > 0; }, { timeout: 8000 }); await W(450);
    return p.evaluate((H) => { const d = document.querySelector('.npc-dlg'), i = d.querySelector('.bust'), r = i.getBoundingClientRect(), c = d.querySelector('.card').getBoundingClientRect(), w = d.querySelector('.who').getBoundingClientRect(), id = window.__g.npcs.talking.def.id;
      /* the drawn picture inside the img box (object-fit: contain, bottom) */
      const s = Math.min(r.width / i.naturalWidth, r.height / i.naturalHeight), pw = i.naturalWidth * s, ph = i.naturalHeight * s, top = r.bottom - ph, left = r.left + (r.width - pw) / 2;
      return { id, src: i.getAttribute('src'), top: Math.round(top), h: Math.round(ph), w: Math.round(pw), left: Math.round(left), right: Math.round(left + pw), head: Math.round(ph * (H[id][1] - H[id][0])),
        tuck: Math.round(top + ph - c.top), cardTop: Math.round(c.top), whoLeft: Math.round(w.left), vis: getComputedStyle(i).visibility }; }, HEAD);
  };
  for (const vp of [{ width: 844, height: 390 }, { width: 932, height: 430 }, { width: 740, height: 360 }, { width: 1180, height: 560 }])
    for (const [id, poses] of Object.entries(POSES)) for (const face of poses){
      const m = await card(id, face, vp); rows.push({ vp: vp.width + 'x' + vp.height, face, ...m });
      if (SHOTS && vp.width === 844) await p.screenshot({ path: out(`busts-${id}-${face}.jpg`), type: 'jpeg', quality: 86 });
    }
  await p.evaluate(() => window.__g.npcs.end());
  console.table(rows.map(r => ({ vp: r.vp, npc: r.id, face: r.face, top: r.top, h: r.h, w: r.w, head: r.head, tuck: r.tuck, right: r.right, who: r.whoLeft })));
  for (const vp of new Set(rows.map(r => r.vp))){
    const R = rows.filter(r => r.vp === vp), heads = R.map(r => r.head), H = +vp.split('x')[1];
    assert.ok(R.every(r => r.vis !== 'hidden' && r.src), vp + ': every bust shows');
    assert.ok(R.every(r => r.top >= 12), vp + ': >= 12 px of sky above every bust ' + JSON.stringify(R.filter(r => r.top < 12).map(r => r.id + '/' + r.face + ' ' + r.top)));
    assert.ok(R.every(r => r.left >= 0 && r.top + r.h <= H), vp + ': nothing clipped');
    assert.ok(Math.max(...heads) / Math.min(...heads) <= 1.12, vp + ': head sizes within 12% ' + Math.min(...heads) + '-' + Math.max(...heads));
    assert.ok(R.every(r => r.tuck >= 29 && r.tuck <= r.h * .43), vp + ': every bust is tucked behind the card (>= 30 px, never more than 42%)');
  }
  assert.deepEqual(errs, []);
  console.log('busts ok');
} finally { await b.close(); }
if (SHOTS){   /* the contact sheet: one card per islander side by side (img tags in a page, screenshot) */
  const b2 = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' }), q = await b2.newPage();
  const pick = ['otter-greet', 'beaver-smug', 'sing-smug', 'kradok-greet', 'kradok-cheeky', 'kradok-proud'];
  await q.setViewport({ width: 844 * 3 + 40, height: 390 * 2 + 30, deviceScaleFactor: 1 });
  const html = out('busts-compare.html'); (await import('node:fs')).writeFileSync(html, '<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(3,844px);gap:10px;padding:10px">' + pick.map(f => `<figure style="margin:0;position:relative"><img src="busts-${f}.jpg" style="width:844px;height:390px;display:block"><figcaption style="position:absolute;right:6px;top:4px;color:#fff;font:700 16px sans-serif;background:#0008;padding:2px 6px">${f}</figcaption></figure>`).join('') + '</body>'); await q.goto('file://' + html);
  await W(500); await q.screenshot({ path: out('busts-compare.jpg'), type: 'jpeg', quality: 85 }); await b2.close();
}
