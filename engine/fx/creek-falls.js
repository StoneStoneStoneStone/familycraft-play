// The creek's little falls, new looks (owner 2026-12-18: the old flat sheets read "เหลี่ยมๆ แข็งๆ", wants them pretty and artsy).
// Two candidates, picked with ?falls=a|b (or TUNING.creekFall.style); 'old' keeps the flat sheets in home-island.js.
//   A "soft clay cascade": each step's water bulges over the edge in a rounded glossy lip (fatter in the middle, like poured syrup),
//     curves out and down, painterly flow strokes ride the curve, a puffy cream foam roll and a little mist at the foot, mossy pebbles.
//   B "storybook ribbon": the same curved sheet but painted with picture-book swirls that also run along the flat water between the steps,
//     so the creek reads as one ribbon; scalloped cream foam at each landing, two round rocks splitting the flow, twinkling sparkles.
// One run = the consecutive cells of one step edge, so a step is one smooth piece, not one box per cell.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

export function fallStyle(){ try { const q = new URLSearchParams(location.search).get('falls'); if (q) return q; } catch (e) {} return (TUNING.creekFall && TUNING.creekFall.style) || 'old'; }

/* step edges -> runs: [{ ax: 'x'|'z', e: edge line (world), n: downstream sign, s0, s1: run ends (world), y, y2 }] */
function runs(W, cells){
  const top = new Map(cells.map(([x, z, y]) => [x + ',' + z, y])), by = new Map();
  for (const [x, z, y] of cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const y2 = top.get((x + dx) + ',' + (z + dz)); if (y2 == null || y - y2 < .3) continue;
    const ax = dz !== 0 ? 'x' : 'z', k = [ax, ax === 'x' ? z : x, dx + dz, y.toFixed(2), y2.toFixed(2)].join('|'); (by.get(k) || by.set(k, []).get(k)).push(ax === 'x' ? x : z); }
  const out = [];
  for (const [k, list] of by){ const [ax, line, n, y, y2] = k.split('|'); list.sort((a, b) => a - b); let a = list[0];
    for (let i = 1; i <= list.length; i++) if (i === list.length || list[i] !== list[i - 1] + 1){ out.push({ ax, e: W.wx(+line) + +n * .5, n: +n, s0: W.wx(a) - .5, s1: W.wx(list[i - 1]) + .5, y: +y, y2: +y2 }); a = list[i]; } }
  return out;
}
const at = (r, s, d, y) => r.ax === 'x' ? [s, y, r.e + r.n * d] : [r.e + r.n * d, y, s];

/* the curved sheet over one run: a profile (downstream offset d, height) swept across the run; the middle bulges further out and higher
   than the sides, so the lip is a soft pillow. aFall = (across 0..1, down 0..1, run length, drop) for the shader. */
