// Code-made sound recipes (WebAudio, no files, owner 2026-12-16): the fishing reel, the bite alert and a voice blip for each talking islander.
// Each sound has 2-3 options (A/B/C); TUNING picks the one that plays (fishing.reelSound, fishing.biteSound, npcVoice.<id>), and admin.html can switch them.
// sounds.html (the listening page) plays these same functions through the game's own Sound, so what the owner hears is what ships.
// Every recipe is fn(ctx, out, t, vol, p): it schedules its notes from time t into the gain node `out` (the Sound master, so the sound slider and mute apply).

/* small building blocks */
function gainAt(c, out, t, vol, attack, dur){ const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + dur); g.connect(out); return g; }
function osc(c, type, f, t, dur){ const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur + .03); return o; }
function filt(c, type, f, q = 1){ const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
const NOISE = new WeakMap();
function noise(c, t, dur){ let buf = NOISE.get(c); if (!buf){ const n = c.sampleRate | 0; buf = c.createBuffer(1, n, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; NOISE.set(c, buf); }
  const s = c.createBufferSource(); s.buffer = buf; s.start(t, Math.random() * .5, dur + .02); return s; }
/* a tone through vowel formants ([[freq, q, gain], ...]) into one envelope */
function vowel(c, src, forms, env){ forms.forEach(([f, q, k]) => { const b = filt(c, 'bandpass', f, q), g = c.createGain(); g.gain.value = k; src.connect(b); b.connect(g); g.connect(env); }); }
const semi = n => Math.pow(2, n / 12);

/* ---------- the reel: a ratchet that clicks while the line comes in. p = { dur, speed, rate }: rate = clicks a second at speed 1, the click rate follows speed,
   and through the pull it speeds up then eases off (a hand cranking). Returns the number of clicks it scheduled (0 for the smooth whirr) ---------- */
function clickTimes(t, p){ const out = [], dur = Math.max(.1, p.dur), base = Math.max(2, p.rate * p.speed); let x = 0;
  while (x < dur && out.length < 80){ out.push(t + x); const k = x / dur; x += 1 / (base * (.6 + .55 * Math.sin(Math.PI * Math.min(1, k * 1.15)))); } return out; }
export const REEL = {
  /* A: metal ratchet. Each click = a bright tick (square) + a tiny noise snap; every other click a little lower, like real pawl teeth */
  A(c, out, t, vol, p){ const ts = clickTimes(t, p); ts.forEach((at, i) => { const v = vol * (i % 2 ? .75 : 1), g = gainAt(c, out, at, v * .5, .001, .018), hp = filt(c, 'highpass', 1800);
      osc(c, 'square', (i % 2 ? 2050 : 2400) * (1 + (Math.random() - .5) * .04), at, .02).connect(hp); hp.connect(g);
      const gn = gainAt(c, out, at, v * .7, .001, .012), bp = filt(c, 'bandpass', 4200, 1.2); noise(c, at, .015).connect(bp); bp.connect(gn); }); return ts.length; },
  /* B: wooden clicker. Rounder, lower clicks at three-quarter speed with a soft whirr under them: a toy reel */
  B(c, out, t, vol, p){ const ts = clickTimes(t, { ...p, rate: p.rate * .75 }); ts.forEach((at, i) => { const g = gainAt(c, out, at, vol * .55, .002, .03), o = osc(c, 'triangle', 1150 * (i % 3 === 2 ? .88 : 1), at, .035);
      o.frequency.exponentialRampToValueAtTime(700, at + .03); o.connect(g); });
    const end = t + Math.max(.1, p.dur), w = gainAt(c, out, t, vol * .16, .05, end - t + .05), lp = filt(c, 'bandpass', 900, 2); noise(c, t, end - t + .05).connect(lp); lp.connect(w); return ts.length; },
  /* C: fast spin. One buzzing ratchet tone whose pitch is the click rate itself, so it reads as a quick "zzzip" that rises with the speed */
  C(c, out, t, vol, p){ const dur = Math.max(.1, p.dur), r = Math.max(4, p.rate * p.speed * 1.6), o = osc(c, 'sawtooth', r * .7, t, dur);
    o.frequency.linearRampToValueAtTime(r * 1.25, t + dur * .55); o.frequency.linearRampToValueAtTime(r * .8, t + dur);
    const hp = filt(c, 'highpass', 1500), bp = filt(c, 'peaking', 3000, 1.5), g = gainAt(c, out, t, vol * 1.4, .03, dur); bp.gain.value = 8; o.connect(hp); hp.connect(bp); bp.connect(g); return 0; }
};

/* ---------- the bite: a plop in the water plus a bright cue a child can tell apart from any splash. Played with the main button's pulse ---------- */
function plop(c, out, t, vol, f0 = 420, f1 = 110){ const g = gainAt(c, out, t, vol, .004, .12), o = osc(c, 'sine', f0, t, .12); o.frequency.exponentialRampToValueAtTime(f1, t + .09); o.connect(g);
  const gn = gainAt(c, out, t, vol * .35, .002, .06), lp = filt(c, 'lowpass', 1400); noise(c, t, .06).connect(lp); lp.connect(gn); }
function bell(c, out, t, vol, f, dur = .5){ [[1, 1], [2.01, .32], [3.02, .12]].forEach(([m, k]) => { const g = gainAt(c, out, t, vol * k, .003, dur / (m > 1 ? m * .8 : 1)); osc(c, 'sine', f * m, t, dur).connect(g); }); }
export const BITE = {
  /* A: plop + one clear "ding!" (G6 bell) */
  A(c, out, t, vol){ plop(c, out, t, vol * .9); bell(c, out, t + .07, vol * .55, 1568, .55); },
  /* B: two quick bloops + a rod-tip bell jingle (three little rising bells) */
  B(c, out, t, vol){ [0, .1].forEach((d, i) => { const g = gainAt(c, out, t + d, vol * .7, .004, .08), o = osc(c, 'sine', 300 + i * 80, t + d, .08); o.frequency.exponentialRampToValueAtTime(720 + i * 120, t + d + .07); o.connect(g); });
    [2093, 2349, 2637].forEach((f, i) => bell(c, out, t + .2 + i * .06, vol * .32, f, .28)); },
  /* C: plop + a rising "whee-oo!" whistle, the cartoon "hey, look!" */
  C(c, out, t, vol){ plop(c, out, t, vol * .9); const s = t + .07, g = gainAt(c, out, s, vol * .35, .02, .26), o = osc(c, 'triangle', 900, s, .26), l = osc(c, 'sine', 9, s, .26), lg = c.createGain();
    o.frequency.exponentialRampToValueAtTime(1900, s + .16); o.frequency.exponentialRampToValueAtTime(1500, s + .26); lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency); o.connect(g); }
};

/* ---------- islander voice blips. p = { m: pitch multiplier for this blip, first, last, ask (line ends in ?) } ---------- */
export const VOICES = {
  /* Uncle Beaver: a low, warm hum */
  beaver: {
    A(c, out, t, vol, p){ const f = 150 * p.m, d = .12, g = gainAt(c, out, t, vol * .7, .02, d), lp = filt(c, 'lowpass', 680, 1.2), o = osc(c, 'triangle', f, t, d), o2 = osc(c, 'sine', f * 2, t, d), k = c.createGain();
      o.frequency.linearRampToValueAtTime(f * 1.04, t + d * .4); o.frequency.linearRampToValueAtTime(f * .97, t + d); k.gain.value = .3; o2.connect(k); k.connect(lp); o.connect(lp); lp.connect(g); },
    B(c, out, t, vol, p){ const f = 130 * p.m, d = .1, g = gainAt(c, out, t, vol * 3, .008, d), o = osc(c, 'sawtooth', f, t, d); o.frequency.exponentialRampToValueAtTime(f * .92, t + d); vowel(c, o, [[450, 5, 1], [820, 6, .5]], g); }
  },
  /* Zoomy Fox: quick and chirpy */
  sing: {
    A(c, out, t, vol, p){ const f = 1100 * p.m, d = .055, g = gainAt(c, out, t, vol * .85, .004, d), o = osc(c, 'sine', f, t, d), o2 = osc(c, 'triangle', f * 2, t, d), k = c.createGain();
      o.frequency.exponentialRampToValueAtTime(f * 1.35, t + d * .8); o2.frequency.exponentialRampToValueAtTime(f * 2.7, t + d * .8); k.gain.value = .15; o2.connect(k); k.connect(g); o.connect(g); },
    B(c, out, t, vol, p){ const f = 560 * p.m, d = .06, g = gainAt(c, out, t, vol * 3.2, .004, d), o = osc(c, 'square', f, t, d); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + d); vowel(c, o, [[380, 6, 1], [2300, 8, .6]], g); }
  },
  /* Boss Otter: bubbly and bossy */
  otter: {
    A(c, out, t, vol, p){ const f = 250 * p.m, d = .1, g = gainAt(c, out, t, vol * 2.3, .006, d), o = osc(c, 'sawtooth', f * 1.08, t, d); o.frequency.exponentialRampToValueAtTime(f * .9, t + d); vowel(c, o, [[720, 6, 1], [1200, 7, .6]], g);
      const gb = gainAt(c, out, t, vol * .45, .003, .045), b = osc(c, 'sine', 400 * p.m, t, .045); b.frequency.exponentialRampToValueAtTime(1150 * p.m, t + .035); b.connect(gb); },
    B(c, out, t, vol, p){ [0, .045].forEach((dd, i) => { const s = t + dd, f = (230 + i * 60) * p.m, g = gainAt(c, out, s, vol * .7, .004, .06), o = osc(c, 'sine', f, s, .06); o.frequency.exponentialRampToValueAtTime(f * 2.3, s + .05); o.connect(g); });
      const gl = gainAt(c, out, t, vol * .35, .004, .09), lp = filt(c, 'lowpass', 900), sq = osc(c, 'square', 170 * p.m, t, .09); sq.connect(lp); lp.connect(gl); }
  },
  /* Uncle Buffy, the blacksmith: a deep, gruff grunt */
  buffy: {
    A: grunt,
    B(c, out, t, vol, p){ const d = .1, g = gainAt(c, out, t, vol * 1.6, .006, d), bp = filt(c, 'bandpass', 620 * p.m, 3); noise(c, t, d).connect(bp); bp.connect(g);
      const gt = gainAt(c, out, t, vol * .9, .004, .09), o = osc(c, 'sine', 75 * p.m, t, .09); o.frequency.exponentialRampToValueAtTime(52, t + .09); o.connect(gt); },
    /* C: the grunt, and on the first blip of a line a small anvil "tink" (he is at his anvil) */
    C(c, out, t, vol, p){ grunt(c, out, t, vol, p); if (p.first) bell(c, out, t + .015, vol * .16, 1318, .3); }
  },
  /* Robobit, the robot rabbit (owner 2026-12-17: the robots had no voice): quick, high "bip-bip" chirps, two square beeps that jump up, with a tiny servo buzz */
  robobit: {
    A(c, out, t, vol, p){ const f = 980 * p.m; [0, .045].forEach((dd, i) => { const s = t + dd, g = gainAt(c, out, s, vol * .32, .002, .04), lp = filt(c, 'lowpass', 3800), o = osc(c, 'square', f * (i ? 1.33 : 1), s, .04); o.connect(lp); lp.connect(g); });
      const gs = gainAt(c, out, t, vol * .12, .004, .09), bp = filt(c, 'bandpass', 2200, 4); noise(c, t, .09).connect(bp); bp.connect(gs); }
  },
  /* TurBot, the robot turtle: slow, low "bwoop" with a ring-modulated, metal-box tone and a soft clunk on the first blip */
  turbot: {
    A(c, out, t, vol, p){ const f = 190 * p.m, d = .17, g = gainAt(c, out, t, vol * .55, .015, d), o = osc(c, 'triangle', f, t, d), m = osc(c, 'sine', 55, t, d), mg = c.createGain(), lp = filt(c, 'lowpass', 900, 2);
      o.frequency.exponentialRampToValueAtTime(f * .82, t + d); mg.gain.value = 0; m.connect(mg.gain); o.connect(mg); const k = c.createGain(); k.gain.value = .7; o.connect(k); k.connect(lp); mg.connect(lp); lp.connect(g);
      if (p.first){ const gc = gainAt(c, out, t, vol * .5, .002, .07), oc = osc(c, 'sine', 120, t, .07); oc.frequency.exponentialRampToValueAtTime(60, t + .07); oc.connect(gc); } }
  }
};
function grunt(c, out, t, vol, p){ const f = 88 * p.m, d = .13, g = gainAt(c, out, t, vol * .5, .012, d), lp = filt(c, 'lowpass', 540, 1.5), a = osc(c, 'sawtooth', f, t, d), b = osc(c, 'sawtooth', f * 1.03, t, d);
  a.frequency.exponentialRampToValueAtTime(f * .85, t + d); b.frequency.exponentialRampToValueAtTime(f * .87, t + d); a.connect(lp); b.connect(lp); lp.connect(g);
  const gn = gainAt(c, out, t, vol * .3, .01, d * .8), bp = filt(c, 'bandpass', 320, 2); noise(c, t, d).connect(bp); bp.connect(gn); }

