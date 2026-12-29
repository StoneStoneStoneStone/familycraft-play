// Water sounds (owner 2026-12-16: "jumping into the water makes no sound, running in the water has no splash, the critters bounce in the water
// without a sound, the falls should sound like falls"). Made by the synth, no files. Since the owner asked for real recordings the same day, these are only
// the fallback while the recorded takes (audio/sfx splash-*, splash-big-*, slosh-*, plop-*, falls-loop) load; the falls keep a soft synth layer under the recording:
//   splash: jumping or falling into water. A wide burst of noise whose brightness drops as the water closes, then a few bubbles.
//   slosh:  one step through water. A short, softer burst and one bubble.
//   plop:   a critter landing in the water. A small round "bloop" and a little spray.
// Loudness lives in TUNING.wade (admin.html). Every function gets the audio context, the node to play into and the start time.

let NOISE = null;
function noiseBuf(c){ if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
  const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return NOISE = b; }

/* a burst of noise: a filter that slides from f0 to f1, a quick rise and a fade over dur */
function burst(c, dest, t, { dur, f0, f1, type = 'lowpass', q = .7, vol, attack = .008 }){
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c); s.playbackRate.value = .8 + Math.random() * .4; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
}
/* one bubble: a sine that rises fast (a real bubble's pitch goes up as it closes) */
function bubble(c, dest, t, f, dur, vol){
  const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02);
}
const R = (a, b) => a + Math.random() * (b - a);

/* size 1 = a jump from standing; bigger = a higher fall */
export function splash(c, dest, t, size = 1, vol = 1){
  const k = Math.min(1.8, Math.max(.5, size)), v = vol * Math.min(1, .55 + k * .3);
  burst(c, dest, t, { dur: .32 * k + .1, f0: 3400, f1: 520, vol: v * .9, attack: .004 });              // the hit on the surface
  burst(c, dest, t + .03, { dur: .5 * k + .15, f0: 1300, f1: 260, type: 'bandpass', q: .9, vol: v * .55 });   // the water thrown up and falling back
  const n = 3 + Math.round(k * 2); for (let i = 0; i < n; i++) bubble(c, dest, t + .07 + i * R(.035, .08), R(380, 900), R(.05, .11), v * .16);
}
/* one step through water; run = a heavier, quicker step */
export function slosh(c, dest, t, run = false, vol = 1){
  const v = vol * (run ? 1 : .75);
  burst(c, dest, t, { dur: run ? .2 : .26, f0: run ? 2400 : 1900, f1: 420, vol: v * .55, attack: .012 });
  burst(c, dest, t + .02, { dur: .18, f0: 900, f1: 300, type: 'bandpass', q: 1.1, vol: v * .3 });
  if (Math.random() < .7) bubble(c, dest, t + R(.04, .1), R(450, 850), R(.04, .08), v * .12);
}
/* a critter landing in the water */
export function plop(c, dest, t, vol = 1){
  bubble(c, dest, t, R(230, 320), .12, vol * .35);
  burst(c, dest, t + .01, { dur: .16, f0: 2600, f1: 600, vol: vol * .3, attack: .004 });
  if (Math.random() < .6) bubble(c, dest, t + R(.06, .12), R(600, 1000), .05, vol * .12);
}
/* the falls: a steady rush (low roar + bright hiss, each swelling a little), returned as a gain node to turn up near the falls */
export function fallsLoop(c, dest){
  const out = c.createGain(); out.gain.value = 0; out.connect(dest); const syn = out.syn = c.createGain(); syn.connect(out);   /* syn: the code-made layers, turned down once the recording plays */
  const layer = (rate, type, freq, q, lfoHz, base, depth) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    s.buffer = noiseBuf(c); s.loop = true; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = base;
    l.frequency.value = lfoHz; lg.gain.value = depth; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(syn); s.start(); l.start(); };
  layer(1, 'lowpass', 700, .4, .37, .7, .12);          // the roar of water landing
  layer(.9, 'bandpass', 2600, .5, .53, .32, .08);      // the hiss of spray
  layer(1.1, 'bandpass', 1200, .8, 1.7, .22, .1);      // the quick bubbling churn
  return out;
}
