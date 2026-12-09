// The trading boat that calls at the home island's pier (owner, 2026-12-05: look B, "a floating shop", twice the first mock's size).
// A chunky clay barge in the game's own palette (teal, cream, oak, sun, berry; no purple, owner 2026-12-05) that bobs on the water
// and puffs round smoke from its funnel. No trader yet: root.userData.merchantSpot marks where a future animal trader will stand,
// behind the counter, facing +x (the pier side).
// Built at real size (1 unit = 1 block): bow towards -z, about 4.4 wide and 7.6 long; userData.deckTop is the deck surface height in boat space.
// The room lines the deck surface up with a row of invisible boat_deck blocks so people stand on it (see home-island.js TRADE_BOAT); the bob is kept tiny for that.
// It animates itself while on screen (onBeforeRender), so a room only has to add it to the scene.
import * as THREE from 'three';
import { clay, roundBox } from '../fx/materials.js';
import { boatMaterial, mapBoxUV, mapDeckUV, mapHullUV } from './boat-textures.js';

const C = { hull: '#2FB39E', hullD: '#23917F', cream: '#F5E6D3', paper: '#FFF8EC', deck: '#E0A86C', plank: '#C98E58', oak: '#B57A4E', bark: '#5A3414',
  sun: '#FFC94D', berry: '#E5484D', glass: '#9ED8E6', ink: '#3A1F08', tyre: '#4A4038', smoke: '#D9D3C9', leaf: '#6BAF5D', carrot: '#F28C28', cabbage: '#8CC63F', steel: '#8E99A4' };

