// Crop harvest Task 0: one resolver for the main button, host-resolved reaping, drops addressed to the harvester.
// Start with `PORT=8791 node serve.mjs`, then run URL='http://localhost:8791/game.html?debug&fresh&skin=c' node tests/harvest-core.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
  await page.waitForFunction(() => window.__g?.player?.model || window.__g?.roomTime > 0);
  const results = await page.evaluate(async () => {
    const THREE = await import('three');
    const { ITEMS } = await import('./engine/items/items.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    let harvestAction = null;
    try { ({ harvestAction } = await import('./engine/world/harvest.js')); } catch (e) {}
    const g = window.__g, P = g.player, F = g.farm, I = g.inv, W = g.world;
    // Swing contact and pull timers run on the capped game clock; on a slow frame it advances far less than wall time.
    const wait = async ms => {
      const end = g.roomTime + ms / 1000, deadline = performance.now() + 15000;
      while (g.roomTime < end){
        if (performance.now() > deadline) throw new Error('Game clock stalled during harvest');
        await new Promise(requestAnimationFrame);
      }
    };
    { const { cards } = await import('./engine/data/cards.js'); for (const id of ['carrot', 'corn', 'tomato', 'waterspinach']) for (const k of ['', '_giant']) cards.own('crop_' + id + k); }   /* cards already owned: no first-find lift or card interrupts these harvest checks (harvest-card covers that) */
    const checks = {};
    if (typeof harvestAction !== 'function') return { harvestModule: false };
    ITEMS.__testSickle = { icon: 'axe', tool: 'sickle', stack: 1 };   // test fixture: Task 1 adds the real sickles
    P.aim = () => {};   // keep the hand-set target
    const lock = W.lock; W.lock = null;   // the test cells sit wherever; no locked ground
    const flat = (x, z) => { W.set(x, 2, z, BLOCK.farmland); for (let y = 3; y < 7; y++) W.set(x, y, z, 0); };
    const ripe = (x, z, type) => { flat(x, z); const old = F.at(x, 2, z); if (old) F.remove(old); F.plant(x, 2, z, type, 3); return F.at(x, 2, z); };
    const stand = (x, z) => { const c = W.center(x, 3, z); P.body.x = c.x; P.body.y = c.y - .5; P.body.z = c.z; P.body.vx = P.body.vz = 0; };
    const hold = id => { I.slots[0] = id ? { id, n: 1 } : null; I.select(0); };
    const aimAt = c => { P.target = { x: c.x, y: c.y, z: c.z, n: [0, 1, 0] }; };
    const newDrops = before => g.drops.list.slice(before).map(d => d.id);

    // resolver
    const carrot = ripe(14, 20, 'carrot'), corn = ripe(16, 20, 'corn'), giant = ripe(18, 20, 'carrot'); giant.giant = true;
    stand(16, 18);
    hold(null); aimAt(carrot); const kHand = harvestAction(P).kind;
    hold('__testSickle'); aimAt(corn); const kSickle = harvestAction(P), cellsOk = JSON.stringify(kSickle.cells) === JSON.stringify([[16, 2, 20]]);
    hold(null); aimAt(corn); const kNeed = harvestAction(P).kind;
    aimAt(giant); const kGiant = harvestAction(P).kind;
    P.target = null; const kNone = harvestAction(P).kind;
    checks.resolver = kHand === 'hand' && kSickle.kind === 'sickle' && cellsOk && kNeed === 'need_sickle' && kGiant === 'giant' && kNone === null;
    checks.resolverDetail = [kHand, kSickle.kind, cellsOk, kNeed, kGiant, kNone].join(',');
    checks.noShakeWithoutTrees = /* Task 4 added the apple trees: away from a fruit trunk it is never a shake */ ['hand', 'sickle', 'need_sickle', 'giant', null].includes(harvestAction(P).kind);

    // all paths: a pickaxe on ripe corn never harvests it (dig, use, charged area dig)
    hold('pickaxe'); aimAt(corn); P.action = null;
    let before = g.drops.list.length;
    P.mining = true; P.dig(.1); P.mining = false; P.stopDig();
    const digRefused = newDrops(before).length === 0 && F.at(16, 2, 20) === corn && F.ripe(corn);
    before = g.drops.list.length; P.action = null; P.use();
    const useRefused = newDrops(before).length === 0 && F.at(16, 2, 20) === corn && F.ripe(corn);
    P.action = null;
    const hint = document.getElementById('hint')?.textContent || '';
    // charged level 2 swing at a dirt block facing +x: the next two cells hold a ripe carrot and a ripe corn
    W.set(20, 2, 24, BLOCK.soil); for (let y = 3; y < 7; y++) W.set(20, y, 24, 0);
    const c1 = ripe(21, 24, 'carrot'), c2 = ripe(22, 24, 'corn'), g3 = ripe(23, 23, 'carrot'); g3.giant = true; g3.stage = 1;
    stand(19, 24); P.face = Math.PI / 2;
    before = g.drops.list.length; P.mineKey = ''; P.mineT = 0;
    P.digStrike({ target: { x: 20, y: 2, z: 24, n: [0, 1, 0], b: W.get(20, 2, 24) }, level: 2, face: Math.PI / 2 });
    const areaIds = newDrops(before);
    const areaSafe = F.at(21, 2, 24) === c1 && F.at(22, 2, 24) === c2 && F.ripe(c1) && F.ripe(c2) && !areaIds.includes('carrot') && !areaIds.includes('corn');
    // level 3 reaches (23,2,23): an unripe giant plot is never broken
    before = g.drops.list.length; P.mineKey = ''; P.mineT = 0; W.set(20, 2, 24, BLOCK.soil);
    P.digStrike({ target: { x: 20, y: 2, z: 24, n: [0, 1, 0], b: W.get(20, 2, 24) }, level: 3, face: Math.PI / 2 });
    P.breakBlock({ x: 23, y: 2, z: 23, n: [0, 1, 0] }, { id: 'farmland', solid: true, hard: 1, drop: 'soil' }, true);
    const giantSafe = F.at(23, 2, 23) === g3 && W.get(23, 2, 23) === BLOCK.farmland;
    checks.allPaths = digRefused && useRefused && areaSafe && giantSafe;
    checks.allPathsDetail = [digRefused, useRefused, areaSafe, giantSafe, areaIds.join('|')].join(',');
    checks.needSickleHint = hint.includes(g.t("need_sickle")) && g.t('need_sickle') !== 'need_sickle';
    stand(16, 18);

    // button
    hold(null); aimAt(carrot); await wait(250);
    const bHand = document.getElementById('bMine').dataset.kind, uHand = g.hud.mainUses;
    hold('__testSickle'); aimAt(corn); await wait(250);
    const bSickle = document.getElementById('bMine').dataset.kind, uSickle = g.hud.mainUses;
    hold(null); P.target = null; await wait(250);
    const bEmpty = document.getElementById('bMine').dataset.kind, uEmpty = g.hud.mainUses;
    checks.button = bHand === 'hand' && uHand === true && bSickle === 'sickle' && uSickle === true && bEmpty === 'hand' && uEmpty === false;
    checks.buttonDetail = [bHand, uHand, bSickle, uSickle, bEmpty, uEmpty].join(',');

    // sickle and hand both harvest through game.reap, and the produce is addressed to me
    // Task 1: the produce appears at the swing's contact frame, so wait for it and record every spawn
    const spawned = [], spawn0 = g.drops.spawn.bind(g.drops); g.drops.spawn = (...a) => { const d = spawn0(...a); spawned.push(d); return d; };
    hold('__testSickle'); aimAt(corn); P.action = null; P.use(); await wait(700);
    const cornDrops = spawned.splice(0);
    hold(null); aimAt(carrot); P.action = null; P.use(); const pa = P.action && [P.action.type, P.action.effect, JSON.stringify(P.action.reap)].join('/'); await wait(500);
    const carrotDrops = spawned.splice(0); g.drops.spawn = spawn0;
    checks.reapLocal = cornDrops.some(d => d.id === 'corn') && carrotDrops.some(d => d.id === 'carrot') && [...cornDrops, ...carrotDrops].every(d => d.to === g.net.id) && !F.at(16, 2, 20) && !F.at(14, 2, 20);
    checks.reapLocalDetail = [cornDrops.map(d => d.id + '>' + d.to).join('|'), carrotDrops.map(d => d.id + '>' + d.to).join('|'), !!F.at(16, 2, 20), !!F.at(14, 2, 20), P.action?.type, pa].join(',');
    for (const d of [...cornDrops, ...carrotDrops]) g.drops.remove(d.uid);

    // addressed: a drop for peer B is never taken here and flies to B; a drop for me flies from far away (no magnet limit)
    const sent = [], fakeTx = { send: m => sent.push(m) };
    g.net.tx = fakeTx;
    const pb = new THREE.Vector3(P.body.x + 8, P.body.y, P.body.z);
    g.net.remotes.set('peerB', { pos: pb, update(){}, remove(){} });
    const nCarrot = I.count('carrot');
    const dB = g.drops.spawn('carrot', P.body.x, P.body.y + .3, P.body.z, { n: 1, to: 'peerB', pop: false });
    const dMe = g.drops.spawn('tomato', P.body.x - 9, P.body.y + .3, P.body.z, { n: 1, to: g.net.id, pop: false });
    const dropMsg = sent.find(m => m.k === 'drop' && m.uid === dB.uid);
    const startB = Math.hypot(dB.body.x - pb.x, dB.body.z - pb.z), nTomato = I.count('tomato');
    for (let i = 0; i < 120; i++) g.drops.update(1 / 60, i / 60);
    const endB = Math.hypot(dB.body.x - pb.x, dB.body.z - pb.z);
    checks.addressed = dropMsg?.to === 'peerB' && g.drops.list.includes(dB) && I.count('carrot') === nCarrot && endB < startB - 3 && !g.drops.list.includes(dMe) && I.count('tomato') === nTomato + 1;
    checks.addressedDetail = [dropMsg?.to, g.drops.list.includes(dB), I.count('carrot') - nCarrot, startB.toFixed(2), endB.toFixed(2), g.drops.list.includes(dMe), I.count('tomato') - nTomato].join(',');
    g.drops.remove(dB.uid);

    // raceOnce: the host gets two reap requests for one cell in one tick: one set of drops, addressed to the sender
    const wasHost = g.net.host; g.net.host = true; g.net.shared = false;
    const race = ripe(14, 22, 'corn'); before = g.drops.list.length;
    Object.assign(g.net.remotes.get('peerB'), { pos: W.center(14, 3, 21), s: { h: 'sickle' } });   /* Task 1: the host checks the guest stands in reach holding a sickle */
    const req = { k: 'reap', f: 'peerB', kind: 'sickle', cells: [[14, 2, 22], [14, 2, 22]] };
    g.net.recv({ ...req }); g.net.recv({ ...req });
    const raced = g.drops.list.slice(before);
    checks.raceOnce = raced.filter(d => d.id === 'corn').length === 1 && raced.every(d => d.to === 'peerB') && !F.at(14, 2, 22);
    checks.raceDetail = raced.map(d => d.id + ':' + d.n + '>' + d.to).join('|');
    // a guest's request: sent to the host, no local change
    g.net.host = false; const guestCrop = ripe(15, 22, 'carrot'); sent.length = 0; before = g.drops.list.length;
    hold(null); aimAt(guestCrop); P.action = null; P.use(); await wait(500);
    const reapMsg = sent.find(m => m.k === 'reap');
    checks.guestAsks = reapMsg?.kind === 'hand' && JSON.stringify(reapMsg.cells) === JSON.stringify([[15, 2, 22]]) && F.at(15, 2, 22) === guestCrop && F.ripe(guestCrop) && g.drops.list.length === before;
    for (const d of raced) g.drops.remove(d.uid);
    g.net.remotes.delete('peerB'); g.net.host = wasHost; g.net.tx = null; W.lock = lock; delete ITEMS.__testSickle; hold(null);
    return checks;
  });
  console.log(results);
  for (const [name, passed] of Object.entries(results)) if (!/Detail$/.test(name)) assert.ok(passed, name);
  console.log('Harvest core passed');
} finally {
  await browser.close();
}
