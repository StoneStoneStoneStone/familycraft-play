// Liquid lava (owner 2026-12-09: "it should look like molten lava that flows all the time", then "still lines between the pieces,
// do it the Minecraft way, it really runs like water").
// The lava cells keep an unseen solid block to stand on (voxel.js 'lava'); on top of it this draws ONE glowing liquid mesh, the way
// Minecraft draws a liquid:
//  - each cell's surface sits a little under its channel edge and leans gently down toward the next drop (Minecraft's flow levels);
//    every corner takes the average height of the lava cells that share it, so the cells join into one smooth surface, never steps or seams;
//  - where the stream drops a block it pours over the lip as a straight vertical fall (no slanted slopes), sharing its edge with the runs;
//  - the colour is one 3D pattern in world space, carried along a flow vector that is also shared at every corner (a two-phase flow map),
//    so the melt and its dark crust plates slide down the stream, over the lip and down the fall with no line anywhere.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

const NOISE = `
float lvH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float lvN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(lvH(i), lvH(i + vec3(1., 0., 0.)), f.x), mix(lvH(i + vec3(0., 1., 0.)), lvH(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(lvH(i + vec3(0., 0., 1.)), lvH(i + vec3(1., 0., 1.)), f.x), mix(lvH(i + vec3(0., 1., 1.)), lvH(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float lvF(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 3; i++){ s += a * lvN(p); p = p * 2.03 + 1.7; a *= .5; } return s; }
vec3 lvPat(vec3 p){
  float c0 = lvF(p * 1.3 + 3.7), n = lvF(p * .9) + (1. - smoothstep(.0, .06, abs(c0 - .55))) * .35;   // melt + glowing seams round the crust
  vec3 c = mix(uDeep, uHot, smoothstep(.3, .45, n)); c = mix(c, uGold, smoothstep(.55, .68, n));
  return mix(c, uCrust, smoothstep(.55, .59, c0) * uCrustK); }`;

