// Liquid lava (owner 2026-12-09: "it should look like molten lava that flows all the time, now it looks like blocks").
// The lava cells keep an unseen solid block to stand on (voxel.js 'lava'); on top of it this draws ONE glowing liquid surface.
// Flat runs joined by straight falls where the stream steps down (the Minecraft way). It is shaded in world space so cells join with no edges:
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
    sh.vertexShader = 'attribute float steep;\nattribute vec2 flow;\nvarying vec3 vLw;\nvarying float vSteep;\nvarying vec2 vFlow;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLw = (modelMatrix * vec4(transformed, 1.)).xyz; vSteep = steep; vFlow = flow;');
    sh.fragmentShader = 'varying vec3 vLw;\nvarying float vSteep;\nvarying vec2 vFlow;\nuniform float uT, uFlow, uFall, uGlow, uCrustK;\nuniform vec3 uDeep, uHot, uGold, uCrust;\n' + NOISE + '\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        // flat runs: carried along this cell's stream direction (none in the pool), slowly churning, dark crust plates with glowing seams
        vec2 p = vLw.xz * .8;
        vec2 w = vec2(lvF(p * .8 + uT * .07), lvF(p * .8 + vec2(5.2, 1.3) - uT * .06));
        vec2 q = p - vFlow * uT * uFlow + (w - .5) * 1.4;
        float c0 = lvF(q * 1.6 + 3.7), n = lvF(q * 1.1) + (1. - smoothstep(.0, .06, abs(c0 - .55))) * .35;
        vec3 calm = lvCol(n, smoothstep(.55, .59, c0) * uCrustK);
        // falls: long streaks pouring straight down
        vec2 s = vec2((vLw.x + vLw.z) * 1.6, vLw.y * .7 + uT * uFall);
        float c1 = lvF(vec2(s.x * 1.4 + 9., s.y * 2.)), m1 = lvF(vec2(s.x, s.y * 2.2)) + (1. - smoothstep(.0, .05, abs(c1 - .6))) * .3;
        vec3 pour = lvCol(m1 + .06, smoothstep(.6, .66, c1) * uCrustK * .7);
        float pulse = .94 + .06 * sin(uT * 1.6 + (vLw.x - vLw.z) * .7);
        vec4 diffuseColor = vec4(mix(calm, pour, vSteep) * uGlow * pulse, 1.);`);
  };
  m.customProgramCacheKey = () => 'fc-lava-3';
  return m;
}

// cells: [[x, z], ...] lava cells; top(x, z): the top of the unseen lava block there
// Like Minecraft lava: every cell is a flat run just under its block top, and where the stream steps down a straight
// vertical fall pours over the edge into the run below (owner 2026-12-09: flat, down, flat; no slanted slopes).
export function buildLava(W, cells, top){
  const grp = new THREE.Group(); grp.name = 'lava'; if (!cells.length) return grp;
  const L = TUNING.lava, lvl = new Map(cells.map(([x, z]) => [x + ',' + z, top(x, z) - L.sink])), P = [], S = [], F = [], I = [];
  // which way each cell runs: toward its neighbour nearer the pool at the foot of the stream (the lowest lava); the pool itself only churns
  const low = Math.min(...lvl.values()), dist = new Map(), q = cells.filter(([x, z]) => lvl.get(x + ',' + z) - low < .01);
  q.forEach(([x, z]) => dist.set(x + ',' + z, 0)); for (let i = 0; i < q.length; i++){ const [x, z] = q[i], d = dist.get(x + ',' + z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const k = (x + dx) + ',' + (z + dz); if (lvl.has(k) && !dist.has(k)){ dist.set(k, d + 1); q.push([x + dx, z + dz]); } } }
  const dirOf = (x, z) => { const d = dist.get(x + ',' + z); if (!d) return [0, 0]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (dist.get((x + dx) + ',' + (z + dz)) === d - 1) return [dx, dz]; return [0, 0]; };
  const quad = (v, st, f) => { const k = P.length / 3; v.forEach(p => P.push(...p)); S.push(st, st, st, st); F.push(...f, ...f, ...f, ...f); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const [x, z] of cells){ const y = lvl.get(x + ',' + z), X = W.wx(x), Z = W.wx(z), s = .5;
    const f = dirOf(x, z); quad([[X - s, y, Z - s], [X - s, y, Z + s], [X + s, y, Z + s], [X + s, y, Z - s]], 0, f);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const y2 = lvl.get((x + dx) + ',' + (z + dz)); if (y2 == null || y - y2 < .3) continue;
      const ex = X + dx * .5, ez = Z + dz * .5, px = dz !== 0 ? .5 : 0, pz = dx !== 0 ? .5 : 0, o = .03;   /* on the edge, a hair downstream so it never z-fights the rock */
      quad([[ex - px + dx * o, y, ez - pz + dz * o], [ex + px + dx * o, y, ez + pz + dz * o], [ex + px + dx * o, y2, ez + pz + dz * o], [ex - px + dx * o, y2, ez - pz + dz * o]], 1, [dx, dz]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('steep', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('flow', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); g.computeVertexNormals();
  const mat = lavaMaterial(), surf = new THREE.Mesh(g, mat); surf.name = 'lava'; surf.frustumCulled = false; grp.add(surf);
  surf.onBeforeRender = () => { mat.userData.u.uT.value = performance.now() / 1000; };
  grp.userData.count = cells.length; return grp;
}