function sheetGeo(R, bulge){
  const P = [], A = [], I = []; let base = 0;
  for (const r of R){ const h = r.y - r.y2, L = r.s1 - r.s0, NJ = Math.max(4, Math.round(L * 4)), NI = 14;
    const prof = new THREE.CatmullRomCurve3((bulge ? [[-.34, 0], [-.18, .06], [-.02, .11], [.16, .07], [.3, -.1], [.38, -.38], [.42, -.7], [.44, -1.0]] : [[-.3, 0], [-.14, .04], [0, .06], [.12, .0], [.2, -.22], [.25, -.55], [.28, -.82], [.29, -1.0]]).map(([d, t]) => new THREE.Vector3(d, t, 0)));
    for (let i = 0; i <= NI; i++){ const p = prof.getPoint(i / NI), v = i / NI;
      for (let j = 0; j <= NJ; j++){ const u = j / NJ, edge = Math.min(1, Math.min(u, 1 - u) * L / .7), pill = .2 + .8 * Math.sin(Math.PI * edge / 2), side = (1 - Math.sin(Math.PI * Math.min(1, Math.min(u, 1 - u) * L / .25) / 2)) * (bulge ? .07 + .1 * v : 0) * (u < .5 ? 1 : -1);
        const d = p.x * (p.x > 0 ? (bulge ? pill : 1) : 1), yy = p.y > 0 ? r.y + p.y * (bulge ? pill : .6) : r.y + p.y * h;
        P.push(...at(r, r.s0 + u * L + side, d, Math.max(yy, r.y2 + .02))); A.push(u, v, L, h); } }
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++){ const a = base + i * (NJ + 1) + j, b = a + NJ + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    base += (NI + 1) * (NJ + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}

const NOISE = `float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
`;

/* A: teal-to-cream gradient, a glossy band on the lip, soft painted strokes running down; B: deeper teal with cream swirls scrolling down */
function sheetMat(style){
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .4, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const U = { uFT: { value: 0 } }; m.userData.u = U;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 aFall;\nvarying vec4 vFall;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFall = aFall;');
    const body = style === 'b' ? `
      float s = vFall.x * vFall.z * .95 + .5 * floor(vFall.y * 0.), t = vFall.y * (.9 + vFall.w * .6) - uFT * .8;
      vec2 c = vec2(fract(s) - .5, fract(t * .9) - .5); float ang = atan(c.y, c.x), rr = length(c) * 2.;
      float spiral = smoothstep(.16, .05, abs(fract(rr * 2.4 - ang / 6.2832) - .5)) * smoothstep(1., .55, rr) * step(.5, fh(floor(vec2(s, t * .9))) + .05);
      float flow = smoothstep(.1, .0, abs(fract(s * 2. + sin(t * 3.1 + s) * .25) - .5) - .38) * .5;
      vec3 col = mix(vec3(.0, .34, .62), vec3(.06, .56, .78), vFall.y * .6 + .2);
      col = mix(col, vec3(.98, .96, .86), clamp(spiral + flow * .55, 0., 1.));
      float a = .93;` : `
      float s = vFall.x * vFall.z * 2.4, t = vFall.y * (1. + vFall.w) * 1.6 - uFT * 1.3;
      float wob = sin(t * 2.3 + s * 1.7) * .18 + fn(vec2(s * .7, t * .3)) * .5;
      float lane = fract(s + wob), id = fh(vec2(floor(s + wob), floor(t * .5)));
      float stroke = smoothstep(.16, .04, abs(lane - .5)) * smoothstep(.0, .25, fract(t * .5 + id)) * smoothstep(1., .55, fract(t * .5 + id)) * step(.45, id);
      vec3 col = mix(vec3(.16, .70, .82), vec3(.0, .36, .64), smoothstep(.2, .7, vFall.y));
      col = mix(col, vec3(.0, .22, .46), smoothstep(.6, .88, vFall.y) * .6);
      col = mix(col, vec3(.98, 1., .97), stroke * .95 * smoothstep(.2, .32, vFall.y));
      col = mix(col, vec3(.01, .32, .55), smoothstep(.12, .0, abs(vFall.y - .47)) * .7);                /* the shade under the rolling lip */
      float gloss = smoothstep(.1, .0, abs(vFall.y - .3)) * (.55 + .45 * fn(vec2(s * 1.4, uFT * .4)));
      col = mix(col, vec3(1.), gloss * .9);                                                          /* glossy band on the lip */
      col = mix(col, vec3(.99, .99, .96), smoothstep(.86, 1., vFall.y) * .85);                       /* turns white as it lands */
      float a = mix(.82, .97, smoothstep(.05, .3, vFall.y));`;
    sh.fragmentShader = 'uniform float uFT;\nvarying vec4 vFall;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ ${body}\n diffuseColor = vec4(col, a); }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .04;'); };
  m.customProgramCacheKey = () => 'fcfalls-' + style; return m;
}

/* B: the swirl paint also runs along the flat creek between and below the steps (a thin decal just above the water) */
function ribbonDecal(W, cells, mat){
  const P = [], A = [], I = []; let k = 0; const dirOf = (x, z) => { const y = cells.top.get(x + ',' + z); for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){ const y2 = cells.top.get((x + dx) + ',' + (z + dz)); if (y2 != null && y2 < y - .3) return [dx, dz]; } return null; };
  for (const [x, z, y] of cells.list){ if (!cells.creek(x, z)) continue; const X = W.wx(x), Z = W.wx(z), q = .51;
    for (const [px, pz] of [[-q, -q], [q, -q], [q, q], [-q, q]]) { P.push(X + px, y + .012, Z + pz); A.push(((x + px + .5) % 4) / 4, (z + pz + .5) * .5, 4, 0); }
    I.push(k, k + 2, k + 1, k, k + 3, k + 2); k += 4; void dirOf; }
  if (!k) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals();
  const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.userData.u = mat.userData.u; m.customProgramCacheKey = () => 'fcfalls-bdecal'; m.opacity = 1;
  const old = m.onBeforeCompile; m.onBeforeCompile = sh => { old(sh); sh.fragmentShader = sh.fragmentShader.replace('diffuseColor = vec4(col, a);', 'diffuseColor = vec4(col, clamp(spiral + flow * .55, 0., 1.) * .75);'); };
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; return mesh;
}

