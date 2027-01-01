// Twin lighthouses face the approach from the west. Origin at sea level between the towers.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clay } from '../fx/materials.js';
import { TUNING } from '../data/tuning.js';

const H = TUNING.harbour, tau = Math.PI * 2;
const C = { coral: '#E8604C', cream: '#FFF3DF', navy: '#25406E', rock: '#B4A796', glow: '#FFD873', red: '#E5484D' };
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, typeof m === 'string' ? clay(m, { roughness: H.gateRough, bumpScale: H.gateBump }) : m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const mat = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: H.gateStoneRough, metalness: 0 }, o));

/* ---- painted canvas textures (hand-painted toy look like boat-textures.js, no photo noise) ---- */
const TEX = {};
function canvasTex(key, w, h, paint, rx = 1, ry = 1){
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = H.gateAniso; return TEX[key] = t;
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
/* rounded stone courses: soft mortar, staggered joints, a little colour wobble per stone, a highlight on each top edge */
const brick = color => canvasTex('brick' + color, H.gateTex, H.gateTex / 2, (x, w, h) => {
  x.fillStyle = shade(color, -H.brickShade); x.fillRect(0, 0, w, h);
  const rows = H.brickRows, cols = H.brickCols, rh = h / rows, cw = w / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++){ const ox = (r % 2) * cw / 2, k = ((r * H.brickRowSeed + c * H.brickColSeed + H.brickSeed) % H.brickTones) / H.brickTones - 1 / 2;
    x.fillStyle = shade(color, k * H.brickTint); x.beginPath(); x.roundRect(c * cw + ox + H.brickJoint, r * rh + H.brickJoint, cw - 2 * H.brickJoint, rh - 2 * H.brickJoint, H.brickRound); x.fill();
    x.fillStyle = `rgba(255,255,255,${H.brickAlpha})`; x.fillRect(c * cw + ox + H.brickInset, r * rh + 2 * H.brickJoint, cw - H.brickTrim, H.brickLine); }
}, H.brickRepeat, 1);
const stoneTex = () => canvasTex('stone', H.gateTex, H.gateTex, (x, w, h) => {
  const size = w / H.stoneCols; x.fillStyle = '#CDBDA2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < H.stoneCols; i++) for (let j = 0; j < H.stoneCols; j++){ x.fillStyle = shade('#F1E4CB', (((i * H.stoneXSeed + j * H.stoneYSeed) % H.stoneTones) - (H.stoneTones - 1) / 2) * H.stoneTint); x.beginPath(); x.roundRect(i * size + H.stoneGap, j * size + H.stoneGap, size - 2 * H.stoneGap, size - 2 * H.stoneGap, H.stoneRound); x.fill(); }
});
const rockTex = () => canvasTex('rock', H.gateTex, H.gateTex, (x, w, h) => {
  x.fillStyle = C.rock; x.fillRect(0, 0, w, h);
  for (let i = 0; i < H.rockDots; i++){ x.fillStyle = i % H.rockHighlight ? `rgba(90,78,64,${H.rockDarkAlpha})` : `rgba(255,250,240,${H.rockLightAlpha})`; x.beginPath(); x.arc((i * H.rockXSeed) % w, (i * H.rockYSeed + i * i) % h, H.rockDotR + (i * H.rockSizeSeed % H.rockDotSpread), 0, tau); x.fill(); }
  x.fillStyle = `rgba(110,150,90,${H.mossAlpha})`; for (let i = 0; i < H.mossDots; i++){ x.beginPath(); x.arc((i * H.mossXSeed) % w, h * H.mossY + (i * H.mossYSeed % H.mossBand), H.mossR + i % H.mossSpread, 0, tau); x.fill(); }   /* sea moss near the water */
}, H.rockRepeat, 1);
const poolTex = () => canvasTex('pool', H.gateTex, H.gateTex, (x, w) => {
  const mid = w / 2;
  const gr = x.createRadialGradient(mid, mid, H.poolCore, mid, mid, mid); gr.addColorStop(0, `rgba(255,224,140,${H.poolAlpha})`); gr.addColorStop(H.poolStop, `rgba(255,214,110,${H.poolEdgeAlpha})`); gr.addColorStop(1, 'rgba(255,214,110,0)');
  x.fillStyle = gr; x.fillRect(0, 0, H.gateTex, H.gateTex); x.strokeStyle = `rgba(255,246,210,${H.poolLineAlpha})`; x.lineWidth = H.poolLine;
  for (let i = 0; i < H.poolCount; i++){ const a = (i * H.poolAngle) % tau, r = (i * H.poolSeed) % H.poolSpread; x.beginPath(); x.ellipse(mid + Math.cos(a) * r, mid + Math.sin(a) * r, H.poolRipple + i % H.poolVariation, H.poolHeight, 0, 0, tau); x.stroke(); }
});

