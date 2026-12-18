// The home island, version 5 (96 x 96 cells), Layout A "Spoon-Tail Cove". Pure data and terrain maths: no three.js, no DOM, no file reads,
// so node can test it (tests/island-layout.test.mjs). Design: design/island-v5/island-design.md (+ island-review.md, which wins), spec
// docs/superpowers/specs/2026-12-04-home-island-v5-design.md. Cells are (x, z); north is -z. Rectangles are inclusive [x0, x1, z0, z1].
// Yaw convention as in home-island.js: 0 = +z (south), PI = north, PI / 2 = east.

// 24 x 24 tiles, each 4 x 4 cells (top left = x0, z0). ~ sea . beach g grass h hill M high rock c cliff m meadow w creek o pond
// S pier (reads as sea) Y boatyard B Beaver = bridge tile (creek) R Rabbit and Turtle F Fox N Nini I Bolt P Pip V view x wild ground, 1-5 cat stops.
const MAP = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~.....~~~~~~~~~~~~~~~~',
  '~~~~.kkkkkk.~~~~~~~~~~~~~~',
  '~~~~.kkkkkkk.~~~~~~~~~~~~~',
  '~~~~.kkkkkkk..~~~~~~~~~~~~',
  '~~~..hkkkkk.~~~~~~~~~~~~~~',
  '~~.ghhMMMkk..~~~~~~~~~~~~~',
  '~~chxMMVMMhhg..~~~~~~~~~~~',
  '~.chMMMMMMhgggg...~~~~~~~~',
  '~.chhMMMMhhwgggghhgggg.~~~',
  '~.chhhMMNhhwggghffffff.~~~',
  '~~.ghhRhhhwwggghffffff.~~~',
  '~~.gghhhhgwgggghffffff.~~~',
  '~~~.ggggggwgggg3ooPhg.~~~~',
  '~~~.ggggg2wgggggoohh.~~~~~',
  '~~~~.ggggwgggggggFI.~~~~~~',
  '~~~~.gggB=gmmmmmmgg.~~~~~~',
  '~~~~.gggwwgmmmmmmgg.~~~~~~',
  '~~~.gxggwggmmmmmmggg.~~~~~',
  '~~~.gggwwggmmmmmmgggg5~~~~',
  '~~~~..gw4ggmmmmmmggY.~~~~~',
  '~~~~~~wwgggmmmmmmg..~~~~~~',
  '~~~~~~~~...ggggg..~~~~~~~~',
  '~~~~~~~~~~~...1.~~~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~~~'
];

const MAP_V5 = [   // the v5 map (96 x 96), kept only so the tree scatter walks the same cells in the same order and old trees stay where they are
  '~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~....~~~~~~~~~~~~~~~',
  '~~~..hhhh..~~~~~~~~~~~~~',
  '~~.ghhMMMhh..~~~~~~~~~~~',
  '~~chxMMVMMhhg..~~~~~~~~~',
  '~.chMMMMMMhgggg...~~~~~~',
  '~.chhMMMMhhwgggghh..~~~~',
  '~.chhhMMNhhwggghhhhg.~~~',
  '~~.ghhRhhhwwggghhhhhgc~~',
  '~~.gghhhhgwgggghhhxhgc~~',
  '~~~.ggggggwgggg3ooPh.~~~',
  '~~~.ggggg2wgggggoohh.~~~',
  '~~~~.ggggwgggggggFI.~~~~',
  '~~~~.gggB=gmmmmmmgg.~~~~',
  '~~~~.gggwwgmmmmmmgg.~~~~',
  '~~~.gxggwggmmmmmmggg.~~~',
  '~~~.gggwwggmmmmmmgggg5~~',
  '~~~~..gw4ggmmmmmmggY.~~~',
  '~~~~~~wwgggmmmmmmg..~~~~',
  '~~~~~~~~...ggggg..~~~~~~',
  '~~~~~~~~~~~...1.~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~',
  '~~~~~~~~~~~~~S~~~~~~~~~~'
];

