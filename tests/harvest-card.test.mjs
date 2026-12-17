// Crop harvest Task 2: the first find of a crop lifts it overhead (0.8 s, the 'find' cue), then the teaching card popup
// ("ได้การ์ดใหม่!" / "New card!") with the part we eat, real days, vitamin and the fact; "เก็บเข้าสมุด" owns the card on this device.
// Start with `PORT=8815 HOST=127.0.0.1 node serve.mjs`, then run URL='http://127.0.0.1:8815/game.html?debug&fresh&skin=c' node tests/harvest-card.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://127.0.0.1:8815/game.html?debug&fresh&skin=c';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390 });
  // Only the first visit may clear fc-save2-home. Later visits load the prepared save.
  const resume = new URL(url);
  resume.searchParams.delete('fresh');
  const open = async (target = resume.href) => {
    await page.goto(target, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__g?.player?.model && window.__g?.roomTime > 0, { timeout: 90000 });
  };
  await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('cardTestBooted')){ sessionStorage.setItem('cardTestBooted', '1'); localStorage.removeItem('fc-cards'); localStorage.removeItem('fc-save2-home'); } });
  await open(url);
  const results = await page.evaluate(async () => {
    const { CROPS } = await import('./engine/world/farm.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    const { TUNING } = await import('./engine/data/tuning.js');
    const { cards } = await import('./engine/data/cards.js');
    const { i18n } = await import('./engine/core/i18n.js');
    const g = window.__g, P = g.player, F = g.farm, I = g.inv, W = g.world, wait = ms => new Promise(r => setTimeout(r, ms));
    const checks = {}, detail = {};
    i18n.set('th');
    checks.data = CROPS.carrot.part === 'root' && CROPS.tomato.part === 'fruit' && CROPS.corn.part === 'seed' && CROPS.waterspinach.part === 'leafstem'
      && CROPS.carrot.vitamin === 'A' && CROPS.tomato.vitamin === 'C' && CROPS.corn.vitamin === 'B1' && CROPS.waterspinach.vitamin === 'A' && TUNING.harvest.liftSec === .8;
    if (!g.cardPopup || !g.discover) return { checks, detail };   // nothing built yet (RED)

    const played = []; const play0 = g.sound.play.bind(g.sound); g.sound.play = (n, ...a) => { played.push(n); return play0(n, ...a); };
    P.aim = () => {}; const lock = W.lock; W.lock = null;
    const Y = W.H - 2;
    const flat = (x, z, b = BLOCK.farmland) => { W.set(x, Y, z, b); for (let y = Y + 1; y < Y + 5; y++) W.set(x, y, z, 0); };
    const crop = (x, z, type, stage = 3) => { flat(x, z); const old = F.at(x, Y, z); if (old) F.remove(old); F.plant(x, Y, z, type, stage); return F.at(x, Y, z); };
    const stand = (x, z, face = Math.PI / 2) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!F.at(x + dx, Y, z + dz)) flat(x + dx, z + dz, BLOCK.soil);
      const c = W.center(x, Y + 1, z); P.body.x = c.x; P.body.y = c.y - .5; P.body.z = c.z; P.body.vx = P.body.vz = P.body.vy = 0; P.face = face; };
    const hold = id => { I.slots[0] = id ? { id, n: 1 } : null; I.select(0); };
    const pop = () => document.getElementById('cardPop');
    const popOpen = () => !!pop()?.classList.contains('on');
    const until = async (f, ms = 4000) => { const t0 = performance.now(); while (performance.now() - t0 < ms){ if (f()) return true; await wait(40); } return false; };
    const press = async () => { const b = pop()?.querySelector('.cpGo'); await until(() => b && !b.disabled, 3000); b && b.click(); };   /* the button opens after a short gate (game clock) */

    // firstLift: the first carrot pulled by hand -> 'lift' for liftSec with a crop copy over the head and the 'find' cue
    stand(10, 10); const c1 = crop(11, 10, 'carrot'); hold(null); P.target = { x: c1.x, y: c1.y, z: c1.z, n: [0, 1, 0] };
    await wait(200); P.action = null; P.use();
    const lifted = await until(() => P.action?.type === 'lift', 2500);
    const A = P.action, lm = A?.liftMesh;
    const hiddenEarly = !!lm && (!lm.visible || lm.scale.x < .05);   /* the plant pops in at the hold (.25 s), not before */
    await until(() => P.action !== A || A.t > .4, 2000);
    const clipName = P.model.userData.kay?.cur?.getClip().name;
    const head = P.model.userData.bones?.head?.b; const hy = head ? head.getWorldPosition(new (await import('three')).Vector3()).y : P.body.y + 1.2;
    const my = lm ? lm.getWorldPosition(new (await import('three')).Vector3()).y : -1;
    detail.firstLift = [lifted, A?.type, A?.dur, A?.crop, !!lm?.parent, lm?.visible, my.toFixed(2), hy.toFixed(2), played.includes('find'), !!g.anim.held && Object.values(g.anim.held).some(m => m.visible)].join(',');
    const ry = P.root.getWorldPosition(new (await import('three')).Vector3()).y;
    detail.liftKeyed = [hiddenEarly, clipName, lm?.scale.x.toFixed(2), (my - ry).toFixed(2)].join(',');
    checks.firstLift = lifted && A.dur === TUNING.harvest.liftSec && A.crop === 'carrot' && !!lm?.parent && lm.visible && my > hy + .2 && played.includes('find') && !popOpen();
    checks.liftKeyed = hiddenEarly && clipName === 'FC_Lift' && lm.scale.x > 1.4 && lm.scale.x < 1.9 && my - ry > 1.2;   /* keyed hop, big plant over the head (Task 2b) */
    checks.toolHidden = !Object.values(g.anim.held).some(m => m.visible);

    // popup: after the lift, the card with TH name, part, 75 days, vitamin A and the fact
    const opened = await until(popOpen, 2500);
    checks.liftGone = !lm.parent || !lm.visible;
    const txt = pop()?.innerText || '';
    detail.popup = txt.replace(/\s+/g, ' ').slice(0, 300);
    checks.popup = opened && txt.includes('แครอท') && txt.includes('ราก') && txt.includes('75 วัน') && txt.includes('วิต A') && txt.includes(CROPS.carrot.fact.th) && txt.includes('ได้การ์ดใหม่!') && txt.includes('เก็บเข้าสมุด');
    checks.cardArt = pop().querySelector('.cpArt')?.getAttribute('src') === 'img/cards/card-carrot.png';
    const head2 = pop().querySelector('.cpHead'), btn = pop().querySelector('.cpGo'), fact = pop().querySelector('.cpFact');
    checks.kit = /name-plate\.svg/.test(getComputedStyle(head2).borderImageSource) && /btn-primary\.svg/.test(getComputedStyle(btn).borderImageSource) && /panel-v2\.svg/.test(getComputedStyle(fact).borderImageSource);

    // input is captured while open: no swing, no walk underneath
    P.action = null; g.input.fire('use'); g.input.fire('mineDown'); g.input.fire('mainDown'); await wait(120); g.input.fire('mineUp');
    checks.captured = g.held() && !P.action && !P.mining;
    // keys under the card: C (craft), E (bag), X (sit), V (view) do nothing while it is up
    for (const code of ['KeyC', 'KeyE', 'KeyX', 'KeyV']){ dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); }
    await wait(150);
    detail.keys = [document.getElementById('craftP').classList.contains('on'), document.getElementById('bagP').classList.contains('on'), !!P.sitting, !!P.seatSpot].join(',');
    checks.keysUnderCard = detail.keys === 'false,false,false,false' && popOpen();
    // E next to an islander must not start a talk under the card (npc.js)
    { const N = g.npcs, n0 = N.list[0], near0 = N.near; let talked = 0; const t0 = N.talk; N.talk = () => { talked++; }; N.near = n0 || { id: 'fake' };
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); await wait(60);
      N.talk = t0; N.near = near0; checks.noTalkUnderCard = talked === 0 && popOpen(); }

    // owned: the button puts it in the book; the second carrot gives no lift and no popup
    await press(); await until(() => !popOpen(), 1500);
    checks.owned = cards.has('crop_carrot') && !popOpen();
    played.length = 0; const c2 = crop(11, 10, 'carrot'); P.target = { x: c2.x, y: c2.y, z: c2.z, n: [0, 1, 0] }; P.action = null; P.use();
    await wait(1500);
    checks.secondQuiet = !F.at(11, Y, 10) && !popOpen() && !played.includes('find') && P.action?.type !== 'lift';

    // en words on the card
    i18n.set('en'); localStorage.removeItem('fc-cards'); g.discover('tomato'); await until(popOpen, 3000);
    const en = pop().innerText; detail.en = en.replace(/\s+/g, ' ').slice(0, 200);
    checks.english = en.includes('Tomato') && en.includes('Fruit') && en.includes('75 days') && en.includes('Vit C') && en.includes('New card!') && en.includes('Put in the book') && en.includes(CROPS.tomato.fact.en);
    checks.tomatoArt = pop().querySelector('.cpArt').getAttribute('src') === 'img/cards/card-tomato.png';
    await press(); await until(() => !popOpen(), 1500); i18n.set('th');

    // queue: a row cut finds corn first, a carrot right after -> two lift+card sequences in order
    localStorage.removeItem('fc-cards'); const seq = [];
    const watch = setInterval(() => { const a = P.action; const s = a?.type === 'lift' ? 'lift:' + a.crop : popOpen() ? 'card:' + g.cardPopup.cur?.id : null; if (s && seq[seq.length - 1] !== s) seq.push(s); }, 30);
    const corn = [crop(11, 12, 'corn'), crop(12, 12, 'corn'), crop(13, 12, 'corn')], c3 = crop(11, 14, 'carrot');
    g.reap({ kind: 'sickle', cells: corn.map(c => [c.x, c.y, c.z]), by: g.net.id }); P.harvest(c3);
    for (let k = 0; k < 2; k++){ await until(popOpen, 3500); await press(); await until(() => !popOpen(), 1500); }
    clearInterval(watch); detail.queue = seq.join(' ');
    checks.queue = seq.join(' ') === 'lift:corn card:corn lift:carrot card:carrot' && cards.has('crop_corn') && cards.has('crop_carrot');

    // cardQueuesBehindPanel: with the craft panel open the card (and its lift) waits
    localStorage.removeItem('fc-cards'); g.hud.craft(true); await wait(100); g.discover('waterspinach'); await wait(1500);
    const waited = !popOpen() && P.action?.type !== 'lift';
    g.hud.craft(false); const after = await until(popOpen, 3500);
    detail.panel = [waited, after].join(',');
    checks.cardQueuesBehindPanel = waited && after && pop().querySelector('.cpArt').getAttribute('src') === 'img/cards/card-waterspinach.png';
    await press(); await until(() => !popOpen(), 1500);

    // giantGold: the giant gets the gold card; owning it also owns the ordinary card
    localStorage.removeItem('fc-cards'); g.discover('carrot', { giant: true }); await until(popOpen, 3500);
    checks.giantGold = pop().querySelector('.cpArt').getAttribute('src') === 'img/cards/card-carrot-giant.png' && pop().classList.contains('gold');
    await press(); await until(() => !popOpen(), 1500);
    checks.giantOwnsBoth = cards.has('crop_carrot_giant') && cards.has('crop_carrot');
    g.discover('carrot'); g.discover('carrot', { giant: true }); await wait(1200); checks.dedupOwned = !popOpen() && P.action?.type !== 'lift';

    // guest: the host's farm answer for a cell this guest asked to reap is the moment of discovery on the guest's device
    localStorage.removeItem('fc-cards'); const k = '20,' + Y + ',20'; P.reapAsk.set(k, performance.now()); P.reapHeard(20, Y, 20, 'tomato');
    checks.guestDiscovers = g.cardPopup.pending.has('crop_tomato'); await until(popOpen, 3500); await press(); await until(() => !popOpen(), 1500);

    // a friend's lift: the 'st' state carries the crop id, so their copy of him shows the same big plant over his head
    { const N = g.net, tx0 = N.tx, host0 = N.host; N.tx = { send(){} }; N.host = true;
      const b = P.body; N.recv({ k: 'st', f: 'peerL', x: b.x + 2, y: b.y, z: b.z, fa: 0, sp: 0, g: 1, vy: 0, a: 'lift', at: .1, lc: 'corn', lg: 0, h: 'hand', av: '', nm: 'L' });
      const R = N.remotes.get('peerL'); for (let i = 0; i < 12; i++) R.update(1 / 30, i / 30);
      const L = R.lift; detail.remoteLift = [!!L?.mesh.parent, L?.id, L?.mesh.scale.x.toFixed(2), L ? (L.mesh.position.y - R.root.position.y).toFixed(2) : '-'].join(',');
      checks.remoteLift = !!L?.mesh.parent && L.id === 'corn' && L.mesh.scale.x > 1.2 && L.mesh.position.y - R.root.position.y > 1;
      R.s.a = null; R.update(1 / 30, 1); checks.remoteLift &&= !L?.mesh.parent;
      R.remove(); N.remotes.delete('peerL');
      /* a hostile lift crop id ("constructor", "__proto__", "toString"): no plant, nothing thrown */
      let threw = null; const bad = [];
      for (const lc of ['constructor', '__proto__', 'toString']){ try { N.recv({ k: 'st', f: 'peerX', x: b.x + 2, y: b.y, z: b.z, fa: 0, sp: 0, g: 1, vy: 0, a: 'lift', at: .3, lc, lg: 0, h: 'hand', av: '', nm: 'X' });
        const X = N.remotes.get('peerX'); for (let i = 0; i < 5; i++) X.update(1 / 30, i / 30); bad.push(X.s.lc, !!X.lift); } catch (e) { threw = String(e); } }
      N.remotes.get('peerX')?.remove(); N.remotes.delete('peerX');
      detail.badLift = [threw, ...bad].join(','); checks.badLiftIgnored = !threw && bad.every(v => v === null || v === false); N.tx = tx0; N.host = host0; }

    // legacy: prepare a save whose learnedCrops says tomato, then reload (the second phase checks it)
    localStorage.removeItem('fc-cards'); g.save(); const saved = JSON.parse(localStorage.getItem('fc-save2-home')); saved.learnedCrops = ['tomato']; delete saved.cardsMigrated; localStorage.setItem('fc-save2-home', JSON.stringify(saved)); g.save = () => {};
    W.lock = lock;
    return { checks, detail };
  });
  console.log(results.detail);
  for (const [name, passed] of Object.entries(results.checks)) assert.ok(passed, name);
  await open(); await new Promise(r => setTimeout(r, 1500));
  const legacy = await page.evaluate(async () => { const { cards } = await import('./engine/data/cards.js'); return { owned: cards.has('crop_tomato'), pop: !!document.getElementById('cardPop')?.classList.contains('on'), lift: window.__g.player.action?.type === 'lift' }; });
  console.log('legacy', legacy);
  assert.ok(legacy.owned && !legacy.pop && !legacy.lift, 'legacyQuiet');
  // reload during a first find: harvest a carrot, save, reload before pressing the button -> the card is not owned quietly, the next carrot pops it
  const harvestCarrot = async () => page.evaluate(async () => { const { BLOCK } = await import('./engine/world/voxel.js'); const g = window.__g, W = g.world, F = g.farm, Y = W.H - 2;
    const lock = W.lock; W.lock = null; W.set(30, Y, 30, BLOCK.farmland); for (let y = Y + 1; y < Y + 5; y++) W.set(30, y, 30, 0); const old = F.at(30, Y, 30); if (old) F.remove(old);
    F.plant(30, Y, 30, 'carrot', 3); g.player.harvest(F.at(30, Y, 30)); W.lock = lock; });
  await page.evaluate(() => localStorage.removeItem('fc-cards')); await harvestCarrot();
  await page.evaluate(() => window.__g.save());
  await open(); await new Promise(r => setTimeout(r, 2500));
  const reload1 = await page.evaluate(async () => { const { cards } = await import('./engine/data/cards.js'); return { owned: cards.has('crop_carrot'), learned: window.__g.learnedCrops.has('carrot'), migrated: JSON.parse(localStorage.getItem('fc-save2-home')).cardsMigrated }; });
  await harvestCarrot();
  const popped = await page.waitForFunction(() => document.getElementById('cardPop')?.classList.contains('on') && document.querySelector('#cardPop .cpArt').getAttribute('src') === 'img/cards/card-carrot.png', { timeout: 8000 }).then(() => true, () => false);
  console.log('reload', reload1, 'popped', popped);
  assert.ok(!reload1.owned && reload1.learned && reload1.migrated === true && popped, 'reloadKeepsFind');
  console.log('Harvest card passed');
} finally { await browser.close(); }
