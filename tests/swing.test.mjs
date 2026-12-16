// Tool swing checks (Codex design 2026-12-05, scratchpad codex-swing-design.md): one swing record per release, one clock for
// the animation and the hit, the tool reaches the target on the hit tick, clips never swap mid-swing, the shovel and two taps in a
// row restart from the top, the hoe tills on contact, hitstop holds the contact pose, legacy hold-to-dig hits once per chop.
// Needs the local server: node serve.mjs (port 8787). Run: node tests/swing.test.mjs
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://localhost:8787/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const errs = [], C = {}, notes = {};
/* the game loop is held between frames, so every step runs one real Game.loop with a fixed delta */
const HOLD = () => { const raf = window.requestAnimationFrame.bind(window); window.__q = []; window.__held = false;
  window.requestAnimationFrame = cb => window.__held ? (window.__q.push(cb), 0) : raf(cb); };
async function open(q){
  const p = await b.newPage(); await p.setViewport({ width: 1180, height: 620 }); await p.evaluateOnNewDocument(HOLD);
  p.on('pageerror', e => errs.push(q + ': ' + String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(BASE + 'game.html?debug&fresh' + q, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout: 90000 });
  await new Promise(r => setTimeout(r, 2500));
  await p.evaluate(async () => {
    const g = window.__g, P = g.player, W = g.world, I = g.inv, THREE = await import('three');
    window.__held = true; await new Promise(r => setTimeout(r, 200));
    const T = window.__T = { dt: 1 / 60,
      step(n = 1){ for (let i = 0; i < n; i++){ const dt = T.dt; g.clock.getDelta = () => dt; g.clock.elapsedTime += dt; const q = window.__q.splice(0); q.forEach(cb => cb(performance.now())); } },
      equip(id){ if (!I.count(id)) I.add(id, 1, true); const s = I.slots.findIndex(x => x?.id === id); if (s !== 0) I.swap(s, 0); I.select(0); I.slots[0].d = 999; },
      /* stand on a flat spot facing +z with a stone (or log) block in front at knee height, or aim at the ground cell in front */
      setup(kind = 'stone'){ const { BLOCK: BL } = T.V; const cx = 12, cz = 20; let gy = W.top(cx, cz);   /* island v6: v5 cell 12,12 moved to 12,20 */
        for (let x = cx - 2; x <= cx + 2; x++) for (let z = cz - 2; z <= cz + 3; z++){ for (let y = 1; y < gy; y++) if (!W.get(x, y, z)) W.set(x, y, z, BL.stone); W.set(x, gy - 1, z, BL.grass); for (let y = gy; y < gy + 4; y++) W.set(x, y, z, 0); }
        gy -= 1; P.spawn(W.wx(cx), W.wx(cz)); P.body.y = gy + 1.01; P.body.vy = 0; P.face = 0; P.action = null; P.chg = null; P.stopDig(); P.sp = P.maxSp; g.stopT = 0;
        let t; if (kind === 'ground') t = { x: cx, y: gy, z: cz + 1, n: [0, 1, 0] };
        else { W.set(cx, gy + 1, cz + 1, kind === 'log' ? BL.log : BL.stone); t = { x: cx, y: gy + 1, z: cz + 1, n: [0, 0, -1] }; }
        W.rebuild(); P.tapped = t; g.input.hover = null; T.step(2); for (let k = 0; k < 240 && !P.body.ground; k++) T.step(); return t; },   /* settle onto the ground first, or the swing counts as one from a jump */
      /* the tool's working point: the held mesh vertex farthest from the fist, found once per item */
      tip(id){ const w = g.anim.swingGeometry(id); T.fist = w && w.fist; return w && w.tip; },
      faceDist(p, t){ const c = W.center(t.x, t.y, t.z), n = t.n; const q = { x: c.x + n[0] * .5, y: c.y + n[1] * .5, z: c.z + n[2] * .5 };
        const d = ['x', 'y', 'z'].map((k, i) => n[i] ? Math.max(0, (p[k] - q[k]) * n[i]) : Math.max(0, Math.abs(p[k] - q[k]) - .5)); return Math.hypot(...d); },   /* through the face (into the block) counts as touching */
      /* the contact tick: the first tick the working point is within touch distance of the face after the swing's high point (the wind-up), so a tool resting near the block before the swing does not count */
      /* pickaxe and axe chop (GPT design 2026-12-09): the tick the working point crosses the face it was aimed at (aimPt, aimN), coming from outside */
      cross(L){ const r0 = L.find(r => r.aim); if (!r0) return -1; const sd = r => r.tip ? (r.tip[0] - r0.aim[0]) * r0.an[0] + (r.tip[1] - r0.aim[1]) * r0.an[1] + (r.tip[2] - r0.aim[2]) * r0.an[2] : null;
        const over = r => { const c = r.ctr; return c && r.tip && [0, 1, 2].every(k => r0.an[k] || Math.abs(r.tip[k] - c[k]) < .55); };   /* over the face, not beside the block */
        for (let i = 1; i < L.length; i++){ const a = sd(L[i - 1]), b = sd(L[i]); if (a != null && b != null && a > .005 && b <= .005 && over(L[i])) return i; } return -1; },
      touch(L, near = .15){ let pk = 0; L.forEach((r, i) => { if (r.d != null && r.d > L[pk].d && i < L.length * .6) pk = i; }); for (let i = pk; i < L.length; i++) if (L[i].d != null && L[i].d < near) return i; return -1; },
      /* one swing: press, hold for `hold` seconds, let go, then step to the end; records each tick */
      swing(id, { hold = 0, t = null, before = null, during = null, max = 240 } = {}){ T.equip(id); const rec = [], hits = [];
        const real = P.strike.bind(P); P.strike = a => { hits.push({ tick: rec.length, id: a.id, type: a.type }); return real(a); };
        P.mineDown(); for (let k = 0; k < Math.round(hold / T.dt) + 1; k++){ T.step(); }
        before && before(); P.mineUp(); const first = P.action && P.action.id;
        for (let k = 0; k < max; k++){ const a = P.action; during && during(k, rec);
          T.step(); const A = P.action, kay = P.model.userData.kay, cur = kay && kay.cur;
          const tp = T.tip(id); rec.push({ id: A?.id, type: A?.type, clip: cur ? cur.getClip().name : null, ct: cur ? cur.time : null, ph: A?.phase, hit: !!A?.hit, tip: tp && [tp.x, tp.y, tp.z], fist: T.fist && [T.fist.x, T.fist.y, T.fist.z], d: tp && t ? T.faceDist(tp, t) : null, stop: g.stopT > 0, aim: A?.aimPt, an: A?.aimN, ctr: t && W.center(t.x, t.y, t.z).toArray(), inBlock: !!(tp && t && ['x', 'y', 'z'].every(k => Math.abs(tp[k] - W.center(t.x, t.y, t.z)[k]) < .5 - 1e-3)) });
          if (!P.action && k > 2) break; }
        P.strike = real; return { rec, hits, first }; } };
    T.V = await import('./engine/world/voxel.js');
  });
  return p;
}
const run = (p, code, ...a) => p.evaluate(new Function('...a', 'return (async()=>{const g=window.__g, P=g.player, W=g.world, I=g.inv, T=window.__T; const TUNING=(await import("./engine/data/tuning.js")).TUNING; ' + code + '})()'), ...a);
async function check(name, fn){ try { const r = await fn(); C[name] = r === true; if (r !== true) notes[name] = r; } catch (e){ C[name] = false; notes[name] = String(e.stack || e).slice(0, 400); } }

try {
  const p = await open('');
  /* CALIB=1: print the clip time where each tool comes closest to its target (TUNING.swing sourceContactSec comes from this) */
  if (process.env.CALIB){ const out = await run(p, `const R = {}; T.dt = 1 / 240; const set = (o, v) => { for (const k in v) typeof v[k] === 'object' ? set(o[k], v[k]) : (o[k] = v[k]); }; if (a[3]) set(TUNING, a[3]);
      for (const [id, hold, kind] of a[0]){ const key = id + (hold ? ':strike' : ':tap'), tool = id === 'sword' ? 'sword' : id, pr = TUNING.swing.profiles[tool][hold ? 'strike' : 'tap'], keep = { ...pr };
        if (a[1]) Object.assign(pr, { sourceEndSec: a[1][id] ?? pr.sourceEndSec });
        const t = T.setup(kind); const s = T.swing(id, { hold, t, max: 2000 }); if (a[2]) R[key + ':target'] = { ct: 0, d: 0, curve: [W.center(t.x, t.y, t.z).toArray().map((v, i) => +(v - [P.body.x, P.body.y, P.body.z][i]).toFixed(2))] }; Object.assign(pr, keep);
        const L = s.rec.filter(r => r.id === s.first && r.d != null); let bi = Math.max(0, T.touch(L));
        const bx = P.body.x, by = P.body.y, bz = P.body.z, rel = r => r.tip && [r.tip[0] - bx, r.tip[1] - by, r.tip[2] - bz].map(v => +v.toFixed(2)); R[key] = { tipPath: a[2] ? L.filter((r, i) => i % 12 === 0).map(r => [+r.ct.toFixed(2), rel(r), r.fist && rel({ tip: r.fist })]) : undefined, ct: +L[bi].ct.toFixed(4), d: +L[bi].d.toFixed(3), curve: L.filter((r, i) => i % 12 === 0).map(r => [+r.ct.toFixed(3), +r.d.toFixed(2)]) }; }
      return R;`, [['pickaxe', 0, 'stone'], ['pickaxe', .7, 'stone'], ['axe', 0, 'log'], ['axe', .7, 'log'], ['shovel', 0, 'ground'], ['shovel', .7, 'ground'], ['hoe', 0, 'ground'], ['hoe', .7, 'ground']].filter(([id]) => !process.env.CALIB_ONLY || process.env.CALIB_ONLY === id), JSON.parse(process.env.CALIB_END || 'null'), !!process.env.CALIB_TIP, JSON.parse(process.env.CALIB_SET || 'null'));
    console.log(JSON.stringify(out)); await b.close(); process.exit(0); }
  // 1. a release makes one swing record that owns its clip, starts at phase 0 and the window start of its clip
  await check('recordPerRelease', () => run(p, `T.setup(); const s = T.swing('pickaxe');
    const r0 = s.rec[0]; if (!s.first || r0.id !== s.first) return { first: s.first, r0 };
    if (!(r0.ph < .1)) return { r0 }; const ids = new Set(s.rec.filter(r => r.id).map(r => r.id)); return ids.size === 1 && s.hits.length === 1 || { ids: [...ids], hits: s.hits }`));
  // 2. the hit lands within one tick of the tool reaching the struck face (pickaxe/axe chop: of crossing the face it was aimed at, GPT design 2026-12-09) (Ruling 2026-12-05: first touch on the down stroke, not the deepest point, because the tools pass into the block), for each tool and level
  for (const [id, hold, kind] of [['pickaxe', 0, 'stone'], ['pickaxe', .7, 'stone'], ['axe', 0, 'log'], ['axe', .7, 'log'], ['shovel', 0, 'ground'], ['shovel', .7, 'ground'], ['hoe', 0, 'ground'], ['hoe', .7, 'ground']])
    await check(`contact_${id}_${hold ? 'strike' : 'tap'}`, () => run(p, `const t0 = T.setup(a[2]); const t = /^(pickaxe|axe)$/.test(a[0]) ? { ...t0, n: [0, 1, 0] } : t0; const s = T.swing(a[0], { hold: a[1], t });   /* FC_Chop / FC_ChopAxe come down onto the top of the block (2026-12-10), so the touch is measured to its top face */
      const rec = s.rec.filter(r => r.id === s.first), hit = s.hits.find(h => h.id === s.first); if (!hit) return { noHit: s.hits };
      const bi = T.touch(rec, /^(pickaxe|axe|shovel)$/.test(a[0]) ? .02 : .15), hi = rec.findIndex(r => r.hit);   /* the chop is timed to the point actually entering the block, so the hitstop freeze shows it biting */
      const ok = a[0] === 'shovel' ? bi >= 0 && hi >= bi && rec[hi].d < .02 : bi >= 0 && Math.abs(hi - bi) <= 1 && rec[hi].d < .15;   /* the shovel goes in first and breaks the soil on the pry (owner 2026-12-10): hit at or after the blade enters, blade still in the soil */
      return ok || { around: rec.slice(Math.max(0, bi - 3), hi + 3).map(r => [+r.ct.toFixed(3), +r.d.toFixed(3), r.hit]), hitTick: hi, touchTick: bi, clip: rec[bi]?.clip, ctAtTouch: rec[bi]?.ct, ctAtHit: rec[hi]?.ct, dAtHit: rec[hi]?.d }`, id, hold, kind));
  // 3. exactly one dig effect per swing, and none before contact
  await check('oneDigPerSwing', () => run(p, `const t = T.setup('stone'); let cracks = []; const s = T.swing('pickaxe', { t, during: () => cracks.push(P.mineT) });
    const hi = s.rec.findIndex(r => r.hit); const before = cracks.slice(0, hi).every(c => c === 0), after = cracks.slice(hi + 2).every(c => c === cracks[hi + 1]);
    return (s.hits.length === 1 && before && after && cracks[cracks.length - 1] > 0) || { hits: s.hits.length, before, after, cracks }`));
  // 4. the target is fixed at release: moving the aim before contact does not hit the new cell
  await check('targetLatched', () => run(p, `const t = T.setup('stone'), { BLOCK: BL } = T.V; W.set(t.x + 1, t.y, t.z, BL.stone);
    const s = T.swing('pickaxe', { t, during: k => { if (k === 2) P.tapped = { x: t.x + 1, y: t.y, z: t.z, n: [0, 0, -1] }; } });
    return P.mineKey.startsWith(t.x + ',' + t.y + ',' + t.z + ',') || { key: P.mineKey }`));
  // 5. shovel: the held wind-up pose does not carry into the release; the scoop starts from the top of its window (sourceStartSec)
  await check('shovelChargeRestarts', () => run(p, `const t = T.setup('ground'); const s = T.swing('shovel', { hold: .7, t });
    const r0 = s.rec[0]; const mono = s.rec.filter(r => r.id === s.first && r.clip === 'FC_Shovel').every((r, i, L) => !i || r.ct >= L[i - 1].ct - 1e-6);
    return (r0.clip === 'FC_Shovel' && Math.abs(r0.ct - TUNING.swing.profiles.shovel.strike.sourceStartSec) < .03 && mono) || { r0, mono }`));
  // 6. two taps in a row with the same clip each start at the top and each land once
  for (const [id, kind, clip] of [['shovel', 'ground', 'FC_Shovel'], ['pickaxe', 'stone', 'FC_Chop']])
    await check(`backToBack_${id}`, () => run(p, `const t = T.setup(a[1]); T.equip(a[0]); const out = [];
      for (let n = 0; n < 2; n++){ const s = T.swing(a[0], { t, max: 400 }); out.push({ first: s.first, r0: s.rec[0], hits: s.hits.length }); }
      const st = TUNING.swing.profiles[a[0]].tap.sourceStartSec; return (out[0].first !== out[1].first && out.every(o => o.r0.clip === a[2] && Math.abs(o.r0.ct - st) < .03 && o.hits === 1)) || out`, id, kind, clip));
  // 7. jumping or landing mid-swing never swaps the clip
  await check('clipLockedThroughJump', () => run(p, `const t = T.setup('stone'); const s = T.swing('pickaxe', { t, during: k => { if (k === 3){ P.body.vy = 6; P.body.ground = false; } } });
    const L = s.rec.filter(r => r.id === s.first).map(r => r.clip); return (L.every(c => c === L[0]) && L[0] === 'FC_Chop' && s.hits.length === 1) || L`));
  await check('airborneStartStaysStraightChop', () => run(p, `const t = T.setup('stone'); T.equip('pickaxe'); P.body.vy = 5; P.body.ground = false; T.step(); const s = T.swing('pickaxe', { t });
    const L = s.rec.filter(r => r.id === s.first).map(r => r.clip); return (L.length > 5 && L.every(c => c === 'FC_TapSlash') && s.hits.length === 1) || L`));
  // 8. hoe tap: the soil changes on the contact tick, not on release, and wears the hoe once
  await check('hoeTillsOnContact', () => run(p, `const t = T.setup('ground'), { BLOCK: BL } = T.V; const st = [];
    T.equip('hoe'); const d0 = I.slots[0].d; const s = T.swing('hoe', { t, during: () => st.push(W.get(t.x, t.y, t.z)) });
    const hi = s.rec.findIndex(r => r.hit); const pre = st.slice(0, hi + 1).every(b => b !== BL.farmland), now = W.get(t.x, t.y, t.z) === BL.farmland;
    return (pre && now && I.slots[0].d === d0 - 1 && s.hits.length === 1) || { hi, st, now, wear: d0 - I.slots[0].d }`));
  // 9. hitstop holds the contact pose: phase and tool stay put while the world is frozen, then the swing carries on
  await check('hitstopHoldsPose', () => run(p, `const t = T.setup('stone'); const s = T.swing('pickaxe', { t });
    const hi = s.rec.findIndex(r => r.hit); const held = s.rec.slice(hi, hi + 6).filter(r => r.stop); if (!held.length) return { noStop: s.rec.slice(hi, hi + 4) };
    const same = held.every(r => Math.abs(r.ph - s.rec[hi].ph) < 1e-6 && Math.hypot(r.tip[0] - s.rec[hi].tip[0], r.tip[1] - s.rec[hi].tip[1], r.tip[2] - s.rec[hi].tip[2]) < 1e-4);
    return (same && s.rec[s.rec.length - 1].id !== s.first) || { held, at: s.rec[hi] }`));
  // 10. the same contact clip time at 30, 60 and 120 Hz
  await check('frameRateIndependent', () => run(p, `const out = []; for (const hz of [30, 60, 120]){ T.dt = 1 / hz; const t = T.setup('stone'); const s = T.swing('pickaxe', { t, max: 600 }); const r = s.rec.find(r => r.hit); out.push(r && r.ct); }
    T.dt = 1 / 60; return out.every(c => c != null && Math.abs(c - out[1]) < 1e-3) || out`));
  // 11. sword: tapped cuts take turns, each is one record with its own clip
  await check('swordCutsInTurn', () => run(p, `T.setup('ground'); P.tapped = null; T.step(2); const L = []; for (let n = 0; n < 3; n++){ const s = T.swing('sword', { max: 300 }); L.push(s.rec[0].clip); }   /* in the air: a cut at the floor skips the sideways slice */
    return (new Set(L).size === 3) || L`));
  // 11b. the sword cuts blocks too, very slowly (owner 2026-12-10): soil and logs break after many cuts, each cut touches the block, stone drops nothing
  await check('swordDigsSlowly', () => run(p, `const out = {};
    for (const kind of ['ground', 'log', 'stone']){ const t = T.setup(kind), id0 = W.get(t.x, t.y, t.z); let n = 0, far = 0, slice = 0;
      for (; n < 80 && W.get(t.x, t.y, t.z) === id0; n++){ P.tapped = t; T.step(2); const s = T.swing('sword', { t }); const h = s.rec.find(r => r.hit); if (!h || h.d > .15) far++; if (kind === 'ground' && /Horizontal/.test(s.rec[0].clip || '')) slice++; }
      out[kind] = { n, far, slice, broken: !W.get(t.x, t.y, t.z) }; }
    const ok = out.ground.broken && out.ground.n >= 6 && out.log.broken && out.log.n >= 15 && out.stone.broken && Object.values(out).every(o => !o.far && !o.slice);
    return ok || out`));
  // a sword never clunks: on locked ground or a block nothing can dig it just cuts the air (owner 2026-12-16: the 'กร้อก' between quick slashes)
  await check('swordNoClunk', () => run(p, `const t = T.setup('ground'), W2 = g.world, lock0 = W2.lock; let bonks = 0; const real = g.sound.blocked.bind(g.sound); g.sound.blocked = (...a) => { bonks++; return real(...a); };
    W2.lock = (x, z) => x === t.x && z === t.z; const id0 = W2.get(t.x, t.y, t.z); for (let i = 0; i < 4; i++){ P.tapped = t; P.bonkT = 0; T.step(2); T.swing('sword', { t }); }
    W2.lock = lock0; g.sound.blocked = real; return (bonks === 0 && W2.get(t.x, t.y, t.z) === id0) || { bonks }`));
  // 12. the swing is visible to the other players: the state packet carries the swing id and its phase
  await check('netCarriesSwing', () => run(p, `T.setup('stone'); T.equip('pickaxe'); P.mineDown(); T.step(); P.mineUp(); T.step(3); const sent = []; const n = g.net, real = n.send.bind(n);
    n.tx = n.tx || { send(){} }; n.send = m => { sent.push(m); }; n.sendT = 0; n.update(0, 0); n.send = real; const st = sent.find(m => m.k === 'st');
    return (st && st.sw && st.sw.i === P.action.id && st.sw.c === 'FC_Chop' && st.sw.ph > 0) || st`));
  await p.close();

  // the old models and hold-to-dig (game.html?fam=old)
  const q = await open('&fam=old');
  await check('legacyTwoChops', () => run(q, `const t = T.setup('stone'); T.equip('pickaxe'); const hits = []; const real = P.strike.bind(P); P.strike = a => { hits.push(a.id); return real(a); };
    const ids = new Set(); P.mineDown(); for (let k = 0; k < Math.round(2.2 * (TUNING.dig.chopSec || .5) / T.dt); k++){ T.step(); if (P.action?.id) ids.add(P.action.id); } P.mineUp(); T.step(30); P.strike = real;
    return (hits.length === 2 && ids.size >= 2 && new Set(hits).size === 2) || { hits, ids: [...ids] }`));
  await check('legacyReleaseBeforeContactNoHit', () => run(q, `const t = T.setup('stone'); T.equip('pickaxe'); let n = 0; const real = P.strike.bind(P); P.strike = a => { n++; return real(a); };
    P.mineDown(); T.step(3); P.mineUp(); T.step(40); P.strike = real; return (n === 0 && P.mineT === 0) || { n, mineT: P.mineT }`));
  await check('legacyHoeTillsOnContact', () => run(q, `const t = T.setup('ground'), { BLOCK: BL } = T.V; T.equip('hoe'); P.mineDown(); P.mineUp(); const pre = W.get(t.x, t.y, t.z) !== BL.farmland; T.step(60);
    return (pre && W.get(t.x, t.y, t.z) === BL.farmland) || { pre, now: W.get(t.x, t.y, t.z) }`));
  await q.close();
} finally {
  const failed = Object.keys(C).filter(k => !C[k]);
  console.log(JSON.stringify(C, null, 1)); if (failed.length) console.log('notes', JSON.stringify(notes, null, 1));
  console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
  await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
}
