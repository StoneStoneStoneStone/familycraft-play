// The warp cube (owner 2026-12-10): a save/warp point like Ragnarok's, look B+ (design/warp-cube/preview-b.html).
// An octagon stone dais with a glowing rune ring, four crystal posts and a rounded teal glass cube that floats and turns.
// It answers the player: the nearer they are, the brighter it glows, the faster it turns, the louder its soft hum.
// Teal only for its magic (from the intro teaser): glass #3CCFE0, edge #48F2E4, deep #0E7F9C. Never purple.
// No bloom in the game, so the glow is additive shaders + emissive; numbers kept low so it never washes out to white (owner round 3).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clay, roundBox, shadowAll } from '../fx/materials.js';
import { TUNING } from '../data/tuning.js';

const HEX = { glass: '#3CCFE0', edge: '#48F2E4', deep: '#0E7F9C', light: '#52E6E0' };
const C = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, new THREE.Color(v)]));
const SIZE = .62, CUBE_Y = 1.22;
let GLOW = null;
function glowTex(){ if (GLOW) return GLOW; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return GLOW = new THREE.CanvasTexture(c); }
const add = (p, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); p.add(m); return m; };
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const RING_FS = `uniform float uTime, uGlow; uniform vec3 uCol; varying vec2 vUv;
  float band(float r, float c, float w){ return smoothstep(w, 0., abs(r - c)); }
  void main(){ vec2 p = vUv - .5; float r = length(p) * 2., a = atan(p.y, p.x);
    float outer = band(r, .93, .025), inner = band(r, .62, .018);
    float cell = fract((a + uTime * .35) / 6.28318 * 12.), dash = step(.2, cell) * step(cell, .8) * band(r, .78, .035);
    float c8 = fract((a - uTime * .55) / 6.28318 * 8.) - .5, rune = smoothstep(.09, .05, max(abs(c8) * 2.4, abs(r - .45) * 3.));
    float pulse = .75 + .25 * sin(uTime * 2.2 - r * 6.), fill = (1. - smoothstep(0., .95, r)) * .12;
    float v = (outer + inner * .9 + dash * .8 + rune * .9) * pulse + fill;
    gl_FragColor = vec4(uCol * (.9 + .9 * uGlow) * v * (.3 + .6 * uGlow), 1.); }`;
const COL_FS = `uniform float uTime, uFade; uniform vec3 uCol; varying vec2 vUv;
  void main(){ float y = vUv.y; float a = pow(1. - y, 2.2) * (.55 + .45 * sin(y * 26. - uTime * 3.)) * (.6 + .4 * sin(vUv.x * 6.28318 * 6. + uTime));
    gl_FragColor = vec4(uCol * .3 * a * uFade, 1.); }`;
const GLASS_VS = `uniform float uSize; varying vec3 vN, vV, vP; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position / uSize; gl_Position = projectionMatrix * mv; }`;
const GLASS_FS = `uniform float uTime, uGlow, uBack; uniform vec3 uGlass, uDeep, uEdge, uTop; varying vec3 vN, vV, vP;
  void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = pow(1. - abs(dot(n, v)), 2.4), y = clamp(vP.y + .5, 0., 1.);
    vec3 base = mix(uDeep, uGlass, smoothstep(0., .7, y)); base = mix(base, uTop, smoothstep(.65, 1., y) * .35);
    float spec = pow(max(dot(n, normalize(vec3(-.35, .75, .55))), 0.), 60.) * 1.6 + pow(max(dot(n, normalize(vec3(.6, .2, .8))), 0.), 30.) * .4;
    float s = fract((vP.x + vP.y * .6 + vP.z * .3) * .9 - uTime * .18), sheen = smoothstep(0., .06, s) * smoothstep(.16, .06, s);
    vec3 col = base * (.62 + .18 * uGlow) + uEdge * f * (.45 + .55 * uGlow) + vec3(spec) * .7 + uTop * sheen * .18;
    float alpha = clamp(.38 + .45 * f + spec * .35 + sheen * .1, 0., 1.);
    if (uBack > .5){ col = base * (.35 + .4 * uGlow) + uEdge * f * .6; alpha = .16 + .3 * f; }
    gl_FragColor = vec4(col, alpha); }`;

