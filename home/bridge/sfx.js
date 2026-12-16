// Bridge sound engine: Kenney CC0 samples (audio/bridge/*.wav) + Web Audio synthesis (physical models rendered once
// into buffers: noise bursts through resonant filters, damped modes, plucked strings, rising bubble chirps).
// Live voices: the ball roll loop (ball x surface, follows speed), the C drag stretch, the creek / birds / wind bed.
// Mix in dB is relative to a normal placement (P). Spec: familycraft-plan/review-2026-12-09/report-prod.md, Sound review.
const assets = new URL('../audio/bridge/', import.meta.url);
const P = .52;
const dB = d => 10 ** (d / 20);

// file cues: [file stem, level, pitch, variants]
const effects = {
  place: ['place', P],
  'place-wood': ['place-wood', P],
  'place-road': ['place-road', P * dB(-1)],
  'place-ramp': ['place-ramp', P],
  'place-stone': ['place-stone', P * dB(-1)],
  'place-iron': ['place-iron', P * dB(-3)],
  'place-straw': ['place-straw', P * dB(-2)],
  'ui-pop': ['ui-pop', .28],
  'ui-tap': ['ui-tap', P * dB(-12)],
  'ui-tick': ['ui-tick', P * dB(-12)],
  'ui-open': ['ui-open', P * dB(-11)],
  'ui-close': ['ui-close', P * dB(-12)],
  'ui-confirm': ['ui-confirm', P * dB(-10)],
  'ui-back': ['ui-back', P * dB(-12)],
  'hint-pip': ['hint-pip', P * dB(-9)],
  'ui-switch': ['ui-switch', P * dB(-10)],
  'dig-wood': ['dig-wood', .45],
  slam: ['slam', .44],
  latch: ['latch', P * dB(-2)],
  release: ['release', P * dB(-2)],
  water: ['water', .5],
  'break-wood': ['break-wood', .53],
  'break-soft': ['break-soft', .5],
  'snap-wood': ['break-wood', P * dB(1)],
  'snap-straw': ['break-soft', P * dB(-1)],
  'snap-stone': ['snap-stone', P],
  'snap-iron': ['snap-iron', P * dB(-1)],
  creak: ['creak', P * dB(-10)],
  hinge: ['creak', P * dB(-8), .82],
  'hinge-latch': ['hinge-latch', P * dB(-8)],
  'hit-soft': ['hit-soft', .46],
  bonk: ['bonk', P * dB(-2)],
  'bank-stop': ['bank-stop', P * dB(-3)],
  trash: ['trash', P * dB(-4)],
  'take-back': ['take-back', P * dB(-4)],
  page: ['page', P * dB(-10)],
  'dialog-close': ['dialog-close', P * dB(-11)],
  coin: ['coin', P * dB(-8)],
  levelup: ['levelup', .55],
  ting: ['ting', .44],
  'pickup-wood': ['pickup-wood', .49],
};
// built cues: physical-model renders (see `models` below) -> [level, variants]
const built = {
  lever: [P, 3], reveal: [P * dB(-6), 2], refuse: [P * dB(-7), 2], clamp: [P * dB(-7), 2],
  'drag-start': [P * dB(-9), 2], 'joint-snap': [P * dB(-5), 2], undo: [P * dB(-5), 2], 'place-rope': [P * dB(-1), 3],
  'snap-rope': [P, 3], 'rope-taut': [P * dB(-9), 3], 'crack-warn': [P * dB(-3), 3], 'strain-iron': [P * dB(-12), 2],
  splash: [P, 3], bubbles: [P * dB(-13), 3], bounce: [P * dB(-2), 3], quack: [P * dB(-7), 3], horn: [P * dB(-8), 2],
  star: [P * dB(-4), 2], plop: [P, 3], 'dialog-open': [P * dB(-10), 2], sticker: [P * dB(-5), 2],
};
// at most one of these per gap (ms): repeated impacts never pile up
const GAP = { refuse: 200, splash: 110, bubbles: 450, creak: 900, 'strain-iron': 900, bounce: 70, slam: 45, 'rope-taut': 600, 'crack-warn': 300, bonk: 150, quack: 300 };
const CORE = ['ui-tap', 'place', 'place-wood', 'place-stone', 'place-straw', 'place-ramp', 'place-road', 'place-iron', 'latch', 'release', 'water', 'snap-wood', 'snap-straw', 'snap-stone', 'snap-iron', 'bonk', 'bank-stop', 'creak'];

// material -> cue families
const SURF = { straw: 'rope', rope: 'rope', stone: 'stone', rock: 'stone', iron: 'iron' };
export const surfaceOf = m => SURF[m] || 'wood';
const placeOf = m => ({ wood: 'place-wood', plank: 'place-wood', road: 'place-road', stone: 'place-stone', iron: 'place-iron', straw: 'place-straw', rope: 'place-rope', rampS: 'place-ramp', rampL: 'place-ramp' })[m];
const snapOf = m => ({ straw: 'snap-straw', stone: 'snap-stone', iron: 'snap-iron', rope: 'snap-rope' })[m] || 'snap-wood';
const splashClass = w => ({ beach: 'light', marble: 'marble', wood: 'mid', stone: 'heavy', iron: 'heavy', debris: 'mid', light: 'light', heavy: 'heavy' })[w] || 'mid';

// ---------------------------------------------------------------- offline DSP (pure JS, deterministic per seed)
function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function filt(x, type, f, Q, sr) {
  const w = 2 * Math.PI * Math.min(f, sr * .45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * Q);
  let b0, b1, b2;
  if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
  const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al, y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], o = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
