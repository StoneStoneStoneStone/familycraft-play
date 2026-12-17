import { TUNING } from '../data/tuning.js';
// The home island, version 5 (96 x 96 cells, Layout A "Spoon-Tail Cove"). All numbers live in island-layout.js (pure data and terrain maths,
// tested without a browser); this file lays them into the voxel world and builds the props. Cells are (x, z); north is -z.
// Yaw: 0 = +z (south), PI = north, PI / 2 = east.
import * as THREE from 'three';
import { propInto } from '../world/props.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOCK } from '../world/voxel.js';
import { clay, roundBox } from '../fx/materials.js';
import { rng } from '../core/core.js';
import { buildTradeBoat } from '../world/trade-boat.js';
import { SEA } from '../physics/body.js';
import { clearWaterMaterial, waterTune } from '../fx/clear-water.js';
import { LAYOUT, PROTECTED, locked, bankAt, columnAt, cellKind, isPath, isWater, treeCells, archFeet, islandTrees, waterTop, upperCreek } from './island-layout.js';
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
const UNDER = { basalt: 'stone', shell_limestone: 'stone', pebble_bed: 'stone', chalk_sand: 'sand', ripple_sand: 'sand', sand: 'sand', lava: 'basalt', coal_ore: 'basalt' };

// the trees of the island (island-layout.js islandTrees: pure, so the fishing stops plan round them in node too)
export { islandTrees };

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
// an island saved before the plaza got its shore (owner 2026-12-16): the sea inlet east of the beach plaza and the open corners round it are sand now,
// and the beach and the yard path beside them sit a block or two higher. Every column in the area that is lower than the layout is laid again
// up to the layout's top; anything built above it stays (the change only ever raises the ground)
export const BEACH_AREA = [60, 83, 76, 101];
export function relayBeachArea(game){
  const W = game.world, r = rng(92), lock = W.lock; W.lock = null; const [x0, x1, z0, z1] = BEACH_AREA; let n = 0;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++){ if (W.top(x, z) >= columnAt(x, z).top) continue; layColumn(W, x, z, r); game.deco.clear(x, z); n++; }
  W.lock = lock; return n;
}
// an island saved before the banks were raised (owner 2026-12-16): every creek and pond bank lower than the layout, or with a hole in its ground,
// is laid again up to the layout's top, so no water hangs beside an empty cell; anything built above the bank stays
export function relayBanks(game){
  const W = game.world, r = rng(93), lock = W.lock; W.lock = null; let n = 0;
  const near = (x, z) => { for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (bankAt(x + dx, z + dz)) return true; return false; }, soft = b => !b || b === BLOCK.log || b === BLOCK.leaves;
  for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++){ const top = columnAt(x, z).top; let lay = false;
    if (bankAt(x, z)){ for (let y = 0; y < top && !lay; y++) if (soft(W.get(x, y, z))) lay = true; }   /* a bank: any hole, or a tree's trunk on the old, lower top (the trunk then stands on the new top) */
    else if (near(x, z) && top > 1) lay = soft(W.get(x, top - 1, z)) && !soft(W.get(x, top - 2, z));   /* beside it (a cat stop's stones, a dip filled): only a ground one block lower than the layout */
    if (!lay) continue; layColumn(W, x, z, r); game.deco.clear(x, z); n++; }
  W.lock = lock; return n;
}
// lays the whole island into the voxel world (a fresh world; saved worlds are loaded instead): bedrock, stone, soil, then the layout's surface
export function buildTerrain(game, tree){
  const W = game.world, N = W.N, r = rng(7), lock = W.lock; W.lock = null;   /* laying the ground is not digging: a lock left from an earlier build (the lava cells are locked) must not drop blocks */
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) layColumn(W, x, z, r);
  addOres(W, r);
  deckCells(W);   // pier + boardwalk floor (buildPier sets it again on every load, so saved worlds get it too). The yard slip stays planks.
  /* the old plank slip over the sea is gone (owner 2026-12-18); older saves lose its one-block planks too */
  { const [dx, dz] = LAYOUT.yard.dockEnd; for (let x = LAYOUT.yard.slip[0]; x <= dx + 1; x++) for (let z = dz; z <= dz + 1; z++) if (W.get(x, 2, z) === BLOCK.planks && !W.get(x, 1, z) && !W.get(x, 3, z)) W.set(x, 2, z, 0); }
  const rock = foxSpots().rock; if (rock) { const y = W.top(rock[0], rock[1]); if (y) W.set(rock[0], y, rock[1], BLOCK.stone); }
  islandTrees().forEach(([x, z, h]) => tree(W, x, z, h, r));
  W.lock = lock;
}
// flowers and grass tufts, only on grass: never on a path, a beach or a protected cell (Deco itself skips anything that is not a grass top)
export function scatter(game, seed = 9, n = 700){ const r = rng(seed), N = game.world.N; for (let i = 0; i < n; i++){ const x = 4 + (r() * (N - 8) | 0), z = 4 + (r() * (N - 8) | 0);
  if (!locked(x, z) && !isPath(x, z) && cellKind(x, z) !== 'beach' && cellKind(x, z) !== 'field') game.deco.add(x, z); }
  if (game.softGrass) game.softGrass.build(seed, (x, z) => !locked(x, z) && !isPath(x, z) && cellKind(x, z) !== 'beach'); }

