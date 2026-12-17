// Farming, in the spirit of Harvest Moon / Stardew Valley: till grass or soil with a hoe (the ground stays,
// it becomes a field), plant seeds, water with the can (the field darkens and dries again later), and the
// crop grows one stage each time it has had enough water. Ripe crops give food and seeds back.
// Growth runs on the room owner's device (or alone); others receive crop states.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING } from '../data/tuning.js';
import { BLOCK } from './voxel.js';
import { clay, shadowAll } from '../fx/materials.js';

const RIPE = 3;
export const CROPS = {
  // part: the part we eat, vitamin: its main vitamin (the first-find card, engine/ui/card-popup.js, crop harvest 2026-12-16)
  // cut: how it is reaped (owner 2026-12-16): 'sickle' crops need a sickle, 'hand' crops are picked by hand (engine/world/harvest.js)
  waterspinach: { group: 'quick', cut: 'sickle', part: 'leafstem', vitamin: 'A', regrow: true, give: 'waterspinach', seeds: 'seeds_waterspinach', color: '#309b64',
    get realDays(){ return TUNING.crops.realDays.waterspinach; },
    fact: { th: 'ผักบุ้งโตในน้ำได้', en: 'Water spinach can grow in water.' } },
  // giant: this crop can come up giant (crop harvest Task 3, spec 3) and has a gold card picture (img/cards/card-<id>-giant.png); carrot now, pumpkin and watermelon later
  carrot: { group: 'garden', cut: 'hand', giant: true, part: 'root', vitamin: 'A', regrow: false, give: 'carrot', seeds: 'seeds', color: '#ff8a2a',
    get realDays(){ return TUNING.crops.realDays.carrot; },
    fact: { th: 'แครอทมีเบตาแคโรทีน ร่างกายเปลี่ยนเป็นวิตามินเอที่ช่วยให้มองเห็นในที่สลัว', en: 'Your body turns beta-carotene in carrots into vitamin A, which helps you see in dim light.' } },
  tomato: { group: 'garden', cut: 'hand', part: 'fruit', vitamin: 'C', regrow: true, give: 'tomato', seeds: 'seeds_tomato', color: '#e24f40',
    get realDays(){ return TUNING.crops.realDays.tomato; },
    fact: { th: 'มะเขือเทศมีวิตามินซีที่ช่วยให้ภูมิคุ้มกันทำงาน', en: 'Tomatoes contain vitamin C, which helps your immune system work.' } },
  corn: { group: 'field', cut: 'sickle', part: 'seed', vitamin: 'B1', regrow: false, give: 'corn', seeds: 'seeds_corn', color: '#f4cd49',
    get realDays(){ return TUNING.crops.realDays.corn; },
    fact: { th: 'แป้งในข้าวโพดให้พลังงานแก่ร่างกาย', en: 'The starch in corn gives your body energy.' } }
};

// Crop models (owner 2026-12-08): bake each stage into one mesh per clay color.
const cropGeometries = new Map(), cropMaterials = new Map();
const green = '#62a82e', lime = '#8dc83b', light = '#acd85c', dark = '#487f29';
const gold = '#ffca38', orange = '#ff882a';
const sparkColor = '#fff3a0';
const sparkOptions = { emissive: '#ffd23f', emissiveIntensity: .6 };
const ripeHeight = { carrot: .82, tomato: .89, corn: 1.25, waterspinach: .58 };

function arrowLeaf(){
  const shape = new THREE.Shape();
  shape.moveTo(0, .5);
  shape.lineTo(-.45, -.32);
  shape.lineTo(-.15, -.2);
  shape.lineTo(0, -.4);
  shape.lineTo(.15, -.2);
  shape.lineTo(.45, -.32);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: .2, bevelThickness: .12, bevelSize: .08, bevelSegments: 1
  }).translate(0, 0, -.1);
}

