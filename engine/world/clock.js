// Island day clock (owner 2026-11-27; design/economy/economy-spec.md section 2, drafted by Codex).
// One island day = TUNING.clock.dayMinutes of active play. It only runs on the home island while someone is playing:
// it pauses during a talk, in mini-games and when the tab is hidden. Time away does not count.
// Sky, fog and sunlight blend between four moments; night is a deep dark blue with a moon; a pale glow stays round the player so a small child is never lost.
// A porthole clock at the top right shows the time (owner 2026-12-16, design/clock-redesign/orbit): the sun rides the top half of the ring left -> top -> right
// from morning to night, then turns into the moon and rides the bottom half right -> bottom -> left; the picture in the middle shows morning / day / evening (get ready) / night (skeletons, watch out). No text on screen; the time name is the aria-label.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { SEA } from '../physics/body.js';
import { NightSky } from './sky.js';
import { Sea } from './sea.js';

// hour, sun height (deg), sun direction (deg, 0 = north, clockwise), sky, sunlight colour, sunlight strength, fill light (0-1, floored by TUNING.clock.nightLight), fog near/far (cells; 0 = night values from TUNING)
// last two columns: colour of the light from the sky and of the light bouncing off the ground (owner 2026-12-04: night is deep dark blue, never reddish or grey; evening is orange; 19.3 and 19.5 are dusk steps that keep the muddy middle between orange and blue very short)
// owner 2026-11-27: night is properly dark (dark navy sky, stars and a moon, you only see a short way), so lamps matter
const KEYS = [
  [5.5,  -8,  80, '#0a1440', '#A7C4FF', 0,   .30, 0,  0,  '#6f8cf5', '#0d1640'],
  [6.5,  20,  90, '#9ad9f8', '#FFE6C4', 2.6, .85, 36, 70, '#ffe9d0', '#7fcf9a'],
  [12,   70, 180, '#7ed2f8', '#FFF4E0', 3.4, 1,   36, 70, '#fff1dc', '#7fcf9a'],
  [17,   18, 270, '#F6C98A', '#FFAE60', 2.6, .9,  32, 64, '#ffd6a0', '#b59a4e'],
  [19,    5, 285, '#F2994A', '#FF8A3A', 2.6, .85, 22, 52, '#ffb878', '#c8742c'],
  [19.3,  0, 289, '#E0863C', '#FF8A3A', 1.2, .6,  18, 44, '#f0a070', '#8a5a3a'],
  [19.5, -3, 292, '#2b4290', '#9fb0ff', .3,  .45, 14, 36, '#8a9ff0', '#1c2a5c'],
  [20.5, -12, 300, '#060d2e', '#8FB0FF', 0,  0,   0,  0,  '#5f7ef0', '#0d1640']
];
const PHASES = [[6, 'clk_morning'], [11, 'clk_day'], [17, 'clk_evening'], [19.5, 'clk_night']];
i18n.add({ th: { clk_morning: 'เช้า', clk_day: 'กลางวัน', clk_evening: 'เย็น', clk_night: 'กลางคืน' },
           en: { clk_morning: 'Morning', clk_day: 'Daytime', clk_evening: 'Evening', clk_night: 'Night' } });
const CLOCK_ART = { clk_morning: 'dawn', clk_day: 'day', clk_evening: 'dusk', clk_night: 'night' };   // centre picture of the clock for each time of day (img/ui/clock)
const cA = new THREE.Color(), cB = new THREE.Color();