function mesh(g, geo, c, x = 0, y = 0, z = 0, o){ const m = new THREE.Mesh(geo, typeof c === 'string' ? clay(c, o) : c); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function rbox(g, w, h, d, r, c, x, y, z){
  const geometry = roundBox(w, h, d, r);
  if (typeof c !== 'string') mapBoxUV(geometry, w, h, d);
  return mesh(g, geometry, c, x, y, z);
}
const cyl = (g, r, h, c, x, y, z, seg = 16, r2 = r) => mesh(g, new THREE.CylinderGeometry(r2, r, h, seg), c, x, y, z);
const ball = (g, r, c, x, y, z) => mesh(g, new THREE.SphereGeometry(r, 14, 10), c, x, y, z);
const glow = c => ({ emissive: c, emissiveIntensity: .7 });

// hull outline seen from above: a rounded stern and a soft round bow, extruded with a fat bevel so it reads as a clay pebble
function hullShape(w, l, bow){
  const s = new THREE.Shape(), hw = w / 2, hl = l / 2, r = Math.min(.6, hw * .35);
  s.moveTo(-hw + r, hl); s.lineTo(hw - r, hl); s.quadraticCurveTo(hw, hl, hw, hl - r);
  s.lineTo(hw, -hl + bow); s.bezierCurveTo(hw, -hl + bow * .35, hw * .35, -hl, 0, -hl);
  s.bezierCurveTo(-hw * .35, -hl, -hw, -hl + bow * .35, -hw, -hl + bow);
  s.lineTo(-hw, hl - r); s.quadraticCurveTo(-hw, hl, -hw + r, hl); return s;
}
function hullGeo(w, l, h, bow, bevel){
  const g = new THREE.ExtrudeGeometry(hullShape(w - bevel * 2, l - bevel * 2, bow), { depth: Math.max(.01, h - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 24 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); g.computeVertexNormals(); return g;
}
function bar(g, a, b, r, c){ const d = b.clone().sub(a), e = mesh(g, new THREE.CylinderGeometry(r, r, d.length(), 8), c); e.position.copy(a).add(b).multiplyScalar(.5); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return e; }
function rail(g, pts, y0, h, c = C.cream){
  const V = (p, y) => new THREE.Vector3(p[0], y, p[1]);
  pts.forEach(p => { cyl(g, .05, h, c, p[0], y0 + h / 2, p[1], 8); ball(g, .07, c, p[0], y0 + h, p[1]); });
  for (let i = 0; i < pts.length - 1; i++){ bar(g, V(pts[i], y0 + h), V(pts[i + 1], y0 + h), .055, c); bar(g, V(pts[i], y0 + h * .5), V(pts[i + 1], y0 + h * .5), .035, c); }
}
function ringBuoy(g, x, y, z, ry, r = .3){
  const b = new THREE.Group(); for (let i = 0; i < 4; i++){ const t = mesh(b, new THREE.TorusGeometry(r, r * .36, 10, 12, Math.PI / 2), i % 2 ? C.paper : C.berry); t.rotation.z = i * Math.PI / 2; }
  b.position.set(x, y, z); b.rotation.y = ry; g.add(b); return b;
}
function porthole(g, x, y, z, ry){
  const p = new THREE.Group(); mesh(p, new THREE.TorusGeometry(.2, .06, 8, 20), C.cream); mesh(p, new THREE.CircleGeometry(.19, 20), C.glass, 0, 0, -.01);
  mesh(p, new THREE.CircleGeometry(.06, 10), C.paper, -.06, .06, .005, { emissive: '#ffffff', emissiveIntensity: .35 });
  p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
}
function crate(g, s, x, y, z, ry = 0, c = C.oak){
  const k = new THREE.Group(), trim = boatMaterial('oak', C.deck);
  rbox(k, s, s * .8, s, s * .12, boatMaterial('oak', c), 0, s * .4, 0);
  rbox(k, s * 1.03, s * .12, s * 1.03, s * .05, trim, 0, s * .2, 0);
  rbox(k, s * 1.03, s * .12, s * 1.03, s * .05, trim, 0, s * .62, 0);
  k.position.set(x, y, z); k.rotation.y = ry; g.add(k); return k;
}
// an open produce box with round fruit heaped on top
function produce(g, x, y, z, c, ry = 0){
  const k = new THREE.Group(); rbox(k, .5, .26, .4, .06, boatMaterial('oak', C.oak), 0, .13, 0); rbox(k, .42, .05, .32, .02, C.bark, 0, .25, 0);
  [[-.12, -.07], [.12, -.07], [0, .08], [-.12, .1], [.12, .1], [0, -.02]].forEach(([a, b], i) => {
    if (c === C.carrot){ const m = mesh(k, new THREE.ConeGeometry(.055, .26, 10), C.carrot, a, .31, b); m.rotation.z = Math.PI / 2 + (i % 2 ? .3 : -.3); m.rotation.y = i; ball(k, .035, C.leaf, a + (i % 2 ? .14 : -.14), .31, b); }
    else ball(k, .085, c, a, .3 + (i > 3 ? .07 : 0), b); });
  k.position.set(x, y, z); k.rotation.y = ry; g.add(k); return k;
}
function barrel(g, x, y, z, s = 1){
  const b = new THREE.Group();
  cyl(b, .26, .6, boatMaterial('staves', C.oak), 0, .3, 0, 16, .26);
  cyl(b, .275, .07, C.bark, 0, .13, 0, 16);
  cyl(b, .275, .07, C.bark, 0, .47, 0, 16);
  cyl(b, .22, .02, boatMaterial('oak', C.deck), 0, .605, 0, 16);
  b.scale.setScalar(s); b.position.set(x, y, z); g.add(b); return b;
}
function sack(g, x, y, z, ry = 0){ const s = new THREE.Group(); const b = ball(s, .26, C.cream, 0, .24, 0); b.scale.set(1, 1.05, .85); cyl(s, .07, .1, C.cream, 0, .52, 0, 10, .1); cyl(s, .08, .04, C.berry, 0, .48, 0, 10); s.position.set(x, y, z); s.rotation.y = ry; g.add(s); return s; }
function lantern(g, x, y, z){
  const l = new THREE.Group(); rbox(l, .2, .05, .2, .02, C.bark, 0, .27, 0); rbox(l, .22, .04, .22, .02, C.bark, 0, 0, 0);
  rbox(l, .16, .22, .16, .04, C.sun, 0, .135, 0).material = clay(C.sun, glow('#ffb300'));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cyl(l, .012, .26, C.bark, a * .09, .135, b * .09, 6)); cyl(l, .015, .14, C.bark, 0, .36, 0, 6);
  l.position.set(x, y, z); g.add(l); return l;
}
// smoke: round puffs that rise from the funnel top, swell and fade, then start again
function smoke(g, top, n = 7, size = .3){
  const puffs = []; for (let i = 0; i < n; i++){ const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 2), clay(C.smoke, { transparent: true, opacity: .9, fresh: true, depthWrite: false })); m.castShadow = false; g.add(m); puffs.push(m); }
  return t => puffs.forEach((m, i) => { const k = (t * .26 + i / n) % 1;
    m.position.set(top.x + Math.sin(k * 3 + i) * .15 + k * .7, top.y + k * 3.2, top.z + k * .5); m.scale.setScalar(.55 + k * 1.6);
    m.material.opacity = .92 * Math.min(1, k * 6) * (1 - k * k); m.visible = m.material.opacity > .02; });
}
// a striped arched canopy on four posts, with a scalloped valance all round and a lantern at each front corner
function awning(g, w, d, h){
  const a = new THREE.Group(), n = 8, sw = w / n, arch = .32;
  const fabric = [boatMaterial('fabric', C.berry), boatMaterial('fabric', C.paper)];
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { cyl(a, .08, h, C.cream, sx * (w / 2 - .1), h / 2, sz * (d / 2 - .1), 10); cyl(a, .11, .08, C.oak, sx * (w / 2 - .1), .04, sz * (d / 2 - .1), 10); });
  for (let i = 0; i < n; i++){ const u = (i + .5) / n * 2 - 1, y = h + .12 + arch * (1 - u * u), slope = -2 * arch * u / (w / 2);
    const s = rbox(a, sw + .02, .12, d + .3, .05, fabric[i % 2], u * w / 2, y, 0); s.rotation.z = Math.atan(slope); }
  const scal = (x, z, i, ry) => { const m = ball(a, .09, fabric[i % 2], x, 0, z); m.scale.set(1, .7, .4);   /* small, tucked under the awning edge so they never cover the trader's face (owner 2026-12-09) */ m.rotation.y = ry; return m; };
  for (let i = 0; i < n; i++){ const u = (i + .5) / n * 2 - 1, y = h + .02 + arch * (1 - u * u); [-1, 1].forEach(sz => { scal(u * w / 2, d / 2 * sz + .15 * sz, i, 0).position.y = y + .07; }); }
  for (let j = 0; j < 7; j++){ const z = -d / 2 + (j + .5) * d / 7; [-1, 1].forEach(sx => { scal(sx * (w / 2 + .03), z, j + 1, Math.PI / 2).position.y = h + .1; }); }
  ball(a, .12, C.sun, 0, h + .12 + arch + .1, -d / 2 - .1);
  g.add(a); return a;
}
function bunting(g, A, B, sag, n){
  const cols = [C.berry, C.sun, C.paper, C.hull], at = k => { const p = A.clone().lerp(B, k); p.y -= Math.sin(k * Math.PI) * sag; return p; };
  for (let i = 0; i < 11; i++) bar(g, at(i / 11), at((i + 1) / 11), .012, C.ink);
  for (let i = 1; i < n; i++){ const p = at(i / n), f = mesh(g, new THREE.ConeGeometry(.12, .24, 3), cols[i % 4], p.x, p.y - .12, p.z); f.rotation.x = Math.PI; f.scale.z = .25;
    f.rotation.y = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2; }
}

