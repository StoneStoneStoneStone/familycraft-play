// Fishing look (owner 2026-12-09): the fishing spots, bobber, rod in hand, the caught animal and Kradok's basket stall.
// Task 9 (2026-12-10): the real low-poly models come from models/fish.glb, rods.glb and fish-props.glb (built by tools/fishing_lowpoly.py,
// vertex-coloured, one named root per model). They load once; until they arrive (or if a file fails) the stand-ins below are used.
// spotMarker / bobber / rodModel / basketStall return a group whose stand-in is swapped for the model in place when it lands;
// fishModel(id) stays synchronous (the fish book renders it at once): a model copy when loaded, else the stand-in. onFishModels(cb) runs when they land.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clay } from '../fx/materials.js';

const LIB = {}, waiting = [], readyCbs = []; let loaded = false;
export function onFishModels(cb){ if (loaded) cb(); else readyCbs.push(cb); }
{ const L = new GLTFLoader(), files = { fish: 'fish.glb', rods: 'rods.glb', props: 'fish-props.glb' }; let left = 3;
  for (const [k, f] of Object.entries(files)) L.load(new URL('../../models/' + f, import.meta.url).href, gl => {
    const vc = clay('#ffffff', { vertexColors: true, bumpMap: null });   /* the clay look over the models' painted vertex colours (no UVs, so no thumbprint bump) */
    gl.scene.traverse(o => { if (o.isMesh){ o.material = vc; o.castShadow = true; o.receiveShadow = true; } }); LIB[k] = gl.scene;
    if (--left === 0) settle();
  }, undefined, e => { console.warn('fishing model failed', f, e); if (--left === 0) settle(); }); }
function settle(){ loaded = true; waiting.splice(0).forEach(f => f()); readyCbs.splice(0).forEach(f => f()); }
/* a copy of one named model root, own geometry (callers dispose what they drop), placed at the origin */
function part(lib, name){
  const src = LIB[lib] && LIB[lib].getObjectByName(name); if (!src) return null;
  const c = src.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1);
  c.traverse(o => { if (o.isMesh) o.geometry = o.geometry.clone(); }); return c;
}
/* g keeps its stand-in children until the model is loaded, then they are swapped for the model (now if it already is).
   The wait list holds g weakly: a group dropped (and collected) before the files land gets no copy. */
function swapIn(g, lib, name, place){
  const go = gg => { const c = part(lib, name); if (!c) return; for (const ch of [...gg.children]){ gg.remove(ch); ch.traverse(o => o.geometry?.dispose()); } if (place) place(c); gg.add(c); gg.userData.model = true; };
  if (loaded) go(g); else { const ref = new WeakRef(g); waiting.push(() => { const gg = ref.deref(); if (gg) go(gg); }); } return g;
}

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
  const fish2 = fish.clone(), tail2 = tail.clone(); fish2.position.z = tail2.position.z = .06; g.add(fish2, tail2);   /* the same fish on the back of the board, so it reads from both sides */
  g.add(mesh(new THREE.ConeGeometry(.1, .3, 3), '#ffc94d', 0, 1.8, 0), mesh(new THREE.CylinderGeometry(.02, .02, .3, 4), '#fff6e8', 0, 1.65, 0));   /* a gold pennant on top, easy to spot from far */
  g.scale.setScalar(1.3);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(.18, .025, 5, 10, Math.PI * 1.5), clay('#d9b777')); rope.position.set(0, .55, 0); rope.rotation.x = Math.PI / 2; rope.castShadow = true; g.add(rope);
  const out = new THREE.Group(); out.name = g.name; out.add(g); g.name = 'fishing spot stand-in'; return swapIn(out, 'props', 'spotMarker');
}

