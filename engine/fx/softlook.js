/* "Soft painted" graphics mode (owner approved 2026-12-05; spec: familycraft-home/style-lab/SPEC-in-game.md, Phase 1).
   One switch in Settings: Classic draws exactly as before (game.js calls renderer.render itself, nothing here runs);
   Soft painted draws the frame in three steps:
     1. the world into a picture (characters only cast their shadows there), with toon-banded light and drifting cloud shadows
     2. the characters alone into a second picture, with the world drawn depth-only so trees in front still hide them
     3. one screen pass: painterly (Kuwahara) filter, pastel grade, paper grain, orange glow and vignette on the world,
        then the clean characters on top with a warm rim, so faces stay crisp
   Everything it touches (lights, materials, pixel ratio, shadow map) is put back when the style is switched to Classic.
   Numbers live in TUNING.soft (engine/data/tuning.js) and show in admin.html. */
import * as THREE from 'three';
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';

i18n.add({ th: { gfxL: 'กราฟิก', gfxStyle: 'สไตล์ภาพ', gfxClassic: 'ปกติ (เครื่องช้า)', gfxSoft: 'ละมุน', gfxQ: 'คุณภาพกราฟิก', gfxAuto: 'อัตโนมัติ', gfxLow: 'ประหยัด', gfxHigh: 'สวย' },
           en: { gfxL: 'Graphics', gfxStyle: 'Art style', gfxClassic: 'Classic (slow devices)', gfxSoft: 'Soft painted', gfxQ: 'Graphics quality', gfxAuto: 'Auto', gfxLow: 'Low', gfxHigh: 'High' } });

const STYLES = ['classic', 'soft'], QUALITIES = ['auto', 'low', 'high'];
const U = { uSoftToon: { value: 0 }, uSoftTime: { value: 0 }, uSoftCloud: { value: 0 }, uSoftK: { value: 1 }, uSoftMid: { value: .5 }, uSoftEnc: { value: 0 }, uSoftFog: { value: new THREE.Color() } };   /* shared by every patched material */

/* ---------- material patch: 3-step toon light + cloud shadows, added to the game's own MeshStandardMaterials ---------- */
/* every material: while the frame is drawn into the off-screen pictures (uSoftEnc 1) it writes display (sRGB) colour and fogs in display space,
   exactly as it does on screen in Classic, so see-through things (sea, haze) blend the same way; three.js alone would write linear colour there */
