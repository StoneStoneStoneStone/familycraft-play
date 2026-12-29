// Painted sea (owner 2026-12-05: "make the sea look arty and beautiful, with effects and movement").
// The island is turned into a small "distance to shore" picture (rebuilt every few seconds, so dug or built land counts too).
// The sea's own material reads it: clear turquoise shallows round the island fading to deep blue, a white foam rim on the shore,
// foam bands that roll out from the beach, toon ripple lines and sun (or moon) sparkles. It keeps the game's own light, shadows and fog.
// style 0 = toon lagoon, 1 = painted strokes. Numbers live in TUNING.sea (engine/data/tuning.js).
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';
import { BLOCK } from './voxel.js';
import { WATER_U, WATER_GLSL, syncWater } from '../fx/clear-water.js';

i18n.add({ th: { seaL: 'น้ำทะเล', seaPaint: 'ลายพู่กัน', seaLagoon: 'ลากูน' }, en: { seaL: 'Sea', seaPaint: 'Painted', seaLagoon: 'Lagoon' } });
/* the player's pick in Settings (store key fc-sea); with no pick, TUNING.sea.style decides. ?sea=lagoon to try */
const SEAS = { paint: 1, lagoon: 0 };

export const SEA_DEFAULT = { style: 1, shallow: 6, foam: 1, rings: 1, ringSpeed: .6, lines: 1, sparkle: 1, flow: 1, strokes: 1, strokeSize: 1, strokeSpeed: 1 };
const PAD = 14, CAP = 12;

