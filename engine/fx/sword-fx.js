// Sword swing trail + hit effect (owner pick 2026-12-09: "B brush crescent", mockup design/sound/sword-fx.html).
// Trail: one solid crescent behind the blade tip, thick at the blade and tapering to a point, in the sword's own colour
// with a thin pale outer rim. Hit: a bright cut line across the monster, a thin fast ring and thin spark streaks
// that point where they fly (no stars: owner 2026-12-09). Swing ring "ชิ้ง" and hit body layers are synthesized here.
// Numbers live in TUNING.swordFx (admin.html); colours per material below.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

// [body, edge, rim] per sword material: body = the trail colour, rim = pale outer edge / spark colour. No purple.
export const SWORD_FX_COLORS = {
  wood:    ['#AD693C', '#EAB47C', '#FAD497'],
  stone:   ['#7A6E5E', '#B8AA92', '#DDD2BC'],
  iron:    ['#4F6E8C', '#8FB3D6', '#D2E4F2'],
  copper:  ['#BF5C38', '#EF945D', '#FFBE88'],
  silver:  ['#A8B4BC', '#E8EEF0', '#FFFFFF'],
  gold:    ['#D29127', '#FFC94D', '#FFF1CF'],
  diamond: ['#218F8A', '#68DDD0', '#B8F5DE'],
  bone:    ['#998463', '#D8C4A1', '#FFF1CF'],
};
// swing ring per material: Hz, dB, ms (wood/stone/bone get a short knock instead of a ring)
const RING = { iron: [1350, -12, 85], copper: [1180, -11, 95], silver: [2100, -10, 115], gold: [1660, -9, 130], diamond: [2480, -8, 155] };
const KNOCK = { wood: [900, 650, .04, 'triangle', .16], stone: [1600, 1150, .03, 'square', .07], bone: [1150, 800, .04, 'triangle', .13] };

const tex = draw => { const cv = document.createElement('canvas'); draw(cv, cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
const LINE = tex((cv, x) => { cv.width = 256; cv.height = 32; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 16); x.quadraticCurveTo(128, 2, 256, 16); x.quadraticCurveTo(128, 30, 0, 16); x.fill(); });
const RINGT = tex((cv, x) => { cv.width = cv.height = 128; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke(); });

const trailMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, fog: false,
  uniforms: { body: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, gain: { value: 1.25 }, op: { value: .7 } },
  vertexShader: `attribute float life; attribute float v; attribute float along; varying float vl; varying float vv; varying float va;
    void main(){ vl = life; vv = v; va = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform vec3 body; uniform vec3 rim; uniform float gain; uniform float op; varying float vl; varying float vv; varying float va;
    void main(){ float p = va, v = vv, thick = pow(p, .7), inner = 1. - thick;   // p: 0 at the tail point, 1 at the blade
      float a = smoothstep(inner, inner + .55 * thick + .04, v) * (1. - smoothstep(.95, 1., v));
      a *= .6 + .4 * smoothstep(.7, 1., v);                                                  // brighter toward the outer edge
      a *= 1. - .18 * smoothstep(0., .03, abs(fract(v * 3.2 + p * .6) - .5) - .38);           // two faint brush streaks
      a *= smoothstep(0., .25, p) * (.2 + .8 * vl); a = min(1., a * gain) * op;   // fades softly toward the tail and as it ages, then the overall see-through (owner 2026-12-09: 'not too hard') if (a < .01) discard;
      vec3 c = mix(body, rim, smoothstep(.82, .98, v)); gl_FragColor = vec4(c * a, a); }` });