/* red and white float */
export function bobber(){
  const g = new THREE.Group(); g.name = 'bobber';
  g.add(mesh(new THREE.SphereGeometry(.09, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e5484d', 0, 0, 0));
  g.add(mesh(new THREE.SphereGeometry(.09, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#fff6e8', 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(.015, .015, .16, 5), '#fff6e8', 0, .15, 0));
  return swapIn(g, 'props', 'bobber');
}

const ROD = { wood: '#b07a45', stone: '#9a9a9a', iron: '#b8bec4', copper: '#d9824a', silver: '#e3e8ee', gold: '#ffc94d', diamond: '#5fdcf0' };
/* thicken a rod's shaft about its own (bent) centre line, leaving its length and bend as modelled: the centre at each height is the middle of
   the vertices at that height (the shaft is a ring of vertices per height step) */
function thickenShaft(geo, k){ const pa = geo.attributes.position, rows = new Map(), key = y => Math.round(y * 200);
  for (let i = 0; i < pa.count; i++){ const r = rows.get(key(pa.getY(i))) || { x: 0, z: 0, n: 0 }; r.x += pa.getX(i); r.z += pa.getZ(i); r.n++; rows.set(key(pa.getY(i)), r); }
  for (let i = 0; i < pa.count; i++){ const r = rows.get(key(pa.getY(i))), cx = r.x / r.n, cz = r.z / r.n; pa.setX(i, cx + (pa.getX(i) - cx) * k); pa.setZ(i, cz + (pa.getZ(i) - cz) * k); }
  pa.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); }
/* a rod held in the hand: handle at the origin, tip along +y (lean it in the caller). thick: how much fatter the shaft is drawn than modelled
   (the held rod, Task 10: at phone size the modelled shaft read as a thread, owner review 2026-12-10) */
export function rodModel(mat = 'wood', thick = 1){
  const g = new THREE.Group(), c = ROD[mat] || ROD.wood; g.name = 'rod ' + mat;
  g.add(mesh(new THREE.CylinderGeometry(.03, .04, .3, 6), '#6b4426', 0, .1, 0));
  const shaft = mesh(new THREE.CylinderGeometry(.012, .03, 1.1, 6), c, 0, .8, 0); shaft.rotation.z = -.12; g.add(shaft);
  g.add(mesh(new THREE.CylinderGeometry(.05, .05, .06, 8), '#555a60', .03, .3, .05));
  return swapIn(g, 'rods', 'rod_' + (ROD[mat] ? mat : 'wood'), c => { c.position.y = .06; if (thick !== 1) c.traverse(o => { if (!o.isMesh || !/_shaft$/.test(o.name)) return; thickenShaft(o.geometry, thick);
    /* every tier's shaft is modelled in the same bamboo colour (only reel and rings differ): in the hand the shaft takes on the tier colour so wood..diamond tell apart */
    const ca = o.geometry.attributes.color; if (ca && mat !== 'wood' && ROD[mat]){ const t = new THREE.Color(ROD[mat]), v = new THREE.Color(); for (let i = 0; i < ca.count; i++){ v.setRGB(ca.getX(i), ca.getY(i), ca.getZ(i)).lerp(t, .6); ca.setXYZ(i, v.r, v.g, v.b); } ca.needsUpdate = true; } }); });   /* the model's root is the grip middle: lift it to where the fist closes (userData.g .06) */
}

/* the caught animal as a coloured low-poly stand-in: body ellipsoid, tail cone, eye; head along +x, root at the body centre */
export function fishModel(id){
  const m = part('fish', id); if (m){ const g = new THREE.Group(); g.name = 'fish ' + id; g.add(m); g.userData.model = true; return g; }
  const col = FISH_COLOR[id] || '#9aa7b0', g = new THREE.Group(); g.name = 'fish ' + id;
  const body = mesh(new THREE.SphereGeometry(.5, 8, 6), col); body.scale.set(1, .42, .3); g.add(body);
  const tail = mesh(new THREE.ConeGeometry(.22, .4, 4), col, -.62, 0, 0); tail.rotation.z = Math.PI / 2; tail.scale.z = .35; g.add(tail);
  const fin = mesh(new THREE.ConeGeometry(.12, .25, 3), col, 0, .24, 0); fin.scale.z = .3; g.add(fin);
  g.add(mesh(new THREE.SphereGeometry(.05, 6, 5), '#1c1c1c', .34, .08, .13)); g.add(mesh(new THREE.SphereGeometry(.05, 6, 5), '#1c1c1c', .34, .08, -.13));
  return g;
}

/* Kradok (Task 6 stand-in until models/npc-kradok.glb, Task 10): a blocky ginger tabby cat in a straw brim hat with a teal band,
   cream shirt, teal apron with a cream pocket, a little woven basket at the hip and a hooked J tail. Feet at y=0, faces +z, height `size`.
   userData.standIn tells Npcs to skip the bone animator (it gives him a small idle bob instead). */
export function kradokModel(size = 1.45){
  const g = new THREE.Group(), body = new THREE.Group(); g.name = 'kradok'; g.add(body); body.name = 'kradok body';
  const B = (w, h, d, c, x, y, z) => body.add(mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z));
  const fur = '#D9822B', furD = '#A85A1E', cream = '#F3E2C4', teal = '#2A8F80', tealD = '#1E6B60', straw = '#E8C25A', ink = '#3A1F08';
  [-.13, .13].forEach(x => { B(.2, .14, .26, fur, x, .07, .02); B(.18, .18, .2, tealD, x, .23, 0); });          /* feet and short teal trousers */
  B(.5, .44, .34, cream, 0, .53, 0);                                                                             /* shirt */
  B(.44, .4, .04, teal, 0, .5, .19); B(.2, .1, .02, cream, 0, .44, .215);                                        /* apron and its pocket */
  [-.15, .15].forEach(x => B(.06, .2, .04, teal, x, .78, .17)); B(.52, .06, .36, '#7A4A22', 0, .4, 0);          /* straps, belt */
  B(.16, .14, .12, straw, .28, .4, .1);                                                                          /* the hip basket */
  [-1, 1].forEach(s => { B(.14, .14, .2, cream, s * .32, .68, 0); B(.13, .3, .16, fur, s * .32, .5, .02); });    /* sleeves and arms */
  B(.62, .48, .5, fur, 0, 1.0, 0); B(.36, .18, .06, cream, 0, .9, .26); B(.08, .05, .04, ink, 0, .97, .295);    /* head, muzzle, nose */
  [-.14, .14].forEach(x => { B(.1, .05, .03, ink, x, 1.06, .26); B(.12, .03, .03, furD, x, 1.11, .26); });      /* sleepy half-closed eyes and brows */
  [-1, 1].forEach(s => { B(.03, .05, .2, furD, s * .315, 1.0, 0); B(.03, .05, .2, furD, s * .315, .9, 0); });   /* tabby stripes */
  B(.1, .1, .3, fur, 0, .42, -.3); B(.1, .3, .1, fur, 0, .62, -.42); B(.1, .1, .14, fur, 0, .72, -.37);          /* the hooked J tail */
  const brim = mesh(new THREE.CylinderGeometry(.5, .54, .05, 10), straw, 0, 1.27, 0), crown = mesh(new THREE.CylinderGeometry(.27, .32, .2, 10), straw, 0, 1.39, 0), band = mesh(new THREE.CylinderGeometry(.33, .33, .06, 10), teal, 0, 1.32, 0);
  body.add(brim, crown, band);
  [-1, 1].forEach(s => { const e = mesh(new THREE.ConeGeometry(.1, .24, 4), fur, s * .36, 1.36, 0); e.rotation.set(0, Math.PI / 4, -s * .25); body.add(e); });   /* ears poke up through the brim beside the crown */
  body.scale.setScalar(size / 1.49); g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  g.userData = { standIn: true, bones: {}, def: null, headHW: .31 }; return g;
}

/* Kradok's basket stall (stand-in, Task 9 swaps the GLB): a low bamboo table, two woven baskets (one of bait tubes), a fish sign on a pole. Front is +z. */
export function basketStall(){
  const g = new THREE.Group(); g.name = 'basket stall';
  const bamboo = '#C9A45A', straw = '#E8C25A', strawD = '#B98F38', B = (w, h, d, c, x, y, z) => g.add(mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z));
  B(1.1, .08, .66, straw, 0, .56, 0); B(1.14, .05, .05, strawD, 0, .6, .33); B(1.14, .05, .05, strawD, 0, .6, -.33);
  [[-.5, -.28], [.5, -.28], [-.5, .28], [.5, .28]].forEach(([x, z]) => g.add(mesh(new THREE.CylinderGeometry(.04, .04, .56, 6), bamboo, x, .28, z)));
  B(1, .05, .56, strawD, 0, .16, 0);                                                                             /* the lower shelf */
  g.add(mesh(new THREE.CylinderGeometry(.2, .16, .2, 8, 1, true), straw, -.28, .7, 0, { side: THREE.DoubleSide }));   /* basket of worms */
  g.add(mesh(new THREE.CylinderGeometry(.18, .18, .02, 8), '#8a5a34', -.28, .64, 0));
  B(.4, .16, .3, strawD, .26, .68, .02); ['#e5484d', '#ffc94d', '#2fb39e'].forEach((c, i) => g.add(mesh(new THREE.CylinderGeometry(.04, .04, .14, 6), c, .14 + i * .12, .8, .02)));   /* bait box with tubes */
  g.add(mesh(new THREE.CylinderGeometry(.18, .14, .16, 8, 1, true), straw, .3, .24, 0, { side: THREE.DoubleSide }));   /* a basket on the shelf */
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, 1.3, 5), bamboo, -.55, 1.2, -.3));
  B(.5, .3, .04, '#f3e9d2', -.3, 1.62, -.3);
  const f = mesh(new THREE.ConeGeometry(.08, .24, 4), '#2aa6c8', -.32, 1.62, -.27); f.rotation.z = Math.PI / 2; g.add(f);
  const t = mesh(new THREE.ConeGeometry(.07, .1, 3), '#2aa6c8', -.18, 1.62, -.27); t.rotation.z = -Math.PI / 2; g.add(t);
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); return swapIn(g, 'props', 'basketStall');
}
