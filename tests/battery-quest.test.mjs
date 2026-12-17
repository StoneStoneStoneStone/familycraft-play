// Zoomy Fox battery step in the real game (owner 2026-12-16, S1): rear fitted -> battery needed -> bench -> circuit -> lamps -> race.
// Run with a server: BASE=http://127.0.0.1:8915/ node tests/battery-quest.test.mjs [--shots]   (--shots: tests/out/battery-*.png at 844x390)
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8787/', SHOTS = process.argv.includes('--shots'), C = {}, errs = [];
const W = ms => new Promise(r => setTimeout(r, ms)), out = f => new URL('./out/' + f, import.meta.url).pathname; fs.mkdirSync(out(''), { recursive: true });
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && /battery|img\/ui|img\/items/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
const ev = (f, ...a) => p.evaluate(f, ...a), shot = async n => { if (SHOTS){ await W(700); await p.screenshot({ path: out('battery-' + (process.env.LANG_FC ? process.env.LANG_FC + '-' : '') + n + '.png') }); } };
const click = async sel => { await p.waitForSelector(sel, { visible: true, timeout: 5000 }); await p.click(sel); await W(250); };
try {
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
  if (process.env.LANG_FC) await p.evaluateOnNewDocument(l => localStorage.setItem('fc-lang', JSON.stringify(l)), process.env.LANG_FC);   // LANG_FC=en runs the English pass
  await p.goto(BASE + 'game.html?debug&fresh', { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.room?.fox && !document.querySelector('#load'), { timeout: 90000 }); await W(1500);
  const near = () => ev(() => { const g = __g, F = g.room.fox, K = F.kart.position, P = g.player.body; g.npcs.end && g.npcs.end(); P.x = K.x + 1.3; P.z = K.z + 1.2; P.y = K.y + .5; P.vy = 0; F.btnKey = '-'; });
  // 1. fitting the rear now asks for the battery; no banner, no race yet
  await ev(() => { const F = __g.room.fox; F.s.accepted = true; F.s.stage = 2; F.paint(); __g.inv.add('planks', 8); __g.inv.add('pickaxe', 1); });
  await near(); await W(400); await ev(() => __g.room.fox.fit()); await W(400);
  Object.assign(C, await ev(() => { const F = __g.room.fox, s = F.s; return { rearAsksBattery: s.stage === 3 && s.batReq && !s.lit && F.batOn(), noRaceYet: F.script() !== null, cardsTellWhy: __g.npcs.cards.some(c => /ไฟฟ้า|electricity/.test(c.text)), lampsDark: F.lenses.length === 2 && F.lenses.every(o => (o.userData.solid || o.material).emissiveIntensity < .2) }; }));
  // 2. the bench: wrong order is refused, copper -> paste -> iron -> lid makes battery_small from 1 iron + 1 copper
  await ev(() => { __g.inv.add('iron', 1); __g.inv.add('copper', 1); }); await near(); await W(500);
  await W(300); const mb = await ev(() => { const B = __g.room.fox.btn; return { ok: !B.hidden && /ทำแบต|Make battery/.test(B.textContent), why: [B.hidden, B.textContent, __g.talking, B.className].join(' | ') }; });
  C.makeButton = mb.ok; if (!mb.ok) console.log('makeButton:', mb.why);
  await ev(() => __g.room.fox.btn.click()); await W(300); C.benchOpen = await ev(() => !!document.querySelector('.bat') && document.body.classList.contains('talking'));
  await click('.bat-btn[data-id="iron"]'); C.wrongRefused = await ev(() => document.querySelectorAll('.bat-part').length === 0 && document.querySelector('.bat-msg').classList.contains('bad'));
  await click('.bat-btn[data-id="copper"]'); await click('.bat-btn[data-id="paste"]'); await shot('bench'); await click('.bat-btn[data-id="iron"]'); await click('.bat-btn[data-id="lid"]'); await shot('bench-done');
  Object.assign(C, await ev(() => ({ benchShut: /bench-closed/.test(document.querySelector('.bat-stage .bg').src) && !document.querySelector('.bat-part'),
    noTextOnArt: !document.querySelector('.bat-stage').innerText.trim() })));
  await click('.bat-next');
  Object.assign(C, await ev(() => ({ benchMade: __g.inv.count('battery_small') === 1 && __g.inv.count('iron') === 0 && __g.inv.count('copper') === 0, benchClosed: !document.querySelector('.bat') })));
  // 3. the circuit: wood and plastic bounce out, the wire closes it, the switch lights the bulb; then lamps, banner, apples
  await near(); await W(500); C.fitButton = await ev(() => /ใส่แบต|Fit battery/.test(__g.room.fox.btn.textContent));
  await ev(() => __g.room.fox.btn.click()); await W(300); await shot('circuit-gap');
  await click('.bat-btn[data-id="wood"]'); await shot('circuit-wood'); C.woodInsulator = await ev(() => /ฉนวน|insulator/.test(document.querySelector('.bat-msg').textContent));
  await W(700); await click('.bat-btn[data-id="plastic"]'); await W(700);
  C.switchNeedsWire = await ev(() => { document.querySelector('.bat-sw').click(); return !document.querySelector('.bat-bulb.on'); });
  await click('.bat-btn[data-id="wire"]'); await shot('circuit-wire'); await click('.bat-sw'); await shot('circuit-lit');
  C.bulbOn = await ev(() => !!document.querySelector('.bat-bulb.on')); const apples0 = await ev(() => __g.inv.count('apple'));
  await click('.bat-next'); await W(600);
  Object.assign(C, await ev(a0 => { const F = __g.room.fox, s = F.s; return { lampsLit: s.lit && F.lenses.every(o => (o.userData.solid || o.material).emissiveIntensity > 1) && F.beams.every(b => b.visible), batteryUsed: __g.inv.count('battery_small') === 0,
    applesGiven: __g.inv.count('apple') === a0 + 2, raceOpen: (__g.npcs.end(), F.script() === null), noBat: !document.querySelector('.bat') }; }, apples0));
  await W(300); await shot('kart-lit');
  // 4. an older kart (built before the battery step) keeps racing and gets the lamps as a bonus offer
  C.oldKartOffer = await ev(() => { const F = __g.room.fox; Object.assign(F.s, { stage: 3, batReq: false, lit: false, batJob: false }); F.batLater = false; F.lampsOn(false); const c = F.script(); return !!(c && c.length === 1 && c[0].later && c[0].onOk && !F.batOn()); });
  // 5. the close button shuts the bench without using anything
  await ev(() => { const F = __g.room.fox; F.s.batJob = true; __g.inv.add('iron', 1); __g.inv.add('copper', 1); }); await near(); await W(500); await ev(() => __g.room.fox.btn.click()); await W(300); await click('.bat-x');
  C.closeKeepsItems = await ev(() => !document.querySelector('.bat') && __g.inv.count('iron') === 1 && __g.inv.count('copper') === 1 && !__g.talking);
  // 6. review fixes (2026-12-17): no Fox dialog over an open bench, no second bench, one battery per set of metals, a full bag loses nothing, the bonus job never blocks the race
  await near(); await W(500); await ev(() => __g.room.fox.btn.click()); await W(300);
  C.noDialogOverBench = await ev(() => { const g = __g, F = g.room.fox; g.npcs.near = F.npc; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); g.npcs.tryTalk(F.npc); const ok = !g.npcs.talking; F.batFit(); return ok && document.querySelectorAll('.bat').length === 1; });
  await click('.bat-x');
  await ev(() => { const inv = __g.inv; for (let i = 0; i < inv.slots.length; i++) if (!inv.slots[i]) inv.slots[i] = { id: 'stone', n: 64 };   // every slot full, 5 iron and 5 copper
    inv.slots.find(x => x.id === 'iron').n = 5; inv.slots.find(x => x.id === 'copper').n = 5; __g.room.fox.games = null; });
  C.fullBagKeepsMetals = await ev(() => { const g = __g, F = g.room.fox, inv = g.inv; const n0 = [inv.count('iron'), inv.count('copper')];
    // run the bench's done step directly through a real bench
    F.batFit(); for (const id of ['copper', 'paste', 'iron', 'lid']) document.querySelector(`.bat-btn[data-id="${id}"]`).click(); document.querySelector('.bat-next').click();
    return inv.count('iron') === n0[0] && inv.count('copper') === n0[1] && inv.count('battery_small') === 0; });
  C.bonusJobCanRace = await ev(() => { const g = __g, F = g.room.fox; g.npcs.end && g.npcs.end(); Object.assign(F.s, { stage: 3, batReq: false, lit: false, batJob: true }); F.batLater = false; const c = F.script(); const offer = !!(c && c[0].later && c[0].onLater); F.batLater = true; return offer && F.script() === null; });
} catch (e){ errs.push(String(e)); }
C.noErrors = errs.length === 0;
for (const [k, v] of Object.entries(C)) console.log((v ? 'PASS ' : 'FAIL ') + k);
if (errs.length) console.log('errs', errs);
const n = Object.values(C).filter(Boolean).length; console.log(`passed ${n} of ${Object.keys(C).length}`);
await b.close(); process.exit(n === Object.keys(C).length ? 0 : 1);
