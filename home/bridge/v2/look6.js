// Look v6 (owner request 2026-12-09, option A "restyle in the same engine"; owner approved for the live game 2026-12-15).
// It is the default now; ?look=v5 brings the old look back for comparison. Three things:
//   plateTexture()  a crisp layered-hill backdrop drawn in code (no blur): sky, 4 hill layers that get lighter and bluer
//                   with distance, rounded tree crowns on the ridges; meadow line at row .74 like the old plate
//   LAUNCH_WOOD     one warm wood family for cup, slide, trestle and track (no yellow plastic next to wood)
//   lush(add, L)    round bush clusters, flower dots and grass tufts along the banks (kept off the roads and the gap)
import * as THREE from 'three';

export const LOOK6 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') !== 'v5';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function plateTexture() {
  const W = 2500, H = 1000, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), R = rng(7);
  const sky = g.createLinearGradient(0, 0, 0, H * .74);
  sky.addColorStop(0, '#2E9EE8'); sky.addColorStop(.45, '#5BBBF0'); sky.addColorStop(.8, '#93D3F3'); sky.addColorStop(1, '#BDE6F2');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // a hill layer: a smooth ridge line (sum of a few sines) filled down to the bottom, optional tree crowns on top
  const layer = (base, amp, col, top, trees, treeCol, seed) => {
    const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6], y = x => base + amp * (.55 * Math.sin(x / W * 6.3 + ph[0]) + .3 * Math.sin(x / W * 13 + ph[1]) + .15 * Math.sin(x / W * 29 + ph[2]));
    g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 10) g.lineTo(x, y(x)); g.lineTo(W, H); g.closePath();
    const f = g.createLinearGradient(0, base - amp, 0, H); f.addColorStop(0, top); f.addColorStop(.35, col); f.addColorStop(1, col);
    g.fillStyle = f; g.fill();
    for (let i = 0; i < trees; i++) {
      const x = r() * W, s = (22 + r() * 26) * (amp / 50), yy = y(x) + s * .45;
      g.fillStyle = treeCol; g.beginPath(); g.arc(x, yy - s * .6, s, 0, 7); g.arc(x + s * .7, yy - s * .3, s * .7, 0, 7); g.arc(x - s * .7, yy - s * .25, s * .65, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,230,.10)'; g.beginPath(); g.arc(x - s * .25, yy - s * .9, s * .45, 0, 7); g.fill();
    }
  };
  layer(H * .575, 50, '#9CCFD8', '#B3DCE2', 0, '', 3);                         // far mountains, almost sky colour
  layer(H * .625, 40, '#8CCB8E', '#A4D9A2', 22, '#7DBF83', 11);                 // far hills + tree crowns
  layer(H * .675, 30, '#6CBC5E', '#86CB72', 26, '#58A94E', 23);                 // mid hills
  layer(H * .72, 16, '#55A848', '#6CBA58', 30, '#46963F', 41);                 // near meadow edge
  g.fillStyle = '#55A848'; g.fillRect(0, H * .74, W, H * .26);
  // soft light from the upper left: one broad wash, no blur on any edge
  const wash = g.createRadialGradient(W * .2, H * .1, 0, W * .2, H * .1, W * .7);
  wash.addColorStop(0, 'rgba(255,244,214,.12)'); wash.addColorStop(1, 'rgba(255,244,214,0)');
  g.fillStyle = wash; g.fillRect(0, 0, W, H);
  void R;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, aspect: W / H };
}

