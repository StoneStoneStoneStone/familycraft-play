// Robobit and TurBot's tinker yard (owner picks 2026-12-10: painting design/npc-coder/scene/tinker-v2-B.png, low-poly plan
// lp-yard-*.png + lowpoly.md, notes build-notes.md). It fills the rabbit-and-turtle plot (7 x 6 cells) instead of the old trail arch:
// a riveted steel deck with cyan seams where light runs, an L-shaped hut (back wall + a wing on the east side) under a striped awning,
// three arrow buttons (up, right, up) that light and press in turn like a little program, turning gears, a blueprint board,
// two server cabinets with blinking lights, a parts press feeding a conveyor with sparks, a dish on the roof, bench and crates.
// Grid: columns A..G = plot x0..x0+6 (west to east), rows 1..6 = plot z0..z0+5 (north = back wall, south = open front on the path).
// The robots stand on B4 (TurBot) and F4 (Robobit), see island-layout robotSpots. Props stand on invisible boat_deck blocks so nobody walks through them.
import * as THREE from 'three';
import { BLOCK, BLOCKS } from '../world/voxel.js';
import { clay } from '../fx/materials.js';
import { TUNING } from '../data/tuning.js';
import { LAYOUT } from './island-layout.js';

const C = { steel: '#7E858C', steelD: '#4F5961', steelL: '#A7ADB4', rivet: '#C9A24A', oak: '#B57A4E', oakD: '#8A5632', oakL: '#E0A86C', ink: '#3A1F08',
  cream: '#F5E6D3', orange: '#E98328', sun: '#FFC94D', gold: '#D9A23A', cyan: '#35D9E8', blue: '#2462A4', green: '#89DF47', amber: '#FFB938', lamp: '#FFD27A', roof: '#4E7DB0', roofD: '#2F557E', roofU: '#3A4A5A', btn: '#1F6FD1', btnD: '#1A4F8F' };
const mats = {}; const mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); return mats[k] || (mats[k] = clay(c, o)); };
const metal = c => mat(c, { roughness: .62 });   /* no env map on the island: real metalness renders near black, so steel is light clay */
const glow = (c, i = 1.2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .5 });
function canvasTex(w, h, draw){ const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function add(g, geo, m, x, y, z, shadow = true){ const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.castShadow = shadow; e.receiveShadow = true; g.add(e); return e; }
const box = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), typeof m === 'string' ? mat(m) : m, x, y, z);
const cyl = (g, r, h, m, x, y, z, seg = 10, r2 = r) => add(g, new THREE.CylinderGeometry(r2, r, h, seg), typeof m === 'string' ? mat(m) : m, x, y, z);
// a toothed wheel (extruded), lying in the x-y plane, axle along z
function gearGeo(teeth, r, depth){ const s = new THREE.Shape(), ri = r * .8, n = teeth * 4;
  for (let i = 0; i <= n; i++){ const a = i / n * Math.PI * 2, q = i % 4, rr = q === 1 || q === 2 ? r : ri; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const hole = new THREE.Path(); hole.absarc(0, 0, r * .22, 0, Math.PI * 2, true); s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * .25, bevelSize: r * .04, bevelSegments: 1, curveSegments: 4 }); geo.translate(0, 0, -depth / 2); return geo; }
function gear(teeth, r, depth, m){ const g = new THREE.Group(), w = new THREE.Mesh(gearGeo(teeth, r, depth), m); w.castShadow = true; g.add(w);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .3, r * .3, depth * 1.6, 12), metal(C.steelD)); hub.rotation.x = Math.PI / 2; g.add(hub);
  for (let i = 0; i < 4; i++){ const a = i * Math.PI / 2 + Math.PI / 4, b = new THREE.Mesh(new THREE.CylinderGeometry(r * .07, r * .07, depth * 1.5, 6), mat(C.rivet)); b.rotation.x = Math.PI / 2; b.position.set(Math.cos(a) * r * .55, Math.sin(a) * r * .55, 0); g.add(b); }
  return g; }