const ENC_GLSL = `
uniform float uSoftEnc; uniform vec3 uSoftFog;
vec3 softEnc( vec3 c ){ c = max( c, 0. ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1. / 2.4 ) ) - .055, step( vec3( .0031308 ), c ) ); }`;
const FOG_GLSL = `
#ifdef USE_FOG
if ( uSoftEnc > .5 ){ gl_FragColor.rgb = mix( gl_FragColor.rgb, uSoftFog, smoothstep( fogNear, fogFar, vFogDepth ) ); } else {
#include <fog_fragment>
}
#endif`;
const SOFT_GLSL = `
uniform float uSoftToon, uSoftTime, uSoftCloud, uSoftK, uSoftMid;
varying vec3 vSoftW;
float softRamp( float d, float lambert ){
  float t = uSoftToon, h = d * .5 + .5;
  float lo = 1. - .647 * t, mid = 1. - uSoftMid * t;
  float r = mix( lo, mid, smoothstep( .313, .353, h ) ); r = mix( r, 1., smoothstep( .78, .82, h ) );   /* full light only within about 53 degrees of the sun, so block sides stay a step darker than tops */
  return mix( lambert, r * uSoftK, clamp( t * 4., 0., 1. ) );
}
float softH( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float softN( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( softH( i ), softH( i + vec2( 1, 0 ) ), f.x ), mix( softH( i + vec2( 0, 1 ) ), softH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 softCloud( vec3 c, vec3 w ){
  vec2 p = w.xz * .07 + vec2( uSoftTime * .035, uSoftTime * .018 );
  float n = softN( p ) * .55 + softN( p * 2.1 + 3.7 ) * .3 + softN( p * 4.3 + 9.1 ) * .15;
  return c * mix( vec3( 1. ), vec3( .6, .64, .86 ), smoothstep( .44, .62, n ) * uSoftCloud );
}`;
/* only the soft (diffuse) light is banded; the shine keeps the real angle, or it would sparkle white along seams that face away from the sun */
const LIT_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const LIT_TO = 'reflectedLight.directDiffuse += softRamp( dot( geometryNormal, directLight.direction ), dotNL ) * directLight.color * BRDF_Lambert( material.diffuseColor );';
const PHYS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(LIT_FROM, LIT_TO);
const PATCH_OK = PHYS !== THREE.ShaderChunk.lights_physical_pars_fragment;
function inject(sh, lit){
  Object.assign(sh.uniforms, U);
  if (lit) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoftW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 softWP = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\nsoftWP = instanceMatrix * softWP;\n#endif\nvSoftW = ( modelMatrix * softWP ).xyz; }');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ENC_GLSL + (lit ? SOFT_GLSL : ''))
    .replace('#include <lights_physical_pars_fragment>', lit ? PHYS : '#include <lights_physical_pars_fragment>')
    .replace('#include <colorspace_fragment>', 'if ( uSoftEnc > .5 ){ ' + (lit ? 'gl_FragColor.rgb = softCloud( gl_FragColor.rgb, vSoftW ); ' : '') + 'gl_FragColor.rgb = softEnc( gl_FragColor.rgb ); } else {\n#include <colorspace_fragment>\n}')
    .replace('#include <fog_fragment>', FOG_GLSL);
}
function patch(m, list, lit){
  const own = { obc: Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null, key: Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null };
  const baseKey = m.customProgramCacheKey();
  m.onBeforeCompile = function(sh, r){ if (own.obc) own.obc.call(this, sh, r); inject(sh, lit); };
  m.customProgramCacheKey = () => (lit ? 'softlook1|' : 'softlook0|') + baseKey;
  m.needsUpdate = true; list.push({ m, own });
}
function unpatch({ m, own }){
  if (own.obc) m.onBeforeCompile = own.obc; else delete m.onBeforeCompile;
  if (own.key) m.customProgramCacheKey = own.key; else delete m.customProgramCacheKey;
  m.needsUpdate = true;
}

/* a colourless stand-in for a material: writeDepth false = ghost (casts a shadow only), true = depth only (hides what is behind it) */
function plain(cache, src, writeDepth){
  let p = cache.get(src); if (p) return p;
  const cut = src.alphaTest > 0 && src.map;
  p = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: writeDepth, side: src.side, map: cut ? src.map : null, alphaTest: cut ? src.alphaTest : 0 });
  p.shadowSide = src.shadowSide; cache.set(src, p); return p;
}

/* ---------- screen passes ---------- */
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
/* glow, step 1 (quarter size): keep only warm, bright things; 4 taps average the 4x4 screen pixels under each glow pixel.
   Owner 2026-12-16: the old one-pass 24-tap spiral left ~24 sharp copies of a lit pier on the dark night ground ("the glow looks blocky");
   now the bright mask is blurred smoothly in steps 2-3 instead. */
const GLOW_FRAG = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 res;
vec3 warm( vec2 uv ){ vec3 c = pow( texture2D( tA, uv ).rgb, vec3( 2.2 ) ); float l = dot( c, vec3( .3, .59, .11 ) ); return c * smoothstep( .42, .9, l ) * smoothstep( -.12, .1, c.r - c.b ); }   /* warm = sunlit things only: the wide blue sky and sea would otherwise turn grey under an orange glow */
void main(){ vec2 px = .25 / res; gl_FragColor = vec4( ( warm( vUv + vec2( -px.x, -px.y ) ) + warm( vUv + vec2( px.x, -px.y ) ) + warm( vUv + vec2( -px.x, px.y ) ) + warm( vUv + px ) ) * .25, 1. ); }`;
/* glow, steps 2-3: a soft gaussian blur, once across and once down (run twice for a wide halo) */
const BLUR_FRAG = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 res, dir;
void main(){ vec3 s = vec3( 0. ); float w = 0.;
  for ( int i = -7; i <= 7; i++ ){ float x = float( i ) * 2.; float k = exp( -x * x / 72. ); s += texture2D( tA, vUv + dir * x / res ).rgb * k; w += k; }
  gl_FragColor = vec4( s / w, 1. ); }`;