const dawn = () => { const n = TUNING.fishing && TUNING.fishing.nightTo; return Number.isFinite(n) ? n : 5; };   // a new island day starts at dawn (the end of night, TUNING.fishing.nightTo, 05:00 by default): the day count goes up and the Fishy Cat (kradok.js) moves his stall
export class Clock {
  constructor(game){ this.g = game; this.h = TUNING.clock.startHour; this.d = 0;   /* d: island days since the island began, counted at each dawn (saved by the home room) */ this.night = 0; this.dir = new THREE.Vector3(-14, 22, 10).normalize(); this.el = document.getElementById('clock'); this.phase = null; this.on = false;
    this.sky = new NightSky(game.scene); this.sea = new Sea(game);
    this.glow = new THREE.PointLight('#bcd2ff', 0, 16, 1)   /* wide and faint: a spot of light only round the player looked odd (owner 2026-12-04), the moon lights the island evenly instead */; game.scene.add(this.glow); this.lamps = []; }
  // a lamp in the world: its glowing material brightens at night and it gets a real light (pier lanterns, later torches)
  lamp(pos, mat, range = 10){ const l = new THREE.PointLight('#ffc46b', 0, range, 1.4); l.position.copy(pos); this.g.scene.add(l); this.lamps.push({ l, mat, base: mat ? mat.emissiveIntensity : 0 }); }
  set(h){ this.h = ((+(h ?? TUNING.clock.startHour) % 24) + 24) % 24; this.apply(); }
  show(on){ this.lamps.forEach(L => this.g.scene.remove(L.l)); this.lamps = []; this.on = on; if (on) this.g.scene.add(this.glow); else this.glow.removeFromParent(); if (this.el) this.el.hidden = !on; if (!on) this.reset(); else this.apply(); }
  running(){ const g = this.g; return this.on && !document.hidden && !(g.npcs && g.npcs.talking); }
  hoursUntil(hour){ return ((hour - this.h + 24) % 24) || 24; }
  advance(hours){
    const p = this.g.player;
    if (p?.buff && hours >= this.hoursUntil(p.buff.until)) p.setBuff(null);
    const h0 = this.h, D = dawn(); this.h = (this.h + hours) % 24;
    /* every dawn passed counts one island day (the Fishy Cat moves his stall); a guest takes the day only from the host (net hour(h, dy)), so the stall never flickers */
    if (!this.g.guest && hours > 0) this.d += Math.floor((h0 + hours - D) / 24) - Math.floor((h0 - D) / 24);
    this.apply();
  }
  sync(h){
    const hours = (h - this.h + 24) % 24;
    // A small backwards correction from the host must not count as a whole day.
    if (hours <= 12) this.advance(hours); else this.set(h);
  }
  update(dt){ if (this.running()) this.advance(dt * 24 / (Math.max(1, TUNING.clock.dayMinutes) * 60)); }
  // blend between the two moments around the current hour (wrapping past midnight)
  sample(){ const h = this.h; let i = KEYS.length - 1; for (let k = 0; k < KEYS.length; k++) if (h >= KEYS[k][0]) i = k;
    const a = KEYS[i], b = KEYS[(i + 1) % KEYS.length], span = ((b[0] - a[0]) + 24) % 24 || 24, f = (((h - a[0]) + 24) % 24) / span, s = f * f * (3 - 2 * f);
    const L = (x, y) => x + (y - x) * s, ang = (x, y) => { let d = ((y - x + 540) % 360) - 180; return x + d * s; };
    const C = TUNING.clock, fog = this.g.player?.buff?.id === 'nightEyes' ? TUNING.crops.buff.nightEyesFog : 1,
      fn = v => v ? v * C.fogK : C.nightFogNear * fog, ff = v => v ? v * C.fogK : C.nightFogFar * fog;   /* fogK: daytime haze is nearer than the table (owner 2026-12-05: you could see too far) */
    return { el: L(a[1], b[1]), az: ang(a[2], b[2]), sky: cA.set(a[3]).lerp(cB.set(b[3]), s).getHex(), sun: new THREE.Color(a[4]).lerp(new THREE.Color(b[4]), s).getHex(), k: L(a[5], b[5]), fill: L(a[6], b[6]), near: L(fn(a[7]), fn(b[7])), far: L(ff(a[8]), ff(b[8])), hs: cA.set(a[9]).lerp(cB.set(b[9]), s).getHex(), hg: cA.set(a[10]).lerp(cB.set(b[10]), s).getHex() }; }
  apply(){ if (!this.on) return; const g = this.g, S = this.sample(), _r = g.rain && g.rain.tint(S), el = Math.max(8, S.el) * Math.PI / 180, az = S.az * Math.PI / 180;
    g.scene.background.setHex(S.sky); g.scene.fog.color.setHex(S.sky); if (g.water && g.water.material && g.water.material.color && !g.water.userData.c0) g.water.userData.c0 = g.water.material.color.getHex();
    this.night = Math.min(1, Math.max(0, (6 - S.el) / 14));                                       // 0 by day, 1 once the sun is well down
    const n = this.night, sk = this.sky, sunI = S.k * Math.min(1, Math.max(0, (S.el + 12) / 20)), moonI = TUNING.clock.moonLight * Math.min(1, Math.max(0, (n - .8) / .2));   // the sun fades out as it sets
    this.moon = moonI > sunI;   // once the sun is gone the same lamp becomes the moon: blue, high in the sky, so things still cast a shadow at night
    if (this.moon){ g.sun.color.set('#8fa8ff'); g.sun.intensity = moonI; } else { g.sun.color.setHex(S.sun); g.sun.intensity = sunI; }
    if (g.hemi){ g.hemi.intensity = 1.3 * Math.max(TUNING.clock.nightLight, S.fill); g.hemi.color.setHex(S.hs); g.hemi.groundColor.setHex(S.hg); }
    g.scene.fog.near = S.near; g.scene.fog.far = S.far;
    const nt = n > .6; if (nt !== this.nt){ this.nt = nt; if (g.music && g.music.night) g.music.night(nt); }   /* the night song fades in as night falls; the painted night sky (engine/world/sky.js) sits at the fog's far edge */ sk.set(n, S.sky, S.far);
    if (g.water) g.water.material.color.set('#0fb0dd').lerp(cB.set('#081c4a'), n * .9);   // the sea darkens with the sky
    for (const L of this.lamps){ L.l.intensity = n * 9; if (L.mat) L.mat.emissiveIntensity = L.base + n * 2.2; }
    this.glow.intensity = n * TUNING.clock.playerGlow * 12;
    if (this.moon){ const ma = az + Math.PI, me = 48 * Math.PI / 180; this.dir.set(Math.sin(ma) * Math.cos(me), Math.sin(me), -Math.cos(ma) * Math.cos(me)); }
    else this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.dial(); g.hud?.buff(); }
  // keep the star dome on the camera, the moon opposite the sun, and the soft glow on the player (called every frame)
  follow(cam, p){ this.sea.update(this.on ? this.night : 0); if (!this.on) return; const az = this.sample().az * Math.PI / 180 + Math.PI;
    this.sky.follow(cam, SEA, az); this.glow.position.set(p.x, p.y + TUNING.clock.glowHigh, p.z);   /* high above the player, so the head and the ground round them get the same soft light (just above the head it lit only the top of the head, owner 2026-12-05) */ }
  reset(){ const g = this.g; this.moon = false; if (this.nt){ this.nt = false; if (g.music && g.music.night) g.music.night(false); } if (g.hemi){ g.hemi.color.set('#fff1dc'); g.hemi.groundColor.set('#7fcf9a'); } if (g.water) g.water.material.color.set('#0fb0dd'); this.night = 0; if (this.sky) this.sky.hide(); if (this.glow) this.glow.intensity = 0; (this.lamps || []).forEach(L => L.l.intensity = 0); g.scene.fog.near = 36; g.scene.fog.far = 70; g.scene.background.set('#7ed2f8'); g.scene.fog.color.set('#7ed2f8'); g.sun.color.set('#ffe2b8'); g.sun.intensity = 3.4; if (g.hemi) g.hemi.intensity = 1.3; this.dir.set(-14, 22, 10).normalize(); }
  dial(){ if (!this.el) return; const h = this.h, h0 = PHASES[0][0], hn = PHASES[PHASES.length - 1][0];
    // token angle (deg, 180 = left, 90 = top, 0 = right, -90 = bottom): the sun from morning (h0) to night (hn) over the top, the moon from night back to morning under it
    const a = h >= h0 && h < hn ? 180 - 180 * (h - h0) / (hn - h0) : -180 * (((h - hn) + 24) % 24) / (24 - hn + h0);
    this.el.style.setProperty('--a', a.toFixed(1) + 'deg');
    let k = PHASES[PHASES.length - 1][1]; for (const [hh, key] of PHASES) if (h >= hh) k = key; if (h < h0) k = 'clk_night';
    if (k !== this.phase){ this.phase = k; const t = i18n.t(k), st = CLOCK_ART[k], q = s => this.el.querySelector(s);
      this.el.className = 'hud ' + st; q('.disc').src = `img/ui/clock/${st}.png`; q('.tok').src = `img/ui/clock/${st === 'night' ? 'moon-blue' : 'sun'}.png`; q('.tok').classList.toggle('moon', st === 'night');   /* owner 2026-12-17: a smaller, water-blue moon */ this.el.setAttribute('aria-label', t); } }
}