// Sky per the art-director review (art/scene-v6/sky-review.md): smooth clay clouds with a flat base and 3-4 unequal
// puffs (own shape each), no photo grain, no drop shadow; a clay sun with fat bean rays and a soft halo.
export function cloudTexture(seed) {
  const W = 1024, Hc = 512, c = document.createElement('canvas'); c.width = W; c.height = Hc;
  const g = c.getContext('2d'), r = rng(seed), base = Hc * .8, n = 3 + Math.floor(r() * 2);
  const puffs = [[W * .5, base - Hc * .2, Hc * .2]];
  const big = r() < .5 ? .36 : .62;
  for (let i = 0; i < n; i++) { const x = W * (.2 + .6 * i / (n - 1)) + (r() - .5) * W * .05, rad = Hc * (Math.abs(i / (n - 1) - big) < .2 ? .34 : .17 + r() * .09); puffs.push([x, base - rad * .75, rad]); }
  const shape = new Path2D(); shape.roundRect(W * .1, base - Hc * .2, W * .8, Hc * .2, Hc * .1);
  for (const [x, y, rad] of puffs) { shape.moveTo(x + rad, y); shape.arc(x, y, rad, 0, Math.PI * 2); }
  g.save(); g.clip(shape);
  const bg = g.createLinearGradient(0, base - Hc * .7, 0, base); bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(.7, '#F1F6FB'); bg.addColorStop(1, '#D6E4F0');
  g.fillStyle = bg; g.fillRect(0, 0, W, Hc);
  for (const [x, y, rad] of puffs) {   // each puff: lit top-left, a soft crease where it meets its neighbours
    const rg = g.createRadialGradient(x - rad * .35, y - rad * .45, rad * .1, x, y, rad * 1.05);
    rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(.6, 'rgba(243,248,252,.55)'); rg.addColorStop(1, 'rgba(200,218,234,.55)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const bounce = g.createLinearGradient(0, base - Hc * .12, 0, base); bounce.addColorStop(0, 'rgba(255,236,206,0)'); bounce.addColorStop(1, 'rgba(255,236,206,.45)');
  g.fillStyle = bounce; g.fillRect(0, 0, W, Hc); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function sunTexture() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'); g.translate(n / 2, n / 2);
  const halo = g.createRadialGradient(0, 0, n * .14, 0, 0, n * .5); halo.addColorStop(0, 'rgba(255,236,150,.55)'); halo.addColorStop(1, 'rgba(255,236,150,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(0, 0, n * .5, 0, 7); g.fill();
  for (let i = 0; i < 8; i++) {   // fat bean rays
    g.save(); g.rotate(i / 8 * Math.PI * 2 + .2);
    const rg = g.createLinearGradient(n * .22, 0, n * .38, 0); rg.addColorStop(0, '#FFD84A'); rg.addColorStop(1, '#F4B428');
    g.fillStyle = rg; g.beginPath(); g.ellipse(n * .32, 0, n * .065, n * .04, 0, 0, 7); g.fill(); g.restore();
  }
  const d = g.createRadialGradient(-n * .07, -n * .08, n * .02, 0, 0, n * .22); d.addColorStop(0, '#FFF6C4'); d.addColorStop(.55, '#FFD84A'); d.addColorStop(1, '#F4AE22');
  g.fillStyle = d; g.beginPath(); g.arc(0, 0, n * .22, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,240,.7)'; g.beginPath(); g.ellipse(-n * .08, -n * .1, n * .06, n * .035, -.6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const LAUNCH_WOOD = { slide: 0xD8A266, dark: 0xA5693A };

const GREENS = [0x7DBE3A, 0x93CC3E, 0x5FA634, 0x4C8F2E];
const FLOWERS = [0xFFFFFF, 0xFFD34D, 0xFF8FB1, 0xFFB04D];
const sphere = new THREE.SphereGeometry(1, 20, 14);
const mats = new Map();
const mat = (c, rough = .95) => { if (!mats.has(c)) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough }); m.userData.shared = true; mats.set(c, m); } return mats.get(c); };

// one rounded bush: 3-5 overlapping balls, lit top ball a shade lighter
export function bush(x, y, z, s, seed) {
  const r = rng(seed), grp = new THREE.Group(); grp.position.set(x, y, z); grp.userData.kit = 'bush6';
  const n = 3 + Math.floor(r() * 3), base = GREENS[Math.floor(r() * GREENS.length)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(), d = i === 0 ? 0 : s * .55, k = s * (i === 0 ? .75 : .5 + r() * .2);
    const m = new THREE.Mesh(sphere, mat(i === 0 ? base : GREENS[(GREENS.indexOf(base) + i) % GREENS.length]));
    m.scale.set(k, k * .85, k); m.position.set(Math.cos(a) * d, k * .7 + (i === 0 ? s * .15 : 0), Math.sin(a) * d * .6);
    m.castShadow = m.receiveShadow = true; grp.add(m);
  }
  if (r() < .45) for (let f = 0; f < 1 + Math.floor(r() * 2); f++) {   // a clay flower or two on the bush (concept-bush.png)
    const a = r() * Math.PI - Math.PI / 2, fl = new THREE.Group(), col = FLOWERS[Math.floor(r() * FLOWERS.length)];
    for (let k = 0; k < 5; k++) { const pe = new THREE.Mesh(sphere, mat(col === 0xFFD34D ? 0xFFFFFF : col, .6)); pe.scale.set(.05, .03, .05); const t = k / 5 * Math.PI * 2; pe.position.set(Math.cos(t) * .05, Math.sin(t) * .05, 0); fl.add(pe); }
    const c = new THREE.Mesh(sphere, mat(0xFFC93C, .5)); c.scale.setScalar(.035); c.position.z = .02; fl.add(c);
    fl.scale.setScalar(s * 1.6); fl.position.set(Math.sin(a) * s * .6, s * (.9 + r() * .3), Math.cos(a) * s * .55 + s * .2); grp.add(fl);
  }
  return grp;
}
function flowers(x, y, z, seed) {
  const r = rng(seed), grp = new THREE.Group(); grp.position.set(x, y, z);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(sphere, mat(FLOWERS[Math.floor(r() * FLOWERS.length)], .6)), k = .045 + r() * .03;
    m.scale.setScalar(k); m.position.set((r() - .5) * .9, k, (r() - .5) * .5); grp.add(m);
  }
  return grp;
}