export const LAYOUT = {
  size: 104, height: 24, ver: 5, summit: [30, 30], map: MAP,
  spawn: [54, 102], spawnFace: Math.PI,
  pier: [52, 55, 96, 103], berth: [56, 59, 97, 101], boardwalk: [[54, 55, 90, 95]],
  beachPlaza: [62, 79, 92, 100],   // island v5 beach plaza (v5 cells z 84-92), moved 8 rows south with v6
  /* the sand round the plaza (owner 2026-12-16: "the beach doesn't carry on to the fishing spot"): the plaza was a square of sand set in the sea,
     joined to the island only along its north-west edge, with a sea inlet between it and the east beach. These cells fill the inlet and round
     its corners into a curved shore: east up to the boatyard beach, west toward the pier (clear of the trade boat's berth), and a row of sand
     either side of the jetty's foot so the jetty runs out of the beach. */
  beachShore: [[72, 79, 88, 91], [80, 80, 88, 97], [81, 81, 89, 95], [82, 82, 90, 93], [61, 61, 96, 98], [63, 67, 101, 101], [74, 78, 101, 101]],
  meadow: [44, 67, 64, 87], forest: [18, 31, 42, 59], pond: [64, 71, 52, 59],
  bridge: { span: [36, 39, 66, 67], approaches: [[34, 35, 66, 67], [40, 41, 66, 67]] },
  hosts: {
    // deck: the levelled part of the plot that carries the painted ground artwork (design/npc-plots, owner picks Fox A and Beaver A, 2026-12-09)
    sing:   { plot: [17, 27, 69, 78], at: [22, 74], face: Math.PI / 2, kart: [24.15, 72.95], floor: [21, 23, 75, 77], deck: [17, 27, 69, 78], deckTop: 5, art: [19, 26, 70, 77],
              lap: [22, 73.5, 2.15, 2.95, 1.88],
              trees: [[21, 66, 5], [16, 74, 4]] },   // a few trees set back from the yard, uneven on purpose (owner 2026-12-09); the south stays open for the camera   // centre line of the painted oval: centre x, z, half width, half length, corner radius (the fixed kart drives it),
    beaver: { plot: [30, 35, 63, 67], at: [33, 65], face: Math.PI / 2, floor: [33, 35, 65, 67], deck: [32, 35, 63, 65], deckTop: 4, hut: [34.25, 64.5] }
  },
  sites: { mole: [32, 35, 40, 43], pangolin: [74, 77, 60, 63], frog: [72, 75, 52, 55] },
  rabbitTurtle: { plot: [23, 29, 44, 49], arch: [26, 50], ledge: [73, 75, 76, 78], oldLedge: [52, 54, 72, 74] },   // ledge: the rock TurBot's head landed on (owner 2026-12-16: one part up high, built up to; 2026-12-17: away from the code yard; 2026-12-18 option A: out of the open meadow to the east woods' edge beside the boatyard trail, a mossy stepped outcrop, design notes side-session rock-spot). oldLedge: where it stood on 17 Dec, cleared from saved islands
  yard: { slip: [75, 87, 81, 85], frame: [78, 82], dockEnd: [86, 82] },
  warpCube: { at: [54, 59], plot: [52, 56, 57, 61], spawn: [54, 62.5], face: Math.PI },   /* the save/warp cube (owner 2026-12-10): on the grass beside the centre crossroads, north of the meadow; spawn = on the path looking north at it (new players start here). v6: 8 rows south like everything else */
  catPads: [[72, 102], [38, 58], [62, 54], [34, 82], [85, 78]],   // each is the centre of a protected 3 x 3 (stop 1 moved off the arrival pier onto the beach jetty, owner 2026-12-10); v6 cells (v5 z + 8)
  /* fishing stop 1 (owner 2026-12-10, option B, design/fishing/deck/deck.md): a timber jetty flush with the sand (deck top y 1), entered from the beach plaza
     across its whole north edge. Along its south water edge: basket stall, Fishy Cat, fish-board post, child; rows z101-102 stay clear; the child casts east. */
  jetty: { deck: [68, 73, 101, 103], stall: [69, 103], cat: [70, 103], post: [72, 103], stand: [73, 103], castRow: true },
  /* fishing stops 2-5 (owner 2026-12-10): a small 2 x 2 timber platform at the water edge, one row on the bank and one over the water, flush with the bank.
     The fish-board post stands on its land-side corner, the child on the water-side cell diagonal to it, facing open water. Index = fishing stop. v6 cells (v5 z + 8). */
  platforms: [null,
    { deck: [39, 40, 57, 58], post: [39, 57], stand: [40, 58] },    // creek: west bank, out over the creek
    { deck: [65, 66, 59, 60], post: [66, 60], stand: [65, 59] },    // pond: south bank, out over the pond (the north bank is under a tree)
    { deck: [31, 32, 81, 82], post: [32, 81], stand: [31, 82] },    // river mouth: east bank, out over the creek mouth
    { deck: [87, 88, 77, 78], post: [87, 77], stand: [88, 78] }],   // outer beach: out over the sea
  // turn points [x, z]; every leg is 2 cells wide (x..x+1, z..z+1). Routes stay on land: the pier deck and the dock end are built over water later.
  routes: {
    arrival:  [[54, 95], [54, 90]],
    westLeg:  [[54, 90], [42, 90], [42, 66], [34, 66]],             // over Beaver's bridge (the span cells stay water)
    forest:   [[34, 66], [30, 66], [30, 50], [26, 50]],
    loop:     [[26, 50], [22, 50], [22, 56], [30, 56], [30, 50], [26, 50]],
    longLink: [[42, 66], [42, 62], [50, 62]],
    longWay:  [[50, 62], [50, 34], [42, 34], [42, 40], [38, 40], [38, 48], [30, 48], [30, 50]],   // review fix 2: round the creek head through the hills
    lookout:  [[30, 50], [30, 42], [28, 42], [28, 38], [20, 38], [20, 32], [30, 32], [30, 30]],
    yard:     [[54, 90], [70, 90], [70, 82], [82, 82]],
    pondLink: [[70, 82], [70, 66], [62, 66], [62, 54]],
    join:     [[62, 62], [50, 62]],
    foxLink:  [[30, 66], [26, 66], [26, 70]]                         // brick spur from the forest path into Zoomy's launch yard (design/npc-plots)
  },
  // v6 (owner 2026-12-09, monster zones: map B, volcano B, corn A, creek B; design/zones): the island grew 8 rows north and 8 columns east (104 x 104).
  // Every place above moved 8 cells south with the new rows; nothing moved on the ground.
  // The volcano: a cone north of the lookout, a crater of lava on top and a lava stream down its south-east flank into a little pool; coal on the flanks.
  volcano: { peak: [32, 14], crater: 1.6, rim: 3, stream: [[33, 16], [33, 18], [36, 18], [36, 21], [38, 21], [38, 23]], pool: [38, 39, 23, 24],
             coal: [[26, 16], [27, 20], [39, 11], [41, 16]], lair: [28, 31, 17, 20] },
  // the mine portal (owner pick D7A 2026-12-10, design/mine): a flat grass pad beside Uncle Buffy's lot (x40-45 z27-30) with the timber arch, and a short trail down to the Long Way at z34
  mine: { pad: [46, 49, 28, 31], trail: [46, 49, 32, 33], clear: [42, 53, 25, 36], rock: [41, 54, 18, 28],   /* rock: the mountain round the gate cannot be dug or built on (owner 2026-12-16) */ arch: [47.5, 28], ring: [47.5, 29.2] },   /* owner 2026-12-16: a clear, wide way in: the trail is as wide as the pad, and no tree trunk stands in `clear` (canopies reach 2 cells) */   /* pad clear of the beach row z27; the arch stands on the level row z28 (top 4), its ring on the level row z29 (top 5) */
  // the corn field (owner 2026-12-09, kept simple): a fence round it with a gate north and south, the scarecrow training dummy in a clearing
  // in the middle (it stands where four cells meet: scarecrow is the cell north-west of that point), and north-south rows of corn all
  // round it, one row every 3 cells (two-cell aisles to walk and fight in). Free corn for anyone; the corn critters live in the aisles.
  // smaller again (owner: "a bit too big", and corn should not sit right on the beach): grass all round it, the east coast pushed out 8 cells
  // corn like a real field (owner 2026-12-09): two rows side by side, then a one-cell aisle; a lane from each gate to the scarecrow stays open
  field: { rect: [67, 84, 42, 49], rows: [68, 84, 42, 49], every: 3, scarecrow: [75, 45], clear: [73, 78, 44, 47], lane: [75, 76, 42, 49], around: [[64, 87, 40, 51], [85, 99, 34, 55]], plaza: [74, 77, 44, 47], gates: [[75, 76, 42, 42], [75, 76, 49, 49]], lair: [79, 84, 42, 49],
    trees: [[88, 38, 4], [93, 40, 5], [90, 44, 4], [94, 49, 4], [87, 51, 5], [66, 38, 4], [80, 38, 5], [70, 39, 4]],   // a few trees on the new grass round it
    props: { hay: [[72.3, 51, 0, .08], [73.4, 51.1, 0, -.05], [72.85, 51.05, 1, .5], [70.6, 51.3, 0, 1.25],   // bales [x, z, level, turn]: in small groups, some stacked
      [79.4, 40.7, 0, 1.57], [80.5, 40.8, 0, 1.62], [80, 40.75, 1, 1.6], [86.6, 47.4, 0, 1.5], [86.6, 48.5, 0, 1.6], [65.5, 44.6, 0, .35], [88.2, 42.6, 0, -.3]], crates: [[86, 44], [86, 45]], bushes: [[65, 41], [65, 50], [89, 41], [92, 46], [91, 50], [85, 40], [69, 51], [82, 51]] } },
  // the upper creek (north of Beaver's bridge) is knee deep and one cell wider each side; it steps down to the old bed just above the bridge
  shallow: { bed: 4, water: 4.6, widen: 1 },
  // monster zones (Ragnarok style): each kind lives and respawns at random spots inside its own zone. The cells come from zoneCells() below.
  zones: { moss: { rect: [18, 31, 42, 59], lair: [18, 21, 44, 47] }, lava: { lair: [28, 31, 17, 20] }, corn: { lair: [79, 84, 42, 49] }, water: { lair: [40, 43, 44, 47] } },
  spawners: [],
  // where the five v5 spawners stood: trees never grow there, so the old tree scatter stays put (treeCells)
  treeSkip: [[16, 30], [56, 38], [74, 44], [60, 44], [74, 70]]
};