export class WarpCube {
  /* at: world position of the ground under the cube's centre */
  constructor(game, at){
    this.g = game; this.t = 0; this.ang = .6; this.touched = 0; this.near = 0; this.sparkT = 0;
    const root = this.group = new THREE.Group(); root.name = 'warp cube'; root.position.set(at.x, at.y, at.z); game.scene.add(root);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    /* the dais: two octagon tiers of chunky stones with small gaps, a dark slate floor so the ring reads, moss, a front step */
    const stoneA = clay('#EDE2CC'), stoneB = clay('#E2D4B8'), stoneC = clay('#D5C4A3'), moss = clay('#7DBE5C'), mossD = clay('#63A84A');
    const ped = new THREE.Group(); root.add(ped);
    for (let i = 0; i < 8; i++){ const a = i / 8 * Math.PI * 2, h = .2 + (i % 3) * .012;
      add(ped, new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.06, h, 1, 1, false, a + .012, Math.PI / 4 - .024), [stoneA, stoneB, stoneC][i % 3]), 0, h / 2, 0); }
    add(ped, new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .2, 8), stoneC), 0, .1, 0);
    add(ped, new THREE.Mesh(roundBox(.72, .1, .3, .03), stoneB), 0, .05, 1.12);
    for (let i = 0; i < 8; i++){ const a = i / 8 * Math.PI * 2;
      add(ped, new THREE.Mesh(new THREE.CylinderGeometry(.8, .84, .16, 1, 1, false, a + .015, Math.PI / 4 - .03), [stoneB, stoneA, stoneA][i % 3]), 0, .28, 0); }
    add(ped, new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .16, 8), stoneA), 0, .28, 0);
    add(ped, new THREE.Mesh(new THREE.CylinderGeometry(.68, .68, .03, 32), clay('#5E7F80')), 0, .37, 0);
    for (const [a, r, y, w] of [[.4, .93, .2, .16], [.55, .9, .2, .1], [2.3, .94, .2, .14], [3.9, .92, .2, .15], [4.05, .9, .2, .09], [5.3, .76, .36, .11], [1.2, .75, .36, .1]]){
      const m = add(ped, new THREE.Mesh(roundBox(w, .035, w * .8, .015), rnd() > .5 ? moss : mossD), Math.cos(a) * r, y + .012, Math.sin(a) * r); m.rotation.y = -a; }
    this.crystalMat = new THREE.MeshStandardMaterial({ color: C.edge, emissive: C.edge, emissiveIntensity: 1, roughness: .2, toneMapped: false }); this.crystals = [];
    for (let i = 0; i < 4; i++){ const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * .86, z = Math.sin(a) * .86;
      add(ped, new THREE.Mesh(roundBox(.22, .3, .22, .05), stoneB), x, .5, z); add(ped, new THREE.Mesh(roundBox(.26, .06, .26, .025), stoneC), x, .66, z);
      const cr = add(ped, new THREE.Mesh(new THREE.OctahedronGeometry(.075, 0), this.crystalMat), x, .82, z); cr.scale.y = 1.4; this.crystals.push(cr); }
    const leaf = clay('#5FA64C'), leaf2 = clay('#78bf55'), petals = [clay('#FFD34D'), clay('#FFFFFF'), clay('#FF9C7A')], stem = clay('#4f9a3e');
    for (let i = 0; i < 22; i++){ const a = rnd() * Math.PI * 2, r = 1.12 + rnd() * .4; if (Math.abs(Math.cos(a)) < .3 && Math.sin(a) > .7) continue;
      const t = add(ped, new THREE.Mesh(roundBox(.1, .08 + rnd() * .06, .04, .015), rnd() > .5 ? leaf : leaf2), Math.cos(a) * r, .07, Math.sin(a) * r); t.rotation.set(0, rnd() * 3, (rnd() - .5) * .4); }
    for (const [a, r] of [[.6, 1.3], [1.9, 1.25], [2.7, 1.4], [3.6, 1.3], [4.4, 1.22], [5.6, 1.35]]){ const x = Math.cos(a) * r, z = Math.sin(a) * r;
      add(ped, new THREE.Mesh(new THREE.BoxGeometry(.02, .12, .02), stem), x, .06, z); add(ped, new THREE.Mesh(roundBox(.08, .04, .08, .015), petals[Math.floor(rnd() * 3)]), x, .13, z); }
    shadowAll(ped);
    /* rune ring, ground light, light column */
    this.ringU = { uTime: { value: 0 }, uGlow: { value: .3 }, uCol: { value: C.edge } };
    const ring = add(root, new THREE.Mesh(new THREE.CircleGeometry(.66, 48), new THREE.ShaderMaterial({ uniforms: this.ringU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS, fragmentShader: RING_FS })), 0, .388, 0);
    ring.rotation.x = -Math.PI / 2;
    this.pool = add(root, new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), new THREE.MeshBasicMaterial({ map: glowTex(), color: C.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .05 })), 0, .03, 0);
    this.pool.rotation.x = -Math.PI / 2;
    this.colU = { uTime: { value: 0 }, uFade: { value: 0 }, uCol: { value: C.edge } };
    add(root, new THREE.Mesh(new THREE.CylinderGeometry(.5, .6, 2.6, 24, 1, true), new THREE.ShaderMaterial({ uniforms: this.colU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: VS, fragmentShader: COL_FS })), 0, 1.68, 0);
    /* the cube: back faces, white-teal core, six cubelets, front glass */
    const cubeRoot = this.cubeRoot = add(root, new THREE.Group(), 0, CUBE_Y, 0), spin = this.spin = new THREE.Group(); cubeRoot.add(spin); spin.rotation.set(.5, 0, .34);
    const glassU = this.glassU = { uTime: { value: 0 }, uGlow: { value: .3 }, uGlass: { value: C.glass }, uDeep: { value: C.deep }, uEdge: { value: C.edge }, uTop: { value: new THREE.Color('#C8F8F4') }, uSize: { value: SIZE }, uBack: { value: 0 } };
    const geo = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 3, SIZE * .11);
    const back = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...glassU, uBack: { value: 1 } }, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false, side: THREE.BackSide })); back.renderOrder = 1; spin.add(back);
    this.coreMat = new THREE.MeshStandardMaterial({ color: '#9FF2EA', emissive: '#7FE8E0', emissiveIntensity: 1, toneMapped: false });
    this.core = new THREE.Mesh(new RoundedBoxGeometry(.2, .2, .2, 2, .03), this.coreMat); this.core.renderOrder = 2; spin.add(this.core);
    this.bitMat = new THREE.MeshStandardMaterial({ color: C.edge, emissive: C.edge, emissiveIntensity: 1, toneMapped: false }); this.bits = [];
    for (let i = 0; i < 6; i++){ const b = new THREE.Mesh(new THREE.BoxGeometry(.045, .045, .045), this.bitMat); b.renderOrder = 2; b.userData = { a: i / 6 * Math.PI * 2, r: .17 + (i % 2) * .04, y: (i % 3 - 1) * .08 }; spin.add(b); this.bits.push(b); }
    const front = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: glassU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false })); front.renderOrder = 3; spin.add(front);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: C.light, transparent: true, opacity: .05, blending: THREE.AdditiveBlending, depthWrite: false })); this.halo.renderOrder = 4; cubeRoot.add(this.halo);
    this.light = new THREE.PointLight(C.light, .3, 3.6, 1.6); cubeRoot.add(this.light);
    /* rising motes */
    const N = this.N = 36; this.mPos = new Float32Array(N * 3); this.mAlpha = new Float32Array(N); this.seeds = [...Array(N)].map(() => ({ a: rnd() * 6.28, r: .25 + rnd() * .45, s: .18 + rnd() * .3, o: rnd() }));
    const mg = this.mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(this.mPos, 3)); mg.setAttribute('alpha', new THREE.BufferAttribute(this.mAlpha, 1));
    this.motes = add(root, new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: { uCol: { value: C.edge }, uMap: { value: glowTex() }, uPx: { value: Math.min(devicePixelRatio || 1, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float alpha; varying float vA; uniform float uPx; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = 34. * uPx / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCol; uniform sampler2D uMap; varying float vA; void main(){ float t = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(uCol * .9 * t * vA, 1.); }` })));
    this.motes.frustumCulled = false;
    /* touch shockwave */
    this.wave = add(root, new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48), new THREE.MeshBasicMaterial({ color: C.edge, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), 0, .4, 0);
    this.wave.rotation.x = -Math.PI / 2;
  }
  /* screen-space tap test around the cube and dais (like the islanders' hit box, npc.js) */
  hit(sx, sy){ const cam = this.g.camera, v = new THREE.Vector3(); this.cubeRoot.getWorldPosition(v); v.project(cam); if (v.z > 1) return false;
    const fx = (v.x * .5 + .5) * innerWidth, fy = (-v.y * .5 + .5) * innerHeight, p = this.group.position, b = new THREE.Vector3(p.x, p.y, p.z).project(cam), by = (-b.y * .5 + .5) * innerHeight;
    const h = Math.max(30, by - fy) * 1.3; return Math.abs(sx - fx) < h * .7 && sy > fy - h * .6 && sy < by + h * .1; }
  touch(){ this.touched = 1; this.sound('touch'); }
  saved(){ this.touched = .7; this.sound('saved'); }
  /* near: 0..1 from warp-logic glowNear */
  update(dt, t, near){
    const T = TUNING.warpCube; this.near = near; this.touched = Math.max(0, this.touched - dt / .7); const touched = this.touched;
    const night = (this.g.day && this.g.day.night) || 0, glow = .2 + .6 * near + touched * .5;
    this.glassU.uTime.value = t; this.glassU.uGlow.value = glow; this.ringU.uTime.value = t; this.ringU.uGlow.value = glow;
    this.colU.uTime.value = t; this.colU.uFade.value = Math.min(1, Math.max(0, (near - .45) / .55)) * (night ? .9 : .55) + touched * .5;
    this.ang += THREE.MathUtils.degToRad(T.spinDegPerSec * (1 + .8 * near + 4 * touched)) * dt; this.spin.rotation.y = this.ang;
    this.cubeRoot.position.y = CUBE_Y + Math.sin(t / T.bobPeriodSec * Math.PI * 2) * T.bobHeight + touched * .06;
    this.core.rotation.set(t * .3, -t * .5, 0); this.coreMat.emissiveIntensity = .5 + .7 * glow;
    for (const b of this.bits){ const u = b.userData, a = u.a - t * 1.1; b.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 2 + u.a) * .02, Math.sin(a) * u.r); b.rotation.set(t, t * .7, 0); }
    this.bitMat.emissiveIntensity = .6 + .9 * glow;
    this.halo.material.opacity = (night ? .14 : .03) + .08 * glow; this.halo.scale.setScalar(SIZE * (2.2 + glow + touched * 2));
    this.light.intensity = (night ? .7 : .2) + T.lightMax * (glow - .2) / 1.3; this.pool.material.opacity = (night ? .22 : .04) + .1 * glow;
    this.crystalMat.emissiveIntensity = .5 + glow; this.crystals.forEach((c, i) => { c.position.y = .82 + Math.sin(t * 1.6 + i * 1.6) * .03; c.rotation.y = t * .8 + i; });
    for (let i = 0; i < this.N; i++){ const s = this.seeds[i], p = (t * s.s + s.o) % 1, a = s.a + t * .4 + p * 1.5, r = s.r * (1 - p * .4) * (1 + touched * 1.4);
      this.mPos[i * 3] = Math.cos(a) * r; this.mPos[i * 3 + 1] = .4 + p * (1.7 + touched); this.mPos[i * 3 + 2] = Math.sin(a) * r;
      this.mAlpha[i] = Math.sin(p * Math.PI) * (i / this.N < .25 + .75 * near || touched > 0 ? 1 : 0) * (.2 + .6 * Math.min(glow, 1)); }
    this.mg.attributes.position.needsUpdate = true; this.mg.attributes.alpha.needsUpdate = true;
    this.wave.material.opacity = touched * .7; this.wave.scale.setScalar(.3 + (1 - touched) * 2.2);
    this.hum(near, touched, dt);
  }
  /* ---- sound: a soft hum that follows how near you are, little tings, a glass touch with three bells, four bells when saved ---- */
  audio(){ const S = this.g.sound; if (!S.on || !S.ctx || !S.master) return null; if (this.A) return this.A;
    const c = S.ctx, A = this.A = { c, out: S.master, g: c.createGain(), buf: [] }; A.g.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    for (const [f, v] of [[196, .5], [293.7, .35], [393.2, .18]]){ const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start(); }
    const lfo = c.createOscillator(), lg = c.createGain(), amp = c.createGain(); lfo.frequency.value = .45; lg.gain.value = .25; amp.gain.value = .75; lfo.connect(lg); lg.connect(amp.gain); lfo.start(); lp.connect(amp); amp.connect(A.g); A.g.connect(A.out);
    const base = new URL('../../audio/sfx/', import.meta.url);
    [0, 1].forEach(i => fetch(new URL(`warp-glass-${i}.wav`, base)).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(d => { A.buf[i] = d; }).catch(() => {}));
    return A; }
  bell(A, f, at, vol = .1, dur = 1.2){ const c = A.c; for (const [m, v] of [[1, 1], [2.01, .35], [3.98, .12]]){ const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * m;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * v, at + .008); g.gain.exponentialRampToValueAtTime(.0005, at + dur / m); o.connect(g); g.connect(A.out); o.start(at); o.stop(at + dur + .05); } }
  glass(A, i, at, rate, vol){ const b = A.buf[i]; if (!b) return; const s = A.c.createBufferSource(), g = A.c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(A.out); s.start(at); }
  hum(near, touched, dt){ const A = this.audio(); if (!A) return; const T = TUNING.warpCube, c = A.c;
    A.g.gain.setTargetAtTime(near > 0 ? T.humVol * (.2 + .8 * near) + .05 * touched : 0, c.currentTime, .12);
    if (near > .35 && (this.sparkT -= dt) <= 0){ this.sparkT = .5 + Math.random() * .6; this.bell(A, 1568 * (1 + Math.random() * .3), c.currentTime, .025 * near, .5); } }
  sound(kind){ const A = this.audio(); if (!A) return; const at = A.c.currentTime;
    if (kind === 'touch'){ this.glass(A, 0, at, 1.35, .55); [659.3, 830.6, 987.8].forEach((f, i) => this.bell(A, f, at + .05 + i * .07, .1, 1.1)); }
    if (kind === 'saved'){ [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.bell(A, f, at + .08 + i * .09, .09, 1.6)); this.glass(A, 1, at + .4, 1.8, .25); } }
  dispose(){ this.group.removeFromParent(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); if (this.A){ this.A.g.gain.value = 0; this.A.g.disconnect(); this.A = null; } }
}
