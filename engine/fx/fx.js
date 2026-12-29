// Effects: pooled clay particles (dust, chips, sparkles, hit stars), floating "+1" labels, camera shake,
// and tiny synthesized sounds (no audio files; WebAudio makes them on the fly).
import * as THREE from 'three';
import { clay } from './materials.js';
import { store } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { REEL, BITE, playLine } from './voices.js';
import { mobVoice, hasVoice, MOB_SAMPLES } from './mob-voices.js';
import * as WS from './water-sounds.js';
import { keepAwake, needsWake } from './audio-wake.js';

export class Particles {
  constructor(scene){ this.scene = scene; this.live = []; this.pool = []; this.geo = new THREE.SphereGeometry(.1, 8, 6); this.star = new THREE.OctahedronGeometry(.09, 0); }
  burst(pos, { color = '#fff3df', n = 8, speed = 3, up = 2.5, size = 1, life = .55, shape = 'ball', gravity = 9 } = {}){
    for (let i = 0; i < n; i++){
      const m = this.pool.pop() || new THREE.Mesh(this.geo, clay(color)); m.geometry = shape === 'star' ? this.star : this.geo; m.material = clay(color, shape === 'star' ? { emissive: color, emissiveIntensity: .5 } : {});
      m.position.copy(pos); const a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6);
      m.userData = { vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, t: life * (.7 + Math.random() * .6), life, size: size * (.7 + Math.random() * .6), g: gravity };
      m.castShadow = false; this.scene.add(m); this.live.push(m);
    }
  }
  // a tool hitting a block: small cube chips in two or three shades fly off the face, plus a soft dust puff that grows and fades
  chips(pos, n, color, kind){ const c = new THREE.Color(color), sh = [c.clone().offsetHSL(0, 0, .08), c, c.clone().offsetHSL(0, -.05, -.12)];
    if (!this.cube) this.cube = new THREE.BoxGeometry(.11, .11, .11);
    for (let i = 0; i < 7; i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, clay(color)); m.geometry = this.cube; m.material = clay('#' + sh[i % 3].getHexString(), { roughness: .8 });
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - .5) * .3, (Math.random() - .5) * .2, (Math.random() - .5) * .3)); const a = Math.random() * 6.283, s = 1.2 + Math.random() * 1.6;
      m.userData = { vx: Math.cos(a) * s + n.x * 1.6, vy: 2.2 + Math.random() * 2.4 + n.y * 1.2, vz: Math.sin(a) * s + n.z * 1.6, t: .55 + Math.random() * .3, life: .8, size: .45 + Math.random() * .55, g: 14, spin: (Math.random() - .5) * 14 };
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.castShadow = false; this.scene.add(m); this.live.push(m); }
    for (let i = 0; i < 3; i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, clay(color)); m.geometry = this.geo; m.material = new THREE.MeshStandardMaterial({ color: sh[0].clone().lerp(new THREE.Color('#ffffff'), .45), roughness: 1, transparent: true, opacity: .55, depthWrite: false });
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - .5) * .25, .05, (Math.random() - .5) * .25)); m.userData = { vx: (Math.random() - .5) * .6 + n.x * .5, vy: .5 + Math.random() * .4, vz: (Math.random() - .5) * .6 + n.z * .5, t: .5, life: .5, size: 1.8 + Math.random(), g: 0, puff: true };
      this.scene.add(m); this.live.push(m); } }
  // a night skeleton turning to dust (owner 2026-12-17: "ตอนตายไป อาจจะมีควันๆ ผงๆขึ้นด้วย"): soft pale smoke balls that rise, swell and fade,
  // plus fine bone-dust cubes that drift up and fall back. k scales it (the big one is bigger). Numbers in TUNING.night (smoke*).
  boneSmoke(pos, k = 1){ const T = TUNING.night, base = new THREE.Color(T.smokeColor || '#E6DDCB');
    if (!this.cube) this.cube = new THREE.BoxGeometry(.11, .11, .11);
    for (let i = 0; i < Math.round((T.smokePuffs ?? 8) * k); i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, clay('#fff')); m.geometry = this.geo;
      m.material = new THREE.MeshStandardMaterial({ color: base.clone().offsetHSL(0, 0, (Math.random() - .5) * .08), roughness: 1, transparent: true, opacity: .6, depthWrite: false });
      const a = Math.random() * 6.283, r = Math.random() * .45 * k; m.position.set(pos.x + Math.cos(a) * r, pos.y + .15 + Math.random() * .5 * k, pos.z + Math.sin(a) * r);
      const life = (T.smokeLife ?? 1.3) * (.8 + Math.random() * .4);
      m.userData = { vx: Math.cos(a) * .35, vy: (T.smokeRise ?? 1.1) * (.7 + Math.random() * .6), vz: Math.sin(a) * .35, t: life, life, size: (2.2 + Math.random() * 1.4) * k, g: 0, puff: true, op: .6 };
      m.castShadow = false; this.scene.add(m); this.live.push(m); }
    for (let i = 0; i < Math.round(12 * k); i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, clay('#fff')); m.geometry = this.cube; m.material = clay(i % 2 ? '#F2E6CF' : '#D9C6A2', { roughness: .8 });
      m.position.set(pos.x + (Math.random() - .5) * .5 * k, pos.y + .2 + Math.random() * .6 * k, pos.z + (Math.random() - .5) * .5 * k); const a = Math.random() * 6.283, s = .6 + Math.random() * 1.2;
      m.userData = { vx: Math.cos(a) * s, vy: 1.6 + Math.random() * 2, vz: Math.sin(a) * s, t: .7 + Math.random() * .4, life: 1, size: .35 + Math.random() * .4, g: 6, spin: (Math.random() - .5) * 10 };
      m.castShadow = false; this.scene.add(m); this.live.push(m); } }
  // running dust (owner 2026-12-05, option B): small cubes in the ground's colour pop out behind the feet, drift back and up a little, then shrink away
  runDust(pos, dx, dz, color, o){ if (!this.dustGeo) this.dustGeo = new THREE.BoxGeometry(.1, .1, .1); this.dustMat = this.dustMat || {};
    const c = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), o.light), key = c.getHexString() + o.opacity;
    const mat = this.dustMat[key] || (this.dustMat[key] = new THREE.MeshStandardMaterial({ color: c, roughness: 1, transparent: true, opacity: o.opacity, depthWrite: false }));
    for (let i = 0; i < o.n; i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, mat); m.geometry = this.dustGeo; m.material = mat;
      m.position.set(pos.x - dx * .2 + (Math.random() - .5) * o.spread, pos.y + .04, pos.z - dz * .2 + (Math.random() - .5) * o.spread);
      const s = o.back * (.6 + Math.random() * .6); m.userData = { vx: -dx * s + (Math.random() - .5) * .5, vy: o.up * (.5 + Math.random() * .7), vz: -dz * s + (Math.random() - .5) * .5, t: o.life * (.8 + Math.random() * .4), life: o.life, size: o.size * (.7 + Math.random() * .6), g: 0, spin: (Math.random() - .5) * 8 };
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.castShadow = false; this.scene.add(m); this.live.push(m); } }
  // a block breaking: big clay chunks in the block's shades tumble out and bounce once on the ground (mining juice step 4)
  bigChunks(pos, color, n = 7, size = 1){ const c = new THREE.Color(color), hsl = c.getHSL({}), dark = c.clone().setHSL(hsl.h, hsl.s * .96, Math.max(.3, hsl.l - .1)), sh = [c.clone().offsetHSL(0, 0, .1), c, dark];   // the dark shade never goes below 30% lightness (dark wood came out black, 2026-12-03)
    if (!this.chunk) this.chunk = new THREE.BoxGeometry(.2, .2, .2);
    for (let i = 0; i < n; i++){ const m = this.pool.pop() || new THREE.Mesh(this.geo, clay(color)); m.geometry = this.chunk; m.material = clay('#' + sh[i % 3].getHexString(), { roughness: .8 });
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - .5) * .5, (Math.random() - .3) * .5, (Math.random() - .5) * .5)); const a = i / n * 6.283 + Math.random() * .6, s = 1.6 + Math.random() * 1.8;
      m.userData = { vx: Math.cos(a) * s, vy: 3.2 + Math.random() * 2.6, vz: Math.sin(a) * s, t: .75 + Math.random() * .35, life: 1, size: size * (.75 + Math.random() * .6), g: 16, spin: (Math.random() - .5) * 12, floor: pos.y - .5, bounce: 1 };
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.castShadow = false; this.scene.add(m); this.live.push(m); } }
  woodChunks(pos, n, size, life){
    const start = this.live.length;
    this.bigChunks(pos, '#B57A4E', n, size);
    for (const chunk of this.live.slice(start)){
      chunk.userData.t = chunk.userData.life = life;
      chunk.userData.woodFade = true;
      chunk.material.transparent = true;
      chunk.material.depthWrite = false;
    }
  }
  // a soft flat ring that rushes out along the ground and fades (mining juice step 5: the break "boom")
  ring(pos, color = '#fff6dc', size = 1.4){ if (!this.ringGeo){ this.ringGeo = new THREE.RingGeometry(.42, .5, 40); this.ringGeo.rotateX(-Math.PI / 2); }
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); m.position.y -= .45; m.userData = { vx: 0, vy: 0, vz: 0, t: .38, life: .38, size, g: 0, ring: true }; this.scene.add(m); this.live.push(m); }
  update(dt){
    for (let i = this.live.length - 1; i >= 0; i--){ const m = this.live[i], u = m.userData; u.t -= dt; u.vy -= u.g * dt;
      if (u.bounce && u.vy < 0 && m.position.y + u.vy * dt < u.floor){ u.vy = -u.vy * .35; u.vx *= .5; u.vz *= .5; u.bounce = 0; }
      if (u.woodFade) m.material.opacity = Math.max(0, u.t / u.life);
      if (u.ring){ const k = 1 - u.t / u.life; m.scale.setScalar(.3 + u.size * (1 - (1 - k) * (1 - k)) * 2); m.material.opacity = .85 * Math.max(0, 1 - k); if (u.t <= 0){ this.scene.remove(m); m.material.dispose(); this.live.splice(i, 1); } continue; }
      m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt; m.rotation.y += dt * 6; if (u.spin){ m.rotation.x += dt * u.spin; } m.scale.setScalar(Math.max(.01, u.puff ? u.size * (1.4 - u.t / u.life * .6) : u.size * Math.min(1, u.t / u.life * 2))); if (u.puff) m.material.opacity = (u.op ?? .55) * Math.max(0, u.t / u.life);
      if (u.t <= 0){ this.scene.remove(m); this.live.splice(i, 1); this.pool.push(m); } }
  }
}