// the creek and the pond: one flat water quad per cell, .6 above its bed (old creek bed 1 -> 1.6, shallow upper creek 4 -> 4.6, pond 2 -> 2.6)
const waterHeight = (x, z) => waterTop(x, z) ?? (cellKind(x, z) === 'sea' ? SEA : undefined);   /* the room's water surface (fishing casts, the inland water rescue) */
/* the top of the first solid block under a water surface (a deck, bridge or leaves above the water do not count) */
const bedTop = (W, x, z, y) => { for (let k = Math.floor(y); k >= 0; k--) if (W.get(x, k, z)) return k + 1; return 0; };
export function buildWater(game){
  game.room.isWater = isWater; game.room.waterHeight = waterHeight; game.room.wades = (x, z) => upperCreek(x, z) || cellKind(x, z) === 'pond';   /* the knee-deep upper creek (v6) and the pond (0.6 deep) are waded, never a rescue; only the sea and the lower creek hurt (owner 2026-12-16) */
  const W = game.world, cells = [];
  for (let x = 0; x < W.N; x++) for (let z = 0; z < W.N; z++) { const y = waterTop(x, z); if (y !== null) cells.push([x, z, y]); }   /* v6: the upper creek is knee deep (4.6) */
  const geo = new THREE.PlaneGeometry(1.02, 1.02); geo.rotateX(-Math.PI / 2);
  /* clear water (owner 2026-12-16): the knee-deep upper creek is its real depth (.6), so legs and the bed show through;
     the deep creek and the pond, where a player gets washed back to the bank, read as deeper (TUNING.water.inland) */
  const inland = waterTune().inland, depth = new Float32Array(Math.max(1, cells.length)); cells.forEach(([x, z, y], i) => { depth[i] = upperCreek(x, z) ? Math.max(.1, y - bedTop(W, x, z, y)) : inland; });
  geo.setAttribute('aDepth', new THREE.InstancedBufferAttribute(depth, 1));
  const m = new THREE.InstancedMesh(geo, clearWaterMaterial('#2ec4ec'), Math.max(1, cells.length));
  const M = new THREE.Matrix4(); cells.forEach(([x, z, y], i) => { M.makeTranslation(W.wx(x), y, W.wx(z)); m.setMatrixAt(i, M); });
  m.count = cells.length; m.frustumCulled = false; m.receiveShadow = true; m.name = 'water'; m.userData.softWater = true; game.scene.add(m);
  const falls = buildFalls(W, cells); if (falls) m.add(falls); if (game.room) game.room.fallSpots = falls ? falls.userData.spots : []; return m;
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
  grp.userData.count = sheet.length; grp.userData.spots = sheet.map(([a, b, y2, h]) => [(a[0] + b[0]) / 2, y2 + h / 2, (a[2] + b[2]) / 2]); return grp;   /* the middle of each falling sheet: the falls sound comes from there (ambience.js) */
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

// Rounded pier furniture profiles stay chunky at phone scale (owner 2026-12-09, plan A).
function pierExtrude(shape, depth, bevel){
  return new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
}
function pierMesh(group, geometry, color){
  const mesh = new THREE.Mesh(geometry, mat(color)); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh;
}
// Plain wooden bench (owner 2026-12-09: minimal wood, no cloud back): three seat slats on two slab ends, two straight back slats behind the sitter (+x).
function pierBench(seatY){
  const bench = new THREE.Group(); bench.name = 'pier bench'; const frame = '#8A5634', slat = '#C08655';
  const seat = roundBox(.15, .05, 1.8, .015); [-.17, 0, .17].forEach(x => { pierMesh(bench, seat, slat).position.set(x, seatY - .025, 0); });
  const end = roundBox(.44, seatY - .05, .07, .015); [-.8, .8].forEach(z => { pierMesh(bench, end, frame).position.set(0, (seatY - .05) / 2, z); });
  const post = roundBox(.06, .44, .07, .012), back = roundBox(.05, .1, 1.8, .015);
  [-.8, .8].forEach(z => { const p = pierMesh(bench, post, frame); p.position.set(.235, seatY + .2, z); p.rotation.z = -.1; });
  [.2, .34].forEach(y => { const b = pierMesh(bench, back, slat); b.position.set(.245 + y * .1, seatY + y, 0); b.rotation.z = -.1; });
  return bench;
}
// The pier and the boardwalk are timber drawn over an invisible solid row at y2 (deck top 3) that people walk on (owner 2026-12-09, plan B, "make the boardwalk match").
// Under the boardwalk the beach comes back as it is beside it, so the last rows stand on short piles where the sand dips. Protected cells, so this is safe on every load.
export const boardwalkGround = z => Math.min(3, columnAt(LAYOUT.boardwalk[0][1] + 1, z).top);
function deckCells(W){
  const [px0, px1, pz0, pz1] = LAYOUT.pier; for (let x = px0; x <= px1; x++) for (let z = pz0; z <= pz1; z++) W.set(x, 2, z, BLOCK.boat_deck);
  LAYOUT.boardwalk.forEach(([x0, x1, z0, z1]) => { for (let z = z0; z <= z1; z++){ const c = columnAt(x1 + 1, z), gnd = boardwalkGround(z);
    for (let x = x0; x <= x1; x++){ for (let y = 0; y < 3; y++) W.set(x, y, z, y >= gnd ? 0 : y === gnd - 1 ? BLOCK[c.surface] : y === 0 ? BLOCK.bedrock : BLOCK[UNDER[c.surface] || c.under]);
      for (let y = 3; y < W.H; y++) if (W.get(x, y, z)) W.set(x, y, z, 0);
      W.set(x, 2, z, BLOCK.boat_deck); } } });
}
// Pier deck, plan B "Thai fishing-village jetty" (owner 2026-12-09): lengthwise boards with staggered butt joints on projecting crossheads,
// three round piles per bent down to the sea floor, side ties, X braces on the open east side and the sea end, a cleat by the gangplank.
// Drawn only: people walk on the invisible boat_deck row at y2. Two instanced meshes (timber boxes, piles).
function pierDeck(g, W, gp){
  const [x0, x1, z0, z1] = LAYOUT.pier, ex0 = W.wx(x0) - .5, ex1 = W.wx(x1) + .5, ez0 = W.wx(z0) - .5, ez1 = W.wx(z1) + .5, cx = (ex0 + ex1) / 2;
  const bents = [ez0 + .2, ez0 + 2.65, ez0 + 5.25, ez1 - .2], px = [ex0 + .2, cx, ex1 - .2];   // bent rows; the outer pile lines are the lantern rail line
  const boxes = [], piles = [], oak = ['#CF9461', '#C98C58', '#D69C69'], beam = '#9A6440';
  const B = (x, y, z, w, h, d, c, rx = 0, rz = 0) => boxes.push([x, y, z, w, h, d, c, rx, rz]);
  for (let i = 0; i < 11; i++){ const x = ex0 + .17 + i * .366, j = bents[i % 2 ? 2 : 1];   // 11 runs of .34 boards, .026 gaps, joints alternate over the inner bents
    [[ez0, j - .01], [j + .01, ez1]].forEach(([a, b], k) => B(x, 2.915, (a + b) / 2, .34, .17, b - a, oak[(i + k * 2) % 3])); }
  bents.forEach(z => B(cx, 2.645, z, ex1 - ex0 + .3, .37, .25, beam));   // crossheads, heads poke out past the deck edge
  [ex0 - .03, ex1 + .03].forEach(x => B(x, 2.35, (ez0 + ez1) / 2, .18, .22, ez1 - ez0 - .1, beam));   // side ties
  bents.forEach((z, r) => px.forEach((x, c) => { if (c !== 1 && (r === 0 || r === 3)) return; piles.push([x, z]); }));   // the four corner piles are the lantern piles (drawn with the rail)
  const X = (a, b, y0, y1, along, at) => { const len = Math.hypot(b - a, y1 - y0), ang = Math.atan2(b - a, y1 - y0), m = (a + b) / 2, y = (y0 + y1) / 2;
    [ang, -ang].forEach(t => along === 'z' ? B(at, y, m, .12, len, .15, beam, t, 0) : B(m, y, at, .15, len, .12, beam, 0, -t)); };
  for (let r = 0; r < 3; r++) X(bents[r] + .14, bents[r + 1] - .14, .9, 2.24, 'z', ex1 + .03);   // east side, every bay
  [[px[0] + .14, px[1] - .14], [px[1] + .14, px[2] - .14]].forEach(([a, b]) => X(a, b, .9, 2.24, 'x', ez1 - .05));   // the sea end
  B(ex0 + .17, 2.4, gp, .3, .85, .9, beam);   // landing riser under the gangplank step
  B(ex0 + .14, 3.03, gp - .9, .12, .06, .3, C.ink); B(ex0 + .14, 3.1, gp - .9, .07, .05, .44, C.ink);   // cleat
  // the boardwalk up to the island: the same boards (5 runs) and crossheads; a dark sill fills under the boards where the sand is level with the deck, short piles where it dips
  LAYOUT.boardwalk.forEach(([bx0, bx1, bz0c, bz1c]) => { const a0 = W.wx(bx0) - .5, a1 = W.wx(bx1) + .5, z0w = W.wx(bz0c) - .5, z1w = W.wx(bz1c) + .5, mx = (a0 + a1) / 2, n = Math.round((a1 - a0) / .4);
    const gAt = z => boardwalkGround(Math.min(bz1c, Math.max(bz0c, Math.round(z - W.wx(0)))));
    const bb = [z0w + .25, z0w + 2.25, z0w + 4.5, z0w + 5.5];
    for (let i = 0; i < n; i++){ const x = a0 + .2 + i * .4, j = bb[i % 2 ? 2 : 1];
      [[z0w, j - .01], [j + .01, z1w]].forEach(([a, b], k) => B(x, 2.915, (a + b) / 2, .37, .17, b - a, oak[(i + k * 2 + 1) % 3])); }
    bb.forEach(z => B(mx, 2.645, z, a1 - a0 + .3, .37, .25, beam));
    let lvl = z0w; while (lvl < z1w && gAt(lvl + .5) >= 3) lvl += 1;   // the level part runs from the island end to the first dip
    if (lvl > z0w) B(mx, 2.23, (z0w + lvl) / 2, a1 - a0 - .1, .46, lvl - z0w, beam);
    if (lvl < z1w) [a0 - .03, a1 + .03].forEach(x => B(x, 2.35, (lvl + z1w) / 2, .18, .22, z1w - lvl - .05, beam));
    bb.forEach(z => { const gy = gAt(z); if (gy < 3) [a0 + .2, a1 - .2].forEach(x => piles.push([x, z, gy])); }); });
  const tim = new THREE.InstancedMesh(roundBox(1, 1, 1, .06), clay('#ffffff'), boxes.length), o = new THREE.Object3D(), col = new THREE.Color();
  boxes.forEach(([x, y, z, w, h, d, c, rx, rz], i) => { o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.scale.set(w, h, d); o.updateMatrix(); tim.setMatrixAt(i, o.matrix); tim.setColorAt(i, col.set(c)); });
  const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .15, 1, 12), mat(C.bark), piles.length);
  piles.forEach(([x, z, y0 = 0], i) => { o.position.set(x, (y0 + 2.46) / 2, z); o.rotation.set(0, 0, 0); o.scale.set(1, 2.46 - y0, 1); o.updateMatrix(); pil.setMatrixAt(i, o.matrix); });
  [tim, pil].forEach(m => { m.castShadow = m.receiveShadow = true; g.add(m); }); tim.name = 'pier deck'; pil.name = 'pier piles';
}
function pierLathe(profile, segments){
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
function pierGrass(){
  const pot = new THREE.Group(); pot.name = 'pier dune grass';
  pierMesh(pot, pierLathe([[0, 0], [.105, 0], [.123, .013], [.144, .16], [.169, .177], [.18, .197], [.175, .223], [.159, .233], [.137, .228], [.129, .184], [0, .184]], 20), C.cream);
  cyl(pot, .132, .02, C.ink, 0, .187, 0, 16);
  const leaf = new THREE.Shape(); leaf.moveTo(-.019, 0);
  leaf.bezierCurveTo(-.028, .13, .056, .328, .188, .367); leaf.bezierCurveTo(.14, .298, .061, .176, .024, 0); leaf.closePath();
  const blade = pierExtrude(leaf, .012, .007);
  for (let i = 0; i < 7; i++){ const angle = i * Math.PI * 2 / 7, stem = pierMesh(pot, blade, C.leaf);
    stem.position.set(.042 * Math.cos(angle), .194, -.042 * Math.sin(angle)); stem.rotation.y = angle; stem.scale.set(i % 2 ? .75 : 1, i % 2 ? 1 : .75, 1); }
  return pot;
}
// The same octagonal lantern sits on a taller gateway stem (owner 2026-12-09, plan A).
function pierLantern(stem, openRibSides){   /* camp ribs have hidden ends: open triangular rods save 288 triangles across the pair */
  const lamp = new THREE.Group(); lamp.name = 'pier octagonal lantern';
  pierMesh(lamp, pierLathe([[0, 0], [.158, 0], [.168, .022], [.166, .068], [.114, .098], [.087, .126], [.071, stem - .049], [.109, stem - .038], [.119, stem - .021], [.116, stem], [0, stem]], 8), C.oak);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(.104, .111, .206, 8), new THREE.MeshStandardMaterial({ color: C.cream, emissive: C.sun, emissiveIntensity: TUNING.pier.lampGlow, roughness: .5 }));
  glass.name = 'opal glass'; glass.position.y = stem + .103; lamp.add(glass);
  const ribs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.005, .006, .21, openRibSides ?? 6, 1, openRibSides != null), mat(C.oak), 8);
  const rib = new THREE.Object3D();
  for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4; rib.position.set(.108 * Math.sin(a), glass.position.y, .108 * Math.cos(a)); rib.updateMatrix(); ribs.setMatrixAt(i, rib.matrix); }
  lamp.add(ribs);
  pierMesh(lamp, pierLathe([[0, stem + .201], [.145, stem + .201], [.153, stem + .22], [.145, stem + .242], [.071, stem + .292], [.042, stem + .32], [0, stem + .32]], 8), C.teal);
  return lamp;
}

