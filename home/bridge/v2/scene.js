// Bridge v2 stage: a side-on three.js diorama (clay banks, creek, KayKit dressing) that DRAWS what rules.js decides.
// Promoted from the approved spike bridge-lab/main.js (weld meshes with masked rounded edges, KayKit kit(), duck, Rapier
// collapse). No game rules here and no game.js import: the page hands in pieces and runTest results.
// v3 (2026-12-04): the shared stage (./stage.js) draws the painted valley plate, the OPEN launcher (cup -> yellow waterslide
// -> flat track to the gap edge), Uncle Beaver at his lever on the left bank (poses ready/grab/pull/cheer) and the goal box
// on the right bank (hole flush with the road, spring flag + stars). The roll is energy based (see 'roll' below).
//
// createScene(canvas, cfg, { band, ball, secret }) -> scene (synchronous; `scene.ready` resolves when KayKit + Rapier are in)
//   setPieces(pieces, { welded, loose:[ids], animate })   draw the build (welded = masked seamless clay, loose = wobble + "!")
//   cellAt(clientX, clientY) -> {x,y} | null              build cell under a screen point (x 0..G-1, y 0..ROWS-1)
//   play(result, onDone, onMoment) -> Promise<{outcome, ball}>   result = rules.runTest(...) or game.lever() ({balls:[{res}]});
//        onMoment(kind) at 'roll' (ball leaves the cup, once per show), 'bonk', 'crack', 'wall', 'hole', 'pass'
//        Beaver grabs and pulls the lever, the cup tips the ball onto the slide, then it rolls along the combined path
//        (slide samples + result.path): speed from energy (v += (-g sin(slope) - drag) dt, kept between VMIN and VMAX, so
//        slower uphill, faster downhill, never a dead stop), spin = arc length / r, glued to the rules envelope (a real
//        fall only where the envelope drops like a cliff). pass: on along the road into the goal box, the flag springs up
//        with stars, Beaver cheers. break / hole / wall: crack at result.crack, the weld splits, falling chunks (pre.fall +
//        after.fall) and the ball become Rapier bodies (fixed step 1/60, fixed start: same build -> same debris).
//        boat: the duck bonks into the blocked pieces.
//   showBoat(blocked) -> Promise          the duck alone (sails under, or bonks when blocked is true)
//   flash(cells, colour, ms)              pulse cells [{x,y}] ('red' | 'teal' | 'yellow' | 0xRRGGBB); ms 0 = until cleared
//   sketch(pieces | null)                 faint ghost of a build (hint 3)
//   setBall(name), hideChuteBall(bool)    the ball waiting in the cup; mystery jobs cover it with a "?" crate
//   setSafeRect({l,t,r,b})                canvas px the HUD leaves free; the stage fits it with cells >= 40 px (banks trimmed first)
//   worldToScreen(x, y, z), beaverSpot(), beaverRect(), setBeaverFace(i) (i > 0 = talking bob), setBeaverPose(name),
//   gapRect(clear), cellPx(), launcherRect() (screen rect of cup + slide + track: keep cards off it)
//   snailHit(x, y), snailPoint(), snailFound(), critterId()   (only when opts.secret is given; the critter model = secret.id: snail / frog / dragonfly)
//   setCfg(cfg, opts)                     rebuild for another job;  rapierOk (true / false, null while loading);  busy;  dispose()
//   test hooks: pause(bool), step(n), render(), debris(), runwayBlockers(), rollLog() ([x, y, v] per roll tick), stage
// Grid: cell (x, y) has its centre at world (x, y, 0); the left bank fills x <= -1, rows 0..HL-1; the right bank x >= G.
import { LOOK6 } from './look6.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { components, cellsOf, tuning } from './rules.js';
import { createStage, feltTexture } from './stage.js';

export const DT = 1 / 60;
const VISUAL_BED = -1.5;
const G_ACC = 18, WT = .55, ZB = -7;                 // gravity (cells/s^2), water top, back of the creek
const MIN_CELL = 40;                                  // smallest build cell (css px)
// roll: energy along the path. GE = gravity along the slope for a rolling ball (cells/s^2), drag per ball (cells/s^2),
// speed kept in [VMIN, VMAX] so a pass never stalls and a long slide never flies
const GE = 4.6, VMIN = 1.0, VMAX = 5.5, V0 = .7, DRAG = { beach: .55, marble: .14, wood: .22, stone: .28, iron: .32 };
export const SKY_CSS = 'linear-gradient(#8FD0FF 0%,#C4E8FF 58%,#E9F7FF 100%)';
const RAPIER_URL = new URL('../vendor/rapier2d-compat/rapier.es.js', import.meta.url).href;
const KK_BASE = new URL('./kaykit/', import.meta.url).href;
const FLASH = { red: 0xE5484D, teal: 0x2FB39E, yellow: 0xFFC94D, green: 0x4CC85A };

// ---------------------------------------------------------------- shared loaders (once per page)
let rapierP = null;
export function loadRapier(url = RAPIER_URL) {
  if (!rapierP) rapierP = import(url).then(async (m) => { const R = m.default || m; await R.init(); return R; })
    .catch((e) => { console.warn('[bridge] physics not loaded, simple collapse instead:', e && e.message); return null; });
  return rapierP;
}
const KK = ['Stone_Chunks_Small', 'Grass_1_A_Color1', 'hammer'];   // the rest of the dressing lives in stage.js
const kk = {}; let kkP = null;
function loadKK() {
  if (!kkP) {
    const loader = new GLTFLoader();
    kkP = Promise.all(KK.map(n => loader.loadAsync(KK_BASE + n + '.gltf')
      .then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); kk[n] = g.scene; })
      .catch(e => console.warn('[bridge] kaykit', n, e && e.message))));
  }
  return kkP;
}
// a KayKit model scaled to a height (or width), feet on y, centred on x/z
function kit(name, { h, w, x = 0, y = 0, z = 0, ry = 0, rz = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, ry, rz); g.userData.kit = name;
  const src = kk[name]; if (!src) return g;
  const o = src.clone(true), b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
  const s = h ? h / sz.y : w / Math.max(sz.x, sz.z); o.scale.setScalar(s);
  o.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s, -(b.min.z + b.max.z) / 2 * s); g.add(o);
  return g;
}

// ---------------------------------------------------------------- clay textures and materials (tileable, deterministic)
let LOOK = null;
function look() {
  if (LOOK) return LOOK;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tex = (draw, n = 64) => {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); draw(g, n);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  };
  const speck = (g, n, cols, k, s = 2) => { for (let i = 0; i < k; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.floor(rnd() * n), Math.floor(rnd() * n), s, s); } };
  const T = {
    straw: tex((g, n) => { g.fillStyle = '#F2C95A'; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 3) { g.fillStyle = y % 6 ? '#E5B744' : '#FFE08A'; g.fillRect(0, y, n, 1); } speck(g, n, ['#D9A637', '#FFE9A8'], 90, 2); g.fillStyle = 'rgba(150,100,30,.45)'; g.fillRect(0, n * .45, n, 4); }),
    wood: tex((g, n) => { g.fillStyle = '#C98A4A'; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 8) { g.fillStyle = 'rgba(110,60,20,.28)'; g.fillRect(0, y + 3, n, 2); g.fillStyle = 'rgba(255,220,160,.18)'; g.fillRect(0, y + 6, n, 1); } speck(g, n, ['#B07238'], 30, 2); }),
    stone: tex((g, n) => { g.fillStyle = '#A9B0B8'; g.fillRect(0, 0, n, n); speck(g, n, ['#8E969F', '#C3C9CF', '#99A1AA'], 160, 3); }),
    plank: tex((g, n) => { g.fillStyle = '#DCA56A'; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 6) { g.fillStyle = 'rgba(120,70,25,.22)'; g.fillRect(0, y, n, 1); } speck(g, n, ['#C68A4E'], 24, 2); }),
    rope: tex((g, n) => { g.fillStyle = '#D2AE74'; g.fillRect(0, 0, n, n); for (let i = -n; i < n; i += 8) { g.strokeStyle = '#A97F45'; g.lineWidth = 3; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.stroke(); g.strokeStyle = 'rgba(255,236,190,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(i + 3, 0); g.lineTo(i + 3 + n, n); g.stroke(); } }),
    soil: feltTexture('dirt'),
    grass: feltTexture('grass-top'),
    grassSide: feltTexture('grass-side'),
    sand: tex((g, n) => { g.fillStyle = '#E8CF98'; g.fillRect(0, 0, n, n); speck(g, n, ['#D9BC80', '#F2DDB0'], 150, 2); }),
    rock: tex((g, n) => { g.fillStyle = '#979DA3'; g.fillRect(0, 0, n, n); for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? 'rgba(110,116,124,.5)' : 'rgba(196,202,206,.45)'; g.beginPath(); g.arc(rnd() * n, rnd() * n, 4 + rnd() * 9, 0, 7); g.fill(); } speck(g, n, ['#7E858C', '#B9BFC4', '#8FA07A'], 90, 2); }),
  };
  T.plank.repeat.set(.5, 1);
  const clay = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: .82, metalness: 0, ...extra });
  const M = { straw: clay(T.straw), wood: clay(T.wood), stone: clay(T.stone, { roughness: .9 }), plank: clay(T.plank), rampS: clay(T.wood), rampL: clay(T.wood),
    rope: clay(T.rope, { roughness: .95 }), soil: clay(T.soil, { roughness: 1 }), grass: clay(T.grass, { roughness: 1 }), sand: clay(T.sand), rock: clay(T.rock, { roughness: .95 }),
    ropeLine: new THREE.MeshStandardMaterial({ color: 0x9C7442, roughness: .9 }) };
  const grassSide = clay(T.grassSide, { roughness: 1 });
  M.bankGrass = [grassSide, M.grass];
  if (LOOK6) {   // look v6 preview: top blocks green on every side, warm caramel soil (owner 2026-12-09)
    const lime = tex((g, n) => { g.fillStyle = '#86C23C'; g.fillRect(0, 0, n, n); speck(g, n, ['#7AB534', '#95CF48', '#8BC640'], 220, 2); });
    const limeSide = tex((g, n) => { const gr = g.createLinearGradient(0, 0, 0, n); gr.addColorStop(0, '#86C23C'); gr.addColorStop(1, '#6FAA32'); g.fillStyle = gr; g.fillRect(0, 0, n, n); speck(g, n, ['#7AB534', '#93CC46'], 200, 2); });
    limeSide.wrapT = THREE.ClampToEdgeWrapping;
    M.grass = clay(lime, { roughness: 1 });
    M.bankGrass = [clay(limeSide, { roughness: 1 }), M.grass];
    const warm = tex((g, n) => { g.fillStyle = '#C47A42'; g.fillRect(0, 0, n, n); speck(g, n, ['#B86F3A', '#CC8650'], 70, 2); speck(g, n, ['#A9622F'], 10, 3); });
    M.soil = clay(warm, { roughness: 1 });
  }
  LOOK = { T, M, tex, clay };
  return LOOK;
}

