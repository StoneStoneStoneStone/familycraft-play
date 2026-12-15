// Ores grow back on the home island (owner pick D8A, 2026-12-10, design/mine/MINE-SPEC.md): a natural ore block that was mined comes back in the
// same cell. Buried ores (iron, copper, silver, diamond) follow the night like the trees (engine/world/regrow.js): a mined cell counts the nights
// that fall after it was mined and, once it has waited TUNING.oreRegrow.<ore>Nights, turns back into that ore at sunrise, if the cell is still
// empty and nobody stands in it. At most <ore>Cap of each ore come back per sunrise (oldest first); the rest wait for the next sunrise.
// A cell somebody built in is never replaced: it waits until it is empty again. The volcano coal seam cells come back on a timer instead
// (seamSec seconds of the host's play time each), never through the night queue. Gold never grows on the island (it comes from the mine).
// The host (or a lone player) decides; every changed block is sent to the others like a normal block edit. No imports: tests run it without a browser.

export const NIGHT_ORES = ['iron', 'copper', 'silver', 'diamond'];

export class OreRegrow {
  // B: block ids { coal_ore, iron_ore, copper_ore, silver_ore, diamond_ore }; seams: [[x, z]] the volcano coal cells; tuning: TUNING.oreRegrow
  constructor({ world, B, seams = [], tuning, saved }){
    Object.assign(this, { W: world, B, T: tuning || {} });
    this.ore = new Map(NIGHT_ORES.map(o => [B[o + '_ore'], o]));
    this.seams = new Set(seams.map(([x, z]) => x + ',' + z));
    const s = saved || {};
    this.cells = new Map(Object.entries(s.c || {}));   // 'x,y,z' -> { o: ore name, n: nights waited, a: 1 once a night has fallen on it, t: order mined }
    this.seam = new Map(Object.entries(s.s || {}));    // 'x,y,z' -> seconds left before the coal comes back
    this.seq = s.q || 0;
    this.pending = [];                                 // cells due this sunrise, waiting for a player to step away
    this.used = {};                                    // how many of each ore came back since the last sunrise
  }
  save(){ return { c: Object.fromEntries(this.cells), s: Object.fromEntries(this.seam), q: this.seq }; }
  nights(o){ return this.T[o + 'Nights'] ?? 1; }
  cap(o){ return this.T[o + 'Cap'] ?? 1; }
  // a block was dug out of x,y,z; `was` = the block id it held. Returns true when the cell is now waiting to grow back.
  mined(x, y, z, was){
    if (this.W.get(x, y, z)) return false;
    const k = x + ',' + y + ',' + z;
    if (was === this.B.coal_ore && this.seams.has(x + ',' + z)){ this.seam.set(k, this.T.seamSec ?? 180); return true; }
    const o = this.ore.get(was); if (!o) return false;
    this.cells.set(k, { o, n: 0, a: 0, t: ++this.seq }); this.pending = this.pending.filter(p => p !== k); return true;
  }
  dusk(){ for (const st of this.cells.values()) st.a = 1; }
  // sunrise: each cell a night fell on counts one more night; the ones that waited long enough are due, oldest first
  dawn(){
    this.used = {};
    const due = [];
    for (const [k, st] of this.cells){ if (!st.a) continue; st.a = 0; st.n++; if (st.n >= this.nights(st.o)) due.push([k, st.t]); }
    this.pending = due.sort((a, b) => a[1] - b[1]).map(d => d[0]);
  }
  // place what is due; standing(x, y, z) says whether a player stands in or right next to the cell. Returns [[x, y, z, b]] changed cells.
  grow(standing = () => false){
    const out = [];
    this.pending = this.pending.filter(k => {
      const st = this.cells.get(k); if (!st) return false;
      if ((this.used[st.o] || 0) >= this.cap(st.o)) return false;   // over this sunrise's cap: it stays mined and tries again next sunrise
      const [x, y, z] = k.split(',').map(Number);
      if (this.W.get(x, y, z)) return false;                         // built in (or filled): never replaced, waits for the next sunrise
      if (standing(x, y, z)) return true;                            // try again in a moment
      const b = this.B[st.o + '_ore']; if (this.W.set(x, y, z, b) === false) return false;
      this.cells.delete(k); this.used[st.o] = (this.used[st.o] || 0) + 1; out.push([x, y, z, b]); return false;
    });
    return out;
  }
  // the coal seam: dt seconds of the host's play time pass. Returns [[x, y, z, b]] changed cells.
  tick(dt, standing = () => false){
    const out = [];
    for (const [k, left] of this.seam){
      const s = left - dt; if (s > 0){ this.seam.set(k, s); continue; }
      const [x, y, z] = k.split(',').map(Number);
      if (this.W.get(x, y, z) || standing(x, y, z)){ this.seam.set(k, 0); continue; }   // waits until the cell is clear
      if (this.W.set(x, y, z, this.B.coal_ore) === false) continue;
      this.seam.delete(k); out.push([x, y, z, this.B.coal_ore]);
    }
    return out;
  }
}