function marketBoat(g){
  const W = 4.2, LEN = 7.4, H = 2.0, Y0 = -.75, BOW = 2.2;
  const windowZ = [-1.9, -.7, .5, 1.7], tyreZ = [-1.3, 1.1, 2.6];
  const windowY = 1.3, tyreY = 1.75;
  // Start the painted drips at the lower edges of selected fittings.
  const hullPaint = boatMaterial('hull', C.hull, {
    width: W, height: H, waterline: -Y0,
    marks: [
      [windowZ[0], windowY - .22, .23, 5],
      [windowZ[2], windowY - .22, .30, 6],
      [windowZ[3], windowY - .24, .17, 4],
      [tyreZ[0], tyreY - .27, .28, 6],
      [tyreZ[2], tyreY - .26, .32, 7],
    ],
  });
  mesh(g, mapHullUV(hullGeo(W, LEN, H, BOW, .5), H), hullPaint, 0, Y0, 0);
  mesh(g, mapHullUV(hullGeo(W + .06, LEN + .06, .16, BOW + .02, .07), .16), boatMaterial('trim', C.paper), 0, Y0 + .62, 0);
  // The rim top sits .03 below the deck top to avoid flicker.
  mesh(g, mapHullUV(hullGeo(W + .2, LEN + .2, .27, BOW + .05, .12), .27), boatMaterial('trim', C.cream), 0, Y0 + H - .14, 0);
  const deck = mesh(g, mapDeckUV(hullGeo(W - .3, LEN - .3, .08, BOW - .1, .03), W - .3, LEN - .3),
    boatMaterial('deck', C.deck), 0, Y0 + H + .08, 0);
  deck.receiveShadow = true;
  const dy = Y0 + H + .16;
  for (let x = -1.65; x <= 1.66; x += .3) rbox(g, .03, .012, LEN - 3.0, .005, C.plank, x, dy + .002, .9);
  windowZ.forEach(z => [-1, 1].forEach(sd => porthole(g, sd * (W / 2 + .01), Y0 + windowY, z, sd * Math.PI / 2)));
  [-1, 1].forEach(sd => tyreZ.forEach(z => { const t = mesh(g, new THREE.TorusGeometry(.22, .09, 10, 16), C.tyre, sd * (W / 2 + .1), Y0 + tyreY, z); t.rotation.y = Math.PI / 2;
    bar(g, new THREE.Vector3(sd * (W / 2 + .1), Y0 + 1.93, z), new THREE.Vector3(sd * (W / 2 - .02), Y0 + H + .14, z), .025, C.cream); }));
  const bow = mesh(g, new THREE.TorusGeometry(.5, .11, 10, 20, Math.PI), C.oak, 0, Y0 + H - .05, -LEN / 2 + .25); bow.rotation.x = Math.PI / 2; bow.rotation.z = Math.PI;

  // bow deck: a pennant pole, bollards, a coil of rope, a lantern
  cyl(g, .06, 2.1, C.cream, 0, dy + 1.05, -2.7, 8); ball(g, .1, C.sun, 0, dy + 2.15, -2.7);
  const pen = mesh(g, new THREE.ConeGeometry(.2, .7, 3), C.berry, 0, dy + 1.88, -2.33); pen.rotation.x = Math.PI / 2; pen.scale.x = .2;
  [-.7, .7].forEach(x => { cyl(g, .13, .3, C.ink, x, dy + .15, -2.35, 12); cyl(g, .17, .06, C.ink, x, dy + .32, -2.35, 12); });
  [0, .07, .14].forEach((y, i) => { const r = mesh(g, new THREE.TorusGeometry(.26 - i * .03, .055, 8, 18), C.cream, -.45, dy + .06 + y, -1.85); r.rotation.x = Math.PI / 2; });
  lantern(g, 0, dy + .6, -2.6);
  rail(g, [[1.6, -2.0], [1.15, -2.75], [0, -3.25], [-1.15, -2.75], [-1.55, -1.75], [-1.75, -.3], [-1.75, 1.3]], dy, .5);

  // the shop: an arched striped awning over a counter that faces the pier (+x); the trader stands behind it
  const aw = new THREE.Group(); aw.position.set(.15, dy, -.55); g.add(aw); awning(aw, 3.1, 2.9, 2.25);
  const ctr = new THREE.Group(); ctr.position.set(1.25, dy, -.85); g.add(ctr);
  rbox(ctr, .62, .78, 2.2, .1, boatMaterial('paint', C.cream), 0, .39, 0);
  for (let z = -.84; z <= .85; z += .42) rbox(ctr, .06, .56, .36, .025, boatMaterial('paint', C.hull), .32, .4, z);
  rbox(ctr, .8, .1, 2.4, .05, boatMaterial('oak', C.oak), .04, .83, 0);
  produce(ctr, .05, .88, -.15, C.carrot); produce(ctr, .05, .88, .25, C.berry, .1); produce(ctr, .05, .88, .62, C.cabbage, -.1);   /* goods stay at the stern end, clear of the trader's face (he stands at z -.85) */
  const sc = new THREE.Group(); sc.position.set(.05, .88, .86); ctr.add(sc); cyl(sc, .05, .3, C.steel, 0, .15, 0, 8); bar(sc, new THREE.Vector3(0, .32, -.22), new THREE.Vector3(0, .32, .22), .02, C.steel);
  [-.22, .22].forEach(z => { cyl(sc, .11, .03, C.sun, 0, .22, z, 14); });
  cyl(ctr, .07, .08, C.sun, .3, .92, .45, 12, .03); ball(ctr, .03, C.bark, .3, .98, .45);
  // a low wooden step behind the counter: the trader stands on it so his face and waistcoat show over the counter from the pier (owner 2026-12-09: he looked too small)
  rbox(g, .8, .42, .8, .06, boatMaterial('oak', C.oak), 0, dy + .21, -.85);
  // back shelf of goods behind the trader
  rbox(g, .45, .06, 2.2, .03, boatMaterial('oak', C.oak), -1.35, dy + .7, -.25); [-1.0, .5].forEach(z => cyl(g, .04, .7, C.oak, -1.35, dy + .35, z, 8));
  [-1.05, -.6, -.15, .3].forEach((z, i) => { const j = cyl(g, .12, .26, [C.sun, C.carrot, C.glass, C.berry][i], -1.35, dy + .86, z, 14); cyl(g, .13, .06, C.oak, -1.35, dy + 1.01, z, 14); j.material = clay([C.sun, C.carrot, C.glass, C.berry][i]); });
  sack(g, -1.25, dy, .75); sack(g, -1.3, dy, -1.25, .5); crate(g, .5, -.95, dy, 1.15, .2);
  lantern(aw, 1.45, 1.6, -1.35); lantern(aw, 1.45, 1.6, 1.35);

  // stern: a wheelhouse with windows, a door to the stern, a sunny roof, the funnel and two ring buoys
  const wh = new THREE.Group(); wh.position.set(0, dy, 2.3); g.add(wh);
  rbox(wh, 2.4, 1.75, 1.5, .22, boatMaterial('paint', C.deck), 0, .875, 0);
  rbox(wh, 2.5, .2, 1.6, .08, boatMaterial('paint', C.cream), 0, .1, 0);
  [[-.55, -.76, 0], [.55, -.76, 0], [-1.21, -.3, Math.PI / 2], [1.21, -.3, -Math.PI / 2]].forEach(([x, z, ry]) => { const w = new THREE.Group(); rbox(w, .66, .56, .08, .03, C.paper, 0, 0, 0); rbox(w, .54, .44, .12, .03, C.glass, 0, 0, 0);
    rbox(w, .05, .44, .14, .02, C.paper, 0, 0, 0); w.position.set(x, 1.15, z); w.rotation.y = ry; wh.add(w); });
  [-1, 1].forEach(sd => rbox(wh, .7, .1, .18, .04, C.leaf, sd * .55, .82, -.82));
  rbox(wh, .7, 1.25, .1, .04, boatMaterial('oak', C.oak), 0, .68, .76); cyl(wh, .05, .05, C.sun, .24, .68, .81, 10).rotation.x = Math.PI / 2; porthole(wh, 0, 1.0, .81, 0);
  rbox(wh, 2.9, .22, 2.0, .1, C.sun, 0, 1.86, 0); rbox(wh, 1.2, .14, .9, .06, C.sun, 0, 2.03, 0);
  rail(wh, [[-1.2, -.85], [1.2, -.85]], 1.97, .28, C.paper);
  const fx = -.55, fz = 2.55, fy = dy + 2.0;
  cyl(g, .32, 1.15, boatMaterial('funnel', C.cream), fx, fy + .55, fz, 18, .36);
  cyl(g, .38, .2, boatMaterial('funnelBand', C.berry), fx, fy + 1.0, fz, 18);
  cyl(g, .4, .1, C.ink, fx, fy + 1.15, fz, 18, .37);
  cyl(g, .05, .8, C.cream, .75, fy + .4, 2.1, 8); ball(g, .08, C.berry, .75, fy + .82, 2.1);
  ringBuoy(wh, -1.23, .7, .42, -Math.PI / 2); ringBuoy(wh, 1.23, .7, .42, Math.PI / 2);
  const pot = new THREE.Group(); pot.position.set(.75, dy, 3.25); g.add(pot); cyl(pot, .17, .3, C.berry, 0, .15, 0, 12, .21); ball(pot, .22, C.leaf, 0, .45, 0); ball(pot, .14, C.leaf, .12, .58, .05);
  barrel(g, -.95, dy, 3.25, .9);
  rail(g, [[1.75, 1.6], [1.75, 2.9], [1.25, 3.45], [-1.25, 3.45], [-1.75, 2.9], [-1.75, 1.3]], dy, .5);

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  bunting(g, V(0, dy + 2.1, -2.7), V(.15, dy + 2.6, -2.0), .15, 4);
  bunting(g, V(.15, dy + 2.6, .9), V(0, dy + 2.05, 1.55), .08, 3);
  return { top: V(fx, fy + 1.25, fz), merchant: V(0, dy + .42, -.85), step: .42, deckTop: dy };
}

export function buildTradeBoat(){
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.name = 'tradeBoat';
  const made = marketBoat(body);
  const spot = new THREE.Object3D(); spot.position.copy(made.merchant); spot.rotation.y = Math.PI / 2; spot.name = 'merchantSpot'; body.add(spot);
  const puff = smoke(body, made.top);
  const update = t => { body.position.y = Math.sin(t * 1.1) * .025; body.rotation.z = Math.sin(t * .8) * .006; body.rotation.x = Math.sin(t * .95 + 1) * .004; puff(t); };
  let last = -1; body.children[0].onBeforeRender = () => { const t = performance.now() / 1000; if (t !== last){ last = t; update(t); } };
  root.userData = { merchantSpot: spot, deckTop: made.deckTop, body, update }; update(0); return root;
}
