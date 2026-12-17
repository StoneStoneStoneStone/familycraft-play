// Goal sign (bug 2026-12-17, game-director playtest): with only Uncle Beaver's job taken, any pickup wiped his goal sign
// because Zoomy Fox's refresh wrote its own empty goal. Now one shared sign: the fox goal first, else Beaver's.
// Run: BASE=http://127.0.0.1:8797/ node tests/goal-sign.test.mjs   (CDP=http://127.0.0.1:9333 reuses an open Chrome)
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', C = {}, errs = [];
const b = process.env.CDP ? await puppeteer.connect({ browserURL: process.env.CDP, defaultViewport: { width: 844, height: 390 } })
  : await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
let p;
try {
  p = await b.newPage(); await p.setCacheEnabled(false); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + 'game.html?debug&fresh&sign=' + Date.now(), { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__g?.room?.beaver && window.__g.room.fox, { timeout: 120000 });
  const r = await p.evaluate(async () => {
    const g = window.__g, B = g.room.beaver, F = g.room.fox, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    const sign = () => { const h = document.getElementById('hint'); return h && h.style.opacity !== '0' ? h.textContent.trim() : ''; };
    Object.assign(B.s, { stage: 0, accepted: false }); Object.assign(F.s, { accepted: false }); if (F.s.stage < 3) F.s.stage = 0;   // a reused browser may carry an older save
    B.script()[0].onOk(); g.npcs.end && g.npcs.end();
    const goal = B.goal(); out.beaverGoalShown = !!goal && sign().includes(goal.slice(0, 6));
    g.inv.add('stone', 1); g.bus.emit('inv', {}); await wait(50);
    out.signSurvivesPickup = !!goal && sign().includes(goal.slice(0, 6));
    g.hud.say(''); for (let i = 0; i < 50 && !sign(); i++) await wait(100);   // a passing message faded: the 1 s keeper brings the goal back
    out.signComesBack = sign().includes(goal.slice(0, 6));
    g.hud.say('RAIN-TEST', 4000); g.inv.add('stone', 1); g.bus.emit('inv', {}); await wait(50); out.pickupKeepsTimedSign = sign().includes('RAIN-TEST');
    g.hud.hideHint(); await wait(50);
    F.s.accepted = true; F.refresh(); const fg = F.goal(); out.foxGoalFirst = !!fg && sign().includes(fg.slice(0, 6));
    B.s.stage = 3; B.sign ? B.sign() : g.hud.say(B.goal()); out.beaverDoneKeepsFoxSign = !!fg && sign().includes(fg.slice(0, 6));
    return out;
  });
  Object.assign(C, r);
} catch (e){ errs.push(String(e)); }
C.noErrors = errs.length === 0;
for (const [k, v] of Object.entries(C)) console.log((v ? 'PASS ' : 'FAIL ') + k);
if (errs.length) console.log('errs', errs);
const n = Object.values(C).filter(Boolean).length; console.log(`passed ${n} of ${Object.keys(C).length}`);
if (process.env.CDP){ await p?.close(); b.disconnect(); } else await b.close();
process.exit(n === Object.keys(C).length ? 0 : 1);