const VERT_HEAD = `varying vec2 vSeaW;\nvarying vec3 vSeaP;\n`;
const VERT_BODY = `vSeaP = ( modelMatrix * vec4( transformed, 1. ) ).xyz; vSeaW = vSeaP.xz;\n`;
const FRAG_HEAD = `
varying vec2 vSeaW;
varying vec3 vSeaP;
uniform sampler2D uShore; uniform vec4 uShoreBox; uniform float uSeaT, uSeaNight, uSeaStyle, uSeaShallow, uSeaFoam, uSeaRings, uSeaRingSpeed, uSeaLines, uSeaSparkle, uSeaFlow, uSeaStrokes, uSeaStrokeSize, uSeaStrokeSpeed;
uniform vec3 uSeaShallowC, uSeaFoamC, uSeaGlint;
float sh1( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float sn2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( sh1( i ), sh1( i + vec2( 1., 0. ) ), f.x ), mix( sh1( i + vec2( 0., 1. ) ), sh1( i + 1. ), f.x ), f.y ); }
float seaDist( vec2 w ){ return texture2D( uShore, ( w - uShoreBox.xy ) / uShoreBox.zw ).r * ${CAP}.; }
`;
const FRAG_BODY = `
{
  vec2 w = vSeaW; float t = uSeaT, nt = uSeaNight;
  float dd = seaDist( w ), e = .35;
  vec2 gr = vec2( seaDist( w + vec2( e, 0. ) ) - seaDist( w - vec2( e, 0. ) ), seaDist( w + vec2( 0., e ) ) - seaDist( w - vec2( 0., e ) ) );
  vec2 along = length( gr ) > .001 ? normalize( vec2( -gr.y, gr.x ) ) : vec2( 1., 0. );
  float nz = sn2( w * .45 + t * .05 ) , nz2 = sn2( w * 1.3 - t * .08 );
  float sh = 1. - smoothstep( .6, uSeaShallow, dd + ( nz - .5 ) * 1.4 );
  vec3 deep = diffuseColor.rgb, shal = mix( deep, uSeaShallowC, 1. - nt * .65 );
  vec3 col; float foam = 0., lines = 0.;
  if ( uSeaStyle < .5 ){
    col = mix( deep, shal, sh );
    float rim = smoothstep( 1.05, .75, dd + ( nz2 - .5 ) * .35 );
    float ph = dd * .8 - t * uSeaRingSpeed, fr = fract( ph + ( nz - .5 ) * .3 );
    float ring = smoothstep( .74, .8, fr ) * smoothstep( .9, .84, fr ) * smoothstep( .7, 1.2, dd ) * ( 1. - smoothstep( 2.5, 5., dd ) ) * smoothstep( .3, .5, nz2 );
    foam = max( rim * uSeaFoam, ring * uSeaRings * .85 );
    vec2 q = w * .55 + along * t * .15 * uSeaFlow;
    float a = sn2( q + vec2( t * .12, 0. ) ), b = sn2( q * 1.35 - vec2( 0., t * .1 ) );
    lines = smoothstep( .055, .0, abs( a - b ) ) * ( .35 + .65 * sh );
  } else {
    float bands = floor( sh * 3. + ( nz - .5 ) * .7 ) / 3.;
    col = mix( deep, shal, clamp( bands, 0., 1. ) );
    float k = dd * .5 - t * uSeaRingSpeed * .18 + ( nz - .5 ) * .35, fr = fract( k );
    float dash = smoothstep( .3, .55, sn2( w * .5 + t * .06 * uSeaFlow ) );
    lines = smoothstep( .07, .0, abs( fr - .5 ) ) * dash * smoothstep( 1., 1.8, dd ) * ( 1. - smoothstep( 7., 11., dd ) );
    float rim = smoothstep( 1., .72, dd + ( nz2 - .5 ) * .4 );
    float bub = smoothstep( .78, .9, sn2( w * 2.2 - along * t * .5 ) ) * ( 1. - smoothstep( 1., 1.9, dd ) );
    foam = max( rim, bub * uSeaRings ) * uSeaFoam; lines *= 1.4;
  }
  vec3 fc = mix( uSeaFoamC, uSeaFoamC * .55 + vec3( .02, .04, .1 ), nt );
  col = mix( col, mix( col, fc, .5 ), lines * uSeaLines );
  /* open-sea brush strokes (owner 2026-12-17): short tapered "brush flicks" scattered at random over the whole sea, lying across like little
     wave crests; each fades in and out on its own beat and drifts slowly. Two layers of different size so no pattern repeats. */
  if ( uSeaStrokes > 0. ){ float st = 0.;
    for ( float k = 0.; k < 2.; k += 1. ){
      vec2 q = vec2( w.y * .36 + w.x * .1, w.x * .8 ) * ( 1. - k * .38 ) / uSeaStrokeSize + vec2( t * ( .05 + k * .03 ) * uSeaStrokeSpeed, k * 7.3 );
      vec2 ci = floor( q ); float h = sh1( ci + k * 17. );
      vec2 d = fract( q ) - .5 - ( vec2( sh1( ci + 3. ), sh1( ci + 9. ) ) - .5 ) * .45;
      float len = .22 + .16 * sh1( ci + 5. ), u = d.x / len;
      d.y += u * u * .06 * ( h - .5 ) * 4.;
      float hw = .05 * max( 0., 1. - u * u ) * ( .8 + .4 * sh1( ci + 11. ) );
      float life = pow( max( 0., sin( t * .5 * uSeaStrokeSpeed + h * 6.283 ) ), 2. );
      st = max( st, step( .5, h ) * step( abs( u ), 1. ) * smoothstep( hw, hw * .45, abs( d.y ) ) * life );
    }
    col = mix( col, mix( col, fc, .7 ), clamp( st * uSeaStrokes, 0., 1. ) * ( 1. - foam ) ); }
  col = mix( col, fc, foam );
  /* clear water (engine/fx/clear-water.js): the sea gets deeper with distance from the shore; the shallows let the sand and a wading player show */
  float cloud = waterCloud( uWSeaShore + max( 0., dd - 1.5 ) * uWSeaSlope, vSeaP );   /* the first block and a half off the sand stays knee deep */
  vec4 wl = waterLook( col, cloud ); col = mix( wl.rgb, col, foam );
  diffuseColor.rgb = col; diffuseColor.a = max( wl.a, foam );
  vec2 gp = w * 3.2 + along * t * .3; vec2 gi = floor( gp ); float gh = sh1( gi );
  float gl = step( .93, gh ) * smoothstep( .32, .0, length( fract( gp ) - .5 - ( vec2( sh1( gi + 3. ), sh1( gi + 7. ) ) - .5 ) * .4 ) ) * pow( max( 0., sin( t * ( 2. + gh * 3. ) + gh * 40. ) ), 6. );
  seaGlint = uSeaGlint * gl * uSeaSparkle;
}
`;