class Buf {
  constructor(sr, sec, R) { this.sr = sr; this.R = R; this.d = new Float32Array(Math.ceil(sr * sec)); }
  // noise burst: attack a, exponential decay tau, total dur; optional filter chain [[type, f, Q, gain], ...] (parallel)
  noise(t, dur, amp, { a = .001, tau = dur / 4, bands = null, swell = 0 } = {}) {
    const { sr, R } = this, n = Math.ceil(dur * sr), x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = i / sr, env = swell ? Math.sin(Math.PI * Math.min(1, s / dur)) ** swell : (s < a ? s / a : Math.exp(-(s - a) / tau));
      x[i] = (R() * 2 - 1) * env;
    }
    let y = x;
    if (bands) { y = new Float32Array(n); for (const [type, f, Q, g = 1] of bands) { const b = filt(x, type, f, Q, sr); for (let i = 0; i < n; i++) y[i] += b[i] * g; } }
    this.add(y, t, amp);
  }
  add(y, t, amp = 1) { const o = Math.round(t * this.sr), d = this.d; for (let i = 0; i < y.length && o + i < d.length; i++) if (o + i >= 0) d[o + i] += y[i] * amp; }
  // a struck mode: damped sine (decay = time constant, s)
  mode(t, f, decay, amp, ph = 0) {
    const { sr, d } = this, o = Math.round(t * sr), n = Math.min(d.length - o, Math.ceil(decay * 7 * sr)), w = 2 * Math.PI * f / sr;
    for (let i = 0; i < n; i++) d[o + i] += amp * Math.exp(-i / sr / decay) * Math.sin(w * i + ph) * Math.min(1, i / (sr * .0006));
  }
  strike(t, modes, amp = 1, hard = .3) {
    for (const [f, decay, g] of modes) this.mode(t, f * (.985 + this.R() * .03), decay, amp * g, this.R() * 6.28);
    if (hard) this.noise(t, .004, amp * hard, { tau: .0012, bands: [['hp', 1500, .7]] });
  }
  // a gliding sine (bubble / plop / bird): exponential glide f0 -> f1, attack, exponential tail
  chirp(t, f0, f1, dur, amp, { a = .003, tail = dur / 3, vib = 0, vibF = 0 } = {}) {
    const { sr, d } = this, o = Math.round(t * sr), n = Math.min(d.length - o, Math.ceil(dur * sr));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const s = i / sr, k = s / dur, f = f0 * (f1 / f0) ** k * (1 + vib * Math.sin(2 * Math.PI * vibF * s));
      ph += 2 * Math.PI * f / sr;
      const env = s < a ? s / a : Math.exp(-(s - a) / tail) * (k > .85 ? (1 - k) / .15 : 1);
      d[o + i] += amp * env * Math.sin(ph);
    }
  }
  // plucked string (Karplus-Strong): a filtered noise burst circulating in a damped delay line
  pluck(t, f, dur, amp, { damp = .996, soft = 2 } = {}) {
    const { sr, R } = this, P0 = Math.max(2, Math.round(sr / f)), n = Math.ceil(dur * sr), y = new Float32Array(n);
    for (let i = 0; i < P0; i++) y[i] = R() * 2 - 1;
    for (let k = 0; k < soft; k++) for (let i = 1; i < P0; i++) y[i] = (y[i] + y[i - 1]) / 2;
    for (let i = P0 + 1; i < n; i++) y[i] = damp * .5 * (y[i - P0] + y[i - P0 - 1]);
    this.add(y, t, amp);
  }
  // a pulse-train voice through formant resonators (duck quack, toy horn)
  voice(t, dur, f0, f1, formants, amp, { a = .008, r = .03, vib = 0, vibF = 6 } = {}) {
    const { sr } = this, n = Math.ceil(dur * sr), x = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const s = i / sr, f = (f0 + (f1 - f0) * s / dur) * (1 + vib * Math.sin(2 * Math.PI * vibF * s));
      ph += f / sr; if (ph >= 1) { ph -= 1; x[i] = 1; }
    }
    let src = filt(x, 'lp', 3200, .7, sr);
    const y = new Float32Array(n);
    for (const [f, Q, g] of formants) { const b = filt(src, 'bp', f, Q, sr); for (let i = 0; i < n; i++) y[i] += b[i] * g; }
    for (let i = 0; i < n; i++) { const s = i / sr; y[i] *= Math.min(1, s / a) * Math.min(1, (dur - s) / r); }
    this.add(y, t, amp);
  }
  done(peak = .9) {
    const d = this.d; let m = 0;
    for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
    const f = Math.min(d.length, Math.round(this.sr * .006));
    for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
    return d;
  }
}
const BALL_MODES = {   // what the ball itself rings like when struck
  beach: [[170, .06, 1], [390, .03, .35], [760, .012, .12]],
  wood: [[540, .04, 1], [1350, .02, .5], [2480, .009, .3]],
  stone: [[860, .016, 1], [2050, .008, .6], [3700, .005, .4]],
  iron: [[150, .08, 1], [420, .04, .5], [1220, .02, .25], [2650, .01, .15]],
  marble: [[2900, .03, 1], [5300, .015, .5], [7600, .008, .3]],
};
const models = {
  // ratchet: a pawl clicking over 7 teeth (metal ticks into a wooden body), rasp of the handle; the latch sample follows
  lever(sr, R) {
    const b = new Buf(sr, .5, R);
    b.noise(.02, .42, .05, { swell: 1, bands: [['bp', 900, .7]] });
    for (let i = 0; i < 7; i++) {
      const t = .03 + i * .058 + (R() - .5) * .006, g = .6 + i * .06;
      b.noise(t, .05, g, { tau: .0009, bands: [['bp', 2100 * (.95 + .1 * R()), 9, 1], ['bp', 3300, 12, .6]] });
      b.strike(t, [[410, .02, .45], [980, .01, .2]], g, 0);
    }
    return b.done();
  },
  // the cardboard cover sliding off, then a small pip
  reveal(sr, R) {
    const b = new Buf(sr, .26, R);
    b.noise(0, .2, 1, { swell: 2, bands: [['bp', 1400, .8, 1], ['lp', 500, .7, .5]] });
    b.chirp(.17, 1180, 1500, .07, .22);
    return b.done(.8);
  },
  // a soft descending "tuk": felt tick + a falling triangle-ish tone
  refuse(sr, R) {
    const b = new Buf(sr, .14, R), f = 420 + R() * 30;
    b.chirp(0, f, f * .7, .12, 1, { tail: .04 }); b.chirp(0, f * 3, f * 2.1, .12, .11, { tail: .03 });
    b.noise(0, .008, .5, { tau: .002, bands: [['lp', 1500, .7]] });
    return b.done(.8);
  },
  clamp(sr, R) { const b = new Buf(sr, .09, R); b.strike(0, [[1500, .006, 1], [2700, .004, .6], [260, .02, .4]], 1, .4); return b.done(.8); },
  'drag-start'(sr, R) {
    const b = new Buf(sr, .08, R);
    b.noise(0, .03, .7, { a: .004, tau: .008, bands: [['bp', 1000, 1.2]] }); b.strike(.004, [[520, .025, 1], [1310, .012, .4]], .8, .1);
    return b.done(.8);
  },
  'joint-snap'(sr, R) { const b = new Buf(sr, .09, R); b.strike(0, [[690, .03, 1], [1640, .015, .55], [2950, .007, .3]], 1, .35); return b.done(); },
  // reverse pip: the envelope swells then stops
  undo(sr, R) {
    const b = new Buf(sr, .13, R), n = b.d.length;
    for (let i = 0; i < n; i++) { const s = i / sr, f = 700 + 300 * s / .12; b.d[i] = Math.sin(2 * Math.PI * f * s) * (s / .12) ** 2.5 * (s < .12 ? 1 : 0); }
    b.noise(.115, .01, .25, { tau: .002, bands: [['bp', 2000, 1]] });
    return b.done(.75);
  },
  'place-rope'(sr, R) {
    const b = new Buf(sr, .16, R);
    b.noise(0, .14, 1, { a: .006, tau: .035, bands: [['bp', 2300, .8, 1], ['bp', 600, 1, .3]] });
    b.strike(.01, [[150, .03, .7]], 1, 0);
    return b.done();
  },
  // fibres let go one by one (accelerating ticks), then the cut end twangs
  'snap-rope'(sr, R) {
    const b = new Buf(sr, .6, R);
    for (let i = 0; i < 16; i++) b.noise(.16 * (i / 16) ** .7, .012, .5 + .4 * R(), { tau: .0006, bands: [['bp', 2500 + 2000 * R(), 3]] });
    b.pluck(.16, 160 + R() * 30, .44, 1.1, { damp: .993 });
    b.noise(.16, .18, .3, { tau: .05, bands: [['bp', 1800, .8]] });
    return b.done();
  },
  // a rope goes taut: rising fibre rasp + a damped string note
  'rope-taut'(sr, R) {
    const b = new Buf(sr, .45, R);
    b.noise(0, .4, .5, { swell: 1.5, bands: [['bp', 900, 1.2, .6]] });
    b.noise(.12, .3, .5, { swell: 1.5, bands: [['bp', 2400, 1.2, .7]] });
    b.pluck(.08, 210 + R() * 25, .36, .7, { damp: .99, soft: 4 });
    return b.done(.85);
  },
  // dry pre-crack: sparse fibre crackles, denser toward the end
  'crack-warn'(sr, R) {
    const b = new Buf(sr, .22, R);
    for (let i = 0; i < 18; i++) {
      const t = .2 * Math.sqrt(R()), g = .3 + .7 * t / .2;
      b.noise(t, .006, g, { tau: .0008, bands: [['bp', 2000 + 2500 * R(), 4]] });
      b.strike(t, [[620 + R() * 120, .012, .35]], g, 0);
    }
    return b.done();
  },
  // a loaded iron beam groaning: low noise exciting narrow plate modes, slow beating
  'strain-iron'(sr, R) {
    const b = new Buf(sr, .65, R);
    b.noise(0, .62, 1, { swell: 1, bands: [['bp', 310, 30, 1], ['bp', 525, 35, .8], ['bp', 1170, 40, .5]] });
    for (let i = 0; i < b.d.length; i++) b.d[i] *= .6 + .4 * Math.sin(2 * Math.PI * 4.5 * i / sr);
    return b.done(.8);
  },
  // water entry by weight class: slap + cavity plop (a bubble chirp rising) + spray + droplets falling back
  splash(sr, R, { cls = 'mid' } = {}) {
    const len = { light: .55, mid: .7, heavy: .9, marble: .4 }[cls], b = new Buf(sr, len, R);
    const drops = (n, t0, t1, amp, lo = 1200, hi = 3500) => {
      for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * R(), f = lo + (hi - lo) * R(); b.chirp(t, f, f * (1.3 + R() * .6), .01 + R() * .016, amp * (.5 + R() * .5)); }
    };
    if (cls === 'heavy') {
      b.mode(0, 78, .09, 1); b.chirp(.04, 160, 340, .13, .5);
      b.noise(0, .8, .9, { a: .03, tau: .22, bands: [['lp', 900, .7, 1], ['bp', 2200, .6, .25]] });
      drops(14, .25, .8, .25);
    } else if (cls === 'light') {
      b.noise(0, .05, .6, { tau: .012, bands: [['hp', 800, .7]] }); b.chirp(.01, 500, 900, .05, .3);
      drops(28, 0, .5, .3, 1800, 5000);
    } else if (cls === 'marble') {
      b.noise(0, .025, .5, { tau: .006, bands: [['hp', 1500, .7]] }); b.chirp(.006, 900, 2100, .045, .9, { tail: .02 });
      drops(5, .08, .3, .2, 2500, 5000);
    } else {
      b.noise(0, .06, .7, { tau: .015, bands: [['lp', 3000, .7]] }); b.chirp(.01, 320, 780, .075, .75, { tail: .03 });
      b.noise(.02, .5, .4, { a: .01, tau: .12, bands: [['bp', 1800, .6]] });
      drops(10, .15, .6, .25);
    }
    return b.done();
  },
  // sinking: 2-4 bubbles rising (each a sine whose pitch rises as it nears the surface)
  bubbles(sr, R) {
    const b = new Buf(sr, .7, R), n = 2 + Math.floor(R() * 3);
    let t = 0;
    for (let i = 0; i < n; i++) { const f = 350 + R() * 550; b.chirp(t, f, f * (1.5 + R() * .6), .03 + R() * .04, .5 + R() * .5, { tail: .02 }); t += .07 + R() * .1; }
    return b.done(.8);
  },
  // a confirmed landing: the ball's own modes + the contact noise
  bounce(sr, R, { ball = 'wood' } = {}) {
    const b = new Buf(sr, .22, R);
    if (ball === 'beach') { b.chirp(0, 215, 150, .14, 1, { tail: .05 }); b.noise(0, .03, .3, { tau: .008, bands: [['lp', 600, .7]] }); }
    b.strike(0, BALL_MODES[ball] || BALL_MODES.wood, ball === 'beach' ? .4 : 1, ball === 'stone' ? .6 : ball === 'beach' ? 0 : .25);
    return b.done();
  },
  // the duck: two nasal pulses through beak formants
  quack(sr, R) {
    const b = new Buf(sr, .28, R), f = 290 + R() * 30, F = [[950, 6, 1], [1550, 7, .8], [2600, 9, .4], [300, 3, .4]];
    b.voice(0, .1, f, f * .78, F, 1, { a: .008, r: .025 }); b.voice(.135, .09, f * .95, f * .74, F, .85, { a: .008, r: .025 });
    return b.done();
  },
  // toy boat horn: a reed buzz with a little vibrato
  horn(sr, R) {
    const b = new Buf(sr, .24, R), F = [[750, 5, 1], [1250, 6, .7], [2500, 8, .3]], f = 330 + R() * 20;
    b.voice(0, .22, f, f * .99, F, 1, { a: .025, r: .05, vib: .012, vibF: 5.5 }); b.voice(0, .22, f * 1.009, f, F, .6, { a: .03, r: .05 });
    return b.done();
  },
  // wooden-bell star: free-bar modes (1, 2.76, 5.4) + a resonator-tube fundamental + mallet thump
  star(sr, R, { n = 1 } = {}) {
    const f = [523.25, 659.25, 783.99][n - 1] || 523.25, b = new Buf(sr, .42, R), hard = .7 + R() * .3;
    b.mode(0, f, .3, 1); b.mode(0, f * 2.76, .09, .35 * hard); b.mode(0, f * 5.4, .035, .18 * hard); b.mode(0, f * 4, .07, .15);
    b.noise(0, .005, .2 * hard, { tau: .0015, bands: [['lp', 2000, .7]] });
    return b.done(.85);
  },
  // the ball drops into the goal cup: a pitch-falling plop + the cup's wood modes
  plop(sr, R) {
    const b = new Buf(sr, .24, R);
    b.chirp(0, 260, 120, .1, 1, { tail: .04 }); b.strike(.005, [[190, .06, .5], [430, .03, .3]], 1, 0);
    b.noise(0, .006, .3, { tau: .002, bands: [['lp', 900, .7]] });
    return b.done();
  },
  'dialog-open'(sr, R) { const b = new Buf(sr, .11, R); b.strike(0, [[1150, .02, 1], [2450, .01, .5], [320, .03, .4]], 1, .2); return b.done(.8); },
  // a sticker peels off the sheet (crackly paper) then two warm notes
  sticker(sr, R) {
    const b = new Buf(sr, .62, R);
    b.noise(0, .22, 1, { swell: .6, bands: [['bp', 2500, .7]] });
    for (let i = 0; i < Math.round(.22 * sr); i += 64) { const g = R() < .6 ? .12 : 1; for (let k = i; k < i + 64; k++) b.d[k] *= g; }
    b.mode(.24, 783.99, .22, .7); b.mode(.24, 783.99 * 2.76, .06, .2);
    b.mode(.36, 1046.5, .25, .7); b.mode(.36, 1046.5 * 2.76, .06, .2);
    return b.done(.85);
  },
};