const POST_FRAG = `precision highp float; varying vec2 vUv;
uniform sampler2D tA, tG, tC; uniform vec2 res; uniform float rad, on, glow, cRim, cWarm, cSat;
vec3 sat( vec3 c, float s ){ float l = dot( c, vec3( .299, .587, .114 ) ); return mix( vec3( l ), c, s ); }
vec3 toL( vec3 c ){ return mix( c / 12.92, pow( ( c + .055 ) / 1.055, vec3( 2.4 ) ), step( vec3( .04045 ), c ) ); }
vec3 toS( vec3 c ){ c = max( c, 0. ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1. / 2.4 ) ) - .055, step( vec3( .0031308 ), c ) ); }
float hash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vnoise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 kuwahara( vec2 uv ){ vec2 px = 1. / res; vec3 m[4]; vec3 s[4]; for ( int k = 0; k < 4; k++ ){ m[k] = vec3( 0. ); s[k] = vec3( 0. ); }
  float n = 0.;
  for ( int j = 0; j <= 6; j++ ){ if ( float( j ) > rad ) break; for ( int i = 0; i <= 6; i++ ){ if ( float( i ) > rad ) break;
    vec3 a = texture2D( tA, uv + vec2( -float( i ), -float( j ) ) * px ).rgb; m[0] += a; s[0] += a * a;
    vec3 b = texture2D( tA, uv + vec2(  float( i ), -float( j ) ) * px ).rgb; m[1] += b; s[1] += b * b;
    vec3 c = texture2D( tA, uv + vec2( -float( i ),  float( j ) ) * px ).rgb; m[2] += c; s[2] += c * c;
    vec3 d = texture2D( tA, uv + vec2(  float( i ),  float( j ) ) * px ).rgb; m[3] += d; s[3] += d * d; n += 1.; } }
  float best = 1e9; vec3 col = vec3( 0. );
  for ( int k = 0; k < 4; k++ ){ vec3 mu = m[k] / n; vec3 v = abs( s[k] / n - mu * mu ); float sg = v.r + v.g + v.b; if ( sg < best ){ best = sg; col = mu; } }
  return col; }
void main(){
  vec3 orig = texture2D( tA, vUv ).rgb, c = orig;
  if ( on > .001 ) c = mix( orig, mix( kuwahara( vUv ), orig, .3 ), on );
  if ( glow > .001 ) c = toS( toL( c ) + texture2D( tG, vUv ).rgb * vec3( 1., .55, .22 ) * 1.1 * glow );
  if ( glow > .001 ){ float sw = smoothstep( 1.25, .0, distance( vUv * vec2( res.x / res.y, 1. ), vec2( res.x / res.y * .92, 1.08 ) ) ); c += vec3( 1., .62, .28 ) * .16 * sw * glow; c *= mix( vec3( 1. ), vec3( 1.02, 1., .96 ), min( glow, 1. ) ); }
  if ( on > .001 ){
    vec3 gr = c * .95 + vec3( .035, .03, .04 ); gr = sat( gr, 1.08 ); gr *= vec3( 1.035, 1.01, .965 ); gr = mix( gr, smoothstep( 0., 1., gr ), .25 ); c = mix( c, gr, on );
    vec2 fp = vUv * res; float g = hash( floor( fp ) ) * .06 - .03; float f = vnoise( fp * .035 ) * .06 - .03; c *= 1. + ( g + f ) * on;
  }
  /* characters: their own clean layer over the painted scene (no filter, grain or cloud tint); warm rim on the side facing the sun (top right) */
  vec2 px = 1. / res; vec4 ch = texture2D( tC, vUv );
  if ( ch.a > .002 ){
    float rim = 0.; vec2 L = normalize( vec2( .75, .65 ) );
    if ( cRim > .001 ){ for ( int i = 0; i < 8; i++ ){ float an = float( i ) * .7854; vec2 d = vec2( cos( an ), sin( an ) ); float o = texture2D( tC, vUv + d * px * 2.6 ).a; rim += max( 0., ch.a - o ) * max( 0., dot( d, L ) ); }   /* sun side only: a rim all the way round reads as an outline, which the owner does not want */ rim = clamp( rim * .55, 0., 1. ); }
    vec3 cc = ch.rgb / ch.a;
    cc = sat( cc, cSat ); cc *= mix( vec3( 1. ), vec3( 1.07, 1., .9 ), cWarm );
    cc += vec3( 1., .74, .42 ) * rim * cRim * .9;
    c = mix( c, cc, clamp( ch.a * 1.15, 0., 1. ) );
  }
  if ( on > .001 ){ vec2 q = vUv - .5; c *= 1. - dot( q, q ) * .35 * on; }
  gl_FragColor = vec4( c, 1. );
}`;

