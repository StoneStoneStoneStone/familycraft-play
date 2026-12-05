// Night sky (owner 2026-12-05: "a beautiful, arty starry night with twinkling stars").
// One screen-sized backdrop drawn at exactly the fog's far distance: everything behind it is already fully fogged, so the
// painted sky (gradient, twinkling stars, moon) replaces that flat fog colour with no seam, and below the horizon the far sea
// shows the stars and a moon path as soft reflections. One shader, no textures; it fades in with the night.
// Numbers live in TUNING.sky (engine/data/tuning.js) and show in admin.html.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';

i18n.add({ th: { skyL: 'ท้องฟ้ากลางคืน', skySwirl: 'ลายวน', skyClear: 'ดาวใส' }, en: { skyL: 'Night sky', skySwirl: 'Swirls', skyClear: 'Clear stars' } });
const SKIES = ['swirl', 'clear'];

const VERT = `
uniform float uDepth;
varying vec3 vDir;
void main(){
  vec3 vp = vec3( position.xy * uDepth * 4., -uDepth );
  vDir = vp * mat3( viewMatrix );
  gl_Position = projectionMatrix * vec4( vp, 1. );
}`;

const FRAG = `
uniform float uLines, uTime, uNight, uStars, uTwinkle, uBright, uSize, uSwirl, uSwirlSpeed, uReflect, uMoonSize, uDepth, uCamH;
uniform vec3 uHor, uGlow, uZen, uStarC, uMoonC, uStroke, uMoon;
varying vec3 vDir;
float h1( vec3 p ){ p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h3( vec3 p ){ p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  float a = h1( vec3( i, 1. ) ), b = h1( vec3( i + vec2( 1., 0. ), 1. ) ), c = h1( vec3( i + vec2( 0., 1. ), 1. ) ), d = h1( vec3( i + 1., 1. ) );
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ); }
float layer( vec3 d, float sc, float keep, float r, float sp ){
  vec3 p = d * sc, id = floor( p ), f = fract( p ) - .5; float h = h1( id ); if ( h > keep ) return 0.;
  vec3 o = ( h3( id ) - .5 ) * .6; float dd = length( f - o ) / ( r * sc );
  float tw = .55 + .45 * sin( uTime * uTwinkle * sp * ( .5 + h * 1.6 ) + h * 60. );
  return smoothstep( 1., 0., dd ) * tw * ( .6 + .4 * h / keep );
}
float n3( vec3 p ){ vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( mix( h1( i ), h1( i + vec3( 1., 0., 0. ) ), f.x ), mix( h1( i + vec3( 0., 1., 0. ) ), h1( i + vec3( 1., 1., 0. ) ), f.x ), f.y ),
              mix( mix( h1( i + vec3( 0., 0., 1. ) ), h1( i + vec3( 1., 0., 1. ) ), f.x ), mix( h1( i + vec3( 0., 1., 1. ) ), h1( i + 1. ), f.x ), f.y ), f.z ); }
/* noise round the horizon: the azimuth goes on a circle, so the pattern meets itself again behind the camera with no seam */
float nr( float x, float y, float k, float o ){ float a = x / 1.2; return n3( vec3( cos( a ) * k + o, sin( a ) * k + o, y ) ); }
vec2 swirl( vec2 p, vec2 c, float w, float r ){ vec2 q = p - c; q.x = mod( q.x + 3.7699, 7.5398 ) - 3.7699; float a = w * exp( -dot( q, q ) / ( r * r ) ); float s = sin( a ), k = cos( a ); return c + mat2( k, s, -s, k ) * q; }
vec3 sky( vec3 d, float refl ){
  float y = max( d.y, 0. );
  vec3 c = mix( uHor, uGlow, smoothstep( 0., .12, y ) ); c = mix( c, uZen, smoothstep( .1, .75, y ) );
  vec2 uv = vec2( atan( d.x, d.z ) * 1.2, y * 2.4 );
  if ( uSwirl > 0. ){
    float t = uTime * uSwirlSpeed;
    vec2 m = vec2( atan( uMoon.x, uMoon.z ) * 1.2, uMoon.y * 2.4 );
    vec2 q = swirl( uv, vec2( .5, .32 ), 3.6 + sin( t ) * .5, .3 );
    q = swirl( q, vec2( -1.3, .4 ), -3.2 + cos( t * .8 ) * .5, .32 );
    q = swirl( q, vec2( 2.2, .3 ), 3., .28 );
    q = swirl( q, vec2( -3.1, .34 ), -2.8, .3 );
    q = swirl( q, m, 2.4 + sin( t * 1.3 ) * .3, .25 );
    float band = exp( -pow( ( q.y - .32 - .1 * sin( q.x / 1.2 + t * .2 ) ) * 4.5, 2. ) );
    float wv = nr( q.x + t * .15, q.y * 2.2, 1.1, 0. );
    float ln = pow( max( 0., sin( q.y * 20. + wv * 1.6 ) ), 28. ) + .6 * pow( max( 0., sin( q.y * 20. + wv * 1.6 + 2.2 ) ), 40. );
    float fade = smoothstep( .32, .7, nr( q.x, q.y * 1.6, .66, 3. ) ) * smoothstep( .02, .15, y ) * ( .3 + .7 * band );
    c += uStroke * ln * fade * uSwirl * uLines * .95;
    c += uStroke * band * smoothstep( .02, .25, y ) * uSwirl * .2;
  }
  float s = 0.; float k = uStars;
  s += layer( d, 160. / uSize, .30 * k, .0035 * uSize, 1. );
  s += layer( d, 70. / uSize, .14 * k, .006 * uSize, .7 ) * 1.3;
  vec3 dd = d * 13. / uSize, id = floor( dd ); float hb = h1( id + 7. );
  if ( hb < .3 * k ){
    vec3 o = ( h3( id ) - .5 ) * .4; vec3 f = fract( dd ) - .5 - o; float r = length( f ) * uSize / 13.;
    float tw = .6 + .4 * sin( uTime * uTwinkle * ( .4 + hb * 3. ) + hb * 90. );
    vec3 ax = normalize( cross( d, vec3( 0., 1., 0. ) ) ), ay = cross( ax, d );
    float px = abs( dot( f, ax ) ) * uSize / 13., py = abs( dot( f, ay ) ) * uSize / 13.;
    float cr = ( smoothstep( .012, 0., px ) * smoothstep( .0012, 0., py ) + smoothstep( .012, 0., py ) * smoothstep( .0012, 0., px ) ) * tw;
    s += smoothstep( .006, .0, r ) * 1.6 * tw + cr * .9 + smoothstep( .03, 0., r ) * .25 * tw;
    if ( uSwirl > 0. && hb < .06 * k ){ float rr = r / ( .03 * uSize );
      s += exp( -rr * 2.5 ) * .25 * uSwirl * smoothstep( 1.1, .7, rr ); }
  }
  s *= smoothstep( .0, .08, y ) * uBright;
  c += uStarC * s * ( 1. - refl * .4 );
  float md = acos( clamp( dot( d, uMoon ), -1., 1. ) ), R = .055 * uMoonSize;
  vec3 mx = normalize( cross( uMoon, vec3( 0., 1., 0. ) ) ), my = cross( mx, uMoon );
  vec2 mp = dot( d, uMoon ) > 0. ? vec2( dot( d, mx ), dot( d, my ) ) / R : vec2( 9. );
  float disc = smoothstep( 1., .93, length( mp ) ), lit = smoothstep( .88, 1.02, length( mp - vec2( -.52, .3 ) ) ) * disc;
  float crater = .86 + .14 * n2( mp * 2.6 + 4. ) - .08 * smoothstep( .32, .1, length( mp - vec2( .45, -.2 ) ) );
  c = mix( c, uMoonC * crater, lit );
  vec3 hc = mix( uMoonC, vec3( .62, .78, 1. ), .6 ); float hm = length( mp - vec2( .45, -.26 ) ) * R;
  c += hc * ( exp( -hm / ( R * .7 ) ) * .22 + exp( -hm / ( R * 3.2 ) ) * .14 ) * ( 1. - lit );
  if ( uSwirl > 0. && md < R * 5. ){ float rm = md / R, an = atan( mp.y, mp.x ) + uTime * .05;
    float arc1 = smoothstep( .055, 0., abs( rm - 1.75 - .18 * sin( an - .6 ) ) ) * smoothstep( .15, 1., sin( an ) ), arc2 = smoothstep( .07, 0., abs( rm - 2.6 + .2 * sin( an + 2. ) ) ) * smoothstep( .3, 1., sin( an + 2.6 ) );
    c += hc * ( arc1 * .5 + arc2 * .32 ) * uSwirl * uLines; }
  return c;
}
void main(){
  vec3 d = normalize( vDir ); float a = uNight;
  if ( d.y >= 0. ){ gl_FragColor = vec4( sky( d, 0. ), a ); return; }
  float far = uCamH / max( -d.y, 1e-4 );
  float r = smoothstep( uDepth * 1.1, uDepth * 3.2, far ) * uReflect;
  vec3 m = vec3( d.x, -d.y, d.z );
  float w = uTime * .8;
  m.x += sin( m.z * 90. + w ) * .004 * ( 1. + 3. * m.y ); m.z += cos( m.x * 70. - w * 1.2 ) * .004 * ( 1. + 3. * m.y );
  vec3 c = sky( normalize( m ), 1. );
  float az = dot( normalize( d.xz ), normalize( uMoon.xz ) );
  float path = smoothstep( .94, 1., az ) * step( 0., uMoon.y );
  float gl = n2( vec2( atan( d.x, d.z ) * 160., -d.y * 700. + uTime * 1.5 ) );
  c += uMoonC * path * ( smoothstep( .5, .9, gl ) * 1.1 + .04 );
  gl_FragColor = vec4( mix( uHor, c, r ), a );
}`;