// a bent pipe through points
function pipe(g, pts, r, c){ const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .1); const e = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 8), mat(c)); e.castShadow = true; g.add(e); return e; }
// steel plate with rivets and panel lines (walls, deck)
const plateTex = (cols, rows, base = C.steel, line = C.steelD) => canvasTex(64 * cols, 64 * rows, (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++){ const px = i * 64, py = j * 64;
    const gr = x.createLinearGradient(px, py, px + 64, py + 64); gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.10)'); x.fillStyle = gr; x.fillRect(px + 2, py + 2, 60, 60);
    x.strokeStyle = line; x.lineWidth = 3; x.strokeRect(px + 1.5, py + 1.5, 61, 61);
    x.fillStyle = C.rivet; [[8, 8], [56, 8], [8, 56], [56, 56]].forEach(([a, b]) => { x.beginPath(); x.arc(px + a, py + b, 3.2, 0, 7); x.fill(); }); }
});
// blueprint sheets: white line drawings on blue (a rabbit robot head, gears, a turtle robot, a part)
function blueprint(kind){ return canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = C.blue; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(167,216,255,.35)'; x.lineWidth = 1; for (let i = 16; i < w; i += 16){ x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
  x.strokeStyle = '#F5FBFF'; x.lineWidth = 6; x.lineJoin = 'round'; x.strokeRect(10, 10, w - 20, h - 20); x.lineWidth = 7;
  const gearPath = (cx, cy, r, n) => { x.beginPath(); for (let i = 0; i <= n * 4; i++){ const a = i / (n * 4) * Math.PI * 2, q = i % 4, rr = q === 1 || q === 2 ? r : r * .78; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.stroke(); x.beginPath(); x.arc(cx, cy, r * .3, 0, 7); x.stroke(); };
  if (kind === 'rabbit'){ x.strokeRect(70, 40, 30, 60); x.strokeRect(150, 40, 30, 60); x.strokeRect(55, 100, 145, 100); x.strokeRect(80, 128, 30, 26); x.strokeRect(145, 128, 30, 26); x.strokeRect(110, 170, 16, 18); x.strokeRect(128, 170, 16, 18); }
  else if (kind === 'gears'){ gearPath(105, 110, 62, 10); gearPath(185, 175, 40, 8); }
  else if (kind === 'turtle'){ x.beginPath(); x.ellipse(128, 150, 85, 55, 0, Math.PI, 0); x.closePath(); x.stroke(); x.strokeRect(60, 160, 26, 40); x.strokeRect(170, 160, 26, 40); x.strokeRect(190, 95, 50, 40); }
  else { x.strokeRect(50, 70, 150, 50); for (let i = 0; i < 5; i++) x.strokeRect(70 + i * 24, 150, 16, 50); gearPath(200, 200, 26, 8); }
}); }
// an arrow on a glowing orange cap ('up' or 'right' as seen from the yard)
const arrowTex = dir => canvasTex(128, 128, (x, w, h) => {
  x.fillStyle = '#1A4F8F'; x.fillRect(0, 0, w, h); const gr = x.createRadialGradient(64, 60, 10, 64, 64, 80); gr.addColorStop(0, '#5CC4FF'); gr.addColorStop(1, '#1F6FD1'); x.fillStyle = gr; x.fillRect(6, 6, w - 12, h - 12);
  x.translate(64, 64); if (dir === 'right') x.rotate(Math.PI / 2); x.fillStyle = '#F2FBFF';
  x.beginPath(); x.moveTo(0, -42); x.lineTo(34, -4); x.lineTo(13, -4); x.lineTo(13, 40); x.lineTo(-13, 40); x.lineTo(-13, -4); x.lineTo(-34, -4); x.closePath(); x.fill();
});
// the awning's stripes: cream and orange bands across the slope
const roofTex = n => canvasTex(32 * n, 64, (x, w, h) => { x.fillStyle = C.roof; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++){ const gr = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = gr; x.fillRect(i * 32, 0, 32, h); }
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, h * .48, w, 3); });
// server front: vents and two light strips (the lights are separate meshes so they can blink)
const serverTex = canvasTex(64, 96, (x, w, h) => { x.fillStyle = '#6E757C'; x.fillRect(0, 0, w, h); x.fillStyle = C.steelD; x.fillRect(4, 4, w - 8, h - 8); x.fillStyle = '#5D666E';
  for (let i = 0; i < 4; i++) x.fillRect(12, 52 + i * 9, 40, 4); x.fillStyle = C.rivet; [[8, 8], [56, 8], [8, 88], [56, 88]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 2.6, 0, 7); x.fill(); }); });