// ---------------------------------------------------------------- weld geometry
// A rounded box whose rounding is flattened toward welded neighbours: adjacent faces become coplanar and meet exactly at
// the cell border, so a welded structure reads as one seamless clay piece (spike technique).
const R = .15, geoCache = new Map();
function insetPoly(pts, b) {   // convex polygon (counter-clockwise), every edge moved inward by b
  const n = pts.length, lines = [];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    lines.push({ x: x0 + nx * b, y: y0 + ny * b, dx, dy });
  }
  return lines.map((L1, i) => {
    const L0 = lines[(i + n - 1) % n], den = L0.dx * L1.dy - L0.dy * L1.dx;
    const t = ((L1.x - L0.x) * L1.dy - (L1.y - L0.y) * L1.dx) / den;
    return [L0.x + L0.dx * t, L0.y + L0.dy * t];
  });
}
function wedgeGeo(len, dir) {   // ramp: low edge at the cell bottom, rises 1 over len cells ('R' rises to the right)
  const b = .06, h = len / 2;
  const tri = dir === 'R' ? [[-h, -.5], [h, -.5], [h, .5]] : [[-h, -.5], [h, -.5], [-h, .5]];
  const ins = insetPoly(tri, b), s = new THREE.Shape(); s.moveTo(...ins[0]); s.lineTo(...ins[1]); s.lineTo(...ins[2]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(1 - 2 * b) / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + .5, p.getY(i) + .5);
  return g;
}
const two = (m) => m === 'plank' || m === 'rampL';
function pieceGeo(m, dir, mask) {   // mask: { L, R, U, D } welded neighbours, or null (separate piece)
  const k = m + (dir || '') + (mask ? (mask.L ? 'L' : '') + (mask.R ? 'R' : '') + (mask.U ? 'U' : '') + (mask.D ? 'D' : '') : 'sep');
  if (geoCache.has(k)) return geoCache.get(k);
  const hx = two(m) ? 1 : .5;
  let g, hy = .5;
  if (m === 'rampS' || m === 'rampL') g = wedgeGeo(m === 'rampL' ? 2 : 1, dir);
  else if (m === 'rope') { g = new RoundedBoxGeometry(1, .28, .92, 3, .1); hy = .14; }
  else g = new RoundedBoxGeometry(hx * 2, 1, 1, 4, R);
  if (mask) {
    const p = g.attributes.position, nrm = g.attributes.normal, th = m === 'rope' ? .12 : R + .02;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), nx = nrm.getX(i), ny = nrm.getY(i);
      const nz = nrm.getZ(i);
      if (mask.R && x > hx - th) { x = hx; nx = 0; } if (mask.L && x < -hx + th) { x = -hx; nx = 0; }
      if (m !== 'rope') { if (mask.U && y > hy - th) { y = hy; ny = 0; } if (mask.D && y < -hy + th) { y = -hy; ny = 0; } }
      const l = Math.hypot(nx, ny, nz); if (l > 1e-4) nrm.setXYZ(i, nx / l, ny / l, nz / l);
      p.setXY(i, x, y);
    }
    p.needsUpdate = nrm.needsUpdate = true;
  }
  if (m === 'rope') {   // a rope deck sits at the top of its cell, sagging a hair in the middle
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + .36 - .035 * (1 - Math.min(1, (2 * p.getX(i)) ** 2)));
    p.needsUpdate = true; g.computeBoundingSphere();
  }
  geoCache.set(k, g); return g;
}
export const pieceCenter = (p) => two(p.m) ? [p.x + .5, p.y] : [p.x, p.y];
function maskIn(p, set) {   // welded neighbours of p inside a set of pieces
  const occ = new Set(); for (const q of set) if (q !== p) for (const [x, y] of cellsOf(q)) occ.add(x + ',' + y);
  const cs = cellsOf(p), xs = cs.map(c => c[0]), y = p.y, x0 = Math.min(...xs), x1 = Math.max(...xs);
  return { L: occ.has((x0 - 1) + ',' + y), R: occ.has((x1 + 1) + ',' + y), U: cs.some(([x]) => occ.has(x + ',' + (y + 1))), D: cs.some(([x]) => occ.has(x + ',' + (y - 1))) };
}
const touch = (a, b) => cellsOf(a).some(([x, y]) => cellsOf(b).some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1));
// collider shape of a piece, relative to pieceCenter
function shapeOf(p) {
  if (p.m === 'rope') return { kind: 'box', hx: .48, hy: .14, dy: .36 };
  if (p.m === 'rampS' || p.m === 'rampL') { const h = p.m === 'rampL' ? .98 : .49; return { kind: 'tri', pts: p.dir === 'R' ? [-h, -.49, h, -.49, h, .49] : [-h, -.49, h, -.49, -h, .49], hy: .49 }; }
  return { kind: 'box', hx: two(p.m) ? .98 : .48, hy: .48 };
}
const DENS = { straw: .35, wood: .6, plank: .6, rampS: .6, rampL: .6, rope: .5, stone: 2.4 };
const BDENS = { beach: .06, marble: 2.6, wood: .6, stone: 2.4, iron: 7.8 };