export const SKY_DEFAULT = { stars: 1, twinkle: 1.6, bright: 1, size: 1, swirl: 1, lines: 1, swirlSpeed: .15, reflect: .6, moonSize: 1, moonHigh: 7,
  glow: '#18307a', zenith: '#050a24', star: '#fff6d8', moon: '#e8eeff', stroke: '#4a7fd0' };

export class NightSky {
  constructor(scene){
    const u = this.u = { uLines: { value: 1 }, uTime: { value: 0 }, uNight: { value: 0 }, uStars: { value: 1 }, uTwinkle: { value: 1 }, uBright: { value: 1 }, uSize: { value: 1 }, uSwirl: { value: 0 }, uSwirlSpeed: { value: .15 },
      uReflect: { value: .6 }, uMoonSize: { value: 1 }, uDepth: { value: 26 }, uCamH: { value: 6 },
      uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uStarC: { value: new THREE.Color() }, uMoonC: { value: new THREE.Color() }, uStroke: { value: new THREE.Color() },
      uMoon: { value: new THREE.Vector3(0, .35, 1).normalize() } };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true, depthTest: true, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.visible = false; this.mesh.userData.softAir = true;
    scene.add(this.mesh);
    const q = new URLSearchParams(location.search).get('sky'); this.style = SKIES.includes(q) ? q : store.get('fc-sky', 'swirl'); if (!SKIES.includes(this.style)) this.style = 'swirl';
    document.querySelectorAll('#skyStyle button').forEach(b => b.onclick = () => this.setStyle(b.dataset.v)); this.sync();
  }
  /* the player's choice in Settings: painted swirls (default) or clear stars only */
  setStyle(v){ if (!SKIES.includes(v)) return; this.style = v; store.set('fc-sky', v); this.sync(); }
  sync(){ document.querySelectorAll('#skyStyle button').forEach(b => b.classList.toggle('on', b.dataset.v === this.style)); }
  /* colours go in as display (sRGB) values: the shader writes them as they are, like the soft look's off-screen picture */
  set(night, fogHex, fogFar){ const T = Object.assign({}, SKY_DEFAULT, TUNING.sky || {}), u = this.u;
    this.mesh.visible = night > .02; if (!this.mesh.visible) return;
    u.uNight.value = Math.min(1, night * night * (3 - 2 * night)); u.uDepth.value = Math.min(190, Math.max(8, fogFar));
    u.uStars.value = T.stars; u.uTwinkle.value = T.twinkle; u.uBright.value = T.bright; u.uSize.value = Math.max(.3, T.size); u.uSwirl.value = this.style === 'clear' ? 0 : T.swirl; u.uLines.value = T.lines; u.uSwirlSpeed.value = T.swirlSpeed; u.uReflect.value = T.reflect; u.uMoonSize.value = T.moonSize;
    const s = c => new THREE.Color(c).convertLinearToSRGB();
    u.uHor.value.copy(new THREE.Color(fogHex).convertLinearToSRGB()); u.uGlow.value.copy(s(T.glow)); u.uZen.value.copy(s(T.zenith)); u.uStarC.value.copy(s(T.star)); u.uMoonC.value.copy(s(T.moon)); u.uStroke.value.copy(s(T.stroke)); }
  follow(cam, sea, moonAz){ if (!this.mesh.visible) return; const u = this.u; u.uTime.value = performance.now() / 1000; u.uCamH.value = Math.max(.5, cam.position.y - sea);
    const e = (TUNING.sky && TUNING.sky.moonHigh != null ? TUNING.sky.moonHigh : SKY_DEFAULT.moonHigh) * Math.PI / 180; u.uMoon.value.set(Math.sin(moonAz) * Math.cos(e), Math.sin(e), -Math.cos(moonAz) * Math.cos(e)); }
  hide(){ this.mesh.visible = false; }
}