// ---------------------------------------------------------------- live voices (built on any context: realtime or offline)
function noiseBuffer(ctx, sec, R, pink = false) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) {
    const w = R() * 2 - 1;
    if (!pink) { d[i] = w; continue; }
    b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * .1848) * .2;
  }
  const f = Math.round(ctx.sampleRate * .02);   // seamless loop: cross-fade the tail into the head
  for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[d.length - f + i] * (1 - k); }
  return b;
}
const ROLL_SURF = {   // parallel resonances of the riding surface (Hz, Q, gain), grit ticks per unit, seam ticks per unit
  wood: { bands: [[380, 2.5, 1], [950, 3.5, .6], [2200, 2, .25]], grit: 6, seam: 1, level: 1 },
  stone: { bands: [[700, 1, .7], [1800, .9, .6], [4200, .8, .45]], grit: 16, seam: 0, level: 1 },
  iron: { bands: [[240, 6, .5], [1650, 14, .45], [2870, 16, .35], [4100, 12, .2]], grit: 4, seam: .5, level: .7 },
  rope: { bands: [[1400, .6, .35], [3200, .7, .3]], grit: 3, seam: 2, level: .5 },
};
const ROLL_BALL = {   // frequency factor, rumble cutoff/gain, rotation flutter depth, level, tick brightness
  beach: { f: .55, lp: 140, rum: .25, flutter: .55, level: .7, r: .5 },
  wood: { f: 1, lp: 220, rum: .5, flutter: .2, level: 1, r: .3 },
  stone: { f: .78, lp: 180, rum: .9, flutter: .15, level: 1.05, r: .3 },
  iron: { f: .7, lp: 160, rum: 1, flutter: .1, level: 1, r: .28 },
  marble: { f: 1.7, lp: 400, rum: .2, flutter: .1, level: .7, r: .18 },
};
function rollTick(sr, ball, surf, R) {
  const b = new Buf(sr, .06, R), B = ROLL_BALL[ball] || ROLL_BALL.wood, S = ROLL_SURF[surf];
  const modes = (BALL_MODES[ball] || BALL_MODES.wood).map(([f, d, g]) => [f, d * .5, g]);
  b.strike(0, modes, .6, 0);
  b.noise(0, .02, 1, { tau: .003, bands: S.bands.map(([f, Q, g]) => ['bp', f * (.8 + B.f * .2), Q, g]) });
  return b.done(.9);
}
export function makeRollVoice(ctx, dest, ball, seed = 1) {
  const R = rng(seed), B = ROLL_BALL[ball] || ROLL_BALL.wood, now = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 2.1, R); src.loop = true;
  const mix = ctx.createGain(), am = ctx.createGain(), out = ctx.createGain();
  mix.connect(am); am.connect(out); out.connect(dest); out.gain.value = 0;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 2; lfoG.gain.value = 0;
  lfo.connect(lfoG); lfoG.connect(am.gain); am.gain.value = 1;
  const chains = {};
  for (const [name, S] of Object.entries(ROLL_SURF)) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(mix);
    for (const [f, Q, k] of S.bands) {
      const bp = ctx.createBiquadFilter(), gg = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = Math.min(ctx.sampleRate * .45, f * B.f); bp.Q.value = Q * (ball === 'beach' ? .6 : 1); gg.gain.value = k * S.level;
      src.connect(bp); bp.connect(gg); gg.connect(g);
    }
    chains[name] = g;
  }
  const rum = ctx.createBiquadFilter(), rumG = ctx.createGain(); rum.type = 'lowpass'; rum.frequency.value = B.lp; rum.Q.value = .9; rumG.gain.value = B.rum * 2.2;
  src.connect(rum); rum.connect(rumG); rumG.connect(mix);
  src.start(now); lfo.start(now);
  const ticks = {}, tickOf = s => (ticks[s] ||= [0, 1, 2].map(i => { const d = rollTick(ctx.sampleRate, ball, s, rng(seed * 31 + i)), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return b; }));
  let surf = null, v = 0, gain = 0, nextTick = now, nextSeam = now, alive = true;
  const level = () => .2 * B.level * (ROLL_SURF[surf]?.level || 1) ** .5;
  return {
    get surface() { return surf; },
    update(speed, s, at = ctx.currentTime) {
      if (!alive) return;
      v = Math.max(0, speed || 0);
      if (s !== surf && ROLL_SURF[s]) {
        for (const [name, g] of Object.entries(chains)) g.gain.setTargetAtTime(name === s ? 1 : 0, at, .03);   // ~90 ms cross-fade
        surf = s;
      }
      gain = surf ? level() * Math.min(1, v / 4.2) ** .9 : 0;
      out.gain.setTargetAtTime(gain, at, v ? .03 : .015);
      lfo.frequency.setTargetAtTime(Math.max(.5, v / (2 * Math.PI * B.r)), at, .05);
      lfoG.gain.setTargetAtTime(B.flutter * .5, at, .05);
    },
    // schedule surface ticks (grit + plank seams) up to `until`
    pump(until) {
      if (!alive || !surf || v < .15) { nextTick = nextSeam = until; return; }
      const S = ROLL_SURF[surf], set = tickOf(surf);
      const shot = (t, amp) => {
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = set[Math.floor(R() * 3)]; s.playbackRate.value = .9 + R() * .2;
        g.gain.value = amp; s.connect(g); g.connect(out); s.start(t); s.onended = () => { s.disconnect(); g.disconnect(); };
      };
      const rate = S.grit * v;
      while (nextTick < until) { shot(Math.max(nextTick, ctx.currentTime), .5 + R() * .5); nextTick += -Math.log(1 - R() * .98) / rate; }
      if (S.seam) while (nextSeam < until) { shot(Math.max(nextSeam, ctx.currentTime), 1.6); nextSeam += (1 / S.seam) / v * (.9 + R() * .2); }
    },
    stop(fade = .08, at = ctx.currentTime) {
      if (!alive) return; alive = false;
      out.gain.cancelScheduledValues(at); out.gain.setTargetAtTime(0, at, fade / 3);
      try { src.stop(at + fade + .05); lfo.stop(at + fade + .05); } catch {}
      setTimeout(() => out.disconnect(), (fade + .3) * 1000);
    },
  };
}
// creek (two looping noise bands under slow filter drift + ripple pops), birds, wind swells
export function makeAmbience(ctx, dest, seed = 7) {
  const R = rng(seed), now = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const nodes = [];
  const band = (sec, f, Q, g, lfoHz, lfoAmt) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, sec, R, true); s.loop = true;
    const bp = ctx.createBiquadFilter(), gg = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = Q; gg.gain.value = g; l.frequency.value = lfoHz; lg.gain.value = lfoAmt;
    l.connect(lg); lg.connect(bp.frequency); s.connect(bp); bp.connect(gg); gg.connect(out); s.start(now); l.start(now); nodes.push(s, l);
  };
  band(13.1, 1100, .7, .16, .11, 260);
  band(17.3, 420, 1.1, .18, .07, 90);
  const shot = (data, t, amp) => {
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.getChannelData(0).set(data);
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = amp; s.connect(g); g.connect(out); s.start(t);
    s.onended = () => { s.disconnect(); g.disconnect(); };
  };
  const sr = ctx.sampleRate;
  const birds = [0, 1, 2, 3].map(i => {
    const r = rng(seed * 13 + i), b = new Buf(sr, .9, r), n = 2 + Math.floor(r() * 4), f = 2600 + r() * 1400;
    let t = 0;
    for (let k = 0; k < n; k++) { const d = .06 + r() * .14; b.chirp(t, f * (.9 + r() * .2), f * (1.2 + r() * .5), d, .6 + r() * .4, { vib: .03, vibF: 28 + r() * 10, tail: d / 2 }); t += d + .03 + r() * .08; }
    return b.done(.8);
  });
  const wind = [0, 1, 2].map(i => { const r = rng(seed * 17 + i), b = new Buf(sr, 3 + r() * 3, r); b.noise(0, b.d.length / sr, 1, { swell: 2, bands: [['lp', 380, .7, 1], ['bp', 700, 1.5, .3]] }); return b.done(.8); });
  let nextRipple = now, nextBird = now + 3 + R() * 6, nextWind = now + 8 + R() * 10, alive = true;
  return {
    out,
    pump(until) {
      if (!alive) return;
      const t0 = ctx.currentTime;
      while (nextRipple < until) {
        const b = new Buf(sr, .05, R), f = 700 + R() * 1400; b.chirp(0, f, f * 1.6, .02 + R() * .02, 1, { tail: .008 });
        shot(b.done(.7), Math.max(t0, nextRipple), .012 + R() * .02); nextRipple += .15 + R() * .5;
      }
      while (nextBird < until) { shot(birds[Math.floor(R() * 4)], Math.max(t0, nextBird), .045); nextBird += 7 + R() * 12; }
      while (nextWind < until) { shot(wind[Math.floor(R() * 3)], Math.max(t0, nextWind), .05); nextWind += 14 + R() * 18; }
    },
    stop(at = ctx.currentTime) {
      if (!alive) return; alive = false;
      out.gain.cancelScheduledValues(at); out.gain.setTargetAtTime(0, at, .2);
      for (const n of nodes) try { n.stop(at + 1.2); } catch {}
      setTimeout(() => out.disconnect(), 1500);
    },
  };
}
// render a built cue to samples (for previews and tests)
export function renderModel(name, sr, variant = 0, o = {}) { return models[name] ? models[name](sr, rng(1 + variant * 7919 + JSON.stringify(o).length * 31), o) : null; }