export class Sea {
  constructor(game){
    this.g = game; this.t = 0; this.next = 0; this.N = 0;
    const u = this.u = { uShore: { value: null }, uShoreBox: { value: new THREE.Vector4(-50, -50, 100, 100) }, uSeaT: { value: 0 }, uSeaNight: { value: 0 }, uSeaStyle: { value: 1 },
      uSeaShallow: { value: 6 }, uSeaFoam: { value: 1 }, uSeaRings: { value: 1 }, uSeaRingSpeed: { value: .6 }, uSeaLines: { value: 1 }, uSeaSparkle: { value: 1 }, uSeaFlow: { value: 1 }, uSeaStrokes: { value: 1 }, uSeaStrokeSize: { value: 1 }, uSeaStrokeSpeed: { value: 1 },
      uSeaShallowC: { value: new THREE.Color('#5fe3e0') }, uSeaFoamC: { value: new THREE.Color('#ffffff') }, uSeaGlint: { value: new THREE.Color('#fff4d0') } };
    this.data = new Uint8Array(4); u.uShore.value = this.tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const q = new URLSearchParams(location.search).get('sea'); this.pick = q in SEAS ? q : store.get('fc-sea', null); if (!(this.pick in SEAS)) this.pick = null;
    document.querySelectorAll('#seaStyle button').forEach(b => b.onclick = () => this.setStyle(b.dataset.v)); this.sync();
    const w = game.water; if (!w) return; const m = this.m = w.material;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, WATER_U);
      sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = FRAG_HEAD + WATER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nvec3 seaGlint = vec3( 0. );\n' + FRAG_BODY)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += seaGlint;');
    };
    m.customProgramCacheKey = () => 'fcsea3'; m.needsUpdate = true;
  }
  setStyle(v){ if (!(v in SEAS)) return; this.pick = v; store.set('fc-sea', v); this.sync(); }
  style(){ return this.pick ? SEAS[this.pick] : (Object.assign({}, SEA_DEFAULT, TUNING.sea || {}).style >= .5 ? 1 : 0); }
  sync(){ const s = this.style(); document.querySelectorAll('#seaStyle button').forEach(b => b.classList.toggle('on', SEAS[b.dataset.v] === s)); }
  /* the distance-to-shore picture: land = any block above the sea floor layer (not the trading boat's invisible deck: the boat floats); a few cheap sweeps give the distance in cells */
  shore(){ const W = this.g.world; if (!W || !W.N) return; const N = W.N, M = N + PAD * 2, d = new Float32Array(M * M).fill(CAP);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++){ let land = false; for (let y = 1; y < W.H && !land; y++){ const b = W.get(x, y, z); if (b && b !== BLOCK.boat_deck) land = true; } if (land) d[(z + PAD) * M + x + PAD] = 0; }
    const D = 1.4142;
    for (let z = 0; z < M; z++) for (let x = 0; x < M; x++){ const i = z * M + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1); if (z > 0){ v = Math.min(v, d[i - M] + 1); if (x > 0) v = Math.min(v, d[i - M - 1] + D); if (x < M - 1) v = Math.min(v, d[i - M + 1] + D); } d[i] = v; }
    for (let z = M - 1; z >= 0; z--) for (let x = M - 1; x >= 0; x--){ const i = z * M + x; let v = d[i];
      if (x < M - 1) v = Math.min(v, d[i + 1] + 1); if (z < M - 1){ v = Math.min(v, d[i + M] + 1); if (x < M - 1) v = Math.min(v, d[i + M + 1] + D); if (x > 0) v = Math.min(v, d[i + M - 1] + D); } d[i] = v; }
    if (M !== this.N){ this.N = M; this.data = new Uint8Array(M * M * 4); this.tex.dispose(); this.tex = new THREE.DataTexture(this.data, M, M); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.u.uShore.value = this.tex; }
    for (let i = 0; i < M * M; i++){ const v = Math.round(Math.min(CAP, d[i]) / CAP * 255); this.data[i * 4] = this.data[i * 4 + 1] = this.data[i * 4 + 2] = v; this.data[i * 4 + 3] = 255; }
    this.tex.needsUpdate = true; const o = W.wx(0) - .5 - PAD; this.u.uShoreBox.value.set(o, o, M, M); }
  update(night){ if (!this.m) return; const now = performance.now() / 1000, dt = Math.min(.1, now - (this.last || now)); this.last = now; const T = Object.assign({}, SEA_DEFAULT, TUNING.sea || {}), u = this.u; this.t += dt; u.uSeaT.value = this.t; u.uSeaNight.value = night;
    u.uSeaStyle.value = this.pick ? SEAS[this.pick] : T.style; u.uSeaShallow.value = Math.max(1, T.shallow); u.uSeaFoam.value = T.foam; u.uSeaRings.value = T.rings; u.uSeaRingSpeed.value = T.ringSpeed; u.uSeaLines.value = T.lines; u.uSeaSparkle.value = T.sparkle; u.uSeaFlow.value = T.flow; u.uSeaStrokes.value = T.strokes; u.uSeaStrokeSize.value = Math.max(.2, T.strokeSize); u.uSeaStrokeSpeed.value = T.strokeSpeed;
    syncWater(night); u.uSeaGlint.value.set(night > .5 ? '#9fb8ff' : '#fff4d0').multiplyScalar(1 - night * .5);
    this.next -= dt; if (this.next <= 0){ this.next = 3; this.shore(); } }
}
