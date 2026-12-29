// Apple trees (crop harvest Task 4, spec docs/superpowers/specs/2026-12-16-crop-harvest-design.md section 2, owner picks 2026-12-16):
// a few island trees carry apples. Their crowns show the `fruit_leaves` block (leaves with chunky red apple cubes, engine/world/voxel.js).
// Tap the trunk with anything but an axe (engine/world/harvest.js `shake`): the tree wobbles, leaves fly, and TUNING.fruitTree.apples apples
// fall from under the crown, bounce once and roll toward the shaker (TUNING.pickup.fallSec), then fly to them (addressed drops, engine/entity/things.js). The crown turns back to plain leaves and the fruit grows again after
// TUNING.fruitTree.regrowNights sunrises. A felled apple tree grows back through engine/world/regrow.js and comes back with fruit.
// Host-authoritative: the host (or a lone player) decides; a guest asks through net 'reap' kind 'shake', and the host answers everyone with
//   fruit {id, r, n, by, left}   tree `id` is now ripe (r 1) or bare (r 0); a shake also carries n = apples given, by = who shook, left = nights to wait
// Tree ids are the index into the chosen list. The host draws the list once (FruitTrees.pick, at most MAX_TREES) and saves it; guests get it in the snapshot.
import { TUNING } from '../data/tuning.js';

export const MAX_TREES = 12;   /* one cap for the draw, the saved list and what a guest accepts (admin fruitTree.count max) */
const CROWN = (cb, x, z, top) => { for (let dy = -2; dy <= 1; dy++){ const rad = dy === 1 ? 1 : 2; for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) cb(x + dx, top + dy, z + dz); } };
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };

export class FruitTrees {
  /* `count` trees from `trees` ([[x, z, h]]) that pass `ok` (a tree the island really built): the nearest `pool` to `near` [x, z], then a fixed-seed draw
     among them. The host picks once (the first load with apple trees) and the list is saved and sent in the snapshot, so every device uses the same trees. */
  static pick(trees, count, { near = null, pool = 12, seed = 20261216, ok = () => true } = {}){
    let list = trees.filter(ok); if (near) list.sort((a, b) => Math.hypot(a[0] - near[0], a[1] - near[1]) - Math.hypot(b[0] - near[0], b[1] - near[1]) || a[0] - b[0] || a[1] - b[1]);
    count = Math.max(0, Math.min(MAX_TREES, Math.floor(count) || 0)); list = list.slice(0, Math.max(count, pool)); let s = seed >>> 0 || 1; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = list.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list.slice(0, count);
  }
  // world; trees [[x, z, h]] (the chosen ones); groundTop(x, z) = the first air cell above the layout ground; trunkH(h) = the built trunk height;
  // B = { log, leaves, fruit }; saved = { t: [[x, z, h]] the trees, s: { [id]: [ripe 0/1, nights waited] } }; g = the game (side effects: drops, net, sound) or null
  constructor({ world, trees, groundTop, trunkH = h => h, B, saved = null, g = null }){
    Object.assign(this, { W: world, groundTop, trunkH, B, g }); this.setTrees(trees);
    if (saved) this.load(saved);
  }
  setTrees(trees){ this.trees = trees; this.cols = new Map(trees.map((t, i) => [t[0] + ',' + t[1], i])); this.state = trees.map(() => ({ r: 0, n: 0 })); }
  /* a saved or sent tree list: at most 12 trees of three integers inside the world, or null */
  static cleanTrees(t, N = 1e4){ return Array.isArray(t) && t.length <= MAX_TREES && t.every(e => Array.isArray(e) && e.length === 3 && e.every(Number.isInteger) && e[0] >= 0 && e[1] >= 0 && e[0] < N && e[1] < N && e[2] > 0 && e[2] < 20) ? t.map(e => e.slice()) : null; }
  get T(){ return TUNING.fruitTree || {}; }
  save(){ return { t: this.trees.map(e => e.slice()), s: Object.fromEntries(this.state.map((s, i) => [i, [s.r, s.n]])) }; }
  load(saved){ const t = FruitTrees.cleanTrees(saved?.t, this.W.N || 1e4); if (t) this.setTrees(t);
    for (const [k, v] of Object.entries(saved?.s || {})){ const i = Number(k); if (!Number.isInteger(i) || i < 0 || i >= this.state.length || !Array.isArray(v)) continue;
    this.state[i] = { r: v[0] === 1 ? 1 : 0, n: Math.max(0, Math.min(99, v[1] | 0)) }; } }
  snapshot(){ return this.save(); }
  ripe(id){ return this.state[id]?.r === 1; }
  left(id){ const s = this.state[id]; return s ? Math.max(1, Math.round(this.T.regrowNights ?? 2) - s.n) : 0; }
  base(id){ const [x, z] = this.trees[id]; return this.groundTop(x, z); }
  top(id){ return this.base(id) + this.trunkH(this.trees[id][2]); }
  /* the tree whose trunk holds cell (x, y, z), or -1; runs every frame for the main button, so it is one map lookup and one block read */
  idAt(x, y, z){ const i = this.cols.get(x + ',' + z); if (i === undefined) return -1; const y0 = this.base(i);
    return y >= y0 && y < this.top(i) && this.W.get(x, y, z) === this.B.log ? i : -1; }
  isTrunk(x, y, z){ return this.idAt(x, y, z) >= 0; }
  /* the whole tree as the island built it: every trunk block, a crown block right on top */
  intact(id){ const [x, z] = this.trees[id], y0 = this.base(id), t = this.top(id), W = this.W;
    for (let y = y0; y < t; y++) if (W.get(x, y, z) !== this.B.log) return false;
    const c = W.get(x, t, z); return c === this.B.leaves || c === this.B.fruit; }
  /* turn the crown's outside leaves to fruit (about two in five, picked by cell, always at least 3) or every fruit back to leaves; returns [[x, y, z, b]] changed */
  setFruit(id, on){ const [x, z] = this.trees[id], W = this.W, { leaves, fruit } = this.B, out = [], cand = [];
    CROWN((a, b, c) => { const k = W.get(a, b, c);
      if (!on){ if (k === fruit){ W.set(a, b, c, leaves); out.push([a, b, c, leaves]); } return; }
      if (k !== leaves) return; const open = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([u, v, w]) => !W.get(a + u, b + v, c + w));
      if (open) cand.push([a, b, c, hash(a, b, c)]); }, x, z, this.top(id));
    if (on){ const pick = cand.filter(p => p[3] % 5 < 2); for (const p of cand.sort((p, q) => p[3] - q[3])){ if (pick.length >= 3) break; if (!pick.includes(p)) pick.push(p); }
      for (const [a, b, c] of pick){ W.set(a, b, c, fruit); out.push([a, b, c, fruit]); } }
    return out; }
  /* once per island (save flag fruitTreesV1): each chosen tree still standing whole gets its fruit; a felled one waits and gets it when it grows back */
  migrate(){ let n = 0; this.trees.forEach((t, i) => { if (this.intact(i)){ this.setFruit(i, true); this.state[i] = { r: 1, n: 0 }; n++; } else this.state[i] = { r: 0, n: 0 }; }); return n; }
  /* every load: the crowns match the saved state (an older trunk lift rebuilds crowns as plain leaves) */
  dress(){ this.trees.forEach((t, i) => { if (this.ripe(i) && this.intact(i) && !this.hasFruit(i)) this.setFruit(i, true); else if (!this.ripe(i)) this.setFruit(i, false); }); }
  hasFruit(id){ const [x, z] = this.trees[id]; let f = false; CROWN((a, b, c) => { if (this.W.get(a, b, c) === this.B.fruit) f = true; }, x, z, this.top(id)); return f; }
  /* a felled apple tree just grew back (regrow.js builds it): it comes with fruit */
  regrown(x, z){ const i = this.cols.get(x + ',' + z); if (i === undefined) return []; this.state[i] = { r: 1, n: 0 }; const n = this.g?.net; if (n?.on) n.send({ k: 'fruit', id: i, r: 1 }); return this.setFruit(i, true); }   /* guests learn it is ripe too (the blocks follow as blk) */
  /* sunrise: each bare tree counts a night; after regrowNights its fruit is back. Returns the changed cells and the ids that ripened */
  dawn(){ const out = [], ids = [], need = Math.max(1, Math.round(this.T.regrowNights ?? 2));
    this.state.forEach((s, i) => { if (s.r) return; s.n++; if (s.n < need || !this.intact(i)) return; s.r = 1; s.n = 0; out.push(...this.setFruit(i, true)); ids.push(i); });
    return { cells: out, ids }; }

  // ---- the game side (host) ----
  /* the host shakes tree `id` for player `by`: a ripe tree gives TUNING.fruitTree.apples apples addressed to `by` and turns bare; returns the apples given.
     A second shake in the same tick finds it bare (0), so two players shaking together get one tree's apples. */
  shake(id, by){ const g = this.g; if (!Number.isInteger(id) || id < 0 || id >= this.trees.length) return 0;
    let n = 0, cells = [];
    if (this.ripe(id)){ n = Math.max(0, Math.round(this.T.apples ?? 3)); this.state[id] = { r: 0, n: 0 }; cells = this.setFruit(id, false); }
    if (!g) return n;
    const net = g.net; for (const [x, y, z, b] of cells) if (net.on) net.send({ k: 'blk', x, y, z, b });
    if (n){ const [x, z] = this.trees[id], t = this.top(id), W = g.world;
      const who = by === net.id ? g.player.body : net.remotes?.get(by)?.pos, wait = Math.max(0, TUNING.pickup?.fallSec ?? 1.2);
      for (let i = 0; i < n; i++){ const a = i * 2.1 + id, c = W.center(x, t - 3, z), px = c.x + Math.sin(a) * 1.1, pz = c.z + Math.cos(a) * 1.1;   /* just under the crown, beside the trunk */
        const dx = (who?.x ?? px) - px, dz = (who?.z ?? pz) - pz, d = Math.hypot(dx, dz) || 1;   /* they fall, bounce once and roll toward the shaker, then fly in */
        g.drops.spawn('apple', px, c.y - .45, pz, { n: 1, to: by, pop: false, wait: wait + i * .08, roll: [dx / d * 2.4, dz / d * 2.4] }); }
      g.track('farm', { action: 'shake', crop: 'apple', n }); g.saveSoon(); }
    const m = { k: 'fruit', id, r: this.state[id].r, n, by, left: this.left(id) };
    if (net.on) net.send(m); this.heard(m);
    return n; }
  /* what the host said, on every device: the state, and for a shake the wobble, the leaves, the rustle and (to the shaker) the hint when it was bare */
  heard(m){ const g = this.g, i = m.id; if (!g || !Number.isInteger(i) || i < 0 || i >= this.trees.length) return;
    this.state[i].r = m.r === 1 ? 1 : 0; if (m.r === 1) this.state[i].n = 0;
    if (m.by === undefined) return;
    this.fx(i, m.n > 0);
    if (m.by === g.net.id && !m.n) g.hud.say(g.t(m.left === 1 ? 'tree_no_fruit_one' : 'tree_no_fruit', { n: m.left }), 3000); }
  /* the trunk wobbles like a dug block (a slightly bigger stand-in copy that springs side to side), leaves fall from the crown, the harvest rustle */
  fx(id, apples){ const g = this.g, W = g.world, [x, z] = this.trees[id], y0 = this.base(id), t = this.top(id), P = g.player.body;
    const at = W.center(x, t - 3, z); if (Math.hypot(at.x - P.x, at.z - P.z) > 24) return;   /* under the crown, where the camera sees the leaves come down */
    g.sound.play('harvest');
    for (let k = 0; k < 3; k++){ const a = k * 2.09 + id, p = at.clone(); p.x += Math.sin(a) * 1.3; p.z += Math.cos(a) * 1.3;
      g.particles.burst(p, { color: k % 2 ? '#63C056' : '#4FAD47', n: 12, speed: 2.2, up: 1, size: 1.6, life: 1.4, gravity: 3 }); }
    if (apples) g.particles.burst(at, { color: '#E8473B', n: 6, speed: 1.8, up: 2, size: 1.1 });
    this.wob?.parts.forEach(m => g.scene.remove(m));
    const parts = []; for (let y = y0; y < t; y++){ const m = W.proxy(x, y, z); if (!m) continue; m.scale.setScalar(1.04); g.scene.add(m); parts.push(m); }
    this.wob = { parts, t: 0, y0, x: W.center(x, y0, z).x }; this.wobSeen = (this.wobSeen || 0) + 1; }
  update(dt){ const w = this.wob, g = this.g; if (!w || !g) return; w.t += dt; const T = w.t;
    if (T > .6){ w.parts.forEach(m => g.scene.remove(m)); this.wob = null; return; }
    const s = .09 * Math.exp(-T * 6) * Math.sin(T * 34);   /* sideways sway, bigger toward the top of the trunk */
    w.parts.forEach((m, k) => { m.position.x = w.x + s * (k + 1) * .6; m.rotation.z = -s * .5; }); }
}