/* ---------- falling leaves and light motes: instanced billboards, moved in the vertex shader, wrapped in a box round the player ---------- */
const AIR_VERT = `attribute vec3 aC; attribute vec4 aK; attribute float aS;
uniform float uTime, uMode; uniform vec3 uCenter, uBox; varying vec2 vUv; varying vec3 vK; varying float vA;
void main(){ vUv = uv; float r = aK.a; vec3 c = aC * uBox; vec2 p = position.xy; float rot = 0.; vA = 1.;
  if ( uMode < .5 ){ c.y -= uTime * ( .5 + fract( r * 7. ) * .5 ); c.x += sin( uTime * .8 + r * 6. ) * 1.2; c.z += cos( uTime * .6 + r * 4. ); rot = uTime * ( 1.2 + fract( r * 3. ) * 1.8 ) + r * 6.; p.x *= abs( cos( uTime * 2.2 + r * 9. ) ) * .8 + .2; }
  else { c.y += sin( uTime * .45 + r * 9. ) * .45; c.x += sin( uTime * .3 + r * 5. ) * .5; c.z += cos( uTime * .33 + r * 3. ) * .5; vA = .5 + .5 * sin( uTime * 1.7 + r * 20. ); }
  c = mod( c - uCenter + uBox * .5, uBox ) - uBox * .5 + uCenter;
  vec3 e = abs( c - uCenter ) / ( uBox * .5 ); float edge = 1. - smoothstep( .8, 1., max( e.x, max( e.y, e.z ) ) ); vA *= edge;
  float cs = cos( rot ), sn = sin( rot ); p = vec2( p.x * cs - p.y * sn, p.x * sn + p.y * cs );
  vec4 mv = viewMatrix * vec4( c, 1. ); mv.xy += p * aS * mix( edge, 1., uMode ); vK = aK.rgb; gl_Position = projectionMatrix * mv; }`;
const AIR_FRAG = `uniform sampler2D map; uniform float uMode, uLight; varying vec2 vUv; varying vec3 vK; varying float vA;
void main(){ vec4 t = texture2D( map, vUv );
  if ( uMode > .5 ){ gl_FragColor = vec4( vK * t.a * vA * uLight, 1. ); return; }
  if ( t.a < .5 ) discard; gl_FragColor = vec4( vK * mix( .85, 1.08, vUv.y ) * uLight, 1. ); }`;   /* colours are already display (sRGB) values */
function canv(S, draw){ const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S); return new THREE.CanvasTexture(c); }
function airMesh(n, mode, box, size, cols){
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'));
  const C = new Float32Array(n * 3), K = new Float32Array(n * 4), S = new Float32Array(n), col = new THREE.Color();
  for (let i = 0; i < n; i++){ C.set([Math.random(), Math.random(), Math.random()], i * 3); col.set(cols[i % cols.length]).convertLinearToSRGB(); K.set([col.r, col.g, col.b, Math.random()], i * 4); S[i] = size[0] + Math.random() * (size[1] - size[0]); }
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 1)); g.instanceCount = n;
  const tex = mode ? canv(32, (x, s) => { const gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, s, s); })
                   : canv(32, (x, s) => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(s / 2, s / 2, 13, 7, .5, 0, 7); x.fill(); });
  const m = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, uTime: U.uSoftTime, uMode: { value: mode }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) }, uLight: { value: 1 } },
    vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, transparent: !!mode, depthWrite: !mode, blending: mode ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.softAir = true; mesh.userData.n = n; return mesh;
}