/* how much each voice's pitch moves between blips (semitones) and its few notes, so a line has a little tune; a question ends higher */
const RANGE = { beaver: [0, 2, 3, 5, 2], sing: [0, 3, 5, 7, 10], otter: [0, 2, 4, 7, 4], buffy: [0, 1, 3, 1, 0], robobit: [0, 4, 7, 12, 7], turbot: [0, -2, 0, 3, 0] };

/* when the blips of one line fall: one as the line starts, then one every `every` letters as the typewriter shows them (charMs each), never more than `max`.
   Spaces and punctuation get no blip. Pure, so the node tests check it. Returns [{ at (s from start), m (pitch multiplier), first, last }] */
export function blipPlan(text, { id = 'beaver', charMs = 24, every = 4, max = 8 } = {}){
  const s = String(text || ''), R = RANGE[id] || RANGE.beaver, n = Math.max(1, Math.round(every)), cap = Math.max(0, Math.round(max)), out = [], ask = /[?？]\s*$/.test(s);
  for (let i = 0; i < s.length && out.length < cap; i += n){ let j = i; while (j < s.length && j < i + n && /[\s.,!?…'"“”‘’\-–—:;()]/.test(s[j])) j++; if (j >= s.length || j >= i + n) continue;
    out.push({ at: j * charMs / 1000, m: semi(R[s.charCodeAt(j) % R.length]) }); }
  if (out.length){ out[0].first = true; const l = out[out.length - 1]; l.last = true; if (ask && out.length > 1) l.m *= semi(5); }
  return out;
}
/* schedule one line's blips into its own gain node (so the next line, a skip or closing the talk can stop the rest at once). Returns { n, stop() } */
export function playLine(c, master, id, opt, text, { vol = .3, charMs = 24, every = 4, max = 8 } = {}){
  const V = VOICES[id]; if (!V || !c) return null; const fn = V[opt] || V.A, plan = blipPlan(text, { id, charMs, every, max }); if (!plan.length) return null;
  const out = c.createGain(); out.gain.value = 1; out.connect(master); const t0 = c.currentTime + .02, end = t0 + plan[plan.length - 1].at + .4;
  plan.forEach(b => fn(c, out, t0 + b.at, vol, b));
  let done = false; const stop = () => { if (done) return; done = true; const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + .04); setTimeout(() => { try{ out.disconnect(); }catch(e){} }, 120); };
  setTimeout(() => { if (!done){ done = true; try{ out.disconnect(); }catch(e){} } }, (end - c.currentTime) * 1000 + 200);
  return { n: plan.length, stop };
}