function archLeaf(){
  const geo = new THREE.SphereGeometry(1, 8, 8), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++){
    const u = (1 - pos.getY(i)) / 2;
    pos.setXYZ(i, u, Math.sin(u * Math.PI * .88) - .22 * u + pos.getZ(i) * .2,
      pos.getX(i) * (1 - .65 * u));
  }
  geo.computeVertexNormals();
  return geo;
}

function hollowStem(){
  const profile = [[.8, -.5], [1, -.43], [1, .43], [.9, .5], [.58, .5],
    [.53, .43], [.53, -.43], [.58, -.5], [.8, -.5]];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 8);
}

const cropShapes = new Map();
function cropShape(name){
  if (!cropShapes.has(name)){
    const shapes = {
      ball: () => new THREE.SphereGeometry(.5, 8, 6),
      box: () => new RoundedBoxGeometry(1, 1, 1, 1, .22),
      smile: () => new THREE.TorusGeometry(.5, .16, 6, 12, Math.PI).rotateZ(Math.PI),
      arrow: arrowLeaf, arch: archLeaf, hollow: hollowStem
    };
    const geo = shapes[name]();
    cropShapes.set(name, geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
  }
  return cropShapes.get(name);
}

function bakeCrop(key, type, stage, giant = false){
  const parts = new Map(), materials = new Map(), pose = new THREE.Object3D();
  function add(shape, color, options){
    pose.updateMatrix();
    if (!parts.has(color)){
      parts.set(color, []);
      materials.set(color, clay(color, options));
    }
    parts.get(color).push(cropShape(shape).clone().applyMatrix4(pose.matrix));
  }
  function part(shape, color, x, y, z, w, h, d, pitch = 0, yaw = 0, roll = 0, options){
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    add(shape, color, options);
  }
  function stem(color, x, y, z, endX, endY, endZ, width, shape = 'box'){
    const delta = new THREE.Vector3(endX - x, endY - y, endZ - z);
    pose.position.set(x + delta.x / 2, y + delta.y / 2, z + delta.z / 2);
    pose.scale.set(width, delta.length(), width);
    pose.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    add(shape, color);
  }
  function sprout(){
    part('box', green, 0, .085, 0, .055, .19, .055);
    for (const side of [-1, 1]){
      part('ball', lime, side * .07, .17, 0, .14, .08, .095, 0, 0, side * .42);
    }
  }

  if (type === 'carrot'){
    if (!stage) sprout();
    else {
      const big = giant && stage === 3, shoulder = big ? .31 : [0, 0, .045, .18][stage];
      if (stage === 2) part('ball', orange, 0, -.018, 0, .18, .126, .17);
      if (stage === 3 && !big) part('box', orange, 0, .055, 0, .27, .25, .25);
      if (big){   /* the giant (Task 3 fix): a round root like its gold card, about two thirds above the soil (y 0): fat body, narrowing lower part, tip */
        part('ball', orange, 0, .17, 0, .3, .3, .3);
        part('ball', orange, 0, .03, 0, .22, .26, .22);
        part('ball', orange, 0, -.07, 0, .11, .16, .11);
      }
      const fronds = stage + 2;
      for (let i = 0; i < fronds; i++){
        const a = i * Math.PI * 2 / fronds, dx = Math.cos(a), dz = Math.sin(a);
        const reach = .18 + stage * .025, height = .26 + stage * .07 - (i % 2) * .08;
        stem(green, 0, shoulder - .015, 0, dx * reach, shoulder + height, dz * reach, .039);
        for (let j = 1; j <= 3; j++){
          const u = .35 + j * .19;
          for (const side of [-1, 1]){
            part('ball', j === 3 ? light : lime, dx * reach * u - dz * side * .035,
              shoulder + height * u, dz * reach * u + dx * side * .035,
              .064, .135, .06, side * .95, -a, -.4);
          }
        }
      }
    }
  } else if (type === 'tomato'){
    if (!stage) sprout();
    else {
      const h = .49 + stage * .07;
      part('box', '#be854a', -.035, h / 2, -.065, .074, h, .071);
      stem(green, 0, 0, .016, 0, h - .09, .016, .065);
      part('box', '#ebc17d', -.018, .18, -.023, .13, .046, .15);
      for (let i = 0; i < stage + 2; i++){
        const a = i * 2.4 + 1.5, dx = Math.cos(a), dz = Math.sin(a);
        const y = h - .16 - (i % 3) * .105;
        stem(green, 0, y - .1, .016, dx * .19, y, dz * .19, .046);
        part('ball', lime, dx * .245, y - .021, dz * .245, .24, .075, .136, 0, -a, -.32);
        for (const side of [-1, 1]){
          part('ball', green, dx * .186 - dz * side * .064, y - .023,
            dz * .186 + dx * side * .064, .155, .069, .091, 0, -a + side * .83, -.28);
        }
      }
      if (stage >= 2){
        const ripe = stage === RIPE, size = ripe ? .177 : .112;
        const fruit = [[-.15, .28, .155], [.13, .20, .19], [.105, .445, .17]];
        for (const [x, y, z] of fruit.slice(0, ripe ? 3 : 2)){
          stem(green, 0, y + .12, .02, x, y + size * .41, z, .032);
          part('ball', ripe ? '#ef392b' : '#91bb3d', x, y, z, size, size * .9, size,
            0, 0, 0, ripe ? { roughness: .35 } : undefined);
          for (let j = 0; j < 3; j++){
            const a = j * Math.PI * 2 / 3;
            part('ball', dark, x + Math.cos(a) * size * .16, y + size * .42,
              z + Math.sin(a) * size * .16, size * .42, .026, .028, 0, -a);
          }
        }
        if (!ripe){
          for (const [x, y] of [[.08, .48], [-.14, .43]]){
            stem(green, 0, y - .085, .016, x, y, .15, .024);
            for (let j = 0; j < 5; j++){
              const a = j * Math.PI * 2 / 5;
              part('ball', gold, x + Math.cos(a) * .043, y + Math.sin(a) * .043,
                .15, .068, .043, .033, 0, 0, a);
            }
            part('ball', light, x, y, .17, .044, .044, .033);
          }
        }
      }
    }
  } else if (type === 'corn'){
    const h = [.22, .52, .76, .91][stage];
    part('box', green, 0, h / 2, 0, .07, h, .07);
    for (let i = 0; i < 2 + stage * 2; i++){
      const y = .055 + i * (h - .12) / (1 + stage * 2);
      const length = stage ? .24 + (i % 3) * .055 : .17;
      part('arch', i % 2 ? lime : green, 0, y, 0, length, stage ? .21 : .15,
        stage ? .072 : .043, 0, i * 2.45, stage ? 0 : .38);
    }
    if (stage >= 2){
      for (const side of [-1, 0, 1]){
        stem(gold, 0, h - .025, 0, side * .105, h + (side ? .12 : .18), 0, .037);
        for (let j = 1; j <= 3; j++){
          part('ball', gold, side * .032 * j, h + j * (side ? .04 : .06), 0, .05, .067, .05);
        }
      }
    }
    if (stage === RIPE){
      stem(green, 0, .31, 0, .13, .46, .095, .06);
      part('ball', gold, .17, .55, .115, .151, .30, .148, 0, 0, -.4);
      for (let row = 0; row < 4; row++){
        for (let j = 0; j < 5; j++){
          const a = j * Math.PI * 2 / 5 + row * .25, y = .46 + row * .057;
          part('box', '#ffdc55', .17 + (y - .55) * .4 + Math.cos(a) * .058, y,
            .115 + Math.sin(a) * .06, .051, .052, .052);
        }
      }
      part('ball', green, .106, .468, .11, .109, .257, .16, 0, 0, .2);
      part('ball', lime, .196, .44, .15, .10, .252, .136, 0, 0, -.63);
    }
  } else {
    const shoots = [2, 4, 6, 9][stage];
    for (let i = 0; i < shoots; i++){
      const a = i * 2.4, dx = Math.cos(a), dz = Math.sin(a);
      const reach = .09 + stage * .033 + (i % 3) * .029;
      const y = .11 + stage * .045 + (i % 3) * .047;
      stem(light, dx * .025, 0, dz * .025, dx * reach, y, dz * reach, .019, 'hollow');
      part('arrow', i % 3 ? lime : '#78c52f', dx * (reach + .032), y + .016,
        dz * (reach + .032), .113 + stage * .017, .15 + stage * .019, .066,
        1.13, Math.PI / 2 - a);
    }
  }

  if (giant && type === 'carrot' && stage === RIPE){   /* the giant's smiling face (owner OK'd 2026-12-16: a face on giant crops only), on the shoulder's front (+z) */
    for (const side of [-1, 1]){
      part('ball', '#3a2214', side * .052, .2, .136, .044, .052, .02);
      part('ball', '#fff8ec', side * .047, .212, .145, .014, .014, .008);
      part('ball', '#ff9a8a', side * .09, .158, .118, .042, .026, .012, 0, side * .55);
    }
    part('smile', '#3a2214', 0, .165, .146, .07, .07, .04);
  }
  const geometries = new Map();
  for (const [color, pieces] of parts){
    geometries.set(color, mergeGeometries(pieces));
    for (const piece of pieces) piece.dispose();
  }
  if (stage === RIPE){
    geometries.set(sparkColor, new THREE.OctahedronGeometry(.06));
    materials.set(sparkColor, clay(sparkColor, sparkOptions));
  }
  cropGeometries.set(key, geometries);
  cropMaterials.set(key, materials);
}

/* a loose copy of a ripe plant (no sparkle), for the first-find lift over the player's head (player.js lift) */
/* the first-find lift's plant (crop harvest 2026-12-17), shared by the player and by friends' copies of him (net.js): a big copy of the ripe plant
   whose middle sits at head top + half its height (never below 1.5 over the root); it pops in at the hold (.25 s) and shrinks out over the last .12 s */
export function liftCrop(id, giant, model, rootY){ const mesh = cropModel(id, giant), box = new THREE.Box3().setFromObject(mesh);
  const top = model ? new THREE.Box3().setFromObject(model).max.y - rootY : 1.45; mesh.scale.setScalar(0);
  return { mesh, giant: !!giant, cropLo: box.min.y, cropH: Math.max(.2, box.max.y - box.min.y), headTop: top > .5 && top < 4 ? top : 1.45 }; }
export function placeLift(L, v, t, dur, show = true){ const m = L.mesh, S = 1.6 * (L.giant ? 1.25 : 1), IN = .25, POP = .12;
  const pin = Math.max(0, Math.min(1, (t - IN) / POP)), pout = Math.max(0, Math.min(1, (dur - t) / POP));
  const back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;   /* ease-out-back: a little overshoot on the pop */
  const k = Math.min(pin < 1 ? back(pin) : 1, pout < 1 ? pout * pout * (3 - 2 * pout) : 1), sc = S * Math.max(0, k);
  m.scale.setScalar(sc); m.visible = sc > .01 && show;
  const mid = Math.max(1.5, L.headTop + L.cropH * S * .5);
  m.position.set(v.x, v.y + mid - (L.cropLo + L.cropH * .5) * sc, v.z); m.rotation.y = t * 1.5; }
export function cropModel(type, giant = false){
  giant = !!giant && !!CROPS[type]?.giant; const key = type + ':' + RIPE + (giant ? ':giant' : ''), g = new THREE.Group();
  if (!cropGeometries.has(key)) bakeCrop(key, type, RIPE, giant);
  for (const [color, geometry] of cropGeometries.get(key)) if (color !== sparkColor) g.add(new THREE.Mesh(geometry, cropMaterials.get(key).get(color)));
  return g;
}

/* the special fertiliser's flecks (crop harvest Task 3, spec 3: vertex colour only): little gold and green crumbs on top of the soil, one shared mesh shape */
let fleckGeo = null, fleckMat = null;
function fleckMesh(){
  if (!fleckGeo){ let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pieces = [], cols = [new THREE.Color('#e8c13a'), new THREE.Color('#9ccc3c'), new THREE.Color('#f4dc6a'), new THREE.Color('#6fae2e')];
    for (let i = 0; i < 18; i++){ const b = new THREE.BoxGeometry(.06 + r() * .04, .02, .06 + r() * .04).toNonIndexed(); b.rotateY(r() * 3); b.translate((r() - .5) * .84, 0, (r() - .5) * .84);
      const c = cols[i % cols.length], n = b.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) c.toArray(a, k * 3); b.setAttribute('color', new THREE.BufferAttribute(a, 3)); b.deleteAttribute('uv'); pieces.push(b); }
    fleckGeo = mergeGeometries(pieces); pieces.forEach(b => b.dispose()); fleckMat = new THREE.MeshLambertMaterial({ vertexColors: true }); }
  const m = new THREE.Mesh(fleckGeo, fleckMat); m.receiveShadow = true; return m;
}
const okKey = k => typeof k === 'string' && /^-?\d+,-?\d+,-?\d+$/.test(k);