// code-made cheer sounds (no files): goal plop + arpeggio, flag slide-whistle, star jingles, applause for three stars
const note = f => 440 * 2 ** ((f - 69) / 12);
function tone(ctx, out, t, freq, dur, { type = 'triangle', vol = .3, to = 0, attack = .01 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02);
}
function noise(ctx, out, t, dur, vol, freq) {
  const len = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .9; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(out); s.start(t);
}
const synths = {
  goal(ctx, out, t) {
    tone(ctx, out, t, 180, .12, { type: 'sine', vol: .45, to: 90 });
    [72, 76, 79, 84].forEach((m, i) => tone(ctx, out, t + .08 + i * .07, note(m), .28, { vol: .22 }));
  },
  flag(ctx, out, t) {
    tone(ctx, out, t, 420, .3, { type: 'sine', vol: .2, to: 1200, attack: .03 });
    noise(ctx, out, t + .26, .12, .12, 2600);
    tone(ctx, out, t + .3, note(88), .4, { vol: .1 });
  },
  happy(ctx, out, t) {
    [[72, 0], [76, .12], [79, .24], [84, .38]].forEach(([m, d]) => tone(ctx, out, t + d, note(m), .35, { vol: .2 }));
    [76, 79, 84].forEach(m => tone(ctx, out, t + .5, note(m), .7, { vol: .1 }));
  },
  fanfare(ctx, out, t) {
    const seq = [[67, 0, .14], [67, .15, .14], [67, .3, .14], [72, .45, .5], [76, .98, .18], [72, 1.16, .16], [79, 1.34, .9]];
    for (const [m, d, len] of seq) { tone(ctx, out, t + d, note(m), len, { type: 'square', vol: .07 }); tone(ctx, out, t + d, note(m), len + .1, { vol: .16 }); }
    [72, 76, 79, 84].forEach(m => tone(ctx, out, t + 1.34, note(m), 1.1, { vol: .09 }));
    for (let i = 0; i < 6; i++) tone(ctx, out, t + 1.4 + i * .09, note(96 + (i % 3) * 3), .25, { type: 'sine', vol: .07 });
    for (let i = 0; i < 70; i++) noise(ctx, out, t + .9 + Math.random() * 2.2, .05, .22 * (1 - i / 90), 1400 + Math.random() * 2200);
    tone(ctx, out, t + 1.0, 520, .5, { type: 'sawtooth', vol: .05, to: 880 });
  },
};