export function buildRobotYard(game){
  const W = game.world, P = LAYOUT.rabbitTurtle.plot, x0 = P[0], z0 = P[2], cols = P[1] - P[0] + 1, rows = P[3] - P[2] + 1;
  // the deck sits on the plot's ground (the robots' cell D4); any hill blocks poking above it inside the plot are cleared (the back corner meets the mountain foot)
  const y0 = W.top(x0 + 3, z0 + 3);
  for (let x = x0; x <= P[1]; x++) for (let z = z0; z <= P[3]; z++) for (let y = y0; y < W.H; y++){ const i = W.idx(x, y, z); if (W.cells[i] && W.cells[i] !== BLOCK.boat_deck) W.cells[i] = 0; }
  const cx = c => W.wx(x0 + c), cz = r => W.wx(z0 + r);   // c 0..6 = A..G, r 0..5 = rows 1..6 (cell centres)
  const g = new THREE.Group(); g.name = 'robot yard';
  const anim = { roofStrips: [], buttons: [], gears: [], seams: [], lights: [], press: null, blanks: [], rollers: [], belt: null, spark: null, dish: null, cogs: [] };
  const left = W.wx(x0) - .5, back = W.wx(z0) - .5, right = W.wx(P[1]) + .5, front = W.wx(P[3]) + .5;

  // ---- steel deck: one riveted plate per cell (one texture), plus cyan seam strips where light runs ----
  const deckT = plateTex(cols, rows, '#A3ABB2', '#6E777F'); const deck = box(g, cols, .04, rows, new THREE.MeshStandardMaterial({ map: deckT, roughness: .6 }), (left + right) / 2, y0 + .0, (back + front) / 2);   /* top 2 cm over the ground: feet barely sink */
  deck.castShadow = false;
  box(g, cols + .12, .06, rows + .12, metal(C.steelD), (left + right) / 2, y0 - .02, (back + front) / 2).castShadow = false;
  // seam route (lowpoly.md: the line between C and D down the yard, and the line between rows 4 and 5 across it, plus the back edge of the walk)
  const seamRoute = [];
  for (let r = 1; r < rows; r++) seamRoute.push({ x: left + 3, z: back + r + .5, along: 'z', line: 0 });
  for (let c = 0; c < cols; c++) seamRoute.push({ x: left + c + .5, z: back + 4, along: 'x', line: 1 });
  for (let c = 1; c < 5; c++) seamRoute.push({ x: left + c + .5, z: back + 2, along: 'x', line: 2 });
  seamRoute.forEach((s, i) => { const m = glow(C.cyan, .4); const e = box(g, s.along === 'x' ? .96 : .07, .02, s.along === 'x' ? .07 : .96, m, s.x, y0 + .025, s.z); e.castShadow = false; anim.seams.push({ m, i, line: s.line, glow: 0 }); });

  // ---- the L-shaped hut: back wall along row 1, east wing along column G rows 1-3 ----
  const wallH = 2.5, wallT = .35;
  const backT = plateTex(14, 5, '#8A939A', '#5E676F'); backT.wrapS = backT.wrapT = THREE.RepeatWrapping;
  const wallM = new THREE.MeshStandardMaterial({ map: backT, roughness: .65 });
  box(g, cols, wallH, wallT, wallM, (left + right) / 2, y0 + wallH / 2, back + wallT / 2);
  const wingLen = 3, wingT = plateTex(6, 5, '#8A939A', '#5E676F');
  box(g, wallT, wallH, wingLen, new THREE.MeshStandardMaterial({ map: wingT, roughness: .65 }), right - wallT / 2, y0 + wallH / 2, back + wingLen / 2);
  // oak frame: corner posts, a front post at the wing's end and one at the west end, a header beam on both runs, steel shoes
  const post = (x, z) => { box(g, .26, wallH + .35, .26, metal(C.roofD), x, y0 + (wallH + .35) / 2, z); box(g, .34, .18, .34, metal(C.steelD), x, y0 + .09, z); box(g, .1, .1, .1, C.rivet, x, y0 + wallH * .55, z + .14); };
  post(left + .13, back + .13); post(right - .13, back + .13); post(right - .13, back + wingLen - .13); post(left + .13, back + 1.35);
  box(g, cols, .24, .3, metal(C.roofD), (left + right) / 2, y0 + wallH + .1, back + .15); box(g, .3, .24, wingLen, metal(C.roofD), right - .15, y0 + wallH + .1, back + wingLen / 2);
  [[left + .8, back + .5], [right - .5, back + 1.0]].forEach(([x, z], i) => { const br = box(g, .14, .14, .9, metal(C.roofD), x, y0 + wallH - .25, z); br.rotation.x = i ? 0 : -.6; });
  // awning: a sloped striped roof over row 1 and the wing, with a scalloped front lip
  // roof (owner 2026-12-10): flat blue-steel slab over the L, no slope, laid as two pieces that meet without overlapping at the corner;
  // solar panels on top; a steel lip with a running cyan light strip on the open edges
  const roofY = y0 + wallH + .22, roofT = .14, backD = 1.6, wingW = 1.4;
  const slab = (w, d, x, z) => { box(g, w, roofT, d, [mat(C.roofD), mat(C.roofD), new THREE.MeshStandardMaterial({ map: roofTex(Math.round(w / .25)), roughness: .6 }), mat(C.roofU), mat(C.roofD), mat(C.roofD)], x, roofY, z); };
  slab(cols, backD, (left + right) / 2, back + backD / 2);
  slab(wingW, wingLen + .2 - backD, right - wingW / 2, back + backD + (wingLen + .2 - backD) / 2);
  const lip = (w, d, x, z, along) => { box(g, w, .16, d, mat(C.roofD), x, roofY - .05, z); const m = glow(C.cyan, .8);
    const e = box(g, along === 'x' ? w - .1 : .03, .04, along === 'x' ? .03 : d - .1, m, x + (along === 'x' ? 0 : -d / 2 - .02 - .01), roofY - .08, z + (along === 'x' ? d / 2 + .02 : 0)); e.castShadow = false; anim.roofStrips.push(m); };
  lip(cols - wingW, .1, left + (cols - wingW) / 2, back + backD + .05, 'x');               // front edge of the back run
  lip(wingW, .1, right - wingW / 2, back + wingLen + .25, 'x');                         // front edge of the wing
  { const m = glow(C.cyan, .8), z0w = back + backD, z1w = back + wingLen + .2; box(g, .1, .16, z1w - z0w, mat(C.roofD), right - wingW - .05, roofY - .05, (z0w + z1w) / 2);
    const e = box(g, .03, .04, z1w - z0w - .1, m, right - wingW - .12, roofY - .08, (z0w + z1w) / 2); e.castShadow = false; anim.roofStrips.push(m); }   // west edge of the wing
  // solar panels: dark blue cells in a silver frame, flat on short feet
  const solarT = canvasTex(128, 192, (x, w, h) => { x.fillStyle = '#C9D2DA'; x.fillRect(0, 0, w, h); x.fillStyle = '#173A6B'; x.fillRect(6, 6, w - 12, h - 12);
    x.strokeStyle = '#5E86B8'; x.lineWidth = 2; for (let i = 1; i < 4; i++){ x.beginPath(); x.moveTo(6 + i * (w - 12) / 4, 6); x.lineTo(6 + i * (w - 12) / 4, h - 6); x.stroke(); } for (let j = 1; j < 6; j++){ x.beginPath(); x.moveTo(6, 6 + j * (h - 12) / 6); x.lineTo(w - 6, 6 + j * (h - 12) / 6); x.stroke(); }
    const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(.4, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(6, 6, w - 12, h - 12); });
  const solarM = new THREE.MeshStandardMaterial({ map: solarT, roughness: .35 });
  const panel = (x, z) => { box(g, .8, .05, 1.15, [mat('#C9D2DA'), mat('#C9D2DA'), solarM, mat('#C9D2DA'), mat('#C9D2DA'), mat('#C9D2DA')], x, roofY + roofT / 2 + .1, z); box(g, .7, .08, .08, metal(C.steelD), x, roofY + roofT / 2 + .04, z); };
  for (let i = 0; i < 5; i++) panel(left + .55 + i * .92, back + backD / 2);
  panel(right - wingW / 2, back + backD + .7);
  // lanterns under the awning
  [[left + 2, back + .55], [left + 4.6, back + .55]].forEach(([x, z]) => { cyl(g, .015, .35, C.ink, x, y0 + wallH - .05, z, 4); box(g, .2, .26, .2, C.ink, x, y0 + wallH - .35, z); box(g, .15, .2, .15, glow(C.lamp, 1.6), x, y0 + wallH - .35, z); const pl = new THREE.PointLight(C.lamp, .6, 3.2, 2); pl.position.set(x, y0 + wallH - .5, z + .2); g.add(pl); });
  // conduit pipes from the west post down into the deck, and over the server cabinets
  [0, .09].forEach(d => pipe(g, [new THREE.Vector3(left + .3 + d, y0 + wallH - .2, back + .3), new THREE.Vector3(left + .32 + d, y0 + 1.4, back + .42), new THREE.Vector3(left + .45 + d, y0 + .5, back + .62), new THREE.Vector3(left + .7 + d, y0 + .06, back + .78)], .045, C.btn));
  box(g, .3, .26, .22, metal(C.steelD), left + .35, y0 + wallH - .15, back + .3);

  // ---- back wall: three arrow buttons (B1, C1, D1 shifted to sit over the servers), gears (D1/E1) ----
  const wallF = back + wallT + .01;
  ['up', 'right', 'up'].forEach((d, i) => { const x = left + 1.45 + i * .72, y = y0 + 1.62;
    box(g, .64, .64, .1, metal(C.steelL), x, y, wallF + .05); box(g, .54, .54, .12, metal(C.steelD), x, y, wallF + .08);
    [[-.27, -.27], [.27, -.27], [-.27, .27], [.27, .27]].forEach(([a, b]) => cyl(g, .03, .04, C.rivet, x + a, y + b, wallF + .12, 6).rotation.x = Math.PI / 2);
    const capM = new THREE.MeshStandardMaterial({ map: arrowTex(d), emissive: '#3AA8FF', emissiveMap: arrowTex(d), emissiveIntensity: .35, roughness: .5 });
    const cap = box(g, .44, .44, .14, [mat(C.btnD), mat(C.btnD), mat(C.btnD), mat(C.btnD), capM, mat(C.btnD)], x, y, wallF + .16);
    anim.buttons.push({ cap, m: capM, z: cap.position.z }); });
  box(g, 2.2, .06, .06, mat(C.gold), left + 2.17, y0 + 1.2, wallF + .05); pipe(g, [new THREE.Vector3(left + 1.1, y0 + 1.2, wallF + .06), new THREE.Vector3(left + 3.3, y0 + 1.2, wallF + .06)], .035, C.gold);
  const g1 = gear(12, .52, .12, mat(C.gold, { roughness: .5 })); g1.position.set(left + 4.05, y0 + 1.72, wallF + .1); g.add(g1);
  const g2 = gear(8, .36, .12, metal('#9AA3AB')); g2.position.set(left + 4.05 + .52 + .36 - .08, y0 + 1.42, wallF + .1); g2.rotation.z = Math.PI / 8; g.add(g2);
  const g3 = gear(8, .22, .1, mat(C.gold, { roughness: .5 })); g3.position.set(left + 3.55, y0 + 2.2, wallF + .08); g.add(g3);
  anim.gears.push({ m: g1, w: -TUNING.robotYard.gearRpm / 60 * Math.PI * 2 }, { m: g2, w: TUNING.robotYard.gearRpm * 1.5 / 60 * Math.PI * 2 }, { m: g3, w: TUNING.robotYard.gearRpm * 2.36 / 60 * Math.PI * 2 });

  // ---- server cabinets (B2, C2) with blinking light cards and cables ----
  [1, 2].forEach((c, k) => { const x = cx(c), z = back + .78, h = 1.25;
    box(g, .78, h, .62, metal('#7D858C'), x, y0 + h / 2, z); box(g, .84, .08, .68, metal(C.steelD), x, y0 + h + .04, z);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.66, h - .14), new THREE.MeshStandardMaterial({ map: serverTex, roughness: .65 })); face.position.set(x, y0 + h / 2, z + .312); g.add(face);
    [[C.green, y0 + h - .28], [C.amber, y0 + h - .48]].forEach(([col, y], r) => { for (let i = 0; i < 4; i++){ const m = glow(col, 1.4); const e = box(g, .09, .07, .03, m, x - .2 + i * .135, y, z + .32); e.castShadow = false; anim.lights.push({ m, row: r, i, k }); } });
    [[-.22, C.btn], [.18, C.steelD]].forEach(([d, col]) => pipe(g, [new THREE.Vector3(x + d, y0 + h + .02, z - .15), new THREE.Vector3(x + d, y0 + h + .1, z - .26), new THREE.Vector3(x + d, y0 + h - .1, back + wallT + .03)], .035, col)); });   /* cables run back into the wall, under the buttons */

  // ---- east wing: blueprint board on its inner face, bench along it with plans and a box of wind-up keys ----
  const wingF = right - wallT - .01;
  const board = new THREE.Group(); board.position.set(wingF - .04, y0 + 1.75, back + 1.45); board.rotation.y = -Math.PI / 2; g.add(board);
  box(board, 1.55, .9, .06, C.oak, 0, 0, 0); box(board, 1.63, .07, .08, C.oakD, 0, .48, 0); box(board, 1.63, .07, .08, C.oakD, 0, -.48, 0);
  ['rabbit', 'gears'].forEach((k, i) => { const sh = new THREE.Mesh(new THREE.PlaneGeometry(.66, .72), new THREE.MeshStandardMaterial({ map: blueprint(k), roughness: .8 })); sh.position.set(-.36 + i * .72, 0, .035); board.add(sh);
    [[-.3, .33], [.3, .33], [-.3, -.33], [.3, -.33]].forEach(([a, b]) => { const pin = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), mat(C.sun)); pin.position.set(-.36 + i * .72 + a, b, .05); board.add(pin); }); });
  const bx = wingF - .42, bz = back + 1.5, bh = .78;
  box(g, .8, .1, 1.9, C.oak, bx, y0 + bh, bz); [-.25, .25].forEach(d => box(g, .02, .01, 1.9, C.oakD, bx + d, y0 + bh + .052, bz));
  [-.8, .8].forEach(d => { box(g, .62, bh - .05, .12, metal('#6E767D'), bx, y0 + (bh - .05) / 2, bz + d); box(g, .5, .06, .08, mat(C.rivet), bx, y0 + bh * .35, bz + d); });
  box(g, .6, .06, 1.6, C.oakD, bx, y0 + .25, bz);
  [-.25, .25].forEach(d => box(g, .5, .14, .05, metal(C.steelD), bx - .38, y0 + bh - .2, bz + d * 2));   // drawer fronts
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(.7, .55), new THREE.MeshStandardMaterial({ map: blueprint('turtle'), roughness: .85, side: THREE.DoubleSide })); plan.rotation.set(-Math.PI / 2, 0, .2); plan.position.set(bx - .02, y0 + bh + .057, bz + .1); g.add(plan);
  const plan2 = new THREE.Mesh(new THREE.PlaneGeometry(.5, .45), new THREE.MeshStandardMaterial({ map: blueprint('part'), roughness: .85, side: THREE.DoubleSide })); plan2.rotation.set(-Math.PI / 2, 0, -.15); plan2.position.set(bx + .05, y0 + bh + .059, bz - .45); g.add(plan2);
  const hang = new THREE.Mesh(new THREE.PlaneGeometry(.5, .3), plan2.material); hang.position.set(bx - .42, y0 + bh - .12, bz - .45); hang.rotation.y = -Math.PI / 2; g.add(hang);
  const keyBox = new THREE.Group(); keyBox.position.set(bx + .05, y0 + bh + .05, bz - 1.0 + .25); g.add(keyBox); box(keyBox, .36, .16, .26, C.oak, 0, .08, 0);
  [-.1, .05].forEach((d, i) => { const k = new THREE.Mesh(new THREE.TorusGeometry(.05, .018, 5, 10), mat(C.sun)); k.position.set(d, .22, 0); k.rotation.y = i; keyBox.add(k); const k2 = k.clone(); k2.position.x += .1; keyBox.add(k2); });
  cyl(g, .16, .5, C.oak, wingF - .25, y0 + .25, back + 2.75, 10); [0, .1, -.08].forEach((d, i) => cyl(g, .045, .4, C.cream, wingF - .25 + d, y0 + .6, back + 2.75 + (i - 1) * .06, 6));   // barrel of rolled plans

  // ---- crates of bolts and gears (B3, E4) ----
  const crate = (x, z, rot, gearIn) => { const c = new THREE.Group(); c.position.set(x, y0, z); c.rotation.y = rot; g.add(c);
    box(c, .7, .06, .55, C.oakD, 0, .05, 0); [[0, .26, .7, .06], [0, -.26, .7, .06]].forEach(([a, b, w, d]) => { box(c, w, .36, d, C.oak, a, .23, b); box(c, w + .02, .05, d + .01, C.oakD, a, .3, b); });
    [-.33, .33].forEach(a => box(c, .06, .36, .5, C.oak, a, .23, 0));
    for (let i = 0; i < 4; i++){ const n = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .06, 6), metal(C.steelL)); n.position.set(-.18 + i * .12, .42, (i % 2) * .1 - .05); n.rotation.set(1.2, i, .3); c.add(n); }
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .32, 6), metal(C.steelL)); bolt.position.set(.2, .48, 0); bolt.rotation.z = .5; c.add(bolt);
    if (gearIn){ const gg = gear(8, .18, .06, mat(C.gold, { roughness: .5 })); gg.position.set(-.05, .5, -.05); gg.rotation.set(-.3, .2, 0); c.add(gg); } };
  crate(cx(1), cz(2), .1, true); crate(cx(4), cz(3), -.2, false);

  // ---- parts press (G5) and conveyor (F5) ----
  const px = cx(6) + .05, pz = cz(4);
  const press = new THREE.Group(); press.position.set(px, y0, pz); g.add(press);
  box(press, .9, .3, .8, metal(C.steelD), 0, .15, 0);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(press, .14, 1.5, .14, mat(C.gold, { roughness: .5 }), .33 * a, .9, .28 * b));   /* four gold posts, open so the ram shows */
  box(press, .8, .22, .76, metal(C.steelD), 0, 1.7, 0); box(press, .42, .3, .42, metal('#8A939B'), 0, 1.47, 0);
  const side = box(press, .1, .7, .55, metal(C.steelD), .42, .8, 0); side.castShadow = true;
  const cog = gear(10, .24, .06, mat(C.gold, { roughness: .5 })); cog.position.set(.48, .85, 0); cog.rotation.y = Math.PI / 2; press.add(cog); anim.cogs.push(cog);
  const ram = new THREE.Group(); press.add(ram); cyl(ram, .07, .55, metal('#C3C9CF'), 0, 1.05, 0, 10); cyl(ram, .2, .14, mat(C.gold, { roughness: .5 }), 0, .78, 0, 12); cyl(ram, .16, .06, metal(C.steelD), 0, .69, 0, 12);
  box(press, .5, .1, .5, metal(C.steelL), 0, .35, 0);   // die
  pipe(g, [new THREE.Vector3(px + .3, y0 + 1.82, pz), new THREE.Vector3(px + .3, y0 + 2.1, pz - .1), new THREE.Vector3(px - .2, y0 + 2.15, pz - .2), new THREE.Vector3(px - .4, y0 + 1.75, pz - .2)], .05, C.sun);
  anim.press = { ram, y: 0 };
  const sparkT = canvasTex(64, 64, (x, w, h) => { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(.25, 'rgba(255,214,90,.95)'); gr.addColorStop(1, 'rgba(255,170,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,240,170,1)'; x.lineWidth = 3; for (let i = 0; i < 6; i++){ const a = i * Math.PI / 3; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); x.stroke(); } });
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); spark.scale.setScalar(.45); spark.position.set(px, y0 + .5, pz + .3); g.add(spark);
  const sparkB = spark.clone(); sparkB.material = spark.material.clone(); sparkB.scale.setScalar(.25); g.add(sparkB); anim.spark = [spark, sparkB];
  const cvx = cx(5) - .05, cvz = pz;
  box(g, 1.15, .12, .5, metal(C.steelD), cvx, y0 + .42, cvz); [-.5, .5].forEach(d => box(g, .1, .42, .5, metal('#6E767D'), cvx + d, y0 + .21, cvz));
  [-.27, .27].forEach(d => box(g, 1.15, .1, .05, mat(C.sun), cvx, y0 + .53, cvz + d));
  const beltT = canvasTex(128, 32, (x, w, h) => { x.fillStyle = '#3B4248'; x.fillRect(0, 0, w, h); x.fillStyle = '#4E565D'; for (let i = 0; i < w; i += 16) x.fillRect(i, 0, 6, h); }); beltT.wrapS = THREE.RepeatWrapping;
  const belt = box(g, 1.1, .04, .44, new THREE.MeshStandardMaterial({ map: beltT, roughness: .8 }), cvx, y0 + .5, cvz); anim.belt = beltT;
  for (let i = 0; i < 4; i++){ const r = cyl(g, .06, .46, metal(C.steelL), cvx - .42 + i * .28, y0 + .36, cvz, 10); r.rotation.x = Math.PI / 2; anim.rollers.push(r); }
  for (let i = 0; i < 3; i++){ const b = box(g, .16, .1, .16, metal('#B9C0C6'), cvx - .45 + i * .38, y0 + .57, cvz); anim.blanks.push(b); }
  anim.belt0 = { x: cvx - .55, x1: px - .1, y: y0 + .57, z: cvz };

  // ---- dish on the roof over the L corner ----
  const dish = new THREE.Group(); dish.position.set(right - .7, y0 + wallH + .29, back + .8); g.add(dish);
  box(dish, .36, .16, .36, metal(C.steelD), 0, .08, 0); cyl(dish, .06, .4, metal(C.steelL), 0, .35, 0, 8);
  const head = new THREE.Group(); head.position.y = .58; dish.add(head);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), mat(C.cream, { side: THREE.DoubleSide })); bowl.rotation.x = -Math.PI / 2 - .5; bowl.castShadow = true; head.add(bowl);
  const arm = cyl(head, .025, .45, metal(C.steelD), 0, .12, .2, 6); arm.rotation.x = 1.0; const tip = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), glow(C.sun, .8)); tip.position.set(0, .22, .4); head.add(tip);
  anim.dish = head;

  game.scene.add(g);
  // ---- solid cells: walls, wing, west post, servers, bench, crates, conveyor and press (lowpoly.md plan) ----
  const solid = [];
  for (let c = 0; c < cols; c++) solid.push([c, 0]);
  solid.push([6, 1], [6, 2], [0, 1], [1, 1], [2, 1], [5, 1], [5, 2], [1, 2], [4, 3], [5, 4], [6, 4]);
  for (const [c, r] of solid){ const x = x0 + c, z = z0 + r; for (let y = y0; y < y0 + 2; y++){ const i = W.idx(x, y, z); if (!W.cells[i]) W.cells[i] = BLOCK.boat_deck; } }
  // the deck is steel all the way down (owner 2026-12-16: the plot's green turf showed under the grey plate): each edge cell whose side faces
  // lower ground gets riveted steel cubes down to that ground, and the turf there turns into invisible solid deck blocks (nobody digs the yard)
  const steel = new THREE.MeshStandardMaterial({ map: plateTex(1, 1, '#A3ABB2', '#6E777F'), roughness: .6 }), cube = (x, y, z) => box(g, 1, 1, 1, steel, W.wx(x), y + .5, W.wx(z));
  const plain = (x, z) => { const t = W.top(x, z), b = BLOCKS[W.cells[W.idx(x, t - 1, z)]]?.id; return t > 0 && b !== 'leaves' && b !== 'log'; };
  for (let x = x0; x <= P[1]; x++) for (let z = z0; z <= P[3]; z++){
    const low = Math.min(y0, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [x + dx, z + dz]).filter(([a, b]) => a < x0 || a > P[1] || b < z0 || b > P[3]).map(([a, b]) => W.top(a, b)));
    for (let y = Math.max(low, y0 - 4); y < y0; y++){ W.cells[W.idx(x, y, z)] = BLOCK.boat_deck; cube(x, y, z); } }
  // steel stairs across the whole open front (owner 2026-12-16: easier to get in): one block per step down to the path, invisible solid blocks underneath
  for (let k = 1, z = P[3] + 1; k <= 3; k++, z++){ const top = y0 - k; if (top < 1) break; let any = false;
    let lower = 0; for (let x = x0; x <= P[1]; x++) if (W.top(x, z) < top) lower++;
    if (k > 1 && lower * 2 < cols) break;   // the ground in front already meets this step: no stray steel block in the meadow
    for (let x = x0; x <= P[1]; x++){
      if (W.top(x, z) === top && plain(x, z)){ W.cells[W.idx(x, top - 1, z)] = BLOCK.boat_deck; cube(x, top - 1, z); any = true; continue; }   // a path or turf block already at tread height turns steel too, so each tread is one material
      if (W.top(x, z) >= top || !plain(x, z)) continue; any = true;
      for (let y = W.top(x, z); y < top; y++){ W.cells[W.idx(x, y, z)] = BLOCK.boat_deck; cube(x, y, z); } }
    if (!any) break;
    const m = glow(C.cyan, .5); box(g, cols - .1, .03, .05, m, (left + right) / 2, top + .01, W.wx(z) + .47).castShadow = false; anim.roofStrips.push(m); }
  // the rock where TurBot's head landed (island-layout LAYOUT.rabbitTurtle.ledge, protected so nobody digs it). Owner 2026-12-18 (option A):
  // not a grey cube any more but a mossy stepped outcrop, as if the head fell from the sky: a 2 x 2 back that stands TUNING.robots.ledgeUp
  // high (the head lies on the middle cell), low steps of 0-1 in front so it is still too high to jump and children stack blocks to climb,
  // and a few loose stones round it. Ground = the middle ground height two cells out, so building it again never makes it taller.
  { const L = LAYOUT.rabbitTurtle.ledge, x0 = L[0], z0 = L[2], up = TUNING.robots.ledgeUp;
    const ground = R => { const t = []; for (let x = R[0] - 2; x <= R[1] + 2; x++) for (let z = R[2] - 2; z <= R[3] + 2; z++) if (x < R[0] - 1 || x > R[1] + 1 || z < R[2] - 1 || z > R[3] + 1) t.push(W.top(x, z)); t.sort((a, b) => a - b); return t[t.length >> 1]; };   /* the middle ground height round it: a trail, the beach or a tree two cells away does not move it */
    const old = LAYOUT.rabbitTurtle.oldLedge;   /* islands saved on 17 Dec still have the stone cube in the meadow: clear it back to the grass */
    if (old){ const g = ground(old); for (let x = old[0]; x <= old[1]; x++) for (let z = old[2]; z <= old[3]; z++) for (let y = g; y < W.H; y++) if (W.cells[W.idx(x, y, z)] === BLOCK.stone) W.cells[W.idx(x, y, z)] = 0; }
    const g = ground(L), H = [[1, up, up], [0, up, up], [1, 0, 1]];   // rows north to south, columns west to east
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++){ const x = x0 + c, z = z0 + r;
      for (let y = g; y < W.H; y++) W.cells[W.idx(x, y, z)] = 0;
      for (let k = 0; k < H[r][c]; k++) W.cells[W.idx(x, g + k, z)] = k === H[r][c] - 1 ? BLOCK.moss_turf : BLOCK.stone; }
    for (const [dx, dz, b] of [[-1, 1, BLOCK.stone], [3, 2, BLOCK.shell_limestone], [1, 3, BLOCK.stone], [-1, -1, BLOCK.moss_turf], [3, -1, BLOCK.stone]]){
      const x = x0 + dx, z = z0 + dz; if (W.top(x, z) === g) W.cells[W.idx(x, g, z)] = b; } }   // loose stones only on open ground at the same level
  W.dirty = true;

  // ---- motion ----
  const T = () => TUNING.robotYard;
  let pressT = 0, hit = false; const runners = [0, 1, 2].map(i => ({ seg: null, pos: 0, speed: 1, wait: i * .7 }));
  return { group: g, anim, solidCells: solid.map(([c, r]) => [x0 + c, z0 + r]), center: new THREE.Vector3((left + right) / 2, y0 + 1, (back + front) / 2),
    update(dt, t){
      const cfg = T();
      anim.roofStrips.forEach((m, i) => m.emissiveIntensity = .6 + .5 * (.5 + .5 * Math.sin(t * 2.2 + i * 1.3)));
      // owner 2026-12-15: light runs randomly: a few sparks each pick a random seam line and direction, run along it, then pick again
      for (const s of anim.seams) s.glow = Math.max(0, s.glow - dt * 3.5);
      for (const r of runners){ if (!r.seg || r.pos >= r.seg.length + 1){ r.wait -= dt; if (r.wait > 0) continue; const ln = Math.floor(Math.random() * 3); r.seg = anim.seams.filter(s => s.line === ln); if (Math.random() < .5) r.seg = r.seg.slice().reverse(); r.pos = 0; r.speed = cfg.seamSpeed * (.6 + Math.random() * .9); r.wait = .2 + Math.random() * 1.2; }
        r.pos += dt * r.speed; const k = Math.floor(r.pos); if (r.seg[k]) r.seg[k].glow = 1; }
      for (const s of anim.seams) s.m.emissiveIntensity = .35 + s.glow * 2.4;
      for (const gg of anim.gears) gg.m.rotation.z += gg.w * dt;
      // the three buttons run like a tiny program: up, right, up, then a rest
      const step = Math.floor(t / cfg.buttonBeat) % 5;
      anim.buttons.forEach((b, i) => { const on = step === i, ph = (t / cfg.buttonBeat) % 1, push = on ? Math.max(0, 1 - Math.abs(ph - .2) * 6) : 0;
        b.cap.position.z = b.z - push * .05; b.m.emissiveIntensity = on ? 1.6 : step === 3 || step === 4 ? .9 : .3; });
      // server lights: green bright most of the cycle, amber quick pulses, cabinets out of step
      for (const l of anim.lights){ const c = ((t + l.k * .75 + l.i * .13) % 2 + 2) % 2;
        l.m.emissiveIntensity = l.row ? ((c > .25 && c < .37) || (c > .5 && c < .62) || (l.i === (Math.floor(t * 3) + l.k) % 4) ? 2.2 : .25) : (c < 1.5 ? 1.6 : .3); }
      // press: down 0.2 s, hold 0.08, up 0.32, rest; the belt moves only while the ram is up
      const cyc = cfg.pressCycle; pressT = (pressT + dt) % cyc; const d = .2, hd = .08, u = .32;
      let y; if (pressT < d) y = -.22 * (pressT / d); else if (pressT < d + hd) y = -.22; else if (pressT < d + hd + u) y = -.22 * (1 - (pressT - d - hd) / u); else y = 0;
      anim.press.ram.position.y = y; anim.cogs.forEach(c => c.rotation.z = y * 6);
      const contact = pressT >= d && pressT < d + .12; if (contact && !hit){ hit = true; this.onPress && this.onPress(); } if (!contact) hit = false;
      const sp = contact ? 1 - (pressT - d) / .12 : 0; anim.spark.forEach((s, i) => { s.material.opacity = sp; s.material.rotation = t * 9 + i; s.position.y = anim.belt0.y - .02 + (1 - sp) * (.1 + i * .08); });
      const moving = pressT > d + hd + u; if (moving){ anim.belt.offset.x -= dt * .24 / 1.1; anim.rollers.forEach(r => r.rotation.y += dt * 4);
        anim.blanks.forEach(b => { b.position.x += dt * .24; if (b.position.x > anim.belt0.x1) b.position.x = anim.belt0.x; }); }
      anim.dish.rotation.y = Math.sin(t * .25) * .9;
    } };
}