export function buildStyledFalls(W, cells, style, opts = {}){
  const R = runs(W, cells); if (!R.length) return null;
  const grp = new THREE.Group(); grp.name = 'creek-falls'; grp.userData.softAir = true;
  const mat = sheetMat(style), sheet = new THREE.Mesh(sheetGeo(R, style === 'a'), mat); sheet.name = 'creek-falls-sheet'; sheet.renderOrder = 2; grp.add(sheet);
  const clay = (c, r = .7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const foot = r => { const L = r.s1 - r.s0, n = Math.max(3, Math.round(L * 5)); return Array.from({ length: n }, (_, i) => ({ r, s: r.s0 + (i + .5) / n * L })); };
  const bob = [];
  if (style === 'a'){
    /* the foam roll: puffy cream balls in a line at the foot of every step, each breathing on its own beat */
    const F = R.flatMap(foot), puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.19, 2), new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: .45, emissive: '#E8F6FA', emissiveIntensity: .45 }), F.length * 3);
    F.forEach((f, i) => { for (const k of [0, 1, 2]) bob.push({ m: puff, i: i * 3 + k, p: at(f.r, f.s + [-.03, .09, -.08][k], [.44, .6, .74][k], f.r.y2 + [.1, .05, .02][k]), s: [1.2, .9, .62][k] * (.75 + .5 * ((i * 7 + k * 3) % 5) / 4), ph: i * 1.7 + k * 2.3 }); });
    grp.add(puff);
    /* mist: soft white puffs rising from each foot and fading */
    const tex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    R.forEach((r, ri) => { for (let k = 0; k < 3; k++){ const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: .5 })); sp.userData.mist = { p: at(r, r.s0 + (k + .5) / 3 * (r.s1 - r.s0), .55, r.y2), ph: ri * 1.3 + k * .9 }; sp.renderOrder = 4; grp.add(sp); } });
    /* mossy pebbles at the two ends of each step's foot */
    const peb = new THREE.Group(); R.forEach(r => [[r.s0 + .12, 1], [r.s1 - .12, -1]].forEach(([s, sg], i) => { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.13 + i * .03, 1), clay('#9AA3A8')); b.position.set(...at(r, s, .5, r.y2 + .05)); b.scale.y = .7;
      const moss = new THREE.Mesh(new THREE.SphereGeometry(.1 + i * .02, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), clay('#6BAF5D')); moss.position.set(b.position.x, b.position.y + .05, b.position.z); moss.scale.y = .55; peb.add(b, moss); void sg; })); grp.add(peb);
  } else {
    const deco = ribbonDecal(W, opts, mat); if (deco) grp.add(deco);
    /* scalloped cream foam: a flat scallop shape lying on the water at the foot of each step */
    R.forEach(r => { const L = r.s1 - r.s0, sh = new THREE.Shape(), n = Math.max(3, Math.round(L * 3)); sh.moveTo(0, 0); sh.lineTo(L, 0); sh.lineTo(L, .22);
      for (let i = n; i > 0; i--){ const a = (i / n) * L, b = ((i - 1) / n) * L; sh.quadraticCurveTo((a + b) / 2, .62, b, .22); } sh.lineTo(0, 0);
      const g = new THREE.ShapeGeometry(sh, 6); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: .5, emissive: '#F4EEDD', emissiveIntensity: .4 })); const o = at(r, r.s0, .26, r.y2 + .03);
      m.position.set(...o); if (r.ax === 'x'){ if (r.n < 0){ m.rotation.y = Math.PI; m.position.x += L; } else m.scale.z = -1; } else { m.rotation.y = r.n > 0 ? Math.PI / 2 : -Math.PI / 2; if (r.n > 0) m.position.z += L; }
      m.renderOrder = 3; grp.add(m); });
    /* two round rocks splitting the flow, on the middle steps */
    const mid = R.slice().sort((a, b) => b.y - a.y); [mid[0], mid[Math.min(mid.length - 1, 2)]].forEach((r, i) => { if (!r) return; const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.16, 1), clay('#8C7A6B'));
      b.position.set(...at(r, r.s0 + (r.s1 - r.s0) * (i ? .3 : .7), -.2, r.y + .06)); b.scale.y = .72; grp.add(b); });
    /* sparkles: little four-point stars twinkling on the falls */
    const st = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.beginPath();
      for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4, rr = i % 2 ? 6 : 30; x.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); } x.fill(); return new THREE.CanvasTexture(cv); })();
    R.forEach((r, ri) => { for (let k = 0; k < 2; k++){ const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false })); sp.userData.star = { p: at(r, r.s0 + (k ? .7 : .3) * (r.s1 - r.s0), .2, r.y2 + (r.y - r.y2) * (.4 + k * .3)), ph: ri * 2.1 + k * 3.7 }; sp.renderOrder = 4; grp.add(sp); } });
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  sheet.onBeforeRender = () => { const t = performance.now() / 1000; mat.userData.u.uFT.value = t * ((TUNING.creekFall && TUNING.creekFall.speed) || 1.4) * .6;
    for (const b of bob){ const k = b.s * (1 + .12 * Math.sin(t * 3 + b.ph)); M4.compose(V.set(...b.p), Q, S.set(k, k * .8, k)); b.m.setMatrixAt(b.i, M4); } if (bob.length) bob[0].m.instanceMatrix.needsUpdate = true;
    for (const c of grp.children){ const m = c.userData.mist, s = c.userData.star;
      if (m){ const f = (t * .35 + m.ph) % 1; c.position.set(m.p[0], m.p[1] + .1 + f * .55, m.p[2]); c.scale.setScalar(.35 + f * .5); c.material.opacity = .55 * Math.sin(Math.PI * f); }
      if (s){ const f = Math.max(0, Math.sin(t * 2.2 + s.ph)); c.position.set(...s.p); c.scale.setScalar(.06 + .16 * f * f); c.material.opacity = f; } } };
  grp.userData.count = R.length; grp.userData.spots = R.map(r => at(r, (r.s0 + r.s1) / 2, .15, (r.y + r.y2) / 2)); return grp;
}
