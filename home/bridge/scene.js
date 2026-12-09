// Bridge stage: a fixed side-on three.js diorama (banks, creek, riverbed, chute) in the island's clay-block look.
// No game rules here: the page hands in builds and test results (rules.js testBridge) and this draws them.
// createScene(canvas, job) -> { setBuild, cellAt, roll, flash, ghost, goggles, outline, setSafeRect, worldToScreen, beaverSpot,
//   setBeaverFace, beaverRect, gapRect, snailHit, snailFound, snailPoint, dispose }
// Grid: cell (x, y) has its centre at world (x, y, 0); x 0..gap-1 is the gap, y = bank is the deck row, y = 0 sits on the riverbed.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLOCK, blockMaterials, blockIcon } from '/engine/world/voxel.js';
import { tuning } from './rules.js';

const LEFT_BANK = 3, RIGHT_BANK = 3, CHUTE_RISE = 1.6, CHUTE_RUN = 2.2, WATER = 0.15, SPEED = 3.4;
const LOAD_COLOUR = { green: 0x4CC85A, yellow: 0xFFC94D, red: 0xE5484D };
const GHOST_COLOUR = { straw: 0xF2CC5B, wood: 0xD9A066, stone: 0xA9B0B8, rope: 0xC9A26B, iron: 0x7A8799 };

// ---- clay tiles for the two materials the island has no block for (same 16 px chunky style as voxel.js) ----
function tile(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 16; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const strawTex = () => tile(g => {
  g.fillStyle = '#F2CC5B'; g.fillRect(0, 0, 16, 16);
  const cols = ['#FFE08A', '#E0B040', '#F7D772', '#D9A637'];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x += 4) { g.fillStyle = cols[(y * 3 + x) % 4]; g.fillRect(x + (y % 3), y, 3, 1); }
  g.fillStyle = '#A9772A'; g.fillRect(0, 6, 16, 2); g.fillStyle = '#C98E3A'; g.fillRect(0, 6, 16, 1);
});
const ropeTex = () => tile(g => {
  g.fillStyle = '#C9A26B'; g.fillRect(0, 0, 16, 16);
  for (let i = -16; i < 16; i += 4) { g.fillStyle = '#A77F4B'; for (let k = 0; k < 16; k++) g.fillRect(i + k, k, 1, 1); g.fillStyle = '#E2C08A'; for (let k = 0; k < 16; k++) g.fillRect(i + k + 1, k, 1, 1); }
});
// Tray pictures (data URLs) in the same pixel tiles the stage uses.
export function materialIcons() {
  // blockIcon() reads t.image.toDataURL(): with the engine's KayKit look (voxel.js, 2026-11-26) textures are loaded Images and it throws,
  // so fall back to a flat painted tile of the block colour (the stage itself uses blockMaterials, unaffected).
  const flat = (c) => tile(g => { g.fillStyle = c; g.fillRect(0, 0, 16, 16); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 15, 16, 1); }).image.toDataURL();
  // the stage's own block texture when it is a canvas or a loaded Image (KayKit look); else blockIcon, else the flat tile
  const fromStage = (id) => {
    try {
      const mat = blockMaterials[BLOCK[id]], list = Array.isArray(mat) ? mat : [mat];
      for (const q of list) {
        const im = q && q.map && q.map.image; if (!im) continue;
        if (typeof im.toDataURL === 'function') return im.toDataURL();
        if (im.complete && im.naturalWidth) { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL(); }
      }
    } catch (e) {}
    return '';
  };
  const side = (id, c) => { const st = fromStage(id); if (st) return st; try { return (blockIcon(id) || [])[1] || flat(c); } catch (e) { return flat(c); } };
  return { wood: side('planks', '#C98A4A'), stone: side('stone', '#A9B0B8'), iron: side('iron_ore', '#8A95A6'), straw: strawTex().image.toDataURL(), rope: ropeTex().image.toDataURL() };
}
const flatMat = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: .9, metalness: 0, ...extra });