const SIZE = LAYOUT.size;
const idx = (x, z) => z * SIZE + x;
const inB = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
const inPlaza = (x, z) => inRect(LAYOUT.beachPlaza, x, z);
const inShore = (x, z) => LAYOUT.beachShore.some(r => inRect(r, x, z));
const inBoardwalk = (x, z) => LAYOUT.boardwalk.some(r => inRect(r, x, z));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// tile letter -> kind
const KIND_OF = {
  '~': 'sea', S: 'sea', '.': 'beach', 1: 'beach', 4: 'beach', 5: 'beach', Y: 'beach',
  g: 'land', x: 'land', B: 'land', F: 'land', P: 'land', 2: 'land', 3: 'land',
  h: 'hill', R: 'hill', N: 'hill', I: 'hill', M: 'rock', V: 'rock', c: 'cliff', m: 'meadow',
  w: 'creek', '=': 'creek', o: 'pond', k: 'volcano', f: 'field'
};
const tileChar = (x, z) => (inB(x, z) ? MAP[z >> 2][x >> 2] : '~');

const [pondStepX, pondStepZ] = [64, 54];   // v5 [64, 46], 8 rows south in v6

// hand fills on top of the tile map: the beach behind Zoomy's start light became grass, and the sea in front became new sand (owner 2026-12-09)
const FILLS = [[[16, 19, 60, 71], 'land'], [[12, 15, 60, 71], 'beach'],
  [[88, 95, 36, 51], 'land'], [[84, 95, 52, 53], 'land'], [[96, 99, 36, 55], 'beach'], [[84, 95, 54, 55], 'beach']];   // the corn field's coast moved out east, grass between it and the sand (owner 2026-12-09)
function baseKind(x, z) {
  if (!inB(x, z) || inRect(LAYOUT.pier, x, z)) return 'sea';
  if (inPlaza(x, z) || inShore(x, z)) return 'beach';
  if (x === pondStepX && z === pondStepZ) return 'land';
  for (const [r, k] of FILLS) if (inRect(r, x, z)) return k;
  const k = KIND_OF[tileChar(x, z)] || 'sea';
  return k === 'field' && !inRect(LAYOUT.field.rect, x, z) ? 'land' : k;   // the old, bigger field's edge is grass now
}
let WIDE = new Set();   // land cells beside the upper creek that became creek (filled in once the routes and plots are known, below)
export function cellKind(x, z) { return WIDE.has(x + ',' + z) ? 'creek' : baseKind(x, z); }
// the upper creek: north of Beaver's bridge it is knee deep; the last cells above the bridge step down to the old bed
export const upperCreek = (x, z) => cellKind(x, z) === 'creek' && z < LAYOUT.bridge.span[2] - 2;
export const isWater = (x, z) => { const k = cellKind(x, z); return k === 'sea' || k === 'creek' || k === 'pond'; };

// ---- routes: the 2 x 2 blocks along every leg, and the centre-line walk used for grading ----
const SPAN = LAYOUT.bridge.span;
const inSpan = (x, z) => inRect(SPAN, x, z);
function walkRoute(pts) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    let x = x0, z = z0;
    for (;;) { const l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== z) out.push([x, z]); if (x === x1 && z === z1) break; x += dx; z += dz; }
  }
  return out;
}
// a leg is 2 cells wide across and runs its inclusive length along (the arrival leg is x54-55, z82-87); every turn and route end adds a 2 x 2
const routeRects = [];
Object.values(LAYOUT.routes).forEach(pts => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], vertical = a[0] === b[0];
    routeRects.push(vertical ? [a[0], a[0] + 1, Math.min(a[1], b[1]), Math.max(a[1], b[1])] : [Math.min(a[0], b[0]), Math.max(a[0], b[0]), a[1], a[1] + 1]);
  }
  pts.slice(1).forEach(([x, z]) => routeRects.push([x, x + 1, z, z + 1]));
});

// ---- protected cells: no digging, no placing ----
const wetRects = [];
for (let tz = 0; tz < MAP.length; tz++) for (let tx = 0; tx < MAP[0].length; tx++) { const k = KIND_OF[MAP[tz][tx]]; if (k === 'creek' || k === 'pond') wetRects.push([tx * 4, tx * 4 + 3, tz * 4, tz * 4 + 3]); }
const padRect = ([x, z]) => [x - 1, x + 1, z - 1, z + 1];
export const archFeet = ([x, z]) => [[x, z - 1], [x, z + 2]];
const DECKS = [LAYOUT.jetty.deck, ...LAYOUT.platforms.filter(Boolean).map(p => p.deck)];
const within = (a, b) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
export const PROTECTED = [
  LAYOUT.pier, LAYOUT.berth, ...LAYOUT.boardwalk,
  ...routeRects,
  ...Object.values(LAYOUT.hosts).flatMap(h => [h.plot, h.floor]),
  ...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot, LAYOUT.rabbitTurtle.ledge,
  ...archFeet(LAYOUT.rabbitTurtle.arch).map(([x, z]) => [x, x, z, z]),
  LAYOUT.bridge.span, ...LAYOUT.bridge.approaches,
  ...wetRects, LAYOUT.yard.slip, ...LAYOUT.catPads.map(padRect),
  LAYOUT.mine.pad, LAYOUT.mine.trail, LAYOUT.mine.rock,
  LAYOUT.warpCube.plot,
  ...DECKS   // the fishing jetty and platforms: walkable, never dug or built over (like the pier deck)
];
/* the upper creek widens one cell each side, but never next to a fishing deck: the platform keeps a dry bank to walk onto it */
{ const nearDeck = (x, z) => DECKS.some(d => x >= d[0] - 1 && x <= d[1] + 1 && z >= d[2] - 1 && z <= d[3] + 1);
  const busy = (x, z) => PROTECTED.some(r => inRect(r, x, z)) || nearDeck(x, z), w = LAYOUT.shallow.widen, add = new Set();
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (baseKind(x, z) !== 'creek' || z >= LAYOUT.bridge.span[2] - 2) continue;
    for (let dz = -w; dz <= w; dz++) for (let dx = -w; dx <= w; dx++) { const nx = x + dx, nz = z + dz, k = baseKind(nx, nz);
      if ((k === 'land' || k === 'hill' || k === 'meadow') && !busy(nx, nz) && nz < LAYOUT.bridge.span[2] - 2) add.add(nx + ',' + nz); }
  }
  WIDE = add; }