export function buildPier(game){
  const W = game.world, g = new THREE.Group(), wx = i => W.wx(i), V = V3, [x0, x1, z0, z1] = LAYOUT.pier;
  // rope rail on the rail line x0-.3 / x1+.3: even posts corner to corner, lamps stand on the four corners, the only opening is the gangplank (QC rules, design/pier/qc-placement.md, owner 2026-12-09)
  const RX = { [x0]: wx(x0) - .3, [x1]: wx(x1) + .3 }, cz0 = wx(z0) - .3, cz1 = wx(z1) + .3, gp = wx(TRADE_BOAT.plankZ);
  const railZ = { [x1]: [0, 1, 2, 3, 4].map(i => cz0 + i * (cz1 - cz0) / 4), [x0]: [cz0, cz0 + (cz1 - cz0) / 4, gp - .55, gp + .55, gp + .55 + (cz1 - gp - .55) / 2, cz1] };
  [x0, x1].forEach(x => { const zsr = railZ[x], X = RX[x];
    zsr.forEach((Z, i) => { const corner = i === 0 || i === zsr.length - 1; if (corner){ cyl(g, .15, 3.4, C.bark, X, 1.7, Z, 12, .14); return; } cyl(g, .06, .5, C.oak, X, 3.25, Z, 8); });   // corners: piles that carry the lanterns
    for (let i = 0; i < zsr.length - 1; i++){ const a = zsr[i], b = zsr[i + 1]; if (x === x0 && a < gp && b > gp) continue; rope(g, V(X, 3.32, a), V(X, 3.32, b)); } });   // skip only the gangplank gap
  deckCells(W); pierDeck(g, W, gp);
  // West-facing cushion seats stand back toward the lane (owner 2026-12-09, plan A).
  const deckY = W.top(x1, z0), seatY = TUNING.pier.seatHeight, seats = g.userData.seats = [], bench = pierBench(seatY);
  [98, 101.65].forEach(z => { const placed = z === 98 ? bench : bench.clone(); placed.position.set(wx(54.85), deckY, wx(z)); g.add(placed);
    for (const dz of [-.57, 0, .57]) seats.push({ x: wx(54.82), y: deckY + seatY, z: wx(z + dz), face: -Math.PI / 2, standX: wx(x1 - 1) + .25, deckY }); });
  const pot = pierGrass(); pot.scale.setScalar(1.5); pot.position.set(wx(54.95), deckY, wx(99.8)); g.add(pot);   // 1.5x so it reads at phone size like the mockup (owner 2026-12-09)
  const gateway = pierLantern(.32), pathLamp = pierLantern(.14); gateway.scale.setScalar(1.8); pathLamp.scale.setScalar(1.45);   // chunky, readable lanterns at phone size (zoom check 2026-12-09)
  g.userData.lamps = [[RX[x0], cz0, gateway], [RX[x1], cz0, gateway.clone()], [RX[x0], cz1, pathLamp], [RX[x1], cz1, pathLamp.clone()]].map(([X, Z, lamp]) => {   // the four deck corners, on the rail line (QC R1/R2)
    lamp.position.set(X, deckY + .44, Z); g.add(lamp);
    const glass = lamp.getObjectByName('opal glass'); game.day?.lamp(V(X, deckY + .44 + glass.position.y * lamp.scale.y + .15, Z), glass.material, 3.9); return lamp; });
  // no rowboat in the berth any more (owner 2026-12-08: remove the small boat beside the player at spawn)
  // the trading boat (owner, 2026-12-05): moored along the west side of the deck, its shop counter facing the pier; it bobs and smokes by itself
  { const T = TRADE_BOAT, trade = buildTradeBoat(), y = T.deckY + .03 - trade.userData.deckTop; trade.position.set(wx(T.cx), y, wx(T.cz)); g.add(trade); g.userData.trade = trade;
    const { floor, wall } = tradeBoatCells(); floor.forEach(([x, z]) => W.set(x, T.deckY - 1, z, BLOCK.boat_deck)); wall.forEach(([x, z]) => { W.set(x, T.deckY, z, BLOCK.boat_deck); W.set(x, T.deckY + 1, z, BLOCK.boat_deck); });
    const lock = W.lock; W.lock = (x, z, y) => inRect(T.area, x, z) || (lock ? lock(x, z, y) : false);   /* y passes through: the banks and the cat's route lock by height */
    // the gangplank: a short plank walk with rope hand lines from the deck's edge to the pier (its own group: it goes away with the boat, trade-boat-day.js)
    const pg = new THREE.Group(); g.add(pg); g.userData.tradePlank = pg;
    const gx0 = wx(T.cx + 2) - .45, gx1 = wx(x0) - .5, gz = wx(T.plankZ), gm = (gx0 + gx1) / 2;
    box(pg, gx1 - gx0, .08, .86, C.oak, gm, T.deckY - .02, gz); [-.3, 0, .3].forEach(d => box(pg, gx1 - gx0, .012, .05, C.bark, gm, T.deckY + .025, gz + d));
    [-.42, .42].forEach(d => { [gx0 + .05, gx1 - .1].forEach(x => cyl(pg, .04, .7, C.oak, x, T.deckY + .33, gz + d, 8)); rope(pg, V(gx0 + .05, T.deckY + .66, gz + d), V(gx1 - .1, T.deckY + .66, gz + d), .08, C.cream, .02); });
    rope(pg, V(wx(x0) - .3, 3.32, wx(T.cz - 2)), V(wx(T.cx + 2) - .1, T.deckY + .1, wx(T.cz - 2) + .3), .15, C.cream, .025);
    rope(pg, V(wx(x0) - .3, 3.32, wx(T.cz + 3)), V(wx(T.cx + 2) - .1, T.deckY + .1, wx(T.cz + 3) - .2), .15, C.cream, .025); }
  /* keep-out boxes in world xz (benches, pot, lamps, rope rails) so nothing else is ever stood on them: the fishing sign picks its spot around these (owner 2026-12-10) */
  const box4 = (x, z, hx, hz) => ({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz });
  g.userData.pot = { x: wx(54.95), z: wx(99.8) };
  g.userData.keepOut = [...[98, 101.65].map(z => box4(wx(54.85), wx(z), .35, .95)), box4(wx(54.95), wx(99.8), .45, .45),
    ...g.userData.lamps.map(l => box4(l.position.x, l.position.z, .35, .35)), ...[x0, x1].map(x => ({ x0: RX[x] - .08, x1: RX[x] + .08, z0: cz0, z1: cz1 }))];
  game.scene.add(g); return g;
}
// ---- fishing stop 1: the beach jetty (owner 2026-12-10, option B, design/fishing/deck/deck.md) and the small platforms at stops 2-5 ----
// The same timber as the pier (oak boards, dark crossheads and ties, round bark piles, cream rope, the teal-cap lantern), with light chamfered
// pieces so the jetty stays under 4,100 triangles and a platform under 1,500. People walk on invisible boat_deck blocks laid at every load
// (old saves get them too, like the pier deck); the deck cells are protected (island-layout.js PROTECTED), so nobody digs or builds there.
let timberGeo = null;
function timber(boxes, piles, pileTop){   /* boxes: [x, y, z, w, h, d, colour, rx, rz]; piles: [x, z, y0] (round, up to pileTop). Two instanced meshes */
  timberGeo = timberGeo || (() => { const s = new THREE.Shape(), r = .06; s.moveTo(-.5 + r, -.5 + r); s.lineTo(.5 - r, -.5 + r); s.lineTo(.5 - r, .5 - r); s.lineTo(-.5 + r, .5 - r); s.lineTo(-.5 + r, -.5 + r);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1 - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r * .9, bevelSegments: 1, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, r - .5, 0); g.computeVertexNormals(); return g; })();   /* a chamfered box: 28 triangles */
  const g = new THREE.Group(), o = new THREE.Object3D(), col = new THREE.Color();
  const tim = new THREE.InstancedMesh(timberGeo, clay('#ffffff'), boxes.length);
  boxes.forEach(([x, y, z, w, h, d, c, rx = 0, rz = 0], i) => { o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.scale.set(w, h, d); o.updateMatrix(); tim.setMatrixAt(i, o.matrix); tim.setColorAt(i, col.set(c)); });
  const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .14, 1, 8), mat(C.bark), Math.max(1, piles.length)); pil.count = piles.length;
  piles.forEach(([x, z, y0], i) => { o.position.set(x, (y0 + pileTop) / 2, z); o.rotation.set(0, 0, 0); o.scale.set(1, pileTop - y0, 1); o.updateMatrix(); pil.setMatrixAt(i, o.matrix); });
  [tim, pil].forEach(m => { m.castShadow = m.receiveShadow = true; g.add(m); }); tim.name = 'timber'; pil.name = 'piles'; return g;
}
const OAK = ['#CF9461', '#C98C58', '#D69C69'], BEAM = '#9A6440';
/* ---- old saves (final review 2, I1): the decks never delete or lock a player's blocks ----
   A save from before the jetty and platforms (2026-12-10) can hold a player's build or hole on a deck cell (the open sea and those banks were free).
   The deck is laid only on a cell that holds nothing but the island as it was laid (or the deck itself); a cell with a player's block or hole keeps it,
   gets no deck block, and stays free to dig and build (deckLocked). Every other deck cell is locked, so it stays as laid. */
