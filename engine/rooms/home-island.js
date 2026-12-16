import { TUNING } from '../data/tuning.js';
// The home island, version 5 (96 x 96 cells, Layout A "Spoon-Tail Cove"). All numbers live in island-layout.js (pure data and terrain maths,
// tested without a browser); this file lays them into the voxel world and builds the props. Cells are (x, z); north is -z.
// Yaw: 0 = +z (south), PI = north, PI / 2 = east.
import * as THREE from 'three';
import { propInto } from '../world/props.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOCK } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { rng } from '../core/core.js';
import { buildTradeBoat } from '../world/trade-boat.js';
import { SEA } from '../physics/body.js';
import { LAYOUT, PROTECTED, locked, columnAt, cellKind, isPath, treeCells, waterTop } from './island-layout.js';
export { PROTECTED, locked };

// the keys other files read (size, height, save version, pier, berth, spawn, hosts, spawners, stars) come straight from the layout
export const ISLAND = { size: LAYOUT.size, height: LAYOUT.height, ver: LAYOUT.ver, pier: LAYOUT.pier, berth: LAYOUT.berth, spawn: LAYOUT.spawn,
  bridge: LAYOUT.bridge, hosts: LAYOUT.hosts, spawners: LAYOUT.spawners, stars: [] };   // stars: collectible stars are out for now (owner, 2026-11-26)

const inRect = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
// The trading boat (owner, 2026-12-05) lies along the west side of the pier, its shop counter facing the pier. Cells, from the pier's north-west corner:
// the deck floor is 3 x 6 cells of invisible boat_deck blocks at y 1 (deck surface y 2, one step below the pier deck), walled 2 high round the edge,
// at the counter and at the wheelhouse; a 2-cell gangplank at y 1 joins the deck to the pier. The trader stands on cell `trader`.
const TP = LAYOUT.pier;
export const TRADE_BOAT = { cx: TP[0] - 4, cz: TP[2] + 3, deckY: 2, area: [TP[0] - 6, TP[0] - 1, TP[2], TP[2] + 7], plankZ: TP[2] + 4, trader: [TP[0] - 4, TP[2] + 2], step: .42 };
export function tradeBoatCells(){
  const { cx, cz, plankZ } = TRADE_BOAT, floor = [], wall = [];
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 2; z <= cz + 3; z++) floor.push([x, z]);
  for (let z = cz - 3; z <= cz + 4; z++){ wall.push([cx - 2, z]); if (z !== plankZ) wall.push([cx + 2, z]); }
  for (let x = cx - 1; x <= cx + 1; x++){ wall.push([x, cz - 3]); wall.push([x, cz + 4]); wall.push([x, cz + 2]); wall.push([x, cz + 3]); }
  for (let z = cz - 2; z <= cz; z++) wall.push([cx + 1, z]);
  [[cx + 2, plankZ], [cx + 3, plankZ]].forEach(c => floor.push(c)); wall.push([cx + 3, plankZ - 1], [cx + 3, plankZ + 1]);
  return { floor, wall };
}
// surfaces a block tree may root in (grass, the forest's moss turf and the clay by the creek)
export const TREE_GROUND = [BLOCK.grass, BLOCK.moss_turf, BLOCK.ochre_clay];
// what lies under a surface when it is not soil: bare rock and the creek bed sit on stone, beaches on sand
const UNDER = { basalt: 'stone', shell_limestone: 'stone', pebble_bed: 'stone', chalk_sand: 'sand', ripple_sand: 'sand', lava: 'basalt', coal_ore: 'basalt' };

// the trees of the island: the layout's scatter minus any whose canopy (radius 2) would swallow the Trail Arch
// (and the construction sites, whose fences and boards would otherwise sit under leaves)
const CLEAR = [(([x, z]) => [x - 4, x + 4, z - 4, z + 5])(LAYOUT.rabbitTurtle.arch), ...Object.values(LAYOUT.sites).map(([x0, x1, z0, z1]) => [x0 - 3, x1 + 3, z0 - 3, z1 + 3]), LAYOUT.mine.clear];   /* and the mine's way in (owner 2026-12-16: nothing in front of the gate) */
export const islandTrees = () => treeCells(7).filter(([x, z]) => !CLEAR.some(r => inRect(r, x, z)));

// Fox's quest hints: the nearest tree that really grows near his plot, and a stone block set on the nearest bare grass cell
export function foxSpots(){
  const [fx, fz] = LAYOUT.hosts.sing.at, trees = islandTrees(), taken = new Set(trees.map(t => t[0] + ',' + t[1]));
  const d = (x, z) => Math.hypot(x - fx, z - fz);
  let tree = null; for (const [x, z] of trees) if (TREE_GROUND.includes(BLOCK[columnAt(x, z).surface]) && (!tree || d(x, z) < d(...tree))) tree = [x, z];
  let rock = null;
  for (let z = fz - 9; z <= fz + 9; z++) for (let x = fx - 9; x <= fx + 9; x++) {
    if (cellKind(x, z) !== 'land' || locked(x, z) || isPath(x, z) || columnAt(x, z).surface !== 'grass' || columnAt(x, z).top < 4) continue;
    let clear = true; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (taken.has((x + dx) + ',' + (z + dz))) clear = false;
    if (clear && d(x, z) >= 4 && (!rock || d(x, z) < d(...rock))) rock = [x, z];
  }
  return { tree, rock };
}

