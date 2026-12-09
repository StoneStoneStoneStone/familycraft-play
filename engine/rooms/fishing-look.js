// Fishing look (owner 2026-12-09): stand-in low-poly meshes for the fishing spots, bobber, rod in hand and the caught animal.
// Task 9 swaps these for GLBs; the four function signatures stay the same. Colours follow design/fishing/lowpoly.md.
import * as THREE from 'three';
import { clay } from '../fx/materials.js';

/* body colours from design/fishing/lowpoly.md */
const FISH_COLOR = { mackerel: '#59746C', puffer: '#947235', squid: '#DE825F', barb: '#D2D3CB', perch: '#64755D', catfish: '#594F48', tilapia: '#737A80', snakehead: '#8C6940', eel: '#775731', mullet: '#B9BAB6', mudskipper: '#736451', mudcrab: '#677448' };

const mesh = (geo, color, x = 0, y = 0, z = 0, o) => { const m = new THREE.Mesh(geo, clay(color, o)); m.position.set(x, y, z); m.castShadow = true; return m; };

/* a rope post with a little fish board, standing on a casting shelf; the board faces +z (the caller turns the group toward the water) */
export function spotMarker(){
  const g = new THREE.Group(); g.name = 'fishing spot';
  g.add(mesh(new THREE.CylinderGeometry(.09, .11, 1.5, 7), '#8a5a34', 0, .75, 0));
  g.add(mesh(new THREE.CylinderGeometry(.14, .14, .06, 7), '#6b4426', 0, 1.52, 0));
  const board = mesh(new THREE.BoxGeometry(.62, .4, .06), '#f3e9d2', 0, 1.2, .1); g.add(board);
  const fish = mesh(new THREE.ConeGeometry(.11, .3, 4), '#2aa6c8', -.02, 1.2, .14); fish.rotation.z = Math.PI / 2; g.add(fish);
  const tail = mesh(new THREE.ConeGeometry(.09, .12, 3), '#2aa6c8', .17, 1.2, .14); tail.rotation.z = -Math.PI / 2; g.add(tail);
  const fish2 = fish.clone(), tail2 = tail.clone(); fish2.position.z = tail2.position.z = .06; g.add(fish2, tail2); fish2.position.z = tail2.position.z = .06;   /* the same fish on the back of the board, so it reads from both sides */
  g.add(mesh(new THREE.ConeGeometry(.1, .3, 3), '#ffc94d', 0, 1.8, 0), mesh(new THREE.CylinderGeometry(.02, .02, .3, 4), '#fff6e8', 0, 1.65, 0));   /* a gold pennant on top, easy to spot from far */
  g.scale.setScalar(1.3);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(.18, .025, 5, 10, Math.PI * 1.5), clay('#d9b777')); rope.position.set(0, .55, 0); rope.rotation.x = Math.PI / 2; rope.castShadow = true; g.add(rope);
  return g;
}

/* red and white float */
export function bobber(){
  const g = new THREE.Group(); g.name = 'bobber';
  g.add(mesh(new THREE.SphereGeometry(.09, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e5484d', 0, 0, 0));
  g.add(mesh(new THREE.SphereGeometry(.09, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#fff6e8', 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(.015, .015, .16, 5), '#fff6e8', 0, .15, 0));
  return g;
}

const ROD = { wood: '#b07a45', stone: '#9a9a9a', iron: '#b8bec4', copper: '#d9824a', silver: '#e3e8ee', diamond: '#5fdcf0' };
/* a rod held in the hand: handle at the origin, tip along +y (lean it in the caller) */
export function rodModel(mat = 'wood'){
  const g = new THREE.Group(), c = ROD[mat] || ROD.wood; g.name = 'rod ' + mat;
  g.add(mesh(new THREE.CylinderGeometry(.03, .04, .3, 6), '#6b4426', 0, .1, 0));
  const shaft = mesh(new THREE.CylinderGeometry(.012, .03, 1.1, 6), c, 0, .8, 0); shaft.rotation.z = -.12; g.add(shaft);
  g.add(mesh(new THREE.CylinderGeometry(.05, .05, .06, 8), '#555a60', .03, .3, .05));
  return g;
}

/* the caught animal as a coloured low-poly stand-in: body ellipsoid, tail cone, eye; head along +x, root at the body centre */
export function fishModel(id){
  const col = FISH_COLOR[id] || '#9aa7b0', g = new THREE.Group(); g.name = 'fish ' + id;
  const body = mesh(new THREE.SphereGeometry(.5, 8, 6), col); body.scale.set(1, .42, .3); g.add(body);
  const tail = mesh(new THREE.ConeGeometry(.22, .4, 4), col, -.62, 0, 0); tail.rotation.z = Math.PI / 2; tail.scale.z = .35; g.add(tail);
  const fin = mesh(new THREE.ConeGeometry(.12, .25, 3), col, 0, .24, 0); fin.scale.z = .3; g.add(fin);
  g.add(mesh(new THREE.SphereGeometry(.05, 6, 5), '#1c1c1c', .34, .08, .13)); g.add(mesh(new THREE.SphereGeometry(.05, 6, 5), '#1c1c1c', .34, .08, -.13));
  return g;
}