// the open sea is free to build in (owner 2026-12-08); paths and key places stay protected
export const locked = (x, z) => WIDE.has(x + ',' + z) || PROTECTED.some(r => inRect(r, x, z)) || LAVA_LOCK(x, z) || inRect(LAYOUT.field.rect, x, z);   // the corn field cannot be dug or built on (its corn can still be picked and watered)
// lava and the ring of cells around it cannot be dug or built on, so the stream never spills and its banks always lead out
const LAVA_LOCK = (x, z) => { if (!LAVA_BUILT) return false; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (lavaAt(x + dx, z + dz)) return true; return false; };
let LAVA_BUILT = false;
/* the cells protected before the fishing jetty and platforms came (2026-12-10). In a game the deck cells are locked one by one instead
   (home-island.js deckLocked): a player's build or hole from an older save stays theirs to dig, and the deck skips that cell (final review 2, I1) */
const BEFORE_DECKS = PROTECTED.filter(r => !DECKS.includes(r) && !DECKS.some(d => within(r, d)));
export const lockedBase = (x, z) => WIDE.has(x + ',' + z) || BEFORE_DECKS.some(r => inRect(r, x, z)) || LAVA_LOCK(x, z) || inRect(LAYOUT.field.rect, x, z);

// ---- heights, built once ----
const N = SIZE * SIZE;
const TOP = new Uint8Array(N), PATH = new Uint8Array(N), RIPPLE = new Uint8Array(N), LAVA = new Uint8Array(N), COAL = new Uint8Array(N);
const KIND = new Array(N);

