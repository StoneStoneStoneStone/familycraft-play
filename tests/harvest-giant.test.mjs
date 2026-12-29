// Crop harvest Task 3: special fertiliser (one sack = one plot for one growing round, gold-green flecks), the giant carrot jackpot
// (0.5% / 3% with fertiliser, carrot only), and the pull bar (gold zones, a miss costs 8 stamina and never removes the crop).
// Start with `PORT=8817 HOST=127.0.0.1 node serve.mjs`, then run URL='http://127.0.0.1:8817/game.html?debug&fresh&skin=c' node tests/harvest-giant.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://127.0.0.1:8817/game.html?debug&fresh&skin=c';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390 });
  page.on('pageerror', e => console.log('pageerror', String(e)));
  await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('giantTestBooted')){ sessionStorage.setItem('giantTestBooted', '1'); localStorage.removeItem('fc-cards'); localStorage.removeItem('fc-save2-home'); } });
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__g?.player?.model && window.__g?.roomTime > 0, { timeout: 90000 });
  const results = await page.evaluate(async () => {
    const { CROPS } = await import('./engine/world/farm.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    const { TUNING } = await import('./engine/data/tuning.js');
    const { ITEMS } = await import('./engine/items/items.js');
    const H = await import('./engine/world/harvest.js');
    const TD = await import('./engine/world/trade-day.js');
    const { cards } = await import('./engine/data/cards.js');
    const g = window.__g, P = g.player, F = g.farm, I = g.inv, W = g.world, wait = ms => new Promise(r => setTimeout(r, ms));
    const checks = {}, detail = {};
    const T = TUNING.harvest;
    checks.tuning = T.giantChance === .005 && T.giantChanceFert === .03 && T.giantYield === 5 && T.bar?.lapSec === 1.4 && T.bar?.zoneMin === .10 && T.bar?.zoneMax === .25
      && JSON.stringify(T.bar?.coopWidth) === '[0.2,0.4,0.6,0.75]' && T.bar?.missStamina === 8 && T.fertiliser?.rounds === 1 && T.fertiliser?.price === 3 && T.giantScale > 1;
    const admin = await (await fetch('admin.html', { cache: 'no-store' })).text();
    checks.admin = ['giantChance', 'giantChanceFert', 'giantYield', 'giantScale', 'lapSec', 'zoneMin', 'zoneMax', 'coopWidth', 'missStamina', 'rounds', 'price'].every(k => new RegExp('\\b' + k + "\\s*:\\s*'").test(admin));
    checks.item = ITEMS.fertiliser?.farm === 'fert' && /fertiliser\.png/.test(document.createElement('div').innerHTML = (await import('./engine/ui/hud.js')).iconOf('fertiliser')) && g.t('fertiliser') !== 'fertiliser';
    checks.shop = [1, 2, 3, 7, 30].every(d => TD.dailyStock(d).some(s => s.id === 'fertiliser' && s.price === T.fertiliser?.price));
    if (typeof H.pullZones !== 'function' || !F.fertilise || !g.pulls || !g.pullBar) return { checks, detail };   // RED: nothing built yet

    for (const id of ['carrot', 'corn', 'tomato', 'waterspinach']) cards.own('crop_' + id);   /* ordinary first finds already made: only the giant card can come up */
    const played = []; const play0 = g.sound.play.bind(g.sound); g.sound.play = (n, ...a) => { played.push(n); return play0(n, ...a); };
    P.aim = () => {}; const lock = W.lock; W.lock = null;
    const Y = W.H - 2;
    const flat = (x, z, b = BLOCK.farmland) => { W.set(x, Y, z, b); for (let y = Y + 1; y < Y + 5; y++) W.set(x, y, z, 0); };
    const crop = (x, z, type, stage = 3) => { flat(x, z); const old = F.at(x, Y, z); if (old) F.remove(old); F.plant(x, Y, z, type, stage); return F.at(x, Y, z); };
    const stand = (x, z, face = Math.PI / 2) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!F.at(x + dx, Y, z + dz)) flat(x + dx, z + dz, BLOCK.soil);
      const c = W.center(x, Y + 1, z); P.body.x = c.x; P.body.y = c.y - .5; P.body.z = c.z; P.body.vx = P.body.vz = P.body.vy = 0; P.face = face; };
    const hold = (id, n = 1) => { I.slots[0] = id ? { id, n } : null; I.select(0); };
    const aim = c => { P.target = { x: c.x, y: c.y, z: c.z, n: [0, 1, 0] }; };
    const until = async (f, ms = 4000) => { const t0 = performance.now(); while (performance.now() - t0 < ms){ if (f()) return true; await wait(40); } return false; };
    const barOn = () => !!document.getElementById('pullBar')?.classList.contains('on');
    const sess = () => Object.values(g.pulls.sessions)[0];
    const count = id => I.count(id);

    // fertSack: one sack used, rounds 1, flecks shown; again on the same plot: no sack used
    stand(10, 10); const f1 = crop(11, 10, 'carrot', 1); hold('fertiliser', 2); aim(f1); P.action = null; P.use();
    const k1 = F.key(11, Y, 10), fl = F.flecks?.get(k1);
    const n1 = count('fertiliser'), r1 = F.fert.get(k1);
    P.action = null; P.use(); const n2 = count('fertiliser');
    const vc = !!fl && !!fl.material?.vertexColors && !fl.material.map && !!fl.geometry.attributes.color && !!fl.parent;
    detail.fertSack = [n1, r1, !!fl, vc, n2].join(',');
    checks.fertSack = n1 === 1 && r1 === 1 && vc && n2 === 1;

    // chance: random .02 -> a fertilised carrot ripens giant; unfertilised not; corn never
    const rnd0 = Math.random; Math.random = () => .02;
    const ripen = c => { W.set(c.x, Y, c.z, BLOCK.farmwet); F.wet.set(F.key(c.x, Y, c.z), 1e6); c.stage = 2; c.t = 1e7; F.update(.05, 0); return F.ripe(c); };
    const ca = crop(13, 10, 'carrot', 1); F.fertilise(13, Y, 10); const cb = crop(15, 10, 'carrot', 1); const cc = crop(17, 10, 'corn', 1); F.fertilise(17, Y, 10);
    const ra = ripen(ca), rb = ripen(cb), rc = ripen(cc);
    Math.random = rnd0;
    detail.chance = [ra, !!ca.giant, rb, !!cb.giant, rc, !!cc.giant].join(',');
    checks.chance = ra && rb && rc && ca.giant === true && !cb.giant && !cc.giant && CROPS.carrot.giant === true && !CROPS.corn.giant;
    checks.giantDraw = !!ca.m && ca.m.scale.x > 1.5 && ca.m.scale.x === T.giantScale;
    { /* the giant stands up out of the soil (fix round 1): about two thirds of the orange root is above the soil top (the group's origin) */
      let lo = Infinity, hi = -Infinity;
      ca.m.children.forEach(mesh => { const pos = mesh.geometry.attributes.position, col = mesh.material.color; if (!col || col.getHexString() !== 'ff882a') return;   /* farm.js orange: the root */
        for (let i = 0; i < pos.count; i++){ const y = pos.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); } });
      detail.giantDraw = [lo.toFixed(3), hi.toFixed(3)].join(',');
      checks.giantDraw = checks.giantDraw && hi > 0 && hi / (hi - lo) >= .6; }

    // zones: 1 player -> 1-2 zones each zoneMin..zoneMax; 2/3/4 players -> total coopWidth; 9 players -> .75; inside the track, never overlapping
    let zok = true, zbad = '';
    const sane = z => z.every(([a, b]) => a >= 0 && b <= 1 && b > a) && z.every((s, i) => !i || s[0] >= z[i - 1][1]);
    for (let i = 0; i < 300; i++){ const z = H.pullZones(Math.random, 1); if (!(z.length >= 1 && z.length <= 2 && sane(z) && z.every(([a, b]) => b - a >= .1 - 1e-9 && b - a <= .25 + 1e-9))){ zok = false; zbad = JSON.stringify(z); break; } }
    const tot = n => { let ok = true; for (let i = 0; i < 100; i++){ const z = H.pullZones(Math.random, n), s = z.reduce((a, [b, c]) => a + c - b, 0); if (!sane(z) || Math.abs(s - (T.bar.coopWidth[Math.min(n, 4) - 1])) > .001) ok = false; } return ok; };
    detail.zones = [zok, zbad, tot(2), tot(3), tot(4), tot(9)].join(',');
    checks.zones = zok && tot(2) && tot(3) && tot(4) && tot(9) && Math.abs(H.pullZones(() => .5, 9).reduce((a, [b, c]) => a + c - b, 0) - .75) < .001;

    // the main button at a giant opens the pull bar (no reap); the main button then presses the bar
    stand(12, 10); hold(null); aim(ca); P.action = null; await wait(120);
    const kind = H.harvestAction(P).kind, face = document.getElementById('bMine').dataset.kind;
    g.input.fire('mainDown'); g.input.fire('mainUp');
    const opened = await until(barOn, 1500), s1 = sess();
    const barArt = (() => { const el = document.getElementById('pullBar'); if (!el) return false; const css = getComputedStyle(el.querySelector('.pbBar')).backgroundImage;
      return /harvest\/bar\.png/.test(css) && !!el.querySelector('img.pbMarker[src*="marker-carrot"]') && !!el.querySelector('.pbCancel img[src*="cancel.png"]') && [...el.querySelectorAll('.pbZone')].every(z => /zone\.png/.test(getComputedStyle(z).borderImageSource + getComputedStyle(z).backgroundImage)); })();
    detail.open = [kind, face, opened, !!s1, s1 && [...s1.players].join('|'), barArt].join(',');
    checks.open = kind === 'giant' && face === 'hand' && opened && !!s1 && s1.players.has(g.net.id) && F.at(13, Y, 10) === ca && barArt;
    // the bar sits lower-middle and never covers the main button
    { const bar = document.querySelector('#pullBar .pbBar').getBoundingClientRect(), m = document.getElementById('bMine').getBoundingClientRect(), cx = (bar.left + bar.right) / 2;
      const over = !(bar.right <= m.left || bar.left >= m.right || bar.bottom <= m.top || bar.top >= m.bottom);
      detail.layout = [bar.left | 0, bar.top | 0, bar.right | 0, bar.bottom | 0, m.left | 0, m.top | 0].join(',');
      checks.layout = !over && bar.top > innerHeight * .45 && Math.abs(cx - innerWidth / 2) < innerWidth * .2;
      const cb = document.querySelector('#pullBar .pbCancel'); detail.layout += ' cancel ' + cb.offsetWidth + 'x' + cb.offsetHeight;   /* layout size: the bar's open scale-in animation is not the button's size */
      const hitsBtn = [...document.querySelectorAll('#act .btn')].map(e => e.getBoundingClientRect()).filter(r => r.width).some(r => [document.querySelector('#pullBar .pbRow').getBoundingClientRect()].some(q => q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom));
      detail.layout += hitsBtn ? ' HITS an action button' : '';
      checks.layout = checks.layout && cb.offsetWidth >= 44 && cb.offsetHeight >= 44 && !hitsBtn; }   /* never on top of the jump / main / bag buttons */   /* kid-safe tap size */

    // miss: stamina -8, the crop stays, the bar stays; a boing
    const restM = TUNING.stamina.restIdle; TUNING.stamina.restIdle = 0;   /* no resting back up while the cost is measured */
    s1.zones = []; g.pulls.share(s1); P.sp = 50; played.length = 0;
    await wait(200); g.input.fire('mainDown'); g.input.fire('mainUp'); await wait(150);
    detail.miss = [P.sp, !!F.at(13, Y, 10)?.giant, barOn(), played.filter(n => n === 'oomph').length, played.includes('boing')].join(',');
    checks.miss = Math.abs(P.sp - 42) < .6 && F.at(13, Y, 10) === ca && ca.giant && barOn() && played.includes('oomph') && played.includes('boing');
    TUNING.stamina.restIdle = restM;

    // kidSafe: at 0 stamina you can still press (and it stays at 0); two taps within 150 ms count as one
    const rest0 = TUNING.stamina.restIdle; TUNING.stamina.restIdle = 0;   /* no resting back up while this is measured */
    P.sp = 0; played.length = 0; await wait(200);
    g.pullBar.press(); await wait(60); g.pullBar.press(); await wait(250);
    const oomphs = played.filter(n => n === 'oomph').length;
    detail.kidSafe = [P.sp, oomphs, barOn()].join(',');
    TUNING.stamina.restIdle = rest0;
    const zeroOk = P.sp === 0 && oomphs === 1 && barOn();
    // the cancel button closes the bar
    document.querySelector('#pullBar .pbCancel').click(); await wait(100);
    const cancelOk = !barOn() && !Object.keys(g.pulls.sessions).length && F.at(13, Y, 10) === ca;
    // walking 3 cells away closes it
    P.sp = 50; aim(ca); P.action = null; g.pulls.request(13, Y, 10); await until(barOn, 1000);
    const c3 = W.center(13 - 4, Y + 1, 10); flat(9, 10, BLOCK.soil); P.body.x = c3.x; P.body.z = c3.z; await wait(300);
    const walkOk = !barOn() && !Object.keys(g.pulls.sessions).length;
    detail.kidSafe += ' | ' + [zeroOk, cancelOk, walkOk].join(',');
    checks.kidSafe = zeroOk && cancelOk && walkOk;

    // hit: 5 carrots fly into the starter's bag, the crop is gone, the gold card comes up (starter's device)
    stand(12, 10); P.sp = 50; aim(ca); P.action = null; hold(null);
    const carrots0 = count('carrot'), spawned = []; const sp0 = g.drops.spawn.bind(g.drops); g.drops.spawn = (id, x, y, z, o = {}) => { spawned.push([id, o.n, o.to]); return sp0(id, x, y, z, o); };
    g.pulls.request(13, Y, 10); await until(barOn, 1000); const s2 = sess(); s2.zones = [[0, 1]]; g.pulls.share(s2); played.length = 0;
    await wait(200); g.pullBar.press();
    const gone = await until(() => !F.at(13, Y, 10), 1500); const closed = await until(() => !barOn(), 1000);
    const bagged = await until(() => count('carrot') >= carrots0 + 5, 6000);
    g.drops.spawn = sp0;
    const giantCard = g.cardPopup.pending.has('crop_carrot_giant') || cards.has('crop_carrot_giant');
    detail.hit = [gone, closed, bagged, count('carrot') - carrots0, JSON.stringify(spawned), played.includes('giantpop'), giantCard, F.fert.get(F.key(13, Y, 10)) || 0].join(',');
    checks.hit = gone && closed && bagged && spawned.length === 1 && spawned[0][0] === 'carrot' && spawned[0][1] === 5 && spawned[0][2] === g.net.id && played.includes('giantpop') && giantCard && !F.fert.get(F.key(13, Y, 10));
    // the gold card: its EN fertiliser slot word fits
    if (await until(() => document.getElementById('cardPop')?.classList.contains('on'), 5000)){ await wait(200);
      const { i18n } = await import('./engine/core/i18n.js'); i18n.set('en'); await wait(100);
      const slots = [...document.querySelectorAll('#cardPop .cpSlot')].map(e => [e.textContent, e.scrollWidth <= 28 && e.scrollHeight <= 25]);
      detail.goldCard = JSON.stringify(slots) + ' ' + document.querySelector('#cardPop').classList.contains('gold');
      checks.goldCard = document.querySelector('#cardPop').classList.contains('gold') && slots[1][0] === 'Fert.' && slots.every(s => s[1]);
      i18n.set('th'); const b = document.querySelector('#cardPop .cpGo'); await until(() => !b.disabled, 3000); b.click(); await wait(200);
    } else checks.goldCard = false;

    // digProtected: a charged shovel area dig next to the giant leaves it and its soil
    const gd = crop(23, 10, 'carrot'); gd.giant = true; F.draw(gd);
    flat(21, 10, BLOCK.soil); flat(22, 10, BLOCK.soil); stand(20, 10); hold('shovel_diamond'); P.face = Math.PI / 2;
    P.mineKey = ''; P.mineT = 0; P.digStrike({ target: { x: 21, y: Y, z: 10, n: [0, 1, 0], b: W.get(21, Y, 10) }, level: 3, face: Math.PI / 2 });
    P.mineKey = ''; P.mineT = 0; P.digStrike({ target: { x: 22, y: Y, z: 10, n: [0, 1, 0], b: W.get(22, Y, 10) }, level: 3, face: Math.PI / 2 });
    detail.digProtected = [F.at(23, Y, 10) === gd, W.get(23, Y, 10) === BLOCK.farmland].join(',');
    checks.digProtected = F.at(23, Y, 10) === gd && gd.giant && W.get(23, Y, 10) === BLOCK.farmland;

    // saveGiant: save/load keeps giant and fert; a regrowing tomato keeps its 7th field
    const tm = crop(25, 10, 'tomato', 2); F.set(25, Y, 10, 'tomato', 2, true); F.fertilise(25, Y, 10);
    const saved = JSON.parse(JSON.stringify(F.save()));
    const rowG = saved.crops.find(r => r[0] === 23 && r[2] === 10), rowT = saved.crops.find(r => r[0] === 25 && r[2] === 10);
    for (const c of [...F.crops.values()]) F.remove(c); F.fert.clear?.(); F.load(saved);
    const g2 = F.at(23, Y, 10), t2 = F.at(25, Y, 10);
    detail.saveGiant = [JSON.stringify(rowG), JSON.stringify(rowT), !!g2?.giant, t2?.regrowing, F.fert.get(F.key(25, Y, 10)), !!F.flecks.get(F.key(25, Y, 10))?.parent].join(' ');
    checks.saveGiant = !!g2?.giant && g2.m.scale.x === T.giantScale && t2?.regrowing === true && rowT[6] === 1 && F.fert.get(F.key(25, Y, 10)) === 1 && !!F.flecks.get(F.key(25, Y, 10))?.parent && !F.at(13, Y, 10);

    // net: the farm message carries gi (giant) and fr (fertiliser); a guest applies them; a bad pull id is ignored
    const sent = [], tx0 = g.net.tx; g.net.tx = { send: m => sent.push(m) };
    F.share(23, Y, 10, 'crop', g2); F.share(25, Y, 10, 'fert');
    const mg = sent.find(m => m.w === 'crop'), mf = sent.find(m => m.w === 'fert');
    const host0 = g.net.host, shared0 = g.net.shared, hid0 = g.net.hostId; g.net.host = false; g.net.shared = true; g.net.hostId = 'HOST';
    flat(27, 10); flat(28, 10);
    g.net.recv({ k: 'farm', f: 'HOST', x: 27, y: Y, z: 10, w: 'crop', ty: 'carrot', st: 3, gi: 1 });
    g.net.recv({ k: 'farm', f: 'HOST', x: 28, y: Y, z: 10, w: 'fert', fr: 1 });
    const gotG = !!F.at(27, Y, 10)?.giant, gotF = F.fert.get(F.key(28, Y, 10)) === 1;
    g.net.host = true; g.net.shared = false; let threw = false;
    try { for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']){ g.net.recv({ k: 'pullHit', f: 'peerX', id, at: .3 }); g.net.recv({ k: 'pullLeave', f: 'peerX', id }); }
      g.net.recv({ k: 'pullOpen', f: 'peerX', x: 'a', y: {}, z: 1 }); g.net.recv({ k: 'fert', f: 'peerX', x: 1e9, y: -1, z: 'q' }); } catch (e){ threw = String(e); }
    g.net.tx = tx0; g.net.host = host0; g.net.shared = shared0; g.net.hostId = hid0;
    detail.net = [JSON.stringify(mg), JSON.stringify(mf), gotG, gotF, threw].join(' ');
    checks.net = mg?.gi === 1 && mf?.fr === 1 && gotG && gotF && threw === false && !Object.keys(g.pulls.sessions).length;

    W.lock = lock; hold(null);
    return { checks, detail };
  });
  console.log(results.detail);
  console.log(results.checks);
  for (const [k, v] of Object.entries(results.checks)) assert.equal(v, true, k);
  console.log('Harvest giant passed');
} finally { await browser.close(); }
