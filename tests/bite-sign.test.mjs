// The "Now!" bite sign goes when the bite is over (bug hunt 2: it stayed up for the whole bite window, seconds after a quick catch
// or a reel-in). A later line (bag full, too late) still shows.
import { launch, run, wait, finish } from './hunt2-lib.mjs';
const { b, errs, open } = await launch(); const C = {};
try {
  const p = await open('game.html?debug&fresh');
  const sign = () => p.evaluate(() => { const h = document.getElementById('hint'); return { t: h.querySelector('.hTxt')?.textContent || '', op: +getComputedStyle(h).opacity }; });
  // the state is set and reeled in within one frame, so the fishing update never runs on a made-up bite
  await run(p, `g.hud.say(g.t('fish_bite'), 6000)`); await wait(700); const up = await sign(); const want = await run(p, `return g.t('fish_bite')`);
  C.signShowsDuringTheBite = (up.t === want && up.op > .9) || up;
  await run(p, `const F = g.room.fishing; F.state = 'bite'; F.reelIn(true)`); await wait(900); const gone = await sign();
  C.signGoneAfterTheBite = gone.op < .1 || gone;
  // another line that came after the bite sign is left alone
  await run(p, `const F = g.room.fishing; g.hud.say(g.t('fish_bite'), 6000); g.hud.say('later line', 4000); F.state = 'bite'; F.reelIn(true)`); await wait(900); const later = await sign();
  C.aLaterLineStays = (later.t === 'later line' && later.op > .9) || later;
  // reeling in from a plain wait does not touch the bite sign's rule
  await run(p, `const F = g.room.fishing; g.hud.say(g.t('fish_bite'), 6000); F.state = 'wait'; F.reelIn(true)`); await wait(900); const other = await sign();
  C.onlyABiteEndClearsIt = (other.t === want && other.op > .9) || other;
} catch (e){ C.script = String(e).slice(0, 300); }
await finish(b, errs, C);