(function build() {
  const [sx, sz] = LAYOUT.summit, [vx, vz] = LAYOUT.volcano.peak, cone = (x, z) => clamp(Math.round(17 - 1.05 * Math.hypot(x - vx, z - vz)), 4, 17);   // a round cone, 17 at the peak
  const raw = new Uint8Array(N);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    KIND[idx(x, z)] = cellKind(x, z); const k = baseKind(x, z);   // heights start from the v5 ground: a widened creek cell is cut to its bed later, so the smoothing around it stays as it was
    const d = Math.abs(x - sx) + Math.abs(z - sz);
    raw[idx(x, z)] = k === 'land' || k === 'meadow' ? 5 : k === 'hill' ? clamp(10 - Math.floor(d / 7), 6, 9)
      : k === 'rock' ? clamp(17 - Math.floor(d / 3), 9, 17) : k === 'cliff' ? 8 : k === 'creek' ? 1 : k === 'pond' ? 2
      : k === 'volcano' ? cone(x, z) : k === 'field' ? 5 : 0;
  }
  const kind = (x, z) => (inB(x, z) ? KIND[idx(x, z)] : 'sea');
  const dryHigh = k => k === 'land' || k === 'hill' || k === 'rock' || k === 'cliff' || k === 'volcano';   // the kinds that get smoothed and feathered
  const touches = (x, z, pred, r = 1) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if ((dx || dz) && pred(kind(x + dx, z + dz))) return true; return false; };
  const isSea = k => k === 'sea';
  const isNaturalCoast = (x, z) => !['c', 'M'].includes(tileChar(x, z));
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z);
    if (KIND[i] === 'beach') raw[i] = inPlaza(x, z) || touches(x, z, isSea) ? 1 : touches(x, z, isSea, 2) ? 2 : 3;
  }

  // 2. smoothing: 7 x 7 box mean (outside the map and the sea count as 0), land only
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if (!dryHigh(k)) { TOP[i] = raw[i]; continue; }
    let s = 0;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const nx = x + dx, nz = z + dz; if (inB(nx, nz)) s += raw[idx(nx, nz)]; }
    TOP[i] = isNaturalCoast(x, z) && !locked(x, z) && touches(x, z, isSea) ? 1 : Math.max(k === 'cliff' ? 8 : 4, Math.round(s / 49));
    if (k === 'volcano') TOP[i] = Math.max(TOP[i], raw[i]);   // smoothing blends the cone into the old mountain but never flattens its peak
  }

  // 3. feather the shore from the height of each beach cell
  const beachNearMeadow = (x, z) => KIND[idx(x, z)] === 'beach' && touches(x, z, k => k === 'meadow');
  // Chebyshev distance to the nearest beach bounds the shore band.
  const dist = new Int16Array(N).fill(-1), queue = [];
  for (let i = 0; i < N; i++) if (KIND[i] === 'beach') { dist[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % SIZE, z = (i / SIZE) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (inB(nx, nz) && dist[idx(nx, nz)] < 0) { dist[idx(nx, nz)] = dist[i] + 1; queue.push(idx(nx, nz)); } }
  }
  // Keep the pier connection one step above the low beach at the boardwalk end.
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z);
    if (inBoardwalk(x, z)) {
      TOP[i] = 3;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, nz = z + dz;
        if (kind(nx, nz) === 'beach' && !inBoardwalk(nx, nz)) TOP[i] = Math.min(TOP[i], raw[idx(nx, nz)] + 1);
      }
    }
    else if (beachNearMeadow(x, z) || (KIND[i] === 'beach' && touches(x, z, k => k === 'field'))) TOP[i] = 4;
  }
  {
    const [x0, x1, z0] = LAYOUT.beachPlaza;
    for (let z = z0; z <= z0 + 1; z++) for (let x = x0; x <= x1; x++) {
      if (touches(x, z, isSea)) continue;
      for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx, z - 1)) TOP[idx(x, z)] = Math.max(TOP[idx(x, z)], Math.min(3 - (z - z0), TOP[idx(x + dx, z - 1)] - 1));
    }
    // Ease the west corner into the existing beach while keeping the plaza apron flat.
    for (let dz = -1; dz <= 1; dz++) TOP[idx(x0, z0 + 2)] = Math.max(TOP[idx(x0, z0 + 2)], TOP[idx(x0 - 1, z0 + 2 + dz)] - 1);
  }
  const dryBand = (x, z) => inB(x, z) && dist[idx(x, z)] <= 3 && KIND[idx(x, z)] !== 'sea' && KIND[idx(x, z)] !== 'creek' && KIND[idx(x, z)] !== 'pond';
  const relaxBand = () => {
  for (let changed = true; changed;) {
    changed = false;
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      const i = idx(x, z);
      if (!dryBand(x, z) || !dryHigh(KIND[i]) || PATH[i]) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || !dryBand(x + dx, z + dz)) continue;
        const lim = TOP[idx(x + dx, z + dz)] + 1;
        if (TOP[i] > lim) { TOP[i] = lim; changed = true; }
      }
    }
  }

  };
  relaxBand();

  // 4. path grading: along each route p_i = min_j(h_j + floor(|i - j| / 3)) on the feathered heights, a cut profile that never rises faster
  // than 1 per 3 cells. Where routes share a cell the lowest p wins. The span cells are skipped (they stay water); indexes keep counting over them.
  const hp = new Map();   // centre-line cell index -> graded top
  for (const [name, pts] of Object.entries(LAYOUT.routes)) {
    // Carry the yard grade through the shared pond trail entrance.
    const w = walkRoute(pts), h = w.map(([x, z], i) => (inSpan(x, z) ? null : (name === 'pondLink' && i === 0 ? hp.get(idx(x, z)) : undefined) ?? TOP[idx(x, z)]));
    for (let i = 0; i < w.length; i++) {
      if (h[i] === null) continue;
      let best = h[i];
      for (let j = 0; j < w.length; j++) if (h[j] !== null) best = Math.min(best, h[j] + Math.floor(Math.abs(i - j) / 3));
      const c = idx(w[i][0], w[i][1]);
      hp.set(c, Math.min(hp.get(c) ?? 99, best));
    }
  }
  // the cross cell of each leg cell, and the 2 x 2 at every turn and route end, take the graded value of the centre cell that owns them
  const owners = [];   // [claimed cell, owning centre cell]
  for (const pts of Object.values(LAYOUT.routes)) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const vertical = pts[i][0] === pts[i + 1][0];
      for (const [x, z] of walkRoute([pts[i], pts[i + 1]])) owners.push([vertical ? [x + 1, z] : [x, z + 1], [x, z]]);
    }
    pts.slice(1).forEach(([x, z]) => { for (const [dx, dz] of [[1, 0], [0, 1], [1, 1]]) owners.push([[x + dx, z + dz], [x, z]]); });
  }
  const claim = new Map();
  for (const [[nx, nz], [cx, cz]] of owners) {
    if (!inB(nx, nz) || inSpan(nx, nz) || inSpan(cx, cz)) continue;
    const k = KIND[idx(nx, nz)]; if (k === 'sea' || k === 'creek' || k === 'pond') continue;
    const c = idx(nx, nz); PATH[c] = 1;
    claim.set(c, Math.min(claim.has(c) ? claim.get(c) : 99, hp.get(idx(cx, cz))));
  }
  for (const [c, v] of claim) if (!hp.has(c) && KIND[c] !== 'beach' && !inBoardwalk(c % SIZE, (c / SIZE) | 0)) TOP[c] = Math.min(TOP[c], v);
  for (const [c, v] of hp) { if (KIND[c] !== 'beach' && !inBoardwalk(c % SIZE, (c / SIZE) | 0)) TOP[c] = v; PATH[c] = 1; }

  // 5. no walls beside a path: a dry cell next to a path and more than 2 above it drops to path + 2
  const next = TOP.slice();
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if (PATH[i] || !dryHigh(k)) continue;
    let low = 99;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if ((dx || dz) && inB(nx, nz) && PATH[idx(nx, nz)]) low = Math.min(low, TOP[idx(nx, nz)]); }
    if (low < 99 && TOP[i] > low + 2) next[i] = low + 2;
  }
  TOP.set(next);
  relaxBand();   // path cuts and path-side drops must not leave a step of 2 inside the shore band either
  // the meadow stays exactly 5, so a beach or a path side cell touching it never sits more than 1 below it (centre-line cells keep their cut profile)
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const i = idx(x, z), k = KIND[i];
    if ((k === 'beach' || PATH[i]) && !hp.has(i) && touches(x, z, kk => kk === 'meadow')) TOP[i] = Math.max(TOP[i], 4);
  }

  // Level the plots without raising any shore band cell above its relaxed height.
  for (const r of [...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot]) {
    const ids = []; let sum = 0, cap = Infinity;
    for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) { const k = KIND[idx(x, z)]; if (k === 'sea' || k === 'creek' || k === 'pond') continue; ids.push(idx(x, z)); sum += TOP[idx(x, z)]; }
    for (const i of ids) if (dist[i] <= 3) cap = Math.min(cap, TOP[i]);
    const t = Math.min(cap, Math.round(sum / ids.length)); for (const i of ids) TOP[i] = t;
  }
  relaxBand();

  TOP[idx(pondStepX, pondStepZ)] = 3;   // one step from the pond bed to the trail at top 4
  // host decks are level at a fixed top, so the painted ground artwork lies flat over them
  for (const h of Object.values(LAYOUT.hosts)) { const r = h.deck; if (!r) continue;
    for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) { const k = KIND[idx(x, z)]; if (k !== 'sea' && k !== 'creek' && k !== 'pond') TOP[idx(x, z)] = k === 'beach' ? Math.min(h.deckTop, 4) : h.deckTop; }
    // beach stays 3-4 and the coast keeps 1-block steps: beach touching the deck rises to 4
    for (let z = r[2] - 1; z <= r[3] + 1; z++) for (let x = r[0] - 1; x <= r[1] + 1; x++) if (inB(x, z) && !inRect(r, x, z) && KIND[idx(x, z)] === 'beach') TOP[idx(x, z)] = Math.max(TOP[idx(x, z)], Math.min(h.deckTop, 4)); }

  // fishing x v6 merge: the fishing coast feathers the shore band low, so the ground round a raised host deck ramps back up one block per cell (no 2-block steps)
  for (let pass = 0; pass < 4; pass++) for (const h of Object.values(LAYOUT.hosts)) { const r = h.deck; if (!r) continue;
    for (let z = r[2] - 4; z <= r[3] + 4; z++) for (let x = r[0] - 4; x <= r[1] + 4; x++) { if (!inB(x, z) || inRect(r, x, z)) continue; const i = idx(x, z), k = KIND[i]; if (k === 'sea' || k === 'creek' || k === 'pond' || k === 'beach') continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if ((dx || dz) && inB(nx, nz) && !['sea', 'creek', 'pond'].includes(KIND[idx(nx, nz)])) TOP[i] = Math.max(TOP[i], TOP[idx(nx, nz)] - 1); } } }

  // the volcano (v6): a lava bowl inside a rim at the top, a lava stream stepping down the south-east flank into a small pool
  { const V = LAYOUT.volcano, [px, pz] = V.peak; let top = 0;
    for (let z = pz - 4; z <= pz + 4; z++) for (let x = px - 4; x <= px + 4; x++) if (Math.hypot(x - px, z - pz) <= V.rim) top = Math.max(top, TOP[idx(x, z)]);
    for (let z = pz - 4; z <= pz + 4; z++) for (let x = px - 4; x <= px + 4; x++) { const d = Math.hypot(x - px, z - pz), i = idx(x, z);
      if (d <= V.crater) { TOP[i] = top - 2; LAVA[i] = 1; } else if (d <= V.rim) TOP[i] = top; }
    let last = top - 2;
    for (const [x, z] of walkRoute(V.stream)) { const i = idx(x, z); if (LAVA[i]) continue; last = Math.min(last, TOP[i] - 1); TOP[i] = last; LAVA[i] = 1; }
    const [a, b, c, e] = V.pool; for (let z = c; z <= e; z++) for (let x = a; x <= b; x++) { TOP[idx(x, z)] = Math.min(last, TOP[idx(x, z)] - 1); LAVA[idx(x, z)] = 1; }
    // lava never sits beside a cell more than 2 lower, so it never spills sideways
    for (let z = pz - 6; z <= pz + 14; z++) for (let x = px - 6; x <= px + 12; x++) { const i = idx(x, z); if (!LAVA[i]) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = idx(x + dx, z + dz); if (!LAVA[j] && TOP[j] < TOP[i]) TOP[j] = TOP[i]; } }
    for (const [x, z] of V.coal) COAL[idx(x, z)] = 1; }
  // the mine portal: the pad keeps the hill's gentle natural slope (the coast rule wants 1-block steps this close to the beach); its trail is path
  { const r = LAYOUT.mine.trail; for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) PATH[idx(x, z)] = 1; }
  // ...but never a 2-block step on the pad or trail (the new south-coast rule of 2026-12-16 made one at x48 z30-31): lower any cell more than 1 above a neighbour
  { const [p0, p1, q0] = LAYOUT.mine.pad, q1 = LAYOUT.mine.trail[3], inR = (x, z) => x >= p0 && x <= p1 && z >= q0 && z <= q1;
    for (let pass = 0; pass < 6; pass++) for (let z = q0; z <= q1; z++) for (let x = p0; x <= p1; x++){ const i = idx(x, z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inR(x + dx, z + dz)) TOP[i] = Math.min(TOP[i], TOP[idx(x + dx, z + dz)] + 1); } }
  // the upper creek is knee deep (bed 4, water 4.6) and steps down 3, 2 to the old bed just above Beaver's bridge
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { if (KIND[idx(x, z)] !== 'creek') continue; const s0 = LAYOUT.bridge.span[2];
    TOP[idx(x, z)] = z < s0 - 4 ? LAYOUT.shallow.bed : z < s0 - 3 ? 3 : z < s0 - 2 ? 2 : 1; }
  /* banks hold the water in (owner 2026-12-16: "water with no block round it is not real", the cat's creek platform sat under the water):
     a dry cell beside creek or pond water stands at least one block above that bed, so its top is over the water surface. Banks are not dug (bankLocked).
     The shore where the creek meets the sea keeps its low sand (the coast stays at most 1 over the sea). */
  { const was = TOP.slice(), wetK = k => k === 'sea' || k === 'creek' || k === 'pond';
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const i = idx(x, z), k = KIND[i]; if (wetK(k) || touches(x, z, kk => kk === 'sea')) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (!inB(nx, nz)) continue; const j = idx(nx, nz);
        if (KIND[j] === 'creek' || KIND[j] === 'pond') TOP[i] = Math.max(TOP[i], TOP[j] + 1); } }
    // a cat stop's 3 x 3 of stones that a bank raised rises whole (no dip in the middle of the stones)
    for (const r of LAYOUT.catPads.map(padRect)) { let hi = 0, hit = false; const each = f => { for (let z = r[2]; z <= r[3]; z++) for (let x = r[0]; x <= r[1]; x++) if (!wetK(KIND[idx(x, z)])) f(idx(x, z)); };
      each(i => { hi = Math.max(hi, TOP[i]); if (TOP[i] !== was[i]) hit = true; }); if (hit) each(i => { TOP[i] = hi; }); }
    // no new pits: a dry cell that the raised banks left lower than three of its four dry neighbours comes up to the lowest of them
    for (let pass = 0; pass < 2; pass++) for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) { const i = idx(x, z); if (wetK(KIND[i])) continue;
      let up = 0, up0 = 0, lo = 99; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = idx(x + dx, z + dz); if (wetK(KIND[j])) continue;
        if (TOP[j] > TOP[i]) { up++; lo = Math.min(lo, TOP[j]); } if (was[j] > was[i]) up0++; }
      if (up >= 3 && up0 < 3) TOP[i] = lo; } }

  // ripple sand: map tiles 4, and beach within 6 cells of the creek mouth (a creek cell that touches the sea)
  const mouth = [];
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (KIND[idx(x, z)] === 'creek' && touches(x, z, k => k === 'sea')) mouth.push([x, z]);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (KIND[idx(x, z)] !== 'beach' || inPlaza(x, z)) continue;
    if (tileChar(x, z) === '4' || mouth.some(([mx, mz]) => Math.max(Math.abs(mx - x), Math.abs(mz - z)) <= 6)) RIPPLE[idx(x, z)] = 1;
  }
})();