export class Floaters {      // "+1" style labels that rise and fade over a 3D point
  constructor(camera){ this.cam = camera; this.items = []; this.root = document.createElement('div'); this.root.className = 'floaters'; document.body.appendChild(this.root); }
  // size: 1 = normal, bigger amounts read bigger; labels born close together fan out sideways so numbers never sit on each other
  add(pos, text, cls = '', size = 1){ const e = document.createElement('div'); e.className = 'floater ' + cls; e.textContent = text; this.root.appendChild(e);
    const near = this.items.filter(f => f.t < .45 && f.p.distanceToSquared(pos) < 1.2).length, ox = near ? (near % 2 ? 1 : -1) * Math.ceil(near / 2) * 34 : 0;
    this.items.push({ e, p: pos.clone(), t: 0, s: size, ox, oy: -near * 6 }); }
  update(dt){
    const v = new THREE.Vector3();
    for (let i = this.items.length - 1; i >= 0; i--){ const f = this.items[i]; f.t += dt; f.p.y += dt * .9; v.copy(f.p).project(this.cam);
      f.e.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px) translate(-50%,-50%) translate(${f.ox}px,${f.oy}px) scale(${f.s * (f.t < .1 ? .4 + f.t * 10 : Math.max(1, 1.4 - (f.t - .1) * 2.5))})`; f.e.style.opacity = Math.max(0, 1 - Math.max(0, f.t - .55) * 2);
      if (f.t > 1.1){ f.e.remove(); this.items.splice(i, 1); } }
  }
}

/* monster hits (owner 2026-12-05): each kind sounds like what it is made of. Kind -> sound key played through Sound.play; unknown kinds get the soft thud */
export const HIT_BY_KIND = { bonelet: 'hit-bone', nightbone: 'hit-bone', boss: 'hit-bone', jelly: 'hit-squish', frost: 'hit-ice', beetle: 'hit-shell', spiky: 'hit-leaf', moss: 'hit-moss', coalbat: 'hit-moss', dummy: 'hit-leaf' };

export class Sound {
  // Scripted cues use a specific recorded take, without random pitch or rotation.
  take(name, index = 0){
    const buffer = this.sfx?.[name]?.[index];
    if (!this.on || !this.ctx || !buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    source.start();
  }
  constructor(){ this.on = store.get('fc-sound', true); this.ctx = null; keepAwake(() => this.ctx, () => this.ensure()); }   /* every touch, key and return to the page wakes the effects again (owner 2026-12-18: after a lock screen or app switch only the music came back) */
  ensure(){ if (!this.ctx){ try{ this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = TUNING.audio.sfxBoost * this.volume(); const lim = this.ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .12; this.master.connect(lim); lim.connect(this.ctx.destination); this.limiter = lim; this.loadSfx(); }catch(e){} } if (needsWake(this.ctx)) this.ctx.resume().catch(() => {}); }
  // recorded sound effects (Kenney Impact Sounds, CC0; audio/sfx/LICENSE-kenney-impact-sounds-CC0.txt), 5 takes each so repeats never sound identical
  loadSfx(){ if (this.sfxLoading || !this.ctx) return this.sfxLoading; const base = new URL('../../audio/sfx/', import.meta.url), names = ['dig-stone', 'dig-wood', 'dig-soft', 'dig-leaves', 'break-wood', 'break-soft', 'rare', 'pickup-stone', 'pickup-wood', 'pickup-metal', 'pickup-cloth', 'step-grass', 'step-wood', 'step-stone', 'step-sand', 'place', 'land'];
    /* made to order with ElevenLabs sound effects (owner's plan, 2026-12-04), 3 takes each; see audio/CREDITS.md */
    const made = ['swing', 'hit-soft', 'hit-bone', 'mob-hurt', 'mob-die', 'hurt', 'till', 'water', 'plant', 'harvest', 'jump', 'eat', 'ting', 'slam', 'levelup', 'ui-pop', 'spin', 'jelly-pop', 'crit-pop', 'boss-crit', 'boss-stomp', 'boss-wind', 'player-hurt'];
    this.sfx = {}; this.sfxLast = {};
    this.mobSmp = {}; MOB_SAMPLES.forEach(n => fetch(new URL(`mob/${n}.wav`, base)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no))).then(buf => { this.mobSmp[n] = buf; }).catch(() => {}));   /* critter voices (mob-voices.js) */
    return this.sfxLoading = Promise.all([...names.map(n => [n, n === 'pickup-cloth' ? 4 : 5]), ...made.map(n => [n, 3]), ['boss-hit', 5], ['sword-swing', 4], ['sword-heavy', 3], ['sword-crit', 3], ['slice', 2], ['steel', 3], ['chop', 2], ['clang', 5], ['knock', 3], ['thud', 5], ['splash', 5], ['splash-big', 5], ['slosh', 5], ['plop', 3]].flatMap(([n, k]) => Array.from({ length: k }, (_, i) => i).map(i => fetch(new URL(`${n}-${i}.wav`, base)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no))).then(buf => { (this.sfx[n] = this.sfx[n] || [])[i] = buf; }).catch(() => {})))); }
  has(n){ return !!(this.sfx && this.sfx[n] && this.sfx[n].filter(Boolean).length); }
  sample(n, { rate = 1, vol = 1, delay = 0, duration } = {}){ if (!this.on || !this.ctx || !this.has(n)) return false; const takes = this.sfx[n].map((b, i) => b && i).filter(i => i !== false && i !== this.sfxLast[n]);
    const i = takes[Math.random() * takes.length | 0] ?? 0; this.sfxLast[n] = i; const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.sfx[n][i]; src.playbackRate.value = rate; g.gain.value = vol; src.connect(g); g.connect(this.master); src.start(c.currentTime + delay); if (duration) src.stop(c.currentTime + delay + duration); return true; }
  /* one recorded take with a little random pitch (about 6% either way) so repeats never sound the same; false when the sound is not loaded, so the caller can fall back */
  one(n, vol = 1, rate = 1, delay = 0){ return this.sample(n, { rate: rate * (1 + (Math.random() - .5) * .12), vol, delay }); }
  /* charge swing: a bright ting at each level reached, three semitones higher each time */
  charge(lv = 1){ const p = Math.pow(2, (lv - 1) * 3 / 12); if (this.sample('ting', { rate: p, vol: .8 })) return; this.tone(500 * p, 900 * p, .1, 'sine', .2); }
  // picking something up sounds like what it is made of (owner 2026-12-03); step = semitones up, so a run of pickups climbs like coins
  pickupKind(id, it = {}){ const m = it.mat || id;
    if (m === 'diamond') return 'gem'; if (/iron|copper|silver|gold/.test(m) || it.farm === 'water') return 'metal';
    if (/stone|brick/.test(m)) return 'stone'; if (/wood|log|planks|bed/.test(m) || it.tool || it.melee || it.farm === 'till') return 'wood';
    if (id === 'leaves') return 'leaves'; if (id === 'apple' || id === 'carrot') return 'food'; if (id === 'gel') return 'gel'; if (id === 'rope' || /^plan_/.test(id)) return 'cloth';
    return 'soft'; }   // soil, grass, sand, seeds
  pickup(id, it, step = 0){ if (!this.on || !this.ctx) return; const p = Math.pow(2, step / 12), k = this.pickupKind(id, it);
    const S = { stone: ['pickup-stone', 1.25, .8], wood: ['pickup-wood', 1.1, .85], metal: ['pickup-metal', 1.15, .55], gem: ['rare', 1.35, .5], leaves: ['dig-leaves', 1.15, .7],
      food: ['dig-soft', 1.45, .9], gel: ['break-soft', 1.9, .55], cloth: ['pickup-cloth', 1.1, .6], soft: ['dig-soft', 1.2, .75] }[k];
    if (this.sample(S[0], { rate: S[1] * p, vol: S[2] })) return;
    this.tone(660 * p, 990 * p, .07, 'sine', .3); this.tone(990 * p, 1320 * p, .08, 'sine', .25, .06); }   // fallback: the old chime
  /* a weapon lands on a critter or the boss: the kind's own hit sound, a little higher on a critical, with the crit sting + thump on top. Returns the key it played. Numbers: TUNING.hitSfx */
  /* sword contact (owner 2026-12-09: 'ฟันโช๊ะๆ'): a real blade cut on the hit, plus a steel shimmer for metal swords or a wooden chop for wood/stone/bone ones.
     Kenney RPG Audio knifeSlice/drawKnife/chop (CC0), trimmed so the peak lands at the start. Pitch rises with the sword's material. */
  swordCut(mat, on){ const T = TUNING.swordFx, P = { wood: .86, stone: .82, bone: .9, iron: 1, copper: .97, silver: 1.08, gold: 1.04, diamond: 1.16 }[mat] || 1, metal = /iron|copper|silver|gold|diamond/.test(mat);
    /* on a monster (owner picks 2026-12-18, Pixabay): a hit = 'Violent Sword Slice 2', a critical = 'Violent Sword Slice'; blocks keep the light slice below */
    if (on && this.one(on === 'crit' ? 'sword-crit' : 'sword-heavy', on === 'crit' ? T.critCutVol : T.mobCutVol, 1 + (P - 1) * .5)){ if (metal) this.one('steel', T.steelVol * .6, P * 1.05); return; }
    if (!this.one('slice', T.sliceVol, P)) this.noise(.07, 3200, .35 * T.sliceVol);
    if (metal){ if (!this.one('steel', T.steelVol, P * 1.05)) this.tone(1500 * P, 1450 * P, .12, 'sine', .25 * T.steelVol); }
    else if (!this.one('chop', T.chopVol, P * 1.1)) this.noise(.05, 900, .3 * T.chopVol); }
  /* a dig that can't break what it hits (bedrock, paths, decks, locked ground): the tool bounces off with a clear clang, metal tools ring higher (owner 2026-12-09) */
  blocked(id, tier){ const T = TUNING.blockedSfx, metal = /iron|copper|silver|gold|diamond/.test(tier || ''), m = this.matOf(id || 'stone');
    if (metal){ if (!this.one('clang', T.clangVol, { iron: 1, copper: .95, silver: 1.12, gold: 1.06, diamond: 1.2 }[tier] || 1)) this.tone(900, 700, .12, 'triangle', .3 * T.clangVol); }
    else if (!this.one('thud', T.thudVol ?? .8, tier === 'stone' ? 1.1 : 1)) this.tone(220, 140, .08, 'sine', .3 * T.clangVol);   /* hands, wood and stone tools: a soft dull thud (owner 2026-12-16: the wooden 'ก้อก' knock was too harsh) */
    if (metal) this.one(m === 'wood' ? 'dig-wood' : m === 'soft' || m === 'leaves' ? 'dig-soft' : 'dig-stone', T.blockVol, .8); }
  hitKey(kind = ''){ return HIT_BY_KIND[kind] || (/skel|bone/.test(kind) ? 'hit-bone' : 'hit'); }
  mobHit(kind, crit = false, blade = false){ const T = TUNING.hitSfx, key = this.hitKey(kind); this.play(key, { rate: (kind === 'boss' ? T.bossPitch : 1) * (crit ? T.critPitch : 1), blade }); if (crit) this.play('crit', { blade }); return key; }   /* blade: a sword hit, which already has its own cut (swordCut), so the made-here low tones are left out (owner 2026-12-15: the 'กร้อก' on sword hits) */
  /* a critter's own voice (owner pick 2026-12-16, engine/fx/mob-voices.js): slot = move | attack | ouch | die, dist = cells from the player.
     Full loudness within 2 cells, fading to silence at TUNING.mobSfx.range. Returns false when the kind has no voice, so the caller plays the shared sound. */
  mobCry(kind, slot, dist = 0){ if (!hasVoice(kind)) return false; if (!this.on || !this.ctx) return true; const T = TUNING.mobSfx, now = performance.now();
    const range = slot === 'moan' || slot === 'crumble' ? TUNING.night.moanRange : T.range, near = Math.max(0, Math.min(1, 1 - Math.max(0, dist - 2) / Math.max(.1, range - 2)));   /* a skeleton's moan carries further (night hunters) */ if (near <= 0) return true;
    if (slot === 'move'){ if (now < (this.mobMoveAt || 0)) return true; this.mobMoveAt = now + T.moveGapMs; }
    if (this.dungeon && (slot === 'ouch' || slot === 'die')){ const last = (this.dungeonMobAt ??= {}), key = slot === 'die' ? 'mob-die' : 'mob-hurt'; if (now < (last[key] ?? 0)) return true; last[key] = now + TUNING.dungeonFx.mobSoundGapMs; }
    mobVoice(this.ctx, this.master, this.mobSmp, kind, slot, (T[slot] ?? 1) * near); return true; }
  /* door, gate and building sounds (night hunters Part 2): open / shut / knock / latch / place at world point pos; one knock a second at most (the nearest skeleton's) */
  piece(slot, pos){ const P = this.game?.player?.body, d = pos && P ? Math.hypot(pos.x - P.x, pos.z - P.z) : 0, now = performance.now();
    if (slot === 'knock'){ if (now < (this.knockAt || 0)) return; this.knockAt = now + 1000; }
    this.mobCry('piece', slot, d); }
  set(on){ this.on = on; store.set('fc-sound', on); if (!on) this.npcStop(); }
  volume(){ return store.get('fc-sfx-vol', TUNING.audio.sfxVol); }   /* Settings slider, 0-1; also scales the sounds of the place (ambience.js) */
  setVolume(v){ store.set('fc-sfx-vol', v); if (this.master) this.master.gain.value = TUNING.audio.sfxBoost * v; }
  tone(f0, f1, dur, type = 'sine', vol = .5, delay = 0){
    if (!this.on || !this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + .02);
  }
  /* Fishy Cat's meow (owner fix7, 2026-12-10), made in code: a soft "mi-aow". A sawtooth voice whose pitch rises then falls, through two
     band-pass formants that slide from "i" (bright) to "a" to "ow" (dark), a little vibrato and a low-pass so it is cute, not shrill.
     Three random variants (pitch and length); short = the tiny meow with a talk line. vol is already scaled by distance; the master gain = the sound slider */
  meow(vol = .5, short = false){
    if (!this.on || !this.ctx || vol <= .001) return; const c = this.ctx, t = c.currentTime + .01, V = [[1, .42], [1.14, .36], [.9, .48]][Math.random() * 3 | 0];
    const f0 = 470 * V[0] * (1 + (Math.random() - .5) * .06), dur = short ? .2 + Math.random() * .05 : V[1], o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * .82, t); o.frequency.linearRampToValueAtTime(f0 * 1.22, t + dur * .32); o.frequency.linearRampToValueAtTime(f0 * .78, t + dur);
    lfo.frequency.value = 6.5; lg.gain.value = f0 * .018; lfo.connect(lg); lg.connect(o.frequency);
    const lp = c.createBiquadFilter(), env = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = .5;
    [[[620, 950, 560], 4, 2.6], [[2300, 1350, 950], 6, 1.6]].forEach(([fs, q, gain]) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = q;
      b.frequency.setValueAtTime(fs[0], t); b.frequency.linearRampToValueAtTime(fs[1], t + dur * .45); b.frequency.linearRampToValueAtTime(fs[2], t + dur); g.gain.value = gain; o.connect(b); b.connect(g); g.connect(lp); });
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + .035); env.gain.setValueAtTime(vol, t + dur * .6); env.gain.exponentialRampToValueAtTime(.001, t + dur);
    lp.connect(env); env.connect(this.master); o.start(t); lfo.start(t); o.stop(t + dur + .05); lfo.stop(t + dur + .05); return true;
  }
  /* fishing reel, bite alert and islander voice blips (owner 2026-12-16), code-made in voices.js; TUNING picks the option (A/B/C), opt overrides it (the listening page sounds.html) */
  reel(dur = .5, speed = 1, opt){ if (!this.on || !this.ctx) return 0; const F = TUNING.fishing; return (REEL[opt || F.reelSound] || REEL.A)(this.ctx, this.master, this.ctx.currentTime + .01, F.reelVolume, { dur, speed, rate: F.reelClickRate }); }
  bite(opt){ if (!this.on || !this.ctx) return false; const F = TUNING.fishing; (BITE[opt || F.biteSound] || BITE.A)(this.ctx, this.master, this.ctx.currentTime + .01, F.biteVolume); return true; }
  /* one talk line's blips (id = the islander: beaver, sing, otter, buffy); recorded = a voice clip speaks this line, so only the first recordedMax blips play. Stops the line before */
  npcLine(id, text, { opt, charMs = 24, recorded = false } = {}){ this.npcStop(); if (!this.on || !this.ctx) return 0; const V = TUNING.npcVoice;
    this.voiceLine = playLine(this.ctx, this.master, id, opt || V[id], text, { vol: V.volume, charMs, every: V.everyLetters, max: recorded ? V.recordedMax : V.maxPerLine }); return this.voiceLine ? this.voiceLine.n : 0; }
  npcStop(){ if (this.voiceLine){ this.voiceLine.stop(); this.voiceLine = null; } }
  /* water (owner 2026-12-16). Recorded takes first (owner: "อยากได้เสียงลงน้ำจริง"; rubberduck's CC0 water pack, see audio/CREDITS.md):
     splash = jumping or falling in (a high fall gets the big splash), slosh = a step in the water, plop = a critter landing in it.
     The code-made versions in water-sounds.js stay as the fallback while the files load. Loudness: TUNING.wade */
  splash(size = 1, vol = 1){ if (!this.on || !this.ctx || vol <= .001) return; const v = TUNING.wade.splashVol * vol, big = size >= 1.4;
    if (this.one(big ? 'splash-big' : 'splash', v * Math.min(1, .6 + size * .3), big ? .95 : 1.04)) return; WS.splash(this.ctx, this.master, this.ctx.currentTime + .005, size, v); }
  slosh(run = false, vol = 1){ if (!this.on || !this.ctx || vol <= .001) return; const v = TUNING.wade.stepVol * vol;
    if (this.one('slosh', v * (run ? 1 : .75), run ? 1.08 : .96)) return; WS.slosh(this.ctx, this.master, this.ctx.currentTime + .005, run, v); }
  plop(vol = 1){ if (!this.on || !this.ctx || vol <= .001) return; const v = TUNING.wade.plopVol * vol;
    if (this.one('plop', v, .9 + Math.random() * .3)) return; WS.plop(this.ctx, this.master, this.ctx.currentTime + .005, v); }
  noise(dur, freq = 900, vol = .4){
    if (!this.on || !this.ctx) return; const c = this.ctx, n = c.sampleRate * dur, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.master); s.start();
  }
  noiseAt(t, dur, freq, vol, dest){
    if (!this.on || !this.ctx) return; const c = this.ctx, n = c.sampleRate * dur, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; fl.type = 'highpass'; fl.frequency.value = freq; g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(dest || this.master); s.start(t);
  }
  step(kind, loud = 1){ if (!this.on || !this.ctx) return; const r = Math.random();
    if (kind === 'bedrock') kind = 'stone';
    if (this.one(kind === 'planks' || kind === 'log' ? 'step-wood' : /stone|brick|gold|_ore/.test(kind) ? 'step-stone' : kind === 'sand' ? 'step-sand' : 'step-grass', .7 * loud, loud > 1 ? 1.08 : 1)) return;   /* recorded footsteps; the generated ones below are the fallback */
    if (kind === 'planks' || kind === 'log'){ this.tone(150 + r * 30, 110, .07, 'triangle', .18); return this.noise(.04, 700, .06); }
    if (kind === 'stone' || kind === 'brick' || kind === 'gold'){ this.tone(420 + r * 60, 300, .03, 'square', .05); return this.noise(.035, 2200, .07); }
    if (kind === 'sand'){ return this.noise(.09, 1500 + r * 500, .07); }
    return this.noise(.06, 260 + r * 120, .14); }   // grass and soil: a soft low thump
  // digging (mining juice step 2): each strike sounds like the material, and climbs in pitch as the block gets closer to breaking
  // (k = 0..1 progress, rise = semitones at the last strike). Kinds: soft (soil, grass, sand), wood, stone (stone, brick, ores), leaves.
  matOf(id){ return /log|planks|bed/.test(id) ? 'wood' : /stone|brick|gold|_ore/.test(id) ? 'stone' : id === 'leaves' || id === 'fruit_leaves' ? 'leaves' : 'soft'; }
  dig(id, k = 0, rise = 4){ if (!this.on || !this.ctx) return; const p = Math.pow(2, k * rise / 12), m = this.matOf(id), r = 1 + (Math.random() - .5) * .06;
    if (this.sample('dig-' + m, { rate: p * r, vol: { stone: .75, wood: .85, leaves: .7, soft: 1 }[m] })) return;   // recorded take; the generated sound below is the fallback
    if (m === 'wood'){ this.tone(190 * p * r, 120 * p, .09, 'triangle', .32); return this.noise(.05, 900 * p, .18); }
    if (m === 'stone'){ this.tone(720 * p * r, 560 * p, .05, 'square', .07); this.tone(1100 * p * r, 900 * p, .08, 'triangle', .12); return this.noise(.06, 2600 * p, .2); }
    if (m === 'leaves') return this.noise(.1, 3200 * p * r, .18);
    this.tone(120 * p * r, 70, .1, 'sine', .35); return this.noise(.12, 420 * p * r, .32); }
  // the break: a bigger version of the material sound plus a happy little lift; rare blocks add a sparkle
  crumble(id, rare){ if (!this.on || !this.ctx) return; const m = this.matOf(id);
    if (this.has('break-soft')){   // recorded: a heavier, lower version of the material plus a thud; rare blocks add two glassy sparkles
      if (m === 'stone'){ this.sample('dig-stone', { rate: .8, vol: 1 }); this.sample('break-soft', { rate: .9, vol: .55 }); }
      else if (m === 'wood'){ this.sample('break-wood', { vol: 1 }); this.sample('dig-wood', { rate: .8, vol: .45, delay: .02 }); }
      else if (m === 'leaves'){ this.sample('dig-leaves', { rate: .85, vol: .8 }); this.sample('dig-leaves', { rate: .7, vol: .6, delay: .06 }); }
      else this.sample('break-soft', { vol: 1 });
      if (rare){ this.sample('rare', { rate: 1.3, vol: .4, delay: .05 }); this.sample('rare', { rate: 1.65, vol: .3, delay: .14 }); }
      return; }
    if (m === 'wood'){ this.tone(240, 90, .2, 'triangle', .35); this.noise(.16, 700, .3); }
    else if (m === 'stone'){ this.tone(300, 140, .18, 'square', .1); this.noise(.22, 1800, .35); this.noise(.12, 3800, .15); }
    else if (m === 'leaves'){ this.noise(.2, 3000, .25); }
    else { this.tone(160, 60, .18, 'sine', .4); this.noise(.2, 500, .35); }
    this.tone(520, 880, .1, 'sine', .16, .04);
    if (rare) [1320, 1660, 1980, 2640].forEach((f, i) => this.tone(f, f, .1, 'triangle', .16, .08 + i * .06)); }
  play(name, o = {}){
    if (!this.on || !this.ctx) return; const H = TUNING.hitSfx, r = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * H.pitchVar), at = (n, rate, vol, delay = 0) => this.sample(n, { rate: rate * r, vol, delay });   /* r: the hit pitch with a little random wobble so repeated hits never sound the same */
    if (this.dungeon && name === 'hurt' && this.one('hurt', TUNING.bossPunch.hurtTakeVol)) return;
    if (this.dungeon && (name === 'mob-hurt' || name === 'mob-die')){
      const now = performance.now();
      const last = (this.dungeonMobAt ??= {});
      if (now < (last[name] ?? 0)) return;
      last[name] = now + TUNING.dungeonFx.mobSoundGapMs;
    }
    if (o.cue){
      const { rate = 1, vol = 1, delay = 0 } = o;
      const sample = { slash: 'swing', pop: 'ui-pop', star: 'levelup', 'hit-shell': 'dig-wood', 'hit-leaf': 'dig-leaves' }[name] ?? name;
      if (this.sample(sample, { rate, vol, delay })) return;
      const notes = { pickup: [660, 1320], star: [880, 1760], place: [280, 160], slam: [135, 50],
        slash: [1300, 410], spin: [510, 220], pop: [480, 245], no: [200, 150],
        'hit-bone': [520, 300], 'hit-shell': [860, 480], 'hit-leaf': [310, 170] };
      const [start, end] = notes[name] ?? notes.pop;
      return this.tone(start * rate, end * rate, .11, 'triangle', .23 * vol, delay);
    }
    switch (name){   /* recorded takes first (short, with a little random pitch); the generated sound after each is the fallback while files load or if one is missing */
      case 'step':   if (this.one('step-stone', .7)) return; return this.noise(.05, 500 + Math.random() * 300, .12);
      case 'jump':   if (this.one('jump', .6)) return; return this.tone(320, 640, .16, 'triangle', .3);
      case 'land':   if (this.one('land', .8)) return; return this.noise(.08, 300, .25);
      case 'breakWood': return this.sample('break-wood');
      case 'place':  if (this.one('place', .8)) return; this.tone(220, 160, .08, 'square', .12); return this.noise(.06, 700, .25);
      case 'plant':  if (this.one('plant', 2)) return; return this.play('place');
      case 'dig':    if (this.one('till', 1.5)) return; return this.noise(.14, 380, .4);
      case 'harvest': if (this.one('harvest', 1.4)) return; return this.pickup('leaves');
      case 'punch':  if (this.one('swing', .6, 1.25)) return; return this.noise(.07, 1200, .25);
      case 'slash':  if (this.one('sword-swing', TUNING.swordFx.swingVol) || this.one('swing', .85)) return;   /* sword whoosh: Pixabay 'sword-sound' + 'sword slash' (owner picks 2026-12-18) */ return this.noise(.12, 2600, .25);
      case 'spin':   if (this.one('spin', 1)) return; return this.noise(.22, 1800, .3);
      /* monster hits by kind (HIT_BY_KIND); recorded takes first, generated layers where we have no recording */
      case 'hit':    if (at('hit-soft', 1, 1.8 * H.soft)) return; this.tone(180 * r, 90, .12, 'square', .2 * H.soft); return this.noise(.08, 900, .3 * H.soft);
      case 'hit-bone': if (at('hit-bone', 1, 1.6 * H.bone)) return; this.tone(520 * r, 300, .06, 'triangle', .25 * H.bone); return this.noise(.05, 1800, .25 * H.bone);
      case 'hit-squish':   /* jelly: a soft splat plus a made-here gooey "blorp" that bends down */
        if (!at('jelly-pop', 1, H.squish)) at('break-soft', 1.45, .9 * H.squish); if (o.blade) return;   /* jelly-pop: a juicy wet splat made here (owner 2026-12-16: the old one was dull) */ this.tone(380 * r, 110 * r, .14, 'sine', .35 * H.squish); return this.tone(240 * r, 90 * r, .1, 'sine', .22 * H.squish, .05);
      case 'hit-shell':    /* dot bug: a hard little shell clack over a soft thud */
        if (at('dig-wood', 1.5, .9 * H.shell)){ at('hit-soft', 1.2, .7 * H.shell); return; } this.tone(900 * r, 600, .04, 'square', .08 * H.shell); return this.noise(.05, 2400, .25 * H.shell);
      case 'hit-leaf':     /* thistle: a thud with a leafy rustle */
        if (at('hit-soft', 1.1, 1.4 * H.leaf)){ at('dig-leaves', 1.2, .7 * H.leaf); return; } this.tone(200 * r, 100, .1, 'sine', .3 * H.leaf); return this.noise(.12, 3200, .2 * H.leaf);
      case 'hit-moss':     /* moss: a lower, earthy thump */
        if (at('hit-soft', .85, 1.5 * H.moss)){ at('dig-soft', 1.1, .6 * H.moss); return; } this.tone(140 * r, 70, .12, 'sine', .35 * H.moss); return this.noise(.1, 420, .3 * H.moss);
      case 'hit-ice':      /* frost: a crisp crack plus a made-here glassy tink */
        at('dig-stone', 1.45, .8 * H.ice); this.tone(2600 * r, 2000 * r, .09, 'triangle', .12 * H.ice); return this.tone(3900 * r, 3300 * r, .06, 'sine', .06 * H.ice, .02);
      case 'crit': { const t = performance.now(); if (this.critT && t - this.critT < 120) return; this.critT = t; if (at('crit-pop', 1, H.critSting)) return;   /* crit-pop: one fat juicy pop made here replaces the ting + thump (owner 2026-12-16) */   /* critical hit, on top of the kind's hit: a bright rising sting and a low thump; once per swing even when a spin crits several */
        if (!at('ting', 1.6 * H.critPitch, .9 * H.critSting)) this.tone(1600 * r, 2400 * r, .1, 'triangle', .2 * H.critSting); this.tone(1400 * r, 2800 * r, .12, 'triangle', .14 * H.critSting, .03);
        if (!o.blade) this.tone(150, 42, .22, 'sine', .55 * H.critThump); at('land', .7, .7 * H.critThump); return; }
      case 'slam':   { const t = performance.now(); if (this.slamT && t - this.slamT < 120) return; this.slamT = t; if (this.one('slam', .9)) return; this.tone(110, 45, .25, 'sine', .5); return this.noise(.18, 300, .4); }   /* once per swing, even when a spin hits several at once */
      case 'mob-hurt': if (this.one('mob-hurt', .7, 1, .04)) return; return this.tone(900, 600, .1, 'triangle', .15, .04);
      case 'mob-die': if (this.one('mob-die', .9, 1, .04)) return; return this.tone(800, 300, .25, 'triangle', .18, .04);
      case 'pickup': this.tone(660, 990, .07, 'sine', .3); return this.tone(990, 1320, .08, 'sine', .25, .06);
      case 'eat':    if (this.one('eat', 1.3)) return; this.noise(.08, 1500, .2); this.noise(.08, 1300, .2); return this.tone(500, 700, .1, 'sine', .15, .3);
      case 'hurt':   if (this.one('hurt', 1.2)) return; return this.tone(420, 180, .22, 'sawtooth', .18);
      case 'star':   { const t = performance.now(); if (!(this.starT && t - this.starT < 1300) && this.sample('levelup', { vol: .8 })){ this.starT = t; return; }   /* the jingle plays at its own pitch, and never on top of itself: quick repeats (coins coming in) get the short chime */
        [880, 1110, 1320, 1760].forEach((f, i) => this.tone(f, f, .12, 'triangle', .22, i * .07)); return; }
      case 'no':     return this.tone(200, 150, .12, 'square', .12);
      /* Uncle Buffy's anvil (FORGE-SCREEN B): each tap rings a little higher; the third one rings out */
      case 'forge_clang_low': this.tone(110, 70, .14, 'sine', 0.25); this.noise(.08, 500, 0.20);  this.tone(392, 380, .22, 'triangle', .28); this.tone(784, 760, .14, 'sine', .12); return this.noise(.05, 2600, .22);
      case 'forge_clang_mid': this.tone(110, 70, .14, 'sine', 0.30); this.noise(.08, 500, 0.24);  this.tone(523, 505, .26, 'triangle', .3); this.tone(1046, 1010, .16, 'sine', .14); return this.noise(.05, 3000, .24);
      case 'forge_clang_ring': this.tone(110, 70, .14, 'sine', 0.38); this.noise(.08, 500, 0.30); this.tone(659, 640, .6, 'triangle', .32); this.tone(1318, 1290, .5, 'sine', .16); this.tone(1976, 1950, .35, 'sine', .06); return this.noise(.06, 3400, .26);
      case 'hearth':  this.noise(.35, 320, .3); return this.tone(110, 160, .3, 'sine', .2);
      case 'forge_miss': return this.tone(330, 247, .32, 'sine', .18);
      case 'tick':   return this.tone(900, 1050, .035, 'sine', .07);   /* the fishing aim ring steps one water cell */
      case 'pop':    if (this.one('ui-pop', 1)) return; return this.tone(500, 900, .1, 'sine', .2);
      case 'find':   /* a first find (crop harvest 2026-12-16): three short rising notes as the crop goes up overhead */
        [[523, 600], [659, 760], [784, 1050]].forEach(([a, z], i) => this.tone(a, z, .12, 'triangle', .22, i * .12)); return;
      /* the giant pull bar (crop harvest Task 3): an "oomph" on every press, a deep "pop" when it comes out, a rubber-band "boing" on a miss */
      case 'oomph':  if (at('hit-soft', .55, .9)) return; this.tone(150 * r, 70, .14, 'sine', .4); return this.noise(.08, 380, .2);
      case 'giantpop': if (!at('crit-pop', .7, 1)) this.tone(240, 90, .16, 'sine', .45); this.tone(130, 40, .3, 'sine', .55, .03); return this.noise(.22, 420, .35);
      case 'boing':  this.tone(170, 520, .09, 'sine', .32); this.tone(520, 210, .16, 'sine', .28, .09); return this.tone(300, 360, .1, 'triangle', .12, .22);
      case 'fill':   /* the can dipped in the sea/creek/pond (owner 2026-12-16): a splash, three rising glugs as it fills, a bright pop when full */
        this.noise(.12, 1600, .22); [[260, 420], [320, 520], [390, 640]].forEach(([a, z], i) => this.tone(a, z, .09, 'sine', .3, .1 + i * .14)); return this.tone(880, 1320, .07, 'triangle', .22, .55);
      case 'water':  if (this.one('water', .9)) return; for (let i = 0; i < 9; i++){ setTimeout(() => this.noise(.09, 2200 + Math.random() * 1800, .1), i * 80); this.tone(700 + Math.random() * 500, 1100 + Math.random() * 500, .05, 'sine', .07, i * .08 + .03); } return;   /* a trickle: soft hiss bursts with little drips */
    }
  }
}
