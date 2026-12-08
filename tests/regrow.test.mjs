// Felled trees grow back (engine/world/regrow.js), on a small fake world, no browser. Run: node tests/regrow.test.mjs
import { Regrow, crossed, liftTrees } from '../engine/world/regrow.js';
const B = { grass: 1, log: 4, leaves: 6, planks: 5, farmland: 12 }, N = 16, H = 16;
function world(){ const c = new Uint8Array(N * N * H), i = (x, y, z) => (y * N + z) * N + x, ok = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < N && z < N && y < H;
  const W = { get: (x, y, z) => ok(x, y, z) ? c[i(x, y, z)] : 0, set: (x, y, z, b) => { if (!ok(x, y, z)) return false; c[i(x, y, z)] = b; } };
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++){ for (let y = 0; y < 3; y++) W.set(x, y, z, 2); W.set(x, 3, z, B.grass); } return W; }
const build = (W, x, y0, z, h) => { for (let y = 0; y < h; y++) W.set(x, y0 + y, z, B.log); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!W.get(x + dx, y0 + h, z + dz)) W.set(x + dx, y0 + h, z + dz, B.leaves); };
const make = (W, saved) => new Regrow({ world: W, trees: [[5, 5, 4], [10, 10, 3]], groundTop: () => 4, B, ground: [B.grass], build, tuning: { saplingNights: 1, treeNights: 1 }, saved });
const fell = (W, R, x, z, h) => { for (let y = 4; y < 4 + h; y++) W.set(x, y, z, 0); R.felled(x, 4, z); };
const C = {};

let W = world(); build(W, 5, 4, 5, 4); build(W, 10, 4, 10, 3); let R = make(W);
C.standingTreeLeftAlone = (R.dusk(), R.dawn(), R.grow().length === 0 && R.state.size === 0);
fell(W, R, 5, 5, 4);
C.noGrowthBeforeNight = (R.dawn(), R.grow().length === 0);
R.dusk(); R.dawn(); R.grow();
C.saplingAfterOneNight = W.get(5, 4, 5) === B.log && W.get(5, 5, 5) === B.leaves && W.get(5, 6, 5) === B.leaves && W.get(6, 5, 5) === B.leaves && W.get(5, 7, 5) !== B.log;
C.saplingLooksLikeSapling = R.look(5, 5) === 'sapling';
C.notFullTreeSameDay = (R.dawn(), R.grow(), R.look(5, 5) === 'sapling');
R.dusk(); R.dawn(); const cells = R.grow();
C.fullTreeNextMorning = [4, 5, 6, 7].every(y => W.get(5, y, 5) === B.log) && W.get(5, 8, 5) === B.leaves && R.state.size === 0;
C.changesReported = cells.some(([x, y, z, b]) => x === 5 && y === 7 && z === 5 && b === B.log);
C.otherTreeUntouched = [4, 5, 6].every(y => W.get(10, y, 10) === B.log);

// a spot that never had a tree (a neighbour's crown covered it when the island was made) is never planted
W = world(); R = make(W); R.dusk(); R.dawn(); R.grow(); C.neverHadTreeStaysEmpty = W.get(5, 4, 5) === 0 && W.get(10, 4, 10) === 0;
// chopping a leaf or a higher log is not felling
W = world(); build(W, 5, 4, 5, 4); R = make(W); W.set(5, 6, 5, 0); C.higherLogIsNotFelling = !R.felled(5, 6, 5) && R.state.size === 0;

// a player standing on the spot: it waits, then grows once they step away
W = world(); R = make(W); R.felled(5, 4, 5); R.felled(10, 4, 10); W.set(10, 4, 10, B.log); R.dusk(); R.dawn();
C.waitsForPlayer = R.grow((x, z) => x === 5 && z === 5) && W.get(5, 4, 5) === 0 && W.get(10, 4, 10) === B.log && R.pending.length === 1;
R.grow(); C.growsWhenFree = W.get(5, 4, 5) === B.log;

// built over, dug or farmed: never grows there
W = world(); R = make(W); R.felled(5, 4, 5); R.felled(10, 4, 10); W.set(6, 4, 5, B.planks); W.set(10, 3, 10, B.farmland); R.dusk(); R.dawn(); R.grow();
C.blockedByBuilding = W.get(5, 4, 5) === 0; C.blockedByFarm = W.get(10, 4, 10) === 0;

