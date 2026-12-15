// Ores grow back on the island (engine/world/ore-regrow.js), on a small fake world, no browser. Run: node tests/ore-regrow.test.mjs
import { OreRegrow } from '../engine/world/ore-regrow.js';
const B = { stone: 2, planks: 5, coal_ore: 30, iron_ore: 31, copper_ore: 32, silver_ore: 33, diamond_ore: 34 }, N = 16, H = 8;
function world(){ const c = new Uint8Array(N * N * H), i = (x, y, z) => (y * N + z) * N + x, ok = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < N && z < N && y < H;
  const W = { get: (x, y, z) => ok(x, y, z) ? c[i(x, y, z)] : 0, set: (x, y, z, b) => { if (!ok(x, y, z)) return false; c[i(x, y, z)] = b; } };
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) for (let y = 0; y < 5; y++) W.set(x, y, z, B.stone); return W; }
const T = { ironNights: 2, copperNights: 2, silverNights: 3, diamondNights: 5, ironCap: 4, copperCap: 4, silverCap: 2, diamondCap: 1, seamSec: 180 };
const make = (W, saved) => new OreRegrow({ world: W, B, seams: [[8, 8]], tuning: T, saved });
const dig = (W, R, x, y, z) => { const was = W.get(x, y, z); W.set(x, y, z, 0); return R.mined(x, y, z, was); };
const night = (R, s) => { R.dusk(); R.dawn(); return R.grow(s); };
const C = {};

let W = world(); W.set(2, 2, 2, B.iron_ore); let R = make(W);
C.ironRemembered = dig(W, R, 2, 2, 2);
C.stoneNotRemembered = !dig(W, R, 3, 2, 2);
C.notBackBeforeNight = (R.dawn(), R.grow().length === 0 && W.get(2, 2, 2) === 0);
night(R); C.notBackAfterOneNight = W.get(2, 2, 2) === 0;
const cells = night(R); C.ironBackAfterTwoNights = W.get(2, 2, 2) === B.iron_ore && R.cells.size === 0;
C.changeReported = cells.length === 1 && cells[0].join() === [2, 2, 2, B.iron_ore].join();

// each ore keeps its own number of nights
W = world(); R = make(W); W.set(1, 1, 1, B.diamond_ore); W.set(1, 2, 1, B.silver_ore); dig(W, R, 1, 1, 1); dig(W, R, 1, 2, 1);
for (let i = 0; i < 3; i++) night(R);
C.silverAfterThree = W.get(1, 2, 1) === B.silver_ore && W.get(1, 1, 1) === 0;
night(R); C.diamondNotAtFour = W.get(1, 1, 1) === 0; night(R); C.diamondAtFive = W.get(1, 1, 1) === B.diamond_ore;

// a cap per sunrise: only one diamond a morning, the oldest first; the next waits for the next sunrise
W = world(); R = make(W); for (let x = 0; x < 3; x++){ W.set(x, 1, 5, B.diamond_ore); dig(W, R, x, 1, 5); }
for (let i = 0; i < 5; i++) night(R);
C.oneDiamondPerSunrise = [0, 1, 2].filter(x => W.get(x, 1, 5) === B.diamond_ore).length === 1 && W.get(0, 1, 5) === B.diamond_ore;
night(R); C.nextDiamondNextSunrise = W.get(1, 1, 5) === B.diamond_ore && W.get(2, 1, 5) === 0;
W = world(); R = make(W); for (let x = 0; x < 6; x++){ W.set(x, 2, 6, B.iron_ore); dig(W, R, x, 2, 6); }
night(R); night(R); C.fourIronPerSunrise = [0, 1, 2, 3, 4, 5].filter(x => W.get(x, 2, 6) === B.iron_ore).length === 4;

// a player standing there: it waits, then appears once they step away
W = world(); R = make(W); W.set(4, 2, 4, B.copper_ore); dig(W, R, 4, 2, 4); night(R);
night(R, (x, y, z) => x === 4 && z === 4); C.waitsForPlayer = W.get(4, 2, 4) === 0 && R.pending.length === 1;
R.grow(); C.growsWhenFree = W.get(4, 2, 4) === B.copper_ore;

// built in: never replaced, comes back once the cell is empty again
W = world(); R = make(W); W.set(5, 2, 5, B.iron_ore); dig(W, R, 5, 2, 5); W.set(5, 2, 5, B.planks); night(R); night(R);
C.builtNotReplaced = W.get(5, 2, 5) === B.planks && R.cells.size === 1;
W.set(5, 2, 5, 0); night(R); C.backWhenEmptied = W.get(5, 2, 5) === B.iron_ore;

// coal seam: back after seamSec seconds of play, not through the night; only the seam cells, not coal a player placed elsewhere
W = world(); R = make(W); W.set(8, 4, 8, B.coal_ore); W.set(9, 4, 9, B.coal_ore);
C.seamRemembered = dig(W, R, 8, 4, 8); C.placedCoalIgnored = !dig(W, R, 9, 4, 9);
night(R); night(R); C.seamNotByNight = W.get(8, 4, 8) === 0;
R.tick(179); C.seamNotEarly = W.get(8, 4, 8) === 0;
R.tick(1, (x, y, z) => x === 8 && z === 8); C.seamWaitsForPlayer = W.get(8, 4, 8) === 0;
const sc = R.tick(.1); C.seamBack = W.get(8, 4, 8) === B.coal_ore && sc.length === 1 && R.seam.size === 0;

// save and load keep the waiting cells, their nights and the seam timer
W = world(); R = make(W); W.set(2, 2, 2, B.iron_ore); W.set(8, 4, 8, B.coal_ore); dig(W, R, 2, 2, 2); dig(W, R, 8, 4, 8); night(R); R.tick(100);
const R2 = make(W, JSON.parse(JSON.stringify(R.save())));
night(R2); C.loadKeepsNights = W.get(2, 2, 2) === B.iron_ore;
R2.tick(79); C.loadKeepsSeamTime = W.get(8, 4, 8) === 0; R2.tick(1); C.seamAfterLoad = W.get(8, 4, 8) === B.coal_ore;

// mining the same cell twice keeps one waiting entry (never more ore than the island had)
W = world(); R = make(W); W.set(3, 3, 3, B.iron_ore); dig(W, R, 3, 3, 3); W.set(3, 3, 3, B.iron_ore); dig(W, R, 3, 3, 3); C.oneEntryPerCell = R.cells.size === 1;

const bad = Object.entries(C).filter(([, v]) => !v);
console.log(Object.entries(C).map(([k, v]) => (v ? 'ok   ' : 'FAIL ') + k).join('\n'));
if (bad.length){ console.log(bad.length + ' failed'); process.exit(1); } else console.log('all ' + Object.keys(C).length + ' passed');