// one column of the layout: bedrock, stone (now and then gold), soil, then the surface
function layColumn(W, x, z, r){
  const c = columnAt(x, z), top = c.top; if (!top) return;
  const volcano = cellKind(x, z) === 'volcano', surf = BLOCK[c.surface], under = BLOCK[UNDER[c.surface] || c.under], deep = BLOCK[c.deep];   /* the volcano is dark rock all through, so its lava channel shows no pale stone */
  for (let y = 0; y < top; y++) {
    let b = deep;
    if (y === top - 1) b = surf; else if (y === 0) b = BLOCK.bedrock; else if (y >= top - 1 - c.soilDepth) b = under;
    if (b === BLOCK.stone && r() < .06) b = BLOCK.gold;
    if (volcano && y > 0 && y < top - 1) b = BLOCK.basalt;   // (after the gold roll, so the rest of the island draws the same random numbers as before)
    W.set(x, y, z, b);
  }
}
// an island saved before the corn field was made smaller (owner 2026-12-09): lay the field's corner of the island again from the layout
// (the grass round the field, the east coast pushed out, its trees); nothing was built there yet, the field only came in today
export const FIELD_AREA = [60, 99, 32, 57];
export function relayFieldArea(game, tree){
  const W = game.world, r = rng(91), lock = W.lock; W.lock = null; const [x0, x1, z0, z1] = FIELD_AREA;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++){ for (let y = 0; y < W.H; y++) W.set(x, y, z, 0); layColumn(W, x, z, r); game.deco.clear(x, z); }
  islandTrees().filter(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1).forEach(([x, z, h]) => tree(W, x, z, h, r));
  W.lock = lock;
}
// lays the whole island into the voxel world (a fresh world; saved worlds are loaded instead): bedrock, stone, soil, then the layout's surface
export function buildTerrain(game, tree){
  const W = game.world, N = W.N, r = rng(7), lock = W.lock; W.lock = null;   /* laying the ground is not digging: a lock left from an earlier build (the lava cells are locked) must not drop blocks */
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) layColumn(W, x, z, r);
  addOres(W, r);
  const plank = (x, z) => { const y = W.top(x, z); if (y) W.set(x, y - 1, z, BLOCK.planks); };
  LAYOUT.boardwalk.forEach(([x0, x1, z0, z1]) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) plank(x, z); });
  // the pier deck and the yard slip are planks at y2 over open water (the deck top is 3, level with the beach)
  const [px0, px1, pz0, pz1] = LAYOUT.pier; for (let x = px0; x <= px1; x++) for (let z = pz0; z <= pz1; z++) W.set(x, 2, z, BLOCK.planks);
  const [dx, dz] = LAYOUT.yard.dockEnd; for (let x = LAYOUT.yard.slip[0]; x <= dx + 1; x++) for (let z = dz; z <= dz + 1; z++) if (!W.top(x, z)) W.set(x, 2, z, BLOCK.planks);
  const rock = foxSpots().rock; if (rock) { const y = W.top(rock[0], rock[1]); if (y) W.set(rock[0], y, rock[1], BLOCK.stone); }
  islandTrees().forEach(([x, z, h]) => tree(W, x, z, h, r));
  W.lock = lock;
}
// flowers and grass tufts, only on grass: never on a path, a beach or a protected cell (Deco itself skips anything that is not a grass top)
export function scatter(game, seed = 9, n = 700){ const r = rng(seed), N = game.world.N; for (let i = 0; i < n; i++){ const x = 4 + (r() * (N - 8) | 0), z = 4 + (r() * (N - 8) | 0);
  if (!locked(x, z) && !isPath(x, z) && cellKind(x, z) !== 'beach' && cellKind(x, z) !== 'field') game.deco.add(x, z); }
  if (game.softGrass) game.softGrass.build(seed, (x, z) => !locked(x, z) && !isPath(x, z) && cellKind(x, z) !== 'beach'); }

// the creek and the pond: one flat water quad per cell, .6 above its bed (old creek bed 1 -> 1.6, shallow upper creek 4 -> 4.6, pond 2 -> 2.6)
export function buildWater(game){
  const W = game.world, cells = [];
  for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++) { const y = waterTop(x, z); if (y !== null) cells.push([x, z, y]); }   /* v6: the upper creek is knee deep (4.6) */
  const geo = new THREE.PlaneGeometry(1.02, 1.02); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#2ec4ec', roughness: .2, transparent: true, opacity: .85 }), Math.max(1, cells.length));
  const M = new THREE.Matrix4(); cells.forEach(([x, z, y], i) => { M.makeTranslation(W.wx(x), y, W.wx(z)); m.setMatrixAt(i, M); });
  m.count = cells.length; m.frustumCulled = false; m.receiveShadow = true; m.name = 'water'; game.scene.add(m);
  const falls = buildFalls(W, cells); if (falls) m.add(falls); return m;
}

/* where the creek steps down (4.6 -> 3.6 -> 2.6 -> 1.6) the flat water used to stop at a bare stone step (owner 2026-12-09: 'น้ำมันไม่ต่อเนื่อง').
   Each step face now gets a sheet of falling water with white streaks running down, and a strip of white foam where it lands. */
const fallTex = (draw, w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function buildFalls(W, cells){
  const top = new Map(cells.map(([x, z, y]) => [x + ',' + z, y])), F = TUNING.creekFall, sheet = [], foam = [];
  for (const [x, z, y] of cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const y2 = top.get((x + dx) + ',' + (z + dz)); if (y2 == null || y - y2 < .3) continue;
    const ex = W.wx(x) + dx * .5, ez = W.wx(z) + dz * .5, px = dz !== 0 ? .51 : 0, pz = dx !== 0 ? .51 : 0, h = y - y2, o = .02;   /* edge between the two cells, pushed a hair downstream so it never z-fights the stone */
    const a = [ex - px + dx * o, y, ez - pz + dz * o], b = [ex + px + dx * o, y, ez + pz + dz * o];
    sheet.push([a, b, y2, h]);
    foam.push([ex, ez, y2 + .015, dz !== 0 ? 1 : 0, dz !== 0 ? 0 : 1, dx, dz]); }   /* foam strip on the lower water, against the step: edge point, along-edge axis, downstream axis */
  if (!sheet.length) return null;
  const P = [], U = [], I = []; sheet.forEach(([a, b, y2, h], i) => { const k = i * 4;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], b[0], y2, b[2], a[0], y2, a[2]); U.push(0, 0, 1, 0, 1, -h, 0, -h); I.push(k, k + 2, k + 1, k, k + 3, k + 2, k, k + 1, k + 2, k, k + 2, k + 3); });   /* both faces: seen from above and below the step */
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const streaks = fallTex((x, w, h) => { x.fillStyle = '#5fcdec'; x.fillRect(0, 0, w, h); x.filter = 'blur(1.2px)';   /* long soft streaks, a few brighter, so the sheet reads as falling water, not teeth */
    for (let i = 0; i < 16; i++){ const sx = (i * 23 + (i % 4) * 5) % w, len = h * (.35 + (i * 37 % 50) / 100), y0 = (i * 61) % h, a = .22 + (i % 4) * .1, gr = x.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(235,252,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; for (const o of [0, -h]) x.fillRect(sx, y0 + o, 2.5, len); } }, 64, 128);
  const sheetMat = new THREE.MeshStandardMaterial({ map: streaks, transparent: true, opacity: F.opacity, roughness: .15, side: THREE.DoubleSide, depthWrite: false });
  const sheetMesh = new THREE.Mesh(g, sheetMat); sheetMesh.name = 'creek-falls'; sheetMesh.renderOrder = 2;
  const fp = [], fi = [], fu = [], FW = .51, FD = .42; foam.forEach(([ex, ez, y, ax, az, nx, nz], i) => { const k = i * 4, v = (s, t) => fp.push(ex + ax * s + nx * t, y, ez + az * s + nz * t);
    v(-FW, 0); v(FW, 0); v(FW, FD); v(-FW, FD); fu.push(0, 0, 1, 0, 1, 1, 0, 1); fi.push(k, k + 1, k + 2, k, k + 2, k + 3); });   /* v = 0 at the step, 1 downstream */
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi); fg.computeVertexNormals();
  const bubbles = fallTex((x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++){ const cy = 4 + (i * 13) % (h * .55), r = 3 + i % 4; x.fillStyle = `rgba(255,255,255,${.5 - cy / h * .5})`; x.beginPath(); x.arc((i * 37) % w, cy, r, 0, 7); x.fill(); } }, 64, 64);   /* white at the step, fading downstream, a few bubbles */
  bubbles.wrapT = THREE.ClampToEdgeWrapping;
  const foamMat = new THREE.MeshStandardMaterial({ map: bubbles, transparent: true, opacity: F.foam, roughness: .6, depthWrite: false, side: THREE.DoubleSide });
  const foamMesh = new THREE.Mesh(fg, foamMat); foamMesh.name = 'creek-foam'; foamMesh.renderOrder = 3;
  const grp = new THREE.Group(); grp.name = 'creek-falls'; grp.add(sheetMesh, foamMesh); grp.userData.softAir = true;
  sheetMesh.onBeforeRender = () => { const t = performance.now() / 1000; streaks.offset.y = (t * F.speed) % 1; bubbles.offset.x = (t * .15) % 1; };
  grp.userData.count = sheet.length; return grp;
}