LAVA_BUILT = true;
export const topAt = (x, z) => (inB(x, z) ? TOP[idx(x, z)] : 0);
/* a bank: a dry cell beside creek or pond water (8 around). Its ground blocks are never dug or swapped (owner 2026-12-16: "blocks beside the water can't be hit,
   so they are the bank"), so the water always has a block beside it and never hangs in the air. Above the ground it is free: trees there are cut, blocks built. */
let BANK = null;
export function bankAt(x, z){ if (!inB(x, z)) return false;
  if (!BANK){ BANK = new Uint8Array(N); const wet = (x, z) => inB(x, z) && (KIND[idx(x, z)] === 'creek' || KIND[idx(x, z)] === 'pond');
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++){ const k = KIND[idx(x, z)]; if (k === 'sea' || k === 'creek' || k === 'pond') continue;
      for (let dz = -1; dz <= 1 && !BANK[idx(x, z)]; dz++) for (let dx = -1; dx <= 1; dx++) if (wet(x + dx, z + dz)){ BANK[idx(x, z)] = 1; break; } } }
  return BANK[idx(x, z)] === 1; }
/* y given: only the bank's own ground (below its laid top) is locked; no y: the whole column (tilling, watering) */
export const bankLocked = (x, z, y) => bankAt(x, z) && (y == null || y < topAt(x, z));
export const isPath = (x, z) => inB(x, z) && PATH[idx(x, z)] === 1;
export const lavaAt = (x, z) => inB(x, z) && LAVA[idx(x, z)] === 1;
export const coalAt = (x, z) => inB(x, z) && COAL[idx(x, z)] === 1;
// the corn field's planted cells: north-south rows in pairs, an aisle after every pair (period `every`), never in the scarecrow's clearing or the gate lane
export function fieldRow(x, z) { const F = LAYOUT.field, [x0] = F.rows;
  return inRect(F.rows, x, z) && (x - x0) % F.every !== F.every - 1 && cellKind(x, z) === 'field' && !inRect(F.clear, x, z) && !inRect(F.lane, x, z); }