export class Farm {
  constructor(game){ this.g = game; this.crops = new Map(); this.wet = new Map(); this.fert = new Map(); this.flecks = new Map(); this.CROPS = CROPS; }
  key(x, y, z){ return x + ',' + y + ',' + z; }
  till(x, y, z){ const W = this.g.world, b = W.get(x, y, z); if ((b !== BLOCK.grass && b !== BLOCK.soil) || W.get(x, y + 1, z)) return false; W.set(x, y, z, BLOCK.farmland); this.g.deco.clear(x, z); return true; }
  water(x, y, z){ const W = this.g.world, b = W.get(x, y, z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet) return false; W.set(x, y, z, BLOCK.farmwet); this.wet.set(this.key(x, y, z), TUNING.crops.wetSec); return true; }
  plant(x, y, z, type, stage = 0, regrowing = false, giant = false){ const W = this.g.world, b = W.get(x, y, z), k = this.key(x, y, z); if ((b !== BLOCK.farmland && b !== BLOCK.farmwet) || this.crops.has(k) || !Object.hasOwn(CROPS, type)) return false;
    const c = { x, y, z, type, stage, t: 0, m: null, regrowing: !!regrowing && stage === RIPE - 1 && CROPS[type].regrow, giant: !!giant && stage >= RIPE && !!CROPS[type].giant }; this.crops.set(k, c); this.draw(c); return true; }
  at(x, y, z){ return this.crops.get(this.key(x, y, z)); }
  ripe(c){ return c.stage >= RIPE; }
  guarded(x, y, z){ return !!this.at(x, y, z)?.giant; }   // a giant plot (crop harvest spec 3): no digging it out, no building on it; only the pull bar takes it
  remove(c){ if (c.m) this.g.scene.remove(c.m); this.crops.delete(this.key(c.x, c.y, c.z)); }
  set(x, y, z, type, stage, regrowing = false, giant = false){
    if (!Object.hasOwn(CROPS, type)) return;
    let c = this.at(x, y, z);
    if (stage < 0){ if (c?.type === type) this.remove(c); return; }
    if (c && c.type !== type){ this.remove(c); c = null; }
    if (!c){ this.plant(x, y, z, type, stage, regrowing, giant); return; }
    regrowing = !!regrowing && stage === RIPE - 1 && CROPS[type].regrow; giant = !!giant && stage >= RIPE && !!CROPS[type].giant;
    if (c.stage === stage && c.regrowing === regrowing && !!c.giant === giant) return;
    Object.assign(c, { stage, regrowing, giant, t: 0 }); this.draw(c);
  }
  draw(c){
    if (c.m) this.g.scene.remove(c.m);
    const W = this.g.world, g = new THREE.Group(), stage = Math.min(c.stage, RIPE), giant = !!c.giant && stage === RIPE;
    const key = c.type + ':' + stage + (giant ? ':giant' : '');
    if (!cropGeometries.has(key)) bakeCrop(key, c.type, stage, giant);
    for (const [color, geometry] of cropGeometries.get(key)){
      const mesh = new THREE.Mesh(geometry, cropMaterials.get(key).get(color));
      if (color === sparkColor){
        mesh.position.y = ripeHeight[c.type];
        mesh.userData.spark = true;
      }
      g.add(mesh);
    }
    if (giant) g.scale.setScalar(TUNING.harvest.giantScale || 2.2);   /* the giant carrot (crop harvest Task 3), with its face (bakeCrop) */
    g.position.copy(W.center(c.x, c.y, c.z)).add(new THREE.Vector3(0, .5, 0)); c.m = shadowAll(g, true, false); this.g.scene.add(c.m);
  }
  // ---- special fertiliser (crop harvest Task 3, spec 3): plot key -> growing rounds left; the soil shows gold-green flecks while it lasts.
  //      Host only: fertilise() applies a sack, rollGiant() is the one roll when a crop ripens, useFert() takes a round off when that crop is harvested or pulled.
  fertWhy(x, y, z){ const b = this.g.world.get(x, y, z), c = this.at(x, y, z);
    if (b !== BLOCK.farmland && b !== BLOCK.farmwet) return 'no'; if ((this.fert.get(this.key(x, y, z)) || 0) > 0) return 'already'; if (c && this.ripe(c)) return 'ripe'; return 'ok'; }   /* a ripe crop has had its roll: the sack would be wasted */
  fertilise(x, y, z, by){ if (this.g.net?.guest) return false; const why = this.fertWhy(x, y, z); this.lastWhy = why; if (why !== 'ok') return false;
    this.setFert(x, y, z, Math.max(1, Math.round(TUNING.harvest.fertiliser.rounds || 1))); this.share(x, y, z, 'fert', null, { by: by || this.g.net?.id }); return true; }
  setFert(x, y, z, n){ const k = this.key(x, y, z), old = this.flecks.get(k); n = Number.isInteger(n) ? Math.max(0, Math.min(99, n)) : 0;
    if (!n){ this.fert.delete(k); if (old){ old.removeFromParent(); this.flecks.delete(k); } return; }
    this.fert.set(k, n); if (old) return; const m = fleckMesh(); m.position.copy(this.g.world.center(x, y, z)).add(new THREE.Vector3(0, .511, 0)); this.g.scene.add(m); this.flecks.set(k, m); }
  useFert(x, y, z){ if (this.g.net?.guest) return; const n = this.fert.get(this.key(x, y, z)) || 0; if (!n) return; this.setFert(x, y, z, n - 1); this.share(x, y, z, 'fert'); }
  clearFert(x, y, z){ if (this.fert.has(this.key(x, y, z))){ this.setFert(x, y, z, 0); this.share(x, y, z, 'fert'); } }
  rollGiant(c){ if (this.g.net?.guest || !CROPS[c.type]?.giant || this.wild(c)) return false; const H = TUNING.harvest, fert = (this.fert.get(this.key(c.x, c.y, c.z)) || 0) > 0;
    c.giant = Math.random() < (fert ? H.giantChanceFert : H.giantChance); return c.giant; }
  // wild crops (island v6's free corn field, owner 2026-12-09): the room says which cells are wild (island-zones.js). They grow one stage every
  // TUNING.zone.cornStageSec on watered soil (cornDryGrow = how fast on dry soil, 0 = only with water); picking takes one back to a young plant (player.js harvest)
  wild(c){ return !!(this.wildAt && this.wildAt(c.x, c.z)); }
  update(dt, t){
    const W = this.g.world, owner = !(this.g.net && this.g.net.guest), cam = this.g.camera?.position;
    for (const c of this.crops.values()){
      const b = W.get(c.x, c.y, c.z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet){ this.remove(c); continue; }
      if (W.get(c.x, c.y + 1, c.z)){ this.remove(c); continue; }
      if (c.m){ c.m.rotation.z = Math.sin(t * 1.5 + c.x) * (c.type === 'corn' ? .025 : .04); c.m.children.forEach(o => { if (o.userData.spark){ o.rotation.y = t * 3; o.position.y += Math.sin(t * 4) * .002; } });
        if (c.giant && cam) c.m.rotation.y = Math.atan2(cam.x - c.m.position.x, cam.z - c.m.position.z); }   /* the giant smiles at whoever looks */
      const wild = this.wild(c), rate = b === BLOCK.farmwet ? 1 : wild ? Math.max(0, TUNING.zone.cornDryGrow || 0) : 0;
      if (owner && rate > 0 && !this.ripe(c)){
        c.t += wild ? dt * rate : Math.min(dt, Math.max(0, this.wet.get(this.key(c.x, c.y, c.z)) ?? dt));
        const C = TUNING.crops, seconds = wild ? Math.max(1, TUNING.zone.cornStageSec) : c.regrowing ? C.regrow[c.type] : C[CROPS[c.type].group] / RIPE;
        const stage = c.stage;
        while (!this.ripe(c) && c.t >= seconds){ c.t -= seconds; c.stage++; }
        if (c.stage !== stage){
          if (this.ripe(c)){ c.t = 0; c.regrowing = false; this.rollGiant(c); }
          this.draw(c); this.g.particles.burst(c.m.position.clone().add(new THREE.Vector3(0, .3, 0)), { color: c.giant ? '#ffd23f' : '#9be07a', n: c.giant ? 14 : 5, speed: 1, up: 1.5, size: .5 });
          this.share(c.x, c.y, c.z, 'crop', c);
        }
      }
    }
    for (const [k, left] of this.wet){ const [x, y, z] = k.split(',').map(Number); if (W.get(x, y, z) !== BLOCK.farmwet){ this.wet.delete(k); continue; }
      const nl = left - dt; if (nl <= 0 && owner){ this.wet.delete(k); W.set(x, y, z, BLOCK.farmland); this.share(x, y, z, 'dry'); } else this.wet.set(k, nl); }
    for (const k of this.fert.keys()){ const [x, y, z] = k.split(',').map(Number), b = W.get(x, y, z); if (b !== BLOCK.farmland && b !== BLOCK.farmwet) this.setFert(x, y, z, 0); }   /* the soil was dug or built over: its fertiliser goes with it */
  }
  share(x, y, z, what, c, extra){ const n = this.g.net; if (n && n.on) n.send({ k: 'farm', x, y, z, w: what, ty: c ? c.type : '', st: c ? c.stage : -1, ...(c?.regrowing && { rg: 1 }), ...(c?.giant && { gi: 1 }), ...(what === 'fert' && { fr: this.fert.get(this.key(x, y, z)) || 0 }), ...extra }); }
  /* crop rows: [x, y, z, type, stage, t, regrowing?, giant?]: the 7th (regrowing) stays where it was; a giant writes it as 0/1 so the 8th can follow */
  save(){ return { crops: [...this.crops.values()].map(c => [c.x, c.y, c.z, c.type, c.stage, c.t, ...(c.regrowing || c.giant ? [c.regrowing ? 1 : 0] : []), ...(c.giant ? [1] : [])]), wet: [...this.wet].map(([k, v]) => [k, v]), fert: [...this.fert] }; }
  load(s){
    if (!s) return;
    for (const [x, y, z, type, stage, t, regrowing, giant] of s.crops || []){
      if (this.plant(x, y, z, type, stage, regrowing === 1 || regrowing === true, giant === 1)) this.at(x, y, z).t = t || 0;
    }
    for (const [k, v] of s.wet || []) this.wet.set(k, v);
    for (const k of [...this.fert.keys()]){ const [x, y, z] = k.split(',').map(Number); this.setFert(x, y, z, 0); }
    for (const row of Array.isArray(s.fert) ? s.fert : []){ if (!Array.isArray(row) || !okKey(row[0])) continue; const [x, y, z] = row[0].split(',').map(Number); this.setFert(x, y, z, row[1]); }
  }
}