// ---------- props: simple clay shapes, palette from css/brand.css ----------
const C = { leaf: '#6BAF5D', oak: '#B57A4E', oakL: '#E0A86C', bark: '#5A3414', cream: '#F5E6D3', paper: '#FFF8EC', ink: '#3A1F08', sun: '#FFC94D', berry: '#E5484D', teal: '#2FB39E', steel: '#8E99A4' };
const mats = {}; const mat = c => mats[c] || (mats[c] = clay(c));
const box = (g, w, h, d, c, x, y, z) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; g.add(e); return e; };
const cyl = (g, r, h, c, x, y, z, seg = 12, r2 = r) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), mat(c)); e.position.set(x, y, z); e.castShadow = true; g.add(e); return e; };
// a board with two lines of text (drawn on a canvas so Thai renders with the page fonts)
function board(lines, w, h, { bg = C.paper, fg = C.ink } = {}){
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const x = cv.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const n = lines.length, row = 1 / (n + .3);   /* three or more lines: even rows, the first a little bigger (the boat's recipe board) */
  lines.forEach((t, i) => { const s = cv.height * (n === 1 ? .8 : n === 2 ? (i ? .26 : .36) : row * (i ? .62 : .72)); x.font = `700 ${s}px Mitr, Fredoka, Prompt, sans-serif`; x.fillText(t, cv.width / 2, cv.height * (n === 1 ? .52 : n === 2 ? (i ? .74 : .34) : row * (i + .65)), cv.width * .92); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }));
}
// a sign on legs; the text faces +z (south) by default
function sign(lines, w = .88, h = .5, legs = .45){
  const g = new THREE.Group(); [-w * .36, w * .36].forEach(x => cyl(g, .045, legs + h * .5, C.oak, x, (legs + h * .5) / 2, -.03, 8));
  box(g, w + .08, h + .08, .07, C.bark, 0, legs + h / 2, 0); const b = board(lines, w, h); b.position.set(0, legs + h / 2, .04); g.add(b); return g;
}
function rope(g, a, b, sag = .11, c = C.cream, r = .025){
  const mid = a.clone().add(b).multiplyScalar(.5); mid.y -= sag;
  [[a, mid], [mid, b]].forEach(([p, q]) => { const d = q.clone().sub(p), e = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat(c)); e.position.copy(p).add(q).multiplyScalar(.5); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(e); });
}

// a rod between two points (fence rails, spars)
function bar(g, a, b, r, c){ const d = b.clone().sub(a), e = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat(c)); e.position.copy(a).add(b).multiplyScalar(.5); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); e.castShadow = true; g.add(e); return e; }
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const wcol = (game, x, z) => V3(game.world.wx(x), game.world.top(x, z), game.world.wx(z));   // the top of one cell's surface (the arch posts use it: one post is on the levelled plot, one on the path side)

export function buildPier(game){
  const W = game.world, g = new THREE.Group(), wx = i => W.wx(i), V = V3, [x0, x1, z0, z1] = LAYOUT.pier, [bx0, bx1, bz0, bz1] = LAYOUT.berth;
  const posts = [], zs = []; for (let z = z0; z <= z1; z += 2) zs.push(z);
  zs.forEach(z => [[x0, -.3], [x1, .3]].forEach(([x, dx]) => { if (x === x0 && z === TRADE_BOAT.plankZ) return; const pile = (z - z0) % 4 === 0, X = wx(x) + dx, Z = wx(z);
    if (pile){ cyl(g, .12, 2.05, C.bark, X, 2.375, Z); cyl(g, .14, .08, C.oakL, X, 3.44, Z); } else cyl(g, .06, .5, C.oak, X, 3.25, Z, 8);
    posts.push([x, X, Z]); }));
  [x0, x1].forEach(x => { const col = posts.filter(p => p[0] === x); for (let i = 0; i < col.length - 1; i++) if (col[i + 1][2] - col[i][2] < 2.5) rope(g, V(col[i][1], 3.32, col[i][2]), V(col[i + 1][1], 3.32, col[i + 1][2])); });
  [[x0, -.3], [x1, .3]].forEach(([x, dx]) => { const l = new THREE.Group(); box(l, .2, .22, .2, C.sun, 0, .16, 0).material = new THREE.MeshStandardMaterial({ color: C.sun, emissive: '#ffb300', emissiveIntensity: .6, roughness: .5 });
    box(l, .24, .04, .24, C.bark, 0, .03, 0); box(l, .24, .04, .24, C.bark, 0, .29, 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(l, .03, .24, .03, C.bark, a * .1, .16, b * .1)); l.position.set(wx(x) + dx, 3.48, wx(z0)); g.add(l); if (game.day) game.day.lamp(new THREE.Vector3(wx(x) + dx, 3.7, wx(z0)), l.children[0].material); });
  // the boat we arrived in: rounded oak hull, two seats, teal rails, floating in the berth east of the deck with its bow to the north
  const b = new THREE.Group(), hull = new THREE.Mesh(new THREE.CapsuleGeometry(.5, 1.3, 6, 14), mat(C.oak)); hull.rotation.x = Math.PI / 2; hull.scale.set(1.1, 1, .55); hull.castShadow = true; b.add(hull);
  const well = new THREE.Mesh(new THREE.CapsuleGeometry(.4, 1.15, 6, 14), mat(C.oakL)); well.rotation.x = Math.PI / 2; well.scale.set(1.1, 1, .3); well.position.y = .18; b.add(well);
  box(b, .82, .06, .22, C.oakL, 0, .24, -.35); box(b, .82, .06, .22, C.oakL, 0, .24, .35); box(b, .05, .07, 1.5, C.teal, -.5, .27, 0); box(b, .05, .07, 1.5, C.teal, .5, .27, 0); cyl(b, .05, .12, C.cream, 0, .3, -.95, 8);
  const bcx = bx0 + 1, bcz = (bz0 + bz1) / 2;   // beside the deck, at the middle of the berth
  b.position.set(wx(bcx), SEA + .18, wx(bcz)); g.add(b); g.userData.boat = b;   // floats just above the sea plane
  rope(g, V(wx(x1) + .3, 3.32, wx(bcz + 1)), V(wx(bcx) - .5, 1.05, wx(bcz) + .3), .1, C.cream, .02);
  // the trading boat (owner, 2026-12-05): moored along the west side of the deck, its shop counter facing the pier; it bobs and smokes by itself
  { const T = TRADE_BOAT, trade = buildTradeBoat(), y = T.deckY + .03 - trade.userData.deckTop; trade.position.set(wx(T.cx), y, wx(T.cz)); g.add(trade); g.userData.trade = trade;
    const { floor, wall } = tradeBoatCells(); floor.forEach(([x, z]) => W.set(x, T.deckY - 1, z, BLOCK.boat_deck)); wall.forEach(([x, z]) => { W.set(x, T.deckY, z, BLOCK.boat_deck); W.set(x, T.deckY + 1, z, BLOCK.boat_deck); });
    const lock = W.lock; W.lock = (x, z) => inRect(T.area, x, z) || (lock ? lock(x, z) : false);
    // the gangplank: a short plank walk with rope hand lines from the deck's edge to the pier (its own group: it goes away with the boat, trade-boat-day.js)
    const pg = new THREE.Group(); g.add(pg); g.userData.tradePlank = pg;
    const gx0 = wx(T.cx + 2) - .45, gx1 = wx(x0) - .5, gz = wx(T.plankZ), gm = (gx0 + gx1) / 2;
    box(pg, gx1 - gx0, .08, .86, C.oak, gm, T.deckY - .02, gz); [-.3, 0, .3].forEach(d => box(pg, gx1 - gx0, .012, .05, C.bark, gm, T.deckY + .025, gz + d));
    [-.42, .42].forEach(d => { [gx0 + .05, gx1 - .1].forEach(x => cyl(pg, .04, .7, C.oak, x, T.deckY + .33, gz + d, 8)); rope(pg, V(gx0 + .05, T.deckY + .66, gz + d), V(gx1 - .1, T.deckY + .66, gz + d), .08, C.cream, .02); });
    rope(pg, V(wx(x0) - .3, 3.32, wx(T.cz - 2)), V(wx(T.cx + 2) - .1, T.deckY + .1, wx(T.cz - 2) + .3), .15, C.cream, .025);
    rope(pg, V(wx(x0) - .3, 3.32, wx(T.cz + 3)), V(wx(T.cx + 2) - .1, T.deckY + .1, wx(T.cz + 3) - .2), .15, C.cream, .025); }
  game.scene.add(g); return g;
}
// Zoomy Fox's plot: the banner that rises when his kart is built (2 west and 2 north of the kart cell). The ground art and props are in buildHostScenes.
export function buildRacePlot(game){
  const W = game.world, g = new THREE.Group(), wx = i => W.wx(i), [kx, kz] = LAYOUT.hosts.sing.kart.map(Math.round), y0 = W.top(kx, kz);
  // start line, cones and tyres moved into the launch-yard scene (buildHostScenes)

  // start banner: two bark posts, a sun panel with checks at each end and a kart mark, bunting above
  const b = new THREE.Group(), bw = 2.84; [-1.48, 1.48].forEach(x => cyl(b, .09, 3.15, C.bark, x, 1.575, 0));
  box(b, bw, .82, .12, C.sun, 0, 2.61, 0); const face = new THREE.Group(); face.position.set(0, 2.61, .065); b.add(face);
  [-1, 1].forEach(sd => { for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) box(face, .17, .17, .02, (r + i) % 2 ? C.paper : C.ink, sd * (bw / 2 - .16 - i * .17), .1 - r * .17, 0); });
  box(face, .62, .2, .02, C.ink, 0, .02, 0); box(face, .3, .16, .02, C.ink, -.06, .2, 0); [-.2, .2].forEach(x => { const w = cyl(face, .11, .03, C.ink, x, -.13, 0, 14); w.rotation.x = Math.PI / 2; const h = cyl(face, .045, .035, C.sun, x, -.13, 0, 10); h.rotation.x = Math.PI / 2; });
  const V = (x, y) => new THREE.Vector3(x, y, 0); rope(b, V(-1.48, 3.1), V(1.48, 3.1), .16, C.cream, .018);
  [-1, -.5, 0, .5, 1].forEach((x, i) => { const f = new THREE.Mesh(new THREE.ConeGeometry(.12, .22, 3), mat([C.teal, C.berry, C.cream][i % 3])); f.rotation.x = Math.PI; f.scale.z = .2; f.position.set(x, 2.96 - (1 - Math.abs(x)) * .13, 0); b.add(f); });
  b.position.set(wx(kx - 2), y0, wx(kz - 2)); g.userData.banner = b;   // the big banner is not shown for now; the quest still drives it harmlessly
  game.scene.add(g); return g;
}