// the water surface over a creek or pond cell (shallow creek 4.6, the steps 3.6 / 2.6, the old bed 1.6, the pond 2.6), or null
export const waterTop = (x, z) => { const k = cellKind(x, z); return k === 'creek' || k === 'pond' ? topAt(x, z) + .6 : null; };

// ---- monster zones (v6): the cells each kind may spawn on, at least 1 off any path and 3 off any islander's plot, site or cat stop ----
const BUSY = [...Object.values(LAYOUT.hosts).map(h => h.plot), ...Object.values(LAYOUT.sites), LAYOUT.rabbitTurtle.plot, ...LAYOUT.catPads.map(padRect), LAYOUT.yard.slip, LAYOUT.bridge.span, ...LAYOUT.bridge.approaches];
const nearBusy = (x, z, d) => BUSY.some(r => x >= r[0] - d && x <= r[1] + d && z >= r[2] - d && z <= r[3] + d);
const nearPath = (x, z, d) => { for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) if (isPath(x + dx, z + dz)) return true; return false; };
const nearLava = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (lavaAt(x + dx, z + dz)) return true; return false; };
const ZONE_CELLS = {};
export function zoneCells(kind) {
  if (ZONE_CELLS[kind]) return ZONE_CELLS[kind];
  const F = LAYOUT.field, ok = {
    moss: (x, z, k) => (k === 'land' || k === 'hill') && inRect(LAYOUT.zones.moss.rect, x, z) && !locked(x, z),
    lava: (x, z, k) => k === 'volcano' && !lavaAt(x, z) && !nearLava(x, z) && !coalAt(x, z),
    corn: (x, z, k) => k === 'field' && inRect(F.rows, x, z) && !fieldRow(x, z) && !inRect(F.clear, x, z),
    water: (x, z, k) => k === 'creek' && topAt(x, z) === LAYOUT.shallow.bed
  }[kind];
  const out = [];
  if (ok) for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) if (ok(x, z, cellKind(x, z)) && !nearPath(x, z, 1) && !nearBusy(x, z, 3)) out.push([x, z]);
  return ZONE_CELLS[kind] = out;
}

export function columnAt(x, z) {
  const k = cellKind(x, z), top = topAt(x, z);
  let surface = 'grass';
  if (inPlaza(x, z)) surface = 'sand';
  else if (k === 'creek' || k === 'pond') surface = 'pebble_bed';
  else if (isPath(x, z)) surface = 'packed_trail';
  else if (lavaAt(x, z)) surface = 'lava';
  else if (coalAt(x, z)) surface = 'coal_ore';
  else if (k === 'volcano') surface = 'basalt';
  else if (fieldRow(x, z)) surface = 'farmland';
  else if (inRect(LAYOUT.field.plaza, x, z)) surface = 'ochre_clay';                                   // the scarecrow's round of warm clay
  else if (inRect(LAYOUT.field.clear, x, z) || inRect(LAYOUT.field.lane, x, z)) surface = 'soil';   // trodden earth: the clearing and the lane between the gates
  else if (k === 'rock') surface = top >= 14 ? 'shell_limestone' : 'basalt';
  else if (k === 'cliff') surface = 'basalt';
  else if (k === 'beach') surface = RIPPLE[idx(x, z)] ? 'ripple_sand' : 'chalk_sand';
  else if ((k === 'land' || k === 'hill') && inRect(LAYOUT.forest, x, z)) surface = 'moss_turf';
  // creek banks stay plain grass (owner 2026-12-17: the pale clay blocks beside the river looked wrong)
  return { top, surface, under: 'soil', soilDepth: 2, deep: 'stone' };   // under: 2 blocks of soil, then stone below
}

// ---- trees: deterministic scatter on forest, hill and land cells; never on paths, protected cells, the meadow or beaches ----
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TREE_CANOPY_RADIUS = 2;   // the lower leaf layers can fill every corner
// the v5 island (96 x 96) as v6 sees it: its kinds by its own cells, and the shift into v6 cells (z + dz). Used by the tree scatter and the save migration.
const FILLS5 = FILLS.map(([[a, b, c, d], k]) => [[a, b, c - 8, d - 8], k]);
export const V5 = { size: 96, height: 22, dz: 8,
  kind: (x, z) => { if (x < 0 || z < 0 || x > 95 || z > 95 || inRect([52, 55, 88, 95], x, z)) return 'sea'; for (const [fr, k] of FILLS5) if (inRect(fr, x, z)) return k; return KIND_OF[MAP_V5[z >> 2][x >> 2]] || 'sea'; },
  // v6 columns rebuilt fresh in a migrated save: any whose ground kind changed or whose creek became shallow, and 4 cells around them (the smoothing reaches 3)
  changed() { const out = new Uint8Array(N), raw = new Uint8Array(N);
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const k = cellKind(x, z), k5 = V5.kind(x, z - 8); if (z < 8 || x > 95 || k !== k5 || (k === 'creek' && topAt(x, z) !== 1)) raw[idx(x, z)] = 1; }
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { if (!raw[idx(x, z)]) continue; for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) if (inB(x + dx, z + dz)) out[idx(x + dx, z + dz)] = 1; }
    return out; } };
