// Sword swing trail + hit effect (owner pick B 2026-12-09, engine/fx/sword-fx.js): every sword swing draws a crescent trail
// in its own colour, a hit draws a cut line, a ring and spark streaks (no stars), the swing ring sound is scheduled,
// and everything clears afterwards. Saves a picture at the hit moment per sword in $SHOTS (default /tmp).
// Needs the local server: node serve.mjs (port 8787). Run: node tests/sword-fx.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/', SHOTS = process.env.SHOTS || '/tmp';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const errs = [], C = {};
const HOLD = () => { const raf = window.requestAnimationFrame.bind(window); window.__q = []; window.__held = false;
  window.requestAnimationFrame = cb => window.__held ? (window.__q.push(cb), 0) : raf(cb); };
const p = await b.newPage(); await p.setViewport({ width: 1180, height: 620 }); await p.evaluateOnNewDocument(HOLD);
p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
await p.goto(BASE + 'game.html?debug&fresh&skin=c', { waitUntil: 'networkidle0', timeout: 90000 });
await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout: 90000 });
await new Promise(r => setTimeout(r, 2500));
await p.evaluate(async () => {
  const g = window.__g, P = g.player, W = g.world, I = g.inv, B = P.body, { TUNING } = await import('./engine/data/tuning.js');
  window.__held = true; await new Promise(r => setTimeout(r, 200));
  const T = window.__T = { dt: 1 / 60, TUNING,
    step(n = 1){ for (let i = 0; i < n; i++){ const dt = T.dt; g.clock.getDelta = () => dt; g.clock.elapsedTime += dt; window.__q.splice(0).forEach(cb => cb(performance.now())); } },
    equip(id){ if (!I.count(id)) I.add(id, 1, true); const s = I.slots.findIndex(x => x?.id === id); if (s !== 0) I.swap(s, 0); I.select(0); I.slots[0].d = 999; },
    /* stand still facing +z, one jelly right in front; returns what happened over one tapped sword swing */
    swing(id, { crit = false, stopAtHit = false } = {}){ T.equip(id); P.action = null; P.chg = null; P.sp = P.maxSp; g.stopT = 0; P.face = Math.PI / 2;
      if (!T.mob){ for (const o of g.mobs.list) o.dead = true; T.mob = g.mobs.add(Math.round(B.x + W.H0), Math.round(B.z + W.H0), { kind: 'jelly', respawn: 1e9, roam: 0 }); }
      const m = T.mob; m.dead = false; m.g.visible = true; m.flash = 0; m.body.x = B.x + .9; m.body.z = B.z; m.body.y = B.y; m.hp = 999; m.maxHp = 999;
      const S = g.sound, tones = [], bursts = []; let cuts = 0; const ot = S.tone, oc = S.swordCut, ob = g.particles.burst; S.tone = (...a) => { tones.push(a); }; S.swordCut = (...a) => { cuts++; return oc.apply(S, a); }; g.particles.burst = (pos, o) => { bursts.push(o?.shape || 'dot'); return ob.call(g.particles, pos, o); };
      const CR = T.TUNING.crit, keep = [CR.chance, CR.jumpChance]; CR.chance = CR.jumpChance = crit ? 1 : 0;
      let maxHist = 0, hitTick = -1, fxAtHit = 0, sparks = 0;
      P.mineDown(); T.step(); P.mineUp(); const startTones = tones.length; const dbg = { act: P.action && P.action.type, eff: P.action && P.action.effect, mob: !!(P.action && P.action.mob), d: +Math.hypot(m.body.x - B.x, m.body.z - B.z).toFixed(2), dy: +(m.body.y - B.y).toFixed(2), chg: !!P.chg, ground: B.ground };
      for (let k = 0; k < 120; k++){ T.step(); maxHist = Math.max(maxHist, g.swordFx.hist.length);
        if (hitTick < 0 && g.swordFx.fx.length){ hitTick = k; fxAtHit = g.swordFx.fx.length; sparks = g.swordFx.fx.filter(f => f.face).length; if (stopAtHit) break; } }
      CR.chance = keep[0]; CR.jumpChance = keep[1]; S.tone = ot; S.swordCut = oc; g.particles.burst = ob;
      return { dbg, cuts, maxHist, hitTick, fxAtHit, sparks, tones: tones.length, ringTone: startTones > 0, stars: bursts.filter(s => s === 'star').length, fxLeft: g.swordFx.fx.length, trailOn: g.swordFx.trail.visible }; } };
  // stand on a flat clear spot
  let cx = 12, cz = 12; const flat = (x, z) => { const y = W.top(x, z); return y && [[0,0],[1,0],[-1,0],[0,1],[0,-1],[2,0]].every(([dx, dz]) => W.top(x + dx, z + dz) === y); };
  find: for (let r = 0; r < 40; r++) for (let x = cx - r; x <= cx + r; x++) for (const z of [cz - r, cz + r]) if (flat(x, z)){ cx = x; cz = z; break find; }   /* nearest flat land, the island layout changes */ P.spawn(W.wx(cx), W.wx(cz)); for (let k = 0; k < 240 && !B.ground; k++) T.step();
});
if (process.env.SOUNDS){ console.log(JSON.stringify(await p.evaluate((ids) => { const g = window.__g, T = window.__T, S = g.sound, P = g.player, out = {}; T.swing(ids[0]); T.step(30);   /* every sound per tapped cut: [ms, what] */
  for (const id of ids){ out[id] = [];
    for (let n = 0; n < 3; n++){ const log = [], t0 = { k: 0 }; const wrap = (name) => { const o = S[name]; S[name] = (...a) => { log.push([Math.round(t0.k * 1000), name, ...a.slice(0, name === 'tone' ? 6 : 1).map(v => typeof v === 'number' ? +v.toFixed(3) : v)]); return o.apply(S, a); }; return () => { S[name] = o; }; };
      const un = ['tone', 'play', 'one', 'noise', 'swordCut'].map(wrap);
      T.equip(id); P.action = null; P.face = Math.PI / 2; const m = T.mob; m.dead = false; m.body.x = P.body.x + .9; m.body.z = P.body.z; m.body.y = P.body.y; m.hp = 999;
      P.mineDown(); T.step(); P.mineUp(); const clip = P.action && P.action.clip; for (let k = 0; k < 60 && P.action; k++){ T.step(); t0.k += T.dt; }
      un.forEach(f => f()); out[id].push({ clip, log }); T.step(20); } }
  return out; }, ['sword', 'sword_iron']))); await b.close(); process.exit(0); }