// ---------- staged host plots (design/npc-plots/npc-plots-design.md, owner picks Fox A "Launch Yard" and Beaver A "Creekside Porch Home", 2026-12-09) ----------
// Each deck is levelled in island-layout.js and gets ONE painted ground artwork laid over its block tops (a canvas on a plane, a hair above the
// blocks), so the pattern runs across cell seams. Props are rounded clay shapes. Coordinates below are world cells (x east, z south).
const P = { sun: '#FFC94D', berry: '#E5484D', teal: '#178F8A', oak: '#C98B5A', bark: '#8A5A34', cream: '#FFF1CF', ink: '#2E2118' };
const rbox = (g, w, h, d, c, x, y, z, r = .05) => { const e = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), mat(c)); e.position.set(x, y + h / 2, z); e.castShadow = e.receiveShadow = true; g.add(e); return e; };
// one painted texture (GPT-painted, design/npc-plots/paint) laid over a deck; its edges are feathered in the file so it melts into the blocks
function deckArt(game, rect, top, url, onImage){
  const W = game.world, nx = rect[1] - rect[0] + 1, nz = rect[3] - rect[2] + 1;
  const mat = new THREE.MeshStandardMaterial({ transparent: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mat.map = t; mat.needsUpdate = true; if (onImage) onImage(t.image); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(nx, nz), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(W.wx((rect[0] + rect[1]) / 2), top + .006, W.wx((rect[2] + rect[3]) / 2)); m.receiveShadow = true; m.renderOrder = 1; return m;
}
// bushy grass tufts on the bare grass of a deck: read the painting's alpha and plant only where nothing is painted, away from the listed spots
function bladeClump(){ const parts = [];
  for (let i = 0; i < 9; i++){ const a = i / 9 * 6.283 + (i % 2) * .3, h = .22 + (i * 37 % 10) / 10 * .14, b = new THREE.ConeGeometry(.045, h, 5); b.translate(0, h / 2, 0); b.rotateZ(Math.cos(a) * .38); b.rotateX(Math.sin(a) * .38); b.translate(Math.cos(a) * .07, 0, Math.sin(a) * .07); parts.push(b); }
  const core = new THREE.SphereGeometry(.1, 8, 6); core.scale(1, .7, 1); core.translate(0, .05, 0); parts.push(core); return mergeGeometries(parts); }
function deckTufts(g, img, rect, area, at, avoid, n = 70, seed = 11){
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const px = x.getImageData(0, 0, cv.width, cv.height).data;
  const nx = rect[1] - rect[0] + 1, nz = rect[3] - rect[2] + 1, alphaAt = (wx, wz) => { const u = Math.round((wx - rect[0] + .5) / nx * (cv.width - 1)), v = Math.round((wz - rect[2] + .5) / nz * (cv.height - 1)); return u < 0 || v < 0 || u >= cv.width || v >= cv.height ? 0 : px[(v * cv.width + u) * 4 + 3]; };   // outside the painting: bare grass
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, spots = [];
  for (let t = 0; t < n * 12 && spots.length < n; t++){ const wx = area[0] - .4 + r() * (area[1] - area[0] + .8), wz = area[2] - .4 + r() * (area[3] - area[2] + .8);
    if (alphaAt(wx, wz) > 8 || alphaAt(wx + .18, wz) > 8 || alphaAt(wx - .18, wz) > 8 || alphaAt(wx, wz + .18) > 8 || alphaAt(wx, wz - .18) > 8) continue;   // keep off the painted track
    if (avoid.some(([ax, az, ar]) => Math.hypot(wx - ax, wz - az) < ar)) continue; spots.push([wx, wz]); }
  const mesh = new THREE.InstancedMesh(bladeClump(), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 }), Math.max(1, spots.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const greens = ['#4f9a3c', '#5fae47', '#3f8a35', '#6cb84c', '#86c257'];
  spots.forEach(([wx, wz], i) => { const k = .9 + r() * .8; q.setFromAxisAngle(up, r() * 6.283); sc.set(k, k * (.8 + r() * .5), k); M.compose(at(wx, wz), q, sc); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.set(greens[r() * greens.length | 0])); });
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'deck-tufts'; g.add(mesh); return mesh;
}
// Fox props: start-marker mast, patched tyre stack, two cones (prop schedule in the design doc)
function launchYardProps(g, at){
  // start light: a chunky post with a rounded ink housing, three lamps behind hood visors, striped foot (rebuilt 2026-12-09: the first one read as two flat discs)
  const mast = new THREE.Group(); rbox(mast, .4, .1, .4, P.ink, 0, 0, 0, .04); rbox(mast, .3, .06, .3, P.cream, 0, .1, 0, .025);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .95, 14), mat(P.cream)); post.position.y = .6; post.castShadow = true; mast.add(post);
  [.32, .62].forEach(y => { const b = new THREE.Mesh(new THREE.CylinderGeometry(.072, .072, .1, 14), mat(P.berry)); b.position.y = y; mast.add(b); });
  rbox(mast, .34, .92, .26, P.ink, 0, 1.0, 0, .09); rbox(mast, .26, .84, .03, '#3E3026', 0, 1.04, .125, .02);
  [[1.69, P.berry, '#FF5A50'], [1.42, P.sun, '#FFC94D'], [1.15, '#3FAE5A', '#6BE07F']].forEach(([y, c, glow]) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.095, 18, 12), new THREE.MeshStandardMaterial({ color: c, emissive: glow, emissiveIntensity: .55, roughness: .35 })); lamp.scale.z = .55; lamp.position.set(0, y, .14); mast.add(lamp);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .1, 18, 1, true, -Math.PI / 2, Math.PI), mat(P.ink)); hood.rotation.x = Math.PI / 2; hood.position.set(0, y + .01, .17); hood.material.side = THREE.DoubleSide; mast.add(hood); });
  rbox(mast, .4, .05, .3, P.berry, 0, 1.92, 0, .02);
  mast.position.copy(at(19.2, 62.2)); mast.rotation.y = .6; g.add(mast);
  const ty = new THREE.Group(); [0, 1, 2].forEach(i => { const t = new THREE.Mesh(new THREE.TorusGeometry(.17, .075, 10, 20), mat(P.ink)); t.rotation.x = Math.PI / 2; t.position.y = .075 + i * .14; t.castShadow = true; ty.add(t); });
  rbox(ty, .16, .1, .04, P.cream, .1, .3, .2, .02); ty.position.copy(at(22, 63.7)); g.add(ty);
  [[25.25, 68.15], [25.25, 69.05]].forEach(([cx, cz]) => { const c = new THREE.Group(); rbox(c, .22, .04, .22, P.ink, 0, 0, 0, .015); const cn = new THREE.Mesh(new THREE.CylinderGeometry(.025, .09, .27, 14), mat(P.berry)); cn.position.y = .175; cn.castShadow = true; c.add(cn); const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .05, 14), mat(P.cream)); b.position.y = .17; c.add(b); c.position.copy(at(cx, cz)); g.add(c); });
}
// Fox's pit corner in the middle of the oval (owner 2026-12-09: "a grey workshop with car parts and tools where the fox stands")
function pitProps(g, at){
  const steel = '#8E99A4', put = (o, x, z, ry = 0) => { o.position.copy(at(x, z)); o.rotation.y = ry; g.add(o); return o; };
  const tb = new THREE.Group(); rbox(tb, .5, .3, .32, P.berry, 0, 0, 0, .05); rbox(tb, .46, .03, .3, '#B8323A', 0, .1, 0, .01); rbox(tb, .46, .03, .3, '#B8323A', 0, .2, 0, .01);
  [-.12, .12].forEach(x => rbox(tb, .1, .03, .02, P.cream, x, .14, .165, .01)); rbox(tb, .3, .04, .05, P.ink, 0, .3, 0, .02); [-.15, .15].forEach(x => rbox(tb, .04, .08, .04, P.ink, x, .27, 0, .015)); put(tb, 20.95, 64.35, .25);
  const jk = new THREE.Group(); rbox(jk, .2, .1, .46, P.sun, 0, .03, 0, .04); rbox(jk, .14, .1, .12, P.sun, 0, .12, -.15, .03);
  [[-.1, .17], [.1, .17], [-.1, -.17], [.1, -.17]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .03, 12), mat(P.ink)); w.rotation.z = Math.PI / 2; w.position.set(x, .035, z); jk.add(w); });
  bar(jk, new THREE.Vector3(0, .12, .2), new THREE.Vector3(0, .38, .55), .018, P.ink); put(jk, 23.0, 64.5, -.5);
  const sw = new THREE.Group(); rbox(sw, .36, .06, .22, P.bark, 0, 0, 0, .02); [-.13, .13].forEach(x => rbox(sw, .05, .2, .05, P.bark, x, .04, 0, .015));
  const ty = new THREE.Mesh(new THREE.TorusGeometry(.15, .065, 10, 20), mat(P.ink)); ty.position.set(0, .26, 0); ty.castShadow = true; sw.add(ty);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .1, 14), mat(steel)); hub.rotation.x = Math.PI / 2; hub.position.set(0, .26, 0); sw.add(hub); put(sw, 23.05, 67.15, .2);
  const cr = new THREE.Group(); rbox(cr, .36, .3, .36, P.oak, 0, 0, 0, .04); [.08, .2].forEach(y => rbox(cr, .38, .04, .38, P.bark, 0, y, 0, .015));
  const gear = new THREE.Mesh(new THREE.TorusGeometry(.08, .03, 6, 10), mat(steel)); gear.rotation.x = Math.PI / 2; gear.position.set(.04, .33, -.02); cr.add(gear);
  [[-.08, .06], [.1, -.1]].forEach(([x, z]) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .05, 6), mat(steel)); b.position.set(x, .325, z); cr.add(b); }); put(cr, 21.0, 66.9, .35);
  const oc = new THREE.Group(); const can = new THREE.Mesh(new THREE.CylinderGeometry(.08, .09, .2, 14), mat(P.sun)); can.position.y = .1; can.castShadow = true; oc.add(can);
  rbox(oc, .17, .03, .17, P.berry, 0, .09, 0, .01); const sp = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .16, 8), mat(steel)); sp.position.set(.06, .25, 0); sp.rotation.z = -.7; oc.add(sp); put(oc, 21.55, 67.4);
  const tools = new THREE.Group(); const wr = rbox(tools, .36, .025, .05, steel, 0, 0, 0, .012); wr.rotation.y = .5;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.04, .014, 6, 12), mat(steel)); ring.rotation.x = Math.PI / 2; ring.position.set(.16, .015, -.09); tools.add(ring);
  const sp2 = rbox(tools, .3, .025, .04, P.berry, .02, 0, .14, .012); sp2.rotation.y = -.3; put(tools, 22.85, 65.7);
}
// Beaver props: a little pegged bridge sample, a waiting perch, and timber edge stops along the river bank
function porchProps(g, at){
  const s = new THREE.Group(); [-.18, .18].forEach(z => rbox(s, .8, .06, .07, P.oak, 0, 0, z, .02));
  [-.22, .22].forEach(xx => { const rib = new THREE.Mesh(new THREE.TorusGeometry(.2, .035, 8, 16, Math.PI), mat(P.bark)); rib.position.set(xx, .06, 0); rib.rotation.y = Math.PI / 2; rib.castShadow = true; s.add(rib); });
  [-.27, -.09, .09, .27].forEach(xx => rbox(s, .16, .04, .44, P.oak, xx, .2 - Math.abs(xx) * .35, 0, .015));
  [-.31, .31].forEach(xx => { const pg = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .1, 8), mat(P.cream)); pg.position.set(xx, .2, .2); s.add(pg); });
  s.position.copy(at(32.7, 55.3)); g.add(s);
  const p = new THREE.Group(); rbox(p, .66, .09, .31, P.oak, 0, .3, 0, .04); [-.24, .24].forEach(xx => rbox(p, .1, .3, .26, P.bark, xx, 0, 0, .03)); p.position.copy(at(32.4, 56.25)); p.rotation.y = Math.PI / 2; g.add(p);
  [55.2, 56.1].forEach(z => { const e = new THREE.Group(); rbox(e, .2, .19, .62, P.bark, 0, 0, 0, .04); rbox(e, .22, .04, .64, P.cream, 0, .17, 0, .02); e.position.copy(at(35.36, z)); g.add(e); });
}
export function buildHostScenes(game){
  const W = game.world, g = new THREE.Group(); g.name = 'host-scenes';
  const at = (cx, cz) => new THREE.Vector3(W.wx(cx), W.top(Math.round(cx), Math.round(cz)), W.wx(cz));   // ground point under a fractional cell position
  const F = LAYOUT.hosts.sing, B = LAYOUT.hosts.beaver;
  const avoid = [[F.at[0], F.at[1], .7], [F.kart[0], F.kart[1], 1.3], [19, 62, .45], [22, 63.7, .5], [25.25, 68.6, .7]];   // fox, kart, mast, tyres, cones
  g.add(deckArt(game, F.art, F.deckTop, 'img/plots/fox-track.webp', img => deckTufts(g, img, F.art, F.deck, at, avoid, 150))); launchYardProps(g, at); pitProps(g, at);
  g.add(deckArt(game, [31, 35, 54, 57], B.deckTop, 'img/plots/beaver-deck.webp')); porchProps(g, at);
  game.scene.add(g); return g;
}

