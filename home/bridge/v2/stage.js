// Shared 3D stage for the bridge game (bridge/v2/scene.js) and the truss mode (truss-lab/scene.js), v3 polish (2026-12-04).
// Everything around the build that both modes share: the paper valley plate (soft focus, slight parallax), the OPEN
// launcher (an open cup on a little tower that tips the ball onto a yellow waterslide, which runs into a flat wooden track
// along the left bank all the way to the gap edge: no cover, no gate, nothing on the track), Uncle Beaver standing at his
// lever on a small platform behind the track (billboard poses ready / grab / pull / cheer, the 3D lever handle turns with
// the pose), the goal box on the right bank (its hole flush with the road, the ball drops in, a spring flag pops up and
// three stars burst out), and KayKit dressing (far pines and a bluff, cube trees, bushes, reeds, pebbles, fence, lily pads).
// No game rules here. Units: one build cell = 1; +z faces the camera; the bank fronts are at z = .5.
//
// const st = createStage({ envTex })      st.group goes into the scene; st.ready resolves when KayKit + art are in
//   st.layout(L)    build for a stage layout, L = { xL, yL, xR, yR, r, bed, water, x0, x1, lane:[cols], rocks:[cols] }
//                   xL / yL: left bank edge x and top y (bridge: -.5, HL-.5; truss: 0, 0); xR / yR: right bank edge and
//                   top; r: ball radius; bed: sand top y; water: creek top y; x0 / x1: outer ends of the banks (dressing);
//                   lane / rocks: gap columns kept free of lily pads (boat lane, creek rocks).
//   st.setBallR(r)  resize the cup (radius max(.3, r + .06), straight walls .5 r deep, the ball sits half out on top),
//                   the trough (half width max(.4, r + .12): the slide and the track always fit the ball, from the beach
//                   ball r 1 to the marble r .25) and the goal hole (r + .14) for another ball
//   st.slideY(x, r) ball-centre height on the launcher at x (curved slide, then the flat track at yL + r); x <= xL
//   st.slidePath(r, dx) -> [{x, y}]  ball-centre samples from the cup lip (releaseX) down to the slide foot (footX)
//   st.cupSeat()    -> {x, y}  where the ball waits in the upright cup;  st.tipCup(k) -> {x, y}  tips the cup (0 upright,
//                   1 poured) and returns the ball centre for that moment (it leaves the cup and lands on the slide top)
//   st.pose(name, {keepLever})  'ready' | 'grab' | 'pull' | 'cheer': Beaver's billboard + the lever handle angle for that
//                   pose (keepLever: the handle stays pulled, e.g. Beaver lets go while the ball rolls)
//   st.pull(k)      0..1 lever pull: ready -> grab -> pull, the handle turning smoothly in between
//   st.talk(on)     a small bob while Beaver speaks;  st.setBeaverScale(k) (k 1 = full size, used to fit the safe rect)
//   st.beaver       the Sprite;  st.beaverBox() -> {x0, x1, y0, y1, z} visible body in world units (for the bubble)
//   st.goal         { x (hole centre), y (road top), holeR, x0, x1 (box), dropX (where the ball tips in), restY(r) }
//   st.goalPop(on)  true: the spring flag pops up and three stars + sparkles burst from the hole; false: reset
//   st.tick(dt)     fixed-step animation (flag spring, stars, bob); deterministic, call once per fixed tick
//   st.backdrop(camera, sun)  sun = {x, y, r} in NDC (the scene puts it inside the HUD-free rect); re-place the plate so it covers the camera view (call after every camera fit); its horizontal
//                   offset follows the view centre by a fraction (parallax), never uncovering an edge
//   st.bounds()     framing hints: { cupX0, footX, releaseX, beaverX0, beaverX1, beaverTop, ballTop, goalX1, flagTop, goalX }
//   st.blockers(lane: THREE.Box3) -> [names]   dressing / station props intersecting a box (runway check)
//   st.launcherBox() -> {x0, x1, y0, y1}  cup + slide + track (world), for keeping cards off it;  st.dispose()
// Fixed numbers: TRACK 1.9 (flat track length to the gap edge), SLIDE_RUN 1.7, SLIDE_H 1.3, BEAVER_H 1.75; Beaver's station
// stands at z -3.4 (grass between the track's back rail and his platform). The plate's meadow line (image row .74) is
// pinned to the far bank's back edge, so the painted ridges show above the banks.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LOOK6, cloudTexture, sunTexture, plateTexture, LAUNCH_WOOD, lush } from './look6.js';

const ART = new URL('../../art/bridge-v3/', import.meta.url).href;
const KK3 = ART + 'kaykit/';
const SCENE_ART = new URL('../../art/scene-v5/', import.meta.url).href;
const loader = new THREE.TextureLoader();
const feltTextures = new Map();
export function feltTexture(name) {
  if (!feltTextures.has(name)) {
    const map = loader.load(SCENE_ART + 'tex/' + name + '.webp', undefined, undefined,
      () => console.warn('[stage] felt texture not loaded:', name));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = name === 'grass-side' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    map.anisotropy = 4;
    feltTextures.set(name, map);
  }
  return feltTextures.get(name);
}
export const STAGE = { TRACK: 1.9, SLIDE_RUN: 1.7, SLIDE_H: 1.3, BEAVER_H: 1.75, TROUGH: 1.12, PLAT_H: .18 };
export const POSES = ['ready', 'grab', 'pull', 'cheer'];
// v4 (owner: "he doesn't pull the lever right"): + turns the knob toward Beaver (he stands left of the lever). Ready leans
// away; grab and pull swing the knob a little either side of his clenched paws, so it stays in his hands while he pulls.
// The angles are set by fitLever from where the lever stands: grab/pull swing the knob a little either side of the paws.
const LEVER_A = { ready: -.55, grab: -.17, pull: .17, cheer: .17 };
// measured on the 512 px pose art: feet centre (0..1 across) per pose, and the paws over the feet (in sprite heights).
// The paws sit at the same spot over the feet in grab and pull (only his body leans back), so the feet stay planted.
const FOOT = { ready: .543, grab: .552, pull: .61, cheer: .473 }, PAW = { dx: .098, up: .375 };