export class SoftLook {
  constructor(game){
    this.g = game; this.on = false; this.low = false; this.patched = []; this.seen = new WeakSet(); this.ghosts = new WeakMap(); this.depths = new WeakMap(); this.arrays = new WeakMap();
    this.chars = []; this.world = []; this.hide = []; this.waters = []; this.size = new THREE.Vector2(); this.v3 = new THREE.Vector3(); this.cc = new THREE.Color(); this.bgc = new THREE.Color(); this.sv = { hs: new THREE.Color(), hg: new THREE.Color(), sun: new THREE.Color() };
    this.pr0 = game.renderer.getPixelRatio(); this.sh0 = game.sun.shadow.mapSize.x;
    const q = new URLSearchParams(location.search), pick = (v, list, def) => list.includes(v) ? v : def;   /* ?gfx=soft&gq=low tries a look without saving it */
    this.style = pick(q.get('gfx') || store.get('fc-gfx-style', 'soft'), STYLES, 'soft'); this.q = pick(q.get('gq') || store.get('fc-gfx-q', 'auto'), QUALITIES, 'auto');
    this.apply();
  }
  /* Auto: Classic stays exactly as it always was; Soft painted takes the light settings on touch devices */
  quality(){ return this.q !== 'auto' ? this.q : this.style === 'soft' && matchMedia('(pointer: coarse)').matches ? 'low' : 'high'; }
  setStyle(s){ if (!STYLES.includes(s) || s === this.style) return; this.style = s; store.set('fc-gfx-style', s); this.apply(); }
  setQuality(q){ if (!QUALITIES.includes(q) || q === this.q) return; this.q = q; store.set('fc-gfx-q', q); this.apply(); }
  apply(){
    const g = this.g, R = g.renderer, low = this.quality() === 'low', soft = this.style === 'soft' && g.room?.id !== 'code', sh = g.sun.shadow, size = low ? TUNING.soft.lowShadow : this.sh0;
    const changed = low !== this.low || soft !== this.on; this.low = low;
    if (R.getPixelRatio() !== (low ? 1 : this.pr0)) R.setPixelRatio(low ? 1 : this.pr0);
    if (sh.mapSize.x !== size){ sh.mapSize.set(size, size); if (sh.map){ sh.map.dispose(); sh.map = null; } }
    if (soft && !this.on) this.enable(); else if (!soft && this.on) this.disable(); else if (soft && changed) this.targets();
    if (g.softGrass) g.softGrass.show(this.on, low);
    g.fit();
  }
  enable(){
    this.on = true; if (!PATCH_OK) console.warn('softlook: toon light patch did not apply (three.js shader chunk changed)');
    if (!this.post){
      const geo = new THREE.PlaneGeometry(2, 2), mk = (frag, uniforms) => { const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false }), q = new THREE.Mesh(geo, m); q.frustumCulled = false; s.add(q); return { s, u: uniforms }; };
      this.glow = mk(GLOW_FRAG, { tA: { value: null }, res: { value: new THREE.Vector2() } }); this.blur = mk(BLUR_FRAG, { tA: { value: null }, res: { value: new THREE.Vector2() }, dir: { value: new THREE.Vector2() } });
      this.post = mk(POST_FRAG, { tA: { value: null }, tG: { value: null }, tC: { value: null }, res: { value: new THREE.Vector2() }, rad: { value: 3 }, on: { value: 0 }, glow: { value: 0 }, cRim: { value: 0 }, cWarm: { value: 0 }, cSat: { value: 1 } });
      this.pCam = new THREE.Camera();
      this.leaves = airMesh(70, 0, [22, 13, 22], [.22, .34], ['#E9A13B', '#F2C14E', '#D9772E', '#8DBF52', '#C9D45A']); this.motes = airMesh(90, 1, [18, 6, 18], [.12, .22], ['#FFC27A']);
    }
    this.g.scene.add(this.leaves, this.motes); this.targets();
  }
  disable(){
    this.on = false; this.patched.forEach(unpatch); this.patched = []; this.seen = new WeakSet();
    this.g.scene.remove(this.leaves, this.motes); [this.rtA, this.rtC, this.rtG, this.rtG2].forEach(t => t && t.dispose()); this.rtA = this.rtC = this.rtG = this.rtG2 = null;
  }
  targets(){
    [this.rtA, this.rtC, this.rtG, this.rtG2].forEach(t => t && t.dispose());
    const o = { samples: this.low ? 0 : 4 };
    this.rtA = new THREE.WebGLRenderTarget(4, 4, o); this.rtC = new THREE.WebGLRenderTarget(4, 4, o); const go = { depthBuffer: false, type: THREE.HalfFloatType }; this.rtG = new THREE.WebGLRenderTarget(4, 4, go); this.rtG2 = new THREE.WebGLRenderTarget(4, 4, go);   /* half float: the faint blurred halo would band in 8 bits */ this.resize();
  }
  resize(){
    if (!this.on || !this.rtA) return; const s = this.g.renderer.getDrawingBufferSize(this.size), W = Math.max(4, s.x), H = Math.max(4, s.y);
    this.rtA.setSize(W, H); this.rtC.setSize(W, H); const gw = Math.max(1, W >> 2), gh = Math.max(1, H >> 2); this.rtG.setSize(gw, gh); this.rtG2.setSize(gw, gh); this.post.u.res.value.set(W, H); this.glow.u.res.value.set(gw, gh); this.blur.u.res.value.set(gw, gh);
  }
  /* characters = the player, other players, islanders and critters (and anything a room marks with userData.softChar) */
  roots(){ const g = this.g, mark = o => { if (o) o.userData.softChar = true; };
    if (g.water) g.water.userData.softWater = true;   /* the sea plane; the creek and pond mark themselves (home-island.js buildWater) */
    if (g.player) mark(g.player.root); if (g.npcs) for (const n of g.npcs.list) mark(n.m); if (g.mobs) for (const m of g.mobs.list) mark(m.g); if (g.net && g.net.remotes) g.net.remotes.forEach(r => mark(r.root)); }
  collect(o, isChar){
    if (!o.visible) return; isChar = isChar || o.userData.softChar === true;
    if (o.isMesh || o.isSprite || o.isPoints || o.isLine){
      const m = o.material;
      if (m){ if (Array.isArray(m)){ for (const x of m) this.touch(x); } else this.touch(m); }
      if (isChar) this.chars.push(o);
      else if (o.userData.softWater && o.isMesh) this.waters.push(o);   /* water is drawn over the world as usual, then once more over the characters (pass 2) */
      else if (o.isMesh && !o.userData.softAir && (Array.isArray(m) || (m.depthWrite && m.depthTest && m.visible))) this.world.push(o);
      else this.hide.push(o);
    }
    const c = o.children; for (let i = 0; i < c.length; i++) this.collect(c[i], isChar);
  }
  touch(m){ if (!this.seen.has(m)){ this.seen.add(m); if (!m.isShaderMaterial) patch(m, this.patched, !!m.isMeshStandardMaterial); } }
  /* is any character's foot below the water surface where it stands? (the room's water height per cell, else the sea plane) */
  wetChars(){ const g = this.g, R = g.room, W = g.world, h = W ? W.N / 2 : 0, v = this.v3, sea = g.water ? g.water.position.y : -1e9;
    const under = (x, y, z) => { const w = R && R.waterHeight ? R.waterHeight(Math.floor(x + h), Math.floor(z + h)) : sea; return w != null && y < w; };
    const obj = o => { if (!o) return false; o.getWorldPosition(v); return under(v.x, v.y, v.z); };
    const P = g.player && g.player.body; if (P && under(P.x, P.y, P.z)) return true;
    if (g.npcs && g.npcs.list.some(n => obj(n.m))) return true; if (g.mobs && g.mobs.list.some(m => obj(m.g))) return true;
    let r = false; if (g.net && g.net.remotes) g.net.remotes.forEach(x => { r = r || obj(x.root); }); return r; }
  depthOf(o){ const m = o.material; if (!Array.isArray(m)) return plain(this.depths, m, true);
    let a = this.arrays.get(o); if (!a || a.src !== m || a.n !== m.length){ a = { src: m, n: m.length, dep: m.map(x => plain(this.depths, x, true)) }; this.arrays.set(o, a); } return a.dep; }
  render(t){
    const g = this.g, R = g.renderer, scene = g.scene, cam = g.camera, S = TUNING.soft, low = this.low, night = g.day ? g.day.night || 0 : 0, sv = this.sv, chars = this.chars, world = this.world, hide = this.hide;
    chars.length = world.length = hide.length = this.waters.length = 0; this.roots(); this.collect(scene, false);
    /* light: warm sun, lilac ground and pale teal sky by day (the clock's own colours come back right after the frame) */
    const k = S.toon * (1 - night), hemi = g.hemi, sun = g.sun; sv.hs.copy(hemi.color); sv.hg.copy(hemi.groundColor); sv.sun.copy(sun.color); const hi = hemi.intensity, si = sun.intensity;
    hemi.color.lerp(this.cc.set('#C6E4FF'), k); hemi.groundColor.lerp(this.cc.set('#A493CF'), k); sun.color.lerp(this.cc.set('#FFD6A0'), k); hemi.intensity = hi * (1 + S.hemiBoost * k); sun.intensity = si * (1 + S.sunBoost * k);
    if (g.room?.id === 'dungeon'){
      hemi.color.copy(sv.hs);
      hemi.groundColor.copy(sv.hg);
      hemi.intensity = hi;
    }
    /* the bands lift low-angle light a lot, so the sun is scaled until flat ground is as bright as in Classic: dawn and dusk keep their mood */
    const up = Math.max(0, this.v3.copy(sun.position).sub(sun.target.position).normalize().y), hh = up * .5 + .5, st = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); }, lo = 1 - .647 * S.toon, mid = 1 - S.band * S.toon, band = lo + (mid - lo) * st(.313, .353, hh);
    U.uSoftK.value = Math.min(1, up / (band + (1 - band) * st(.78, .82, hh)));
    U.uSoftEnc.value = 1; U.uSoftFog.value.copy(scene.fog ? scene.fog.color : this.cc.set(0)).convertLinearToSRGB(); const bg = scene.background; if (bg && bg.isColor) scene.background = this.bgc.copy(bg).convertLinearToSRGB();
    U.uSoftToon.value = S.toon; U.uSoftMid.value = S.band; U.uSoftTime.value = t; U.uSoftCloud.value = S.cloud * .9 * (1 - .6 * night);
    const air = S.air * (low ? S.lowAir : 1), P = g.player && g.player.body;
    for (const m of [this.leaves, this.motes]){ m.visible = air > 0; m.geometry.instanceCount = Math.max(1, Math.round(m.userData.n * Math.min(1, air))); m.material.uniforms.uLight.value = m === this.motes ? .8 : 1 - .7 * night; }
    if (P){ this.leaves.material.uniforms.uCenter.value.set(P.x, 5.5, P.z); this.motes.material.uniforms.uCenter.value.set(P.x, P.y + 3.5, P.z); }
    /* 1. the world; characters are ghosts here (they only cast shadows) */
    let i, o;
    for (i = 0; i < chars.length; i++){ o = chars[i]; if (o.isMesh){ o.userData.softM = o.material; o.material = plain(this.ghosts, Array.isArray(o.material) ? o.material[0] : o.material, false); } else o.visible = false; }
    R.setRenderTarget(this.rtA); R.render(scene, cam);
    for (i = 0; i < chars.length; i++){ o = chars[i]; if (o.isMesh){ o.material = o.userData.softM; o.userData.softM = null; } else o.visible = true; }
    /* 2. the characters alone; the world only fills the depth buffer, so a tree in front still hides them */
    for (i = 0; i < world.length; i++){ o = world[i]; o.userData.softM = o.material; o.material = this.depthOf(o); }
    for (i = 0; i < hide.length; i++) hide[i].visible = false;
    for (i = 0; i < chars.length; i++) chars[i].renderOrder += 1000;   /* characters are drawn after the world's depth, or a tree drawn later could not hide them */
    /* clear water (owner 2026-12-16): water used to fill the depth here like the ground, so a wading player was cut off at the surface.
       Now it is drawn last over the characters' layer and only thins it out by the water's own opacity (colour and alpha alike, so the
       character keeps its colour): the composite then lays the character over the painted water at that strength. Legs under clear
       shallow water show through, in deep water they fade away, and where there is no character nothing changes. */
    const waters = this.waters, wet = waters.length && this.wetChars();   /* nobody in the water (most frames): skip the extra water draw, it only costs on phones */
    for (i = 0; i < waters.length; i++){ o = waters[i]; if (!wet){ o.visible = false; continue; } const m = o.material; o.userData.softW = [m.blending, m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha, m.blendEquationAlpha, m.depthWrite];
      m.blending = THREE.CustomBlending; m.blendEquation = m.blendEquationAlpha = THREE.AddEquation; m.blendSrc = m.blendSrcAlpha = THREE.ZeroFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; m.depthWrite = false; o.renderOrder += 2000; }
    const ca = R.getClearAlpha(), au = R.shadowMap.autoUpdate; R.getClearColor(this.cc); scene.background = null; R.setClearColor(0x000000, 0); R.shadowMap.autoUpdate = false; U.uSoftCloud.value = 0;
    R.setRenderTarget(this.rtC); R.render(scene, cam);
    scene.background = bg; R.setClearColor(this.cc, ca); R.shadowMap.autoUpdate = au;
    for (i = 0; i < world.length; i++){ o = world[i]; o.material = o.userData.softM; o.userData.softM = null; }
    for (i = 0; i < hide.length; i++) hide[i].visible = true;
    for (i = 0; i < chars.length; i++) chars[i].renderOrder -= 1000;
    for (i = 0; i < waters.length; i++){ o = waters[i]; if (!wet){ o.visible = true; continue; } const m = o.material, v = o.userData.softW; [m.blending, m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha, m.blendEquationAlpha, m.depthWrite] = v; o.renderOrder -= 2000; }
    U.uSoftEnc.value = 0; hemi.color.copy(sv.hs); hemi.groundColor.copy(sv.hg); sun.color.copy(sv.sun); hemi.intensity = hi; sun.intensity = si;
    /* 3. quarter-size glow, then the painterly pass and the characters on top, straight to the screen */
    const glow = S.glow * 1.3, pu = this.post.u;
    if (glow > 0){ this.glow.u.tA.value = this.rtA.texture; R.setRenderTarget(this.rtG); R.render(this.glow.s, this.pCam);
      const bu = this.blur.u; for (let i = 0; i < 2; i++){ bu.tA.value = this.rtG.texture; bu.dir.value.set(1, 0); R.setRenderTarget(this.rtG2); R.render(this.blur.s, this.pCam); bu.tA.value = this.rtG2.texture; bu.dir.value.set(0, 1); R.setRenderTarget(this.rtG); R.render(this.blur.s, this.pCam); } }
    pu.tA.value = this.rtA.texture; pu.tG.value = this.rtG.texture; pu.tC.value = this.rtC.texture; pu.on.value = S.filter; pu.glow.value = glow; pu.rad.value = Math.min(6, low ? Math.min(S.lowRadius, S.radius) : S.radius);
    pu.cRim.value = S.charRim; pu.cWarm.value = S.charWarm; pu.cSat.value = .6 + S.charSat * .8;
    R.setRenderTarget(null); R.render(this.post.s, this.pCam);
  }
}