// mute: the HUD button only silences Beaver's voice; music + effects listen to this key (no HUD toggle yet)
export const SFX_OFF_KEY = 'fc-bridge-sfx-off';

export function createSfx({ muted = false } = {}) {
  const log = window.__sfxLog = [];
  const buffers = new Map(), active = new Map(), lastAt = new Map(), renders = new Map();
  let ctx, fxBus, shotBus, musicBus, ambBus, resuming, track, wanted = false, ducked = false, voices = 0;
  let offset = 0, startedAt = 0, pendingMusic = false, stopTimer, state = 'build', stateTimer = 0;
  let roll = null, rollBall = null, stretch = null, amb = null, pumpTimer = 0, rollSurface = null, strainAt = 0;

  function load(file) {
    if (!buffers.has(file)) {
      buffers.set(file, fetch(new URL(file, assets)).then(response => {
        if (!response.ok) return null;
        return response.arrayBuffer().then(bytes => ctx.decodeAudioData(bytes));
      }).catch(() => null));
    }
    return buffers.get(file);
  }
  function rendered(name, variant, o) {
    const key = name + '|' + JSON.stringify(o) + '|' + variant;
    if (!renders.has(key)) {
      const d = renderModel(name, ctx.sampleRate, variant, o), b = ctx.createBuffer(1, d.length, ctx.sampleRate);
      b.getChannelData(0).set(d); renders.set(key, b);
    }
    return renders.get(key);
  }

  function fade(node, volume, seconds) {
    const gain = node.gain, now = ctx.currentTime;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
    }
    gain.linearRampToValueAtTime(volume, now + seconds);
  }

  const canPlay = () => ctx?.state === 'running' && !muted && !document.hidden;
  // music: -8 dB under Beaver, -5 dB during a test (the deeper wins), a dip under the one result cue
  const volume = () => .25 * Math.min(ducked ? dB(-8) : 1, state === 'test' ? dB(-5) : 1) * (state === 'result' ? dB(-7) : 1);
  const ambLevel = () => (ducked || state !== 'build' ? .3 : 1);
  function levels(seconds = .4) {
    if (!ctx) return;
    if (track && wanted && canPlay()) fade(musicBus, volume(), seconds);
    if (amb) fade(ambBus, ambLevel(), seconds + .4);
  }

  function stopTrack(keepPosition) {
    clearTimeout(stopTimer);
    if (track) {
      offset = keepPosition ? (offset + ctx.currentTime - startedAt) % track.buffer.duration : 0;
      track.stop();
      track = null;
    } else if (!keepPosition) offset = 0;
  }
  function startAmbience() {
    if (amb || !canPlay() || !wanted) return;
    amb = makeAmbience(ctx, ambBus, 1 + Math.floor(Math.random() * 1000));
    amb.out.gain.setTargetAtTime(dB(-9), ctx.currentTime, .8);   // creek ~-22 dB, birds ~-21 dB, wind ~-25 dB under a placement
    ambBus.gain.value = ambLevel();
    log.push('amb');
  }
  function stopAmbience() { if (amb) { amb.stop(); amb = null; } }
  function pump() {
    if (!ctx || !canPlay()) return;
    const until = ctx.currentTime + .15;
    if (amb) amb.pump(until);
    if (roll) roll.pump(until);
  }

  async function syncMusic() {
    if (!canPlay()) { stopTrack(wanted); stopAmbience(); stopRoll(); stopStretch(); return; }
    if (!wanted) {
      stopAmbience();
      if (track) {
        clearTimeout(stopTimer);
        fade(musicBus, 0, 1);
        stopTimer = setTimeout(() => stopTrack(false), 1000);
      }
      return;
    }
    clearTimeout(stopTimer);
    startAmbience();
    if (track) { fade(musicBus, volume(), 1); return; }
    if (pendingMusic) return;
    pendingMusic = true;
    const buffer = await load('bgm-sunny.mp3');
    pendingMusic = false;
    if (!buffer || !wanted || !canPlay()) return;
    track = ctx.createBufferSource();
    track.buffer = buffer;
    track.loop = true;
    track.connect(musicBus);
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0, ctx.currentTime);
    startedAt = ctx.currentTime;
    track.start(0, offset);
    fade(musicBus, volume(), 1);
    log.push('music');
  }

  function predecode() {
    for (const n of CORE) { const e = effects[n]; for (let i = 0; i < 3; i++) load(e[0] + '-' + i + '.wav'); }
    const jobs = [['lever'], ['refuse'], ['plop'], ['crack-warn'], ['snap-rope'], ['bubbles'], ...['light', 'mid', 'heavy', 'marble'].map(cls => ['splash', { cls }]),
      ...[1, 2, 3].map(n => ['star', { n }]), ...Object.keys(BALL_MODES).map(ball => ['bounce', { ball }])];
    const step = () => { const j = jobs.shift(); if (!j || !ctx) return; rendered(j[0], 0, j[1] || {}); setTimeout(step, 30); };
    setTimeout(step, 300);
  }
  function unlock() {
    try {
      if (!ctx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        ctx = new AudioContext();
        fxBus = ctx.createGain();
        fxBus.gain.value = muted ? 0 : 1;
        fxBus.connect(ctx.destination);
        shotBus = ctx.createGain(); shotBus.connect(fxBus);
        musicBus = ctx.createGain();
        musicBus.connect(ctx.destination);
        ambBus = ctx.createGain(); ambBus.connect(fxBus);
        ctx.addEventListener('statechange', syncMusic);
        pumpTimer = setInterval(pump, 50);
        predecode();
      }
      if (ctx.state !== 'running') {
        resuming = ctx.resume().then(() => { syncMusic(); }).catch(() => {});
      }
    } catch {}
  }

  // which cue a call means: material-specific placement / fracture, weight-class splash, earned-star note
  function resolve(name, o) {
    if ((name === 'place' || name === 'beam-place') && o.m) return [placeOf(o.m) || 'place', {}];
    if (name === 'beam-place') return ['place-wood', {}];
    if (name === 'snap' || name === 'break') return [snapOf(o.m), {}];
    if (name === 'splash') return ['splash', { cls: splashClass(o.w) }];
    if (name === 'bounce') return ['bounce', { ball: BALL_MODES[o.ball] ? o.ball : 'wood' }];
    if (/^star-[123]$/.test(name)) return ['star', { n: +name[5] }];
    if (name === 'roll') return [null];
    return [name, {}];
  }
  async function play(name, o = {}) {
    const { volume: scale = 1, delay = 0 } = o;
    if (synths[name]) {
      if (!ctx || muted || document.hidden) return;
      if (ctx.state !== 'running' && resuming) await resuming;
      if (!canPlay()) return;
      const g = ctx.createGain(); g.gain.value = scale; g.connect(shotBus);
      synths[name](ctx, g, ctx.currentTime + delay + .01);
      setTimeout(() => g.disconnect(), (delay + 4) * 1000);
      log.push(name);
      return;
    }
    const [cue, param] = resolve(name, o);
    if (!cue || !ctx || muted || document.hidden) return;
    const now = performance.now(), gap = GAP[cue] ?? 30, tag = name.startsWith('star-') ? name : o.w === 'debris' ? cue + '-debris' : cue;   // debris never blocks the ball's own splash
    if (now - (lastAt.get(tag) || -1e9) < gap) return;
    lastAt.set(tag, now);
    let buffer, level, pitch = 1;
    if (built[cue]) {
      if (ctx.state !== 'running' && resuming) await resuming;
      if (!canPlay()) return;
      [level] = built[cue];
      buffer = rendered(cue, Math.floor(Math.random() * built[cue][1]), param);
    } else {
      const effect = effects[cue];
      if (!effect) return;
      let file;
      [file, level, pitch = 1] = effect;
      buffer = await load(file + '-' + Math.floor(Math.random() * 3) + '.wav');
      if (ctx.state !== 'running' && resuming) await resuming;
    }
    if (!buffer || !canPlay() || (active.get(tag) || 0) >= 2 || voices >= 14) return;
    if (cue === 'splash') level *= Math.max(.45, Math.min(1, .55 + (o.k ?? .6) * .5)) * (o.w === 'debris' ? .6 : 1);
    if (cue === 'bounce') level *= Math.max(.3, Math.min(1, o.k ?? .7));
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch * (built[cue] ? .97 + Math.random() * .06 : .94 + Math.random() * .12);
    gain.gain.value = level * scale;
    source.connect(gain);
    gain.connect(shotBus);
    active.set(tag, (active.get(tag) || 0) + 1); voices++;
    source.onended = () => {
      active.set(tag, active.get(tag) - 1); voices--;
      source.disconnect();
      gain.disconnect();
    };
    source.start(ctx.currentTime + delay);
    log.push(cue + (param.cls ? ':' + param.cls : param.ball ? ':' + param.ball : ''));
    if (name !== cue) log.push(name);
    // layers: the lever latches as the pull ends; a big splash keeps the recorded water underneath; C joints click in
    if (cue === 'lever') play('latch', { delay: delay + .47 });
    if (cue === 'splash' && (param.cls === 'heavy' || param.cls === 'mid') && o.w !== 'debris') play('water', { volume: .45, delay: delay + .03 });
    if (name === 'beam-place') play('joint-snap', { delay, volume: .8 });
    if (cue === 'hinge') play('hinge-latch', { delay: delay + .32 });
  }

  // ---- the ball roll loop
  function stopRoll() { if (roll) { roll.stop(); roll = null; log.push('roll-stop'); } rollSurface = null; }
  const rollApi = {
    start(ball, surface = 'wood') {
      stopRoll();
      if (!canPlay()) return;
      rollBall = ROLL_BALL[ball] ? ball : 'wood';
      roll = makeRollVoice(ctx, shotBus, rollBall, 1 + Math.floor(Math.random() * 9999));
      roll.update(1.2, surfaceOf(surface)); rollSurface = surfaceOf(surface);
      log.push('roll', 'roll:' + rollBall + ':' + rollSurface);
    },
    // speed in cells/s; surface is a material ('road', 'stone', 'rope'...); strain 0..1+ of the loaded part under the ball
    update(speed, surface = rollSurface, { air = false, strain = 0 } = {}) {
      if (!roll || !canPlay()) return;
      const s = surfaceOf(surface);
      if (s !== rollSurface) {
        log.push('roll:' + rollBall + ':' + s);
        if (s === 'rope' && surface === 'rope') play('rope-taut');
        rollSurface = s;
      }
      roll.update(air ? 0 : speed, s);
      if (strain > .62 && s !== 'rope' && performance.now() - strainAt > 900) {
        strainAt = performance.now();
        play(surface === 'iron' ? 'strain-iron' : 'creak', { volume: Math.min(1, (strain - .5) * 2) });
      }
    },
    stop: stopRoll,
    get on() { return !!roll; },
  };
  // ---- the C drag stretch: a quiet filtered friction that follows the beam's length
  function stopStretch() { if (stretch) { const s = stretch; stretch = null; s.g.gain.setTargetAtTime(0, ctx.currentTime, .03); setTimeout(() => { try { s.src.stop(); } catch {} s.g.disconnect(); }, 300); } }
  function setStretch(length) {
    if (length == null || !canPlay()) { stopStretch(); return; }
    if (!stretch) {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuffer(ctx, 1.1, rng(3)); src.loop = true; bp.type = 'bandpass'; bp.Q.value = 2.2; g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(shotBus); src.start(); stretch = { src, bp, g, len: length };
      log.push('stretch');
    }
    const moved = Math.abs(length - stretch.len); stretch.len = length;
    stretch.bp.frequency.setTargetAtTime(500 + length * 320, ctx.currentTime, .05);
    stretch.g.gain.setTargetAtTime(moved > 1e-3 ? P * dB(-16) * 1.6 : P * dB(-16) * .5, ctx.currentTime, .05);
  }
  // a new shot bus drops every scheduled one-shot (rewards, latches) at once
  function stopAll() {
    stopRoll(); stopStretch();
    if (ctx && shotBus) { const old = shotBus; old.gain.setTargetAtTime(0, ctx.currentTime, .02); setTimeout(() => old.disconnect(), 200); shotBus = ctx.createGain(); shotBus.connect(fxBus); }
  }
  // music state: 'build', 'test' (-5 dB, ambience down), 'result' (a dip under the one reward cue, then back over ~0.8 s)
  function setState(s, seconds = 3) {
    clearTimeout(stateTimer);
    if (s === 'test') stopRoll();
    state = s;
    levels(s === 'result' ? .25 : .8);
    if (s === 'result') stateTimer = setTimeout(() => { state = 'build'; levels(.8); }, seconds * 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && wanted && !muted) unlock();
    syncMusic();
  });
  addEventListener('pagehide', () => { stopAll(); stopAmbience(); });
  Object.assign(play, { roll: rollApi, state: setState, stretch: setStretch, stopAll });
  return {
    play,
    unlock,
    roll: rollApi,
    state: setState,
    stretch: setStretch,
    stopAll,
    music(on) { wanted = !!on; syncMusic(); },
    setMuted(on) {
      muted = !!on;
      if (fxBus) fxBus.gain.value = muted ? 0 : 1;
      if (muted) stopAll();
      syncMusic();
    },
    duck(on) {
      ducked = !!on;
      levels(.2);
    },
  };
}