function naturalBlock(x, y, z){ const c = columnAt(x, z), top = c.top; if (y >= top) return 0; if (y === top - 1) return BLOCK[c.surface]; if (y === 0) return BLOCK.bedrock;
  if (y >= top - 1 - c.soilDepth){ const u = BLOCK[UNDER[c.surface] || c.under]; return u === BLOCK.stone ? -1 : u; } return -1; }   /* -1: stone, gold or an ore */
const naturalOk = (b, e) => (e === -1 ? b !== 0 : e === 0 ? !b || b === BLOCK.leaves : b === e);   /* a tree's leaves overhead count as the island's own */
export function columnNatural(W, x, z){ for (let y = 0; y < W.H; y++) if (!naturalOk(W.get(x, y, z), naturalBlock(x, y, z))) return false; return true; }
const jettyFree = (W, x, z) => { for (let y = 1; y < W.H; y++) if (W.get(x, y, z)) return false; const b = W.get(x, 0, z); return !b || b === BLOCK.boat_deck || b === naturalBlock(x, 0, z); };
const platformWetFree = (W, x, z, deckY) => { for (let y = columnAt(x, z).top; y < W.H; y++){ const b = W.get(x, y, z); if (b && b !== BLOCK.leaves && !(y === deckY && b === BLOCK.boat_deck)) return false; } return true; };
/* is this deck cell locked? Only where the deck is really laid (jetty and platform water cells: the deck block is there, nothing of a player's on it) or, on a platform's bank row, the bank is as laid */
export function deckLocked(W, x, z){
  if (inRect(LAYOUT.jetty.deck, x, z)) return W.get(x, 0, z) === BLOCK.boat_deck && jettyFree(W, x, z);
  const p = LAYOUT.platforms.find(p => p && inRect(p.deck, x, z)); if (!p) return false;
  if (!isWater(x, z)) return columnNatural(W, x, z);
  const y = platformTop(p) - 1; return W.get(x, y, z) === BLOCK.boat_deck && platformWetFree(W, x, z, y);
}
export function jettyCells(W){ const [x0, x1, z0, z1] = LAYOUT.jetty.deck, lk = W.lock, kept = []; W.lock = null;   /* protected cells: lift the lock while the deck is laid */
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++){ if (jettyFree(W, x, z)) W.set(x, 0, z, BLOCK.boat_deck); else kept.push([x, z]); } W.lock = lk; return kept; }
export function buildJetty(game){
  const W = game.world, J = LAYOUT.jetty, [x0, x1, z0, z1] = J.deck, ex0 = W.wx(x0) - .5, ex1 = W.wx(x1) + .5, ez0 = W.wx(z0) - .5, ez1 = W.wx(z1) + .5, top = 1;
  jettyCells(W);
  const boxes = [], piles = [], B = (...a) => boxes.push(a);
  for (let i = 0; i < 10; i++){ const z = ez0 + .15 + i * .3, j = ex0 + (i % 2 ? 2.5 : 3.5);   /* 10 runs of boards along the shore, butt joints alternating over the inner crossheads */
    [[ex0, j - .01], [j + .01, ex1]].forEach(([a, b], k) => B((a + b) / 2, top - .085, z, b - a, .17, .28, OAK[(i + k * 2) % 3])); }
  const bx = [ex0 + .2, ex0 + 2.5, ex0 + 3.5, ex1 - .2]; bx.forEach(x => B(x, top - .355, (ez0 + ez1) / 2, .25, .37, ez1 - ez0 + .25, BEAM));   /* crossheads */
  [ez0 + .03, ez1 - .03].forEach(z => B((ex0 + ex1) / 2, top - .65, z, ex1 - ex0 - .1, .22, .18, BEAM));   /* side ties */
  [[bx[0] + .14, bx[1] - .14], [bx[2] + .14, bx[3] - .14]].forEach(([a, b]) => { const len = Math.hypot(b - a, .9), t = Math.atan2(b - a, .9); [t, -t].forEach(r => B((a + b) / 2, top - .95, ez1 - .05, .15, len, .12, BEAM, 0, -r)); });   /* X braces on the sea face */
  [ex0 + .2, (ex0 + ex1) / 2, ex1 - .2].forEach(x => piles.push([x, ez1 - .2, -1.4], [x, ez0 + .35, -.2]));   /* 6 piles: the sea row down to the sea floor, the shore row into the sand */
  const g = timber(boxes, piles, top - .5); g.name = 'beach jetty';
  /* no rope rail (owner fix7, 2026-12-10): the teal-cap lantern on the south-west corner and the two fish signs on the side edges (signSpots) */
  const lampAt = [ex0 + .12, ez1 - .12], V = V3;
  const lamp = pierLantern(.32); lamp.scale.setScalar(1.6); lamp.position.set(lampAt[0], top, lampAt[1]); g.add(lamp);
  const glass = lamp.getObjectByName('opal glass'); game.day?.lamp(V(lampAt[0], top + glass.position.y * 1.6 + .15, lampAt[1]), glass.material, 3.9);
  const box4 = (x, z, h) => ({ x0: x - h, x1: x + h, z0: z - h, z1: z + h });
  g.userData.keepOut = [box4(lampAt[0], lampAt[1], .35), ...signSpots(W, 0).map(s => box4(s.x, s.z, .2))];
  g.userData.bounds = { x0: ex0 + .22, x1: ex1 - .22, z0: ez0, z1: ez1 - .2 };   /* home.js keeps people on the deck (the north edge is open) */
  game.scene.add(g); return g;
}
/* the fish signs of one fishing stop (owner fix7, design A "carved mackerel", design/fishing/sign/sign.md), in world units: { x, y, z, yaw }.
   Stop 0, the beach jetty: two signs, one on each side edge (row 102, the post on the deck rim outside the walkable bounds), each looking out over
   the water beside it and turned a little toward the open sea to the south; the stall, cat and child cells (row 103) stay clear.
   Stops 1-4, a platform: one sign on the lip of the water cell that is not the child's, at its outside corner, looking straight out over the water. */
