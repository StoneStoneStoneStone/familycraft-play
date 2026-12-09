// The family boat (owner 2026-12-05: built at the boatyard from 12 planks + 3 rope, it carries the whole family to the skull island).
// A chunky toy boat, separate from the trader's boat (trade-boat.js). Its local origin is the middle of the deck surface; the bow points to +x.
// The deck itself is real plank blocks placed by the room (5 x 2 cells, BOAT_DECK), so players stand and walk on it; this mesh is the hull round them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clay } from '../fx/materials.js';

export const BOAT_DECK = { len: 5, wide: 2 };   /* deck cells along x and z */
const C = { hull: '#B57A4E', dark: '#8A5532', cream: '#F5E6D3', teal: '#2FB39E', ink: '#3A1F08', sun: '#FFC94D' };

export function buildBoat({ depth = 1.2 } = {}){   /* depth: how far the hull reaches below the deck surface (deeper where the deck sits higher above the sea) */
  const g = new THREE.Group(), L = BOAT_DECK.len, Wd = BOAT_DECK.wide, m = {};
  const mat = c => m[c] || (m[c] = clay(c));
  const rb = (w, h, d, c, x, y, z, r = .06) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat(c)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  /* hull walls: two long sides, the stern, and a pointed bow, deep enough to hide the plank blocks under the deck */
  const t = .18, H = depth, yc = -H / 2 + .14;
  [-1, 1].forEach(s => { rb(L + .2, H, t, C.hull, 0, yc, s * (Wd / 2 + t / 2)); rb(L + .24, .16, t + .04, C.teal, 0, -.34, s * (Wd / 2 + t / 2 + .02), .05); });
  rb(t, H, Wd + 2 * t, C.hull, -L / 2 - t / 2, yc, 0);
  const bowLen = 1.1, side = Math.hypot(bowLen, Wd / 2 + t);
  [-1, 1].forEach(s => { const o = rb(side, H, t, C.hull, L / 2 + bowLen / 2, yc, s * (Wd / 4 + t / 2)); o.rotation.y = s * Math.atan2(Wd / 2 + t, bowLen); });
  const tri = new THREE.Shape(); tri.moveTo(0, -Wd / 2); tri.lineTo(bowLen, 0); tri.lineTo(0, Wd / 2); tri.closePath();
  const prow = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: .08, bevelEnabled: false }), mat('#D9A06A')); prow.rotation.x = Math.PI / 2; prow.position.set(L / 2, -.02, 0); prow.receiveShadow = true; g.add(prow);
  /* its own plank floor just under the deck surface: hidden by the deck blocks while moored, it carries the riders on the trip */
  for (let i = 0; i < 5; i++){ const w = Wd / 5; rb(L, .1, w - .03, i % 2 ? '#C68A55' : '#D49A63', 0, -.07, -Wd / 2 + w / 2 + i * w, .02); }
  /* cream rim along the top, low enough to step over in the game's eyes */
  [-1, 1].forEach(s => rb(L + .3, .14, .26, C.cream, 0, .14, s * (Wd / 2 + t / 2)));
  rb(.26, .14, Wd + 2 * t + .1, C.cream, -L / 2 - t / 2, .14, 0);
  /* mast, boom and a cream sail with a teal band; a little sun-yellow flag on top */
  const mx = -.4, mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, 3.4, 10), mat(C.dark)); mast.position.set(mx, 1.7, 0); mast.castShadow = true; g.add(mast);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.1, 8), mat(C.dark)); boom.rotation.z = Math.PI / 2; boom.position.set(mx - .95, .75, 0); g.add(boom);
  const sail = new THREE.Shape(); sail.moveTo(0, 0); sail.lineTo(-1.9, 0); sail.quadraticCurveTo(-1.1, 1.3, 0, 2.5); sail.closePath();
  const sm = new THREE.Mesh(new THREE.ShapeGeometry(sail, 12), new THREE.MeshStandardMaterial({ color: C.cream, side: THREE.DoubleSide, roughness: .85 })); sm.position.set(mx - .05, .82, 0); sm.castShadow = true; g.add(sm);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .22), new THREE.MeshStandardMaterial({ color: C.teal, side: THREE.DoubleSide, roughness: .85 })); band.position.set(mx - .7, 1.55, .01); g.add(band);
  const flag = new THREE.Mesh(new THREE.ConeGeometry(.16, .42, 3), mat(C.sun)); flag.rotation.z = -Math.PI / 2; flag.position.set(mx + .22, 3.28, 0); g.add(flag);
  /* a life ring on the stern */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.26, .08, 8, 20), mat('#E5484D')); ring.position.set(-L / 2 - t - .06, -.25, 0); ring.rotation.y = Math.PI / 2; g.add(ring);
  g.name = 'family boat'; return g;
}

/* deck cells of a boat whose middle sits at cell (cx, cz): 5 cells along x, 2 along z (cz and cz + 1) */
export function boatCells(cx, cz){ const out = []; for (let dx = -2; dx <= 2; dx++) for (const dz of [0, 1]) out.push([cx + dx, cz + dz]); return out; }