// Construction sites for the islanders who are not on the island yet (mole, pangolin, frog): a low fence along the plot's border cells, two cones,
// a plank stack and a "?" board. Footing: island-layout.js levels each site rect to one top, so everything stands on that single height and the rails are level.
export function buildSites(game){
  const W = game.world, wx = i => W.wx(i), out = [];
  for (const [id, [x0, x1, z0, z1]] of Object.entries(LAYOUT.sites)) {
    const g = new THREE.Group(); g.name = 'site-' + id;
    const ring = []; for (let x = x0; x <= x1; x++) ring.push([x, z0]); for (let z = z0 + 1; z <= z1; z++) ring.push([x1, z]);
    for (let x = x1 - 1; x >= x0; x--) ring.push([x, z1]); for (let z = z1 - 1; z > z0; z--) ring.push([x0, z]);
    const gy = W.top(x0, z0), tops = ring.map(([x, z]) => V3(W.wx(x), gy, W.wx(z)));   // the rect is levelled by the layout: one footing height
    tops.forEach(p => cyl(g, .05, .5, C.oak, p.x, p.y + .25, p.z, 8));
    tops.forEach((p, i) => { const q = tops[(i + 1) % tops.length]; [.18, .38].forEach(h => bar(g, V3(p.x, p.y + h, p.z), V3(q.x, q.y + h, q.z), .022, C.oakL)); });
    const at = (x, z) => V3(W.wx(x), gy, W.wx(z)), s = sign(['?'], .8, .56, .4), sp = at(x0 + 1, z0 + 1); s.position.copy(sp); g.add(s);
    const st = new THREE.Group(); [0, 1, 2].forEach(i => box(st, .62, .09, .3, i % 2 ? C.oak : C.oakL, 0, .045 + i * .09, (i - 1) * .02)); st.position.copy(at(x1 - 1, z0 + 1)); g.add(st);
    [[x0 + 1, z1 - 1], [x1 - 1, z1 - 1]].forEach(([cx, cz]) => { const c = new THREE.Group(); box(c, .25, .04, .25, C.bark, 0, .02, 0); cyl(c, .11, .33, C.berry, 0, .2, 0, 12, .02); cyl(c, .085, .06, C.cream, 0, .17, 0, 12, .068); c.position.copy(at(cx, cz)); g.add(c); });
    game.scene.add(g); out.push(g);
  }
  return out;
}

