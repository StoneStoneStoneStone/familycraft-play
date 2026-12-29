// Rain (owner 2026-12-16: "สุ่มวันฝนตก บางวันจะได้ไม่ต้องรดน้ำต้นไม้"; 2026-12-17: show several artsy rain looks in the real game to pick from).
// Light on phones: one instanced mesh of drops that live in a box round the player; the vertex shader makes them fall and wraps them
// round the player, so nothing is moved on the CPU. ~60 splash rings on the ground are the only CPU work.
// Looks (TUNING.rain.style, or ?rain=1..5 to try): 1 soft streaks, 2 painted ink dashes, 3 clay beads, 4 folded-paper drops, 5 glitter rain.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { SEA } from '../physics/body.js';
import { rainy } from './weather.js';
import { i18n } from '../core/i18n.js';
import { BLOCK } from './voxel.js';

export const RAIN_DEFAULT = { chance: .35, firstDay: 2, sound: .5, style: 1, drops: 1300, radius: 11, height: 12, speed: 1, slant: .18, alpha: 1, splashes: 90, sky: .6, sun: .55, fog: .3, fade: 4 };
const R = () => Object.assign({}, RAIN_DEFAULT, TUNING.rain || {});
// per look: geometry mode (0 billboard quad, 1 bead, 2 spinning paper), streak length, width, fall speed (cells/s), colour, how many of the drops show
const LOOKS = {
  1: { mode: 0, len: .6, wid: .04, fall: 13, col: '#eef8ff', part: 1 },
  2: { mode: 0, len: .28, wid: .06, fall: 10, col: '#e9f6ff', part: .55 },
  3: { mode: 1, len: .16, wid: .13, fall: 7, col: '#8fd4ff', part: .3 },
  4: { mode: 2, len: .22, wid: .17, fall: 4.2, col: '#bfe0f0', part: .4 },
  5: { mode: 0, len: .16, wid: .16, fall: 5, col: '#fff2c4', part: .45 }
};

