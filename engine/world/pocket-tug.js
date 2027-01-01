// The boat itself is the player. The bow points down local +X, origin at the waterline.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clay } from '../fx/materials.js';
import { OLD_AVATAR } from '../entity/character.js';
import { TUNING } from '../data/tuning.js';

const H = TUNING.harbour;
const paint = { boy:'#FFC94D', girl4:'#E8513F', man:'#3B8FE0', woman:'#4DBA5A' };
export function tugColour(av){ return paint[OLD_AVATAR[av] || av] || paint.boy; }

const C = { cream: '#FFF1DC', navy: '#25406E', door: '#E8892E', wood: '#DDA36B', woodD: '#B97D50', glass: '#6FD3E3', brass: '#D9A441', smoke: '#F2EEE8' };
const toy = (c, o = {}) => clay(c, Object.assign({ roughness: H.tugRough, bumpScale: H.tugBump }, o));   /* smooth glossy vinyl, like the reference */

function mesh(g, geo, c, x = 0, y = 0, z = 0){ const m = new THREE.Mesh(geo, typeof c === 'string' ? toy(c) : c); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
const rb = (g, w, h, d, r, c, x, y, z, seg = H.tugCorners) => mesh(g, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)), c, x, y, z);
const cyl = (g, r, h, c, x, y, z, seg = H.stackSides, r2 = r) => mesh(g, new THREE.CylinderGeometry(r2, r, h, seg), c, x, y, z);
const ball = (g, r, c, x, y, z, s) => mesh(g, new THREE.SphereGeometry(r, s, Math.round(s * H.tugSphereRatio)), c, x, y, z);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---- hull lines: a round tub. Plan = superellipse (fuller than an ellipse), smile-shaped gunwale, bowl bottom ---- */
const xAt = u => (u - 1 / 2) * H.tugLength;
const flare = y => 1 - H.flareGain * (1 - Math.pow(Math.min(1, Math.max(0, (y + H.tugDraft) / H.flareH)), H.flareCurve));
const halfBeam = u => H.tugBeam * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), H.tugCurve)), 1 / H.tugCurve);
const sheer = u => H.tugRailY + H.tugRise * Math.pow(2 * u - 1, 2) + H.tugBow * u;     /* rises to both ends, a bit more at the bow */
const keel = u => -H.tugDraft + H.keelRise * Math.pow(Math.abs(2 * u - 1), H.keelCurve);   /* strong rocker: the bottom curves up at both ends like a bath toy */
function section(u, NS = H.hullRows){
  const b = halfBeam(u), top = sheer(u), bot = keel(u), pts = [], NB = H.keelRows;
  for (let j = 0; j <= NB; j++){ const t = j / NB * Math.PI / 2; pts.push([b * Math.pow(Math.sin(t), H.keelRound), bot * Math.pow(Math.cos(t), H.keelRound)]); }
  for (let j = 1; j <= NS - NB; j++){ const k = j / (NS - NB); pts.push([b * (1 - H.hullInset * k * k), top * k]); }
  return pts;
}
function hullGeo(NU = H.hullSteps, NS = H.hullRows){
  const pos = [], idx = [], ring = NS * 2 + 1;
  for (let i = 0; i <= NU; i++){ const u = i / NU, x = xAt(u), sec = section(u, NS);
    for (let j = NS; j >= 1; j--) pos.push(x, sec[j][1], -sec[j][0]);
    pos.push(x, sec[0][1], 0);
    for (let j = 1; j <= NS; j++) pos.push(x, sec[j][1], sec[j][0]); }
  for (let i = 0; i < NU; i++) for (let j = 0; j < ring - 1; j++){ const a = i * ring + j, b2 = a + ring; idx.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
  /* bowl profile from the side: the bottom is shorter than the gunwale, so both ends flare out as they rise (bath-toy look) */
  for (let k = 0; k < pos.length; k += 3) pos[k] *= flare(pos[k + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* a fat soft ring that follows the superellipse plan, `dy` under the gunwale, pushed out by `out` */
function ring(g, dy, out, r, c, n = H.railSteps){
  const pts = []; for (let i = 0; i < n; i++){ const a = i / n * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
    const X = Math.sign(cs) * Math.pow(Math.abs(cs), 2 / H.tugCurve), Z = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / H.tugCurve), u = (1 + X) / 2;
    pts.push(V(X * (H.tugLength / 2 + out), sheer(u) + dy, Z * (H.tugBeam + out))); }
  return mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), n * 2, r, H.railSides, true), c);
}
function porthole(g, x, y, z, ry, glass){
  const p = new THREE.Group(); mesh(p, new THREE.TorusGeometry(H.portR, H.portTube, H.portSides, H.portSteps), C.brass);
  const pane = mesh(p, new THREE.CircleGeometry(H.glassR, H.glassSteps), glass, 0, 0, -H.glassInset);
  mesh(p, new THREE.CircleGeometry(H.glintR, H.glintSteps), toy('#ffffff', { emissive: '#ffffff', emissiveIntensity: H.glintGlow }), -H.glintOffset, H.glintOffset, -H.glintInset);
  p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return pane;
}
function smoke(g, top, n = H.smokeCount, size = H.smokeR){
  const puffs = []; for (let i = 0; i < n; i++){ const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, H.smokeDetail), clay(C.smoke, { transparent: true, opacity: H.smokeAlpha, depthWrite: false, emissive: '#e8e2d8', emissiveIntensity: H.smokeGlow, roughness: H.smokeRough }).clone()); g.add(m); puffs.push(m); }
  /* boost 0..1: puffs come faster, bigger and stream back hard (owner 2026-12-17: "เวลาเร่ง ควันพุ่งๆ") */
  return (t, boost = 0) => puffs.forEach((m, i) => { const k = (t * (H.smokeBase + H.boostSmokeRate * boost) + i / n) % 1;
    m.position.set(top.x - k * (H.smokeTrail + H.smokeStretch * boost), top.y + H.smokeLift + k * (H.smokeRise - H.smokeDrop * boost), top.z + Math.sin(k * H.smokeWave + i) * (H.smokeSway + H.smokeSpread * boost));
    m.scale.setScalar(H.smokeScale + k * (H.smokeGrowth + H.smokeBoostSize * boost)); m.material.opacity = H.smokeAlpha * Math.min(1, k * H.smokeFade) * (1 - k * k); m.visible = m.material.opacity > H.smokeCut; });
}