// ---------------------------------------------------------------- loaders (once per page)
const KK = ['Tree_4_A_Color1', 'Tree_4_B_Color1', 'Tree_4_C_Color1', 'Tree_2_A_Color1', 'Tree_2_D_Color1', 'Rock_1_J_Color1', 'Rock_1_K_Color1',
  'Bush_3_A_Color1', 'Bush_1_B_Color1', 'Bush_4_D_Color1', 'Grass_1_C_Color1', 'Grass_2_C_Color1', 'Rock_3_E_Color1', 'Rock_3_G_Color1',
  'railing_straight_single_green', 'lever_floor_base_yellow', 'blueprint_stacked', 'rope_bundle_A', 'mallet', 'bucket_metal', 'lantern', 'Wood_Log_Stack'];
const kk = {}; let kkP = null;
function loadKK() {
  if (!kkP) {
    const gltfLoader = new GLTFLoader();
    kkP = Promise.all(KK.map(n => gltfLoader.loadAsync(KK3 + n + '.gltf')
      .then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.geometry.userData.shared = true; for (const m of [].concat(o.material)) m.userData.shared = true; } }); kk[n] = g.scene; })
      .catch(e => console.warn('[stage] kaykit', n, e && e.message))));
  }
  return kkP;
}
function kit(name, { h, w, x = 0, y = 0, z = 0, ry = 0, rz = 0, tint } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, ry, rz); g.userData.kit = name;
  const src = kk[name]; if (!src) return g;
  const o = src.clone(true), b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
  const s = h ? h / sz.y : w / Math.max(sz.x, sz.z); o.scale.setScalar(s);
  o.position.set(-(b.min.x + b.max.x) / 2 * s, -b.min.y * s, -(b.min.z + b.max.z) / 2 * s); g.add(o);
  if (tint) o.traverse(m => {
    if (!m.isMesh) return;
    m.material = m.material.clone();
    m.material.userData = {};
    m.material.color.lerp(new THREE.Color(tint.c), tint.k);
    m.castShadow = false;
  });
  return g;
}
// The models use a color atlas for both leaves and trunks. Give the fiber relief
// its own UVs so that it spans each surface without disturbing those colors.
function dressInFelt() {
  const fiber = art.cloudFiber;
  if (!fiber) return;
  fiber.channel = 1;
  fiber.colorSpace = THREE.NoColorSpace;
  fiber.wrapS = fiber.wrapT = THREE.RepeatWrapping;
  for (const [name, model] of Object.entries(kk)) {
    if (!/^(Tree|Bush|Grass)_/.test(name)) continue;
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      const { position, normal } = mesh.geometry.attributes;
      const uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) {
        const nx = Math.abs(normal.getX(i));
        const ny = Math.abs(normal.getY(i));
        const nz = Math.abs(normal.getZ(i));
        uv[2 * i] = ny > nx && ny > nz ? position.getX(i) : (nx > nz ? position.getZ(i) : position.getX(i));
        uv[2 * i + 1] = ny > nx && ny > nz ? position.getZ(i) : position.getY(i);
      }
      mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
      mesh.material = mesh.material.clone();
      mesh.material.roughness = 1;
      mesh.material.bumpMap = fiber;
      mesh.material.bumpScale = .045;
      mesh.material.needsUpdate = true;
    });
  }
}

function cloudCutout(image) {
  return canvasTex((g, n) => {
    const puffs = [[.25,.58,.14,.13], [.39,.49,.18,.19], [.56,.46,.20,.24], [.71,.57,.17,.15], [.82,.60,.12,.11]];
    const silhouette = new Path2D();
    for (const [x, y, rx, ry] of puffs) {
      silhouette.moveTo((x + rx) * n, y * n);
      silhouette.ellipse(x * n, y * n, rx * n, ry * n, 0, 0, Math.PI * 2);
    }
    g.shadowColor = 'rgba(42,76,104,.38)';
    g.shadowBlur = n * .025;
    g.shadowOffsetY = n * .026;
    g.fillStyle = '#fdf3e3';
    g.fill(silhouette);
    g.shadowColor = 'transparent';
    g.clip(silhouette);
    g.drawImage(image, 0, 0, n, n);
    const shade = g.createLinearGradient(0, n * .32, 0, n * .74);
    shade.addColorStop(0, 'rgba(255,253,246,.10)');
    shade.addColorStop(1, 'rgba(127,101,72,.23)');
    g.fillStyle = shade;
    g.fillRect(0, 0, n, n);
  }, 256);
}

let feltDressingReady = false;
let artP = null; const art = { poses: {}, plate: null, plateAspect: 2.5 };
function loadArt() {
  if (!artP) {
    const tl = new THREE.TextureLoader();
    const pose = (n) => tl.loadAsync(ART + 'beaver-' + n + '.webp').then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; art.poses[n] = t; })
      .catch(e => console.warn('[stage] pose', n, e && e.message));
    const plate = LOOK6 ? Promise.resolve().then(() => { const p = plateTexture(); art.plate = p.tex; art.plateAspect = p.aspect; }) : tl.loadAsync(SCENE_ART + 'bg-paper.webp').then(t => {
      t.colorSpace = THREE.SRGBColorSpace;
      art.plate = t;
      art.plateAspect = t.image.width / t.image.height;
    }).catch(() => console.warn('[stage] background plate not loaded'));
    const cloud = tl.loadAsync(SCENE_ART + 'tex/cloud.webp').then(t => {
      art.cloudFiber = t;
      art.cloud = cloudCutout(t.image);
    }).catch(() => console.warn('[stage] cloud felt not loaded'));
    art.sun = canvasTex((g, n) => {   // a clay sun like the plate's: soft yellow disc + rounded rays
      g.clearRect(0, 0, n, n); g.translate(n / 2, n / 2); g.lineCap = 'round';
      for (let i = 0; i < 10; i++) { g.save(); g.rotate(i / 10 * Math.PI * 2); g.strokeStyle = '#FFD02E'; g.lineWidth = n * .07; g.beginPath(); g.moveTo(n * .3, 0); g.lineTo(n * .43, 0); g.stroke(); g.restore(); }
      const rg = g.createRadialGradient(-n * .06, -n * .06, n * .02, 0, 0, n * .24); rg.addColorStop(0, '#FFF3A6'); rg.addColorStop(.6, '#FFD93A'); rg.addColorStop(1, '#F7B91C');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, n * .23, 0, 7); g.fill();
    }, 256);
    art.sun.wrapS = art.sun.wrapT = THREE.ClampToEdgeWrapping;
    if (LOOK6) { art.sun = sunTexture(); art.clouds6 = [cloudTexture(5), cloudTexture(17), cloudTexture(29)]; }
    artP = Promise.all([...POSES.map(pose), pose('ready-shut'), plate, cloud]);
  }
  return artP;
}