// no canopy over a fishing deck or the Fishy Cat's stall beside it (fishing x v6 merge, 2026-12-11): the check comes after the rolls, so every other tree keeps its cell
const nearFishDeck = (x, z) => [LAYOUT.jetty.deck, ...LAYOUT.platforms.filter(Boolean).map(p => p.deck)].some(([x0, x1, z0, z1]) => x >= x0 - TREE_CANOPY_RADIUS - 2 && x <= x1 + TREE_CANOPY_RADIUS + 2 && z >= z0 - TREE_CANOPY_RADIUS - 2 && z <= z1 + TREE_CANOPY_RADIUS + 2);
export function treeCells(seed = 7) {
  const r = mulberry32(seed), out = [], taken = new Set();
  const spawnAt = new Set(LAYOUT.treeSkip.map(([x, z]) => x + ',' + z));
  // v6: the old 96 x 96 island is walked first, in the old order and by its old kinds, so every v5 tree keeps its cell (8 rows further south now);
  // the new north and east land comes after. A cell whose ground changed (volcano, corn field, wider creek) simply grows no tree.
  const DZ = V5.dz;
  const cells = [];
  for (let z = 0; z < 96; z++) for (let x = 0; x < 96; x++) cells.push([x, z + DZ, V5.kind(x, z)]);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (z < DZ || x >= 96) cells.push([x, z, cellKind(x, z)]);
  for (const [x, z, k0] of cells) {
    if (k0 !== 'land' && k0 !== 'hill') continue;
    if (FILLS.some(([fr]) => inRect(fr, x, z))) continue;   // hand-filled ground takes no random tree and draws nothing, so the rest of the island keeps its trees
    const roll = r(), hgt = 3 + Math.floor(r() * 3);   // always drawn, so the stream does not depend on the rules below
    const k = cellKind(x, z); if (k !== 'land' && k !== 'hill') continue;
    if (isPath(x, z) || locked(x, z) || inRect(LAYOUT.meadow, x, z) || spawnAt.has(x + ',' + z) || nearFishDeck(x, z)) continue;
    const p = inRect(LAYOUT.forest, x, z) ? .5 : k === 'hill' ? .08 : .05;
    if (roll >= p) continue;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if (taken.has((x + dx) + ',' + (z + dz))) { near = true; break; }
    if (near) continue;
    for (let dz = -TREE_CANOPY_RADIUS; dz <= TREE_CANOPY_RADIUS && !near; dz++) for (let dx = -TREE_CANOPY_RADIUS; dx <= TREE_CANOPY_RADIUS; dx++) if (isPath(x + dx, z + dz)) { near = true; break; }
    if (near) continue;
    taken.add(x + ',' + z); out.push([x, z, hgt]);
  }
  // hand-placed rings (Zoomy's race yard): same rules, and a random tree next to one gives way
  { const R = LAYOUT.field.around; for (let i = out.length - 1; i >= 0; i--) if (R.some(r => inRect(r, out[i][0], out[i][1]))) out.splice(i, 1); }   // round the field only its own hand-placed trees grow
  for (const h of [...Object.values(LAYOUT.hosts), LAYOUT.field]) for (const [x, z, hgt] of h.trees || []) {
    const k = cellKind(x, z); if ((k !== 'land' && k !== 'hill') || isPath(x, z) || locked(x, z)) continue;
    for (let i = out.length - 1; i >= 0; i--) if (Math.max(Math.abs(out[i][0] - x), Math.abs(out[i][1] - z)) <= 1) out.splice(i, 1);
    out.push([x, z, hgt]);
  }
  return out;
}

// the trees of the island: the layout's scatter minus any whose canopy (radius 2) would swallow the Trail Arch
// (and the construction sites, whose fences and boards would otherwise sit under leaves). Moved here from home-island.js (fix6) so it stays pure.
const CLEAR = [(([x, z]) => [x - 4, x + 4, z - 4, z + 5])(LAYOUT.rabbitTurtle.arch), ...Object.values(LAYOUT.sites).map(([x0, x1, z0, z1]) => [x0 - 3, x1 + 3, z0 - 3, z1 + 3]), LAYOUT.mine.clear];   /* and the mine's way in (owner 2026-12-16: nothing in front of the gate) */
export const islandTrees = () => treeCells(7).filter(([x, z]) => !CLEAR.some(r => inRect(r, x, z)));
// ---- Robobit and TurBot (unlock quest, spec 2026-12-02-coding-robots-design §4) ----
// Every place is found from the layout's own anchors (arch, Beaver's bridge, the lookout trail, the mole site), so the spots follow a
// re-drawn island: the robots stand in the rabbit/turtle plot beside the arch; TurBot's three parts lie on dry ground just off a path:
// its shell on the creek bank by Beaver's bridge, its head at the foot of the north-west hills, its feet beside the mole site.
const dryFlat = (x, z) => inB(x, z) && !isWater(x, z) && topAt(x, z) > 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => !inB(x + dx, z + dz) || Math.abs(topAt(x + dx, z + dz) - topAt(x, z)) <= 1);
function nearestCell(x0, z0, ok, R = 8) {
  for (let r = 0; r <= R; r++) { let best = null;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = x0 + dx, z = z0 + dz;
      if (ok(x, z) && (!best || Math.hypot(dx, dz) < best[2])) best = [x, z, Math.hypot(dx, dz)]; }
    if (best) return [best[0], best[1]]; }
  return [x0, z0];
}
const nearWater = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => isWater(x + dx, z + dz) && cellKind(x + dx, z + dz) !== 'sea');
export function robotSpots() {
  const [ax, az] = LAYOUT.rabbitTurtle.arch, P = LAYOUT.rabbitTurtle.plot, inPlot = (x, z) => inRect(P, x, z) && dryFlat(x, z) && !isPath(x, z);
  const [bx0, , bz0] = LAYOUT.bridge.approaches[0], L = LAYOUT.rabbitTurtle.ledge, Q = LAYOUT.pond, F = LAYOUT.field.rect;
  const off = (x, z) => dryFlat(x, z) && !isPath(x, z) && ![...Object.values(LAYOUT.sites), ...LAYOUT.bridge.approaches, LAYOUT.bridge.span, LAYOUT.rabbitTurtle.plot, ...Object.values(LAYOUT.hosts).map(h => [h.plot[0] - 2, h.plot[1] + 2, h.plot[2] - 2, h.plot[3] + 2])].some(r => inRect(r, x, z));   /* 2 cells clear of every islander's plot, so a part never hides in Beaver's workshop */
  const shade = new Set(); for (const [tx, tz] of islandTrees()) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) shade.add((tx + dx) + ',' + (tz + dz));   // a foot never hides under a canopy
  return {
    robobit: [P[0] + 5, P[2] + 3], turbot: [P[0] + 1, P[2] + 3],   // the tinker yard plan (design/npc-coder/scene/lp-yard-topdown.png): TurBot on B4, Robobit on F4
    body: nearestCell(bx0, bz0, (x, z) => off(x, z) && nearWater(x, z)),   // easy: by the creek at Beaver's bridge
    head: [(L[0] + L[1]) >> 1, (L[2] + L[3]) >> 1], high: 'head',             // a challenge: on top of the rock (robot-yard builds it), reached by stacking blocks
    // the four feet, each alone (owner 2026-12-17): the pond's west bank, the corn field's edge, the south meadow, the creek's east bank
    ...Object.fromEntries([[Q[0] - 2, Q[2] + 1, nearWater], [F[0] - 3, F[2] + 2], [56, 84], [47, 56, nearWater]].map(([x, z, w], i) => ['leg' + (i + 1), nearestCell(x, z, (a, b) => off(a, b) && !shade.has(a + ',' + b) && (!w || w(a, b)))]))
  };
}
