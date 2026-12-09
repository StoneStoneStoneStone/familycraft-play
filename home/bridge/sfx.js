const assets = new URL('../audio/bridge/', import.meta.url);
const effects = {
  place: ['place', .52],
  'beam-place': ['place', .46, 1.15],
  snap: ['break-wood', .56, 1.14],
  'ui-pop': ['ui-pop', .28],
  refuse: ['ui-pop', .19, .72],
  'dig-wood': ['dig-wood', .45],
  slam: ['slam', .44],
  lever: ['dig-wood', .32, .8],
  roll: ['ui-pop', .34, 1.22],
  water: ['water', .5],
  'break-wood': ['break-wood', .53],
  'break-soft': ['break-soft', .5],
  'hit-soft': ['hit-soft', .46],
  levelup: ['levelup', .55],
  ting: ['ting', .44],
  'pickup-wood': ['pickup-wood', .49],
};

// code-made cheer sounds (no files): goal plop, flag slide-whistle, star jingles, applause for three stars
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
    tone(ctx, out, t, 420, .38, { type: 'sine', vol: .26, to: 1400, attack: .03 });
    tone(ctx, out, t + .36, 220, .3, { type: 'sine', vol: .2, to: 330 });
    tone(ctx, out, t + .4, note(88), .5, { vol: .12 });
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

export function createSfx({ muted = false } = {}) {
  const log = window.__sfxLog = [];
  const buffers = new Map(), active = new Map();
  let ctx, fxBus, musicBus, resuming, track, wanted = false, ducked = false;
  let offset = 0, startedAt = 0, pendingMusic = false, stopTimer;

  function load(file) {
    if (!buffers.has(file)) {
      buffers.set(file, fetch(new URL(file, assets)).then(response => {
        if (!response.ok) return null;
        return response.arrayBuffer().then(bytes => ctx.decodeAudioData(bytes));
      }).catch(() => null));
    }
    return buffers.get(file);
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
  const volume = () => ducked ? .12 : .25;

  function stopTrack(keepPosition) {
    clearTimeout(stopTimer);
    if (track) {
      offset = keepPosition ? (offset + ctx.currentTime - startedAt) % track.buffer.duration : 0;
      track.stop();
      track = null;
    } else if (!keepPosition) offset = 0;
  }

  async function syncMusic() {
    if (!canPlay()) { stopTrack(wanted); return; }
    if (!wanted) {
      if (track) {
        clearTimeout(stopTimer);
        fade(musicBus, 0, 1);
        stopTimer = setTimeout(() => stopTrack(false), 1000);
      }
      return;
    }
    clearTimeout(stopTimer);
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

  function unlock() {
    try {
      if (!ctx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        ctx = new AudioContext();
        fxBus = ctx.createGain();
        fxBus.gain.value = muted ? 0 : 1;
        fxBus.connect(ctx.destination);
        musicBus = ctx.createGain();
        musicBus.connect(ctx.destination);
        ctx.addEventListener('statechange', syncMusic);
      }
      if (ctx.state !== 'running') {
        resuming = ctx.resume().then(() => { syncMusic(); }).catch(() => {});
      }
    } catch {}
  }

  async function play(name, { volume: scale = 1, delay = 0 } = {}) {
    if (synths[name]) {
      if (!ctx || muted || document.hidden) return;
      if (ctx.state !== 'running' && resuming) await resuming;
      if (!canPlay()) return;
      const g = ctx.createGain(); g.gain.value = scale; g.connect(fxBus);
      synths[name](ctx, g, ctx.currentTime + delay + .01);
      setTimeout(() => g.disconnect(), (delay + 4) * 1000);
      log.push(name);
      return;
    }
    const effect = effects[name];
    if (!effect || !ctx || muted || document.hidden) return;
    const [file, level, pitch = 1] = effect;
    const buffer = await load(file + '-' + Math.floor(Math.random() * 3) + '.wav');
    if (ctx.state !== 'running' && resuming) await resuming;
    if (!buffer || !canPlay() || (active.get(name) || 0) >= 2) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch * (.94 + Math.random() * .12);
    gain.gain.value = level * scale;
    source.connect(gain);
    gain.connect(fxBus);
    active.set(name, (active.get(name) || 0) + 1);
    source.onended = () => {
      active.set(name, active.get(name) - 1);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    log.push(name);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && wanted && !muted) unlock();
    syncMusic();
  });
  return {
    play,
    unlock,
    music(on) { wanted = !!on; syncMusic(); },
    setMuted(on) {
      muted = !!on;
      if (fxBus) fxBus.gain.value = muted ? 0 : 1;
      syncMusic();
    },
    duck(on) {
      ducked = !!on;
      if (track && wanted && canPlay()) fade(musicBus, volume(), .2);
    },
  };
}