// Dress the banks. Roads (z -.7..+.5) stay clear near the gap; the station, track and goal keep their own space.
export function lush(group, L, goal) {
  const { xL, yL, xR, yR, bed } = L;
  const add = o => { group.add(o); return o; };
  let s = 100;
  // back row behind the roads: a hedge of bushes on both banks
  for (let x = xL - 1.2; x > L.x0 + .5; x -= 1.15) add(bush(x, yL, -1.75 - (s % 3) * .25, .42 + (s % 4) * .06, s++));
  for (let x = xR + 1.0; x < L.x1 - .5; x += 1.1) if (Math.abs(x - goal.x) > 1.1) add(bush(x, yR, -1.6 - (s % 3) * .3, .42 + (s % 4) * .06, s++));
  // far back row, bigger, under the tree line
  for (let x = xL - 2.4; x > L.x0; x -= 1.9) add(bush(x, yL, -5.2, .7, s++));
  for (let x = xR + 2.2; x < L.x1; x += 1.9) add(bush(x, yR, -5.3, .7, s++));
  // flowers in the grass between the rows
  for (let x = xL - 1.8; x > L.x0 + 1; x -= 2.1) add(flowers(x, yL, -1.05, s++));
  for (let x = xR + 1.6; x < L.x1 - 1; x += 2.0) if (Math.abs(x - goal.x) > 1.3) add(flowers(x, yR, -.95, s++));
  // creek edge: low bushes on the sand in front of each bank, away from the gap
  for (const [x, z, k] of [[xL - 2.1, 1.3, .32], [xL - 3.6, 1.7, .38], [xR + 2.2, 1.35, .32], [xR + 3.8, 1.65, .4]]) add(bush(x, bed, z, k, s++));
}
