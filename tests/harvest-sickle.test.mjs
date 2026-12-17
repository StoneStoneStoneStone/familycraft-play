// Crop harvest Task 1: the sickle line (7 tiers) cuts a row of corn / water spinach, the hand pull for carrot and tomato,
// the free sickle for every save, admin-safe recipes, guest rows resolved on the host.
// Start with `PORT=8798 node serve.mjs`, then run URL='http://localhost:8798/game.html?debug&fresh&skin=c' node tests/harvest-sickle.test.mjs
import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const url = process.env.URL || 'http://localhost:8787/game.html?debug&fresh&skin=c';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  // Only the first visit may clear fc-save2-home. Later visits load the prepared save.
  const resume = new URL(url);
  resume.searchParams.delete('fresh');
  // A resumed save never reaches networkidle0 on main either (no request stays open), so later visits wait for load + the game clock.
  const open = async (target = resume.href) => {
    await page.goto(target, { waitUntil: target === url ? 'networkidle0' : 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__g?.player?.model || window.__g?.roomTime > 0);
  };
  await open(url);
  const results = await page.evaluate(async () => {
    const THREE = await import('three');
    const items = await import('./engine/items/items.js'), { ITEMS, RECIPES, TOOL_TIERS } = items;
    const { CROPS } = await import('./engine/world/farm.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    const tuning = await import('./engine/data/tuning.js'), { TUNING } = tuning;
    const { heldMesh } = await import('./engine/entity/character.js');
    const g = window.__g, P = g.player, F = g.farm, I = g.inv, W = g.world;
    // Swing contact, movement and drop timers use the capped game clock. A slow frame
    // can consume much more wall time than the 50 ms that the game advances.
    const wait = async ms => {
      const end = g.roomTime + ms / 1000, deadline = performance.now() + 15000;
      while (g.roomTime < end){
        if (performance.now() > deadline) throw new Error('Game clock stalled during harvest');
        await new Promise(requestAnimationFrame);
      }
    };
    { const { cards } = await import('./engine/data/cards.js'); for (const id of ['carrot', 'corn', 'tomato', 'waterspinach']) for (const k of ['', '_giant']) cards.own('crop_' + id + k); }   /* cards already owned: no first-find lift or card interrupts these harvest checks (harvest-card covers that) */
    const checks = {}, detail = {};
    const MATS = ['wood', 'stone', 'iron', 'copper', 'silver', 'gold', 'diamond'], ids = MATS.map(m => m === 'wood' ? 'sickle' : 'sickle_' + m);

    checks.groups = CROPS.corn.cut === 'sickle' && CROPS.waterspinach.cut === 'sickle' && CROPS.carrot.cut === 'hand' && CROPS.tomato.cut === 'hand';
    const cells = ids.map(id => typeof items.sickleCells === 'function' ? items.sickleCells(ITEMS[id]) : NaN);
    detail.tiers = cells.join(',');
    checks.tiers = JSON.stringify(cells) === '[1,2,3,4,6,9,15]' && JSON.stringify(TUNING.harvest?.sickleCells) === '[1,2,3,4,6,9,15]'
      && ids.every((id, i) => ITEMS[id]?.tool === 'sickle' && ITEMS[id].line === 'sickle' && ITEMS[id].mat === MATS[i] && ITEMS[id].tier === i && ITEMS[id].dur === Math.round(150 * TOOL_TIERS[MATS[i]][1]) && ITEMS[id].stack === 1);
    const at = RECIPES.findIndex(r => r.out === 'can_diamond');
    const recipesOk = ids.every((id, i) => { const r = RECIPES[at + 1 + i]; return r?.out === id && JSON.stringify(r.need) === JSON.stringify(i ? { planks: 2, [MATS[i]]: 2 } : { planks: 3 }); });
    checks.recipes = recipesOk; detail.recipes = RECIPES.slice(at, at + 9).map(r => r.out).join(',');
    // admin: an old saved recipes list without sickles must not erase them
    const keep = RECIPES.map(r => ({ ...r, need: { ...r.need } }));
    tuning.apply({ recipes: [{ out: 'planks', n: 4, need: { log: 1 } }, { out: 'can', n: 1, need: { planks: 3 } }] });
    checks.recipesSurviveAdmin = ids.every(id => RECIPES.filter(r => r.out === id).length === 1) && RECIPES.some(r => r.out === 'sword_bone');
    RECIPES.splice(0, RECIPES.length, ...keep);
    const { i18n } = await import('./engine/core/i18n.js');
    checks.words = ids.every(id => i18n.t(id, null, 'th') !== id && i18n.t(id, null, 'en') !== id) && i18n.t('sickle_diamond', null, 'th') === 'เคียวเพชร' && i18n.t('sickle', null, 'en') === 'Wood sickle';
    const hm = heldMesh('sickle_iron'); checks.heldMesh = !!hm && hm.children.length > 0 && hm.userData.g > 0 && !!heldMesh('sickle')?.children.length;

    if (!ITEMS.sickle_iron) return { checks, detail };   // no sickles yet: stop here (RED)
    P.aim = () => {};   // keep the hand-set target
    const lock = W.lock; W.lock = null;
    const Y = W.H - 2;   // a test platform above the hills (the island tops out near 20)
    const flat = (x, z, b = BLOCK.farmland) => { W.set(x, Y, z, b); for (let y = Y + 1; y < Y + 5; y++) W.set(x, y, z, 0); };
    const crop = (x, z, type, stage = 3) => { flat(x, z); const old = F.at(x, Y, z); if (old) F.remove(old); F.plant(x, Y, z, type, stage); return F.at(x, Y, z); };
    const stand = (x, z, face = Math.PI / 2) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!F.at(x + dx, Y, z + dz)) flat(x + dx, z + dz, BLOCK.soil);
      const c = W.center(x, Y + 1, z); P.body.x = c.x; P.body.y = c.y - .5; P.body.z = c.z; P.body.vx = P.body.vz = P.body.vy = 0; P.face = face; };
    const clearBag = () => { for (let i = 0; i < I.slots.length; i++) I.slots[i] = null; };
    const hold = id => { I.slots[0] = id ? { id, n: 1, ...(ITEMS[id].dur ? { d: ITEMS[id].dur } : {}) } : null; I.select(0); };
    const aimAt = c => { P.target = { x: c.x, y: c.y, z: c.z, n: [0, 1, 0] }; };
    const press = async (ms = 700) => { await wait(200); P.action = null; P.use(); await wait(ms); };   // settle a few frames on the platform first
    const clearDrops = () => { for (const d of [...g.drops.list]) g.drops.remove(d.uid); };

    // rowCut: 6 ripe corn ahead (+x), iron sickle: the nearest 3 are cut, one wear for the swing
    clearDrops(); clearBag(); hold('sickle_iron');
    const row = [0, 1, 2, 3, 4, 5].map(i => crop(20 + i, 30, 'corn')); stand(19, 30); aimAt(row[0]);
    await press();
    const gone = row.map(c => !F.at(c.x, Y, c.z));
    checks.rowCut = gone.join() === 'true,true,true,false,false,false' && I.slots[0]?.d === ITEMS.sickle_iron.dur - 1;
    detail.rowCut = gone.join() + ' wear ' + (ITEMS.sickle_iron.dur - (I.slots[0]?.d ?? NaN));
    for (const c of row) if (F.at(c.x, Y, c.z)) F.remove(c);

    // rowSkipsOthers: ripe corn, unripe corn, ripe carrot, ripe corn: the diamond sickle cuts the 2 ripe corn
    clearDrops(); hold('sickle_diamond');
    const mix = [crop(20, 32, 'corn'), crop(21, 32, 'corn', 1), crop(22, 32, 'carrot'), crop(23, 32, 'corn')]; stand(19, 32); aimAt(mix[0]);
    await press();
    checks.rowSkipsOthers = !F.at(20, Y, 32) && F.at(21, Y, 32) === mix[1] && F.at(22, Y, 32) === mix[2] && F.ripe(mix[2]) && !F.at(23, Y, 32);
    for (const c of mix) if (F.at(c.x, Y, c.z)) F.remove(c);

    // wildRow: wild corn goes back to stage 1, water spinach to stage 2 regrowing, plain corn is gone
    clearDrops(); hold('sickle_diamond');
    const wildAt = F.wildAt; F.wildAt = (x, z) => (x === 20 && z === 34) || (wildAt ? wildAt(x, z) : false);
    const wr = [crop(20, 34, 'corn'), crop(21, 34, 'waterspinach'), crop(22, 34, 'corn')]; stand(19, 34); aimAt(wr[0]);
    await press();
    const w0 = F.at(20, Y, 34), w1 = F.at(21, Y, 34);
    checks.wildRow = w0?.stage === 1 && w1?.stage === 2 && w1.regrowing === true && !F.at(22, Y, 34);
    detail.wildRow = [w0?.stage, w1?.stage, w1?.regrowing, !!F.at(22, Y, 34)].join(',');
    F.wildAt = wildAt; for (const c of [w0, w1]) if (c) F.remove(c);

    // farRow: diamond on 15 ripe corn: every produce ends in the cutter's bag
    clearDrops(); clearBag(); hold('sickle_diamond');
    const far = []; for (let i = 0; i < 15; i++) far.push(crop(10 + i, 36, 'corn'));
    stand(9, 36); aimAt(far[0]); const c0 = I.count('corn'), s0 = I.count('seeds_corn');
    await press(); await wait(2500);
    const H = TUNING.crops.harvest;
    checks.farRow = far.every(c => !F.at(c.x, Y, c.z)) && I.count('corn') - c0 === 15 * H.produce && I.count('seeds_corn') - s0 === 15 * H.seed;
    detail.farRow = [far.filter(c => !F.at(c.x, Y, c.z)).length, I.count('corn') - c0, I.count('seeds_corn') - s0, g.drops.list.length].join(',');

    // fullBag: with a full bag the produce stays on the ground as plain drops (after the 3 s fallback)
    clearDrops(); hold('sickle_stone'); for (let i = 1; i < I.slots.length; i++) I.slots[i] = { id: 'stone', n: 64 };
    const fb = [crop(20, 38, 'corn'), crop(21, 38, 'corn')]; stand(19, 38); aimAt(fb[0]);
    await press(); await wait(4200);
    const left = g.drops.list.filter(d => d.id === 'corn' || d.id === 'seeds_corn');
    checks.fullBag = fb.every(c => !F.at(c.x, Y, c.z)) && left.length >= 2 && left.every(d => d.to === null) && I.count('corn') === 0;
    detail.fullBag = left.map(d => d.id + ':' + d.n + '>' + d.to).join('|');
    clearDrops(); clearBag();

    // pickMotion: an empty hand on a ripe carrot: action 'pick' of about .3 s, the drops appear at its contact frame
    hold(null); const car = crop(20, 40, 'carrot'); stand(19, 40); aimAt(car);
    let atSpawn = null; const spawn = g.drops.spawn.bind(g.drops);
    g.drops.spawn = (...a) => { const A = P.action; if (!atSpawn) atSpawn = A ? { type: A.type, hit: A.hit, t: A.t, at: A.at } : { none: true }; return spawn(...a); };
    P.action = null; const nDrops = g.drops.list.length; P.use();
    const A0 = P.action, pressDrops = g.drops.list.length - nDrops;
    await wait(700); g.drops.spawn = spawn;
    checks.pickMotion = A0?.type === 'pick' && Math.abs(A0.dur - .3) < .06 && pressDrops === 0 && atSpawn?.type === 'pick' && atSpawn.hit === true && Math.abs(atSpawn.t - atSpawn.at) < 1e-6 && !F.at(20, Y, 40);
    detail.pickMotion = JSON.stringify({ type: A0?.type, dur: A0?.dur, pressDrops, atSpawn });
    // produce landing in the empty hand slot mid-pull must not call the next pull off
    clearDrops(); clearBag(); hold(null); const car2 = crop(20, 41, 'carrot'); stand(19, 41); aimAt(car2); P.action = null; P.use(); I.add('carrot', 1, true);
    await wait(600); checks.pickKeepsGoing = !F.at(20, Y, 41) && I.slots[0]?.id === 'carrot';
    clearDrops(); clearBag();
    // reap is a swing too: FC_Sickle (falls back to FC_Tap until the keyed clip is in)
    hold('sickle'); const rc = crop(20, 42, 'corn'); stand(19, 42); aimAt(rc); P.action = null; P.use();
    checks.reapMotion = P.action?.type === 'reap' && P.action.clip === 'FC_Sickle' && F.at(20, Y, 42) === rc;
    await wait(800);
    checks.reapMotion &&= !F.at(20, Y, 42);
    clearDrops();

    // Task 2c step-in: the reap slides him toward the crop so the blade reaches it (no further than stepMax), turned to the crop
    const HV = TUNING.harvest, Bd = P.body;
    hold('sickle'); const sc = crop(40, 30, 'corn'); stand(39, 30, 0); aimAt(sc); await wait(200); let x0 = Bd.x, z0 = Bd.z; P.action = null; P.use(); await wait(500);
    const stepX = Bd.x - x0; detail.stepIn = [stepX.toFixed(3), (Bd.z - z0).toFixed(3), P.face.toFixed(2), !!F.at(40, Y, 30)].join(',');
    checks.stepIn = stepX > .3 && stepX <= HV.stepMax + .01 && Math.abs(Bd.z - z0) < .02 && Math.abs(P.face - Math.PI / 2) < .1 && !F.at(40, Y, 30);
    // fix round: pushing the stick mid-step calls the step off; letting go never jumps him along the old step
    clearDrops(); const kc = crop(40, 38, 'corn'); stand(39, 38); aimAt(kc); await wait(200); P.action = null; P.use(); g.input.stick.x = 1; await wait(250);
    const relX = Bd.x, relZ = Bd.z, stepGone = !P.action?.step; g.input.stick.x = 0; await wait(400);
    detail.stickCancels = [stepGone, (Bd.x - relX).toFixed(3), (Bd.z - relZ).toFixed(3)].join(',');
    checks.stickCancels = stepGone && Math.hypot(Bd.x - relX, Bd.z - relZ) < .03;
    if (F.at(40, Y, 38)) F.remove(F.at(40, Y, 38));
    // a wall just behind the crop: the step never takes him into the wall
    clearDrops(); const wc = crop(40, 32, 'corn'); W.set(41, Y + 1, 32, BLOCK.stone); W.set(41, Y + 2, 32, BLOCK.stone); stand(39, 32); aimAt(wc); await wait(200); x0 = Bd.x; P.action = null; P.use(); await wait(500);
    const wallFace = W.center(41, Y + 1, 32).x - .5;
    detail.wallBehind = [(Bd.x - x0).toFixed(3), (Bd.x + Bd.r).toFixed(3), wallFace.toFixed(3), Bd.hits(W, Bd.x, Bd.y + .01, Bd.z)].join(',');
    checks.wallBehind = Bd.x + Bd.r <= wallFace + 1e-3 && !Bd.hits(W, Bd.x, Bd.y + .01, Bd.z) && !F.at(40, Y, 32);
    W.set(41, Y + 1, 32, 0); W.set(41, Y + 2, 32, 0);
    // a friend standing where he would step: the slide is blocked, the swing still plays and cuts where he stands
    clearDrops(); const oc = crop(40, 34, 'corn'); stand(39, 34); aimAt(oc); await wait(200); x0 = Bd.x;
    const had = g.net.remotes.get('peerS'); g.net.remotes.set('peerS', { pos: new (await import('three')).Vector3(Bd.x + .5, Bd.y, Bd.z), update(){}, remove(){} });
    P.action = null; P.use(); const blkA = P.action?.type; await wait(500); had ? g.net.remotes.set('peerS', had) : g.net.remotes.delete('peerS');
    detail.blockedStep = [(Bd.x - x0).toFixed(3), blkA, !!F.at(40, Y, 34)].join(',');
    checks.blockedStep = Math.abs(Bd.x - x0) < .02 && blkA === 'reap' && !F.at(40, Y, 34);
    // the hand pull: the plant is in his hands from the pull to the end, the plot is empty at the same moment, the produce goes in from his hands
    clearDrops(); clearBag(); hold(null); const pc = crop(40, 36, 'carrot'); stand(39, 36); aimAt(pc); await wait(200); P.action = null; P.use(); const PA = P.action;
    await new Promise(r => { const t0 = performance.now(), f = () => (PA.hit || performance.now() - t0 > 2000) ? r() : requestAnimationFrame(f); f(); });
    const pm = PA.held?.m, heldDrops = g.drops.list.filter(d => d.holdT > 0);
    const atPull = [!!pm?.parent, pm?.visible, !F.at(40, Y, 36), heldDrops.length > 0 && heldDrops.every(d => !d.m.visible), I.count('carrot')];
    await wait(600);
    const after = [!!pm?.parent, I.count('carrot'), g.drops.list.filter(d => d.id === 'carrot').length];
    detail.pickHeld = JSON.stringify({ atPull, after });
    checks.pickHeld = atPull[0] && atPull[1] && atPull[2] && atPull[3] && atPull[4] === 0 && !after[0] && after[1] >= 1 && after[2] === 0;
    clearDrops(); clearBag();

    // combat wins: a critter in melee reach takes the main button back from a ripe crop
    const mob = g.mobs.list.find(m => !m.dead);
    if (mob){ hold('sickle'); const cc = crop(20, 44, 'corn'); stand(19, 44); aimAt(cc); g.hud.mainButton(); const k0 = document.getElementById('bMine').dataset.kind;
      const keepPos = [mob.body.x, mob.body.y, mob.body.z]; mob.body.x = P.body.x + .6; mob.body.y = P.body.y; mob.body.z = P.body.z;
      g.hud.mainButton(); const k1 = document.getElementById('bMine').dataset.kind, u1 = g.hud.mainUses;
      [mob.body.x, mob.body.y, mob.body.z] = keepPos; g.hud.mainButton();
      checks.combatWins = k0 === 'sickle' && k1 !== 'sickle' && u1 === false; detail.combatWins = [k0, k1, u1].join(',');
      F.remove(cc);
    } else checks.combatWins = 'no critter on the island to test with';
    g.hud.mainButton(); hold('sickle'); const cf = crop(20, 46, 'corn'); stand(19, 46); aimAt(cf); g.hud.mainButton();
    checks.buttonFace = /img\/ui\/b\/sickle\.png/.test(getComputedStyle(document.getElementById('bMine')).backgroundImage); F.remove(cf);

    // guestRow: a guest's row cut (as the host sees it): produce addressed to the guest, the host's farm changes once
    const sent = [], wasHost = g.net.host; g.net.tx = { send: m => sent.push(m) }; g.net.host = true;
    const gr = [crop(20, 48, 'corn'), crop(21, 48, 'corn'), crop(22, 48, 'corn'), crop(23, 48, 'corn')];
    const gpos = W.center(19, Y + 1, 48); gpos.y -= .5;
    g.net.remotes.set('peerG', { pos: gpos, s: { h: 'sickle_iron' }, update(){}, remove(){} });
    let before = g.drops.list.length; const cellsReq = gr.map(c => [c.x, Y, c.z]);
    g.net.recv({ k: 'reap', f: 'peerG', kind: 'sickle', cells: cellsReq }); g.net.recv({ k: 'reap', f: 'peerG', kind: 'sickle', cells: cellsReq });
    const gd = g.drops.list.slice(before), farmMsgs = sent.filter(m => m.k === 'farm');
    checks.guestRow = gd.filter(d => d.id === 'corn').length === 3 && gd.every(d => d.to === 'peerG') && [0, 1, 2].every(i => !F.at(20 + i, Y, 48)) && F.at(23, Y, 48) === gr[3]
      && farmMsgs.length === 3 && new Set(farmMsgs.map(m => m.x + ',' + m.z)).size === 3;
    detail.guestRow = [gd.map(d => d.id + '>' + d.to).join('|'), farmMsgs.length].join(' ');
    // the host refuses a guest that is too far away or not holding a sickle
    const far1 = crop(30, 48, 'corn'); before = g.drops.list.length;
    g.net.recv({ k: 'reap', f: 'peerG', kind: 'sickle', cells: [[30, Y, 48]] });
    const refusedFar = F.at(30, Y, 48) === far1 && g.drops.list.length === before;
    g.net.remotes.get('peerG').s.h = 'pickaxe';
    g.net.recv({ k: 'reap', f: 'peerG', kind: 'sickle', cells: [[23, Y, 48]] });
    const refusedTool = F.at(23, Y, 48) === gr[3] && g.drops.list.length === before;
    g.net.recv({ k: 'reap', f: 'nobody', kind: 'sickle', cells: [[23, Y, 48]] });
    const refusedUnknown = F.at(23, Y, 48) === gr[3];
    checks.guestRefused = refusedFar && refusedTool && refusedUnknown; detail.guestRefused = [refusedFar, refusedTool, refusedUnknown].join(',');
    for (const c of [gr[3], far1]) if (F.at(c.x, Y, c.z)) F.remove(c);
    clearDrops();

    // guest feedback: no harvest rustle before the host answers; it plays when the host's farm message for that cell arrives
    const wasShared = g.net.shared; g.net.host = false; g.net.shared = true; g.net.hostId = 'hostH'; sent.length = 0;
    const played = [], play = g.sound.play.bind(g.sound); g.sound.play = (n, ...r) => { played.push(n); return play(n, ...r); };
    hold(null); const gc = crop(20, 50, 'carrot'); stand(19, 50); aimAt(gc);
    await press();
    const asked = sent.find(m => m.k === 'reap'), rustleEarly = played.includes('harvest'), unchanged = F.at(20, Y, 50) === gc && F.ripe(gc);
    g.net.recv({ k: 'farm', f: 'hostH', x: 20, y: Y, z: 50, w: 'crop', ty: 'carrot', st: -1 });
    const rustleLate = played.includes('harvest');
    g.sound.play = play;
    checks.guestFeedback = asked?.kind === 'hand' && !rustleEarly && unchanged && rustleLate && !F.at(20, Y, 50);
    detail.guestFeedback = [asked?.kind, rustleEarly, unchanged, rustleLate].join(',');
    // fix round: a guest's pull answered 400 ms later (ping): the produce goes from his hands into the bag, never pops from the plot
    clearDrops(); clearBag(); hold(null); const lc = crop(20, 52, 'carrot'); stand(19, 52); aimAt(lc); await wait(200); sent.length = 0; P.action = null; P.use();
    for (let i = 0; i < 40 && P.action?.type === 'pick'; i++) await wait(50);   /* the answer lands just after the pull ends (game clock), inside the ~1 s wall-clock hand window */
    const pulledGone = !P.action || P.action.type !== 'pick';
    g.net.recv({ k: 'farm', f: 'hostH', x: 20, y: Y, z: 52, w: 'crop', ty: 'carrot', st: -1 });
    const lp = W.center(20, Y + 1, 52); g.net.recv({ k: 'drop', f: 'hostH', uid: 'hLag1', id: 'carrot', n: 2, x: lp.x, y: lp.y, z: lp.z, to: g.net.id });
    const ld = g.drops.list.find(d => d.uid === 'hLag1'), heldAtSpawn = !!ld && ld.holdT > 0 && !ld.m.visible;
    await wait(250);
    detail.lagPull = [pulledGone, heldAtSpawn, g.drops.list.some(d => d.uid === 'hLag1'), I.count('carrot')].join(',');
    checks.lagPull = pulledGone && heldAtSpawn && !g.drops.list.some(d => d.uid === 'hLag1') && I.count('carrot') === 2;
    clearDrops(); clearBag();
    g.net.remotes.delete('peerG'); g.net.shared = wasShared; g.net.host = wasHost; g.net.tx = null; W.lock = lock; clearBag();

    // oldSaveGetsSickle: write an old save (no gotSickle) for the next visit
    g.save();
    const saved = JSON.parse(localStorage.getItem('fc-save2-home'));
    checks.newSaveFlag = saved.gotSickle === true;
    delete saved.gotSickle; saved.inv = [{ id: 'seeds', n: 6 }];
    localStorage.setItem('fc-save2-home', JSON.stringify(saved));
    g.save = () => {};   // keep pagehide from overwriting the old-save fixture
    return { checks, detail };
  });
  console.log(results.detail, results.checks);
  for (const [name, passed] of Object.entries(results.checks)){ if (typeof passed === 'string'){ console.log('skipped', name + ':', passed); continue; } assert.ok(passed, name); }

  // the old save gets exactly one wood sickle, once
  for (let visit = 0; visit < 2; visit++){
    await open();
    const n = await page.evaluate(() => { const g = window.__g; g.save(); return g.inv.count('sickle'); });
    assert.equal(n, 1, 'old save gets one sickle (visit ' + (visit + 1) + ')');
  }
  // with a full bag the sickle drops beside the player
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fc-save2-home')); delete s.gotSickle; delete s.player; s.inv = Array.from({ length: 30 }, () => ({ id: 'stone', n: 64 })); localStorage.setItem('fc-save2-home', JSON.stringify(s)); window.__g.save = () => {}; });
  await open();
  const fullSave = await page.evaluate(() => { const g = window.__g, b = g.player.body, d = g.drops.list.find(d => d.id === 'sickle'); return { inBag: g.inv.count('sickle'), dropped: !!d, near: d ? Math.hypot(d.body.x - b.x, d.body.z - b.z) < 2 : false, at: d && [d.body.x, d.body.y, d.body.z, b.x, b.y, b.z].map(v => +v.toFixed(1)).join(',') }; });
  assert.ok(fullSave.inBag === 0 && fullSave.dropped && fullSave.near, 'full bag: the sickle drops beside the player ' + JSON.stringify(fullSave));
  await page.evaluate(() => { localStorage.removeItem('fc-save2-home'); window.__g.save = () => {}; });
  console.log('Harvest sickle passed');
} finally {
  await browser.close();
}
