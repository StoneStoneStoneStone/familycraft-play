// Trees grow back (owner 2026-12-08): an island tree that was felled comes back at the same spot, first as a sapling, then as a full tree.
// The rule follows the night: a felled spot (its bottom log dug out, see felled()) that is still empty when night falls gets a sapling at the next sunrise (after TUNING.regrow.saplingNights nights);
// a sapling that is still there when night falls becomes the full tree at the following sunrise (after TUNING.regrow.treeNights nights).
// Nothing grows where someone stands, where the ground was dug or farmed, or where blocks were built on or right beside the trunk.
// The host (or a lone player) decides; every changed block is sent to the others like a normal block edit, so everyone sees the same island.
// No imports: the caller hands in the block ids, the tree ground and the tree builder, so tests run this without a browser.

export const NIGHT_HOUR = 19.5, DAWN_HOUR = 6;   // the clock's night and morning phases (engine/world/clock.js PHASES)

// did the hour pass `mark` going forwards from a to b? (the clock only moves forwards; a jump of half a day or more, like a load, is not a passing)
export function crossed(a, b, mark){ const step = ((b - a) + 24) % 24; if (!step || step >= 12) return false; return ((mark - a) + 24) % 24 < step || ((mark - a) + 24) % 24 === 0; }

export class Regrow {
  // trees: [[x, z, h]] island tree spots; groundTop(x, z) = the layout's ground height (the first air cell above the ground);
  // B: block ids { log, leaves }; ground: block ids a tree may root in; build(W, x, y0, z, h): the island's own full-tree builder, trunk from y0
  constructor({ world, trees, groundTop, B, ground, build, tuning, saved }){
    Object.assign(this, { W: world, trees, groundTop, B, ground, build, T: tuning });
    this.spots = new Map(trees.map(t => [t[0] + ',' + t[1], t]));
    this.state = new Map(Object.entries(saved || {}));   // key -> { s: 0 felled | 1 sapling, n: nights waited, a: 1 once a night has fallen on it }
    this.pending = [];                                    // spots due to grow this morning, waiting for a player to step away
  }
  save(){ return Object.fromEntries(this.state); }
  base(x, z){ return this.groundTop(x, z); }
  // what stands at a tree spot now: 'tree', 'sapling', 'empty' (felled, ground fine, room to grow) or 'blocked' (dug, farmed or built over)
  look(x, z){
    const W = this.W, y0 = this.base(x, z), { log, leaves } = this.B;
    if (!this.ground.includes(W.get(x, y0 - 1, z))) return 'blocked';
    const at = (dx, dy, dz) => W.get(x + dx, y0 + dy, z + dz), natural = b => !b || b === leaves || b === log;
    for (let dy = 0; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!natural(at(dx, dy, dz))) return 'blocked';
    if (at(0, 0, 0) === log) return at(0, 1, 0) === leaves && at(0, 2, 0) !== log ? 'sapling' : 'tree';
    return 'empty';
  }
  // a block was dug out: if it was the bottom log of an island tree (or of a sapling), remember that spot as felled; it waits for the next night
  felled(x, y, z){
    const k = x + ',' + z; if (!this.spots.has(k) || y !== this.base(x, z) || this.W.get(x, y, z)) return false;
    this.state.set(k, { s: 0, n: 0, a: 0 }); this.pending = this.pending.filter(p => p !== k); return true;
  }
  // night falls: every felled spot and every sapling we planted starts (or keeps) waiting; a spot that holds a grown tree again is forgotten
  dusk(){
    for (const [k, st] of this.state){
      const [x, z] = this.spots.get(k) || [], what = x == null ? 'gone' : this.look(x, z);
      if (what === 'gone' || what === 'tree' || (what === 'sapling' && st.s === 0)) this.state.delete(k);
      else if (what === 'empty'){ if (st.s === 1){ st.s = 0; st.n = 0; } st.a = 1; }   // a sapling that was pulled out starts again
      else if (what === 'sapling') st.a = 1;
      else st.a = 0;   // built over, dug or farmed tonight: it waits, and grows only after a night it was free
    }
  }
  // sunrise: each spot that waited through the night counts one more night; those that waited long enough grow (now, or once nobody stands there)
  dawn(){
    const R = this.T || {};
    for (const [k, st] of this.state){
      if (!st.a) continue; st.a = 0; st.n++;
      if (st.n >= (st.s === 0 ? R.saplingNights ?? 1 : R.treeNights ?? 1) && !this.pending.includes(k)) this.pending.push(k);
    }
  }
  // grow what is due; standing(x, z) says whether a player stands on or next to the spot. Returns the cells that changed, [[x, y, z, b]].
  grow(standing = () => false){
    const out = [], W = this.W, { log, leaves } = this.B;
    const put = (x, y, z, b, over = false) => { const c = W.get(x, y, z); if (c === b || (c && !(over && (c === leaves || c === log)))) return; if (W.set(x, y, z, b) !== false) out.push([x, y, z, b]); };
    this.pending = this.pending.filter(k => {
      const st = this.state.get(k), t = this.spots.get(k); if (!st || !t) return false;
      const [x, z, h] = t, what = this.look(x, z), y0 = this.base(x, z);
      if (what === 'blocked' || what === 'tree' || (st.s === 1 && what !== 'sapling') || (st.s === 0 && what !== 'empty')){ this.state.delete(k); return false; }
      if (standing(x, z)) return true;   // try again in a moment
      if (st.s === 0){   // the sapling: one log and a little round crown of five leaves with one on top
        put(x, y0, z, log, true); put(x, y0 + 1, z, leaves, true); put(x, y0 + 2, z, leaves, true);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => put(x + dx, y0 + 1, z + dz, leaves));
        this.state.set(k, { s: 1, n: 0, a: 0 });
      } else {           // the full tree: clear the sapling's crown, then the island's own tree with its old height
        [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { for (let dy = 1; dy <= 2; dy++) if (W.get(x + dx, y0 + dy, z + dz) === leaves){ W.set(x + dx, y0 + dy, z + dz, 0); out.push([x + dx, y0 + dy, z + dz, 0]); } });
        const before = new Map(); for (let dy = 0; dy <= h + 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) before.set((x + dx) + ',' + (y0 + dy) + ',' + (z + dz), W.get(x + dx, y0 + dy, z + dz));
        this.build(W, x, y0, z, h);
        for (const [c, b0] of before){ const [cx, cy, cz] = c.split(',').map(Number), b = W.get(cx, cy, cz); if (b !== b0) out.push([cx, cy, cz, b]); }
        // the cleared crown cells the tree filled again are reported twice; the last entry wins on the other side, which is the right block
        this.state.delete(k);
      }
      return false;
    });
    return out;
  }
}