if (process.env.PROBE){ console.log(JSON.stringify(await p.evaluate(() => { const g = window.__g, T = window.__T, P = g.player, R = [];   /* blade tip path on screen per tapped cut: [x, y, t/contact] */
  for (let n = 0; n < 3; n++){ T.equip('sword_iron'); P.action = null; P.face = Math.PI / 2; P.mineDown(); T.step(); P.mineUp(); const clip = P.action && P.action.clip, pts = [];
    for (let k = 0; k < 60 && P.action; k++){ T.step(); const G = g.anim.swingGeometry('sword_iron'); if (G && P.action){ const s = G.tip.clone().project(g.camera); pts.push([Math.round((s.x + 1) * 590), Math.round((1 - s.y) * 310), +(P.action.t / P.action.at).toFixed(2)]); } }
    R.push({ clip, pts: pts.filter((_, i) => i % 2 === 0) }); }
  return R; }))); await b.close(); process.exit(0); }
const run = code => p.evaluate(new Function('const g = window.__g, T = window.__T; ' + code));
C.tuning = await run(`const F = window.__g && (window.__tune = null); return true`) && await p.evaluate(async () => { const { TUNING } = await import('./engine/data/tuning.js'); const F = TUNING.swordFx; return !!F && ['trailMs','trailLead','trailAfterMs','trailMinStep','trailSweepCos','trailGain','trailOpacity','size','stopMs','sparks','sparksCrit','sliceVol','steelVol','chopVol'].every(k => typeof F[k] === 'number'); });
const r = await run(`return T.swing('sword_iron')`);
C.trailDrawn = r.maxHist >= 3; C.hitLanded = r.hitTick >= 0; C.cutRingSparks = r.fxAtHit >= 3 + 5 && r.sparks === 5; C.noStars = r.stars === 0; C.bladeCutOnHit = r.cuts === 1; C.cleansUp = r.fxLeft === 0 && !r.trailOn;
const rc = await run(`return T.swing('sword_iron', { crit: true })`); C.critMoreSparks = rc.sparks === 8 && rc.stars === 0;
const colors = await p.evaluate(async () => { const { SWORD_FX_COLORS } = await import('./engine/fx/sword-fx.js'); const g = window.__g, out = {};
  for (const id of ['sword', 'sword_stone', 'sword_iron', 'sword_silver', 'sword_diamond']){ window.__T.equip(id); g.swordFx.begin((await import('./engine/items/items.js')).toolTier(g.inv.item)); out[id] = '#' + g.swordFx.trail.material.uniforms.rim.value.getHexString(); }
  return { out, purple: Object.values(SWORD_FX_COLORS).flat().some(h => { const n = parseInt(h.slice(1), 16), R = n >> 16, G = n >> 8 & 255, B = n & 255; return R > G + 25 && B > G + 25; }) }; });
C.ownColours = new Set(Object.values(colors.out)).size === 5; C.noPurple = !colors.purple;
// pictures at the hit moment
for (const [n, id] of ['sword_iron', 'sword_iron', 'sword_iron', 'sword_gold', 'sword_diamond', 'sword_stone'].entries()){ await run(`T.swing('${id}', { stopAtHit: true }); T.dt = 0; T.step(1); T.dt = 1 / 60`); await p.screenshot({ path: `${SHOTS}/sword-fx-${n}-${id}.png` }); await run(`T.step(60)`); }   /* iron three times = the three tapped cuts in turn */
// digging something that can't be dug: the tool bounces off with a clang, sparks, and the block stays
const bk = await p.evaluate(async () => { const g = window.__g, T = window.__T, P = g.player, W = g.world, { BLOCK } = await import('./engine/world/voxel.js');
  T.equip('pickaxe'); P.action = null; const x = Math.round(P.body.x + W.H0) + 1, z = Math.round(P.body.z + W.H0), y = W.top(x, z);
  W.set(x, y, z, BLOCK.packed_trail); const t = { x, y, z, b: W.get(x, y, z) }, S = g.sound, calls = []; const ob = S.blocked; S.blocked = (...a) => { calls.push(a); return ob.apply(S, a); };
  P.bonkT = 0; P.digStrike({ target: t, level: 0, face: 'top' }); S.blocked = ob;
  return { calls, still: W.get(x, y, z) === BLOCK.packed_trail, reach: P.inReach(t) }; });
C.blockedClang = bk.calls.length === 1 && bk.calls[0][0] === 'packed_trail' && bk.still;
// the blade and clang recordings load once sound is unlocked
C.bladeSoundsLoad = await p.evaluate(async () => { const S = window.__g.sound; S.ensure(); await S.loadSfx(); return ['slice', 'steel', 'chop', 'clang', 'knock'].every(n => S.has(n)); });
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify({ C, crit: rc })); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : '', errs.length ? 'ERRORS: ' + errs.slice(0, 3).join(' | ') : '');
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
