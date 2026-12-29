// The tinker yard's sounds (owner 2026-12-10: server/computer hum and beeps, gear ticks, the press). Synthesized with WebAudio like the
// robots' mechanical sounds in quest/code-sound.js (proven 2026-12-09); no samples, nothing paid. Loud only near the yard: every volume
// is scaled by closeness (1 at the yard, 0 past TUNING.robotYard.hearRange cells). Every number lives in TUNING.robotYard.
import { TUNING } from '../data/tuning.js';

export function createYardSound(sound){
  let hum = null, nextBeep = 0, nextTick = 0, nextWhirr = 0, nextHiss = 0, tock = false, near = 0;
  const cfg = () => TUNING.robotYard;
  function startHum(c){
    const g = c.createGain(); g.gain.value = 0; g.connect(sound.master);
    const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 58; o2.type = 'triangle'; o2.frequency.value = 117;
    const g2 = c.createGain(); g2.gain.value = .35; o2.connect(g2).connect(g); o1.connect(g);
    // fan noise: looped noise through a low band-pass
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .7;
    const gn = c.createGain(); gn.gain.value = .5; n.connect(f).connect(gn).connect(g);
    o1.start(); o2.start(); n.start(); return { g, stop(){ try { o1.stop(); o2.stop(); n.stop(); } catch (e) {} g.disconnect(); } };
  }
  return {
    // dist: the player's distance to the yard centre (cells)
    update(dt, dist){
      const c = sound.ctx; near = Math.max(0, 1 - dist / cfg().hearRange); near *= near;
      if (!c || c.state !== 'running' || !sound.on){ if (hum){ hum.stop(); hum = null; } return; }
      if (near > 0 && !hum) hum = startHum(c);
      if (hum){ hum.g.gain.setTargetAtTime(cfg().humVolume * near, c.currentTime, .3); if (near === 0){ hum.stop(); hum = null; } }
      if (!near) return;
      const t = c.currentTime;
      if (t > nextBeep){ nextBeep = t + .6 + Math.random() * 1.8;   // computer chirps: 1-3 short square blips
        const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++){ const f = [880, 1175, 1320, 1568, 1760][Math.floor(Math.random() * 5)]; sound.tone(f, f, .05, 'square', cfg().beepVolume * near, i * .08); } }
      if (t > nextTick){ nextTick = t + cfg().tickGap; tock = !tock;   // the big gears: a clockwork "tick-tock", each tooth a metallic click over a low wooden knock (owner 2026-12-17: the gear mood was too quiet)
        const v = cfg().tickVolume * near; sound.noiseAt?.(t, .014, tock ? 2300 : 3100, v); sound.tone(tock ? 1500 : 1900, tock ? 1150 : 1500, .025, 'triangle', v * .35); sound.tone(tock ? 140 : 180, 90, .05, 'sine', v * .5); }
      if (t > nextWhirr){ nextWhirr = t + cfg().whirrGap * (.7 + Math.random() * .6);   // now and then a small gear spins up: a quick rising ratchet run
        const v = cfg().whirrVolume * near, n = 7 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++){ const k = i / n; sound.noiseAt?.(t + i * (.05 - k * .025), .008, 2800 + k * 1600, v * (.6 + k * .4)); } }
      if (t > nextHiss){ nextHiss = t + cfg().hissGap * (.8 + Math.random() * .5);   // a puff of steam from the machine: soft hiss
        for (let i = 0; i < 6; i++) sound.noiseAt?.(t + i * .06, .09, 5200 - i * 300, cfg().hissVolume * near * (1 - i * .14)); }
    },
    // the ram hits the die: a heavy thunk and a crackle of sparks
    press(){
      const c = sound.ctx; if (!near || !c || c.state !== 'running' || !sound.on) return; const v = cfg().pressVolume * near, t = c.currentTime;
      sound.tone(150, 55, .18, 'sine', v); sound.tone(320, 120, .07, 'square', v * .25);
      for (let i = 0; i < 6; i++) sound.noiseAt?.(t + .02 + i * .022 + Math.random() * .01, .01, 4200, v * (.5 - i * .06));
    },
    stop(){ if (hum){ hum.stop(); hum = null; } }
  };
}