export function buildPocketTug(spot = paint.boy){
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); root.name = 'pocketTug';

  /* hull: one smooth tub in the PLAYER'S colour, like the owner's ref (the inside shows, it is open at the top) */
  const hm = toy(spot).clone(); hm.side = THREE.DoubleSide; const hull = mesh(g, hullGeo(), hm);
  /* two soft rings: fat cream gunwale on top, fat navy rubber fender ring under it */
  ring(g, 0, H.railOut, H.railR, C.cream);
  ring(g, -H.fenderDrop, H.fenderOut, H.fenderR, C.navy);
  /* hull side: navy anchor near the bow (both sides) */
  [-1, 1].forEach(s => {
    const au = H.anchorU, an = new THREE.Group(); an.position.set(xAt(au), H.anchorY, s * (halfBeam(au) + H.anchorOut)); an.rotation.y = s > 0 ? -H.anchorYaw : Math.PI + H.anchorYaw; g.add(an);
    mesh(an, new THREE.CylinderGeometry(H.anchorR, H.anchorR, H.anchorH, H.anchorSides), C.navy);
    const st = mesh(an, new THREE.CylinderGeometry(H.stockR, H.stockR, H.stockW, H.anchorSides), C.navy, 0, H.stockY, 0); st.rotation.z = Math.PI / 2;
    const arm = mesh(an, new THREE.TorusGeometry(H.armR, H.anchorR, H.anchorSides, H.armSteps, Math.PI), C.navy, 0, -H.armDrop, 0); arm.rotation.z = Math.PI;
    mesh(an, new THREE.TorusGeometry(H.eyeR, H.eyeTube, H.anchorSides, H.eyeSteps), C.navy, 0, H.eyeY, 0);
  });
  /* rudder under the stern (the only underwater part kept) */
  rb(g, H.rudderW, H.rudderH, H.rudderD, H.rudderR, C.navy, xAt(H.rudderU), keel(H.rudderKeel) + H.rudderLift, 0);

  /* deck inside the tub, a little below the gunwale so it reads as a cosy tub */
  const DY = H.deckY, dS = new THREE.Shape(), n = H.deckSteps; for (let i = 0; i <= n; i++){ const u = H.deckEnd + (1 - 2 * H.deckEnd) * i / n; dS[i ? 'lineTo' : 'moveTo'](xAt(u), halfBeam(u) - H.deckInset); } for (let i = n; i >= 0; i--){ const u = H.deckEnd + (1 - 2 * H.deckEnd) * i / n; dS.lineTo(xAt(u), -(halfBeam(u) - H.deckInset)); }
  const dg = new THREE.ExtrudeGeometry(dS, { depth: H.deckD, bevelEnabled: false }); dg.rotateX(Math.PI / 2); dg.scale(flare(DY) - H.deckShrink, 1, 1); mesh(g, dg, C.wood, 0, DY, 0);
  for (let i = 0; i < H.seamCount; i++) rb(g, H.seamL, H.seamH, H.seamW, H.seamH / 2, C.woodD, 0, DY + H.seamH / 2, (i - (H.seamCount - 1) / 2) * H.seamGap, 1);

  /* cabin: tall, very round, cream; two big portholes + an orange door each side, one porthole in front; soft roof in the player's colour */
  // All six panes share one glow per tug. Boarding must never change the room's light count.
  const glass = toy(C.glass, { emissive: '#FFE6BE', emissiveIntensity: 0 }).clone();
  const hx = H.cabinX, hw = H.cabinL, hd = H.cabinW, hh = H.cabinH;
  rb(g, hw, hh, hd, H.cabinR, C.cream, hx, DY + hh / 2, 0, H.cabinSteps);
  [-1, 1].forEach(s => { const zf = s * (hd / 2 + H.portOut), ry = s > 0 ? 0 : Math.PI;
    porthole(g, hx + H.portFront, DY + H.portY, zf, ry, glass); porthole(g, hx - H.portBack, DY + H.portY, zf, ry, glass);
    rb(g, H.doorW, H.doorH, H.doorD, H.doorR, C.door, hx - H.doorBack, DY + H.doorY, s * (hd / 2 - H.doorInset)); ball(g, H.doorKnobR, C.brass, hx - H.doorKnobBack, DY + H.doorY, s * (hd / 2 + H.doorKnobOut), H.doorKnobSteps); });
  porthole(g, hx + hw / 2 + H.portOut, DY + H.portY, 0, Math.PI / 2, glass);
  const lamp = porthole(g, hx - hw / 2 - H.portOut, DY + H.portY, 0, -Math.PI / 2, glass);   /* back window: the chase camera sees this face */
  const roofY = DY + hh;
  rb(g, hw + H.roofL, H.roofH, hd + H.roofW, H.roofR, spot, hx, roofY + H.roofLift, 0, H.cabinSteps);
  const dome = ball(g, H.domeR, spot, hx, roofY + H.domeLift, 0, H.domeSteps); dome.scale.set(hw + H.domeExtra, H.domeScale, hd + H.domeExtra);
  /* funnel: fat and short; cream base, navy, the player's band, navy cap */
  const fx = hx - H.stackBack, fy = roofY + H.stackLift, stripe = fy + H.stackH, band = stripe + H.stripeH, cap = band + H.bandH, mouth = cap + H.stripeH;
  cyl(g, H.stackR, H.stackH, C.cream, fx, fy + H.stackH / 2, 0, H.stackSides, H.stackTopR);
  cyl(g, H.stripeR, H.stripeH, C.navy, fx, stripe + H.stripeH / 2, 0);
  cyl(g, H.bandR, H.bandH, spot, fx, band + H.bandH / 2, 0);
  cyl(g, H.capR, H.stripeH, C.navy, fx, cap + H.stripeH / 2, 0);
  const lip = mesh(g, new THREE.TorusGeometry(H.lipR, H.lipTube, H.lipSteps, H.stackSides), C.navy, fx, mouth, 0); lip.rotation.x = Math.PI / 2;
  cyl(g, H.flueR, H.flueH, '#2a2a2a', fx, mouth + H.flueLift, 0, H.flueSteps);
  Object.defineProperty(lamp, 'intensity', { get: () => glass.emissiveIntensity });
  const setNight = night => { glass.emissiveIntensity = H.cabinGlow * night; };

  const puff = smoke(g, V(fx, mouth + H.puffLift, 0));
  let hit = -Infinity;
  const bump = t => { hit = t; };
  const update = (t, speed = 0, boost = 0) => {
    const phase = (t - hit) / H.bumpSec, squash = phase > 0 && phase < 1 ? H.bumpSquash * Math.sin(Math.PI * phase) : 0;
    g.scale.set(1 - squash, 1 + squash, 1 + squash);
    g.position.y = Math.sin(t * H.bobRate) * H.bobY; g.rotation.x = Math.sin(t * H.rollRate + H.rollPhase) * H.rollAngle;
    g.rotation.z = Math.sin(t * H.pitchRate) * H.pitchAngle + speed * H.speedPitch + boost * H.boostPitch; puff(t * (1 + speed), boost);
  };
  /* Clay and its bump map are shared. Only the hull, glass and fading puffs own their materials. */
  const dispose = () => { root.removeFromParent(); g.traverse(o => { o.geometry?.dispose(); if (o === hull || o.material?.transparent) o.material.dispose(); }); glass.dispose(); };
  root.userData = { body: g, hull, lamp, bump, update, setNight, dispose };
  update(0); return root;
}