// the Trail Arch where the forest path begins: two Oak posts and a Sun-yellow crossbar over the path, hung with a two-sided hare-and-shell sign.
// Each post stands on its own cell top and its height is made up to a common bar height, so the bar is level on the sloped ground.
function hareShell(x, w, h){
  x.fillStyle = '#E9F4E4'; x.fillRect(0, 0, w, h); const hare = (cx, cy, s) => { x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = C.oak;
    [[-.2, -1.05], [.12, -1.1]].forEach(([ex, ey]) => { x.beginPath(); x.ellipse(ex, ey, .12, .44, ex < 0 ? -.15 : .18, 0, 7); x.fill(); x.fillStyle = '#F2B8B0'; x.beginPath(); x.ellipse(ex, ey + .03, .05, .3, ex < 0 ? -.15 : .18, 0, 7); x.fill(); x.fillStyle = C.oak; });
    x.beginPath(); x.ellipse(0, .2, .62, .5, 0, 0, 7); x.fill(); x.beginPath(); x.arc(.45, -.35, .34, 0, 7); x.fill(); x.fillStyle = C.paper; x.beginPath(); x.arc(-.62, .2, .16, 0, 7); x.fill();
    x.fillStyle = C.ink; x.beginPath(); x.arc(.56, -.42, .045, 0, 7); x.fill(); x.restore(); };
  const shell = (cx, cy, s) => { x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = C.teal; x.beginPath(); x.ellipse(0, 0, .95, .7, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#1E8A79'; x.beginPath(); x.ellipse(0, 0, .95, .12, 0, 0, 7); x.fill(); x.strokeStyle = '#1E8A79'; x.lineWidth = .07; x.lineCap = 'round'; for (let i = -2; i <= 2; i++){ x.beginPath(); x.moveTo(i * .3, -.04); x.lineTo(i * .22, -.62 + Math.abs(i) * .1); x.stroke(); }
    x.beginPath(); x.moveTo(-.7, -.34); x.lineTo(.7, -.34); x.stroke(); x.fillStyle = C.teal; x.beginPath(); x.arc(1.05, -.12, .22, 0, 7); x.fill(); x.restore(); };
  hare(w * .29, h * .6, h * .3); shell(w * .72, h * .66, h * .3);
}
export function buildTrailArch(game){
  const W = game.world, wx = i => W.wx(i), [ax, az] = LAYOUT.rabbitTurtle.arch, g = new THREE.Group();
  const a = wcol(game, ax, az - 1), b = wcol(game, ax, az + 2), barY = Math.max(a.y, b.y) + 2.7;
  [a, b].forEach(p => { const h = barY - p.y; cyl(g, .14, h, C.oak, p.x, p.y + h / 2, p.z, 10); cyl(g, .17, .08, C.oakL, p.x, p.y + .04, p.z, 10); });
  const len = Math.abs(b.z - a.z) + .8; box(g, .24, .26, len, C.sun, a.x, barY, (a.z + b.z) / 2);
  const sw = .95, sh = .6, sy = barY - .26 - .12 - sh / 2, sz = (a.z + b.z) / 2;
  [-.3, .3].forEach(dz => bar(g, V3(a.x, barY - .1, sz + dz), V3(a.x, sy + sh / 2, sz + dz), .015, C.cream));
  box(g, .07, sh + .08, sw + .08, C.bark, a.x, sy, sz);
  [1, -1].forEach(sd => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * sh / sw); hareShell(cv.getContext('2d'), cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }); })());
    m.rotation.y = sd * Math.PI / 2; m.position.set(a.x + sd * .045, sy, sz); g.add(m); });
  game.scene.add(g); return g;
}