// ---------------------------------------------------------------- small helpers
function canvasTex(draw, n = 64) {
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const MATS = new Map();   // one set per envTex (the steel picks up its own scene's environment)
function mats(envTex) {
  const key = envTex || 'none'; if (MATS.has(key)) return MATS.get(key);
  const wood = canvasTex((g, n) => { g.fillStyle = '#C98A4A'; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 8) { g.fillStyle = 'rgba(110,60,20,.28)'; g.fillRect(0, y + 3, n, 2); g.fillStyle = 'rgba(255,220,160,.18)'; g.fillRect(0, y + 6, n, 1); } });
  const plank = canvasTex((g, n) => { g.fillStyle = '#E2AE72'; g.fillRect(0, 0, n, n); for (let x = 0; x < n; x += 16) { g.fillStyle = 'rgba(110,60,20,.4)'; g.fillRect(x, 0, 2, n); } for (let y = 0; y < n; y += 6) { g.fillStyle = 'rgba(120,70,25,.12)'; g.fillRect(0, y, n, 1); } });
  plank.repeat.set(2, 1);
  const MAT = {
    soil: new THREE.MeshStandardMaterial({ map: feltTexture('dirt'), roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ map: feltTexture('grass-top'), roughness: 1 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xFFC531, roughness: .45, side: THREE.DoubleSide }),
    yellowDk: new THREE.MeshStandardMaterial({ color: 0xE9A21A, roughness: .5 }),
    wood: new THREE.MeshStandardMaterial({ map: wood, roughness: .82 }),
    track: new THREE.MeshStandardMaterial({ map: plank, roughness: .8, side: THREE.DoubleSide }),
    rail: new THREE.MeshStandardMaterial({ map: wood, color: 0xB98257, roughness: .8, side: THREE.DoubleSide }),
    teal: new THREE.MeshStandardMaterial({ color: 0x2FB39E, roughness: .55 }),
    tealLt: new THREE.MeshStandardMaterial({ color: 0x5ED0BC, roughness: .5 }),
    hole: new THREE.MeshBasicMaterial({ color: 0x123B36 }),
    star: new THREE.MeshStandardMaterial({ color: 0xFFC94D, roughness: .35, emissive: 0xB87A00, emissiveIntensity: .35 }),
    starEdge: new THREE.MeshStandardMaterial({ color: 0xE08A1E, roughness: .4 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xC9CED6, roughness: .3, metalness: .7, envMap: envTex || null }),
    pennant: new THREE.MeshStandardMaterial({ color: 0xFFC531, roughness: .5, side: THREE.DoubleSide }),
    pole: new THREE.MeshStandardMaterial({ color: 0xB7793F, roughness: .7 }),
    lily: new THREE.MeshStandardMaterial({ color: 0x5FB24E, roughness: .7 }),
    lilyDk: new THREE.MeshStandardMaterial({ color: 0x3F8F3A, roughness: .8 }),
    spark: new THREE.MeshBasicMaterial({ color: 0xFFE27A, transparent: true }),
  };
  if (LOOK6) {   // one wood family for the whole launcher
    const slideWood = canvasTex((g, n) => { g.fillStyle = '#D8A266'; g.fillRect(0, 0, n, n); for (let x = 0; x < n; x += 16) { g.fillStyle = 'rgba(120,66,24,.32)'; g.fillRect(x, 0, 2, n); } for (let y = 0; y < n; y += 7) { g.fillStyle = 'rgba(255,230,180,.14)'; g.fillRect(0, y, n, 1); } });
    MAT.yellow = new THREE.MeshStandardMaterial({ map: slideWood, roughness: .78, side: THREE.DoubleSide });
    MAT.yellowDk = new THREE.MeshStandardMaterial({ color: LAUNCH_WOOD.dark, roughness: .8 });
  }
  for (const m of Object.values(MAT)) m.userData.shared = true;
  MATS.set(key, MAT); return MAT;
}
const boxGeo = new Map();
function rbox(w, h, d, m, r = .08) {
  const k = [w, h, d, r].map(v => v.toFixed(3)).join(); if (!boxGeo.has(k)) boxGeo.set(k, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)));
  boxGeo.get(k).userData.shared = true;
  const me = new THREE.Mesh(boxGeo.get(k), m); me.castShadow = me.receiveShadow = true; return me;
}
// free what a group owns (not the shared box geometries, stage materials or KayKit sources)
function freeGroup(g) {
  g.traverse(o => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) if (m && !m.userData.shared) { if (m.userData.tex) m.userData.tex.dispose(); m.dispose(); }
  });
  g.clear();
}
function starGeo(R = .32, ri = .14, depth = .12) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ri : R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: .04, bevelSize: .035, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g;
}
// trough: a profile outline (z, d) swept along a curve in the xy-plane; d is the offset along the curve's normal (d = 0 is
// the floor the ball rolls on). Each outline edge is its own strip, so the corners stay crisp and the length stays smooth.
function sweep(samples, outline, cap = [false, false]) {
  const pos = [], idx = [], uv = [];
  const at = (s, z, d) => [s.x + s.nx * d, s.y + s.ny * d, z];
  for (let e = 0; e < outline.length; e++) {
    const a = outline[e], b = outline[(e + 1) % outline.length], base = pos.length / 3;
    for (const s of samples) { pos.push(...at(s, a[0], a[1]), ...at(s, b[0], b[1])); uv.push(s.x, a[0] + a[1], s.x, b[0] + b[1]); }
    for (let i = 0; i < samples.length - 1; i++) { const p = base + i * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  for (const [k, on] of [[0, cap[0]], [samples.length - 1, cap[1]]]) if (on) {
    const shape = new THREE.Shape(outline.map(([z, d]) => new THREE.Vector2(z, d))), tri = THREE.ShapeUtils.triangulateShape(shape.getPoints(), []);
    const base = pos.length / 3; for (const [z, d] of outline) { pos.push(...at(samples[k], z, d)); uv.push(z, d); }
    for (const t of tri) idx.push(base + t[0], base + t[1], base + t[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- the stage
export function createStage(opts = {}) {
  const M = mats(opts.envTex);
  const group = new THREE.Group(); group.name = 'stage';
  const plateG = new THREE.Group(), launchG = new THREE.Group(), cupG = new THREE.Group(), stationG = new THREE.Group(), goalG = new THREE.Group(), dressG = new THREE.Group();
  group.add(plateG, launchG, cupG, stationG, goalG, dressG);
  let L = { xL: -.5, yL: 1.5, xR: 3.5, yR: 1.5, r: .5, bed: -.5, water: .55, x0: -12.5, x1: 15.5, lane: [], rocks: [] };
  let r = .5, plate = null, beaver = null, leverHandle = null, poseNow = 'ready', talkOn = false, bScale = 1, t = 0;
  let cup = null, flagG = null, spring = null, stars = [], sparks = [], popT = -1, cupK = 0;

  // ---- launcher geometry (pure functions of the layout)
  const footX = () => L.xL - STAGE.TRACK, topX = () => footX() - STAGE.SLIDE_RUN, yS = () => L.yL + STAGE.SLIDE_H;
  const A0 = -1.6;   // normalised slope at the top of the slide (h(u) = 1 + a u + b u^2 + c u^3, h(1) = 0, h'(1) = 0)
  const hc = { a: A0, b: -3 - 2 * A0, c: 2 + A0 };
  function floorY(x) {   // slide / track floor height at x
    if (x >= footX()) return L.yL;
    const u = Math.max(0, (x - topX()) / STAGE.SLIDE_RUN);
    return L.yL + STAGE.SLIDE_H * (1 + hc.a * u + hc.b * u * u + hc.c * u * u * u);
  }
  function floorSlope(x) {
    if (x >= footX()) return 0;
    const u = Math.max(0, (x - topX()) / STAGE.SLIDE_RUN);
    return STAGE.SLIDE_H / STAGE.SLIDE_RUN * (hc.a + 2 * hc.b * u + 3 * hc.c * u * u);
  }
  const slideY = (x, rr = r) => floorY(x) + rr * Math.sqrt(1 + floorSlope(x) ** 2);
  const cupR = (rr = r) => Math.max(.3, rr + .06), cupDepth = (rr = r) => Math.max(.14, rr * .5);
  const releaseX = () => topX() + .06;
  function slidePath(rr = r, dx = .02) { const out = []; for (let x = releaseX(); x < footX() - 1e-9; x += dx) out.push({ x, y: slideY(x, rr) }); return out; }
  const hinge = () => ({ x: topX(), y: yS() + .02 });
  function cupSeatLocal() { return { x: -cupR() - .04, y: -cupDepth() + r + .02 }; }
  function cupSeat() { const h = hinge(), s = cupSeatLocal(); return { x: h.x + s.x, y: h.y + s.y }; }
  const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  function tipCup(k) {   // the cup turns clockwise about its right rim; the ball rides up and pours onto the slide top
    cupK = Math.max(0, Math.min(1, k)); const ang = -1.15 * smooth(0, 1, cupK);
    if (cup) cup.rotation.z = ang;
    const h = hinge(), s = cupSeatLocal(), c = Math.cos(ang), sn = Math.sin(ang);
    const seat = { x: h.x + s.x * c - s.y * sn, y: h.y + s.x * sn + s.y * c }, x1 = releaseX(), y1 = slideY(x1);
    const m = smooth(.45, 1, cupK);
    return { x: seat.x + (x1 - seat.x) * m, y: seat.y + (y1 - seat.y) * m };
  }

  // ---- background plate
  function buildPlate() {
    freeGroup(plateG); plate = null;
    if (!art.plate) return;
    plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: art.plate, depthWrite: false, toneMapped: false }));   // (the texture is shared; dispose() frees the mesh only)
    plate.renderOrder = -10; plate.userData.plate = true; plateG.add(plate);
  }
  const ZP = -36, v3 = new THREE.Vector3(), o3 = new THREE.Vector3();
  function viewAt(camera, nx, ny, z = ZP) {   // where the ray through NDC (nx, ny) meets the plane at depth z
    o3.copy(camera.position); v3.set(nx, ny, .5).unproject(camera).sub(o3).normalize();
    const k = (z - o3.z) / v3.z; return { x: o3.x + v3.x * k, y: o3.y + v3.y * k };
  }
  let sunSpr = null;
  const clouds = [];
  function backdrop(camera, sun) {   // sun: {x, y, r} in NDC (centre, radius as a share of the view height), inside the HUD-free rect
    if (sun && art.sun) {
      if (!sunSpr) { sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.sun, transparent: true, depthWrite: false, toneMapped: false })); sunSpr.renderOrder = -9; sunSpr.userData.keep = true; group.add(sunSpr); }
      const zs = ZP + 1, c = viewAt(camera, sun.x, sun.y, zs), t = viewAt(camera, sun.x, sun.y + sun.r * 2, zs), rad = Math.abs(t.y - c.y);
      sunSpr.position.set(c.x, c.y, zs); sunSpr.scale.set(rad * 2 / .86, rad * 2 / .86, 1); sunSpr.visible = true;
    }
    if (!plate) return;
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const a = viewAt(camera, -1, -1), b = viewAt(camera, 1, 1), vw = b.x - a.x, vh = b.y - a.y;
    if (LOOK6 && art.clouds6) {   // sky-review.md: hero cloud left under the sun, one alone on the right, a small far one; the middle stays open
      const skyDepth = ZP + .5, phone = sun && sun.phone;
      const spots = phone ? [[0, -.4, .6, .14], [1, .6, .6, .11]] : [[0, -.49, .54, .13], [1, .61, .63, .10], [2, -.20, .45, .05]];
      for (const [i, nx, ny, hh] of spots) {
        if (!clouds[i]) { clouds[i] = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.clouds6[i], transparent: true, depthWrite: false, toneMapped: false })); clouds[i].renderOrder = -10; group.add(clouds[i]); }
        const point = viewAt(camera, nx, ny, skyDepth), h = vh * hh / .8;
        clouds[i].position.set(point.x, point.y, skyDepth); clouds[i].scale.set(h * 2, h, 1); clouds[i].visible = true;
      }
      for (let i = spots.length; i < clouds.length; i++) if (clouds[i]) clouds[i].visible = false;
    } else if (art.cloud) {
      const skyDepth = ZP + .5;
      const scale = vh * .32;
      for (const [i, nx, ny, size] of [[0, -.53, .59, 1], [1, .56, .48, .75]]) {
        if (!clouds[i]) {
          const material = new THREE.SpriteMaterial({ map: art.cloud, transparent: true, depthWrite: false, toneMapped: false });
          clouds[i] = new THREE.Sprite(material);
          clouds[i].renderOrder = -10;
          group.add(clouds[i]);
        }
        const point = viewAt(camera, nx, ny, skyDepth);
        clouds[i].position.set(point.x, point.y, skyDepth);
        clouds[i].scale.set(scale * size * 1.36, scale * size, 1);
      }
    }
    // pin the plate's meadow line (row .74 of the image) to where the far bank's back edge meets the plate plane, so the
    // ridges, cliffs and the waterfall show between the sky and the bank backs (screen-a / screen-b), not behind the banks
    const cp = camera.position, zb = -6.8, k = (ZP - cp.z) / (zb - cp.z), yh = cp.y + (Math.max(L.yL, L.yR) - cp.y) * k;
    let H = Math.max((b.y - yh) / .74, vw * 1.14 / art.plateAspect, vh * .3), W = H * art.plateAspect;
    // the plate's left part (with the sun) stays in view; it slides by up to 4% of its width with the view centre (parallax)
    const cx = (a.x + b.x) / 2, gapC = (L.xL + L.xR) / 2, off = Math.max(0, Math.min(W * .04, W - vw - .01, W * .015 + (cx - gapC) * .12));
    // when the plate is taller than the pin needs (wide views), drop it so the sun stays whole at the top, as long as the
    // ridges (image rows .42-.62) still sit above the bank backs
    const topY = Math.max(b.y + .02 * H, yh + .62 * H), pinTop = yh + .74 * H, useTop = Math.min(pinTop, topY);
    plate.scale.set(W, H, 1); plate.position.set(a.x - off + W / 2, useTop - H / 2, ZP);
  }

  // ---- launcher: cup on a little tower, open yellow waterslide, flat wooden track to the gap edge
  let W2 = STAGE.TROUGH; const WALL = .1;   // trough half width: max(.4, r + .12), set per ball
  const outline = () => [[-W2 - WALL, -.12], [W2 + WALL, -.12], [W2 + WALL, .13], [W2, .13], [W2, 0], [-W2, 0], [-W2, .26], [-W2 - WALL, .26]];   // low front lip, taller back lip
  function samplesFor(x0, x1, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, f = floorSlope(x), l = Math.hypot(1, f);
      out.push({ x, y: floorY(x) + .035, nx: -f / l, ny: 1 / l });
    }
    return out;
  }
  function buildLauncher() {
    freeGroup(launchG); W2 = Math.max(.4, r + .12);
    const slide = new THREE.Mesh(sweep(samplesFor(topX() - .02, footX(), 40), outline(), [true, false]), M.yellow);
    slide.castShadow = slide.receiveShadow = true; slide.userData.part = 'slide'; launchG.add(slide);
    const ts = samplesFor(footX(), L.xL - .02, 2);
    const track = new THREE.Mesh(sweep(ts, [[-W2 - WALL, -.12], [W2 + WALL, -.12], [W2 + WALL, 0], [-W2 - WALL, 0]], [false, true]), M.track);
    track.castShadow = track.receiveShadow = true; track.userData.part = 'track'; launchG.add(track);
    for (const o of [[[W2, 0], [W2 + WALL + .02, 0], [W2 + WALL + .02, .14], [W2, .14]], [[-W2 - WALL - .02, 0], [-W2, 0], [-W2, .27], [-W2 - WALL - .02, .27]]]) {
      const rail = new THREE.Mesh(sweep(ts, o, [true, true]), M.rail); rail.castShadow = true; rail.userData.part = 'track'; launchG.add(rail);
    }
    // trestle posts under the slide (outside the trough)
    for (const u of [.18, .55]) {
      const x = topX() + u * STAGE.SLIDE_RUN, top = floorY(x) - .1, h = top - L.yL;
      if (h > .12) for (const z of [-W2 - .16, W2 + .16]) { const p = rbox(.16, h, .16, M.wood, .04); p.position.set(x, L.yL + h / 2, z); launchG.add(p); }
    }
    // track side sleepers: little wood blocks under the outer lips (chute-a look)
    for (let x = footX() + .35; x < L.xL - .2; x += .75) for (const z of [-W2 - .14, W2 + .14]) { const s = rbox(.28, .12, .18, M.wood, .04); s.position.set(x, L.yL + .06, z); launchG.add(s); }
    buildCup();
  }
  function buildCup() {
    freeGroup(cupG);
    const R = cupR(), D = cupDepth(), T = .07;   // a short straight-walled cup: the ball sits on top, half out
    const pts = [[0.001, -D - T], [R + T, -D - T], [R + T, 0], [R, 0], [R, -D], [0.001, -D]].map(([x, y]) => new THREE.Vector2(x, y));
    const h = hinge();
    cup = new THREE.Group(); cup.position.set(h.x, h.y, 0);
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), M.yellow);
    bowl.position.x = -R - .04; bowl.castShadow = true; cup.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + T * .5, T * .7, 8, 40), M.yellowDk); rim.rotation.x = Math.PI / 2; rim.position.set(-R - .04, 0, 0); cup.add(rim);
    const band = new THREE.Mesh(new THREE.TorusGeometry(R + T * 1.05, T * .5, 8, 40), M.yellowDk); band.rotation.x = Math.PI / 2; band.position.set(-R - .04, -D * .55, 0); cup.add(band);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2 * R * .7, 12), M.steel); pin.rotation.x = Math.PI / 2; cup.add(pin);
    cup.rotation.z = -1.15 * smooth(0, 1, cupK);
    cupG.add(cup);
    // tower: two wood legs + yellow X braces from the bank top to under the cup, and a hinge block at the slide top
    const cx = h.x - R - .04, bottom = h.y - D - T - .02, legH = bottom - L.yL, lx = .26, lz = .26;   // a narrow tower: the cup sits up on it like a pedestal
    if (legH > .05) {
      for (const dx of [-lx, lx]) for (const z of [-lz, lz]) { const leg = rbox(.15, legH, .15, M.wood, .04); leg.position.set(cx + dx, L.yL + legH / 2, z); cupG.add(leg); }
      if (legH > .35) for (const s of [-1, 1]) {
        const len = Math.hypot(lx * 2, legH * .8), br = rbox(len, .09, .09, M.yellowDk, .03);
        br.position.set(cx, L.yL + legH * .5, lz + .08); br.rotation.z = s * Math.atan2(legH * .8, lx * 2); cupG.add(br);
      }
      const cap = rbox(Math.max(.8, R * 1.1), .12, Math.max(.8, R * 1.1), M.yellowDk, .04); cap.position.set(cx, bottom - .02, 0); cupG.add(cap);
    }
    const blk = rbox(.2, .22, 2 * W2 * .5, M.yellowDk, .05); blk.position.set(h.x + .02, h.y - .16, 0); cupG.add(blk);
  }

  // ---- Beaver's lever station (left bank, behind the track)
  // well behind the track (BZ -3.4), with grass between the back rail and the platform: Beaver never stands on the track
  const BZ = -3.4, beaverX = () => footX() + .35;
  let leverRoot = null;
  function buildStation() {
    freeGroup(stationG); leverHandle = null;
    const y = L.yL, bx = beaverX();
    const plat = rbox(1.7, STAGE.PLAT_H, 1.0, M.wood, .05); plat.position.set(bx + .1, y + STAGE.PLAT_H / 2, BZ); stationG.add(plat);
    for (const dx of [-.7, .9]) { const leg = rbox(.14, .14, .95, M.wood, .03); leg.position.set(bx + dx, y + .04, BZ); stationG.add(leg); }
    const top = y + STAGE.PLAT_H;
    // the lever stands at Beaver's right, just behind him: his paws are drawn over the knob (owner: the hands were
    // behind the lever). Its knob is sized and placed onto his paws (fitLever), scaled with him.
    leverRoot = new THREE.Group(); leverRoot.position.set(bx, top, BZ - .3); stationG.add(leverRoot);
    const lever = kit('lever_floor_base_yellow', { h: .63 }); leverRoot.add(lever);
    lever.traverse(o => { if (o.name === 'lever_floor_yellow') leverHandle = o; });
    if (leverHandle) fitLever(lever);
    stationG.add(kit('blueprint_stacked', { h: .22, x: bx - .5, y: top, z: BZ - .15, ry: .4 }));
    stationG.add(kit('lantern', { h: .5, x: bx - .62, y: top, z: BZ - .32 }));
    stationG.add(kit('bucket_metal', { h: .36, x: bx + .82, y: top, z: BZ - .25 }));
    stationG.add(kit('rope_bundle_A', { h: .2, x: bx + 1.3, y, z: BZ + .45, ry: .3 }));
    stationG.add(kit('mallet', { h: .42, x: bx - 1.1, y, z: BZ + .5, ry: -.6 }));
    beaver = new THREE.Sprite(new THREE.SpriteMaterial({ map: art.poses[poseNow] || null, transparent: true, alphaTest: .06, depthWrite: false }));
    beaver.center.set(.5, .025); beaver.position.set(bx, top, BZ); beaver.userData.y0 = top;
    applyBeaver(); beaver.renderOrder = 2; stationG.add(beaver);
  }
  // v4b: the lever stands at Beaver's right side, a little behind him (PIV_X right of his feet). Its size is solved so
  // the knob just reaches his paws when it leans in toward him; grab / pull swing it .12 rad either side of that.
  const PIV_X = .38;   // x Beaver heights
  function fitLever(lever) {
    leverHandle.rotation.z = 0; leverRoot.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(leverRoot.matrixWorld).invert(), v = new THREE.Vector3();
    const piv = leverHandle.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    let top = -1e9;
    leverHandle.traverse(m => { const a = m.geometry && m.geometry.attributes.position; if (!a) return;
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.y > top) top = v.y; } });
    const R = (top - piv.y) * .95, H = STAGE.BEAVER_H, P = { x: PAW.dx * H, y: PAW.up * H }, D = PIV_X * H - P.x;
    // scale k: the knob (R k from the pivot, pivot at piv.y k) reaches P from D to its right
    let k = 1; for (let i = 0; i < 40; i++) k = Math.hypot(D, P.y - piv.y * k) / R;
    lever.scale.multiplyScalar(k); lever.position.y *= k;
    lever.position.x += PIV_X * H - piv.x * k;
    const a = Math.asin(Math.min(1, D / (R * k)));   // + leans the knob left, toward Beaver
    Object.assign(LEVER_A, { ready: a - .6, grab: a - .12, pull: a + .12, cheer: a + .12 });
    leverHandle.rotation.z = LEVER_A[poseNow];
  }
  function applyBeaver() {
    if (!beaver) return; const s = STAGE.BEAVER_H * bScale; beaver.scale.set(s, s, 1); beaver.center.x = FOOT[poseNow] ?? .5;
    // Owner 2026-12-09: no Uncle Beaver on the platform (he only talks from the dialogue card); the lever stands alone
    // and the child can tap it. His box still sizes the lever and marks the tap area.
    beaver.visible = false;
    if (leverRoot) leverRoot.scale.setScalar(Math.max(.01, bScale));
  }
  function pose(name, o = {}) {   // o.keepLever: the handle stays where it is (it stays pulled while the ball rolls)
    if (!LEVER_A.hasOwnProperty(name)) return; poseNow = name;
    if (beaver && art.poses[name]) { beaver.material.map = art.poses[name]; beaver.material.needsUpdate = true; applyBeaver(); }
    if (leverHandle && !o.keepLever) leverHandle.rotation.z = LEVER_A[name];
  }
  function pull(k) {
    k = Math.max(0, Math.min(1, k));
    const name = k < .04 ? 'ready' : k < .4 ? 'grab' : 'pull'; if (name !== poseNow) pose(name);
    if (leverHandle) leverHandle.rotation.z = k < .4 ? LEVER_A.ready + (LEVER_A.grab - LEVER_A.ready) * smooth(0, .4, k) : LEVER_A.grab + (LEVER_A.pull - LEVER_A.grab) * smooth(.4, 1, k);
  }
  function beaverBox() {
    if (!beaver) return null; const s = STAGE.BEAVER_H * bScale, p = beaver.position;
    return { x0: p.x - s * .33, x1: p.x + s * .36, y0: beaver.userData.y0, y1: beaver.userData.y0 + s * .93, z: p.z };
  }

  // ---- goal box (right bank): its top is flush with the road, the hole fits the ball, a spring flag and three stars
  const goal = { x: 0, y: 0, holeR: .6, x0: 0, x1: 0, dropX: 0, restY: (rr = r) => goal.y + .04 - rr * .45 };
  function buildGoal() {
    freeGroup(goalG); stars = []; sparks = [];
    // a hole cut into the road: the box body is skinned like the bank (grass band + soil face); teal only for the rim
    // collar and a small star plate on the front. Depth 2hr + .16, so it pokes out of the bank front only for big balls.
    const hr = r + .14, Bw = 2 * hr + .4, Bd = Math.max(1.04, 2 * hr + .16), Bh = Math.ceil(1.45 * r + .2 - 1e-6), x0 = L.xR + .35, top = L.yR + .04, gb = 1;   // whole cells: a grass cube on top, soil rows under it
    Object.assign(goal, { x: x0 + Bw / 2, y: L.yR, holeR: hr, x0, x1: x0 + Bw, dropX: x0 + Bw / 2 - hr + r * .35 });
    if (Bh > gb) { const body = rbox(Bw, Bh - gb, Bd, M.soil, .14); body.position.set(goal.x, top - gb - (Bh - gb) / 2, 0); goalG.add(body); }
    const turf = rbox(Bw, gb, Bd, M.grass, .14); turf.position.set(goal.x, top - gb / 2, 0); goalG.add(turf);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(hr, 40), M.hole); hole.rotation.x = -Math.PI / 2; hole.position.set(goal.x, top + .004, 0); hole.renderOrder = 1; goalG.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(hr + .02, .06, 10, 48), M.teal); rim.rotation.x = Math.PI / 2; rim.scale.z = .6; rim.position.set(goal.x, top + .012, 0); goalG.add(rim);
    const plate = rbox(.62, .5, .08, M.teal, .06); plate.position.set(goal.x, top - .55, Bd / 2 + .03); goalG.add(plate);
    const st = new THREE.Mesh(starGeo(.2, .09, .05), M.star); st.position.set(goal.x, top - .55, Bd / 2 + .1); goalG.add(st);
    // spring flag at the box's right edge, folded flat (pointing along the road) until the ball drops in
    flagG = new THREE.Group(); flagG.position.set(goal.x1 - .14, top, -Math.min(.6, Bd / 2 - .2));
    const base = rbox(.26, .1, .26, M.pole, .03); base.position.y = .05; flagG.add(base);
    const coil = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2 * 5; coil.push(new THREE.Vector3(Math.cos(a) * .07, i / 80, Math.sin(a) * .07)); }
    spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, .016, 6), M.steel); spring.position.y = .1; flagG.add(spring);
    const mast = new THREE.Group(); mast.name = 'mast'; flagG.add(mast);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .8, 10), M.pole); pole.position.y = .4; mast.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 10), M.star); knob.position.y = .82; mast.add(knob);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(.5, -.15); sh.lineTo(0, -.32); sh.closePath();
    const pen = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: false }), M.pennant); pen.position.set(.03, .78, -.015); mast.add(pen);
    flagG.traverse(o => { if (o.isMesh) o.castShadow = true; });
    goalG.add(flagG);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(starGeo(.3, .13, .1), M.star); s.visible = false; s.castShadow = true; goalG.add(s); stars.push(s); }
    for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(.07), Object.assign(M.spark.clone(), { userData: {} })); s.visible = false; goalG.add(s); sparks.push(s); }
    applyPop();
  }
  function goalPop(on) { popT = on ? 0 : -1; applyPop(); }
  function applyPop() {
    if (!flagG) return;
    const mast = flagG.getObjectByName('mast'), k = popT < 0 ? 0 : popT;
    // spring: a damped overshoot from folded (-90 deg, lying along the road) to upright
    const e = popT < 0 ? 0 : 1 - Math.exp(-5.5 * k) * Math.cos(11 * k);
    const stretch = popT < 0 ? .22 : .22 + .78 * Math.min(1.12, e);
    spring.scale.y = stretch * .34; mast.position.y = .1 + stretch * .34;
    flagG.rotation.z = -Math.PI / 2 * (1 - Math.min(1.08, e));
    const top = goal.y + .04, spots = [[-.75, 1.25], [0, 1.65], [.75, 1.25]];
    stars.forEach((s, i) => {
      const u = popT < 0 ? -1 : (k - .08 - i * .1) / .45; s.visible = u > 0;
      if (u <= 0) return;
      const q = Math.min(1, u), back = 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2;   // ease-out-back
      s.position.set(goal.x + spots[i][0] * back, top + .1 + spots[i][1] * back + (u > 1 ? Math.sin((k - 1) * 3 + i) * .05 : 0), .35);
      s.scale.setScalar(.4 + .6 * Math.min(1.1, back)); s.rotation.y = (1 - q) * 4 + (u > 1 ? Math.sin(k * 2 + i) * .3 : 0);
    });
    sparks.forEach((s, i) => {
      const u = popT < 0 ? -1 : k / .9; s.visible = u > 0 && u < 1;
      if (!s.visible) return;
      const a = i / sparks.length * Math.PI * 2, d = .3 + 1.3 * u;
      s.position.set(goal.x + Math.cos(a) * d, top + .2 + Math.abs(Math.sin(a)) * d * .9 + .8 * u, .4); s.material.opacity = 1 - u; s.rotation.z = u * 6;
    });
  }

  // ---- dressing (sized from the layout: nothing on the track, the road or the goal box)
  function buildDress() {
    freeGroup(dressG);
    const { xL, yL, xR, yR, bed, water } = L, add = (n, o) => { const g = kit(n, o); dressG.add(g); return g; };
    const haze = { c: 0xBFDDF2, k: .28 };
    // far rows on the bank backs: pines, cube trees, a bluff (tinted toward the sky)
    add('Tree_4_A_Color1', { h: 2.9, x: xL - 5.6, y: yL, z: -6.4, tint: haze }); add('Tree_2_A_Color1', { h: 2.5, x: xL - 8.4, y: yL, z: -5.4 });
    add('Tree_4_B_Color1', { h: 2.3, x: xL - 3.7, y: yL, z: -6.3, tint: haze }); add('Bush_3_A_Color1', { h: .55, x: xL - 1.2, y: yL, z: -5.0 });
    add('Tree_4_C_Color1', { h: 2.0, x: xL - 1.9, y: yL, z: -6.6, tint: haze });
    add('Tree_2_D_Color1', { h: 2.6, x: xR + 4.9, y: yR, z: -5.0 }); add('Tree_4_A_Color1', { h: 2.7, x: xR + 3.0, y: yR, z: -6.4, tint: haze });
    add('Tree_4_C_Color1', { h: 3.0, x: xR + 7.2, y: yR, z: -6.0, tint: haze }); add('Rock_1_J_Color1', { h: 2.0, x: xR + 9.6, y: yR, z: -6.2, tint: haze });
    add('Rock_1_K_Color1', { h: 1.5, x: xL - 10, y: yL, z: -6.4, tint: haze });
    // mid: bushes behind the roads, a log stack (supply yard) behind the station
    add('Bush_1_B_Color1', { h: .7, x: xL - 5.0, y: yL, z: -2.6 }); add('Wood_Log_Stack', { h: .6, x: xL - 6.4, y: yL, z: -2.4, ry: .2 });
    add('Bush_4_D_Color1', { h: .5, x: xL - .9, y: yL, z: -3.6 });
    add('Bush_1_B_Color1', { h: .6, x: xR + 1.0, y: yR, z: -2.9 }); add('Bush_4_D_Color1', { h: .5, x: goal.x1 + .9, y: yR, z: -2.0 });
    add('Bush_3_A_Color1', { h: .5, x: xR + 5.6, y: yR, z: -2.4 });
    // near: reeds at the creek edges and pebbles on the sand in front
    add('Grass_1_C_Color1', { h: .6, x: xL - .3, y: bed, z: 1.0 }); add('Grass_2_C_Color1', { h: .5, x: xL - 1.5, y: bed, z: 1.5 });
    add('Grass_1_C_Color1', { h: .6, x: xR + .3, y: bed, z: 1.05 }); add('Grass_2_C_Color1', { h: .45, x: xR + 1.6, y: bed, z: 1.4 });
    add('Rock_3_E_Color1', { h: .28, x: xL - 2.7, y: bed, z: 1.9 }); add('Rock_3_G_Color1', { h: .24, x: xR + 2.8, y: bed, z: 2.0 });
    // a low fence along the back edge of both banks (frames the horizon)
    for (let x = xL - .9; x > L.x0 + 1; x -= 1.6) add('railing_straight_single_green', { h: .5, x, y: yL, z: -6.75 });
    for (let x = xR + .9; x < L.x1 - 1; x += 1.6) add('railing_straight_single_green', { h: .5, x, y: yR, z: -6.75 });
    if (LOOK6) lush(dressG, L, goal);
    // lily pads on the creek (never in the boat lane or on a rock)
    const cols = []; for (let c = 0; xL + .5 + c < xR; c++) if (!(L.lane || []).includes(c) && !(L.rocks || []).includes(c)) cols.push(c);
    const pads = [[.15, -1.5, .34], [.7, -3.6, .3], [.4, -5.2, .26]];
    pads.forEach(([u, z, s], i) => {
      if (!cols.length) return; const c = cols[Math.min(cols.length - 1, Math.floor(u * cols.length))], x = xL + .5 + c + (i % 2 ? .15 : -.1);
      const g = new THREE.Group(); g.position.set(x, water + .012, z); g.userData.kit = 'lily';
      const pad = new THREE.Mesh(new THREE.CircleGeometry(s, 24, .35, Math.PI * 2 - .7), M.lily); pad.rotation.x = -Math.PI / 2; pad.rotation.z = i * 1.7; g.add(pad);
      const vein = new THREE.Mesh(new THREE.RingGeometry(s * .2, s * .26, 18), M.lilyDk); vein.rotation.x = -Math.PI / 2; vein.position.y = .003; g.add(vein);
      dressG.add(g);
    });
  }

  function layout(l) {
    L = { ...L, ...l }; if (l.r != null) r = l.r;
    buildPlate(); buildLauncher(); buildStation(); buildGoal(); buildDress();
  }
  function setBallR(rr) { if (rr === r) return; r = rr; buildLauncher(); buildGoal(); buildDress(); }
  function bounds() {
    const R = cupR(), h = hinge(), seat = cupSeat(), bb = beaverBox();
    return { cupX0: h.x - 2 * R - .3, footX: footX(), releaseX: releaseX(), beaverX0: bb ? bb.x0 : beaverX() - .6, beaverX1: bb ? bb.x1 : beaverX() + .6,
      beaverTop: L.yL + STAGE.PLAT_H + STAGE.BEAVER_H * .93 + .1, ballTop: Math.max(seat.y + r, h.y + .1), goalX: goal.x, goalX1: goal.x1 + .2, flagTop: L.yR + 1.15 };
  }
  function launcherBox() { const R = cupR(); return { x0: hinge().x - 2 * R - .1, x1: L.xL, y0: L.yL - .12, y1: Math.max(cupSeat().y + r, yS() + .3) }; }
  function blockers(box3) {
    const out = []; group.updateMatrixWorld(true);
    for (const o of [...dressG.children, ...stationG.children]) {
      if (!o.visible || o === beaver) continue;
      const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && b.intersectsBox(box3)) out.push(o.userData.kit || 'station');
    }
    return out;
  }
  function tick(dt) {
    t += dt;
    if (popT >= 0) { popT += dt; applyPop(); }
    if (beaver) {
      const y0 = beaver.userData.y0;
      if (poseNow === 'cheer') beaver.position.y = y0 + Math.abs(Math.sin(t * 5)) * .12;
      else if (talkOn) beaver.position.y = y0 + Math.abs(Math.sin(t * 7)) * .035;
      else beaver.position.y = y0;
      // mouth flap while he talks (standing pose only): the open-mouth art and a closed-mouth copy, an uneven beat like syllables
      const shut = talkOn && poseNow === 'ready' && art.poses['ready-shut'] && Math.sin(t * 19) + .6 * Math.sin(t * 7.3) < -.2;
      const map = shut ? art.poses['ready-shut'] : art.poses[poseNow];
      if (map && beaver.material.map !== map) { beaver.material.map = map; beaver.material.needsUpdate = true; }
    }
  }
  const api = {
    group, get ready() { return ready; }, layout, setBallR, slideY, slidePath, cupSeat, tipCup, pose, pull, goal, goalPop, tick, backdrop, bounds, blockers, launcherBox, beaverBox,
    talk(on) { talkOn = !!on; }, setBeaverScale(k) { bScale = k; applyBeaver(); }, get beaver() { return beaver; }, get pose_() { return poseNow; },
    get footX() { return footX(); }, get releaseX() { return releaseX(); }, get cupK() { return cupK; }, get popT() { return popT; },
    dispose() {
      for (const g of [plateG, launchG, cupG, stationG, goalG, dressG]) freeGroup(g);
      for (const cloud of clouds) cloud.material.dispose();
      group.clear();
    },
  };
  const ready = Promise.all([loadKK(), loadArt()]).then(() => {
    if (!feltDressingReady) { dressInFelt(); feltDressingReady = true; }
    layout({});
    return api;
  });
  return api;
}