// ---------------------------------------------------------------- the scene
export function createScene(canvas, cfg0, opts = {}) {
  const sound = (name, o) => opts.sound?.(name, o), sfxRoll = () => opts.sound?.roll;
  const { M, tex, clay } = look();
  let cfg = cfg0, band = opts.band || 'a', secret = opts.secret || null;
  let ballName = opts.ball || 'wood', covered = false;
  let pieces = [], weldedNow = false, looseIds = [];
  let RAPIER = null, rapierOk = null, disposed = false, paused = false;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 400);
  scene.add(new THREE.HemisphereLight(LOOK6 ? 0xFFF1D8 : 0xFFF4DC, LOOK6 ? 0x9CC08A : 0x7FA8C8, LOOK6 ? 1.5 : 1.25));
  const sun = new THREE.DirectionalLight(LOOK6 ? 0xFFE6BE : 0xFFF1D6, LOOK6 ? 1.75 : 1.9);
  if (LOOK6) sun.shadow.radius = 6;
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -8, near: 1, far: 50 });
  scene.add(sun, sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer), envTex = pmrem.fromScene(new RoomEnvironment(), .04).texture;

  const world = new THREE.Group(); scene.add(world);
  const bankG = new THREE.Group(), gridG = new THREE.Group(), piecesG = new THREE.Group(), overG = new THREE.Group(), fxG = new THREE.Group(), chuteG = new THREE.Group();
  world.add(bankG, gridG, piecesG, overG, fxG, chuteG);
  const stage = createStage({ envTex }); world.add(stage.group);
  const boxGeo = new Map();
  const box = (w, h, d, m, r = .12) => {
    const feltSides = m === M.bankGrass;
    const k = [w, h, d, r, feltSides].join();
    if (!boxGeo.has(k)) {
      const geo = new RoundedBoxGeometry(w, h, d, 3, r);
      if (feltSides) {
        const { position, uv } = geo.attributes;
        const faces = geo.groups.slice();
        geo.clearGroups();
        // RoundedBoxGeometry keeps BoxGeometry's face order: +/-X, +/-Y, +/-Z.
        for (let face = 0; face < faces.length; face += 2) {
          const { start, count } = faces[face];
          const pairCount = count + faces[face + 1].count;
          const horizontal = face === 2;
          geo.addGroup(start, pairCount, horizontal ? 1 : 0);
          for (let i = start; i < start + pairCount; i++) {
            const u = face === 0 ? position.getZ(i) + d / 2 : position.getX(i) + w / 2;
            const v = horizontal ? position.getZ(i) + d / 2 : position.getY(i) / h + .5;
            uv.setXY(i, u, v);
          }
        }
      }
      boxGeo.set(k, geo);
    }
    const me = new THREE.Mesh(boxGeo.get(k), m); me.castShadow = me.receiveShadow = true; return me;
  };

  // ---- balls
  function ballMat(name) {
    if (name === 'beach') return new THREE.MeshStandardMaterial({ map: tex((g, n) => { ['#E5484D', '#FFF8EC', '#4A9BD8', '#FFF8EC', '#FFC94D', '#FFF8EC'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * n / 6, 0, n / 6 + 1, n); }); }), roughness: .45 });
    if (name === 'wood') return clay(tex((g, n) => { g.fillStyle = '#D19456'; g.fillRect(0, 0, n, n); for (let y = 2; y < n; y += 7) { g.fillStyle = 'rgba(110,60,20,.35)'; g.fillRect(0, y, n, 2); } }));
    if (name === 'stone') return clay(look().T.stone, { roughness: .95 });
    if (name === 'iron') return new THREE.MeshStandardMaterial({ color: 0x59606E, metalness: .75, roughness: .34, envMap: envTex, envMapIntensity: 1.1 });
    return new THREE.MeshPhysicalMaterial({ color: 0x3FC3E8, roughness: .08, metalness: 0, clearcoat: 1, emissive: 0x0E5A70, emissiveIntensity: .25 });
  }
  function makeBall(name) {
    const r = tuning().ball[name].r, m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), ballMat(name));
    m.castShadow = true; m.userData.r = r;
    if (name === 'marble') { const sw = new THREE.Mesh(new THREE.TorusGeometry(r * .5, r * .12, 8, 24), new THREE.MeshStandardMaterial({ color: 0xFFC94D })); sw.rotation.x = 1; m.add(sw); }
    if (name === 'iron') {   // a riveted band so the roll reads
      const bm = new THREE.MeshStandardMaterial({ color: 0x3A404B, metalness: .8, roughness: .4, envMap: envTex });
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * .995, r * .07, 8, 40), bm); m.add(band);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, st = new THREE.Mesh(new THREE.SphereGeometry(r * .09, 10, 8), bm); st.position.set(Math.cos(a) * r * 1.01, Math.sin(a) * r * 1.01, 0); m.add(st); }
    }
    return m;
  }
  const R_OF = (n) => tuning().ball[n].r;

  // ---- launcher (stage.js): the ball waits in the open cup; the "?" crate sits over it on mystery jobs
  let ballMesh = null, cover = null;
  function buildChute() {
    chuteG.clear();
    const r = R_OF(ballName); stage.setBallR(r); stage.tipCup(0);
    if (ballMesh) fxG.remove(ballMesh);
    ballMesh = makeBall(ballName); fxG.add(ballMesh); placeIdleBall();
    // the "?" crate over the waiting ball (mystery jobs)
    const cs = Math.max(1.05, 2 * r + .3), q = tex((g, n) => { g.fillStyle = '#E8C690'; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(120,70,25,.25)'; for (let y = 0; y < n; y += 10) g.fillRect(0, y, n, 2); g.strokeStyle = '#7A4A22'; g.lineWidth = 4; g.strokeRect(3, 3, n - 6, n - 6); g.fillStyle = '#5A3414'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', n / 2, n / 2 + 3); }, 64);
    q.wrapS = q.wrapT = THREE.ClampToEdgeWrapping;
    const seat = stage.cupSeat();
    cover = new THREE.Mesh(new RoundedBoxGeometry(cs, cs, cs, 3, .14), clay(q)); cover.castShadow = true;
    cover.position.set(seat.x, seat.y - r * .4 + cs / 2, 0); cover.userData.y0 = cover.position.y;
    chuteG.add(cover); applyCover();
  }
  function placeIdleBall() { const p = stage.tipCup(0); ballMesh.position.set(p.x, p.y, 0); ballMesh.rotation.set(0, 0, 0); ballMesh.visible = !covered; }
  function applyCover() { if (cover) { cover.visible = covered; cover.position.y = cover.userData.y0; cover.rotation.set(0, 0, 0); cover.scale.setScalar(1); } if (ballMesh) ballMesh.visible = !covered; }

  // ---- banks, creek, rocks, lane, dressing
  let duck = null, snail = null, water = null, sheen = null;
  function buildBanks() {
    bankG.clear(); gridG.clear();
    const G = cfg.G, HL = cfg.HL, HR = cfg.HR;
    const bed = box(G + 26, 6, 12.5, M.sand, .1); bed.position.set(G / 2 - .5, VISUAL_BED - 3, (ZB - .5 + 5) / 2); bankG.add(bed);   // reaches down and toward the camera: no sky under the stage
    const bankSide = (x0, x1, H) => {
      for (let x = x0; x <= x1; x++) for (let y = -1; y < H; y++) { const b = box(1, 1, 1, y === H - 1 ? M.bankGrass : M.soil, LOOK6 ? .26 : .14); b.position.set(x, y, 0); bankG.add(b); }
      const w = x1 - x0 + 1, slab = box(w, H + 1, -ZB - .4, M.soil, .2); slab.position.set((x0 + x1) / 2, (H - 2) / 2 - .02, (ZB - .6) / 2); bankG.add(slab);
      const top = box(w, .3, -ZB - .4, M.bankGrass, .12); top.position.set((x0 + x1) / 2, H - .5 - .12, (ZB - .6) / 2); bankG.add(top);
    };
    bankSide(-12, -1, HL); bankSide(G, G + 11, HR);
    // creek rocks: rounded river boulders filling their column from the bed (fixed footing, a flat-ish top the ball can roll on)
    for (const rk of cfg.ROCKS || []) {
      const height = rk.h - .5 - VISUAL_BED;
      const g = new RoundedBoxGeometry(.98, height, 1.35, 5, .3), p = g.attributes.position;
      const nrm = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i) + (height - rk.h) / 2, z = p.getZ(i), k = Math.sin(x * 9.1 + z * 7.3 + y * 3.1) * .5 + Math.sin(z * 13.7 - x * 5.3) * .5;
        const foot = Math.max(0, Math.min(1, (rk.h / 2 - .15 - y) / Math.max(.5, height - .3)));   // 0 at the top, 1 at the bed
        if (y < rk.h / 2 - .08) { p.setX(i, x * (1 + .05 * k + .12 * foot)); p.setZ(i, Math.min(.6, z * (1 + .06 * k + .08 * foot))); }   // front stays behind the water's front face
        const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
        uv.setXY(i, ay > ax && ay > az ? x + .5 : (ax > az ? z : x) + .5, ay > ax && ay > az ? z : y);
      }
      g.computeVertexNormals();
      const me = new THREE.Mesh(g, M.rock); me.castShadow = me.receiveShadow = true; me.position.set(rk.x, VISUAL_BED + height / 2, -.17); bankG.add(me);
    }
    // water: a translucent creek running toward the camera between the banks
    // v4 (owner: "the water should be deeper"): looks only, the physics bed stays at -.5. A deep navy creek floor, a
    // bluer, less see-through body and a front face that darkens toward the bottom read as deep water.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(G + .02, -ZB + .55), new THREE.MeshStandardMaterial({ color: 0x123F66, roughness: .9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((G - 1) / 2, VISUAL_BED + .01, (ZB + .55) / 2); floor.receiveShadow = true; bankG.add(floor);
    water = new THREE.Mesh(new RoundedBoxGeometry(G + .02, WT - VISUAL_BED, -ZB + .55, 2, .05), new THREE.MeshStandardMaterial({ color: 0x2384D0, transparent: true, opacity: .78, roughness: .15, metalness: .05, depthWrite: false }));
    water.position.set((G - 1) / 2, (WT + VISUAL_BED) / 2, (ZB + .55) / 2); water.renderOrder = 3; bankG.add(water);
    const deepTex = tex((g, n) => { g.clearRect(0, 0, n, n); const gr = g.createLinearGradient(0, 0, 0, n); gr.addColorStop(0, 'rgba(150,215,255,0)'); gr.addColorStop(.35, 'rgba(20,90,160,.25)'); gr.addColorStop(1, 'rgba(8,38,80,.7)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); }, 64); deepTex.wrapS = deepTex.wrapT = THREE.ClampToEdgeWrapping;
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(G, WT - VISUAL_BED), new THREE.MeshBasicMaterial({ map: deepTex, transparent: true, depthWrite: false }));
    deep.position.set((G - 1) / 2, (WT + VISUAL_BED) / 2, .56); deep.renderOrder = 3; bankG.add(deep);
    sheen = new THREE.Mesh(new THREE.PlaneGeometry(G, -ZB + .55), new THREE.MeshStandardMaterial({ color: 0xD8F2FF, transparent: true, opacity: .28, roughness: .1, depthWrite: false }));
    sheen.rotation.x = -Math.PI / 2; sheen.position.set((G - 1) / 2, WT + .005, (ZB + .55) / 2); sheen.renderOrder = 4; bankG.add(sheen);
    // boat lane (only when the job has one): dashed lines on the water and a dashed frame where nothing may stand
    duck = null;
    if (cfg.CH && cfg.CH.length) {
      const dash = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: .9, depthWrite: false });
      const lx0 = Math.min(...cfg.CH) - .5, lx1 = Math.max(...cfg.CH) + .5, top = cfg.CLEAR - .5;
      for (const lx of [lx0 + .04, lx1 - .04]) for (let z = ZB + .4; z < .4; z += .7) { const d = new THREE.Mesh(new THREE.PlaneGeometry(.08, .38), dash); d.rotation.x = -Math.PI / 2; d.position.set(lx, WT + .02, z); d.renderOrder = 5; bankG.add(d); }
      const fr = new THREE.MeshBasicMaterial({ color: 0x2A7FB8, transparent: true, opacity: .85, depthWrite: false });
      const seg = (x, y, w, h) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fr); d.position.set(x, y, .56); d.renderOrder = 6; bankG.add(d); };
      for (let y = -.45; y < top - .1; y += .3) { seg(lx0 + .03, y + .09, .06, .18); seg(lx1 - .03, y + .09, .06, .18); }
      for (let x = lx0 + .05; x < lx1 - .05; x += .3) seg(x + .09, top - .03, .18, .06);
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(lx1 - lx0, top - WT), new THREE.MeshBasicMaterial({ color: 0xBFE6FF, transparent: true, opacity: .28, depthWrite: false }));
      tint.position.set((lx0 + lx1) / 2, (WT + top) / 2, .55); tint.renderOrder = 5; bankG.add(tint);
      duck = makeDuck(); duck.scale.setScalar(1.25); bankG.add(duck); resetDuck();
    }
    // the shared stage: plate, launcher, Beaver's lever station, goal box, dressing (sized from G / HL / HR)
    stage.layout({ xL: -.5, yL: HL - .5, xR: G - .5, yR: HR - .5, r: R_OF(ballName), bed: VISUAL_BED, water: WT, x0: -12.5, x1: G + 11.5,
      lane: (cfg.CH || []).slice(), rocks: (cfg.ROCKS || []).map(k => k.x) });
    // cell grid hint (build cells only, not inside rocks)
    const gm = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: .5, depthWrite: false });
    const rh = new Map((cfg.ROCKS || []).map(r => [r.x, r.h]));
    for (let x = 0; band !== 'c' && x < G; x++) for (let y = rh.get(x) || 0; y < cfg.ROWS; y++) { const s = new THREE.Mesh(new THREE.RingGeometry(.06, .1, 12), gm); s.position.set(x, y, .5); s.renderOrder = 7; gridG.add(s); }
    // the secret critter (secret.id: snail / frog / dragonfly, a sticker for the album) on the sand in front of the creek, half hidden in a grass tuft
    snail = null;
    if (secret) {
      snail = (secret.id === 'frog' ? makeFrog() : secret.id === 'dragonfly' ? makeDragonfly() : makeSnail()); snail.userData.critter = secret.id || 'snail';
      const x0 = Math.max(0, Math.min(G - 1, secret.x));
      liveCritter(snail, x0, 1.05);
      bankG.add(snail);
      bankG.add(kit('Grass_1_A_Color1', { h: .42, x: x0 + (snail.userData.live.kind === 'frog' ? -.46 : .32), y: VISUAL_BED, z: 1.15 }));
    }
    const sx = G / 2 - .5; sun.position.set(sx - 9, 14, 12); sun.target.position.set(sx, 1, 0);
    buildChute();
  }
  // v4 living critters (owner: "the critter should be seen moving in the scene"). All stay on the sand strip in front of the
  // creek, never over the build grid (a tap there must place a block). snail: crawls +-.7 cell with a shiny trail;
  // frog: a little pond with two lily pads, blinks, hops pad to pad every ~3 s with ripple rings; dragonfly: perches on a
  // reed, then loops a figure-eight above the sand and lands again.
  let critterFx = [];
  function liveCritter(c, x0, z0) {
    const kind = c.userData.critter === 'frog' ? 'frog' : c.userData.critter === 'dragonfly' ? 'dragonfly' : 'snail';
    const L = c.userData.live = { kind, x0, z0, base: VISUAL_BED, t: 0, tapY: .15, trailT: 0, from: 0 };
    critterFx = [];
    if (kind === 'frog') {
      L.pads = [x0, x0 + .62]; L.base = -.47;
      const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshStandardMaterial({ color: 0x3E9AD6, roughness: .2 }));
      pond.rotation.x = -Math.PI / 2; pond.scale.set(.66, .36, 1); pond.position.set(x0 + .31, VISUAL_BED + .005, z0 + .04); pond.receiveShadow = true; bankG.add(pond);
      const rim = new THREE.Mesh(new THREE.RingGeometry(.94, 1.06, 32), new THREE.MeshStandardMaterial({ color: 0xCFB27A, roughness: .9 }));
      rim.rotation.x = -Math.PI / 2; rim.scale.set(.66, .36, 1); rim.position.set(x0 + .31, VISUAL_BED + .006, z0 + .04); bankG.add(rim);
      const pm = new THREE.MeshStandardMaterial({ color: 0x3F9B45, roughness: .8 });
      for (const px of L.pads) { const lp = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .02, 20, 1, false, .35, Math.PI * 2 - .35), pm); lp.position.set(px, VISUAL_BED + .02, z0 + .04); lp.receiveShadow = true; bankG.add(lp); }
    } else if (kind === 'dragonfly') {
      L.tapY = .38;
      const rm = new THREE.MeshStandardMaterial({ color: 0x7FB04A, roughness: .8 });
      const reed = new THREE.Mesh(new THREE.CylinderGeometry(.016, .022, .36, 6), rm); reed.position.set(x0, VISUAL_BED + .18, z0); reed.castShadow = true; bankG.add(reed);
      const head = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .1, 4, 8), new THREE.MeshStandardMaterial({ color: 0x9B6A35, roughness: .8 })); head.position.set(x0, VISUAL_BED + .38, z0); bankG.add(head);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), rm); leaf.scale.set(.18, 1.2, .5); leaf.position.set(x0 + .06, VISUAL_BED + .14, z0); leaf.rotation.z = -.45; bankG.add(leaf);
      L.base = VISUAL_BED + .02;
    } else L.amp = .7;
    c.position.set(x0, L.base, z0);
  }
  function tickCritter() {
    const c = snail, L = c.userData.live; if (!L) return;
    L.t += DT;
    for (const f of critterFx) { f.life -= DT; const k = 1 - f.life / f.max; if (f.kind === 'ring') { f.m.scale.setScalar(1 + k * 1.8); f.m.material.opacity = .7 * (1 - k); } else f.m.material.opacity = .5 * Math.min(1, f.life / 2); f.m.visible = f.life > 0; }
    if (snailHop > 0) { snailHop = Math.max(0, snailHop - DT / 1.2); c.position.y = L.base + Math.sin((1 - snailHop) * Math.PI) * .3; return; }
    if (L.kind === 'snail') {
      const x = L.x0 + L.amp * Math.sin(L.t * .22), vx = Math.cos(L.t * .22);
      c.position.x = x; c.position.y = L.base; c.rotation.y = (vx >= 0 ? 0 : Math.PI) + Math.sin(L.t * 2.4) * .06;
      c.scale.set(1 + .04 * Math.sin(L.t * 4), 1, 1);   // a slow stretch as it crawls
      if ((L.trailT += DT) > .32) { L.trailT = 0; trailDot(x - Math.sign(vx || 1) * .14, L.z0); }
    } else if (L.kind === 'frog') {
      const T = 3.1, tm = L.t % T, a = L.from, b = 1 - a;
      if (tm > 2.6) {
        const u = (tm - 2.6) / .5; c.position.x = L.pads[a] + (L.pads[b] - L.pads[a]) * u; c.position.y = L.base + Math.sin(Math.PI * u) * .32;
        c.rotation.y = L.pads[b] > L.pads[a] ? 0 : Math.PI; L.hopping = true;
      } else {
        if (L.hopping) { L.hopping = false; L.from = b; ripple(L.pads[b], L.z0 + .04); }
        c.position.x = L.pads[L.from]; c.position.y = L.base + Math.max(0, Math.sin(L.t * 5)) * .012;
      }
      const blink = (L.t % 2.7) < .13;
      for (const e of c.userData.eyes || []) e.scale.y = blink ? .15 : 1;
    } else {
      const T = 7, tm = L.t % T, wings = c.userData.wings || [];
      if (tm < 2.2) { c.position.set(L.x0, L.base, L.z0); wings.forEach((w, i) => { w.rotation.x = w.userData.rx + Math.sin(L.t * 3 + i) * .05; }); }
      else {
        const u = (tm - 2.2) / 4.8, vx = Math.cos(2 * Math.PI * u);
        c.position.x = L.x0 + .55 * Math.sin(2 * Math.PI * u); c.position.y = L.base + .3 * Math.sin(Math.PI * u) + .08 * Math.sin(4 * Math.PI * u);
        c.position.z = L.z0 + .12 * Math.sin(4 * Math.PI * u); c.rotation.y = vx >= 0 ? Math.PI : 0;
        wings.forEach((w, i) => { w.rotation.x = w.userData.rx + Math.sin(L.t * 70 + i * 1.7) * .45; });
      }
    }
  }
  const trailMat = () => new THREE.MeshBasicMaterial({ color: 0xEAF6FF, transparent: true, opacity: .5, depthWrite: false });
  function trailDot(x, z) {
    let f = critterFx.find(q => q.kind === 'dot' && q.life <= 0);
    if (!f) { if (critterFx.filter(q => q.kind === 'dot').length > 18) return; const m = new THREE.Mesh(new THREE.CircleGeometry(.04, 10), trailMat()); m.rotation.x = -Math.PI / 2; m.renderOrder = 6; bankG.add(m); f = { kind: 'dot', m, max: 5 }; critterFx.push(f); }
    f.life = f.max; f.m.position.set(x, VISUAL_BED + .007, z - .02); f.m.visible = true;
  }
  function ripple(x, z) {
    for (const d of [0, .25]) {
      let f = critterFx.find(q => q.kind === 'ring' && q.life <= 0);
      if (!f) { const m = new THREE.Mesh(new THREE.RingGeometry(.17, .2, 28), new THREE.MeshBasicMaterial({ color: 0xDFF4FF, transparent: true, opacity: .7, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 6; bankG.add(m); f = { kind: 'ring', m, max: 1 }; critterFx.push(f); }
      f.life = f.max - d; f.m.position.set(x, VISUAL_BED + .018, z); f.m.scale.setScalar(1);
    }
  }
  function makeSnail() {
    const g = new THREE.Group(), sh = new THREE.MeshStandardMaterial({ color: 0xE58A3A, roughness: .7 }), bd = new THREE.MeshStandardMaterial({ color: 0xBFE07A, roughness: .7 });
    const shell = new THREE.Mesh(new THREE.TorusGeometry(.11, .07, 10, 20), sh); shell.position.set(0, .2, 0); g.add(shell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10), sh); core.position.set(0, .2, 0); core.scale.z = .7; g.add(core);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .3, 4, 10), bd); body.rotation.z = Math.PI / 2; body.position.set(.03, .06, 0); g.add(body);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .12, 6), bd); st.position.set(.2, .15, s * .03); st.rotation.z = -.4; g.add(st); }
    g.traverse(m => { if (m.isMesh) m.castShadow = true; }); return g;
  }
  // v3 Task 5 fix: the critter matches secret.id (same clay style as the snail)
  function makeFrog() {
    const g = new THREE.Group(), gr = new THREE.MeshStandardMaterial({ color: 0x6CC24A, roughness: .65 }), lt = new THREE.MeshStandardMaterial({ color: 0xC9EC8E, roughness: .7 });
    const wh = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: .4 }), k = new THREE.MeshStandardMaterial({ color: 0x3A1F08, roughness: .4 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), gr); body.scale.set(1.15, .72, 1); body.position.y = .12; g.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10), lt); belly.scale.set(1, .5, .8); belly.position.set(.03, .09, .05); g.add(belly);
    for (const s of [-1, 1]) {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 10), gr); bump.position.set(.06, .21, s * .065); g.add(bump);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), wh); eye.position.set(.085, .225, s * .07); g.add(eye);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), k); pu.position.set(.11, .228, s * .072); g.add(pu);
      (g.userData.eyes = g.userData.eyes || []).push(eye, pu);
      const leg = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), gr); leg.scale.set(1.4, .5, .8); leg.position.set(-.06, .06, s * .11); g.add(leg);
    }
    g.traverse(m => { if (m.isMesh) m.castShadow = true; }); return g;
  }
  function makeDragonfly() {
    const g = new THREE.Group(), bd = new THREE.MeshStandardMaterial({ color: 0x3FB6D8, roughness: .5 }), hd = new THREE.MeshStandardMaterial({ color: 0x2A7FB8, roughness: .4 });
    const wing = new THREE.MeshStandardMaterial({ color: 0xBFE9FF, roughness: .3, transparent: true, opacity: .72, side: THREE.DoubleSide, depthWrite: false });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.025, .3, 4, 10), bd); body.rotation.z = Math.PI / 2; body.position.set(0, .29, 0); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 10), hd); head.position.set(.19, .29, 0); g.add(head);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), hd); e.position.set(.21, .31, s * .03); g.add(e); }
    for (const [x, s] of [[.06, 1], [.06, -1], [-.02, 1], [-.02, -1]]) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(.1, 12, 8), wing); w.scale.set(.32, .06, 1.3); w.position.set(x, .31, s * .14); w.rotation.set(s * 1.05, s * (x > 0 ? -.25 : .25), 0); w.position.y = .31 + .1; w.userData.rx = w.rotation.x; g.add(w); (g.userData.wings = g.userData.wings || []).push(w);   // raised in a V so the side-on camera sees them
    }
    g.traverse(m => { if (m.isMesh && m.material !== wing) m.castShadow = true; });
    const outer = new THREE.Group(); g.rotation.y = Math.PI; g.scale.setScalar(1.3); outer.add(g); outer.userData.wings = g.userData.wings; return outer;   // faces away from the grass tuft
  }
  function makeDuck() {
    const g = new THREE.Group(), y = new THREE.MeshStandardMaterial({ color: 0xFFC94D, roughness: .55 }), o = new THREE.MeshStandardMaterial({ color: 0xF08A24, roughness: .6 }), k = new THREE.MeshStandardMaterial({ color: 0x3A1F08, roughness: .4 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.42, 24, 16), y); body.scale.set(.95, .62, 1.25); body.position.y = .12; g.add(body);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 10), y); tail.position.set(0, .34, -.45); tail.scale.set(.8, 1, 1); g.add(tail);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.24, 20, 14), y); head.position.set(0, .56, .26); g.add(head);
    const beak = new THREE.Mesh(new THREE.SphereGeometry(.12, 14, 10), o); beak.scale.set(1.2, .5, 1.1); beak.position.set(0, .52, .5); g.add(beak);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), k); e.position.set(s * .12, .63, .45); g.add(e); }
    const wing = new THREE.Mesh(new THREE.SphereGeometry(.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0xF2B638, roughness: .6 })); wing.scale.set(.4, .6, 1);
    for (const s of [-1, 1]) { const w = wing.clone(); w.position.set(s * .38, .2, -.05); g.add(w); }
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return g;
  }
  function resetDuck() { if (!duck) return; duck.position.set((Math.min(...cfg.CH) + Math.max(...cfg.CH)) / 2, WT - .08, -5.5); duck.rotation.set(0, 0, 0); duck.scale.setScalar(opts.duckScale || 1.25); duck.visible = true; }

  // ---- the build
  const badgeTex = (() => { const t = tex((g, n) => { g.clearRect(0, 0, n, n); g.fillStyle = '#3A1F08'; g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 1, 0, 7); g.fill(); g.fillStyle = '#E5484D'; g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 5, 0, 7); g.fill(); g.fillStyle = '#FFF'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', n / 2, n / 2 + 2); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })();
  function pieceMesh(p, mask) {
    const me = new THREE.Mesh(pieceGeo(p.m, p.dir, mask), M[p.m]);
    if (!mask) me.scale.setScalar(.92);
    me.castShadow = me.receiveShadow = true; return me;
  }
  function ropeRails(list) {   // side ropes along each rope run, sagging between its ends (look only)
    const rope = list.filter(p => p.m === 'rope'), set = new Set(rope.map(p => p.x + ',' + p.y)), done = new Set();
    for (const p of rope) {
      if (done.has(p.x + ',' + p.y)) continue;
      let a = p.x, e = p.x; while (set.has((a - 1) + ',' + p.y)) a--; while (set.has((e + 1) + ',' + p.y)) e++;
      for (let x = a; x <= e; x++) done.add(x + ',' + p.y);
      const span = e - a + 1, sag = Math.min(.22, .06 * span);
      for (const z of [-.47, .47]) {
        const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12, x = a - .5 + u * span; pts.push(new THREE.Vector3(x, p.y + .58 - sag * 4 * u * (1 - u), z)); }
        const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .045, 6), M.ropeLine); me.castShadow = true; piecesG.add(me);
      }
      for (const x of [a - .5, e + .5]) for (const z of [-.47, .47]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), M.ropeLine); k.position.set(x, p.y + .58, z); piecesG.add(k); }
    }
  }
  function renderBuild(list, weld) {
    piecesG.clear();
    const loose = new Set(looseIds);
    for (const c of components(list, cfg)) {
      const isLoose = weld && (!c.grounded || c.pieces.some(p => loose.has(p.id)));
      for (const p of c.pieces) {
        const lp = weld && (loose.has(p.id) || !c.grounded);
        const me = pieceMesh(p, weld && !lp ? maskIn(p, c.pieces.filter(q => !loose.has(q.id))) : null), [x, y] = pieceCenter(p);
        me.position.set(x, y, 0); me.userData.p = p; me.userData.loose = lp; piecesG.add(me);
      }
      if (isLoose) {
        const p = c.pieces.find(q => loose.has(q.id)) || c.pieces[0], [x, y] = pieceCenter(p);
        const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, depthTest: false, transparent: true })); b.scale.set(.5, .5, 1); b.position.set(x, y + .85, .6); b.renderOrder = 10; b.userData.badge = true; piecesG.add(b);
      }
    }
    ropeRails(list);
    gridG.visible = !weld;
  }

  // ---- weld sparkle (hammer taps every grounded piece in BFS order)
  let weldFx = null;
  function startWeldFx(list) {
    const order = [], loose = new Set(looseIds);
    for (const c of components(list, cfg)) if (c.grounded) {
      const ps = c.pieces.filter(p => !loose.has(p.id)); if (!ps.length) continue;
      const start = ps.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x))[0], seen = new Set([start.id]), q = [start];
      while (q.length) { const p = q.shift(); order.push(p); for (const n of ps) if (!seen.has(n.id) && touch(p, n)) { seen.add(n.id); q.push(n); } }
    }
    if (weldFx) endWeldFx();
    weldFx = { t: 0, order, stars: [], hammer: kit('hammer', { h: .9 }) }; fxG.add(weldFx.hammer);
  }
  function endWeldFx() { if (!weldFx) return; for (const st of weldFx.stars) if (st) fxG.remove(st.s); fxG.remove(weldFx.hammer); weldFx = null; }
  function tickWeldFx() {
    const W = weldFx; W.t += DT; const k = W.t, n = W.order.length, per = Math.min(.12, .8 / Math.max(1, n)), i = Math.min(n - 1, Math.floor(k / per));
    if (n && k < n * per + .4) {
      const p = W.order[Math.max(0, i)], [x, y] = pieceCenter(p);
      W.hammer.position.set(x + .35, y + .55 + Math.abs(Math.sin(k * 30)) * .25, .6); W.hammer.rotation.z = .6 - Math.abs(Math.sin(k * 30)) * .7;
      if (!W.stars[i]) { sound('slam'); const s = new THREE.Mesh(new THREE.OctahedronGeometry(.13), new THREE.MeshBasicMaterial({ color: 0xFFE27A, transparent: true })); s.position.set(x, y + .2, .62); fxG.add(s); W.stars[i] = { s, t: k }; }
    } else W.hammer.visible = false;
    for (const st of W.stars) if (st) { const a = (k - st.t) / .6; st.s.scale.setScalar(Math.max(.01, 1.4 - a)); st.s.rotation.z = a * 4; st.s.material.opacity = Math.max(0, 1 - a); st.s.position.y += .004; }
    if (k > n * per + 1.2) endWeldFx();
  }

  // ---- overlays: flash and sketch
  let flashes = [], sketchG = null;
  const ovGeo = new RoundedBoxGeometry(1.06, 1.06, 1.06, 3, .16);
  function flash(cells, colour = 'red', ms = 2400) {
    for (const f of flashes) overG.remove(f.m); flashes = [];
    const col = typeof colour === 'number' ? colour : (FLASH[colour] || FLASH.red);
    for (const c of cells || []) {
      const m = new THREE.Mesh(ovGeo, new THREE.MeshBasicMaterial({ color: c.colour ? (FLASH[c.colour] || col) : col, transparent: true, opacity: .5, depthWrite: false, depthTest: false }));
      m.position.set(c.x, c.y, .02); m.renderOrder = 13;   // drawn over the stuck ball and debris (fix 2026-12-04)
      overG.add(m); flashes.push({ m, t: 0, life: ms ? ms / 1000 : Infinity });
    }
  }
  function tickFlash() {
    for (const f of flashes) { f.t += DT; const fade = f.life === Infinity ? 1 : Math.max(0, Math.min(1, (f.life - f.t) / .4)); f.m.material.opacity = (.25 + .3 * (.5 + .5 * Math.sin(f.t * 9))) * fade; }
    const gone = flashes.filter(f => f.t >= f.life); for (const f of gone) overG.remove(f.m); if (gone.length) flashes = flashes.filter(f => f.t < f.life);
  }
  function sketch(list) {
    if (sketchG) { overG.remove(sketchG); sketchG = null; }
    if (!list || !list.length) return;
    sketchG = new THREE.Group(); sketchG.userData.t = 0;
    // depthTest off + a high renderOrder: the sketch shows over the stuck ball and the debris of a failed test (fix 2026-12-04)
    const mat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: .38, depthWrite: false, depthTest: false });
    const edge = new THREE.LineBasicMaterial({ color: 0x2A7FB8, transparent: true, opacity: .9, depthTest: false });
    for (const p of list) {
      const g = pieceGeo(p.m, p.dir, null), me = new THREE.Mesh(g, mat), [x, y] = pieceCenter(p);
      me.position.set(x, y, .05); me.scale.setScalar(.9); me.renderOrder = 13; sketchG.add(me);
      const ln = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), edge); ln.position.copy(me.position); ln.scale.copy(me.scale); ln.renderOrder = 14; sketchG.add(ln);
    }
    overG.add(sketchG);
  }

  // ---- camera framing: the stage fits the safe rect; if a cell would be < 40 px, trim the banks first (left, then right),
  //      then the sky (top), then the sand (bottom) -- the v1 stageBox idea
  let safe = null, fitted = null;
  const cssSize = () => ({ cw: canvas.clientWidth || innerWidth, ch: canvas.clientHeight || innerHeight });
  // framing boxes from the stage: FULL shows the cup, Beaver, the goal box and some bank; when cells would get < 40 px the
  // sides are trimmed in this order: left to the cup, right to the goal box, left to the slide foot, right to the hole,
  // and last (widest gaps on the smallest phones) left to the end of the track. Then the sand, then the sky.
  function boxes() {
    const r = R_OF(ballName), B = stage.bounds(), top = Math.max(cfg.ROWS - .5, B.ballTop + .1, B.beaverTop + .05, B.flagTop);
    return {
      FULL: { x0: B.cupX0 - .6, x1: Math.max(B.goalX1 + 1.4, cfg.G + 3.4), y0: -.9, y1: top + .3 },
      LEFT: [B.cupX0, B.footX - .3, -1.6], RIGHT: [B.goalX1 + .1, stage.goal.x + stage.goal.holeR + .05],
      MIN: { y1: cfg.ROWS - .5 + .05 }, keepTop: Math.max(B.ballTop + .1, B.beaverTop),
    };
  }
  function stageBox(wc, hc) {
    const { FULL, LEFT, RIGHT, MIN, keepTop } = boxes(), b = { ...FULL };
    let extra = (b.x1 - b.x0) - wc;
    const cutL = (x) => { if (extra > 0) { const a = Math.min(extra, Math.max(0, x - b.x0)); b.x0 += a; extra -= a; } };
    const cutR = (x) => { if (extra > 0) { const a = Math.min(extra, Math.max(0, b.x1 - x)); b.x1 -= a; extra -= a; } };
    cutL(LEFT[0]); cutR(RIGHT[0]); cutL(LEFT[1]); cutR(RIGHT[1]); cutL(LEFT[2]);
    extra = (b.y1 - b.y0) - hc;
    if (extra > 0) {   // sand under the creek first (down to just below row 0), then the sky, but keep the cup / Beaver inside the safe rect as long as cells allow
      const keep = Math.max(MIN.y1, keepTop);
      let a = Math.min(extra, Math.max(0, -.55 - b.y0)); b.y0 += a; extra -= a;
      if (extra > 0) { a = Math.min(extra, Math.max(0, b.y1 - keep)); b.y1 -= a; extra -= a; }
      if (extra > 0) { a = Math.min(extra, Math.max(0, b.y1 - MIN.y1)); b.y1 -= a; extra -= a; }
    }
    return b;
  }
  function fit(bx, s, cw, ch) {
    camera.aspect = cw / ch; camera.clearViewOffset();
    const sw = s.r - s.l, sh = s.b - s.t, cx = (bx.x0 + bx.x1) / 2, cy = (bx.y0 + bx.y1) / 2, tilt = .16;
    const pts = []; for (const x of [bx.x0, bx.x1]) for (const y of [bx.y0, bx.y1]) for (const z of [-.5, .6]) pts.push(new THREE.Vector3(x, y, z));
    let D = 40;
    const proj = () => {
      camera.position.set(cx, cy + Math.sin(tilt) * D, Math.cos(tilt) * D); camera.lookAt(cx, cy, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      for (const p of pts) { const v = p.clone().project(camera), px = (v.x + 1) / 2 * cw, py = (1 - v.y) / 2 * ch; a = Math.min(a, px); b = Math.max(b, px); c = Math.min(c, py); d = Math.max(d, py); }
      return { a, b, c, d };
    };
    for (let i = 0; i < 6; i++) { const q = proj(); D *= Math.max((q.b - q.a) / sw, (q.d - q.c) / sh); }
    const q = proj();
    camera.setViewOffset(cw, ch, (q.a + q.b) / 2 - (s.l + s.r) / 2, q.d - s.b, cw, ch); camera.updateProjectionMatrix();
  }
  function cellPx() { const y = Math.max(cfg.HL, cfg.HR) - 1, a = proj0(cfg.G / 2 - 1, y, .5), b = proj0(cfg.G / 2, y, .5); return b.x - a.x; }
  function proj0(x, y, z) { const { cw, ch } = cssSize(), v = new THREE.Vector3(x, y, z).project(camera); return { x: (v.x + 1) / 2 * cw, y: (1 - v.y) / 2 * ch }; }
  function frame() {
    const { cw, ch } = cssSize(); renderer.setSize(cw, ch, false);
    const s = safe || { l: 0, t: 0, r: cw, b: ch }, sw = Math.max(40, s.r - s.l), sh = Math.max(40, s.b - s.t);
    let wc = sw / MIN_CELL, hc = sh / MIN_CELL, bx = null;
    for (let i = 0; i < 10; i++) {
      bx = stageBox(wc, hc); fit(bx, s, cw, ch);
      const px = cellPx(); if (px >= MIN_CELL - .01) break;
      wc *= px / MIN_CELL * .985; hc *= px / MIN_CELL * .985;   // a hair more each round: perspective eats a little
    }
    fitted = bx;
    // the sun sits in the sky inside the HUD-free rect (never under the top bar): 62% across, just under its top edge
    let sr = Math.min(.075, (s.r - s.l) / ch * .05), sy = s.t + ch * (sr + .03), sx = s.l + (s.r - s.l) * .62;
    if (LOOK6) { sr = .065; sx = s.l + (s.r - s.l) * .15; sy = s.t + ch * (sr + .05); }   // look v6: sun high on the light (left) side, clear of the centre toast
    if (LOOK6 && ch < 500) { sr = .055; sx = s.l + (s.r - s.l) * .47; sy = s.t + ch * (sr + .015); }   // short phone screens: the tower and trees fill both ends of the thin sky, so the sun takes the open middle above the creek (a tip banner covers it only for a moment)
    stage.backdrop(camera, { x: sx / cw * 2 - 1, y: 1 - sy / ch * 2, r: sr, phone: ch < 500 });
  }
  function setSafeRect(r) { safe = r ? { ...r } : null; frame(); }
  function worldToScreen(x, y, z = .5) { const p = proj0(x, y, z), cr = canvas.getBoundingClientRect(); return { x: p.x + cr.left, y: p.y + cr.top }; }
  function screenBox(x0, y0, x1, y1, z = .5) { const a = worldToScreen(x0, y0, z), b = worldToScreen(x1, y1, z); return { l: Math.min(a.x, b.x), r: Math.max(a.x, b.x), t: Math.min(a.y, b.y), b: Math.max(a.y, b.y) }; }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -.5), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
  function pointAtScreen(clientX, clientY, z = .5) {
    plane.constant = -z;
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitV)) return null;
    return { x: hitV.x, y: hitV.y };
  }
  function cellAt(clientX, clientY) {
    const point = pointAtScreen(clientX, clientY);
    if (!point) return null;
    const x = Math.round(point.x), y = Math.round(point.y);
    if (x < 0 || x >= cfg.G || y < 0 || y >= cfg.ROWS) return null;
    return { x, y };
  }
  function beaverRect() {   // Uncle Beaver's screen rect at the lever (shrinks, then hides, when he does not fit the safe rect)
    const bb = stage.beaverBox(); if (!bb) return null;
    const cr = canvas.getBoundingClientRect(), s0 = safe ? { l: safe.l + cr.left, r: safe.r + cr.left, t: safe.t + cr.top, b: safe.b + cr.top } : null;
    for (const k of [1, .85, .72]) {
      stage.setBeaverScale(k); const q = stage.beaverBox(), r = screenBox(q.x0, q.y0, q.x1, q.y1, q.z);
      if (!s0 || (r.l >= s0.l - 2 && r.r <= s0.r + 2 && r.t >= s0.t - 2 && r.b <= s0.b + 2)) return r;
    }
    stage.setBeaverScale(0); return null;
  }
  function beaverSpot() {   // where Uncle Beaver stands: screen point of his feet and head, his rect (null when he does not fit)
    const rect = beaverRect(), bb = stage.beaverBox() || { x0: -2, x1: -2, y0: cfg.HL - .5, y1: cfg.HL + 1.2, z: -2 }, x = (bb.x0 + bb.x1) / 2;
    const feet = worldToScreen(x, bb.y0, bb.z), head = worldToScreen(x, bb.y1, bb.z);
    return { x: feet.x, y: feet.y, headY: head.y, rect, world: { x, y: bb.y0, z: bb.z } };
  }
  function setBeaverFace(i) { stage.talk((i | 0) > 0); }
  function launcherRect() { const b = stage.launcherBox(); return screenBox(b.x0, b.y0, b.x1, b.y1, .5); }
  function ballRect() {   // the waiting ball, or the "?" crate over it on mystery jobs (it stands for the ball)
    if (cover?.visible) { const h = cover.geometry.parameters.height / 2, { x, y, z } = cover.position; return screenBox(x - h, y - h, x + h, y + h, z + h); }
    if (!ballMesh?.visible) return null;
    const { x, y, z } = ballMesh.position;
    const r = R_OF(ballName);
    return screenBox(x - r, y - r, x + r, y + r, z + r);
  }
  const gapRect = (clear = .6) => screenBox(-.5, -.5, cfg.G - .5, cfg.ROWS - .5 + clear, .5);
  const snailPoint = () => snail ? worldToScreen(snail.position.x, snail.position.y + ((snail.userData.live && snail.userData.live.tapY) || .15), snail.position.z) : null;
  // v4: the critter moves and may pass in front of the bottom build row; a tap there goes to whichever is nearer, the
  // critter or the centre of the cell under the tap (tapping a cell's middle always builds)
  function snailHit(cx, cy) {
    if (!snail) return false;
    const cell = cellAt(cx, cy), cc = cell && worldToScreen(cell.x, cell.y, .5), c0 = snailPoint();
    if (cc && Math.hypot(cx - cc.x, cy - cc.y) <= Math.hypot(cx - c0.x, cy - c0.y)) return false;
    const c = c0, d = worldToScreen(snail.position.x + 1, snail.position.y, snail.position.z); return Math.hypot(cx - c.x, cy - c.y) <= Math.max(24, Math.abs(d.x - c.x) * .5); }
  let snailHop = 0;
  function snailFound() { snailHop = 1; if (snail) for (let i = 0; i < 8; i++) sparkleAt(snail.position.x, snail.position.y + .3, snail.position.z, i); }

  // ---------------------------------------------------------------- the show (fixed step, tick based)
  let show = null, debrisSnap = null;
  const fx = [];
  const dropGeo = new THREE.SphereGeometry(.07, 8, 6), dropM = new THREE.MeshStandardMaterial({ color: 0xDFF4FF, transparent: true, opacity: .9 });
  const bubM = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, transparent: true, opacity: .75, roughness: .1 });
  function splash(x, k, w) { sound('splash', { k, w }); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(dropGeo, dropM); m.position.set(x, WT, .3); fxG.add(m); fx.push({ m, vx: (i - 5.5) * .4 * (.5 + k), vy: 3 + (i % 3) * 1.2 * (.5 + k), life: 40, kind: 'drop' }); } }
  function bubble(x, y, n) { sound('bubbles'); const m = new THREE.Mesh(new THREE.SphereGeometry(.06 + (n % 4) * .02, 10, 8), bubM); m.position.set(x, y, .6); fxG.add(m); fx.push({ m, vx: 0, vy: .9, life: 90, kind: 'bubble' }); }
  function sparkleAt(x, y, z, i) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(.09), new THREE.MeshBasicMaterial({ color: 0xFFE27A })); s.position.set(x, y, z + .2); fxG.add(s); fx.push({ m: s, vx: Math.cos(i * .8) * 1.6, vy: 2 + Math.sin(i * .8) * 1.5, life: 45, kind: 'confetti', spin: .2 }); }
  function bits(x, y, col, n = 8) {   // straw / wood splinters (look only)
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: .8 });
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.22, .05, .05), mat); m.position.set(x, y, .3); m.rotation.z = i; fxG.add(m); fx.push({ m, vx: Math.cos(i * 2.3) * 2.2, vy: 1.5 + (i % 4) * .8, life: 70, kind: 'bit', spin: .25 }); }
  }
  function confetti() {
    const cols = [0xFFC94D, 0xE5484D, 0x2FB39E, 0x6BAF5D, 0x8E6BD8, 0x4A9BD8];
    const geo = new THREE.PlaneGeometry(.24, .15), x0 = cfg.G / 2 - .5, x1 = stage.goal.x, y0 = Math.max(cfg.HL, cfg.HR) - .2;
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cols[i % 6], side: THREE.DoubleSide })), far = i % 2;
      m.position.set((far ? x1 : x0) + ((i % 5) - 2) * .25, y0 + (far ? .3 : .6), .9); fxG.add(m);
      fx.push({ m, vx: Math.cos(i * 2.4) * (1.2 + (i % 4) * .7), vy: 3.6 + (i % 5) * .7, life: 170, kind: 'confetti', spin: (i % 9) * .05 + .1 });
    }
  }
  function tickFx() {
    for (const f of fx) {
      f.life--; f.vy -= (f.kind === 'bubble' ? -0.4 : f.kind === 'confetti' ? 6 : G_ACC) * DT;
      if (f.kind === 'bubble' && f.m.position.y > WT - .05) f.life = 0;
      if (f.kind === 'drop' && f.m.position.y < WT - .1 && f.vy < 0) f.life = 0;
      f.m.position.x += f.vx * DT; f.m.position.y += f.vy * DT;
      if (f.spin) { f.m.rotation.x += f.spin; f.m.rotation.y += f.spin * .7; f.vx *= .97; if (f.kind === 'confetti') f.vy = Math.max(f.vy, -1.6); }
      if (f.kind === 'bit' && f.m.position.y < WT) { f.vy = Math.max(f.vy, -.4); f.vx *= .9; }
      if (f.life <= 0) fxG.remove(f.m);
    }
    for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1);
  }
  function crackMesh(p) {
    const s = new THREE.Shape(), pts = [[0, .5], [-.12, .25], [.1, .05], [-.08, -.2], [.06, -.5]];
    s.moveTo(pts[0][0] - .05, pts[0][1]); for (const [x, y] of pts) s.lineTo(x - .05, y); for (const [x, y] of pts.slice().reverse()) s.lineTo(x + .05, y);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x3A1F08 }));
    const [x, y] = pieceCenter(p); m.position.set(x, p.m === 'rope' ? y + .36 : y, .53); if (p.m === 'rope') m.scale.y = .3; m.renderOrder = 9; return m;
  }

  // physics bodies: Rapier when loaded, else a simple deterministic tween (falls, floats or sinks, no contacts)
  function startWorld(S) {
    if (!RAPIER) { S.world = null; return; }
    const W = new RAPIER.World({ x: 0, y: -G_ACC }); W.timestep = DT;
    const fixed = W.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const cub = (x0, x1, y0, y1) => W.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2).setFriction(.8), fixed);
    cub(-30, cfg.G + 30, -3, -.5); cub(-30, -.5, -.5, cfg.HL - .5); cub(cfg.G - .5, cfg.G + 30, -.5, cfg.HR - .5);
    for (const rk of cfg.ROCKS || []) cub(rk.x - .5, rk.x + .5, -.5, rk.h - .5);
    S.world = W; S.fixed = fixed; S.staticCol = new Map();
    for (const p of S.res.pre.stay) { const [x, y] = pieceCenter(p); S.staticCol.set(p.id, W.createCollider(colDesc(shapeOf(p), x, y, DENS[p.m]), fixed)); }
  }
  function colDesc(sh, x, y, dens) {
    let d;
    if (sh.kind === 'ball') d = RAPIER.ColliderDesc.ball(sh.r);
    else if (sh.kind === 'tri') d = RAPIER.ColliderDesc.convexHull(new Float32Array(sh.pts));
    else d = RAPIER.ColliderDesc.cuboid(sh.hx, sh.hy);
    return d.setTranslation(x, y + (sh.dy || 0)).setDensity(dens).setFriction(.7).setRestitution(sh.kind === 'ball' ? sh.bounce : .15);
  }
  function removeStatic(S, id) { if (!S.world) return; const c = S.staticCol.get(id); if (c) { S.world.removeCollider(c, true); S.staticCol.delete(id); } }
  // parts: [{x, y, sh, dens, mesh, area, h}] -> one body (a welded chunk, a crack half, a stone chip or the ball)
  function addDyn(S, parts, o = {}) {
    let cx = 0, cy = 0; for (const it of parts) { cx += it.x; cy += it.y + (it.sh.dy || 0); } cx /= parts.length; cy /= parts.length;
    const g = new THREE.Group(); fxG.add(g);
    const cells = [], mass = parts.reduce((m, it) => m + it.dens * it.area, 0), area = parts.reduce((a, it) => a + it.area, 0);
    for (const it of parts) { it.mesh.position.set(it.x - cx, it.y - cy, 0); g.add(it.mesh); cells.push({ ox: it.x - cx, oy: it.y + (it.sh.dy || 0) - cy, a: it.area, h: it.h || it.sh.hy || .5 }); }
    const b = { g, cells, heavy: mass / area > 1, ball: !!o.ball, prevY: cy, phase: S.bodies.length, cx, cy };
    if (S.world) {
      b.body = S.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(cx, cy).setLinvel(o.vx || 0, o.vy || 0).setAngvel(o.w || 0).setCcdEnabled(true));
      for (const it of parts) S.world.createCollider(colDesc(it.sh, it.x - cx, it.y - cy, it.dens), b.body);
    } else {
      const hh = Math.max(...cells.map(c => Math.abs(c.oy) + c.h)), hw = Math.max(...cells.map(c => Math.abs(c.ox) + (c.h > .3 ? .5 : c.h)));
      b.fb = { x: cx, y: cy, a: 0, vx: o.vx || 0, vy: o.vy || 0, w: o.w || 0, hh, hw: Math.min(hw, cfg.G / 2) };
    }
    S.bodies.push(b); syncBody(S, b); return b;
  }
  function bodyState(b) { if (b.body) { const t = b.body.translation(); return { x: t.x, y: t.y, a: b.body.rotation() }; } return { x: b.fb.x, y: b.fb.y, a: b.fb.a }; }
  function syncBody(S, b) {
    const s = bodyState(b); b.g.position.set(s.x, s.y, b.fb && b.ball ? .4 : 0); b.g.rotation.z = s.a;   // fallback has no contacts: the ball floats in front
    if (!b.heavy && s.y < WT + .3) b.g.position.y += Math.sin(S.tick / 16 + b.phase * 1.7) * .03;   // floaters bob (look only)
  }
  function waterForce(S, b) {   // buoyancy per cell + water drag; splash and bubbles are cosmetic
    const body = b.body, t = body.translation(), a = body.rotation(), cs = Math.cos(a), sn = Math.sin(a);
    let sub = 0;
    for (const c of b.cells) {
      const wx = t.x + c.ox * cs - c.oy * sn, wy = t.y + c.ox * sn + c.oy * cs;
      const f = Math.max(0, Math.min(1, (WT - (wy - c.h)) / (2 * c.h)));
      if (f > 0 && wx > -.5 && wx < cfg.G - .5) { body.applyImpulseAtPoint({ x: 0, y: f * c.a * G_ACC * DT }, { x: wx, y: wy }, true); sub = Math.max(sub, f); }
    }
    if (sub > 0) { const v = body.linvel(); body.setLinvel({ x: v.x * (1 - 2 * DT * sub), y: v.y * (1 - 1.6 * DT * sub) }, true); body.setAngvel(body.angvel() * (1 - 2.6 * DT * sub), true); }
    return { y: t.y, v: body.linvel() };
  }
  function tweenStep(b) {   // fallback when Rapier did not load
    const f = b.fb, inW = f.y - f.hh * .2 < WT;
    if (!inW) { f.vy -= G_ACC * DT; }
    else if (b.heavy) { f.vy = Math.max(f.vy - 6 * DT, -1.6); f.vx *= .96; f.w *= .96; }
    else { const target = WT - f.hh * .35; f.vy += (target - f.y) * 30 * DT; f.vy *= .9; f.vx *= .9; f.w *= .93; }
    f.x += f.vx * DT; f.y += f.vy * DT; f.a += f.w * DT;
    const floor = -.5 + f.hh; if (f.y < floor) { f.y = floor; f.vy = 0; f.vx *= .8; f.w *= .8; }
    if (f.y < Math.max(cfg.HL, cfg.HR)) f.x = Math.max(-.5 + Math.min(f.hw, cfg.G / 2 - .01), Math.min(cfg.G - .5 - Math.min(f.hw, cfg.G / 2 - .01), f.x));
    return { y: f.y, v: { x: f.vx, y: f.vy } };
  }
  function physStep(S) {
    if (S.world) { for (const b of S.bodies) b.wf = waterForce(S, b); S.world.step(); }
    else for (const b of S.bodies) b.wf = tweenStep(b);
    for (const b of S.bodies) {
      syncBody(S, b); const s = bodyState(b);
      if (b.prevY > WT + .1 && s.y <= WT + .1 && s.x > -.5 && s.x < cfg.G - .5) splash(s.x, Math.min(1.4, Math.abs(b.wf.v.y) / 6), b.ball ? (S.res.ball || ballName) : 'debris');
      if (b.heavy && s.y < WT - .2 && S.tick % 7 === 0 && Math.hypot(b.wf.v.x, b.wf.v.y) > .12) bubble(s.x + ((S.tick % 3) - 1) * .15, s.y, S.tick);
      b.prevY = s.y;
    }
  }
  const chunkParts = (group) => group.pieces.map(p => { const [x, y] = pieceCenter(p), sh = shapeOf(p); return { x, y, sh, dens: DENS[p.m], mesh: pieceMesh(p, maskIn(p, group.pieces)), area: p.m === 'plank' || p.m === 'rampL' ? (p.m === 'plank' ? 2 : 1) : p.m === 'rampS' ? .5 : p.m === 'rope' ? .28 : 1, h: sh.hy }; });
  function dropGroups(S, groups) {
    for (const gr of groups) {
      for (const p of gr.pieces) removeStatic(S, p.id);
      if (!gr.pieces.some(p => p.m === 'rope')) { addDyn(S, chunkParts(gr)); continue; }
      // a rope is no stiff plank: every rope cell is its own body, pinned to its neighbours (Rapier revolute joints)
      const solid = gr.pieces.filter(p => p.m !== 'rope'), subs = gr.pieces.filter(p => p.m === 'rope').map(p => [p]);
      for (const c of components(solid, cfg)) subs.push(c.pieces);
      const bodyOf = new Map();
      for (const sub of subs) { const b = addDyn(S, chunkParts({ pieces: sub })); for (const p of sub) bodyOf.set(p.id, b); }
      if (!S.world) continue;
      const ps = gr.pieces;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j], ba = bodyOf.get(a.id), bb = bodyOf.get(b.id);
        if (ba === bb || !touch(a, b)) continue;
        const ca = pieceCenter(a), cb = pieceCenter(b), ya = ca[1] + (a.m === 'rope' ? .36 : 0), yb = cb[1] + (b.m === 'rope' ? .36 : 0);
        const ax = (ca[0] + cb[0]) / 2, ay = a.y === b.y ? (ya + yb) / 2 : Math.min(ya, yb) + (Math.abs(ya - yb) > .5 ? .2 : 0);
        S.world.createImpulseJoint(RAPIER.JointData.revolute({ x: ax - ba.cx, y: ay - ba.cy }, { x: ax - bb.cx, y: ay - bb.cy }), ba.body, bb.body, true);
      }
    }
  }

  function play(result, onDone, onMoment) {
    const runs = result && Array.isArray(result.balls) ? result.balls.map(b => b.res).filter(Boolean) : [result];
    return readyOrTimeout().then(() => new Promise((resolve) => {
      clearShow(); endWeldFx(); opts.sound?.state?.('test');
      show = { runs, ri: 0, tick: 0, bodies: [], resolve, onDone, onMoment, leverK: 0, log: [] };
      startRun(true);
    }));
  }
  function readyOrTimeout() {
    return Promise.race([api.ready.catch(() => api), new Promise(resolve => setTimeout(resolve, 9000))]);
  }
  function startRun(first) {
    const S = show, res = S.runs[S.ri]; S.res = res; S.phase = 'lever'; S.leverK = 0; S.t0 = S.tick; S.vy = 0;   // every ball: Beaver pulls before the cup tips
    S.revealed = !covered; S.rp = null; S.air = null; S.goal = null; S.cupBack = 0;
    if (res.ball && res.ball !== ballName) { ballName = res.ball; buildChute(); applyCover(); if (!S.revealed) { ballMesh.visible = false; } }
    stage.goalPop(false);
    if (!first) { stage.pose('ready'); placeIdleBall(); ballMesh.visible = true; }
    S.endT = null;
  }
  function phaseStart(S) {   // after the lever (and the "?" reveal): boat, then the physics world and loose parts, then the ball
    const res = S.res;
    if (duck && S.ri === 0) { S.phase = 'boat'; return; }
    if (res.outcome === 'boat') { S.phase = 'boat'; return; }
    phasePre(S);
  }
  function phasePre(S) {
    const res = S.res;
    // the physics world starts here, at the same point of every run, so the same build always gets the same debris
    const needWorld = (res.pre && res.pre.fall.length) || res.outcome === 'break' || res.outcome === 'hole';
    if (needWorld && S.world === undefined) startWorld(S);
    S.physT0 = S.tick;
    renderBuild(res.pre.stay, true);
    if (res.pre.fall.length) { dropGroups(S, res.pre.fall); S.wait = 70; } else S.wait = 8;
    S.phase = 'pre';
  }
  // the roll path: slide samples (cup lip -> slide foot) + the rules path from the foot on; a pass ends where the ball
  // tips into the goal box (trimmed, or extended flat along the road when the hole lies past result.path's end)
  function rollPath(S) {
    const res = S.res, r = R_OF(res.ball || ballName), foot = stage.footX, pts = stage.slidePath(r);
    for (const p of res.path || []) if (p.x >= foot - 1e-9) pts.push({ x: p.x, y: p.y });
    if (res.outcome === 'pass') {
      const gx = stage.goal.dropX, yR = cfg.HR - .5 + r;
      while (pts.length > 2 && pts[pts.length - 1].x > gx) pts.pop();
      for (let x = pts[pts.length - 1].x + .02; x <= gx + 1e-9; x += .02) pts.push({ x, y: yR });
    }
    const n = pts.length, X = new Float64Array(n), Y = new Float64Array(n), Sa = new Float64Array(n);
    for (let i = 0; i < n; i++) { X[i] = pts[i].x; Y[i] = pts[i].y; if (i) Sa[i] = Sa[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]); }
    return { X, Y, S: Sa, n, len: Sa[n - 1] || 0 };
  }
  function pathAtX(P, x) { let lo = 0, hi = P.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.X[m] <= x) lo = m; else hi = m; } const u = Math.max(0, Math.min(1, (x - P.X[lo]) / ((P.X[hi] - P.X[lo]) || 1))); return { y: P.Y[lo] + (P.Y[hi] - P.Y[lo]) * u, i: lo, s: P.S[lo] + (P.S[hi] - P.S[lo]) * u }; }
  function tickShow() {
    const S = show, res = S.res; S.tick++;
    if (S.world !== undefined && S.physT0 !== undefined) physStep(S);
    if (S.endT != null && S.tick - S.endT === 120 && S.bodies.length && !S.snapped) {
      S.snapped = true; debrisSnap = S.bodies.map(b => { const s = bodyState(b); return [s.x, s.y, s.a]; });
    }
    if (S.phase === 'lever') {   // Uncle Beaver grabs the lever and pulls it (ready -> grab -> pull)
      if (S.leverK === 0) sound('lever');
      S.leverK = Math.min(1, S.leverK + 1 / 30); stage.pull(S.leverK);
      if (S.leverK >= 1) { if (S.ri > 0) { phasePre(S); return; } if (!S.revealed) sound('reveal'); S.phase = S.revealed ? 'start' : 'reveal'; S.t0 = S.tick; }
      return;
    }
    if (S.phase === 'reveal') {
      const k = (S.tick - S.t0) / 24;
      if (cover) { cover.position.y = cover.userData.y0 + Math.sin(Math.min(1, k) * Math.PI / 2) * 1.6; cover.rotation.z = k * .6; cover.scale.setScalar(Math.max(.01, 1 - Math.max(0, k - .5) * 2)); }
      if (k > .3) ballMesh.visible = true;
      if (k >= 1) { if (cover) cover.visible = false; S.revealed = true; S.phase = 'start'; }
      return;
    }
    if (S.phase === 'start') { phaseStart(S); return; }
    if (S.phase === 'boat') {
      const bonk = res.outcome === 'boat', zStop = bonk ? -1.0 : 99;
      if (!S.bonkT) {
        if (!S.horn) { S.horn = true; sound('horn'); }
        duck.position.z = Math.min(zStop, duck.position.z + .11); duck.rotation.z = Math.sin(S.tick / 6) * .06; duck.position.y = WT - .08 + Math.sin(S.tick / 5) * .02;
        if (bonk && duck.position.z >= zStop) { S.bonkT = S.tick; bonkFx(res.boat.blocked); sound('bonk'); sound('quack', { delay: .12 }); moment(S, 'bonk'); }
        if (!bonk && duck.position.z > 3.6) { duck.visible = false; phasePre(S); }
        return;
      }
      if (bonkAnim(S, S.tick - S.bonkT, zStop)) return finish();
      return;
    }
    if (S.phase === 'pre') { if (--S.wait <= 0) { S.phase = 'tip'; S.t0 = S.tick; sound('release'); } return; }
    const r = R_OF(res.ball || ballName);
    if (S.phase === 'tip') {   // the cup tips the ball onto the slide top
      const k = Math.min(1, (S.tick - S.t0) / 30), p = stage.tipCup(k), px = ballMesh.position.x;
      ballMesh.position.set(p.x, p.y, 0); ballMesh.rotation.z -= Math.max(0, p.x - px) / r;
      if (k >= 1) {
        S.rp = rollPath(S); S.s = 0; S.v = V0; S.i = 0; S.prevBY = ballMesh.position.y; S.phase = 'roll'; S.cupBack = 1; stage.pose('ready', { keepLever: true });
        sfxRoll()?.start(res.ball || ballName, 'wood');
        if (!S.rolled) { S.rolled = true; moment(S, 'roll'); }
        if (S.rp.n < 2) endRoll(S);
      }
      return;
    }
    if (S.cupBack > 0) { S.cupBack = Math.max(0, S.cupBack - 1 / 40); stage.tipCup(S.cupBack); }
    if (S.phase === 'roll') { rollStep(S, r); return; }
    if (S.phase === 'goal') { goalStep(S, r); return; }
    if (S.phase === 'crack') {
      const k = S.tick - S.crackT, sh = Math.sin(k * 1.9) * .05 * (1 - k / 26);
      for (const m of piecesG.children) if (m.userData.p && m.userData.p.id === res.crack.id) m.position.x = pieceCenter(res.crack)[0] + sh;
      if (k >= 26) breakNow(S);
      return;
    }
    if (S.phase === 'wall') {
      const k = S.tick - S.wallT;
      if (k < 30) { const d = .025 * (1 - k / 30); ballMesh.position.x -= d; ballMesh.rotation.z += d / r; }
      if (k > 90) finish();
      return;
    }
    if (S.phase === 'pass') {
      if (S.tick - S.endT > 150) {
        if (S.ri < S.runs.length - 1) { S.ri++; clearDyn(S); startRun(false); return; }
        finish();
      }
      return;
    }
    if (S.phase === 'fall') { if (S.tick - S.endT > 240) finish(); }
  }
  // one roll tick: energy along the path (arc length), spin = distance / r, glued to the envelope; where the envelope
  // drops like a cliff (a ledge higher than the ball can wrap round) the ball flies with its speed and lands on the path
  function rollStep(S, r) {
    const P = S.rp, name = S.res.ball || ballName, drag = DRAG[name] || .2;
    const px = ballMesh.position.x, py = ballMesh.position.y;
    if (S.air) {
      const A = S.air; A.vy -= G_ACC * DT; const x = A.x + A.vx * DT; let y = A.y + A.vy * DT;
      const q = x >= P.X[P.n - 1] ? null : pathAtX(P, x);
      if (!q) { A.x = x; A.y = y; ballMesh.position.set(x, y, 0); S.s = P.len; S.v = Math.hypot(A.vx, A.vy); S.air = null; return endRoll(S); }
      if (y <= q.y) { sound('bounce', { ball: name, k: Math.abs(A.vy) / 6 }); y = q.y; S.s = q.s; S.i = q.i; S.v = Math.max(VMIN, Math.min(VMAX, Math.abs(A.vx) * .9)); S.air = null; }
      else { A.x = x; A.y = y; }
      ballMesh.position.set(x, y, 0); ballMesh.rotation.z -= (x - px) / r;
      splashCheck(S, x, y); S.log.push([x, y, S.v]); rollSfx(S, x, !!S.air);
      return;
    }
    while (S.i < P.n - 2 && P.S[S.i + 1] <= S.s) S.i++;
    const i = S.i, dx = P.X[i + 1] - P.X[i], dy = P.Y[i + 1] - P.Y[i], L = Math.hypot(dx, dy) || 1e-6, sin = dy / L;
    if (dx > 0 && dy / dx < -3 && S.s >= P.S[i] - 1e-9) {   // a cliff in the envelope: fly from here
      const j = Math.max(0, i - 1), ddx = P.X[i] - P.X[j], ddy = P.Y[i] - P.Y[j], l0 = Math.hypot(ddx, ddy) || 1;
      S.air = { x: P.X[i], y: P.Y[i], vx: S.v * (ddx / l0 || 1), vy: S.v * (ddy / l0) };
      return rollStep(S, r);
    }
    S.v = Math.max(VMIN, Math.min(VMAX, S.v + (-GE * sin - drag) * DT));
    S.s = Math.min(P.len, S.s + S.v * DT);
    while (S.i < P.n - 2 && P.S[S.i + 1] <= S.s) S.i++;
    const j = S.i, u = Math.max(0, Math.min(1, (S.s - P.S[j]) / ((P.S[j + 1] - P.S[j]) || 1))), x = P.X[j] + (P.X[j + 1] - P.X[j]) * u, y = P.Y[j] + (P.Y[j + 1] - P.Y[j]) * u;
    ballMesh.position.set(x, y, 0); ballMesh.rotation.z -= Math.hypot(x - px, y - py) / r;
    splashCheck(S, x, y); S.log.push([x, y, S.v]); rollSfx(S, x);
    if (S.s >= P.len - 1e-9) endRoll(S);
  }
  function splashCheck(S, x, y) { if (y < WT && S.prevBY >= WT) { sfxRoll()?.stop(); splash(x, .6, S.res.ball || ballName); } S.prevBY = y; }
  // sound only: the roll loop follows the ball's speed, the material under it and how hard that column is loaded (creak)
  function rollSfx(S, x, air = false) {
    const roll = sfxRoll(); if (!roll || !roll.on) return;
    const res = S.res;
    if (S.surfFor !== res) {
      S.surfFor = res; S.surf = {};
      for (const p of (res.pre && res.pre.stay) || []) for (const c of (p.m === 'plank' || p.m === 'rampL') ? [p.x, p.x + 1] : [p.x]) if (!S.surf[c] || S.surf[c].y < p.y) S.surf[c] = { y: p.y, m: p.m };
      for (const k of cfg.ROCKS || []) if (k && !S.surf[k.x]) S.surf[k.x] = { y: -1, m: 'rock' };
    }
    const c = Math.round(x), on = x < -.5 || x > cfg.G - .5 ? null : S.surf[c], ck = on && (res.checks || []).find(k => k.c === c);
    roll.update(S.v, on ? on.m : 'road', { air, strain: ck ? ck.load / ck.cap : 0 });
  }
  // into the goal box: on along the road, over the rim, down the hole, a small bounce, then the flag + stars pop
  function goalStep(S, r) {
    const g = stage.goal, G = S.goal, name = S.res.ball || ballName, px = ballMesh.position.x;
    if (!G.fall) {
      S.v = Math.max(VMIN, S.v - (DRAG[name] || .2) * DT); G.x += S.v * DT; sfxRoll()?.update(S.v, 'road');
      if (G.x >= g.dropX) { sfxRoll()?.stop(); G.fall = true; G.vx = Math.min(S.v, 2.2); G.vy = 0; }
    } else {
      G.vy -= G_ACC * DT; G.x += G.vx * DT; G.y += G.vy * DT; G.vx *= .97;
      const xr = g.x + g.holeR - r - .02, xl = g.x - g.holeR + r + .02;
      if (G.y < cfg.HR - .5 + r * .6) { if (G.x > xr) { G.x = xr; G.vx = -Math.abs(G.vx) * .35; } if (G.x < xl) { G.x = xl; G.vx = Math.abs(G.vx) * .35; } }
      const rest = g.restY(r);
      if (G.y <= rest) {
        G.y = rest;
        if (G.vy < -1.4) { sound('bounce', { ball: name, k: -G.vy / 6 }); G.vy = -G.vy * .28; G.bounces = (G.bounces || 0) + 1; }
        else { G.vy = 0; G.vx *= .8; if (!G.inT) G.inT = S.tick; }
      }
    }
    ballMesh.position.set(G.x, G.y, 0); ballMesh.rotation.z -= (G.x - px) / r;
    if (G.inT && S.tick - G.inT === 4) { S.phase = 'pass'; S.endT = S.tick; if (S.ri < S.runs.length - 1) sound('plop'); else { sound('goal'); sound('flag'); } stage.goalPop(true); stage.pose('cheer'); confetti(); moment(S, 'pass'); }
  }
  function endRoll(S) {
    const res = S.res; S.endT = S.tick;
    if (res.outcome === 'pass') { S.phase = 'goal'; S.goal = { x: ballMesh.position.x, y: ballMesh.position.y }; S.endT = null; return; }
    if (res.outcome === 'wall') { sfxRoll()?.stop(); sound('bank-stop'); S.phase = 'wall'; S.wallT = S.tick; moment(S, 'wall'); return; }
    if (res.outcome === 'hole') { sfxRoll()?.stop(); S.phase = 'fall'; ballToPhysics(S, Math.max(VMIN, S.v) * .9, S.air ? S.air.vy : -.2); moment(S, 'hole'); return; }
    if (res.outcome === 'break') { S.phase = 'crack'; S.crackT = S.tick; S.crackM = crackMesh(res.crack); fxG.add(S.crackM); sfxRoll()?.stop(); sound('crack-warn'); moment(S, 'crack'); return; }
    S.phase = 'fall';
  }
  function ballToPhysics(S, vx, vy) {
    const name = S.res.ball || ballName, r = R_OF(name), p = ballMesh.position.clone(), rot = ballMesh.rotation.z;
    fxG.remove(ballMesh);
    const m = makeBall(name); m.rotation.z = rot;
    const b = addDyn(S, [{ x: p.x, y: p.y, sh: { kind: 'ball', r, hy: r, bounce: name === 'beach' ? .55 : .2 }, dens: BDENS[name], mesh: m, area: Math.PI * r * r, h: r }], { vx, vy, ball: true });
    ballMesh = m; S.ballBody = b; m.position.set(0, 0, 0);
  }
  function breakNow(S) {
    const res = S.res, p = res.crack;
    fxG.remove(S.crackM); removeStatic(S, p.id); sound('snap', { m: p.m });
    renderBuild(res.after.stay, true);   // the weld splits: what stays re-welds without the cracked piece (held parts hang on)
    dropGroups(S, res.after.fall);
    const [x, y] = pieceCenter(p), hw = two(p.m) ? .5 : .25, rope = p.m === 'rope', hh = rope ? .14 : .47;
    const half = new RoundedBoxGeometry(hw * 2 - .02, hh * 2, .94, 3, rope ? .08 : .1);
    for (const s of [-1, 1]) {
      const me = new THREE.Mesh(half, M[p.m]); me.castShadow = true;
      addDyn(S, [{ x: x + s * hw, y: rope ? y + .36 : y, sh: { kind: 'box', hx: hw - .02, hy: hh }, dens: DENS[p.m], mesh: me, area: hw * 2 * hh * 2 }], { vx: s * .8, vy: -.5, w: s * 2.2 });
    }
    if (p.m === 'stone') for (let i = 0; i < 3; i++) addDyn(S, [{ x: x + (i - 1) * .22, y: y + .3, sh: { kind: 'ball', r: .12, hy: .12, bounce: .2 }, dens: 2.4, mesh: kit('Stone_Chunks_Small', { h: .25 }), area: .05, h: .12 }], { vx: (i - 1) * 1.5, vy: 2 });
    if (p.m === 'straw') bits(x, y, 0xF2C95A, 12); else if (p.m !== 'stone') bits(x, y, p.m === 'rope' ? 0xC9A26B : 0xB57A4E, 6);
    ballToPhysics(S, Math.max(.8, S.v * .5), -.5);
    S.phase = 'fall'; S.endT = S.tick;
  }
  // the bonk, readable for a 4-year-old (Task 5): the blocking pieces turn see-through red and pulse hard, a red "!" pops over
  // the duck, the duck squashes on the hit and hops twice in surprise, then bobs back. Returns true when the moment is over.
  let bonkMeshes = [], bonkBadge = null;
  function bonkFx(ids) {
    bonkMeshes = [];
    for (const m of piecesG.children) if (m.userData.p && ids.includes(m.userData.p.id)) {
      m.material = m.material.clone(); m.material.emissive = new THREE.Color(0xE5484D); m.material.emissiveIntensity = .9;
      m.material.transparent = true; m.material.opacity = .42; m.material.depthWrite = false; m.renderOrder = 6; m.castShadow = false;
      bonkMeshes.push(m);
    }
    if (duck) {
      for (let i = 0; i < 12; i++) sparkleAt(duck.position.x, duck.position.y + .7, -.2, i);
      bonkBadge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, depthTest: false, transparent: true })); bonkBadge.renderOrder = 12;
      bonkBadge.position.set(duck.position.x, WT + 1.35, .7); bonkBadge.scale.setScalar(.01); fxG.add(bonkBadge);
    }
  }
  function bonkAnim(S, k, zStop) {
    const hop = k < 56 ? Math.abs(Math.sin(k / 28 * Math.PI * 2)) * .55 * (k < 28 ? 1 : .6) : 0;   // two hops
    const squash = k < 8 ? Math.sin(k / 8 * Math.PI) : (hop < .04 && k > 10 && k < 60 ? .5 : 0);
    duck.position.y = WT - .08 + hop; duck.position.z = zStop - Math.sin(Math.min(1, k / 12) * Math.PI) * .35;
    duck.scale.set(1.25 * (1 + .28 * squash), 1.25 * (1 - .3 * squash), 1.25 * (1 + .18 * squash));
    duck.rotation.x = -Math.sin(k / 3) * .3 * Math.max(0, 1 - k / 40); duck.rotation.z = Math.sin(k / 4) * .18 * Math.max(0, 1 - k / 70);
    const pulse = .5 + .5 * Math.sin(k / 3.2);
    for (const m of bonkMeshes) { m.material.emissiveIntensity = .5 + 1.1 * pulse; m.material.opacity = .3 + .3 * pulse; }
    if (bonkBadge) { const a = Math.min(1, k / 8); bonkBadge.scale.setScalar(.75 * a * (1 + .12 * Math.sin(k / 2.5))); bonkBadge.position.y = WT + 1.25 + hop; }
    if (k > 110) { duck.scale.setScalar(1.25); bonkMeshes = []; return true; }
    return false;
  }
  // onMoment(kind) for the page's lines, at the moment itself: 'roll' (the ball first leaves the chute), 'bonk', 'crack', 'wall', 'hole', 'pass'
  function moment(S, kind) { try { if (S.onMoment) S.onMoment(kind); } catch (e) { console.error(e); } }
  function finish() {
    const S = show; if (!S || S.finished) return; S.finished = true; S.phase = 'done';
    sfxRoll()?.stop(); opts.sound?.state?.('build');
    const info = { outcome: S.res.outcome, ball: S.res.ball, run: S.ri };
    try { if (S.onDone) S.onDone(info); } finally { S.resolve(info); }
  }
  function clearDyn(S) { for (const b of S.bodies) fxG.remove(b.g); S.bodies = []; if (S.world) { S.world.free(); } S.world = undefined; S.physT0 = undefined; S.snapped = false; }
  function clearShow() {
    sfxRoll()?.stop();
    if (show) { if (show.world) show.world.free(); if (!show.finished) { show.finished = true; show.resolve({ outcome: 'cancelled' }); } }
    show = null;
    for (const f of fx) fxG.remove(f.m); fx.length = 0;
    fxG.clear(); ballMesh = null; bonkBadge = null; bonkMeshes = []; buildChute();
    resetDuck(); stage.pose('ready'); stage.goalPop(false);
  }
  // the duck alone: sails under the bridge, or bonks (blocked) -- for the page's own use (the lever plays it inside play())
  function showBoat(blocked) {
    return readyOrTimeout().then(() => new Promise((resolve) => {
      if (!duck) return resolve({ outcome: 'noLane' });
      clearShow(); endWeldFx();
      const ids = blocked ? (Array.isArray(blocked) ? blocked : pieces.filter(p => cellsOf(p).some(([x, y]) => cfg.CH.includes(x) && y < cfg.CLEAR)).map(p => p.id)) : [];
      show = { runs: [{ outcome: ids.length ? 'boat' : 'pass', boat: { blocked: ids }, path: [], pre: { stay: pieces, fall: [] } }], ri: 0, tick: 0, bodies: [], resolve, leverK: 1, boatOnly: true };
      show.res = show.runs[0]; show.phase = 'boat';
    }));
  }

  // ---------------------------------------------------------------- loop (everything advances on the fixed 1/60 tick)
  let idleT = 0, acc = 0, last = performance.now(), raf = 0;
  function tick() {
    idleT += DT;
    opts.onTick?.(DT);
    if (show && !show.finished) {
      try { if (show.boatOnly) tickBoatOnly(); else tickShow(); }
      catch (error) { console.error('bridge show failed', error); if (show.boatOnly) { show.finished = true; show.resolve({ outcome: 'boat' }); } else finish(); }
    }
    else if (show && show.world && show.physT0 !== undefined) { show.tick++; physStep(show); }   // debris keeps floating after the end
    if (weldFx) tickWeldFx();
    tickFx(); tickFlash(); stage.tick(DT);
    if (sheen) sheen.material.opacity = .24 + .08 * Math.sin(idleT * 1.7);
    if (duck && duck.visible && !(show && !show.finished)) { duck.position.y = WT - .08 + Math.sin(idleT * 2) * .025; duck.rotation.z = Math.sin(idleT * 1.4) * .05; }
    for (const m of piecesG.children) if (m.userData.loose) { const [x, y] = pieceCenter(m.userData.p); m.position.y = y + Math.sin(idleT * 3.8 + x) * .05; m.rotation.z = Math.sin(idleT * 3 + x) * .06; }
    for (const m of piecesG.children) if (m.userData.badge) m.scale.setScalar(.5 + .05 * Math.sin(idleT * 6));
    if (sketchG) { sketchG.userData.t += DT; sketchG.children.forEach(c => { if (c.material.opacity !== undefined && c.isMesh) c.material.opacity = .26 + .14 * (.5 + .5 * Math.sin(sketchG.userData.t * 3)); }); }
    if (snail) tickCritter();
  }
  function tickBoatOnly() {
    const S = show; S.tick++;
    const bonk = S.res.outcome === 'boat', zStop = bonk ? -1.0 : 99;
    if (!S.bonkT) {
      if (!S.horn) { S.horn = true; sound('horn'); }
      duck.position.z = Math.min(zStop, duck.position.z + .11); duck.rotation.z = Math.sin(S.tick / 6) * .06;
      if (bonk && duck.position.z >= zStop) { S.bonkT = S.tick; bonkFx(S.res.boat.blocked); sound('bonk'); sound('quack', { delay: .12 }); }
      if (!bonk && duck.position.z > 3.6) { duck.visible = false; S.finished = true; S.resolve({ outcome: 'pass' }); resetDuck(); }
      return;
    }
    if (bonkAnim(S, S.tick - S.bonkT, zStop)) { S.finished = true; S.resolve({ outcome: 'boat' }); }
  }
  function loop(now) {
    if (disposed) return;
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!paused) { acc += dt; while (acc >= DT) { tick(); acc -= DT; } } else acc = 0;
    beaverRect();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- public API
  function setPieces(list, o = {}) {
    if (show) clearShow();
    const wasWelded = weldedNow;
    pieces = (list || []).map(p => ({ ...p })); weldedNow = !!o.welded; looseIds = (o.loose || []).slice();
    renderBuild(pieces, weldedNow);
    if (weldedNow && !wasWelded && o.animate !== false) startWeldFx(pieces); else if (!weldedNow) endWeldFx();
  }
  function setBall(name) { if (!tuning().ball[name]) return; ballName = name; if (!show) { fxG.remove(ballMesh); buildChute(); frame(); } }
  function hideChuteBall(on) { covered = !!on; if (!show) applyCover(); }
  function setCfg(c, o = {}) {
    if (show) clearShow();
    cfg = c; if ('secret' in o) secret = o.secret; if (o.band) band = o.band; if (o.ball) ballName = o.ball;
    pieces = []; looseIds = []; weldedNow = false; flash([]); sketch(null); endWeldFx();
    buildBanks(); renderBuild(pieces, false); frame();
  }
  // runway check for tests: dressing / props whose box enters the ball's lane (the slide foot to the gap edge, and the
  // right-bank road from the gap edge to the goal box); the launcher itself (trough, cup) is not a blocker
  function runwayBlockers() {
    const out = [], r = 1, lanes = [
      new THREE.Box3(new THREE.Vector3(stage.footX - .5, cfg.HL - .45, -r - .05), new THREE.Vector3(-.5, cfg.HL - .5 + 2 * r + .2, r + .05)),
      new THREE.Box3(new THREE.Vector3(cfg.G - .5, cfg.HR - .45, -r - .05), new THREE.Vector3(stage.goal.x0, cfg.HR - .5 + 2 * r + .2, r + .05)),
    ];
    world.updateMatrixWorld(true);
    for (const lane of lanes) {
      for (const o of [...bankG.children, ...chuteG.children]) {
        if (o === water || o === sheen || o === snail || !o.visible) continue;   // (the hidden "?" crate lifts away at the lever)
        const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) continue;
        const standsOnBank = o.userData.kit || b.min.y >= Math.min(cfg.HL, cfg.HR) - .52;   // bank cubes and grass slabs are the ground itself
        if (standsOnBank && b.intersectsBox(lane) && o !== cover) out.push(o.userData.kit || 'mesh@' + b.min.x.toFixed(1));
      }
      out.push(...stage.blockers(lane));
    }
    return out;
  }
  function setBeaverPose(name) { stage.pose(name); }

  const api = {
    ready: null, get rapierOk() { return rapierOk; }, get busy() { return !!(show && !show.finished); }, get cfg() { return cfg; },
    flashCount: () => flashes.length,   // test hook: overlay cells now on screen
    setPieces, cellAt, play, showBoat, flash, sketch, setBall, hideChuteBall, setSafeRect, setCfg,
    worldToScreen, pointAtScreen, beaverSpot, beaverRect, setBeaverFace, setBeaverPose, launcherRect, ballRect, gapRect, stage, cellPx: () => cellPx(), snailHit, snailPoint, snailFound, critterId: () => (snail ? snail.userData.critter : null),
    critterWorld: () => (snail ? { x: snail.position.x, y: snail.position.y, z: snail.position.z } : null), critterPad: () => (snail && snail.userData.live && snail.userData.live.kind === 'frog' ? snail.userData.live.base : null),
    pause(on) { paused = !!on; }, step(n = 1) { for (let i = 0; i < n; i++) tick(); }, render() { beaverRect(); renderer.render(scene, camera); },
    debris() { return { at2s: debrisSnap, now: show ? show.bodies.map(b => { const s = bodyState(b); return [s.x, s.y, s.a]; }) : [] }; },
    phase: () => (show ? show.phase : null), fitted: () => fitted, runwayBlockers, rollLog: () => (show ? show.log : []),
    ballPos: () => (ballMesh ? { x: ballMesh.position.x, y: ballMesh.position.y, visible: ballMesh.visible } : null),
    dispose() { disposed = true; cancelAnimationFrame(raf); removeEventListener('resize', frame); clearShow(); renderer.dispose(); envTex.dispose(); pmrem.dispose(); },
  };
  if (band === 'c') Object.assign(api, {
    attach: layer => world.add(layer),
    moveBall(x, y) {
      ballMesh.rotation.z -= (x - ballMesh.position.x) / R_OF(ballName);
      ballMesh.position.set(x, y, 0);
      ballMesh.visible = true;
    },
    resetTruss() { stage.pose('ready'); stage.tipCup(0); stage.goalPop(false); placeIdleBall(); if (duck) { resetDuck(); duck.visible = true; } },
    ballRadius: () => R_OF(ballName),
    moveTrussBoat(progress, blocked = false) {
      if (!duck) return;
      duck.visible = progress < 1 || blocked;
      duck.position.z = -5.5 + (blocked ? 4.5 : 9.1) * progress;
      duck.rotation.z = Math.sin(progress * (blocked ? 32 : 16)) * .07;
      if (blocked && progress === 1) { sound('bonk'); sound('quack', { delay: .12 }); }
    },
    splashBall(x) { sfxRoll()?.stop(); splash(x, .6, ballName); ballMesh.visible = false; },
    celebrate() { sound('goal'); sound('flag'); stage.goalPop(true); stage.pose('cheer'); confetti(); },
  });
  buildBanks(); renderBuild(pieces, false); frame();
  addEventListener('resize', frame);
  api.ready = Promise.all([loadKK(), stage.ready, opts.noPhysics ? Promise.resolve(null) : loadRapier(opts.rapierUrl)]).then(([, , R]) => {
    if (disposed) return api;
    RAPIER = R; rapierOk = !!R;
    buildBanks(); renderBuild(pieces, weldedNow); frame();
    return api;
  });
  raf = requestAnimationFrame(loop);
  return api;
}