// a sapling chopped down starts again: sapling the next morning, not the full tree
W = world(); R = make(W); R.felled(5, 4, 5); R.dusk(); R.dawn(); R.grow(); W.set(5, 4, 5, 0); R.felled(5, 4, 5); R.dusk(); R.dawn(); R.grow();
C.choppedSaplingStartsAgain = R.look(5, 5) === 'sapling';

// saved with the island: a reload in the night still grows at sunrise
W = world(); R = make(W); R.felled(5, 4, 5); R.dusk(); const R2 = make(W, JSON.parse(JSON.stringify(R.save()))); R2.dawn(); R2.grow();
C.survivesSave = W.get(5, 4, 5) === B.log;

// tuning: two nights before the sapling
W = world(); R = new Regrow({ world: W, trees: [[5, 5, 4]], groundTop: () => 4, B, ground: [B.grass], build, tuning: { saplingNights: 2, treeNights: 1 } });
R.felled(5, 4, 5); R.dusk(); R.dawn(); R.grow(); const one = W.get(5, 4, 5); R.dusk(); R.dawn(); R.grow();
C.tuningNights = one === 0 && W.get(5, 4, 5) === B.log;

C.crossDawn = crossed(5.9, 6.05, 6) && !crossed(6.05, 6.1, 6) && crossed(23.9, .1, 0) && !crossed(5, 17.9, 6) && crossed(19.4, 19.6, 19.5);

// taller trunks on an old island: whole trees are raised by 2, a felled spot and a tree with a wall beside it are left alone
{ const W = world(); const tb = (W, x, y0, z, h) => { for (let y = 0; y < h; y++) W.set(x, y0 + y, z, B.log); for (let dy = -2; dy <= 1; dy++){ const r = dy === 1 ? 1 : 2; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (!W.get(x + dx, y0 + h + dy, z + dz)) W.set(x + dx, y0 + h + dy, z + dz, B.leaves); } };
  tb(W, 4, 4, 4, 3); tb(W, 11, 4, 4, 4); tb(W, 4, 4, 11, 3); W.set(5, 4, 11, B.planks); for (let y = 4; y < 8; y++) W.set(11, y, 4, 0);   // (11,4) felled, its crown floats; (4,11) has a wall
  const n = liftTrees({ world: W, trees: [[4, 4, 3], [11, 4, 4], [4, 11, 3]], groundTop: () => 4, B, ground: [B.grass], build: (W, x, y0, z, h) => tb(W, x, y0, z, h + 2), oldH: h => h, newH: h => h + 2, skip: new Set() });
  C.liftRaisesWholeTree = n === 1 && [4, 5, 6, 7, 8].every(y => W.get(4, y, 4) === B.log) && W.get(4, 9, 4) === B.leaves && W.get(6, 5, 4) === 0;
  C.liftLeavesFelledCrown = W.get(11, 8, 4) === B.leaves && W.get(12, 6, 4) === B.leaves && W.get(11, 6, 4) === 0;
  C.liftSkipsBuiltNextTo = [4, 5, 6].every(y => W.get(4, y, 11) === B.log) && W.get(4, 7, 11) === B.leaves;
  C.liftOnlyOnce = liftTrees({ world: W, trees: [[4, 4, 3]], groundTop: () => 4, B, ground: [B.grass], build: () => { throw 0; }, oldH: h => h + 2, newH: h => h + 2 }) === 0; }

// a tree on a slope: the uphill neighbour's ground is higher than the foot, which is not building
{ const W = world(); for (let z = 0; z < N; z++) W.set(6, 4, z, B.grass);   // column x=6 is one block higher
  const R = new Regrow({ world: W, trees: [[5, 5, 3]], groundTop: (x) => x === 6 ? 5 : 4, B, ground: [B.grass], build, tuning: { saplingNights: 1, treeNights: 1 } });
  R.felled(5, 4, 5); R.dusk(); R.dawn(); R.grow(); C.slopeRegrows = R.look(5, 5) === 'sapling';
  W.set(6, 5, 5, B.planks); C.slopeBuiltStillBlocks = R.look(5, 5) === 'blocked'; }

const bad = Object.entries(C).filter(([, v]) => !v);
console.log(Object.entries(C).map(([k, v]) => (v ? 'ok   ' : 'FAIL ') + k).join('\n'));
process.exit(bad.length ? 1 : 0);
