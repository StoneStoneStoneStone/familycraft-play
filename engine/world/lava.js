// Liquid lava (owner 2026-12-09: "it should look like molten lava that flows all the time, now it looks like blocks").
// The lava cells keep an unseen solid block to stand on (voxel.js 'lava'); on top of it this draws ONE glowing liquid surface.
// Each corner of the surface takes the lowest lava level that meets there, so the stream slopes smoothly from step to step
// like a river running downhill instead of stacking cubes. It is shaded in world space so cells join with no edges:
// hot yellow-orange melt with dark crust plates drifting down the stream, turning into fast pouring streaks where it is steep.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

const NOISE = `
float lvH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lvN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(lvH(i), lvH(i + vec2(1., 0.)), f.x), mix(lvH(i + vec2(0., 1.)), lvH(i + vec2(1.)), f.x), f.y); }
float lvF(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * lvN(p); p = p * 2.03 + 1.7; a *= .5; } return s; }
vec3 lvCol(float n, float crust){
  vec3 c = mix(uDeep, uHot, smoothstep(.3, .45, n));
  c = mix(c, uGold, smoothstep(.55, .68, n));
  return mix(c, uCrust, crust); }`;

function lavaMaterial(){
  const L = TUNING.lava, m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const u = { uT: { value: 0 }, uFlow: { value: L.flow }, uFall: { value: L.fallSpeed }, uGlow: { value: L.glow }, uCrustK: { value: L.crust },
    uDeep: { value: new THREE.Color('#b8321a') }, uHot: { value: new THREE.Color('#ff7a1c') }, uGold: { value: new THREE.Color('#ffd45a') }, uCrust: { value: new THREE.Color('#4a2418') } };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float steep;\nvarying vec3 vLw;\nvarying float vSteep;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLw = (modelMatrix * vec4(transformed, 1.)).xyz; vSteep = steep;');
    sh.fragmentShader = 'varying vec3 vLw;\nvarying float vSteep;\nuniform float uT, uFlow, uFall, uGlow, uCrustK;\nuniform vec3 uDeep, uHot, uGold, uCrust;\n' + NOISE + '\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        // calm stretches: carried down the stream (south-east), slowly churning, dark crust plates with glowing seams
        vec2 d = vec2(.7071), p = vLw.xz * .8;
        vec2 w = vec2(lvF(p * .8 + uT * .07), lvF(p * .8 + vec2(5.2, 1.3) - uT * .06));
        vec2 q = p - d * uT * uFlow + (w - .5) * 1.4;
        float c0 = lvF(q * 1.6 + 3.7), n = lvF(q * 1.1) + (1. - smoothstep(.0, .06, abs(c0 - .55))) * .35;
        vec3 calm = lvCol(n, smoothstep(.55, .59, c0) * uCrustK);
        // steep stretches: long streaks pouring downhill
        vec2 s = vec2((vLw.x + vLw.z) * 1.6, vLw.y * .7 + uT * uFall);
        float c1 = lvF(vec2(s.x * 1.4 + 9., s.y * 2.)), m1 = lvF(vec2(s.x, s.y * 2.2)) + (1. - smoothstep(.0, .05, abs(c1 - .6))) * .3;
        vec3 pour = lvCol(m1 + .06, smoothstep(.6, .66, c1) * uCrustK * .7);
        float pulse = .94 + .06 * sin(uT * 1.6 + (vLw.x - vLw.z) * .7);
        vec4 diffuseColor = vec4(mix(calm, pour, smoothstep(.12, .5, vSteep)) * uGlow * pulse, 1.);`);
  };
  m.customProgramCacheKey = () => 'fc-lava-2';
  return m;
}

// cells: [[x, z], ...] lava cells; top(x, z): the top of the unseen lava block there
export function buildLava(W, cells, top){
  const grp = new THREE.Group(); grp.name = 'lava'; if (!cells.length) return grp;
  const L = TUNING.lava, lvl = new Map(cells.map(([x, z]) => [x + ',' + z, top(x, z) - L.sink])), corner = new Map();
  // a corner sits at the lowest lava level of the (up to four) lava cells that meet there, so every step becomes a slope
  for (const [x, z] of cells) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]){ const k = (x + a) + ',' + (z + b), y = lvl.get(x + ',' + z);
    corner.set(k, Math.min(corner.has(k) ? corner.get(k) : Infinity, y)); }
  const P = [], S = [], I = [];
  cells.forEach(([x, z], i) => { const h = (a, b) => corner.get((x + a) + ',' + (z + b)), y00 = h(0, 0), y10 = h(1, 0), y01 = h(0, 1), y11 = h(1, 1);
    const st = Math.min(1, Math.max(y00, y10, y01, y11) - Math.min(y00, y10, y01, y11)), X = W.wx(x) - .5, Z = W.wx(z) - .5, k = i * 4;
    P.push(X, y00, Z, X, y01, Z + 1, X + 1, y11, Z + 1, X + 1, y10, Z); S.push(st, st, st, st); I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('steep', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeVertexNormals();
  const mat = lavaMaterial(), surf = new THREE.Mesh(g, mat); surf.name = 'lava-top'; surf.frustumCulled = false; grp.add(surf);
  surf.onBeforeRender = () => { mat.userData.u.uT.value = performance.now() / 1000; };
  grp.userData.count = cells.length; return grp;
}
