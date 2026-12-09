// Free order (owner 2026-12-09): kids can meet the islanders in any order. Uncle Beaver offers his workshop job on the
// first talk without the plan from Zoomy Fox, and winning Zoomy Fox's race no longer hands out that plan.
// Run: BASE=http://127.0.0.1:8797/ node tests/free-order.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', C = {}, errs = [];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
try {
  const p = await b.newPage(); await p.setCacheEnabled(false); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.room?.beaver && window.__g.room.fox, { timeout: 90000 });
  const r = await p.evaluate(() => {
    const g = window.__g, B = g.room.beaver, F = g.room.fox, out = {};
    out.noPlan = g.inv.count('plan_beaver') === 0;
    const cards = B.script(); out.beaverAsksFirst = !!(cards && cards.length === 1 && cards[0].onOk && cards[0].voice === 'quest/O2');
    const after = cards[0].onOk(); out.accepted = B.s.accepted === true && Array.isArray(after) && after.length > 0;
    out.foxWinNoPlan = F.result({ place: 1, theme: 'math', level: 0, seconds: 30 }) === null && g.inv.count('plan_beaver') === 0 && F.s.won === true;
    return out;
  });
  Object.assign(C, r);
} catch (e){ errs.push(String(e)); }
C.noErrors = errs.length === 0;
for (const [k, v] of Object.entries(C)) console.log((v ? 'PASS ' : 'FAIL ') + k);
if (errs.length) console.log('errs', errs);
const n = Object.values(C).filter(Boolean).length; console.log(`passed ${n} of ${Object.keys(C).length}`);
await b.close(); process.exit(n === Object.keys(C).length ? 0 : 1);
