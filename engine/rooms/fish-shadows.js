// Fish shadows (design/fishing/shadows/motion.md; owner change 2026-12-10): soft ink-blue fish silhouettes lying flat on the water.
// ONE fish shape only, in 3 sizes (S / M / L), for EVERY catch: the crab, squid, eel and odd finds use the fish shape of their size class,
// so children guess what is coming. No night rim, no eye marks (they would give the night animals away).
//   Idle:     1-3 shadows per fishing stop drift slowly to and fro along the bank in their own water pocket (no gameplay random: a hash of the stop).
//   Approach: when the bobber lands, one shadow of the reserved catch's size swims in from deeper water and stops with its nose under the float.
//   Nibble:   a small nudge forward and back on each false nibble. Bite: it dims so the big ring owns the moment.
//   Miss / scared / reeled in: it turns and darts off toward open water, fading. Catch: it fades in place.
// Only the caster sees their approach shadow (co-op: a friend sees the idle ones and your bobber, not your approach shadow).
// Flat alpha quads (one shared canvas texture, one small material each): at most 15 idle + 1 active, hidden when far from the player.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { isNight, shadowLength } from './fishing-rules.js';

const T = () => TUNING.fishing;
const ASPECT = .5;   // the silhouette is half as wide as it is long (texture 256 x 128)
let TEX = null;
/* the one fish silhouette: rounded body, small fins, forked tail, nose along +x; white on clear, the edge softened by a blur
   (TUNING.fishing.shadowEdgeSoftness of the short axis) */
