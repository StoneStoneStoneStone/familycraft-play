// Build pieces drawn in the world (night hunters Part 2, owner pick A "cozy cottage", design/night-hunters/part2/lowpoly.md):
// the voxel renderer skips piece cells (they have no tex), so this keeps one small low-poly model per piece cell, in step with
// the world. Light-oak boards, darker oak frames, iron-grey nails, knobs and hinges; chunky rounded clay boxes, a few hundred
// triangles each. Doors and gates swing (open inward, away from the side they were built from), and wobble when knocked.
// Local frame of a model: the piece plane runs along x (-.5..+.5), front (toward the builder) is +z, ROT(f) turns it into place.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clay } from '../fx/materials.js';
import { BLOCKS, BLOCK } from './voxel.js';
import { ROT } from './piece-ids.js';
import { TUNING } from '../data/tuning.js';

const C = { L: '#EFA043', L2: '#F6B552', D: '#995225', I: '#575F63', N: '#AAB4B6' };
const geos = new Map();
function box(w, h, d, col, x, y, z, r = .025){ const k = [w, h, d, r].join(); let g = geos.get(k);
  if (!g){ g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)); geos.set(k, g); }
  const m = new THREE.Mesh(g, clay(C[col], { roughness: .82 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
function knob(x, y, z){ const m = new THREE.Mesh(geos.get('knob') || geos.set('knob', new THREE.SphereGeometry(.075, 8, 6)).get('knob'), clay(C.I, { roughness: .6 })); m.scale.z = .6; m.position.set(x, y, z); m.castShadow = true; return m; }
const PLANE_Z = .38;   /* the closed leaf sits near the front of its cell, so it swings in and lies along the side jamb */

/* a door: the leaf (4 boards between 2 stiles, a lintel on top, 2 hinges, knobs both faces) hangs from a pivot at the left edge */
function door(){ const g = new THREE.Group(), leaf = new THREE.Group(); leaf.position.set(-.5, 0, PLANE_Z); g.add(leaf);
  for (let i = 0; i < 4; i++) leaf.add(box(.2, 1.8, .12, i % 2 ? 'L2' : 'L', .2 + i * .2, .9, 0));
  for (const x of [.05, .95]) leaf.add(box(.1, 1.8, .15, 'D', x, .9, 0));
  leaf.add(box(1, .2, .16, 'D', .5, 1.9, 0, .04));
  for (const y of [.48, 1.42]) for (const s of [-1, 1]) leaf.add(box(.13, .2, .03, 'I', .09, y, s * .085, .01));
  for (const s of [-1, 1]) leaf.add(knob(.77, .91, s * .1));
  g.userData.leaf = leaf; return g; }
/* a gate: two posts at the cell edges, a board leaf with one diagonal brace and a latch, hung from the left post */
function gate(){ const g = new THREE.Group(), leaf = new THREE.Group(); leaf.position.set(-.42, 0, 0); g.add(leaf);
  for (const x of [-.5, .5]){ g.add(box(.16, 1.32, .18, 'D', x, .66, 0)); g.add(box(.2, .18, .22, 'D', x, 1.4, 0, .035)); }
  for (let i = 0; i < 4; i++) leaf.add(box(.21, 1.1, .12, i % 2 ? 'L2' : 'L', .105 + i * .21, .65, 0, .03));
  const br = box(.12, 1.05, .04, 'D', .42, .65, .08); br.rotation.z = -.66; leaf.add(br);
  for (const y of [.35, 1.0]) leaf.add(box(.14, .16, .03, 'I', .07, y, .075, .01));
  leaf.add(box(.2, .07, .05, 'I', .78, .7, .085, .01));
  g.userData.leaf = leaf; return g; }
/* the open cross-lattice window: dark jambs, light rails, one upright and two half rails, nail heads on the corners */
function windowFrame(){ const g = new THREE.Group();
  for (const x of [-.43, .43]) g.add(box(.14, .72, .18, 'D', x, .5, 0));
  for (const y of [.07, .93]) g.add(box(1, .14, .18, 'L', 0, y, 0, .03));
  g.add(box(.09, .72, .11, 'L', 0, .5, 0, .015)); g.add(box(.72, .09, .11, 'L2', 0, .5, 0, .015));
  for (const x of [-.43, .43]) for (const y of [.07, .93]) g.add(knob(x, y, .1));
  return g; }
/* a fence post with its cap; rails reach out to each neighbour that is a fence, a gate or a solid block */
function fence(W, x, y, z){ const g = new THREE.Group();
  g.add(box(.18, 1.32, .18, 'D', 0, .66, 0)); g.add(box(.24, .18, .24, 'D', 0, 1.4, 0, .035));
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nb = BLOCKS[W.get(x + dx, y, z + dz)];
    if (!nb || !(nb.piece ? nb.piece.kind === 'fence' || nb.piece.kind === 'gate' : nb.solid)) continue;
    for (const ry of [.44, 1.04]){ const r = box(.42, .18, .12, 'L', 0, ry, 0); r.position.x = dx * .29; r.position.z = dz * .29; if (dz) r.rotation.y = Math.PI / 2; g.add(r); } }
  return g; }

/* a fresh model of a piece kind, alone (the held item, the build guide); a fence shows its two rails as if in a line */
export function pieceModel(kind){ if (kind === 'door') return door(); if (kind === 'gate') return gate(); if (kind === 'window') return windowFrame();
  return fence({ get: (x, y, z) => x !== 0 && z === 0 ? BLOCK.fence : 0 }, 0, 0, 0); }

export class Pieces {
  constructor(g){ this.g = g; this.root = new THREE.Group(); this.root.name = 'pieces'; g.scene.add(this.root); this.map = new Map(); this.world = null; }
  // a world was made or loaded: find every piece cell (once), then follow the world's edits (world.pieceEdits, filled by World.set)
  scan(){ const W = this.g.world; for (const p of this.map.values()) this.root.remove(p.m); this.map.clear(); this.world = W; W.pieceEdits = new Set(); W.piecesLoaded = W.loadCount;
    const c = W.cells, isP = BLOCKS.map(b => !!b.piece); for (let i = 0; i < c.length; i++) if (isP[c[i]]) W.pieceEdits.add(i); }
  update(dt){ const W = this.g.world; if (!W) return; if (W !== this.world || W.piecesLoaded !== W.loadCount) this.scan();
    if (W.pieceEdits.size){ const near = new Set();
      for (const i of W.pieceEdits){ const x = i % W.N, z = Math.floor(i / W.N) % W.N, y = Math.floor(i / (W.N * W.N)); near.add(i);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (W.inside(x + dx, y, z + dz) && BLOCKS[W.get(x + dx, y, z + dz)].piece?.kind === 'fence') near.add(W.idx(x + dx, y, z + dz)); }   /* fence rails follow their neighbours */
      W.pieceEdits.clear(); for (const i of near) this.sync(i); }
    const sp = (TUNING.night.doorSwing || 7) * dt;
    for (const p of this.map.values()){ const leaf = p.m.userData.leaf; if (!leaf) continue;
      p.cur += Math.max(-sp, Math.min(sp, p.want - p.cur)); p.wob = Math.max(0, p.wob - dt);
      const w = p.wob > 0 ? Math.sin(p.wob * 38) * p.wob * .5 : 0; leaf.rotation.y = p.cur + w; leaf.rotation.z = w * .15; }
  }
  sync(i){ const W = this.world, x = i % W.N, z = Math.floor(i / W.N) % W.N, y = Math.floor(i / (W.N * W.N)), b = W.cells[i], P = BLOCKS[b]?.piece, old = this.map.get(i);
    const key = P && !P.upper ? b + (P.kind === 'fence' ? ':' + [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => W.get(x + dx, y, z + dz)).join('.') : '') : '';
    if (old && old.key === key){ old.want = P.open ? Math.PI / 2 : 0; return; }
    const was = old && old.cur; if (old){ this.root.remove(old.m); this.map.delete(i); } if (!key) return;
    const m = P.kind === 'door' ? door() : P.kind === 'gate' ? gate() : P.kind === 'window' ? windowFrame() : fence(W, x, y, z);
    m.position.set(W.wx(x), y, W.wx(z)); m.rotation.y = ROT(P.f); this.root.add(m);
    const want = P.open ? Math.PI / 2 : 0, cur = old && old.m.userData.leaf ? was : want;   /* a door that just changed state swings from where it was */
    this.map.set(i, { key, m, want, cur, wob: 0 }); }
  /* a skeleton knocked: the door or gate at cell (x, y, z) rocks a little (never breaks) */
  wobble(x, y, z){ const W = this.world; if (!W) return; let i = W.idx(x, y, z); if (BLOCKS[W.get(x, y, z)]?.piece?.upper) i = W.idx(x, y - 1, z); const p = this.map.get(i); if (p) p.wob = TUNING.night.knockWobble || .45; }
}
