// The mine lift takes a battery only on a tap of its "Put in the battery" button (owner 2026-12-20). Before, standing by the panel
// for half a second took it by itself: the same battery Zoomy Fox and the robots ask for.
import { launch, run, go, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh'); await run(p, 'g.save()'); await go(p, 'game.html?debug&room=mine');
  const at = `const L = g.room.lift, Q = L.panelP; B.x = Q.x + 1.1; B.z = Q.z; B.y = Q.y + .01; B.vy = 0;`;
  const see = () => run(p, `const L = g.room.lift; return { btn: !L.btn.hidden, text: L.btn.textContent, pic: !!L.btn.querySelector('img, svg, canvas'), on: !!L.on, bat: I.count('battery_small') }`);
  await run(p, at + `await wait(1500)`); const a = await see();
  C.noBatteryNoButton = (!a.btn && !a.on) || a;
  await run(p, `I.add('battery_small', 1); await wait(2000)`); const c = await see();
  C.standingByThePanelTakesNothing = (c.bat === 1 && !c.on) || c;
  C.buttonHasWordsAndPicture = (c.btn && c.text === 'ใส่แบตเตอรี่' && c.pic) || c;
  await run(p, `(await import('./engine/core/i18n.js')).i18n.set('en'); await wait(400)`); const live = await see();
  C.languageChangeWhileStandingThere = live.text === 'Put in the battery' || live;
  await run(p, `g.hud.bag(true); await wait(300)`); const bagOpen = await see(); await run(p, `g.room.lift.putBattery(); g.hud.bag(false); await wait(300)`); const bagShut = await see();
  C.hiddenUnderTheOpenBag = (!bagOpen.btn && bagShut.btn && bagShut.bat === 1 && !bagShut.on) || { bagOpen, bagShut };
  await run(p, `B.x += 6; await wait(500)`); const away = await see();
  C.buttonGoesAwayFromThePanel = !away.btn || away;
  await run(p, at + `await wait(600)`); const en = await see(); C.englishWords = en.text === 'Put in the battery' || en;
  const box = await p.evaluate(() => { const r = window.__g.room.lift.btn.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, r: r.right, l: r.left }; });
  C.buttonOnScreenAndBigEnough = (box.l >= 0 && box.r <= 844 && box.h >= 40) || box;
  await p.mouse.click(box.x, box.y); await wait(600); const d = await see();
  C.tapPutsItIn = (d.on && d.bat === 0 && !d.btn) || d;
  await p.screenshot({ path: '/Volumes/SANDISK SSD/Work Outputs/familycraft-play/lift-button/real-after-tap.png' }).catch(() => {});
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
