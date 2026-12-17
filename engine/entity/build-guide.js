// Build guide (owner 2026-12-16, design/hud-polish option B): while the player holds a block, the cell it would go into shows
// a see-through copy of that very block inside a dashed box (long still corner pieces, short dashes running between), so a child sees exactly what will be built and where
// (beside the feet, above the head, diagonal). Cream dashes = it fits; red block and red dashes = it can't go there.
// A soft dot on the ground under a floating guide tells how high it is. Replaces the old 1-pixel dark outline while building.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blockMaterials, BLOCKS } from '../world/voxel.js';
import { pieceModel } from '../world/pieces.js';
import { ROT } from '../world/piece-ids.js';

const OK = '#FFF8EC', NO = '#FF5A4E', S = 1.03, BAR = .045;
// owner 2026-12-16: long corner pieces with 4 short dashes between on each edge; the dashes run along the edges (picked "B" from
// design/hud-polish/guide-motion.mp4), the corners stay still. MARCH = how many dash slots they move per second.
const CORNER = .2, MID = 4, MID_DASH = .55, GAP = .06, MARCH = 1.4;

// 12 full-length edge bars (WebGL lines are always 1 px, too thin on a phone); aT = place along the edge, the dashes are cut in the shader so they can move
function edgeGeo(){ const parts = [], h = S / 2;
  for (const ax of [0, 1, 2]) for (const a of [-1, 1]) for (const b of [-1, 1]){ const size = [BAR, BAR, BAR]; size[ax] = S + BAR; const g = new THREE.BoxGeometry(...size), pos = g.attributes.position, T = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) T[i] = Math.max(-h, Math.min(h, pos.getComponent(i, ax))); g.setAttribute('aT', new THREE.BufferAttribute(T, 1));
    const p = [0, 0, 0], o = [0, 1, 2].filter(k => k !== ax); p[o[0]] = a * h; p[o[1]] = b * h; g.translate(...p); parts.push(g); }
  return mergeGeometries(parts); }
const h0 = S / 2, SLOT = (S - 2 * (CORNER + GAP)) / MID;
const DASH_VERT = 'attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }';
const DASH_FRAG = `uniform float uShift; uniform vec3 uCol; varying float vT;
void main(){ float h = ${h0.toFixed(4)}, c = ${CORNER.toFixed(3)}, gap = ${GAP.toFixed(3)}, slot = ${SLOT.toFixed(4)};
  if ( abs( vT ) < h - c ){ if ( abs( vT ) > h - c - gap || fract( ( vT + h - c - gap + uShift ) / slot ) > ${MID_DASH.toFixed(2)} ) discard; }
  gl_FragColor = vec4( uCol, 1. ); }`;

function dotTex(){ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(58,31,8,.5)'); g.addColorStop(.6, 'rgba(58,31,8,.22)'); g.addColorStop(1, 'rgba(58,31,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export class BuildGuide {
  constructor(scene){
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.dashMat = new THREE.ShaderMaterial({ uniforms: { uShift: { value: 0 }, uCol: { value: new THREE.Color(OK) } }, vertexShader: DASH_VERT, fragmentShader: DASH_FRAG, toneMapped: false });
    this.dash = new THREE.Mesh(edgeGeo(), this.dashMat); this.dash.renderOrder = 6;
    this.plain = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .5, depthWrite: false, roughness: .9 });
    this.box = new THREE.Mesh(new THREE.BoxGeometry(.98, .98, .98), this.plain); this.box.renderOrder = 5;
    this.dot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: dotTex(), transparent: true, depthWrite: false, toneMapped: false })); this.dot.rotation.x = -Math.PI / 2;
    this.root.add(this.box, this.dash); scene.add(this.dot); this.dot.visible = false;
    this.ghosts = new Map(); this.key = '';
  }
  // see-through copies of a block's own face materials, made once per block and per fits / doesn't fit
  mats(b, ok){ const k = b + (ok ? '+' : '-'); let m = this.ghosts.get(k); if (m) return m;
    const src = blockMaterials[b];
    m = src ? src.map(s => { const c = s.clone(); c.transparent = true; c.opacity = .55; c.depthWrite = false; if (!ok) c.color.set('#ff8a80'); return c; })
            : (() => { const c = this.plain.clone(); c.color.set(ok ? (BLOCKS[b] && BLOCKS[b].color) || '#ffffff' : '#ff8a80'); return c; })();
    this.ghosts.set(k, m); return m; }
  // world: the voxel world (center / solid), cell [x, y, z], b = block index held, ok = it can be built there
  show(world, x, y, z, b, ok){
    const k = b + (ok ? '+' : '-'), P = BLOCKS[b] && BLOCKS[b].piece; if (k !== this.key){ this.key = k; this.box.material = this.mats(b, ok); this.dashMat.uniforms.uCol.value.set(ok ? OK : NO);
      /* a door / window / fence / gate: a see-through copy of the piece itself, turned the way it will face; a door's box is 2 tall */
      if (this.ghost){ this.root.remove(this.ghost); this.ghost = null; } this.box.visible = !P; const tall = P && P.kind === 'door' ? 2 : 1; this.dash.scale.y = tall; this.dash.position.y = (tall - 1) / 2;
      if (P){ const gm = pieceModel(P.kind); gm.traverse(o => { if (o.isMesh){ o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .6; o.material.depthWrite = false; if (!ok) o.material.color.set('#ff8a80'); o.castShadow = false; } });
        gm.rotation.y = ROT(P.f); gm.position.y = -.5; this.ghost = gm; this.root.add(gm); } }
    this.dashMat.uniforms.uShift.value = (performance.now() / 1000 * MARCH % 1000) * SLOT;   /* the dashes run (aim() calls show every frame) */
    this.root.position.copy(world.center(x, y, z)); this.root.visible = true;
    let gy = y; while (gy > 0 && y - gy < 8 && !world.solid(x, gy - 1, z)) gy--;   /* floating: soft dot on whatever is below */
    this.dot.visible = gy < y && world.solid(x, gy - 1, z); if (this.dot.visible) this.dot.position.set(this.root.position.x, gy + .02, this.root.position.z);
  }
  hide(){ this.root.visible = false; this.dot.visible = false; }
}