// the boatyard: a boat's rib frame on its keel at yard.frame, a plank slip running over the water to dockEnd, two mooring piles and Teal flags
export function buildYard(game){
  const W = game.world, wx = i => W.wx(i), g = new THREE.Group(), [fx, fz] = LAYOUT.yard.frame, [ex, ez] = LAYOUT.yard.dockEnd, base = wcol(game, fx, fz);
  const f = new THREE.Group(); f.name = 'boat frame'; f.position.set(base.x, base.y, wx(fz) + .5);   // the frame straddles the two-cell leg (z fz .. fz+1), bow towards the sea (+x)
  [-.55, .55].forEach(z => box(f, 3.4, .1, .1, C.bark, 0, .2, z * .3)); box(f, 3.4, .12, .16, C.oak, 0, .12, 0);
  [-1.25, -.75, -.25, .25, .75, 1.2].forEach((x, i) => { const r = [.35, .52, .6, .6, .5, .3][i], rib = new THREE.Mesh(new THREE.TorusGeometry(r, .045, 6, 16, Math.PI), mat(C.oakL)); rib.rotation.y = Math.PI / 2; rib.position.set(x, .2, 0); rib.castShadow = true; f.add(rib); });
  bar(f, V3(1.7, .15, 0), V3(2.15, .9, 0), .06, C.oak); bar(f, V3(-1.7, .15, 0), V3(-2.0, .7, 0), .06, C.oak);
  [-1.25, 1.2].forEach(x => box(f, .12, .1, .8, C.bark, x, .05, 0)); g.add(f);
  // flags: bunting over the leg between two poles, and a flag on each mooring pile at the slip's end
  const flagRun = (a, b, n) => { rope(g, a, b, .22, C.cream, .016); for (let i = 1; i < n; i++){ const t = i / n, p = a.clone().lerp(b, t); p.y -= .22 * 4 * t * (1 - t); const m = new THREE.Mesh(new THREE.ConeGeometry(.11, .24, 3), mat(C.teal)); m.rotation.x = Math.PI; m.scale.z = .2; m.rotation.y = Math.PI / 2; m.position.set(p.x, p.y - .12, p.z); g.add(m); } };
  const p1 = wcol(game, fx + 1, fz - 1), p2 = wcol(game, fx + 1, fz + 2); [p1, p2].forEach(p => cyl(g, .06, 2, C.bark, p.x, p.y + 1, p.z, 8)); flagRun(V3(p1.x, p1.y + 1.95, p1.z), V3(p2.x, p2.y + 1.95, p2.z), 6);
  [ez, ez + 1].forEach(z => { const x = ex + 1; cyl(g, .11, 1.5, C.bark, wx(x), 2.75, wx(z), 10); cyl(g, .13, .06, C.oakL, wx(x), 3.53, wx(z), 10); });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(.5, .32), new THREE.MeshStandardMaterial({ color: C.teal, side: THREE.DoubleSide, roughness: .8 })); fl.position.set(wx(ex + 1) - .25, 3.4, wx(ez)); g.add(fl); cyl(g, .02, .5, C.cream, wx(ex + 1), 3.65, wx(ez), 6);
  game.scene.add(g); return g;
}

// five pale casting shelves (no cat yet): a thin cream tile on each cell of the pad, each at its own cell's top
export function buildCatPads(game){
  const W = game.world, g = new THREE.Group(), geo = new THREE.BoxGeometry(.94, .05, .94), m = clay('#F3E9D2'), edge = clay('#E4D3AE');
  for (const [cx, cz] of LAYOUT.catPads) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, z = cz + dz, y = W.top(x, z); if (!y) continue;
    const t = new THREE.Mesh(geo, dx || dz ? m : edge); t.position.set(W.wx(x), y + .027, W.wx(z)); t.receiveShadow = true; g.add(t);
  }
  game.scene.add(g); return g;
}

// Ores (owner 2026-11-27): buried stone (stone with a block on top) sometimes turns into iron, copper, silver or diamond ore.
// Silver and diamond only lie deep. Also run once on islands saved before ores existed (home.js). Chances live in TUNING.ore.
export function addOres(W, r = Math.random){
  const O = TUNING.ore, N = W.N; let n = 0;
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) for (let y = 1; y < W.H - 1; y++){
    if (W.get(x, y, z) !== BLOCK.stone || !W.get(x, y + 1, z)) continue;
    const u = r(); let b = 0, c = 0;
    if (y <= O.diamondDepth && u < (c += O.diamondChance)) b = BLOCK.diamond_ore;
    else if (y <= O.silverDepth && u < (c += O.silverChance)) b = BLOCK.silver_ore;
    else if (u < (c += O.copperChance)) b = BLOCK.copper_ore;
    else if (u < (c += O.ironChance)) b = BLOCK.iron_ore;
    if (b){ W.set(x, y, z, b); n++; } }
  return n;
}


export { sign as islandSign };

// the skull island on the horizon, east-southeast of the boatyard (owner 2026-12-05): one low cream silhouette, brow and jaw, beyond the voxel edge, no collision
export function skullProxy(game){
  const W = game.world, [ex, ez] = LAYOUT.yard.dockEnd, d = TUNING.boat.offshore, dir = new THREE.Vector2(1, .4).normalize();
  const g = new THREE.Group(); g.position.set(W.wx(ex) + dir.x * d, 0, W.wx(ez) + dir.y * d); g.rotation.y = Math.PI / 2;   /* the face looks west, towards the yard */
  const pale = clay('#EFE4CC'), shade = clay('#D8CDB6'), dark = new THREE.MeshBasicMaterial({ color: '#2B3A55' });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), pale); dome.scale.set(6, 2.8, 5); dome.position.z = -1.2; g.add(dome);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.5, 3.6), shade); jaw.position.set(0, .75, 3); g.add(jaw);
  [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.CircleGeometry(.9, 20), dark); e.scale.y = .7; e.position.set(s * 2.2, 1.9, 2.65); g.add(e); });
  const outline = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFF8EC', side: THREE.BackSide })); outline.scale.set(6.2, 2.95, 5.2); outline.position.z = -1.2; g.add(outline);
  g.traverse(o => { if (o.isMesh) o.raycast = () => {}; }); g.name = 'skull island far away'; game.scene.add(g); return g;
}