function fishTexture(){
  if (TEX) return TEX;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  const blur = Math.max(1, Math.round((T().shadowEdgeSoftness ?? .08) * 64));
  x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = blur * 2; x.shadowOffsetX = 1000; x.translate(-1000, 0);   /* the shapes are drawn off the canvas and only their blurred shadow lands on it: works where ctx.filter does not (Safari before 18) */
  x.beginPath(); x.ellipse(146, 64, 92, 38, 0, 0, Math.PI * 2); x.fill();                                               /* body */
  x.beginPath(); x.moveTo(70, 64); x.quadraticCurveTo(42, 40, 16, 22); x.quadraticCurveTo(30, 64, 16, 106); x.quadraticCurveTo(42, 88, 70, 64); x.fill();   /* forked tail */
  x.beginPath(); x.moveTo(120, 30); x.quadraticCurveTo(150, 8, 178, 30); x.fill();                                      /* back fin */
  x.beginPath(); x.moveTo(126, 98); x.quadraticCurveTo(146, 118, 166, 98); x.fill();                                    /* belly fin */
  x.beginPath(); x.ellipse(170, 86, 20, 9, .5, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(170, 42, 20, 9, -.5, 0, Math.PI * 2); x.fill();   /* side fins */
  TEX = new THREE.CanvasTexture(c); TEX.colorSpace = THREE.SRGBColorSpace; TEX.anisotropy = 4; return TEX;
}
const GEO = (() => { let g = null; return () => g || (g = new THREE.PlaneGeometry(1, ASPECT).rotateX(-Math.PI / 2)); })();
/* a deterministic 0..1 from a few integers (idle shadows never use the game's random draws) */
const hash = (...n) => { let h = 2166136261; for (const v of n){ h ^= (v | 0) + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; } return ((h >>> 0) % 100000) / 100000; };
const ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
const angTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class FishShadows {
  constructor(game, fishing){ this.g = game; this.F = fishing; this.idle = []; this.active = null; this.built = false; this.group = new THREE.Group(); this.group.name = 'fish shadows'; this.group.userData.softChar = true; game.scene.add(this.group); }   /* softChar: drawn in the soft look's sharp character pass, so the painterly filter does not smear a small faint shadow away (it hid the S shadow) */
  mesh(len){ const m = new THREE.Mesh(GEO(), new THREE.MeshBasicMaterial({ map: fishTexture(), color: T().shadowDayColor, transparent: true, opacity: 0, depthWrite: false })); m.name = 'fish shadow'; m.renderOrder = 2; m.scale.setScalar(len); m.frustumCulled = true; this.group.add(m); return m; }
  /* the water surface the shadow lies on: the stop's own water height; a cell counts only when it is that same water, open (not a deck or boat) */
  wet(cx, cz, y0){ const R = this.g.room; if (!R.isWater || !R.isWater(cx, cz) || (R.fishBlocked && R.fishBlocked(cx, cz))) return false; return Math.abs(this.F.waterY(cx, cz) - y0) < .05; }
  /* the whole silhouette footprint (plus the bank clearance) at world (x, z) heading h lies over open water of height y0 */
  fits(x, z, h, len, y0){
    const W = this.g.world, c = T().shadowBankClearance, hx = Math.cos(h), hz = Math.sin(h), half = len / 2 + c, side = len * ASPECT / 2 + c;
    for (const a of [-1, -.5, 0, .5, 1]) for (const b of [-1, 0, 1]){ const px = x + hx * half * a - hz * side * b, pz = z + hz * half * a + hx * side * b;
      if (!this.wet(Math.round(px + W.H0), Math.round(pz + W.H0), y0)) return false; }
    return true;
  }
  /* idle shadows for every stop: water cells near the cast cell, 1-3 by how much open water there is, each with its own short path along the bank */
  build(){
    const spots = this.g.room.fishSpots || []; if (!spots.length) return; this.built = true; const W = this.g.world, t = T();
    for (const s of spots){
      const [cx, cz] = s.cast, y0 = this.F.waterY(cx, cz), cells = [];
      for (let x = cx - 4; x <= cx + 4; x++) for (let z = cz - 4; z <= cz + 4; z++){ const d = Math.hypot(x - cx, z - cz); if (d <= 4 && d >= 1 && this.wet(x, z, y0)) cells.push([x, z, hash(s.i, x, z)]); }
      const n = Math.max(t.shadowIdleMin, Math.min(t.shadowIdleMax, cells.length < 10 ? 1 : cells.length < 22 ? 2 : 3)); cells.sort((a, b) => a[2] - b[2]);
      const along = Math.atan2(s.out[0], -s.out[1]), made = [];   /* parallel to the bank: across the cast direction */
      for (const [x, z, r] of cells){ if (made.length >= n) break;
        if (made.some(m => Math.hypot(m.cx - x, m.cz - z) < 1.6)) continue;
        const q = hash(s.i, x, z, 7), size = q < .4 ? 'S' : q < .8 ? 'M' : 'L', len = shadowLength(size);   /* the local anytime life: mostly small and middle fish */
        for (const h of [along, along + Math.PI / 2]){ let L = 0;
          for (const l of [.9, .6, .35]) if (this.fits(W.wx(x) + Math.cos(h) * l, W.wx(z) + Math.sin(h) * l, h, len, y0) && this.fits(W.wx(x) - Math.cos(h) * l, W.wx(z) - Math.sin(h) * l, h, len, y0)){ L = l; break; }
          if (!L) continue;
          const m = this.mesh(len); made.push({ m, spot: s.i, cx: x, cz: z, x: W.wx(x), z: W.wx(z), y: y0 + .015, h, L, len, phase: r * Math.PI * 2, yaw: h, dim: 1 }); break; }
      }
      this.idle.push(...made);
    }
  }
  /* colour and opacity for the hour; the quads are unlit, so the colour is dimmed with the night light (the sea darkens to navy at night and an
     undimmed ink-blue read as a pale glowing fish, which is the give-away the owner ruled out) */
  look(){ const t = T(), d = this.g.day, n = isNight(d ? d.h : 12), k = 1 - .78 * Math.min(1, Math.max(0, (d && d.night) || 0)), c = this._c || (this._c = new THREE.Color());
    c.set(n ? t.shadowNightColor : t.shadowDayColor).multiplyScalar(k); return { color: c, idle: n ? t.shadowNightIdleAlpha : t.shadowDayIdleAlpha, act: n ? t.shadowNightActiveAlpha : t.shadowDayActiveAlpha }; }
  place(m, x, y, z, yaw){ m.position.set(x, y, z); m.rotation.y = -yaw; }   /* yaw = heading angle in the x/z plane (nose along cos, sin) */

  /* the bobber has landed at `to` (world): the reserved catch's shadow (size class) swims in from deeper water, arriving by `by` seconds */
  approach(to, size, by, spot){
    this.drop(); const W = this.g.world, t = T(), len = shadowLength(size), P = this.g.player.body, y0 = to.y;
    let ax = to.x - P.x, az = to.z - P.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;   /* away from the child = deeper water */
    let start = null;
    for (const d of [t.shadowApproachDistance, t.shadowApproachDistance * .66, t.shadowApproachDistance * .4, 0]) for (const turn of [0, .5, -.5, 1, -1]){
      const c = Math.cos(turn), s = Math.sin(turn), dx = ax * c - az * s, dz = ax * s + az * c, h = Math.atan2(-dz, -dx), endX = to.x - Math.cos(h) * len * .45, endZ = to.z - Math.sin(h) * len * .45;
      const sx = endX + dx * d, sz = endZ + dz * d; if (this.fits(sx, sz, h, len, y0) && (d === 0 || this.fits(endX, endZ, h, len, y0))){ start = { sx, sz, endX, endZ, h, d }; break; } }
    if (!start){ const h = Math.atan2(-az, -ax); start = { sx: to.x - Math.cos(h) * len * .45, sz: to.z - Math.sin(h) * len * .45, h, d: 0 }; start.endX = start.sx; start.endZ = start.sz; start.edge = true; }   /* the bobber is right on the edge: hold on the spot, nose to the float */
    const m = this.mesh(len), side = (hash(Math.round(to.x * 10), Math.round(to.z * 10)) < .5 ? -1 : 1) * Math.min(.3, start.d * .35);
    const ctrl = { x: (start.sx + start.endX) / 2 - Math.sin(start.h) * side, z: (start.sz + start.endZ) / 2 + Math.cos(start.h) * side };
    this.active = { m, len, size, y: y0 + .015, ...start, ctrl, t: 0, dur: Math.max(.25, Math.min(t.shadowApproachTime, by)), state: 'come', nib: -1, dimT: -1, out: 0, spot };
    this.place(m, start.sx, this.active.y, start.sz, start.h); this.active.x = start.sx; this.active.z = start.sz; this.active.yaw = start.h;
  }
  nibble(){ if (this.active && (this.active.state === 'hold' || this.active.state === 'come')) this.active.nib = 0; }
  bite(){ if (this.active) this.active.dimT = 0; }
  caught(){ const a = this.active; if (a && a.state !== 'gone' && a.state !== 'flee') { a.state = 'fade'; a.t = 0; a.o0 = a.m.material.opacity; } }
  /* a miss, a scared fish or a reel-in: turn toward open water and swim off fast, fading; if water ends sooner it fades in place */
  escape(){ const a = this.active; if (!a || a.state === 'flee' || a.state === 'fade' || a.state === 'gone') return; a.state = 'flee'; a.t = 0; a.o0 = a.m.material.opacity;
    const P = this.g.player.body, dx = a.x - P.x, dz = a.z - P.z; a.fh = Math.atan2(dz, dx); }
  drop(){ const a = this.active; if (!a) return; a.m.removeFromParent(); a.m.material.dispose(); this.active = null; }
  get size(){ return this.active ? this.active.size : null; }
  clear(){ this.drop(); for (const s of this.idle){ s.m.removeFromParent(); s.m.material.dispose(); } this.idle = []; this.built = false; }

  update(dt, time){
    if (!this.built) this.build(); const L = this.look(), t = T(), P = this.g.player.body, W = this.g.world, wig = (k, amp = 1) => Math.sin(time * Math.PI * 2 * t.shadowWiggleHz + k) * t.shadowWiggleDegrees * Math.PI / 180 * amp;
    const a = this.active;
    for (const s of this.idle){
      const far = Math.hypot(s.x - P.x, s.z - P.z) > 40; s.m.visible = !far; if (far) continue;
      const near = a && a.spot === s.spot && a.state !== 'gone';   /* the nearest idle shadow at the cast's stop steps aside while the cast shadow is in */
      s.dim += ((near && this.nearestIdle(a) === s ? 0 : 1) - s.dim) * Math.min(1, dt * 4);
      const w = t.shadowIdleSpeed / Math.max(.1, s.L), ph = s.phase + time * w, k = Math.sin(ph), v = Math.cos(ph);   /* speed along the path at most shadowIdleSpeed */
      const want = v >= 0 ? s.h : s.h + Math.PI; s.yaw += angTo(s.yaw, want) * Math.min(1, dt * 2.2);
      this.place(s.m, s.x + Math.cos(s.h) * s.L * k, s.y, s.z + Math.sin(s.h) * s.L * k, s.yaw + wig(s.phase, .7));
      s.m.material.color.copy(L.color); s.m.material.opacity = L.idle * s.dim;
    }
    if (!a) return; a.t += dt; const m = a.m; m.material.color.copy(L.color);
    let dim = 1; if (a.dimT >= 0){ a.dimT += dt; dim = 1 - .55 * ease(a.dimT / Math.max(.01, t.shadowBiteDimTime)); }   /* the bite: it dims so the big ring owns the moment */
    if (a.state === 'come'){
      const k = ease(a.t / a.dur), u = 1 - k, x = u * u * a.sx + 2 * u * k * a.ctrl.x + k * k * a.endX, z = u * u * a.sz + 2 * u * k * a.ctrl.z + k * k * a.endZ;
      const tx = 2 * u * (a.ctrl.x - a.sx) + 2 * k * (a.endX - a.ctrl.x), tz = 2 * u * (a.ctrl.z - a.sz) + 2 * k * (a.endZ - a.ctrl.z);
      if (Math.hypot(tx, tz) > 1e-4 && k < .98) a.yaw = Math.atan2(tz, tx); else a.yaw += angTo(a.yaw, a.h) * Math.min(1, dt * 6);
      a.x = x; a.z = z; m.material.opacity = L.act * dim * Math.min(1, a.t / Math.max(.01, t.shadowFadeIn));
      if (a.t >= a.dur){ a.state = 'hold'; a.t = 0; a.x = a.endX; a.z = a.endZ; }
      this.place(m, a.x, a.y, a.z, a.yaw + wig(0));
    } else if (a.state === 'hold'){
      a.yaw += angTo(a.yaw, a.h) * Math.min(1, dt * 6); let nx = 0;
      if (a.nib >= 0){ a.nib += dt; const k = a.nib / Math.max(.05, t.shadowNibbleTime); nx = Math.sin(Math.min(1, k) * Math.PI) * t.shadowNibbleDistance; if (k >= 1) a.nib = -1; }
      m.material.opacity = L.act * dim; this.place(m, a.x + Math.cos(a.h) * nx, a.y, a.z + Math.sin(a.h) * nx, a.yaw + wig(0, .35));
    } else if (a.state === 'flee'){
      const k = Math.min(1, a.t / Math.max(.05, t.shadowEscapeTime)); a.yaw += angTo(a.yaw, a.fh) * Math.min(1, dt * 14);
      const nx = a.x + Math.cos(a.yaw) * t.shadowEscapeSpeed * dt * ease(Math.min(1, a.t * 6)), nz = a.z + Math.sin(a.yaw) * t.shadowEscapeSpeed * dt * ease(Math.min(1, a.t * 6));
      if (this.fits(nx, nz, a.yaw, a.len * .8, a.y - .015)){ a.x = nx; a.z = nz; }   /* water ends: stay and fade in place */
      const f = Math.max(0, (a.t - (t.shadowEscapeTime - t.shadowEscapeFade)) / Math.max(.01, t.shadowEscapeFade)); m.material.opacity = a.o0 * (1 - Math.min(1, f));
      this.place(m, a.x, a.y, a.z, a.yaw + wig(0, 1.6)); if (k >= 1) this.drop();
    } else if (a.state === 'fade'){
      m.material.opacity = a.o0 * (1 - Math.min(1, a.t / Math.max(.01, t.shadowCatchFade))); this.place(m, a.x, a.y, a.z, a.yaw);
      if (a.t >= t.shadowCatchFade) this.drop();
    }
  }
  nearestIdle(a){ let best = null, bd = 1e9; for (const s of this.idle) if (s.spot === a.spot){ const d = Math.hypot(s.x - a.endX, s.z - a.endZ); if (d < bd){ bd = d; best = s; } } return best; }
}