export function signSpots(W, i){
  if (i === 0){ const [x0, x1, , ] = LAYOUT.jetty.deck, z = W.wx(LAYOUT.jetty.deck[2] + 1), y = 1;
    return [{ x: W.wx(x0) - .5 + .14, y, z, yaw: -Math.PI / 2 + .45 }, { x: W.wx(x1) + .5 - .14, y, z, yaw: Math.PI / 2 - .45 }]; }
  const p = LAYOUT.platforms[i]; if (!p) return [];
  const [x0, x1, z0, z1] = p.deck, wet = []; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (isWater(x, z)) wet.push([x, z]);
  const c = wet.find(([x, z]) => x !== p.stand[0] || z !== p.stand[1]); if (!c) return [];
  const lx = (x0 + x1) / 2, lz = (z0 + z1) / 2, mx = wet.reduce((a, q) => a + q[0], 0) / wet.length, mz = wet.reduce((a, q) => a + q[1], 0) / wet.length;
  const out = [Math.sign(mx - lx), Math.sign(mz - lz)], sd = [Math.sign(c[0] - p.stand[0]), Math.sign(c[1] - p.stand[1])];
  return [{ x: W.wx(c[0]) + out[0] * .36 + sd[0] * .08, y: platformTop(p) + .05, z: W.wx(c[1]) + out[1] * .36 + sd[1] * .08, yaw: Math.atan2(out[0], out[1]) }];
}
/* a small fishing platform (2 x 2: the bank row and the water row), flush with the bank; the fish sign stands on it (home.js buildFishSpots) */
export const platformTop = p => { const [x0, x1, z0, z1] = p.deck; let top = 1; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!isWater(x, z)) top = Math.max(top, columnAt(x, z).top); return top; };   /* the bank as the island laid it (a tree's leaves overhead do not count) */
export function platformCells(W, p){ const [x0, x1, z0, z1] = p.deck, top = platformTop(p), lk = W.lock; W.lock = null;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (isWater(x, z) && platformWetFree(W, x, z, top - 1)){ for (let y = top; y < top + 3; y++) if (W.get(x, y, z) === BLOCK.leaves) W.set(x, y, z, 0); W.set(x, top - 1, z, BLOCK.boat_deck); }   /* headroom: only a tree's leaves are cleared */
  W.lock = lk; return top; }