export class SwordFx {
  constructor(game){ this.g = game; this.hist = []; this.fx = []; this.time = 0; this.swingId = 0;
    this.trail = new THREE.Mesh(new THREE.BufferGeometry(), trailMat()); this.trail.frustumCulled = false; this.trail.renderOrder = 4; this.layer = new THREE.Scene(); this.layer.add(this.trail); }   /* own layer, drawn on top of the finished frame (render), so the soft look's outlines, tint and characters never cover or restyle it */
  colors(mat){ return SWORD_FX_COLORS[mat] || SWORD_FX_COLORS.wood; }
  // a sword swing starts: reset the trail and schedule the ring at the whoosh peak
  begin(mat){ const T = TUNING.swordFx, s = this.g.sound; this.hist.length = 0; this.mat = mat; const [body, edge, rim] = this.colors(mat);
    this.trail.material.uniforms.body.value.set(body).lerp(new THREE.Color(edge), .55); this.trail.material.uniforms.rim.value.set(rim); this.trail.material.uniforms.gain.value = T.trailGain; this.trail.material.uniforms.op.value = T.trailOpacity;
    const d = T.ringDelayMs / 1000, r = RING[mat], k = KNOCK[mat];
    if (r){ const v = T.ringVol * Math.pow(10, r[1] / 20) * 2.2; s.tone(r[0], r[0] * .985, r[2] / 1000, 'sine', v, d); s.tone(r[0] * 2.76, r[0] * 2.7, r[2] / 1600, 'sine', v * .35, d); }
    else if (k) s.tone(k[0], k[1], k[2], k[3], k[4] * T.ringVol, d); }
  // the sword reached the monster: freeze, cut line, ring, spark streaks, and the body layer of the hit sound
  hit(pos, mat, crit, kind){ const T = TUNING.swordFx, g = this.g, [body, edge, rim] = this.colors(mat || this.mat), S = T.size;
    if (!crit) g.hitStop(T.stopMs);
    const c = pos.clone(), rot = this.cutAngle();
    this.add(LINE, c, { color: edge, life: .11, s0: .38 * S, s1: 1.06 * S, asp: [1, .1], rot });
    this.add(LINE, c, { color: '#ffffff', op: .8, life: .08, s0: .31 * S, s1: .94 * S, asp: [1, .04], rot });
    this.add(RINGT, c, { color: rim, life: .1, s0: .12 * S, s1: (crit ? .85 : .62) * S, op: .55 });
    const n = crit ? T.sparksCrit : T.sparks;
    for (let i = 0; i < n; i++){ const a = Math.random() * Math.PI * 2;
      this.add(LINE, c, { color: i % 2 ? rim : edge, life: .12 + Math.random() * .06, s0: (.38 + Math.random() * .1) * S * .8, s1: .05, asp: [1, .08], face: true,
        v: new THREE.Vector3(Math.cos(a) * 4.5, 1 + Math.random() * 3, Math.sin(a) * 3.5) }); }
    const key = g.sound.hitKey(kind), soft = /squish|soft|moss|leaf/.test(key), L = T.bodyVol;   // body layer under the sampled hit
    if (soft) g.sound.tone(520, 250, .09, 'sine', .25 * L, .004); else g.sound.tone(330, 180, .07, 'triangle', .25 * L, .004); }
  // a crescent only reads when the blade sweeps sideways on screen; a stab (tip moving along the blade) or a cut straight at the camera folds into thin lines, so those draw no trail
  sweeps(prev, tip, fist){ const cam = this.g.camera, A = cam.aspect, p = prev.clone().project(cam), t = tip.clone().project(cam), f = fist.clone().project(cam);
    const mx = (t.x - p.x) * A, my = t.y - p.y, bx = (t.x - f.x) * A, by = t.y - f.y, ml = Math.hypot(mx, my), bl = Math.hypot(bx, by);
    return ml > 1e-4 && bl > 1e-4 && Math.abs((mx * bx + my * by) / (ml * bl)) < TUNING.swordFx.trailSweepCos; }
  // the cut line follows the blade's last on-screen movement
  cutAngle(){ const h = this.hist, cam = this.g.camera; if (h.length < 2) return -.42;
    const a = h[h.length - 2].tip.clone().project(cam), b = h[h.length - 1].tip.clone().project(cam), dx = (b.x - a.x) * cam.aspect, dy = b.y - a.y;
    return Math.hypot(dx, dy) < 1e-4 ? -.42 : Math.atan2(dy, dx); }
  add(map, pos, o){ const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: o.color, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
    sp.renderOrder = 5; sp.position.copy(pos); if (o.rot != null) sp.material.rotation = o.rot; this.layer.add(sp); this.fx.push({ sp, age: 0, v: new THREE.Vector3(), op: 1, ...o }); }
  render(R){ if (!this.trail.visible && !this.fx.length) return; const ac = R.autoClear; R.autoClear = false; R.clearDepth(); R.render(this.layer, this.g.camera); R.autoClear = ac; }
  update(dt){ const g = this.g, T = TUNING.swordFx; this.time += dt;
    // trail: sample the blade while a sword swing plays
    const a = g.player.action, id = g.holding(), live = a && a.tool === 'sword' && a.t < a.dur, life = T.trailMs / 1000;
    if (live){ if (a.id !== this.swingId){ this.swingId = a.id; this.hist.length = 0; }
      const G = a.t >= a.at - life * T.trailLead && a.t <= a.at + T.trailAfterMs / 1000 && g.anim.swingGeometry(id), last = this.hist[this.hist.length - 1];   /* only the stroke itself: from just before contact to just after, never the wind-up or the follow-through wobble */
      if (G && (!last || (last.tip.distanceTo(G.tip) > T.trailMinStep && this.sweeps(last.tip, G.tip, G.fist)))){ const tip = G.tip, inner = tip.clone().lerp(G.fist, .42), out = tip.clone().sub(G.fist).multiplyScalar(.06).add(tip); this.hist.push({ tip, inner, out, t: this.time }); } }
    while (this.hist.length && this.time - this.hist[0].t > life) this.hist.shift();
    const H = this.hist; this.trail.visible = H.length > 1;
    if (H.length > 1){ const pos = [], lif = [], vv = [], al = [], idx = [];
      H.forEach((h, i) => { const l = Math.max(0, 1 - (this.time - h.t) / life), p = i / (H.length - 1); pos.push(h.out.x, h.out.y, h.out.z, h.inner.x, h.inner.y, h.inner.z); lif.push(l, l); vv.push(1, 0); al.push(p, p);
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
      const gm = this.trail.geometry; gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setAttribute('life', new THREE.Float32BufferAttribute(lif, 1));
      gm.setAttribute('v', new THREE.Float32BufferAttribute(vv, 1)); gm.setAttribute('along', new THREE.Float32BufferAttribute(al, 1)); gm.setIndex(idx); }
    // hit sprites
    this.fx = this.fx.filter(f => { f.age += dt; const u = f.age / f.life; if (u >= 1){ this.layer.remove(f.sp); f.sp.material.dispose(); return false; }
      const s = THREE.MathUtils.lerp(f.s0, f.s1, Math.min(1, u * 2.6)), asp = f.asp || [1, 1]; f.sp.scale.set(s * asp[0], s * asp[1], 1);
      f.sp.position.addScaledVector(f.v, dt); f.v.y -= 9 * dt;
      if (f.face){ const p0 = f.sp.position.clone().project(g.camera), p1 = f.sp.position.clone().addScaledVector(f.v, .01).project(g.camera); f.sp.material.rotation = Math.atan2(p1.y - p0.y, (p1.x - p0.x) * g.camera.aspect); }
      f.sp.material.opacity = f.op * (u < .45 ? 1 : 1 - (u - .45) / .55); return true; }); }
}
