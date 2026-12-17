import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Tuning imports browser rendering modules; stub them like tests/boss-logic.test.mjs.
const tuningUrl = new URL('../engine/data/tuning.js', import.meta.url).href;
const itemsUrl = new URL('../engine/items/items.js', import.meta.url).href;
const browserModules = {
  '../core/core.js': 'export const store = {};',
  '../entity/things.js': 'export const KINDS = {};',
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((context.parentURL === tuningUrl || context.parentURL === itemsUrl) && specifier === '../world/voxel.js') {
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    }
    if (context.parentURL === tuningUrl && Object.hasOwn(browserModules, specifier)) {
      return { url: 'data:text/javascript,' + encodeURIComponent(browserModules[specifier]), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { TUNING } = await import(tuningUrl);
const { FISH, BAIT, ROD_POWER, SPOT_HABITAT, isNight, tapWindow, pickAnimal, rollWait, SHADOW_SIZE, shadowSize, shadowLength, hourAfter, JUNK, junkChance, junkEligible, junkOf, pickCatch, junkWindow, countBite } =
  await import(new URL('../engine/rooms/fishing-rules.js', import.meta.url).href);
const { ITEMS, RECIPES, toolTier } = await import(itemsUrl);
const { apply } = await import(tuningUrl).finally(() => hooks.deregister());

test('window', () => {
  assert.equal(tapWindow(1, 1).toFixed(2), '0.65');
  assert.equal(tapWindow(1, 5), 0.35);
  // 0.6 + 0.25 x 5 - 0.2 x 5 = 0.85 (rules-v2 example text says 1.05, which does not match its own formula)
  assert.equal(tapWindow(5, 5).toFixed(2), '0.85');
  assert.equal(tapWindow(7, 5).toFixed(2), '1.35');
});

test('night', () => {
  assert.ok(isNight(19)); assert.ok(isNight(4.9)); assert.ok(isNight(0));
  assert.ok(!isNight(5)); assert.ok(!isNight(12)); assert.ok(!isNight(18.9));
});

test('pick', () => {
  { const q = [.79, 0]; assert.equal(pickAnimal('sea', 22, 'glow', () => q.shift()).id, 'squid'); }   /* .79 < glow .80: the hard pool; then the first of it */
  /* owner pick A (2026-12-16): two per pool; the fish landed last here is repeatWeight (.25) as likely */
  { const q = [.99, .5]; assert.equal(pickAnimal('sea', 12, 'none', () => q.shift()).id, 'mackerel'); }
  { const q = [.99, .5]; assert.equal(pickAnimal('sea', 12, 'none', () => q.shift(), 'mackerel').id, 'anchovy'); }   /* .5 of 1.25: past the anchovy's 1, so without the penalty it would be mackerel */
  { const q = [.99, .5]; assert.equal(pickAnimal('sea', 12, 'none', () => q.shift(), 'anchovy').id, 'mackerel'); }
  assert.equal(pickAnimal('sea', 22, 'glow', () => .81).id, 'mackerel');
  assert.equal(pickAnimal('sea', 10, 'none', () => .05).id, 'puffer');
  assert.equal(pickAnimal('mouth', 2, 'worm', () => .29).id, 'mudcrab');
});

test('table', () => {
  assert.equal(FISH.length, 20);   /* 12 + two new neighbours at each of the 4 waters (owner pick A, 2026-12-16) */
  for (const h of ['sea', 'creek', 'pond', 'mouth']) for (const t of ['both', 'day', 'night'])
    assert.equal(FISH.filter(f => f.habitat === h && f.time === t).length, t === 'both' ? 3 : 1);   /* any time: the old fish, the new easy fish, the challenger */
  for (const h of ['sea', 'creek', 'pond', 'mouth']) assert.deepEqual(['C', 'U', 'R', 'N'].map(p => FISH.filter(f => f.habitat === h && f.pool === p).length), [2, 1, 1, 1]);
  assert.deepEqual(FISH.find(f => f.id === 'squid').sell, 10);
  for (const f of FISH) for (const k of ['th', 'en', 'factTh', 'factEn']) assert.ok(f[k], f.id + ' ' + k);
  /* fix4: ONE simple sentence a 6-year-old understands: TH <= ~40 chars, EN <= 14 words, one full stop */
  for (const f of FISH){ assert.ok([...f.factTh].length <= 42, f.id + ' TH ' + [...f.factTh].length); assert.ok(f.factEn.split(' ').length <= 14, f.id + ' EN words');
    assert.match(f.factEn, /^[A-Z][^.;+]*\.$/, f.id + ' EN one sentence'); }
  assert.equal(FISH.find(f => f.id === 'squid').factTh, 'หมึกพ่นน้ำหมึกเพื่อหนีศัตรู'); assert.equal(FISH.find(f => f.id === 'squid').factEn, 'Squid squirt ink to escape from danger.');
});

test('sell is a live getter on TUNING', () => {
  const old = TUNING.fishing.sellSquid;
  TUNING.fishing.sellSquid = 99;
  assert.equal(FISH.find(f => f.id === 'squid').sell, 99);
  TUNING.fishing.sellSquid = old;
});

test('constants', () => {
  assert.deepEqual(ROD_POWER, { wood: 1, stone: 2, iron: 3, copper: 4, silver: 5, gold: 6, diamond: 7 });
  assert.deepEqual(SPOT_HABITAT, ['sea', 'creek', 'pond', 'mouth', 'sea']);
  assert.equal(BAIT.worm.item, 'bait_worm');
  assert.equal(BAIT.none.chanceKey, 'baitChanceNone');
});

test('rollWait', () => {
  assert.deepEqual(rollWait(() => 0), { wait: 3, nibbles: 1 });
  const hi = rollWait(() => .999999);
  assert.ok(hi.wait < 8 && hi.wait > 7.9 && hi.nibbles === 3);
});

test('tuning keys', () => {
  for (const k of ['windowBase', 'windowPerPower', 'windowPerDiff', 'windowMin', 'rodBites', 'nightFrom', 'nightTo', 'baitChanceWorm', 'baitPriceGlow', 'sellSquid', 'cheerRange'])
    assert.ok(k in TUNING.fishing, k);
});

test('fishing items', () => {
  assert.equal(ITEMS.rod_silver.power, 5);
  assert.equal(ITEMS.rod_wood.dur, 36);
  assert.equal(ITEMS.rod_diamond.dur, 300);
  assert.equal(ITEMS.rod_iron.kind, 'rod');
  assert.equal(ITEMS.rod_iron.stack, 1);
  for (const [mat, p] of Object.entries(ROD_POWER)) assert.equal(ITEMS['rod_' + mat].power, p);
  assert.deepEqual(RECIPES.find(r => r.out === 'rod_iron').need, { planks: 1, rope: 1, iron: 2 });
  assert.deepEqual(RECIPES.find(r => r.out === 'rod_wood').need, { planks: 2, rope: 1 });
  assert.equal(toolTier(ITEMS.rod_gold), 'gold');
  for (const { id } of FISH) assert.deepEqual([ITEMS['fish_' + id].fish, ITEMS['fish_' + id].stack], [id, 16]);
  assert.equal(ITEMS.fish_squid.stack, 16);
  for (const k of ['worm', 'shrimp', 'glow']) assert.deepEqual([ITEMS['bait_' + k].bait, ITEMS['bait_' + k].stack], [k, 32]);
  assert.ok(!RECIPES.some(r => r.out.startsWith('bait_')));
});

test('rod dur follows rodBites; admin saves leave rods out (final review I2)', async () => {
  const old = TUNING.fishing.rodBites, { snapshot } = await import(tuningUrl);
  try {
    TUNING.fishing.rodBites = 30;
    assert.equal(ITEMS.rod_diamond.dur, 150);
    assert.ok(!Object.keys(snapshot().items).some(id => id.startsWith('rod_') && 'dur' in snapshot().items[id]), 'snapshot must not write rod dur');
    assert.doesNotThrow(() => apply({ items: { rod_wood: { dur: 50 } } }));   /* an old saved row is ignored */
    assert.equal(ITEMS.rod_wood.dur, 18);
    TUNING.fishing.rodBites = 60;
    assert.equal(ITEMS.rod_wood.dur, 36);
    assert.equal(ITEMS.rod_diamond.dur, 300);
  } finally { TUNING.fishing.rodBites = old; delete ITEMS.rod_wood._dur; }
});

test('easy fish get at least windowEasyMin (controller ruling, final review I6)', () => {
  assert.equal(TUNING.fishing.windowEasyMin, .6);
  const win = id => { const f = FISH.find(x => x.id === id); return tapWindow(ROD_POWER.wood, f.diff, f.time === 'both'); };
  assert.ok(win('tilapia') >= .6, 'tilapia ' + win('tilapia'));
  assert.ok(win('mullet') >= .6, 'mullet ' + win('mullet'));
  assert.equal(win('mackerel').toFixed(2), '0.65');   /* the formula already beats the floor */
  assert.equal(win('squid'), 0.35);                   /* harder fish keep the formula */
  assert.equal(tapWindow(1, 2).toFixed(2), '0.45');   /* the formula itself is unchanged */
});

test('sell prices are whole coins (final review I8)', () => {
  const old = TUNING.fishing.sellSquid;
  try { TUNING.fishing.sellSquid = 10.5; assert.ok(Number.isInteger(FISH.find(f => f.id === 'squid').sell)); }
  finally { TUNING.fishing.sellSquid = old; }
});

/* ---- the Fishy Cat's waterside stop (owner 2026-12-10, design/fishing/ad/stall-spots.png): fishy-stop.js planStop ---- */
const { planStop, faceFromWater } = await import(new URL('../engine/rooms/fishy-stop.js', import.meta.url).href);
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

test('planStop on a straight shore: stall - cat - post - child along the water, the lane behind them clear', () => {
  /* water is z <= 9, land z >= 10, a walkway along z = 13; the child's 3x3 pad at (10, 11), post at (12, 10), casting north */
  const env = { water: (x, z) => z <= 9, dry: (x, z) => z >= 10, top: () => 4, path: (x, z) => z === 13, keep: () => false };
  const spot = { stand: [10, 11], pad: [10, 11], cast: [10, 7], post: [12, 10] }, P = planStop(spot, env);
  assert.ok(P, 'a plan');
  const nearWater = c => [-1, 0, 1].some(dx => [-1, 0, 1].some(dz => env.water(c[0] + dx, c[1] + dz)));
  assert.ok(nearWater(P.stall) && nearWater(P.rest), 'stall and rest spot at the water edge');
  assert.ok(P.rest[0] > 12 && P.stall[0] > P.rest[0], `order stall - cat - post - child along x: ${P.stall} ${P.rest}`);
  assert.ok(cheb(P.stall, P.rest) <= 2 && cheb(P.rest, spot.post) <= 2, 'the cat beside the post, the stall beside the cat');
  assert.ok(!env.path(...P.stall) && !env.path(...P.rest), 'never on the walkway');
  assert.equal(P.stallFace, 0, 'the stall faces the lane (+z), its back to the water');
});

test('planStop skips keep-out props, posts and the child cells, takes the child side when the post side has no edge', () => {
  const env = { water: (x, z) => z <= 9, dry: (x, z) => z >= 10, top: () => 4, path: () => false, keep: (x, z) => x >= 13 };   /* benches and lamps east of the post */
  const spot = { stand: [10, 11], pad: [10, 11], cast: [10, 7], post: [12, 10] }, P = planStop(spot, env);
  assert.ok(P && P.stall[0] < 9 && P.rest[0] < 9 && P.stall[0] < P.rest[0], `the child's other side: ${P && P.stall} ${P && P.rest}`);
  for (const c of [P.stall, P.rest]) assert.ok(!env.keep(...c) && cheb(c, spot.stand) > 1 && !(c[0] === 12 && c[1] === 10));
});

test('planStop: no water edge on dry land near the stand (the pier deck) gives no plan, so that stop is skipped', () => {
  const env = { water: () => false, dry: (x, z) => !(x >= 8 && x <= 12), top: () => 3, path: () => false, keep: () => false };
  assert.equal(planStop({ stand: [10, 20], pad: [4, 4], cast: [10, 23], post: [11, 20] }, env), null);
  assert.equal(faceFromWater([5, 5], (x, z) => x === 6), -Math.PI / 2, 'water to the east: the front faces west');
});

/* the real stops (owner 2026-12-10, stops-brief.md): stop 1 on the beach jetty, stops 2-5 on their 2x2 platforms. Node copy of the room's cell rules */
const L = await import(new URL('../engine/rooms/island-layout.js', import.meta.url).href);
const { moveAt, stopIndex, findRoute, DAWN } = await import(new URL('../engine/rooms/fishy-stop.js', import.meta.url).href);
const inR = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1, BOAT = [46, 51, 96, 103];
const DECKS = [L.LAYOUT.jetty.deck, ...L.LAYOUT.platforms.filter(Boolean).map(p => p.deck)];
const blocked = (x, z) => inR(L.LAYOUT.pier, x, z) || inR(L.LAYOUT.berth, x, z) || inR(BOAT, x, z) || L.LAYOUT.boardwalk.some(r => inR(r, x, z)) || DECKS.some(r => inR(r, x, z));
const bankTop = p => { let t = 1; for (let x = p.deck[0]; x <= p.deck[1]; x++) for (let z = p.deck[2]; z <= p.deck[3]; z++) if (!L.isWater(x, z)) t = Math.max(t, L.columnAt(x, z).top); return t; };
const CAST = [[75, 103], [42, 58], [65, 57], [29, 82], [90, 78]];   /* as the room picks them (home.js buildFishSpots, checked in the browser test) */
const SPOTS = [0, 1, 2, 3, 4].map(i => { const P = i ? L.LAYOUT.platforms[i] : L.LAYOUT.jetty; return { i, stand: P.stand, post: P.post, pad: L.LAYOUT.catPads[i], cast: CAST[i], top: i ? bankTop(P) : 1 }; });
const ENV = { dry: (x, z) => !L.isWater(x, z) && !blocked(x, z), water: (x, z) => L.isWater(x, z) && !blocked(x, z), top: (x, z) => L.topAt(x, z), path: L.isPath, keep: () => false };
const PLANS = SPOTS.map(s => s.i === 0 ? { stall: L.LAYOUT.jetty.stall, rest: L.LAYOUT.jetty.cat } : planStop(s, ENV));

test('every stop has its stall - cat - post - child on distinct cells, none on water, walkways or the pier (the jetty stall and cat stand on its deck)', () => {
  PLANS.forEach((P, i) => { const s = SPOTS[i]; assert.ok(P, 'plan for stop ' + (i + 1));
    const cells = [P.stall, P.rest, s.post, s.stand].map(c => c.join()); assert.equal(new Set(cells).size, 4, 'distinct cells at stop ' + (i + 1) + ': ' + cells.join(' | '));
    for (const c of [P.stall, P.rest]){ assert.ok(!L.isPath(...c) && !inR(L.LAYOUT.pier, ...c) && !inR(BOAT, ...c), 'off walkways and the pier ' + c);
      if (i) assert.ok(ENV.dry(...c), 'dry land beside the platform ' + c); else assert.ok(inR(L.LAYOUT.jetty.deck, ...c), 'on the jetty ' + c); }
    if (i){ const d = L.LAYOUT.platforms[i].deck; assert.ok(inR(d, ...s.stand) && inR(d, ...s.post), 'child and post on the platform'); assert.ok(!L.isWater(...s.post), 'the post on the land-side corner'); assert.ok(L.isWater(...s.stand), 'the child out over the water'); }
  });
  const J = L.LAYOUT.jetty; assert.deepEqual([J.stall, J.cat, J.post, J.stand].map(c => c[1]), [103, 103, 103, 103], 'the jetty line runs along its south edge');
  assert.ok(J.stall[0] < J.cat[0] && J.cat[0] < J.post[0] && J.post[0] < J.stand[0], 'west to east: stall, cat, post, child (casting east)');
});

test('each cast cell is open water within cast range of the child, not under a deck, pier, berth or boat', () => {
  SPOTS.forEach(s => { assert.ok(ENV.water(...s.cast), 'open water at ' + s.cast); const half = 0, dx = Math.max(Math.abs(s.cast[0] - s.stand[0]) - half, 0), dz = Math.max(Math.abs(s.cast[1] - s.stand[1]) - half, 0);
    assert.ok(Math.hypot(dx, dz) <= 2.5, 'within castRange: stop ' + (s.i + 1)); });
});

test('the jetty: deck cells are sea-side sand at y=1 entered from the beach, protected and walkable; the 2x2 platforms are protected too', () => {
  const [x0, x1, z0, z1] = L.LAYOUT.jetty.deck;
  for (let x = x0; x <= x1; x++){ for (let z = z0; z <= z1; z++){ assert.ok(L.locked(x, z), 'protected ' + x + ',' + z); assert.ok(!blocked(x, z) || inR(L.LAYOUT.jetty.deck, x, z)); assert.ok(!inR(L.LAYOUT.pier, x, z) && !inR(L.LAYOUT.berth, x, z), 'not the pier'); }
    assert.ok(!L.isWater(x, z0 - 1) && L.topAt(x, z0 - 1) <= 2, 'the beach plaza meets the whole north edge at ' + x); }
  for (const p of L.LAYOUT.platforms.filter(Boolean)) for (let x = p.deck[0]; x <= p.deck[1]; x++) for (let z = p.deck[2]; z <= p.deck[3]; z++) assert.ok(L.locked(x, z), 'platform protected ' + x + ',' + z);
  assert.ok(inR(L.LAYOUT.jetty.deck, ...L.LAYOUT.catPads[0]) || Math.max(...L.LAYOUT.catPads[0].map((v, k) => Math.abs(v - [70, 102][k]))) <= 2, 'stop 1 pad sits on the jetty');
});

test('no fishing stop is left on the arrival pier: no pad, stand, post or stall on the pier, berth or trade boat', () => {
  const onPier = c => inR(L.LAYOUT.pier, ...c) || inR(L.LAYOUT.berth, ...c) || inR(BOAT, ...c);
  L.LAYOUT.catPads.forEach(c => assert.ok(!onPier(c), 'pad ' + c));
  SPOTS.forEach((s, i) => [s.stand, s.post, s.cast, PLANS[i].stall, PLANS[i].rest].forEach(c => assert.ok(!onPier(c), 'stop ' + (i + 1) + ' cell ' + c)));
});

test('stop index = (2 x day + half) % 5: dawn and the afternoon move, no move at night, guests agree from the same day and hour', () => {
  const o = { hour2: 13, nightFrom: 19 };
  assert.equal(DAWN, 5);
  assert.equal(stopIndex(0, 6, o), 0); assert.equal(stopIndex(0, 12.99, o), 0); assert.equal(stopIndex(0, 13, o), 1); assert.equal(stopIndex(0, 18.9, o), 1);
  assert.equal(stopIndex(0, 22, o), 1, 'night: no move, still the afternoon stop'); assert.equal(stopIndex(0, 2, o), 1, 'small hours of the same island day: no move');
  assert.equal(stopIndex(1, 5, o), 2, 'dawn of day 1'); assert.equal(stopIndex(1, 14, o), 3); assert.equal(stopIndex(2, 6, o), 4); assert.equal(stopIndex(2, 15, o), 0, 'wraps round the 5 stops');
  assert.equal(moveAt(3, 16, o).ago, 3, 'hours since the afternoon move'); assert.equal(moveAt(3, 7, o).ago, 2, 'hours since dawn');
  for (const h of [19, 20, 23, 0, 3, 4.9]) assert.equal(moveAt(4, h, o).m, moveAt(4, 18.9, o).m, 'no move at ' + h + ':00');
  const off = { hour2: 21, nightFrom: 19 }; assert.equal(moveAt(2, 15, off).two, false, 'an afternoon hour at night means one move a day'); assert.equal(stopIndex(2, 15, off), 4, 'still 2 x day: the round keeps its order');
});

test('a walking route links every pair of consecutive stops over dry walkable cells, each step at most one block up or down', () => {
  const PL = [...Object.values(L.LAYOUT.hosts).flatMap(h => [h.plot, h.floor]), ...Object.values(L.LAYOUT.sites), L.LAYOUT.rabbitTurtle.plot, L.LAYOUT.yard.slip];
  const trees = new Set(L.treeCells(7).map(([x, z]) => x + ',' + z));
  const walk = (x, z) => x >= 0 && z >= 0 && x < L.LAYOUT.size && z < L.LAYOUT.size && (inR(L.LAYOUT.jetty.deck, x, z) || (!inR(L.LAYOUT.bridge.span, x, z) && !L.isWater(x, z) && !blocked(x, z) && (L.isPath(x, z) || !PL.some(r => inR(r, x, z))) && !trees.has(x + ',' + z)));
  const env = { walk, top: (x, z) => inR(L.LAYOUT.jetty.deck, x, z) ? 1 : L.topAt(x, z), path: L.isPath };
  for (let k = 0; k < 5; k++){ const a = PLANS[k].rest, b = PLANS[(k + 1) % 5].rest, r = findRoute(a, b, env, L.LAYOUT.size);
    assert.ok(r && r.length > 1, 'route from stop ' + (k + 1) + ' to stop ' + ((k + 1) % 5 + 1));
    for (let j = 1; j < r.length; j++){ const [x, z] = r[j], [px, pz] = r[j - 1]; assert.equal(Math.abs(x - px) + Math.abs(z - pz), 1, 'side-by-side steps');
      assert.ok(walk(x, z), 'walkable dry cell ' + r[j]); assert.ok(Math.abs(env.top(x, z) - env.top(px, pz)) <= 1.01, 'one block at most at ' + r[j]); } }
});

/* fix6 (owner 2026-12-10, final review 2 M1): stop plans from the layout only, with fallbacks in a fixed order, and the small protected ring round each stop */
const SR = await import(new URL('../engine/rooms/stop-ring.js', import.meta.url).href);
test('stop-ring: plans come from the layout alone (same every time), fallbacks in a fixed order never on a tree, walkway or the plan before', () => {
  const env = SR.layoutEnv(blocked), shade = SR.treeShade(), outOf = i => { const P = L.LAYOUT.platforms[i], wet = [];
    for (let x = P.deck[0]; x <= P.deck[1]; x++) for (let z = P.deck[2]; z <= P.deck[3]; z++) if (L.isWater(x, z)) wet.push([x, z]);
    return [Math.sign(wet.reduce((a, c) => a + c[0], 0) / wet.length - (P.deck[0] + P.deck[1]) / 2), Math.sign(wet.reduce((a, c) => a + c[1], 0) / wet.length - (P.deck[2] + P.deck[3]) / 2)]; };
  /* stop 2 (creek platform) moved one cell west: main v6 widened the upper creek (merge 2026-12-11) */
  const want = { 1: [[38, 56], [39, 56]], 2: [[68, 60], [67, 60]], 3: [[33, 80], [32, 80]], 4: [[86, 76], [87, 76]] };
  for (const i of [1, 2, 3, 4]){ const s = { ...SPOTS[i], out: outOf(i), deck: L.LAYOUT.platforms[i].deck }, a = SR.stopPlans(s, env), b = SR.stopPlans(s, SR.layoutEnv(blocked));
    assert.deepEqual(a, b, 'deterministic ' + i); assert.ok(a.length >= 2, 'a fallback at stop ' + (i + 1)); assert.deepEqual([a[0].stall, a[0].rest], want[i], 'the plan the game has always used at stop ' + (i + 1));
    const seen = new Set(); a.forEach(P => { for (const c of [P.stall, P.rest]){ assert.ok(!shade.has(c.join()) && !L.isPath(...c) && env.dry(...c), 'stop ' + (i + 1) + ' cell ' + c); }
      assert.ok(!seen.has(P.stall.join()) && !seen.has(P.rest.join()), 'a fallback leaves out the cells before it'); seen.add(P.stall.join()); seen.add(P.rest.join()); });
    const ring = SR.stopRing(s, a[0], SR.castCell(s, blocked, 2.5, (x, z) => !shade.has(x + ',' + z)), env);
    assert.ok(ring.size >= 6 && ring.size <= 12, 'a tight ring at stop ' + (i + 1) + ': ' + ring.size);
    for (const c of [a[0].stall, a[0].rest, s.stand, s.post]) assert.ok(ring.has(c.join()), 'ring holds ' + c); }
  const J = SR.jettyPlans(); assert.deepEqual([J[0].stall, J[0].rest], [L.LAYOUT.jetty.stall, L.LAYOUT.jetty.cat]); assert.ok(J.length >= 2 && J.every(P => inR(L.LAYOUT.jetty.deck, ...P.stall) && inR(L.LAYOUT.jetty.deck, ...P.rest)));
  assert.equal(SR.jettyPlans((x, z) => x === 69 && z === 102).length, 2, 'a fallback on a prop cell (lamp, rail) is dropped');
  const jr = SR.stopRing({ i: 0, stand: L.LAYOUT.jetty.stand, post: L.LAYOUT.jetty.post }, J[0], [75, 103], env);
  assert.deepEqual([...jr].sort(), ['69,103', '70,103', '72,103', '73,103', '74,103', '75,103'], 'the jetty ring: stall, cat, post, child and the cast lane east');
});

test('the cat is called เหมียวฟิชชี่ / Fishy Cat everywhere a player or parent reads it (owner 2026-12-10)', async () => {
  const { readFileSync, readdirSync, statSync } = await import('node:fs'), root = new URL('../', import.meta.url).pathname, files = [];
  const walk = d => { for (const f of readdirSync(root + d)){ const p = d + '/' + f; if (statSync(root + p).isDirectory()) walk(p); else if (/\.(js|html)$/.test(f)) files.push(p); } };
  walk('engine'); for (const f of readdirSync(root)) if (/\.html$/.test(f)) files.push(f);
  const bad = [];
  for (const f of files){ const src = readFileSync(root + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');   /* comments are not UI */
    for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) if (/กระดก|Kradok/.test(m[2])) bad.push(f + ': ' + m[2].slice(0, 40)); }
  assert.deepEqual(bad, []);
  const k = readFileSync(root + 'engine/rooms/kradok.js', 'utf8');
  assert.ok(k.includes("'ร้านเหมียวฟิชชี่'") && k.includes(`"Fishy Cat's Shop"`) && /th: 'เหมียวฟิชชี่'/.test(k) && /en: 'Fishy Cat'/.test(k));
});

/* ---- fish shadows (owner 2026-12-10): one fish shape, 3 sizes, every catch has a size class ---- */
test('shadow size class per catch: every animal is S, M or L as in motion.md, crab/squid/eel are big fish shapes', () => {
  for (const f of FISH) assert.ok(['S', 'M', 'L'].includes(shadowSize(f)), f.id);
  assert.equal(Object.keys(SHADOW_SIZE).length, 20);
  assert.deepEqual(['mackerel', 'barb', 'mudskipper'].map(id => shadowSize({ id })), ['S', 'S', 'S']);
  assert.deepEqual(['puffer', 'perch', 'tilapia', 'mullet'].map(id => shadowSize({ id })), ['M', 'M', 'M', 'M']);
  assert.deepEqual(['squid', 'catfish', 'snakehead', 'eel', 'mudcrab'].map(id => shadowSize({ id })), ['L', 'L', 'L', 'L', 'L']);
  assert.equal(shadowSize({ id: 'x', size: 'S' }), 'S', 'a catch can carry its own size (odd finds)');
  assert.ok(shadowLength('S') < shadowLength('M') && shadowLength('M') < shadowLength('L'));
  assert.ok(shadowLength('L') <= 1.05, 'a little smaller than the mockup big fish (1.10 cells)');
});
test('shadow tuning: every key from motion.md except the night rim, colours are hex', () => {
  for (const k of ['shadowSizeSmall', 'shadowSizeMedium', 'shadowSizeLarge', 'shadowIdleMin', 'shadowIdleMax', 'shadowIdleSpeed', 'shadowApproachDistance', 'shadowApproachTime', 'shadowFadeIn', 'shadowWiggleHz', 'shadowWiggleDegrees', 'shadowNibbleTime', 'shadowNibbleDistance', 'shadowBiteDimTime', 'shadowEscapeSpeed', 'shadowEscapeTime', 'shadowEscapeFade', 'shadowCatchFade', 'shadowBankClearance', 'shadowDayIdleAlpha', 'shadowDayActiveAlpha', 'shadowNightIdleAlpha', 'shadowNightActiveAlpha', 'shadowEdgeSoftness'])
    assert.equal(typeof TUNING.fishing[k], 'number', k);
  assert.match(TUNING.fishing.shadowDayColor, /^#[0-9A-F]{6}$/i); assert.match(TUNING.fishing.shadowNightColor, /^#[0-9A-F]{6}$/i);
  assert.ok(!Object.keys(TUNING.fishing).some(k => /Rim/.test(k)), 'no night rim keys (it would give the night animals away)');
  const old = TUNING.fishing.shadowDayColor;
  try { apply({ tuning: { fishing: { shadowDayColor: '#112233' } } }); assert.equal(TUNING.fishing.shadowDayColor, '#112233');
    apply({ tuning: { fishing: { shadowDayColor: 'red; x' } } }); assert.equal(TUNING.fishing.shadowDayColor, '#112233', 'only #rrggbb is taken'); }
  finally { TUNING.fishing.shadowDayColor = old; }
});
test('the catch is reserved for the hour of its scheduled bite', () => {
  assert.ok(Math.abs(hourAfter(18.99, 0) - 18.99) < 1e-9);
  assert.ok(Math.abs(hourAfter(18.99, 6, 20) - 19.11) < 1e-9, '6 s at 20 min a day = .12 h');
  assert.ok(Math.abs(hourAfter(23.95, 10, 20) - .15) < 1e-9, 'wraps past midnight');
  assert.equal(pickAnimal('sea', hourAfter(18.99, 6, 20), 'glow', () => 0).id, 'squid', 'a cast at 18:59 that bites after 19:00 is a night catch');
});

/* ---- odd finds (design/fishing/junk/junk.md, Option 1) ---- */
test('odd finds: ten items, Thai + English names, joke and fact both languages, owner fact lines for the mug and the sock', () => {
  assert.deepEqual(JUNK.map(j => j.id), ['boot', 'underpants', 'rubber_duck', 'sock', 'bucket', 'mug', 'plastic_bottle', 'sponge', 'comb', 'bowl']);
  for (const j of JUNK){
    for (const k of ['th', 'jokeTh', 'factTh']) assert.match(j[k], /[\u0E00-\u0E7F]/, j.id + ' ' + k);
    for (const k of ['en', 'jokeEn', 'factEn']) assert.match(j[k], /^[\x20-\x7E’]+$/, j.id + ' ' + k);
    assert.ok(j.junk && j.diff === 1);
  }
  const by = Object.fromEntries(JUNK.map(j => [j.id, j]));
  assert.equal(by.mug.factTh, 'แก้วเซรามิกทำจากดินเหนียวที่เผาในเตาร้อนมาก'); assert.equal(by.mug.factEn, 'Ceramic mugs are made of clay baked in a very hot kiln.');
  assert.equal(by.sock.factTh, 'ถุงเท้าช่วยเก็บความอุ่นและซับเหงื่อที่เท้า'); assert.equal(by.sock.factEn, 'Socks keep feet warm and soak up sweat.');
});
test('odd finds: water lists and shadow sizes as in junk.md (S/M/L fish shapes too)', () => {
  const want = { boot: ['creek', 'mouth', 'L'], underpants: ['pond', 'creek', 'M'], rubber_duck: ['pond', 'mouth', 'S'], sock: ['creek', 'pond', 'S'], bucket: ['sea', 'mouth', 'L'],
    mug: ['pond', 'creek', 'M'], plastic_bottle: ['sea', 'mouth', 'M'], sponge: ['sea', 'pond', 'S'], comb: ['sea', 'creek', 'S'], bowl: ['pond', 'mouth', 'L'] };
  for (const j of JUNK){ assert.deepEqual([...j.waters, shadowSize(j)], want[j.id], j.id); }
  assert.deepEqual(['sea', 'creek', 'pond', 'mouth'].map(h => junkOf(h).length), [4, 5, 6, 5]);
  assert.deepEqual(junkOf('sea').map(j => j.id), ['bucket', 'plastic_bottle', 'sponge', 'comb']);
});
test('odd finds: tuning keys, chances per bait, the junk window, sells for 1 coin as a junk item', () => {
  const t = TUNING.fishing;
  assert.deepEqual([t.junkChanceNone, t.junkChanceWorm, t.junkChanceShrimp, t.junkChanceGlow, t.junkFirstFishBites, t.junkMinFishBitesBetween, t.junkMinFishBitesBetweenNone, t.junkWindowMin, t.junkSellPrice], [.25, .07, .04, .02, 3, 5, 1, .85, 1]);
  assert.deepEqual(['none', 'worm', 'shrimp', 'glow'].map(junkChance), [.25, .07, .04, .02]);
  assert.equal(junkWindow(1), Math.max(tapWindow(1, 1), .85)); assert.equal(junkWindow(1), .85); assert.equal(junkWindow(7), tapWindow(7, 1));
  for (const j of JUNK){ assert.equal(j.sell, 1); const it = ITEMS['junk_' + j.id]; assert.ok(it, j.id); assert.equal(it.kind, 'junk'); assert.equal(it.stack, 16); assert.equal(it.junk, j.id); assert.equal(it.icon, 'junk_' + j.id); }
  const old = t.junkSellPrice; t.junkSellPrice = 2; assert.equal(JUNK[0].sell, 2); t.junkSellPrice = old;
});
test('odd finds bite rules: the first 3 real bites are animals, then 5 animal bites between two odd finds with bait, 1 without', () => {
  for (const b of ['none', 'worm']){ assert.equal(junkEligible({ bites: 0, since: null }, b), false); assert.equal(junkEligible({ bites: 2, since: null }, b), false); assert.equal(junkEligible({ bites: 3, since: null }, b), true); }
  assert.equal(junkEligible({ bites: 9, since: 4 }, 'worm'), false); assert.equal(junkEligible({ bites: 9, since: 5 }, 'worm'), true);
  assert.equal(junkEligible({ bites: 9, since: 0 }, 'none'), false); assert.equal(junkEligible({ bites: 9, since: 1 }, 'none'), true); assert.equal(junkEligible({ bites: 9, since: 1 }), true);
  /* a player who always rolls junk when allowed: with bait bites 4, 10, 16 ... are the odd finds, never closer than 6 apart */
  let st = { bites: 0, since: null }; let kinds = [];
  for (let k = 0; k < 20; k++){ const c = pickCatch('creek', 12, 'worm', () => .99, st, () => 0); kinds.push(c.junk ? 'J' : 'A'); st = countBite(st, !!c.junk); }
  assert.equal(kinds.join(''), 'AAAJAAAAAJAAAAAJAAAA');
  /* without bait: never two odd finds back to back */
  st = { bites: 0, since: null }; kinds = [];
  for (let k = 0; k < 12; k++){ const c = pickCatch('creek', 12, 'none', () => .99, st, () => 0); kinds.push(c.junk ? 'J' : 'A'); st = countBite(st, !!c.junk); }
  assert.equal(kinds.join(''), 'AAAJAJAJAJAJ');
  /* chances per bait: just under the chance gives junk, at it gives the animal */
  const ok = { bites: 3, since: null };
  for (const [b, c] of [['none', .25], ['worm', .07], ['shrimp', .04], ['glow', .02]]){
    assert.ok(pickCatch('pond', 12, b, () => .99, ok, () => c - .001).junk, b); assert.ok(!pickCatch('pond', 12, b, () => .99, ok, () => c).junk, b);
  }
  /* the find is one of that water's five, chosen equally */
  const seen = new Set(); for (let k = 0; k < 10; k++){ let n = 0; const c = pickCatch('sea', 12, 'none', () => .5, ok, () => n++ ? k / 10 : 0); seen.add(c.id); assert.ok(c.waters.includes('sea')); }
  assert.equal(seen.size, 4);
  /* not eligible: the plain animal roll, the junk stream never read */
  let read = 0; const a = pickCatch('pond', 12, 'none', () => 0, { bites: 1, since: null }, () => { read++; return 0; }); assert.equal(a.id, 'snakehead'); assert.equal(read, 0);
});

test('odd finds: 10,000 no-bait bites from a fresh player give about 20% odd finds (25% chance, never two in a row)', () => {
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let st = { bites: 0, since: null }, junk = 0, prev = false, twice = 0; const N = 10000;
  for (let k = 0; k < N; k++){ const c = pickCatch('pond', 12, 'none', rnd, st, rnd); if (c.junk){ junk++; if (prev) twice++; } prev = !!c.junk; st = countBite(st, !!c.junk); }
  const rate = junk / N; console.log('no-bait odd-find rate over 10,000 bites: ' + (rate * 100).toFixed(2) + '%');
  assert.equal(twice, 0); assert.ok(rate > .18 && rate < .22, 'rate ' + rate);
});