function lighthouse(facing, glow){
  const g = new THREE.Group(); g.name = 'lighthouse';

  [[0, 0, 0, H.rockR], [H.rockAX, -H.rockAY, H.rockAZ, H.rockAR], [-H.rockBX, -H.rockBY, -H.rockBZ, H.rockBR], [H.rockCX, -H.rockCY, -H.rockCZ, H.rockCR]].forEach(([x, y, z, s], i) => { const r = add(g, new THREE.IcosahedronGeometry(s, H.rockDetail), mat({ map: rockTex(), color: i ? '#E6DED2' : '#ffffff', flatShading: true }), x, y, z); r.scale.set(H.rockScaleX, H.rockScaleY, 1); });
  /* stone plinth + a round step */
  add(g, new THREE.CylinderGeometry(H.plinthTop, H.plinthBase, H.plinthH, H.plinthSides), mat({ map: stoneTex() }), 0, H.plinthY, 0);
  add(g, new THREE.CylinderGeometry(H.stepTop, H.stepBase, H.stepH, H.towerSides), mat({ map: stoneTex(), color: '#F4EAD8' }), 0, H.stepY, 0);
  /* tower: four stone-course drums, coral / cream, slight taper, a cream lip between drums */
  for (let i = 0; i < H.towerDrums; i++){ const r0 = H.drumR - i * H.drumTaper, y = H.drumY + i * H.drumH;
    add(g, new THREE.CylinderGeometry(r0 - H.drumTaper, r0, H.drumH, H.towerSides), mat({ map: brick(i % 2 ? C.cream : C.coral) }), 0, y, 0);
    if (i) add(g, new THREE.TorusGeometry(r0 + H.drumLip, H.drumTube, H.gateTubeSides, H.towerSides), C.cream, 0, y - H.drumH / 2, 0).rotation.x = Math.PI / 2; }
  /* details turned towards the approaching boats: arched navy door, round windows that glow at night */
  const face = new THREE.Group(); face.rotation.y = facing; g.add(face);
  const ds = new THREE.Shape(); ds.moveTo(-H.archR, 0); ds.lineTo(-H.archR, H.archH); ds.absarc(0, H.archH, H.archR, Math.PI, 0, true); ds.lineTo(H.archR, 0); ds.closePath();
  add(face, new THREE.ExtrudeGeometry(ds, { depth: H.archD, bevelEnabled: true, bevelSize: H.archBevel, bevelThickness: H.archBevel, bevelSegments: H.gateBevelSteps }), C.navy, 0, H.archY, H.archZ);
  add(face, new THREE.SphereGeometry(H.knobGateR, H.gateBallSides, H.gateTubeSides), '#D9A441', H.knobGateX, H.knobGateY, H.knobGateZ);
  const winMat = glow({ color: '#FFE6A8', emissive: '#FFC94D' }, H.towerDay, H.towerNight);
  [[H.winLowY, H.winLowR, -H.winLowA], [H.winMidY, H.winMidR, H.winMidA], [H.winHighY, H.winHighR, -H.winHighA]].forEach(([y, r, a]) => {
    const w = add(face, new THREE.CircleGeometry(H.gateWinR, H.gateWinSides), winMat, Math.sin(a) * (r + H.gateWinOut), y, Math.cos(a) * (r + H.gateWinOut)); w.rotation.y = a;
    const rim = add(face, new THREE.TorusGeometry(H.gateRimR, H.gateRimTube, H.gateTubeSides, H.gateWinSides), C.navy, Math.sin(a) * (r + H.gateRimOut), y, Math.cos(a) * (r + H.gateRimOut)); rim.rotation.y = a; });
  /* The flared neck carries the gallery down to the last course of brick. */
  add(g, new THREE.CylinderGeometry(H.neckTop, H.neckBase, H.neckH, H.towerSides), mat({ map: brick(C.cream) }), 0, H.neckY, 0);
  for (let k = 0; k < H.corbels; k++){ const a = k / H.corbels * Math.PI * 2; add(g, new RoundedBoxGeometry(H.corbelW, H.corbelH, H.corbelD, H.gateBevelSteps, H.corbelR), C.cream, Math.cos(a) * H.corbelOut, H.corbelY, Math.sin(a) * H.corbelOut).rotation.y = -a; }
  /* gallery: navy deck, cream rail on little posts */
  add(g, new THREE.CylinderGeometry(H.galleryTop, H.galleryBase, H.galleryH, H.towerSides), C.navy, 0, H.galleryY, 0);
  add(g, new THREE.TorusGeometry(H.galleryR, H.galleryTube, H.gallerySides, H.plinthSides), C.cream, 0, H.galleryRailY, 0).rotation.x = Math.PI / 2;
  for (let k = 0; k < H.galleryPosts; k++){ const a = k / H.galleryPosts * Math.PI * 2; add(g, new THREE.CylinderGeometry(H.galleryPostR, H.galleryPostR, H.galleryPostH, H.gateTubeSides), C.cream, Math.cos(a) * H.galleryR, H.galleryPostY, Math.sin(a) * H.galleryR); }
  /* lantern room: glowing lens, bright bulb, cream frame posts, red cap, cream knob */
  add(g, new THREE.CylinderGeometry(H.lensR, H.lensR, H.lensH, H.lensSides), glow({ color: '#FFF0C2', emissive: C.glow, roughness: H.lensRough }, H.lensDay, H.lensNight), 0, H.lensY, 0);
  add(g, new THREE.CylinderGeometry(H.bulbR, H.bulbR, H.bulbH, H.bulbSides), glow({ color: '#ffffff', emissive: '#FFF6D8' }, H.bulbDay, H.bulbNight), 0, H.lensY, 0);
  for (let k = 0; k < H.lensPosts; k++){ const a = k / H.lensPosts * Math.PI * 2; add(g, new THREE.CylinderGeometry(H.lensPostR, H.lensPostR, H.lensPostH, H.gateTubeSides), C.cream, Math.cos(a) * H.lensPostOut, H.lensY, Math.sin(a) * H.lensPostOut); }
  add(g, new THREE.SphereGeometry(H.towerCapR, H.lensSides, H.towerCapRows, 0, Math.PI * 2, 0, Math.PI / 2), mat({ color: C.red, roughness: H.towerCapRough }), 0, H.towerCapY, 0).scale.y = H.towerCapScale;
  add(g, new THREE.SphereGeometry(H.finialR, H.bulbSides, H.gateBallSides), C.cream, 0, H.finialY, 0);
  return g;
}
function beam(from, to){
  const d = to.clone().sub(from), len = d.length(), geo = new THREE.ConeGeometry(H.beamR, len, H.beamSides, 1, true); geo.translate(0, -len / 2, 0);
  /* soft falloff along the beam: bright at the lamp, fading out at the far end, so it never reads as a hard wedge */
  const fade = canvasTex('beamFade', H.beamTex, H.gateTex / 2, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff'); gr.addColorStop(H.beamStop, '#777'); gr.addColorStop(1, '#000');  /* alphaMap reads the green channel: black = clear */ x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ alphaMap: fade, color: '#FFD36B', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  m.position.copy(from); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); return m;
}
function lanternBuoy(glow){
  const g = new THREE.Group(); g.name = 'buoy';
  add(g, new THREE.CylinderGeometry(H.buoyTop, H.buoyBase, H.buoyH, H.buoySides), C.red, 0, H.buoyY, 0);
  add(g, new THREE.CylinderGeometry(H.buoyBandR, H.buoyBandR, H.buoyBandH, H.buoySides), C.cream, 0, H.buoyBandY, 0);
  add(g, new THREE.CylinderGeometry(H.buoyLensR, H.buoyLensR, H.buoyLensH, H.buoyLensSides), glow({ color: '#FFF0C2', emissive: C.glow }, H.buoyDay, H.buoyNight), 0, H.buoyLensY, 0);
  for (let k = 0; k < H.buoyPosts; k++){ const a = k * tau / H.buoyPosts + H.buoyYaw; add(g, new THREE.CylinderGeometry(H.buoyPostR, H.buoyPostR, H.buoyPostH, H.gateTubeSides), C.navy, Math.cos(a) * H.buoyLensR, H.buoyLensY, Math.sin(a) * H.buoyLensR); }
  add(g, new THREE.ConeGeometry(H.buoyCapR, H.buoyCapH, H.buoyLensSides), C.red, 0, H.buoyCapY, 0);
  add(g, new THREE.TorusGeometry(H.buoyRingR, H.buoyRingTube, H.gateTubeSides, H.buoyLensSides), C.navy, 0, H.buoyRingY, 0); return g;
}

export function buildSeaGate({ halfWidth = H.gateHalfWidth, night = 0 } = {}){
  const g = new THREE.Group(), radius = halfWidth * H.gateRadius, beams = [], buoys = [], lights = [], glass = [];
  g.name = 'seaGate';
  // Night fog ends before the gate. Keep the lights visible from the dock.
  const glow = (props, day, dark) => { const m = mat({ ...props, fog: false }); glass.push({ m, day, dark }); return m; };
  const lamp = (parent, y, power, range, decay) => {
    const light = new THREE.PointLight('#FFC96B', 0, range, decay);
    light.position.y = y; parent.add(light); lights.push({ light, power });
  };
  for (const s of [-1, 1]){
    const tower = lighthouse(Math.atan2(-1, -s), glow), z = s * (halfWidth + H.towerOffset);
    tower.position.z = z; g.add(tower); lamp(tower, H.beamY, H.towerLight, H.towerRange, H.towerDecay);
    const b = beam(new THREE.Vector3(0, H.beamY, z), new THREE.Vector3(H.beamEndX, H.beamEndY, -s * halfWidth * H.beamCross));
    beams.push(b); g.add(b);
    // Flare outside the towers so even the nearest lantern never hides the lighthouse.
    for (let i = 0; i < H.buoyCount; i++){
      const q = lanternBuoy(glow); q.position.set(-H.buoyStart - i * H.buoySpacing, 0, s * (halfWidth + H.buoyOffset + i * H.buoyFlare));
      q.userData.ph = i + s; buoys.push(q); g.add(q);
      if (i % H.buoyLightStep === 0) lamp(q, H.buoyLightY, H.buoyLight, H.buoyRange, H.buoyDecay);
    }
  }
  // The full circle kids see from the deck is the boat trigger.
  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius, H.poolSides), new THREE.MeshBasicMaterial({ map: poolTex(), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = H.poolY; pool.renderOrder = H.poolOrder; g.add(pool);
  let level, time = 0;
  const pulse = () => beams.forEach((b, i) => b.material.opacity = THREE.MathUtils.lerp(H.beamDay, H.beamNight, level) + H.beamPulse * Math.sin(time * H.beamRate + i * H.beamPhase));
  const setNight = n => {
    if (level === n * H.gateNightGlow) return;
    level = n * H.gateNightGlow;
    for (const { m, day, dark } of glass) m.emissiveIntensity = THREE.MathUtils.lerp(day, dark, level);
    for (const { light, power } of lights) light.intensity = power * level;
    pulse();
  };
  const update = t => {
    time = t; pulse(); pool.rotation.z = t * H.poolRate;
    for (const q of buoys){
      q.position.y = Math.sin(t * H.buoyBobRate + q.userData.ph) * H.buoyBob;
      q.rotation.z = Math.sin(t * H.buoyRollRate + q.userData.ph) * H.buoyRoll;
    }
  };
  const dispose = () => {
    g.removeFromParent();
    g.traverse(o => { o.geometry?.dispose(); if (o.material && !o.material.bumpMap) o.material.dispose(); if (o.isLight) o.dispose(); });
  };
  g.userData = { update, setNight, dispose, radius, boatOnly: true }; setNight(night); update(0); return g;
}