function ballLook(name) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const g = c.getContext('2d');
  if (name === 'beach') { const cs = ['#E5484D', '#FFF8EC', '#4A9BD8', '#FFF8EC', '#FFC94D', '#FFF8EC']; cs.forEach((k, i) => { g.fillStyle = k; g.fillRect(i * 64 / 6, 0, 64 / 6 + 1, 32); }); g.fillStyle = '#FFF8EC'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 29, 64, 3); }
  else if (name === 'marble') { g.fillStyle = '#7FD3F5'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#2FB39E'; for (let x = 0; x < 64; x += 2) g.fillRect(x, 14 + Math.round(Math.sin(x / 5) * 6), 2, 4); }
  else if (name === 'wood') { g.fillStyle = '#C98A4A'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#9A6436'; for (let y = 3; y < 32; y += 6) g.fillRect(0, y, 64, 2); }
  else if (name === 'stone') { g.fillStyle = '#A9B0B8'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#8A929B'; for (let i = 0; i < 14; i++) g.fillRect((i * 23) % 60, (i * 11) % 28, 4, 3); }
  else { g.fillStyle = '#5E6878'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#8A95A6'; for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 3, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({ map: t, roughness: name === 'iron' ? .45 : name === 'marble' ? .2 : .75, metalness: name === 'iron' ? .5 : 0 });
}

export function createScene(canvas, job) {
  const W = job.gap, H = job.bank, T = tuning();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 200);

  scene.add(new THREE.HemisphereLight(0xFFF6E0, 0x8FB7D8, 1.35));
  const sun = new THREE.DirectionalLight(0xFFFFFF, 1.5); sun.position.set(-4, 10, 12); scene.add(sun);

  const geo = new RoundedBoxGeometry(.98, .98, .98, 3, .11);
  const ropeGeo = new RoundedBoxGeometry(.98, .3, .86, 3, .1);
  const M = {
    wood: blockMaterials[BLOCK.planks], stone: blockMaterials[BLOCK.stone],
    straw: flatMat(strawTex()), rope: flatMat(ropeTex()), iron: blockMaterials[BLOCK.iron_ore] || blockMaterials[BLOCK.stone],
    grass: blockMaterials[BLOCK.grass], soil: blockMaterials[BLOCK.soil], sand: blockMaterials[BLOCK.sand],
    log: blockMaterials[BLOCK.log], leaves: blockMaterials[BLOCK.leaves], planks: blockMaterials[BLOCK.planks],
  };
  const block = (mat, x, y, z = 0, g = geo) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); return m; };

  // ---- fixed set: banks, riverbed, water, chute, flag, tree, hills, clouds ----
  const world = new THREE.Group(); scene.add(world);
  for (let x = -LEFT_BANK - 1; x < W + RIGHT_BANK + 1; x++) world.add(block(M.sand, x, -1));
  for (let i = 1; i <= LEFT_BANK + 1; i++) for (let y = 0; y <= H; y++) world.add(block(y === H ? M.grass : M.soil, -i, y));
  for (let i = 0; i <= RIGHT_BANK; i++) for (let y = 0; y <= H; y++) world.add(block(y === H ? M.grass : M.soil, W + i, y));
  // back row of the banks (gives the diorama depth)
  for (let i = 1; i <= LEFT_BANK + 1; i++) world.add(block(M.grass, -i, H, -1));
  for (let i = 0; i <= RIGHT_BANK; i++) world.add(block(M.grass, W + i, H, -1));
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x38A8EC, transparent: true, opacity: .74, roughness: .25, metalness: 0, depthWrite: false });
  const water = new THREE.Mesh(new RoundedBoxGeometry(W + .02, WATER + .5, 1.5, 2, .06), waterMat);
  water.position.set((W - 1) / 2, (WATER - .5) / 2, 0); water.renderOrder = 2; world.add(water);
  const foam = new THREE.Mesh(new THREE.BoxGeometry(W, .05, 1.52), new THREE.MeshStandardMaterial({ color: 0xDFF4FF, transparent: true, opacity: .8, depthWrite: false }));
  foam.position.set((W - 1) / 2, WATER + .01, 0); foam.renderOrder = 3; world.add(foam);

  // chute: a sloped plank ramp down onto the left bank, on a log post
  const deckTop = H + .5;
  const A = new THREE.Vector2(-LEFT_BANK - .4, deckTop + CHUTE_RISE), B = new THREE.Vector2(-LEFT_BANK - .4 + CHUTE_RUN, deckTop);
  const len = A.distanceTo(B), ang = Math.atan2(B.y - A.y, B.x - A.x);
  const chute = new THREE.Mesh(new RoundedBoxGeometry(len + .3, .18, .9, 2, .06), M.planks);
  chute.position.set((A.x + B.x) / 2 + Math.sin(ang) * .09, (A.y + B.y) / 2 - Math.cos(ang) * .09, 0); chute.rotation.z = ang; world.add(chute);
  for (const zz of [-.45, .45]) { const rail = new THREE.Mesh(new RoundedBoxGeometry(len + .3, .14, .1, 2, .04), flatMat(null, { color: 0x9A6436 })); rail.position.copy(chute.position); rail.position.y += .14; rail.position.z = zz; rail.rotation.z = ang; world.add(rail); }
  const post = new THREE.Mesh(new RoundedBoxGeometry(.3, CHUTE_RISE, .3, 2, .06), M.log); post.position.set(A.x + .3, deckTop + CHUTE_RISE / 2 - .1, -.25); world.add(post);
  // flag on the far bank: where the balls go
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.6, 10), flatMat(null, { color: 0x7A4A22 })); pole.position.set(W + RIGHT_BANK - .3, deckTop + .8, -.6); world.add(pole);
  const cloth = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.5, 0), new THREE.Vector3(.7, -.25, 0)]), new THREE.MeshStandardMaterial({ color: 0xE5484D, side: THREE.DoubleSide }));
  cloth.geometry.computeVertexNormals(); cloth.position.set(W + RIGHT_BANK - .25, deckTop + 1.58, -.6); world.add(cloth);
  // a little tree behind the far bank (kept low so it stays inside the framed stage)
  const tree = new THREE.Group(); tree.position.set(W + RIGHT_BANK - 1.2, deckTop, -1.3); tree.scale.setScalar(.75); world.add(tree);
  tree.add(block(M.log, 0, .5)); for (const dx of [-1, 0, 1]) tree.add(block(M.leaves, dx, 1.5)); tree.add(block(M.leaves, 0, 2.4));
  // hills and clouds far behind (soft, no texture)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x8FCB76, roughness: 1 }), hillMat2 = new THREE.MeshStandardMaterial({ color: 0xA8DB8C, roughness: 1 });
  const midX = (W - 1) / 2;
  for (const [dx, r, m] of [[-9, 7, hillMat2], [2, 8, hillMat], [12, 6.5, hillMat2]]) { const h = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), m); h.scale.set(1.4, .55, .3); h.position.set(midX + dx, deckTop - 1.2, -14); world.add(h); }
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 1, emissive: 0xFFFFFF, emissiveIntensity: .25 });
  const clouds = [];
  for (const [dx, dy] of [[-6, 5.2], [5, 6.4], [13, 5]]) {
    const c = new THREE.Group();
    for (const [ox, oy, r] of [[0, 0, .9], [.9, .2, .7], [-.9, .1, .65], [.3, .5, .6]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), cloudMat); s.position.set(ox, oy, 0); c.add(s); }
    c.position.set(midX + dx, deckTop + dy, -12); world.add(c); clouds.push(c);
  }
  // Uncle Beaver: a billboard of art/beaver/beaver-faces-web.webp (4 poses side by side, keyed from B2-faces.png)
  // standing on the left bank behind the foot of the chute; the balls roll past in front of him.
  const beaverSpot = new THREE.Group(); beaverSpot.position.set(-1.35, deckTop, -1.0); world.add(beaverSpot);
  const BEAVER_H = 1.6, BEAVER_W = BEAVER_H * 253 / 360;
  const beaverTex = new THREE.TextureLoader().load(new URL('../art/beaver/beaver-faces-web.webp', import.meta.url).href);
  beaverTex.colorSpace = THREE.SRGBColorSpace; beaverTex.repeat.set(.25, 1);
  const beaver = new THREE.Sprite(new THREE.SpriteMaterial({ map: beaverTex, transparent: true, alphaTest: .08, depthWrite: false }));
  beaver.center.set(.5, 0); beaver.scale.set(BEAVER_W, BEAVER_H, 1); beaver.renderOrder = 1; beaverSpot.add(beaver);
  let beaverFace = 0, beaverHop = 0;
  function setBeaverFace(i) { beaverFace = Math.max(0, Math.min(3, i | 0)); beaverTex.offset.set(beaverFace * .25, 0); beaverHop = performance.now(); }
  setBeaverFace(0);

  // the secret: a little snail in the reeds at job.secret (x, y = -1: the riverbed row), in front of the water
  const snail = new THREE.Group(), sec = job.secret || { x: Math.floor(W / 2), y: -1 };
  snail.position.set(sec.x + .18, -.72, .98); snail.scale.setScalar(1.35); world.add(snail);
  {
    const clay = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .85 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(.46, .12, .16, 2, .05), clay(0xC9E07A)); body.position.set(0, .06, 0); snail.add(body);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.15, 20, 14), clay(0xE08A3C)); shell.position.set(-.05, .2, 0); shell.scale.set(1, 1, .7); snail.add(shell);
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(.08, .025, 8, 20), clay(0x9A4E1C)); swirl.position.set(-.05, .2, .1); snail.add(swirl);
    for (const dz of [-.04, .04]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .16, 6), clay(0xC9E07A)); st.position.set(.2, .18, dz); st.rotation.z = -.35; snail.add(st);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), clay(0x3A1F08)); eye.position.set(.23, .26, dz); snail.add(eye);
    }
    const reedMat = clay(0x5E9E3E), tipMat = clay(0x7A4A22);
    for (const [dx, h, dz] of [[-.36, .62, -.06], [-.26, .82, .05], [.34, .7, -.04], [.44, .5, .06]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, h, 6), reedMat); r.position.set(dx, h / 2 - .12, dz); snail.add(r);
      const tip = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .12, 3, 8), tipMat); tip.position.set(dx, h - .1, dz); snail.add(tip);
    }
  }
  const sparkle = new THREE.Group(); scene.add(sparkle);

  // ---- build-area helpers: faint grid (band b), ghost (band a), flash, goggles ----
  const gridPts = [];
  for (let x = 0; x < W; x++) for (let y = 0; y <= H; y++) {
    const l = x - .44, r = x + .44, b = y - .44, t = y + .44;
    gridPts.push(l, b, 0, r, b, 0, r, b, 0, r, t, 0, r, t, 0, l, t, 0, l, t, 0, l, b, 0);
  }
  const gridGeo = new THREE.BufferGeometry(); gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: job.band === 'a' ? 0 : .55 }));
  grid.position.z = .5; scene.add(grid);

  const parts = new THREE.Group(), fx = new THREE.Group(), over = new THREE.Group(), ghostG = new THREE.Group(), flashG = new THREE.Group();
  scene.add(parts, fx, over, ghostG, flashG);
  let build = [], ghostCells = null, flashCells = [], goggleOn = false, goggleLoads = [], busy = false;
  const meshOf = new Map();
  const key = (x, y) => x + ',' + y;
  const clear = (g) => { while (g.children.length) g.remove(g.children[0]); };

  function partMesh(p) {
    const m = p.m === 'rope' ? block(M.rope, p.x, p.y + .34, 0, ropeGeo) : block(M[p.m] || M.wood, p.x, p.y);
    m.userData = { x: p.x, y: p.y, m: p.m, home: m.position.clone() }; return m;
  }
  function drawGhost() {
    clear(ghostG); if (!ghostCells) return;
    // a cell already holding the right material needs no ghost; a wrong material gets the ghost drawn just in front of it
    const have = new Map(build.map(p => [key(p.x, p.y), p.m]));
    for (const p of ghostCells) {
      const there = have.get(key(p.x, p.y));
      if (there === p.m || (there && !p.over)) continue;   // over: a hint sketch, drawn over wrong parts too
      const base = M[p.m], mat = base ? (Array.isArray(base) ? base : [base]).map(b => { const c = b.clone(); c.transparent = true; c.opacity = .6; c.depthWrite = false; c.emissive = new THREE.Color(0xFFFFFF); c.emissiveIntensity = .15; return c; })
        : new THREE.MeshBasicMaterial({ color: GHOST_COLOUR[p.m] || 0xFFFFFF, transparent: true, opacity: .6, depthWrite: false });
      const m = new THREE.Mesh(p.m === 'rope' ? ropeGeo : geo, mat); m.position.set(p.x, p.m === 'rope' ? p.y + .34 : p.y, there ? .3 : 0); m.scale.setScalar(.9); m.userData.ghost = true; if (there) m.renderOrder = 4;
      // two outlines so the ghost reads on sky and on grass: a dark ink frame and a white one just inside it
      const ink = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, 1.0, 1.0)), new THREE.LineBasicMaterial({ color: 0x3A1F08, transparent: true, opacity: .85 }));
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.9, .9, .9)), new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 1 }));
      m.add(ink, e); ghostG.add(m);
    }
  }
  function drawFlash() {
    clear(flashG);
    for (const c of flashCells) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c.colour === 'hint' ? 0x2FB39E : 0xE5484D, transparent: true, opacity: .5, depthWrite: false }));
      m.position.set(c.x, c.y, .02); m.scale.setScalar(1.08); m.renderOrder = 5; flashG.add(m);
    }
  }
  // a teal outline around a group of cells (hint 'suggest': the pillar column to build)
  const outlineG = new THREE.Group(); scene.add(outlineG);
  function drawOutline(cells) {
    clear(outlineG); if (!cells || !cells.length) return;
    const xs = cells.map(c => c.x), ys = cells.map(c => c.y);
    const l = Math.min(...xs) - .54, r = Math.max(...xs) + .54, b = Math.min(...ys) - .54, t = Math.max(...ys) + .54;
    const mat = new THREE.MeshBasicMaterial({ color: 0x2FB39E, transparent: true, opacity: .95, depthTest: false });
    const bar = (x, y, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, .56); m.renderOrder = 6; outlineG.add(m); };
    const k = .09; bar((l + r) / 2, t, r - l + k, k); bar((l + r) / 2, b, r - l + k, k); bar(l, (b + t) / 2, k, t - b + k); bar(r, (b + t) / 2, k, t - b + k);
  }
  function drawGoggles() {
    clear(over); if (!goggleOn) return;
    for (const { x, ratio } of goggleLoads) {
      const colour = ratio < .7 ? 'green' : ratio <= 1 + 1e-9 ? 'yellow' : 'red';
      for (const p of build) if (p.x === x) {
        const m = new THREE.Mesh(p.m === 'rope' ? ropeGeo : geo, new THREE.MeshBasicMaterial({ color: LOAD_COLOUR[colour], transparent: true, opacity: .55, depthWrite: false }));
        m.position.set(p.x, p.m === 'rope' ? p.y + .34 : p.y, .03); m.scale.setScalar(1.06); m.renderOrder = 4; over.add(m);
      }
    }
  }

  // ---- camera framing: the whole stage fits the safe rect (canvas px) left free by the HUD ----
  // full stage, and the least we may show on a small screen (about one cell of each bank, the chute partly cut, top of the riverbed)
  const FULL = { x0: -LEFT_BANK - 1.0, x1: W - 1 + RIGHT_BANK + .6, y0: -1.25, y1: deckTop + CHUTE_RISE + .9 };
  const MIN = { x0: -1.75, x1: W - 1 + 1.6, y0: -.85, y1: deckTop + .95 };
  const MIN_CELL = 40;   // css px: a build cell must stay a comfortable finger target
  // Trim the full box toward MIN until a cell is MIN_CELL px (left side first, then the right; top first, then the bottom).
  // When even MIN cannot give MIN_CELL, MIN is used (the largest cell that fits).
  function stageBox(sw, sh) {
    const b = { ...FULL };
    const trim = (lo, hi, need) => {
      let extra = (b[hi] - b[lo]) - need;
      if (extra <= 0) return;
      const a = Math.min(extra, MIN[lo] - b[lo]); b[lo] += a; extra -= a;
      if (extra > 0) b[hi] -= Math.min(extra, b[hi] - MIN[hi]);
    };
    trim('x0', 'x1', sw / MIN_CELL);
    const yTrim = (need) => { let extra = (b.y1 - b.y0) - need; if (extra <= 0) return; const a = Math.min(extra, b.y1 - MIN.y1); b.y1 -= a; extra -= a; if (extra > 0) b.y0 += Math.min(extra, MIN.y0 - b.y0); };
    yTrim(sh / MIN_CELL);
    return b;
  }
  let safe = null;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -.45), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
  function frame() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    renderer.setSize(cw, ch, false);
    const s0 = safe || { l: 0, t: 0, r: cw, b: ch };
    const sw = Math.max(40, s0.r - s0.l), sh = Math.max(40, s0.b - s0.t);
    const box = stageBox(sw, sh);
    const bw = box.x1 - box.x0, bh = box.y1 - box.y0, s = Math.max(bw / sw, bh / sh); // world units per px
    const bcx = (box.x0 + box.x1) / 2, bcy = (box.y0 + box.y1) / 2, scx = (s0.l + s0.r) / 2, scy = (s0.t + s0.b) / 2;
    const x0 = bcx - scx * s, x1 = x0 + cw * s, y1 = bcy + scy * s, y0 = y1 - ch * s;
    const D = 60, camX = bcx, camY = box.y1 + 2.2, near = 1;
    camera.position.set(camX, camY, D); camera.rotation.set(0, 0, 0); camera.updateMatrixWorld();
    const k = near / D; // frustum window on the z = 0 plane, off-axis
    camera.projectionMatrix.makePerspective((x0 - camX) * k, (x1 - camX) * k, (y1 - camY) * k, (y0 - camY) * k, near, 200);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function setSafeRect(r) { safe = r; frame(); }
  // screen rect of a world box at depth z
  function screenBox(x0, y0, x1, y1, z = 0) {
    const a = worldToScreen(x0, y0, z), b = worldToScreen(x1, y1, z);
    return { l: Math.min(a.x, b.x), r: Math.max(a.x, b.x), t: Math.min(a.y, b.y), b: Math.max(a.y, b.y) };
  }
  // Uncle Beaver's billboard on screen, or null when he would not fit wholly inside the safe rect (then he is hidden
  // and the page's dialogue card bust stands in for him)
  function beaverRect() {
    const p = beaverSpot.position, r = screenBox(p.x - BEAVER_W / 2, p.y, p.x + BEAVER_W / 2, p.y + BEAVER_H, p.z);
    const s0 = safe; const inside = !s0 || (r.l >= s0.l - 2 && r.r <= s0.r + 2 && r.t >= s0.t - 2 && r.b <= s0.b + 2);
    beaver.visible = inside;
    return inside ? r : null;
  }
  // the build area and the ball's path just above the deck (the card must never cover it)
  const gapRect = (clear = .6) => screenBox(-.5, -.5, W - .5, H + .5 + clear, .45);
  function snailHit(clientX, clientY) {
    const c = snailPoint(), d = worldToScreen(snail.position.x + 1, snail.position.y, snail.position.z);
    const cell = Math.abs(d.x - c.x);
    return Math.hypot(clientX - c.x, clientY - c.y) <= Math.max(24, cell * .5);
  }
  const snailPoint = () => worldToScreen(snail.position.x, snail.position.y + .15, snail.position.z);
  function snailFound() {
    clear(sparkle);
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .13 : .3; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: 0xFFC94D, transparent: true, depthTest: false }));
    const ring = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: 0xB8741A, transparent: true, depthTest: false }));
    ring.scale.setScalar(1.25); ring.position.z = -.01; m.add(ring); m.renderOrder = 9; ring.renderOrder = 8;
    const y0 = snail.position.y + .3; m.position.set(snail.position.x, y0, 1.05); sparkle.add(m);
    const y = snail.position.y;
    tween(1400, k => { snail.position.y = y + Math.sin(Math.min(1, k * 3) * Math.PI) * .25; m.position.y = y0 + k * .9; m.rotation.z = k * 3; m.scale.setScalar(.6 + k * .8); m.material.opacity = ring.material.opacity = k < .7 ? 1 : (1 - k) / .3; })
      .then(() => { snail.position.y = y; clear(sparkle); });
  }
  addEventListener('resize', frame);
  frame();

  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitV)) return null;
    const x = Math.round(hitV.x), y = Math.round(hitV.y);
    if (x < 0 || x >= W || y < 0 || y > H) return null;
    if (Math.abs(hitV.x - x) > .5 || Math.abs(hitV.y - y) > .5) return null;
    return { x, y };
  }
  function worldToScreen(x, y, z = 0) {
    const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  // ---- frame loop with small promise tweens ----
  const tasks = new Set();
  const tween = (ms, fn) => new Promise(res => { const t0 = performance.now(); const t = (now) => { const k = Math.min(1, (now - t0) / ms); fn(k); if (k >= 1) { tasks.delete(t); res(); } }; tasks.add(t); });
  const wait = (ms) => tween(ms, () => {});
  let raf = 0, alive = true;
  function loop(now) {
    if (!alive) return;
    for (const t of [...tasks]) t(now);
    const w = Math.sin(now / 700) * .02; water.position.y = (WATER - .5) / 2 + w; foam.position.y = WATER + .01 + w;
    const pulse = .35 + .3 * (.5 + .5 * Math.sin(now / 180));
    for (const m of flashG.children) m.material.opacity = pulse;
    const go = .4 + .3 * (.5 + .5 * Math.sin(now / 420)); for (const m of ghostG.children) for (const q of [].concat(m.material)) q.opacity = go;
    // Uncle Beaver bobs a little; a fresh face comes with a small hop
    { const hop = Math.max(0, 1 - (now - beaverHop) / 380); beaver.position.y = Math.sin(hop * Math.PI) * .18 + Math.sin(now / 520) * .015; beaver.scale.set(BEAVER_W * (1 + .02 * Math.sin(now / 520)), BEAVER_H, 1); }
    for (const m of outlineG.children) m.material.opacity = .55 + .4 * (.5 + .5 * Math.sin(now / 200));
    clouds.forEach((c, i) => { c.position.x += .0015 * (i + 1); if (c.position.x > midX + 18) c.position.x = midX - 16; });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  // ---- the test roll ----
  const ballMats = {};
  const radiusOf = (name) => Math.max(.18, Math.min(.85, (T.ball[name] ? T.ball[name].d : 1) * .42));
  const ease = (k) => k * k * (3 - 2 * k);
  function makeBall(name) {
    const r = radiusOf(name), m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), ballMats[name] || (ballMats[name] = ballLook(name)));
    m.userData = { r, name }; fx.add(m); return m;
  }
  function splash(x, big = 1) {
    const drops = [];
    for (let i = 0; i < 12 * big; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(.07 + Math.random() * .06, 8, 6), new THREE.MeshStandardMaterial({ color: i % 3 ? 0xBFE8FF : 0xFFFFFF, transparent: true }));
      const a = (i / (12 * big)) * Math.PI - Math.PI, sp = 2.2 + (i % 4) * .5;
      d.userData.v = new THREE.Vector3(Math.cos(a) * 1.4, sp, .6 + (i % 3) * .3); d.position.set(x, WATER + .05, .6); fx.add(d); drops.push(d);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.3, .05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: .9 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(x, WATER + .03, .5); fx.add(ring);
    let last = 0;
    return tween(800, k => {
      const dt = (k - last) * .8; last = k;
      for (const d of drops) { d.userData.v.y -= 9.8 * dt; d.position.addScaledVector(d.userData.v, dt); d.material.opacity = 1 - k; }
      ring.scale.setScalar(1 + k * 3 * big); ring.material.opacity = .9 * (1 - k);
    }).then(() => { drops.forEach(d => fx.remove(d)); fx.remove(ring); });
  }
  function bubbles(x, z) {
    const bs = [];
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.06 + (i % 3) * .03, 8, 6), new THREE.MeshStandardMaterial({ color: 0xFFFFFF, transparent: true, opacity: .85 })); b.position.set(x + (i % 3 - 1) * .15, -.3, z); b.userData.t0 = i / 7; fx.add(b); bs.push(b); }
    return tween(1300, k => { for (const b of bs) { const q = Math.max(0, Math.min(1, (k - b.userData.t0 * .5) * 1.6)); b.position.y = -.3 + q * (WATER + .3); b.position.x += Math.sin(k * 20 + b.userData.t0 * 9) * .004; b.material.opacity = q >= 1 ? 0 : .85; } })
      .then(() => bs.forEach(b => fx.remove(b)));
  }
  // drop a thing into the creek: forward (z) so it shows in front of the bridge; floaters bob, sinkers sink with bubbles
  async function fallIn(obj, { r = .45, floats = false, spin = 2 } = {}) {
    const x0 = obj.position.x, y0 = obj.position.y, z0 = obj.position.z, yW = WATER + (floats ? r * .35 : -r);
    const fallMs = Math.max(260, Math.sqrt(Math.max(.1, y0 - yW)) * 330);
    const rz0 = obj.rotation.z;
    await tween(fallMs, k => { obj.position.y = y0 - (y0 - yW) * k * k; obj.position.z = z0 + (.75 - z0) * k; obj.position.x = x0 + .15 * k; obj.rotation.z = rz0 - spin * k; });
    const sp = splash(obj.position.x, r > .6 ? 1.5 : 1);
    if (floats) await Promise.all([sp, tween(1500, k => { obj.position.y = yW + Math.sin(k * Math.PI * 4) * .08 * (1 - k * .5); obj.rotation.z += .01; })]);
    else {
      const yb = -.5 + Math.min(r, .3), ys = obj.position.y;
      await Promise.all([sp, bubbles(obj.position.x, .7), tween(1100, k => { obj.position.y = ys + (yb - ys) * ease(k); })]);
    }
  }
  function cheer() {
    const bits = [], cols = [0xFFC94D, 0xE5484D, 0x2FB39E, 0x8E6BD8, 0x4A9BD8, 0x6BAF5D];
    for (let i = 0; i < 46; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(.16, .1, .02), new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
      b.position.set(midX + ((i * 37) % 100) / 100 * (W + 4) - (W + 4) / 2, deckTop + 3 + (i % 5) * .4, .8); b.userData.s = .5 + (i % 7) * .12; fx.add(b); bits.push(b);
    }
    return tween(1800, k => { for (const b of bits) { b.position.y -= .045 * b.userData.s; b.rotation.x += .12; b.rotation.y += .08; } });
  }

  // result: testBridge output. Each ball runs in order; parts that broke stay broken for the later balls.
  async function roll(result, onDone) {
    busy = true; clear(fx); clear(over); clear(flashG); clear(outlineG); ghostG.visible = false;
    const broken = [...(result.broken || [])];
    const restX = W + RIGHT_BANK - .9;
    for (let i = 0; i < result.balls.length; i++) {
      const res = result.balls[i], ball = makeBall(res.ball), r = ball.userData.r;
      ball.position.set(A.x + .2, A.y + r + 1.2, 0); ball.scale.setScalar(.01);
      await tween(260, k => { ball.scale.setScalar(Math.max(.01, k)); ball.position.y = A.y + r + 1.2 * (1 - k); });
      const sx = ball.position.x, sy = ball.position.y;
      await tween(CHUTE_RUN / SPEED * 1000 * 1.25, k => { const q = k * k; ball.position.x = sx + (B.x - sx) * q; ball.position.y = sy + (deckTop + r - sy) * q; ball.rotation.z = -(ball.position.x - sx) / r; });
      const startRot = ball.rotation.z;
      const roll2 = async (x) => { const x0 = ball.position.x, d = x - x0; await tween(Math.abs(d) / SPEED * 1000, k => { ball.position.x = x0 + d * k; ball.rotation.z = startRot - (ball.position.x - B.x) / r; }); };
      if (res.passed) {
        await roll2(restX - i * Math.min(.95, r * 2.1));
        await tween(320, k => { ball.position.y = deckTop + r + Math.sin(k * Math.PI) * .3; });
        continue;
      }
      if (res.reason === 'hole') {
        await roll2(res.x);
        await fallIn(ball, { r, floats: res.ball === 'beach' });
        continue;
      }
      if (res.reason === 'loose') {
        let s = res.x, e = res.x;
        const vis = (x) => [...meshOf.values()].some(m => m.parent === parts && m.userData.x === x && m.userData.y === H);
        while (s > 0 && vis(s - 1)) s--; while (e < W - 1 && vis(e + 1)) e++;
        await roll2(Math.max(-.6, res.x - .3));
        const run = [...meshOf.values()].filter(m => m.parent === parts && m.userData.y === H && m.userData.x >= s && m.userData.x <= e);
        await tween(300, k => { for (const m of run) { m.rotation.z = -.35 * k; m.position.y = m.userData.home.y - .25 * k; } ball.position.y = deckTop + r - .25 * k; });
        await Promise.all([fallIn(ball, { r, floats: res.ball === 'beach' }), ...run.map((m, j) => fallIn(m, { r: .45, floats: m.userData.m === 'straw', spin: 1 + j * .3 }))]);
        continue;
      }
      // break / sag: the part at (res.x, failY) bends like clay, then snaps (straw in band a only sags)
      const bi = broken.findIndex(b => b.x === res.x); const bc = bi >= 0 ? broken.splice(bi, 1)[0] : { x: res.x, y: H };
      const part = meshOf.get(key(bc.x, bc.y));
      await roll2(res.x);
      if (part) {
        part.material = (Array.isArray(part.material) ? part.material : [part.material]).map(m => { const c = m.clone(); c.color = new THREE.Color(0xFF9A8A); return c; });
        if (res.reason === 'sag') {
          await tween(900, k => { part.scale.y = 1 - .35 * k; part.position.y = part.userData.home.y - .3 * k; part.rotation.z = Math.sin(k * 9) * .06 * (1 - k); ball.position.y = deckTop + r - .3 * k; });
          await Promise.all([fallIn(ball, { r, floats: true }), (async () => { await tween(400, k => { part.position.y = part.userData.home.y - .3 - .1 * k; }); })()]);
        } else {
          await tween(380, k => { const w = Math.sin(k * Math.PI * 3) * (1 - k); part.scale.set(1 + .12 * k, 1 - .25 * k, 1); part.rotation.z = .25 * k + w * .1; part.position.y = part.userData.home.y - .12 * k; ball.position.y = deckTop + r - .12 * k; });
          await Promise.all([fallIn(ball, { r, floats: res.ball === 'beach' }), fallIn(part, { r: .45, floats: part.userData.m === 'straw', spin: 2.4 })]);
        }
        part.visible = false; part.userData.gone = true;
      } else await fallIn(ball, { r, floats: res.ball === 'beach' });
    }
    if (result.passed) await cheer(); else await wait(600);
    busy = false; ghostG.visible = true;
    if (onDone) onDone();
  }

  function setBuild(b) {
    build = (b || []).map(p => ({ ...p }));
    clear(parts); meshOf.clear();
    for (const p of build) { const m = partMesh(p); parts.add(m); meshOf.set(key(p.x, p.y), m); }
    drawGhost(); drawGoggles(); drawFlash();
  }
  return {
    setBuild, cellAt, roll, worldToScreen, setSafeRect, beaverSpot, setBeaverFace, beaverRect, gapRect, snailHit, snailFound, snailPoint,
    get beaverFace() { return beaverFace; },
    outline(cells) { drawOutline(cells); },
    // cells: [{ x, y, colour? }]; colour 'hint' = CI teal (a suggestion), default = berry red (broke / weak)
    flash(cells) { flashCells = (cells || []).map(c => ({ x: c.x, y: c.y, colour: c.colour })); drawFlash(); },
    // band a feedback: the see-through cells swell a little for under a second
    pulseGhost() {
      const ms = [...ghostG.children], t0 = performance.now();
      const step = () => { const k = (performance.now() - t0) / 900, ok = k < 1 && ms.every(m => m.parent === ghostG);
        const sc = ok ? .9 * (1 + .2 * Math.sin(k * Math.PI * 3) * (1 - k)) : .9; ms.forEach(m => m.scale.setScalar(sc)); if (ok) requestAnimationFrame(step); };
      step();
    },
    ghost(b) { ghostCells = b ? b.map(p => ({ ...p })) : null; drawGhost(); },   // cells [{ x, y, m, over? }]
    goggles(on, loads) { goggleOn = !!on; goggleLoads = loads || []; drawGoggles(); },
    get busy() { return busy; },
    dispose() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', frame); renderer.dispose(); },
  };
}
