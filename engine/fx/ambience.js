// Sounds of the place (owner 2026-12-04): a layer under the music that changes with where you stand.
// Near the water you hear waves; near trees you hear leaves, with birds by day and crickets and an owl at night.
// Everything is made by the synth (no files). It belongs to the sound-effects switch, not the music switch, so the two can be
// turned on and off separately. Loudness and reach are TUNING.ambience (admin.html); volume 0 turns it off.
import { TUNING } from '../data/tuning.js';
import { BLOCK } from '../world/voxel.js';
import { fallsLoop } from './water-sounds.js';

const clamp = v => Math.min(1, Math.max(0, v));
export class Ambience {
  constructor(game){ this.g = game; this.s = game.sound; this.lv = { sea: 0, forest: 0, falls: 0 }; this.want = { sea: 0, forest: 0, falls: 0 }; this.scanT = 0; this.birdT = 3; this.bugT = 1; this.owlT = 12; this.out = null; }
  build(){ const c = this.s.ctx; if (this.out || !c) return;
    const out = this.out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    const n = c.sampleRate * 3, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const noise = rate => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    /* a filtered hiss whose loudness rises and falls slowly, like a wave coming in or a breeze through leaves */
    const wash = (rate, type, freq, q, lfoHz, base, depth, dest) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const sw = c.createGain(); sw.gain.value = base;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = lfoHz; lg.gain.value = depth; l.connect(lg); lg.connect(sw.gain); l.start(); noise(rate).connect(f); f.connect(sw); sw.connect(dest); };
    this.sea = c.createGain(); this.sea.gain.value = 0; this.sea.connect(out); wash(1, 'lowpass', 480, .5, .11, .55, .45, this.sea); wash(.83, 'bandpass', 2200, .6, .17, .1, .09, this.sea);
    this.rain = c.createGain(); this.rain.gain.value = 0; this.rain.connect(out); wash(1.1, 'lowpass', 1400, .4, .07, .7, .2, this.rain); wash(.9, 'highpass', 5200, .5, .13, .35, .15, this.rain);   /* rain: a soft steady hiss with a bright patter on top */
    this.forest = c.createGain(); this.forest.gain.value = 0; this.forest.connect(out); wash(.7, 'bandpass', 3400, .5, .23, .5, .4, this.forest);
    this.falls = fallsLoop(c, out);   /* the creek's little falls (owner 2026-12-16), louder the closer you stand (TUNING.wade.fallsVol, fallsRange) */
    /* a real recorded water loop on top (CC0, audio/sfx/falls-loop.wav); the code-made rush stays underneath, softer, for body */
    fetch(new URL('../../audio/sfx/falls-loop.wav', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no)))
      .then(buf => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 1.1; s.connect(g); g.connect(this.falls); s.start(); this.falls.syn.gain.value = .4; }).catch(() => {});
  }
  blip(f, at, dur, vol, glide){ const c = this.s.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.setValueAtTime(glide || f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f, t + dur * .6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.02, dur * .3)); g.gain.setTargetAtTime(0, t + dur * .4, dur * .25); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .4); }
  /* how close is the water, and how many trees stand around the player (looked at a few times a second, not every frame) */
  scan(){ const g = this.g, W = g.world, P = g.player && g.player.body, A = TUNING.ambience; if (!W || !P) return; const [cx, , cz] = W.cellOf(P.x, P.y, P.z);
    const cell = (r, a) => [cx + Math.round(Math.cos(a) * r), cz + Math.round(Math.sin(a) * r)], inside = (x, z) => x >= 0 && z >= 0 && x < W.N && z < W.N;
    let near = 99; for (let r = 1; r <= A.seaRange && near > 98; r++) for (let k = 0; k < 12; k++){ const [x, z] = cell(r, k * Math.PI / 6); if (!inside(x, z) || W.top(x, z) < 1){ near = r; break; } }
    this.want.sea = near > 98 ? 0 : clamp(1 - (near - 1) / Math.max(1, A.seaRange));
    let trees = 0; for (let r = 1; r <= A.forestRange; r++) for (let k = 0; k < 8; k++){ const [x, z] = cell(r, k * Math.PI / 4 + r); if (!inside(x, z)) continue; const tb = W.topBlock(x, z); if (tb && (tb.b === BLOCK.leaves || tb.b === BLOCK.fruit_leaves || tb.b === BLOCK.log)) trees += 1 - (r - 1) / A.forestRange; }
    this.want.forest = clamp(trees / 4);
    const F = g.room && g.room.fallSpots, WD = TUNING.wade; let fd = 99; if (F) for (const [x, y, z] of F) fd = Math.min(fd, Math.hypot(x - P.x, (y - P.y) * 1.5, z - P.z));
    this.want.falls = fd > 98 ? 0 : clamp(1 - (fd - 1) / Math.max(1, WD.fallsRange)) ** 1.6; }
  update(dt){ const c = this.s.ctx; if (!c) return; this.build(); const A = TUNING.ambience, g = this.g, on = this.s.on && !document.hidden && A.volume > 0;
    this.out.gain.setTargetAtTime(on ? A.volume * .5 * this.s.volume() : 0, c.currentTime, .25); if (!on) return;
    if ((this.scanT -= dt) <= 0){ this.scanT = .35; this.scan(); }
    const L = this.lv, k = Math.min(1, dt * 1.6); L.sea += (this.want.sea - L.sea) * k; L.forest += (this.want.forest - L.forest) * k; L.falls += (this.want.falls - L.falls) * k;
    this.sea.gain.value = L.sea * .9; this.forest.gain.value = L.forest * .3; this.falls.gain.value = L.falls * TUNING.wade.fallsVol; this.rain.gain.value = (g.rain ? g.rain.w : 0) * (TUNING.rain?.sound ?? .5) * .8;
    const night = g.day && g.day.on ? g.day.night : 0, R = Math.random;
    if (night < .4 && L.forest > .15 && (this.birdT -= dt) <= 0){ this.birdT = 2.5 + R() * 6; const f = 2300 + R() * 1300, m = 2 + (R() * 3 | 0); for (let i = 0; i < m; i++) this.blip(f * (1 + i * .06), i * .13, .1, .045 * L.forest, f * (R() < .5 ? .8 : 1.25)); }   /* a bird in the trees */
    if (night > .5 && (this.bugT -= dt) <= 0){ this.bugT = .7 + R() * 1.6; const f = 4200 + R() * 300; for (let i = 0; i < 4; i++) this.blip(f, i * .075, .04, .01 * (.45 + L.forest)); }   /* crickets, louder among the trees */
    if (night > .5 && L.forest > .3 && (this.owlT -= dt) <= 0){ this.owlT = 14 + R() * 18; this.blip(370, 0, .25, .05, 410); this.blip(340, .42, .55, .05, 380); }   /* an owl, now and then */
  }
}
