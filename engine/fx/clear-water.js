// Clear water (owner 2026-12-16: "เดินในน้ำ น้ำควรใสนิดนึงตามความลึก น้ำตื้นต้องเห็นตัวละครบ้าง").
// How much you see through water depends on how much water you look through: the water's depth, and how slanted you look
// (straight down = clearest, a low look across it = cloudier). Knee-deep water (the upper creek, the beach shallows) stays
// clear enough to see the player's legs and the bed; deep water (the open sea, the deep creek and pond) turns solid blue.
// Both the sea (engine/world/sea.js) and the creek and pond (engine/rooms/home-island.js buildWater) use this one look.
// Numbers live in TUNING.water (engine/data/tuning.js), Thai labels in admin.html.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

export const WATER_DEFAULT = { clear: .42, deep: .96, fade: 1.1, angle: .3, tint: .6, shallowColor: '#7fe3e8', seaShore: .6, seaSlope: .3, inland: 1.8 };
export const waterTune = () => Object.assign({}, WATER_DEFAULT, TUNING.water || {});

/* one set of uniforms shared by every water material, refreshed by syncWater() each frame (Sea.update) */
export const WATER_U = { uWClear: { value: .42 }, uWDeep: { value: .96 }, uWFade: { value: 1.1 }, uWAngle: { value: .3 }, uWTint: { value: .6 },
  uWShallowC: { value: new THREE.Color(WATER_DEFAULT.shallowColor) }, uWSeaShore: { value: .6 }, uWSeaSlope: { value: .3 } };
let lastC = '';
export function syncWater(night = 0){ const T = waterTune(), u = WATER_U;
  u.uWClear.value = T.clear; u.uWDeep.value = Math.max(T.clear, T.deep); u.uWFade.value = Math.max(0, T.fade); u.uWAngle.value = T.angle;
  u.uWTint.value = T.tint * (1 - night * .7); u.uWSeaShore.value = T.seaShore; u.uWSeaSlope.value = T.seaSlope;
  if (T.shallowColor !== lastC){ lastC = T.shallowColor; try { u.uWShallowC.value.set(T.shallowColor); } catch (e) {} } }

/* GLSL: cloud = 0 for knee-deep water seen from straight above, rising to 1 the more water the eye looks through.
   thick = depth, stretched by the slant of the look (angle 0 = slant does not count); the first .6 (knee deep) is free. */
export const WATER_GLSL = `
uniform float uWClear, uWDeep, uWFade, uWAngle, uWTint, uWSeaShore, uWSeaSlope; uniform vec3 uWShallowC;
float waterCloud( float depth, vec3 wpos ){
  float vy = abs( normalize( wpos - cameraPosition ).y );
  float thick = depth * mix( 1., 1. / max( vy, .25 ), uWAngle );
  return 1. - exp( -uWFade * max( 0., thick - .6 ) );
}
vec4 waterLook( vec3 col, float cloud ){ return vec4( mix( col, uWShallowC, ( 1. - cloud ) * uWTint ), mix( uWClear, uWDeep, cloud ) ); }
`;

/* the creek and pond: a flat InstancedMesh, one quad per cell; depth per cell in the instanced attribute aDepth */
export function clearWaterMaterial(color){
  const m = new THREE.MeshStandardMaterial({ color, roughness: .2, transparent: true, opacity: .85 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, WATER_U);
    sh.vertexShader = 'attribute float aDepth;\nvarying float vWDepth;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvWDepth = aDepth; vec4 wwp = vec4( transformed, 1. );\n#ifdef USE_INSTANCING\nwwp = instanceMatrix * wwp;\n#endif\nvWPos = ( modelMatrix * wwp ).xyz;');
    sh.fragmentShader = 'varying float vWDepth;\nvarying vec3 vWPos;\n' + WATER_GLSL + sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n{ vec4 wl = waterLook( diffuseColor.rgb, waterCloud( vWDepth, vWPos ) ); diffuseColor = vec4( wl.rgb, wl.a ); }');
  };
  m.customProgramCacheKey = () => 'fcclearwater1';
  return m;
}
