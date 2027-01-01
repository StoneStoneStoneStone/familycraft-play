// A child can steer, hold boost and toot the horn without losing either thumb.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const URL = process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const admin = readFileSync('admin.html', 'utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const [width, height] of [[844,390], [667,375]]){
    const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.setViewport({ width, height, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await p.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });
    await p.waitForFunction(() => window.__g?.player?.model, { timeout: 60000 });
    const r = await p.evaluate(async () => {
      const { Voyage } = await import('/engine/rooms/voyage.js'), { SEA } = await import('/engine/physics/body.js');
      const { TUNING } = await import('/engine/data/tuning.js');
      const g = window.__g, R = g.room, P = g.player, W = g.world, H = TUNING.harbour;
      const dock = { x: W.wx(95), y: SEA, z: W.wx(66) - .5 };
      P.face = Math.PI / 2;
      const V = R.voyage = new Voyage(g, { dock, target: 'skull' });
      const out = { board: V.board(), H, missing: [], ids: {} }, play = g.sound.play.bind(g.sound);
      let horns = 0, jumps = 0;
      g.sound.play = (name, ...args) => { if (name === 'horn') horns++; return play(name, ...args); };
      g.input.on('jump', () => jumps++);
      const rect = el => el.getBoundingClientRect().toJSON(), joy = document.querySelector('#joy');
      const watch = (el, key) => el.addEventListener('pointerdown', e => out.ids[key] = e.pointerId, true);
      out.joy = rect(joy); watch(joy, 'joy');
      const buttons = {};
      for (const key of ['slow','boost','horn']){
        const url = new URL('/img/ui/ic-' + key + '.png', location.href);
        const img = [...document.images].find(i => i.src === url.href), btn = img?.closest('button,[role="button"]');
        if (!btn){ out.missing.push(key); continue; }
        await img.decode().catch(() => {});
        out[key + 'Loaded'] = img.currentSrc === url.href && img.complete && img.naturalWidth > 0;
        buttons[key] = btn; watch(btn, key); out[key] = rect(btn); out[key + 'Width'] = out[key].width;
      }
      // Advance the actual drive at a fixed rate so a slow phone gets the same ramp and coast.
      window.tugTest = {
        sample(){
          g.input.update();
          for (let i = 0; i < 120; i++) V.drive(1 / 60, i / 60);
          const xs = V.tug.userData.body.children.filter(o => o.geometry?.type === 'IcosahedronGeometry').map(o => o.position.x);
          return { speed: P.speed, trail: Math.max(...xs) - Math.min(...xs), steer: g.input.move.x, horns, ids: out.ids };
        },
        cancel(){
          buttons.boost.dispatchEvent(new PointerEvent('pointercancel', { pointerId: out.ids.boost, pointerType: 'touch', bubbles: true }));
          return this.sample();
        },
        leave(){
          Object.assign(P.body, dock); g.inv.select(0);
          return V.ashore() && P.mode === 'walk';
        },
        land(){ return { jumps, slot: g.inv.sel, horns }; }
      };
      return out;
    });
    assert.equal(r.board, true);
    assert.deepEqual(r.missing, [], 'missing tug controls at ' + width);
    assert.ok(r.boostWidth > r.slowWidth && r.slowWidth > r.hornWidth);
    assert.ok(r.slow.x < r.boost.x && r.horn.y < Math.min(r.slow.y, r.boost.y));
    const j = r.joy;
    for (const key of ['slow','boost','horn']){
      const a = r[key];
      assert.ok(r[key + 'Loaded'], 'loaded img/ui/ic-' + key + '.png');
      assert.ok(a.width > 0 && a.height > 0 && a.left >= 0 && a.right <= width && a.top >= 0 && a.bottom <= height, key);
      assert.ok(a.right <= j.left || a.left >= j.right || a.bottom <= j.top || a.top >= j.bottom, key + ' clear of stick');
    }
    const down = a => p.touchscreen.touchStart(a.x + a.width / 2, a.y + a.height / 2);
    const sample = () => p.evaluate(() => window.tugTest.sample());
    const stick = await down(j); await stick.move(j.left + 2, j.y + j.height / 2);
    const cruise = await sample(); assert.ok(cruise.steer < -.99 && Math.abs(cruise.speed - r.H.boatSpeed) < .01);
    const boost = await down(r.boost), horn = await down(r.horn); await horn.end();
    const fast = await sample();
    assert.equal(new Set(['joy','boost','horn'].map(k => fast.ids[k]).filter(Number.isInteger)).size, 3);
    assert.equal(fast.horns, 1); assert.ok(fast.speed > cruise.speed && fast.trail > cruise.trail);
    // Cancel just the boost finger. A device-wide touchCancel would also drop the stick.
    const cancel = await p.evaluate(() => window.tugTest.cancel());
    assert.ok(cancel.steer < -.99 && cancel.speed === cruise.speed);
    await boost.end();
    const slow = await down(r.slow), low = await sample();
    assert.ok(low.speed > 0 && low.speed < cruise.speed && low.steer < -.99);
    const again = await down(r.boost); assert.equal((await sample()).speed, low.speed, 'slow wins');
    // Full-stick cruise while both fingers are still down requires both holds to have cleared.
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal((await sample()).speed, cruise.speed, 'blur clears slow and boost');
    await again.end(); await slow.end(); await stick.end();
    assert.ok(await p.evaluate(() => window.tugTest.leave()));
    await p.tap('#act #bJump'); await p.tap('#bar .slot:nth-child(2)');
    assert.deepEqual(await p.evaluate(() => window.tugTest.land()), { jumps: 1, slot: 1, horns: 1 });
    assert.match(admin, /\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields, 'TUNE_TH.harbourFields');
    for (const [key, v] of Object.entries({ ...r.H, ...r.H.camp })) if (typeof v === 'number')
      assert.match(fields, new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`), 'Thai label for harbour.' + key);
    assert.deepEqual(errs, []); await p.close();
  }
  console.log('PASS landscape tug controls, simultaneous touches and walking controls ashore');
} finally { await b.close(); }