const DROP_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uR, uH, uFall, uSlant, uLen, uWid, uPart; uniform int uMode; uniform vec3 uCenter;
varying vec2 vUv; varying float vA; varying vec3 vN; varying float vSeed;
void main(){
  float R2 = uR * 2.;
  vec3 c;
  c.x = uCenter.x + (fract(aSeed.x - uCenter.x / R2) - .5) * R2;
  c.z = uCenter.z + (fract(aSeed.z - uCenter.z / R2) - .5) * R2;
  float fall = fract(aSeed.y - uTime * uFall * (.85 + .3 * aSeed.w) / uH);
  c.y = uCenter.y - 2. + fall * uH;
  c.x += (c.y - uCenter.y) * uSlant;
  vec3 p; vN = vec3(0., 0., 1.);
  if (uMode == 0){
    vec3 toCam = normalize(vec3(cameraPosition.x - c.x, 0., cameraPosition.z - c.z));
    vec3 right = vec3(toCam.z, 0., -toCam.x);
    vec3 up = normalize(vec3(uSlant, 1., 0.));
    p = c + right * position.x * uWid + up * position.y * uLen;
  } else if (uMode == 1){
    vec3 bp = position; bp.y += bp.y > 0. ? bp.y * 1.2 : 0.; bp.xz *= bp.y > 0. ? 1. - bp.y * 1.3 : 1.; p = c + bp * vec3(uWid, uLen, uWid); vN = normalize(mat3(viewMatrix) * normalize(normal * vec3(1., .6, 1.)));
  } else {
    float a = uTime * (1.5 + aSeed.w * 2.) + aSeed.w * 6.28;
    vec2 d = vec2(cos(a), sin(a));
    p = c + vec3(d.x * position.x * uWid, position.y * uLen + sin(uTime * 3. + aSeed.w * 9.) * .05, d.y * position.x * uWid);
    vN = normalize(vec3(-d.y, .25, d.x));
    c.x += sin(uTime * 2. + aSeed.w * 7.) * .15;
  }
  vec4 mv = viewMatrix * vec4(p, 1.);
  float far = length(c.xz - uCenter.xz);
  vA = smoothstep(uR, uR * .55, far) * smoothstep(0., .06, fall) * smoothstep(1., .92, fall) * smoothstep(2.4, 4.5, -mv.z) * step(aSeed.w, uPart);
  vUv = uv; vSeed = aSeed.w;
  gl_Position = projectionMatrix * mv;
}`;
const DROP_FRAG = /* glsl */`
uniform int uStyle; uniform vec3 uCol; uniform float uAlpha, uLight, uTime, uNight;
varying vec2 vUv; varying float vA; varying vec3 vN; varying float vSeed;
void main(){
  vec2 q = vUv - .5; float a = 0.; vec3 col = uCol;
  if (uStyle == 1){ a = (1. - abs(q.x) * 2.) * smoothstep(-.5, .3, -q.y) * .85; }
  else if (uStyle == 2){
    float d = length(vec2(q.x * 2., max(abs(q.y) - .3, 0.) * 3.)); a = step(d, .9) * .9;
    col = mix(vec3(.45, .72, .92), vec3(1.), step(d, .45));
  } else if (uStyle == 3){
    vec3 L = normalize(vec3(.4, .8, .5)); float df = .55 + .45 * max(dot(vN, L), 0.); float sp = pow(max(dot(reflect(-L, vN), vec3(0., 0., 1.)), 0.), 18.);
    col = uCol * df + vec3(sp) * .9 + vec3(.12); a = .95;
  } else if (uStyle == 4){
    vec2 t = vec2(q.x, q.y + .12); float body = step(length(t), .3); float tip = step(abs(q.x) * 1.8 + (q.y - .12) * 1.25, .38) * step(-.05, q.y) * step(q.y, .5);
    a = max(body, tip); col = mix(vec3(.96, .91, .8), uCol, .55) * (q.x < 0. ? .85 : 1.02); col = mix(col, vec3(.55, .42, .3), step(abs(q.x), .012) * .5);
  } else {
    float tw = .5 + .5 * sin(uTime * 9. + vSeed * 60.); vec2 aq = abs(q) * 2.; float star = max(1. - (aq.x * 7. + aq.y), 1. - (aq.y * 7. + aq.x)); a = clamp(star * 1.6, 0., 1.) * (.25 + .75 * tw) + smoothstep(.25, 0., length(q)) * .6;
    col = mix(uCol, vec3(.7, .9, 1.), uNight);
  }
  float lit = uStyle == 5 ? max(uLight, .9) : uLight;
  gl_FragColor = vec4(col * lit, a * vA * uAlpha);
  if (gl_FragColor.a < .01) discard;
}`;
const RING_FRAG = /* glsl */`
uniform int uStyle; uniform vec3 uCol; uniform float uLight;
varying vec2 vUv; varying float vPh;
void main(){
  vec2 q = (vUv - .5) * 2.; float r = length(q), ph = vPh, a = 0.; vec3 col = uCol;
  if (uStyle == 3){ float w = .18; a = smoothstep(w, 0., abs(r - (.3 + ph * .5))) * step(ph, .7);
    float ang = atan(q.y, q.x); a = max(a, step(r, .14 + ph * .2) * step(.5, fract(ang * 1.27)) * step(ph, .35) * 0.); }
  else if (uStyle == 4){ float ang = atan(q.y, q.x); float star = .25 + ph * .45 + .12 * cos(ang * 5.); a = step(r, star) * step(star - .14, r) * (1. - ph); col = vec3(.95, .92, .84); }
  else if (uStyle == 2){ a = (step(abs(r - ph * .9), .05) + step(abs(r - ph * .55), .04)) * (1. - ph); col = vec3(1.); }
  else { a = smoothstep(.12, 0., abs(r - ph * .95)) * (1. - ph); }
  float lit = uStyle == 5 ? max(uLight, .9) : uLight;
  gl_FragColor = vec4(col * lit, clamp(a, 0., 1.) * .85);
  if (gl_FragColor.a < .01) discard;
}`;
const RING_VERT = /* glsl */`
attribute float aPh; varying vec2 vUv; varying float vPh;
void main(){ vUv = uv; vPh = aPh; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`;

export class Rain {
  constructor(game){ this.g = game; this.w = 0; this.want = 0; this.t = 0; this.style = 0; this.mesh = null; this.rings = null;
    const q = new URLSearchParams(location.search).get('rain'); this.forced = q ? Math.min(5, Math.max(1, +q || 1)) : 0; if (this.forced) this.w = 1; }
  set(on){ this.want = on ? 1 : 0; }
  // today's weather from the island day (same on every device); a short sign at the start of a rainy day, then a fun fact
  today(){ const d = this.g.day; return !!(d && d.on && rainy(d.d, R())); }
  tell(dt){ const g = this.g, d = g.day; if (!g.hud || !d) return;
    if (this.want && this.w > .6 && this.toldD !== d.d){   /* only once the rain is visible */ this.toldD = d.d; this.factT = 6; g.hud.say(i18n.t('rain_day'), 5000); }
    if (this.factT > 0 && (this.factT -= dt) <= 0) g.hud.say(i18n.t('rain_fact'), 6500, { icon: 'img/ui/fact-bulb.png', fact: true }); }
  // rain waters every planted cell and keeps it wet while it rains; growth runs on the room owner's device, so only it waters and shares
  soak(dt){ const g = this.g, F = g.farm, W = g.world; if (!F || !W || this.w < .5 || (g.net && g.net.guest) || (this.soakT = (this.soakT || 0) - dt) > 0) return; this.soakT = 1;
    for (const c of F.crops.values()){ const b = W.get(c.x, c.y, c.z); if (b === BLOCK.farmland){ if (F.water(c.x, c.y, c.z)) F.share(c.x, c.y, c.z, 'water'); } else if (b === BLOCK.farmwet) F.wet.set(F.key(c.x, c.y, c.z), TUNING.crops.wetSec); } }
  build(style){
    this.dispose(); const C = R(), L = LOOKS[style] || LOOKS[1], n = Math.max(50, C.drops | 0);
    const base = L.mode === 1 ? new THREE.SphereGeometry(.5, 8, 6) : new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv; if (base.attributes.normal) geo.attributes.normal = base.attributes.normal;
    const seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); geo.instanceCount = n;
    this.u = { uTime: { value: 0 }, uR: { value: C.radius }, uH: { value: C.height }, uFall: { value: L.fall * C.speed }, uSlant: { value: C.slant }, uLen: { value: L.len }, uWid: { value: L.wid }, uPart: { value: L.part },
      uMode: { value: L.mode }, uCenter: { value: new THREE.Vector3() }, uStyle: { value: style }, uCol: { value: new THREE.Color(L.col) }, uAlpha: { value: 0 }, uLight: { value: 1 }, uNight: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: style === 5 ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.g.scene.add(this.mesh);
    const m = Math.max(0, C.splashes | 0); this.splash = [];
    if (m){ const rg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ph = new Float32Array(m); rg.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
      const rm = new THREE.ShaderMaterial({ uniforms: { uStyle: this.u.uStyle, uCol: { value: new THREE.Color(style === 3 ? '#9ad6f7' : '#e8f5ff') }, uLight: this.u.uLight }, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: style === 5 ? THREE.AdditiveBlending : THREE.NormalBlending });
      this.rings = new THREE.InstancedMesh(rg, rm, m); this.rings.frustumCulled = false; this.rings.renderOrder = 4; this.g.scene.add(this.rings);
      for (let i = 0; i < m; i++) this.splash.push({ x: 0, y: -99, z: 0, p: Math.random(), s: 1 }); }
    this.style = style;
  }
  dispose(){ for (const o of [this.mesh, this.rings]) if (o){ o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } this.mesh = this.rings = null; }
  // the wet amount darkens the sky and softens the sun: called from Clock.apply on the sampled colours, so it never adds up frame after frame
  tint(S){ const w = this.w; if (w <= 0) return; const C = R(), c = new THREE.Color(S.sky), n = this.g.day?.night || 0, grey = new THREE.Color('#9db2c2').lerp(new THREE.Color('#0e1a3a'), n), k = C.sky * w * (1 - n * .5);   /* rainy night stays deep navy, never grey (owner 2026-12-04 night rule) */
    S.sky = c.lerp(grey, k).getHex(); S.hs = new THREE.Color(S.hs).lerp(new THREE.Color('#d4dee6'), k).getHex(); S.k *= 1 - C.sun * w; S.near *= 1 - C.fog * w; S.far *= 1 - C.fog * w * .6; }
  update(dt){
    const C = R(), g = this.g; if (!this.forced) this.want = this.today() ? 1 : 0; const on = this.forced ? 1 : this.want; this.tell(dt); this.soak(dt);
    const w0 = this.w; this.w += Math.max(-dt / C.fade, Math.min(dt / C.fade, on - this.w)); if (Math.abs(this.w - w0) > 1e-4 && g.day) g.day.apply();
    if (this.w <= 0){ if (this.mesh) this.dispose(); return; }
    const style = this.forced || C.style || 1; if (!this.mesh || style !== this.style) this.build(style);
    const P = g.player && g.player.body; if (!P) return; this.t += dt;
    const night = g.day && g.day.on ? g.day.night : 0;
    Object.assign(this.u.uTime, { value: this.t }); this.u.uCenter.value.set(P.x, P.y, P.z); this.u.uAlpha.value = this.w * C.alpha; this.u.uLight.value = 1 - night * .62; this.u.uNight.value = night;
    if (this.rings){ const W = g.world, M = new THREE.Matrix4(), at = this.rings.geometry.attributes.aPh, rad = Math.min(C.radius, 9);
      for (let i = 0; i < this.splash.length; i++){ const s = this.splash[i]; s.p += dt * (this.style === 3 ? 2.2 : 1.6);
        if (s.p >= 1){ s.p = 0; s.x = P.x + (Math.random() * 2 - 1) * rad; s.z = P.z + (Math.random() * 2 - 1) * rad; const [cx, , cz] = W.cellOf(s.x, 0, s.z);
          const top = cx >= 0 && cz >= 0 && cx < W.N && cz < W.N ? W.top(cx, cz) : 0; s.y = (top < SEA ? SEA : top) + .03; s.s = (this.style === 4 ? .45 : this.style === 3 ? .4 : .28) + Math.random() * .22; if (Math.random() > this.w) s.y = -99; }
        M.makeScale(s.s, 1, s.s).setPosition(s.x, s.y, s.z); this.rings.setMatrixAt(i, M); at.array[i] = s.p; }
      this.rings.instanceMatrix.needsUpdate = true; at.needsUpdate = true; }
  }
}