function lavaMaterial(){
  const L = TUNING.lava, m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const u = { uT: { value: 0 }, uFlow: { value: L.flow }, uFall: { value: L.fallSpeed }, uGlow: { value: L.glow }, uCrustK: { value: L.crust },
    uDeep: { value: new THREE.Color('#b8321a') }, uHot: { value: new THREE.Color('#ff7a1c') }, uGold: { value: new THREE.Color('#ffd45a') }, uCrust: { value: new THREE.Color('#4a2418') } };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 flow;\nvarying vec3 vLw;\nvarying vec3 vFlow;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLw = (modelMatrix * vec4(transformed, 1.)).xyz; vFlow = flow;');
    sh.fragmentShader = 'varying vec3 vLw;\nvarying vec3 vFlow;\nuniform float uT, uFlow, uFall, uGlow, uCrustK;\nuniform vec3 uDeep, uHot, uGold, uCrust;\n' + NOISE + '\n' +
      sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        // two-phase flow map: the pattern is pushed along the flow for one cycle, a second copy half a cycle behind fades in as the first fades out
        const float P = 2.4;
        vec3 F = vec3(vFlow.x * uFlow, vFlow.y * uFall, vFlow.z * uFlow) * P;
        float f1 = fract(uT / P), f2 = fract(uT / P + .5), w = abs(1. - 2. * f1);
        vec3 p = vLw * vec3(.8, .8, .8) + vec3(0., uT * .04, 0.);
        vec3 col = mix(lvPat(p - F * f1), lvPat(p - F * f2 + vec3(4.1, 2.3, 7.7)), w);
        float pulse = .94 + .06 * sin(uT * 1.6 + (vLw.x - vLw.z) * .7);
        vec4 diffuseColor = vec4(col * uGlow * pulse, 1.);`);
  };
  m.customProgramCacheKey = () => 'fc-lava-5';
  return m;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// cells: [[x, z], ...] lava cells; top(x, z): the top of the unseen lava block there
export function buildLava(W, cells, top){
  const grp = new THREE.Group(); grp.name = 'lava'; if (!cells.length) return grp;
  const L = TUNING.lava, key = (x, z) => x + ',' + z, T = new Map(cells.map(([x, z]) => [key(x, z), top(x, z)]));
  // which way each cell runs: toward its neighbour nearer the pool at the foot of the stream (the lowest lava); the pool itself only churns
  const low = Math.min(...T.values()), dist = new Map(), q = cells.filter(([x, z]) => T.get(key(x, z)) === low);
  q.forEach(([x, z]) => dist.set(key(x, z), 0));
  for (let i = 0; i < q.length; i++){ const [x, z] = q[i], d = dist.get(key(x, z));
    for (const [dx, dz] of SIDES){ const k = key(x + dx, z + dz); if (T.has(k) && !dist.has(k)){ dist.set(k, d + 1); q.push([x + dx, z + dz]); } } }
  const dirOf = (x, z) => { const d = dist.get(key(x, z)); if (!d) return [0, 0]; for (const [dx, dz] of SIDES) if (dist.get(key(x + dx, z + dz)) === d - 1) return [dx, dz]; return [0, 0]; };
  // Minecraft-style levels: a cell leans down toward the next drop on its run; k = cells left before the stream drops (3+ = full)
  const lean = (x, z) => { const t = T.get(key(x, z)); let k = 0, cx = x, cz = z;
    for (; k < 3; k++){ const [dx, dz] = dirOf(cx, cz); if (!dx && !dz) return 3; const nt = T.get(key(cx + dx, cz + dz)); if (nt !== t) return k; cx += dx; cz += dz; } return 3; };
  const H = new Map(cells.map(([x, z]) => [key(x, z), T.get(key(x, z)) - L.sink - L.slope * (3 - lean(x, z))]));
  // corners, per level: height = average of the same-level lava cells sharing the corner; flow = average of their runs (+ down where a fall starts or ends)
  const corner = new Map(), ck = (X, Z, t) => X + ',' + Z + ',' + t;
  const touch = (X, Z, t) => { let c = corner.get(ck(X, Z, t)); if (!c) corner.set(ck(X, Z, t), c = { h: 0, n: 0, fx: 0, fz: 0, down: 0 }); return c; };
  for (const [x, z] of cells){ const t = T.get(key(x, z)), [dx, dz] = dirOf(x, z);
    for (const [X, Z] of [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]){ const c = touch(X, Z, t); c.h += H.get(key(x, z)); c.n++; c.fx += dx; c.fz += dz; } }
  const falls = [];
  for (const [x, z] of cells){ const t = T.get(key(x, z));
    for (const [dx, dz] of SIDES){ const t2 = T.get(key(x + dx, z + dz)); if (t2 == null || t2 >= t) continue;
      // the shared edge between this cell and the lower one, as two grid corners
      const ends = dx ? [[x + (dx > 0 ? 1 : 0), z], [x + (dx > 0 ? 1 : 0), z + 1]] : [[x, z + (dz > 0 ? 1 : 0)], [x + 1, z + (dz > 0 ? 1 : 0)]];
      for (const [X, Z] of ends){ touch(X, Z, t).down = 1; touch(X, Z, t2).down = 1; }
      falls.push([ends, t, t2, dx, dz]); } }
  const P = [], F = [], I = [], vtx = (X, Z, t, ox = 0, oz = 0) => { const c = corner.get(ck(X, Z, t)), n = Math.max(1, c.n), f = Math.hypot(c.fx, c.fz) || 1;
    P.push(W.wx(X) - .5 + ox, c.h / n, W.wx(Z) - .5 + oz); F.push(c.fx / f * Math.min(1, Math.hypot(c.fx, c.fz) / n * 1.5), -c.down, c.fz / f * Math.min(1, Math.hypot(c.fx, c.fz) / n * 1.5)); return P.length / 3 - 1; };
  for (const [x, z] of cells){ const t = T.get(key(x, z)), a = vtx(x, z, t), b = vtx(x, z + 1, t), c = vtx(x + 1, z + 1, t), d = vtx(x + 1, z, t); I.push(a, b, c, a, c, d); }
  // a fall hangs a hair downstream of the edge (the stone under the upper lava block has a face right on the edge), joined to its run by a thin lip
  const O = .025;
  for (const [[e0, e1], t, t2, dx, dz] of falls){ const ox = dx * O, oz = dz * O, a = vtx(...e0, t), b = vtx(...e1, t), a2 = vtx(...e0, t, ox, oz), b2 = vtx(...e1, t, ox, oz),
      c = vtx(...e1, t2, ox, oz), d = vtx(...e0, t2, ox, oz); I.push(a, b, b2, a, b2, a2, a2, b2, c, a2, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I);
  const mat = lavaMaterial(), surf = new THREE.Mesh(g, mat); surf.name = 'lava'; surf.frustumCulled = false; grp.add(surf);
  surf.onBeforeRender = () => { mat.userData.u.uT.value = performance.now() / 1000; };
  grp.userData.count = cells.length; return grp;
}