// The mine portal (owner pick D7A 2026-12-10, design/mine/img/entrance-a.jpg): a timber mine mouth set into a pile of dark boulders beside
// Uncle Buffy's lot. Oak posts leaning in a little, a heavy lintel and a gable of planks, a board 'เหมือง / Mine', two warm lanterns on iron
// brackets, a dark opening, a stone step, and a coal cart on the east side. Faces south (+z), towards the trail. Returns the group (y = ground).
const PORTAL_LAMP = [.95, 1.25, .45];   /* where the sculpt's lantern glass hangs, from the arch's centre (x either side, height, forward) */
export function buildMinePortal(game){
  const W = game.world, [ax, az] = LAYOUT.mine.arch, x = Math.floor(ax), z = Math.floor(az);
  const g = new THREE.Group(); g.position.set(W.wx(ax - .5) + .5, W.top(x, z), W.wx(z) + .2); g.name = 'Mine portal';
  const rock = '#5E5650', rockL = '#6E655E', iron = '#4A4F55';
  /* the built stand-in (t): boulders, mouth, step and timbers show until the sculpt of the owner's design (models/prop-portal.glb from
     design/mine/img/portal-a.png) has loaded. The sculpt brings its own timber-lined doorway, and the basalt hill stands behind it, so none of
     these stay on screen (owner 2026-12-16: no grey stand-in pieces showing around the gate) */
  const t = new THREE.Group(); t.name = 'built stand-in'; g.add(t);
  /* the hillside: big rounded boulders behind and beside the mouth */
  [[-2.2, .7, -1.1, 1.1], [2.3, .75, -1.0, 1.15], [-1.1, 1.2, -1.6, 1.25], [1.2, 1.3, -1.7, 1.3], [0, 1.9, -1.9, 1.35], [-2.6, .35, .1, .6], [2.9, .3, .2, .55]].forEach(([bx, by, bz, r], i) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(r * 1.6, r * 1.3, r * 1.4, 3, r * .35), mat(i % 2 ? rockL : rock)); b.position.set(bx, by, bz); b.rotation.y = i * .7; b.castShadow = b.receiveShadow = true; t.add(b); });
  /* the dark mouth and the stone step */
  /* the mouth stays dark even with the sculpt: its tunnel reaches into the basalt block behind, whose face would otherwise show through */
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.15), new THREE.MeshBasicMaterial({ color: '#1A1410' })); mouth.position.set(0, 1.08, -.18); g.add(mouth);
  box(t, 2.2, .14, .7, rockL, 0, .07, .2);
  /* posts leaning in, cross braces, lintel and the gable planks */
  [-1, 1].forEach(s => { const p = box(t, .32, 2.6, .34, C.oak, s * 1.12, 1.3, 0); p.rotation.z = s * .05; box(t, .44, .3, .44, rock, s * 1.14, .15, 0);
    const br = box(t, .16, .9, .18, C.oakL, s * .82, 2.05, .06); br.rotation.z = s * .75; box(t, .2, .2, .08, iron, s * 1.12, 2.35, .19); });
  box(t, 2.9, .34, .42, C.oakL, 0, 2.66, 0); box(t, 3.1, .12, .48, C.bark, 0, 2.86, 0);
  [-1, 1].forEach(s => { const r = box(t, 2.0, .26, .5, C.oak, s * .78, 3.25, -.02); r.rotation.z = -s * .5; });
  const b = board(['เหมือง', 'Mine'], 1.1, .62, { bg: C.oakL, fg: C.ink }); b.position.set(0, 3.12, .27); t.add(b);
  box(t, 1.18, .7, .06, C.bark, 0, 3.12, .23);
  /* two lanterns on iron brackets, glowing warm, and one small light between them */
  const glow = new THREE.MeshStandardMaterial({ color: C.sun, emissive: '#FFB347', emissiveIntensity: 1.6, roughness: .5 });
  [-1, 1].forEach(s => { box(t, .08, .08, .42, iron, s * 1.12, 1.95, .3); const l = new THREE.Group(); l.position.set(s * 1.12, 1.62, .5); t.add(l);
    box(l, .26, .06, .26, iron, 0, .2, 0); box(l, .26, .06, .26, iron, 0, -.2, 0); const c = new THREE.Mesh(new THREE.BoxGeometry(.2, .34, .2), glow); l.add(c); });
  const light = new THREE.PointLight('#FFB347', 1.4, 6, 1.6); light.position.set(0, 1.8, .9); g.add(light);
  /* the coal cart on the east side, on two short rails */
  const cartAt = new THREE.Group(); cartAt.position.set(2.15, 0, .75); cartAt.rotation.y = -.25; g.add(cartAt); const cart = new THREE.Group(); cartAt.add(cart);
  [-.28, .28].forEach(rz => box(cartAt, 1.5, .06, .08, iron, 0, .03, rz));   /* the rails stay under the sculpted cart */
  box(cart, 1.0, .5, .66, C.oak, 0, .55, 0); box(cart, 1.06, .08, .72, iron, 0, .82, 0); box(cart, 1.06, .08, .72, iron, 0, .32, 0);
  [-.32, .32].forEach(wx => [-.36, .36].forEach(wz => { const w = cyl(cart, .17, .08, iron, wx, .2, wz, 14); w.rotation.x = Math.PI / 2; }));
  [[-.2, .95, -.1], [.15, .98, .1], [.05, 1.08, -.05], [-.05, .93, .18], [.3, .93, -.15]].forEach(([cx, cy, cz], i) => { const c = new THREE.Mesh(new RoundedBoxGeometry(.24, .2, .22, 2, .05), mat('#2E2A27')); c.position.set(cx, cy, cz); c.rotation.set(i, i * .6, 0); cart.add(c); });
  propInto(g, 'prop-portal', { axis: 'y', size: 3.6, stand: t, glow: .25 });
  /* the sculpt's two hanging lanterns light up at night (owner 2026-12-16): a warm glow over each lantern's glass (black + additive = invisible by day)
     and a lamp light; the island clock (game.day.lamp) turns both up as night falls */
  g.updateMatrixWorld(true); [-1, 1].forEach(sd => { const m = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#FFB347', emissiveIntensity: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const glass = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 8), m); glass.scale.set(1, 1.3, 1); glass.position.set(sd * PORTAL_LAMP[0], PORTAL_LAMP[1], PORTAL_LAMP[2]); g.add(glass);
    if (game.day) game.day.lamp(glass.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, .5)), m); });
  propInto(cartAt, 'prop-cart', { axis: 'x', size: 1.2, stand: cart });
  game.scene.add(g); return g;
}