export function buildPlatform(game, p){
  const W = game.world, [x0, x1, z0, z1] = p.deck, top = platformCells(W, p), ex0 = W.wx(x0) - .5, ex1 = W.wx(x1) + .5, ez0 = W.wx(z0) - .5, ez1 = W.wx(z1) + .5;
  const wet = []; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (isWater(x, z)) wet.push([x, z]);
  const along = x0 === x1 || wet.every(c => c[0] === wet[0][0]) ? 'z' : 'x';   /* the water row runs along z (an east or west bank) or along x */
  const boxes = [], piles = [], B = (...a) => boxes.push(a), y = top + .05;
  for (let i = 0; i < 7; i++){ const t = i * 2 / 7 + 1 / 7 - 1; /* 7 boards across the bank line, each the platform's full reach out */
    if (along === 'z') B((ex0 + ex1) / 2, y - .085, (ez0 + ez1) / 2 + t, 2, .17, .26, OAK[i % 3]); else B((ex0 + ex1) / 2 + t, y - .085, (ez0 + ez1) / 2, .26, .17, 2, OAK[i % 3]); }
  const wc = wet.reduce((a, c) => [a[0] + W.wx(c[0]) / wet.length, a[1] + W.wx(c[1]) / wet.length], [0, 0]), out = along === 'z' ? [Math.sign(wc[0] - (ex0 + ex1) / 2), 0] : [0, Math.sign(wc[1] - (ez0 + ez1) / 2)];
  const bed = Math.min(...wet.map(([x, z]) => W.top(x, z))), rim = .78;   /* the outer crosshead and two piles down to the bed */
  if (along === 'z'){ B(wc[0] + out[0] * rim * .5 + out[0] * .05, y - .3, (ez0 + ez1) / 2, .24, .3, 2.2, BEAM); B((ex0 + ex1) / 2, y - .3, (ez0 + ez1) / 2, .24, .3, 2.2, BEAM); [ez0 + .2, ez1 - .2].forEach(z => piles.push([wc[0] + out[0] * .38, z, bed - .1])); }
  else { B((ex0 + ex1) / 2, y - .3, wc[1] + out[1] * rim * .5 + out[1] * .05, 2.2, .3, .24, BEAM); B((ex0 + ex1) / 2, y - .3, (ez0 + ez1) / 2, 2.2, .3, .24, BEAM); [ex0 + .2, ex1 - .2].forEach(x => piles.push([x, wc[1] + out[1] * .38, bed - .1])); }
  const g = timber(boxes, piles, y - .3); g.name = 'fishing platform';
  piles.forEach(([x, z]) => cyl(g, .1, .14, C.bark, x, y + .07, z, 8));   /* pile tops poke through the boards: mooring posts */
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
  const [a, b] = archFeet([ax, az]).map(p => wcol(game, ...p)), barY = Math.max(a.y, b.y) + 2.7;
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
  game.scene.add(g); return g;
}

// The captain's camp on the sand south of the yard path (owner pick B 2026-12-18): his crate stage, two lanterns, a striped tent,
// a sea chest, a brass telescope on the skull island, bunting, and KayKit crates, barrels, planks, rope and storm junk
export function buildCaptainCamp(game){
  const H = TUNING.harbour, P = H.camp, [fx, fz] = LAYOUT.yard.frame, g = new THREE.Group(), navy = '#2C3E66';
  g.name = 'captain camp';
  const at = (key, offsets = P) => {
    const p = new THREE.Group(); p.name = key; p.position.copy(wcol(game, fx + offsets[key + 'Dx'], fz + offsets[key + 'Dz'])); g.add(p); return p;
  };
  const face = (p, target) => p.rotation.y = Math.atan2(target.x - p.position.x, target.z - p.position.z);
  const knob = (p, x, y, z, c) => { const m = pierMesh(p, new THREE.IcosahedronGeometry(H.knobR), c); m.position.set(x, y, z); };
  // Flat cloth and inlaid braces only need a front and a back, even up close.
  const sheet = (p, c, a, b, d, e) => {
    const geo = new THREE.BufferGeometry(), points = e ? [a,b,d,a,d,e] : [a,b,d];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, clay(c, { side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; p.add(m);
  };
  const crate = (p, y, scale) => {
    const q = new THREE.Group(), w = H.crateW, h = H.crateH, s = H.slat, r = w / 2 - s, t = s / 2;
    q.position.y = y; q.scale.setScalar(scale); p.add(q);
    box(q, w - s, h - 2*s, w - s, C.oakL, 0, h/2, 0);
    for (const edge of [t, h-t]) box(q, w, s, w, C.bark, 0, edge, 0);
    for (const sign of [-1,1]) for (const side of [-1,1]){
      box(q, s, h - 2*s, s, C.bark, sign*(r+t), h/2, side*(r+t));
      const panel = new THREE.Group(); q.add(panel); panel.rotation.y = Math.atan2(sign, side) + Math.PI/4;
      for (const k of [-1,1]){
        const z = r + t + (k+2)*t/4;
        sheet(panel, C.bark, [-k*r,s,z], [-k*r,s+s,z], [k*r,h-s,z], [k*r,h-s-s,z]);
      }
    }
  };
  const dais = at('captain', H); crate(dais, 0, 1);
  for (const key of ['westLamp','eastLamp']){
    const p = at(key), lamp = pierLantern(H.lampStem, H.lampRibSides), glass = lamp.getObjectByName('opal glass');
    lamp.scale.setScalar(H.lampScale); p.add(lamp);
    game.day?.lamp(p.position.clone().add(V3(0, glass.position.y * H.lampScale + H.lampLift, 0)), glass.material, H.lampRange);
  }
  const tent = at('tent'), w = H.tentW/2, h = H.tentH, d = H.tentD/2, r = H.poleR, step = H.tentD/H.stripes;
  face(tent, tent.position.clone().add(V3(-1, 0, .25)));   /* door (navy flaps) looks west, at kids coming up the x70 path */
  bar(tent, V3(0,h,-d-r), V3(0,h,d+r), r, C.oak);
  sheet(tent, C.cream, [-w,0,-d], [w,0,-d], [0,h,-d]);
  for (const k of [-1,1]){
    knob(tent, 0, h, k*(d+r), C.cream);
    for (let i = 0; i < H.stripes; i++){
      const z = i*step-d;
      sheet(tent, i%2 ? C.cream : C.berry, [0,h,z], [k*w,0,z], [k*w,0,z+step], [0,h,z+step]);
    }
    const x = k*w*H.tieX, y = h*H.tieY, tie = [x,y,d];
    sheet(tent, navy, [0,h,d], [k*w,0,d], tie, [0,h-H.knobR,d]);
    sheet(tent, navy, tie, [k*w,0,d], [x,0,d]);
    knob(tent, x, y, d, C.sun);
  }
  const chest = at('chest'), a = H.chestW, b = H.chestH, lid = H.lidR, band = H.band;
  face(chest, dais.position);
  const lidPiece = (x, width, radius, c) => {
    const m = pierMesh(chest, new THREE.CylinderGeometry(radius, radius, width, H.facets, 1, false, 0, Math.PI), c);
    m.rotation.z = Math.PI/2; m.position.set(x,b,0);
  };
  box(chest, a,b,lid*2, navy, 0,b/2,0); lidPiece(0,a,lid,navy);
  for (const x of [band-a/2,a/2-band]){
    box(chest, band,b,lid*2+r, C.sun, x,b/2,0); lidPiece(x,band,lid+r/2,C.sun);
  }
  box(chest, band*2,band*2,band, C.sun, 0,b,lid); box(chest, r,band,r, C.bark, 0,b,lid+band/2);
  // KayKit pieces (owner 2026-12-18: real crates and wreckage, not a recipe sign)
  const kit = (p, name, size) => propInto(p, name, { size });
  kit(at('cargo'), 'kk-crates', H.cargoH); kit(at('barrel'), 'kk-barrels', H.barrelH);
  H.wreck.forEach(([name, dx, dz, size, yaw], i) => { const p = new THREE.Group(); p.name = 'wreck ' + i; p.position.copy(wcol(game, fx + dx, fz + dz)); p.rotation.y = yaw; g.add(p); kit(p, name, size); });
  // Sight along local +z to the actual horizon prop, even if the dock or tripod moves.
  const scope = at('scope'), pivot = V3(0,H.tripodH,0), tube = new THREE.Group(), l = H.tubeL/2;
  face(scope, game.scene.getObjectByName('skull island far away').position);
  for (let i = 0; i < H.legs; i++){
    const angle = i*2*Math.PI/H.legs;
    bar(scope, V3(Math.sin(angle)*H.tripodR,r*H.tripodR/Math.hypot(H.tripodR,H.tripodH),Math.cos(angle)*H.tripodR), pivot, r, C.oak);
  }
  scope.add(tube); tube.position.copy(pivot); tube.rotation.x = Math.PI/2-H.pitch;
  cyl(tube,H.tubeR-r,H.tubeL,C.sun,0,0,0,H.ringSides,H.tubeR);
  cyl(tube,H.tubeR,band,C.oak,0,0,0,H.ringSides);
  cyl(tube,H.tubeR+r/2,band,C.cream,0,l,0,H.ringSides);
  cyl(tube,H.tubeR-r/2,r,C.teal,0,l+band/2,0,H.ringSides);
  kit(at('boards'), 'kk-planks', H.boardsH); kit(at('coil'), 'kk-rope', H.coilH);   /* what the boat needs, piled beside its frame */
  const [left,right] = ['westPole','eastPole'].map(key => {
    const p = at(key); cyl(p,r,H.lineH,C.bark,0,H.lineH/2,0,H.facets); knob(p,0,H.lineH,0,C.sun);
    return p.position.clone().add(V3(0,H.lineH,0));
  });
  rope(g,left,right,H.lineSag,C.cream,H.lineR);
  const point = t => { const v = left.clone().lerp(right,t); v.y -= H.lineSag*(1-Math.abs(2*t-1)); return v; };
  const half = H.flagW/(2*(left.distanceTo(right) || H.flagW)), colours = [navy,C.sun,C.teal];
  for (let i = 0; i < H.flags; i++){
    const t = (i+1)/(H.flags+1), tip = point(t); tip.y -= H.flagH;
    sheet(g, colours[i%colours.length], point(t-half).toArray(), point(t+half).toArray(), tip.toArray());
  }
  game.scene.add(g); return g;
}

// five pale casting shelves (no cat yet): a thin cream tile on each cell of the pad, each at its own cell's top
export function buildCatPads(game){
  const W = game.world, g = new THREE.Group(), geo = new THREE.BoxGeometry(.94, .05, .94), m = clay('#F3E9D2'), edge = clay('#E4D3AE');
  const decks = [LAYOUT.jetty.deck, ...LAYOUT.platforms.filter(Boolean).map(p => p.deck)];   /* the jetty and the platforms have their own boards */
  for (const [cx, cz] of LAYOUT.catPads) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, z = cz + dz, y = W.top(x, z); if (!y || decks.some(r => inRect(r, x, z))) continue;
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
