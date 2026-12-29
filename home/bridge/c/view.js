import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tuning } from '../v2/rules.js';
import { LOOK6 } from '../v2/look6.js';
import { DECK_SURFACE } from './show.js';

const PLANK_PITCH = .24;
const MAX_PREVIEW_LENGTH = 4.5;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function colored(geometry, hex) {
  const color = new THREE.Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!geometry.index) return geometry;
  const triangles = geometry.toNonIndexed();
  geometry.dispose();
  return triangles;
}

function box(x, y, z, w, h, depth, color) {
  return colored(new THREE.BoxGeometry(w, h, depth).translate(x, y, z), color);
}

function combine(parts) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

class RopeStrand extends THREE.Curve {
  constructor(z, turns, phase) {
    super();
    this.z = z;
    this.turns = turns;
    this.length = turns * PLANK_PITCH;
    this.phase = phase;
  }

  getPoint(t, target = new THREE.Vector3()) {
    const angle = t * this.turns * Math.PI * 2 + this.phase;
    return target.set((t - .5) * this.length, Math.cos(angle) * .026, this.z + Math.sin(angle) * .026);
  }
}

export function createTrussView(scene, canvas, job) {
  const layer = new THREE.Group(), members = new THREE.Group(), joints = new THREE.Group(), ghosts = new THREE.Group();
  // Match the stage launcher floor, including the wood beneath its rails.
  const halfWidth = Math.max(.4, scene.ballRadius() + .12) + .1;
  const sides = [-halfWidth + .09, halfWidth - .09];
  const front = halfWidth + .045;
  const cache = new Map();
  function memberGeometry(mat, length) {
    // Bucket board and twist counts so pointer motion can reuse the same meshes.
    const count = Math.max(1, Math.round(Math.min(length, MAX_PREVIEW_LENGTH) / PLANK_PITCH));
    const key = mat === 'road' || mat === 'rope' ? mat + count : mat;
    if (cache.has(key)) return cache.get(key);
    const parts = [];
    for (const z of sides) {
      if (mat === 'road') {
        parts.push(box(0, DECK_SURFACE - .19, z, 1, .14, .16, 0x925528));
      } else if (mat === 'wood') {
        parts.push(colored(new RoundedBoxGeometry(1, .21, .17, 1, .035).translate(0, 0, z), 0xb8753d));
      } else if (mat === 'iron') {
        parts.push(box(0, 0, z, 1, .22, .065, 0x738093));
        for (const y of [-.105, .105]) parts.push(box(0, y, z, 1, .045, .18, 0x9ba7b4));
        for (const x of [-.38, .38]) for (const face of [-1, 1]) {
          const stud = new THREE.CylinderGeometry(.030, .033, .024, 6).rotateX(Math.PI / 2);
          parts.push(colored(stud.translate(x, 0, z + face * .041), 0xc1ccd5));
        }
      } else if (mat === 'rope') {
        for (const [phase, color] of [[0, 0xd1a364], [Math.PI, 0xf0ca87]]) {
          const strand = new RopeStrand(z, count, phase);
          const tube = new THREE.TubeGeometry(strand, count * 8, .025, 5, false);
          parts.push(colored(tube.scale(1 / strand.length, 1, 1), color));
        }
      }
    }
    if (mat === 'road') {
      for (let i = 0; i < count; i++) {
        const halfGap = .0215 / count;
        const left = i / count - .5 + (i > 0 ? halfGap : 0);
        const right = (i + 1) / count - .5 - (i < count - 1 ? halfGap : 0);
        parts.push(box((left + right) / 2, DECK_SURFACE - .06, 0, right - left, .12, 2 * halfWidth,
          i % 2 ? 0xcf9357 : 0xe2ae72));
      }
    }
    const geometry = combine(parts);
    cache.set(key, geometry);
    return geometry;
  }

  function jointGeometry(anchor) {
    const parts = anchor ? [] : [box(0, 0, 0, .095, .095, 2 * sides[1], 0xa76e42)];
    for (const side of [-1, 1]) {
      const plate = new THREE.CylinderGeometry(.145, .145, .075, 6).rotateX(Math.PI / 2);
      const cap = new THREE.CylinderGeometry(.058, .063, .035, 6).rotateX(Math.PI / 2);
      parts.push(colored(plate.translate(0, 0, side * (halfWidth + .007)), 0xe98635));
      parts.push(colored(cap.translate(0, 0, side * (halfWidth + .054)), 0xffc17b));
    }
    return combine(parts);
  }

  const hardware = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  const rivet = new THREE.MeshStandardMaterial({ color: 0xe1b183, roughness: .7 });
  const draftMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc5e6ff, opacity: .58, transparent: true, depthWrite: false });
  const jointGeo = jointGeometry(false), anchorGeo = jointGeometry(true);
  const material = (color, emissive = 0, emissiveIntensity = 1) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, color, roughness: .81, emissive, emissiveIntensity });
  const normal = material(0xffffff), selectedMat = material(0xffffff, 0x6a420f);
  const slack = material(0xe3ded3), selectedSlack = material(0xe3ded3, 0x6a420f);
  const brokenMat = material(0xff4266, 0x8e1424);
  const flashMats = Array.from({ length: 12 }, (_, i) => material(0xff4266, 0x8e1424, .6 + 1.3 * i / 11));
  const splitMat = material(0xff385c, 0x62121b);
  // v6: load shown as a traffic light (owner 2026-12-10): green = easy, yellow = coping, red = close to breaking.
  const LOAD_LIGHT = (i) => i / 12 < .6 ? 0x4CB85A : i / 12 < .85 ? 0xFFC94D : 0xE5484D;
  const forces = [0x408bff, 0xffa34d].map(hex => [0, 0x6a420f].map(glow =>
    Array.from({ length: 13 }, (_, i) => LOOK6 ? material(LOAD_LIGHT(i), glow || LOAD_LIGHT(i), glow ? 1 : .5) : material(new THREE.Color(hex).multiplyScalar(1 - i / 12 * .45), glow))));
  const pulleyGeo = new THREE.TorusGeometry(.18, .046, 8, 20);
  const bars = new Map(), bolts = new Map(), points = new Map();
  const labels = document.createElement('div');
  labels.className = 'c-force-labels';
  const dragLabels = document.createElement('div');
  dragLabels.className = 'c-force-labels';
  const chip = document.createElement('span');
  chip.style.padding = '0 7px';
  chip.hidden = true;
  dragLabels.append(chip);
  canvas.after(labels, dragLabels);

  const X = x => x - .5, Y = y => y + job.cfg.HL - .5;
  const project = p => scene.worldToScreen(X(p.x), Y(p.y), front);
  function position(mesh, a, b, scale = 1) {
    mesh.position.set(X((a.x + b.x) / 2), Y((a.y + b.y) / 2), 0);
    mesh.scale.set(Math.hypot(b.x - a.x, b.y - a.y) * scale, scale, scale);
    mesh.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const step = tuning().c.grid || .5;
  const lines = [];
  for (let x = 0; x <= job.gap; x += step) lines.push(X(x), Y(job.minY), front - .14, X(x), Y(job.maxY), front - .14);
  for (let y = job.minY; y <= job.maxY; y += step) lines.push(X(0), Y(y), front - .14, X(job.gap), Y(y), front - .14);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x146b99, transparent: true, opacity: .23, depthWrite: false }));
  layer.add(grid, ghosts, members, joints);
  scene.attach(layer);
  const preview = new THREE.Mesh(memberGeometry('wood', 1), draftMat);
  preview.visible = false;
  // drawn after the transparent backdrop plate and water (it writes no depth, so anything drawn later would cover it)
  preview.renderOrder = 12;
  layer.add(preview);
  if (job.towers) {
    const postGeo = new RoundedBoxGeometry(.23, job.towers + .5, .24, 1, .045);
    const footGeo = new RoundedBoxGeometry(.43, .24, .34, 1, .045);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xa76538, roughness: .88 });
    for (const x of [0, job.gap]) for (const z of sides) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(X(x), Y(job.towers / 2 - .21), z);
      post.castShadow = true;
      const foot = new THREE.Mesh(footGeo, rivet);
      foot.position.set(X(x), Y(0), z);
      layer.add(post, foot);
    }
  }
  if (job.hinge) for (const z of sides) {
    const pulley = new THREE.Mesh(pulleyGeo, rivet);
    pulley.position.set(X(0), Y(job.hinge.height), z);
    layer.add(pulley);
  }

  let build, force = {}, selected, broken, pieces = [], sag = 0, lift = null, liftTip = null, angle = 0, inspect = false;
  let popMesh = null, popTime = 0;
  const raisedTip = { x: 0, y: 0 };
  const firstBreak = { x: 0, y: 0 }, secondBreak = { x: 0, y: 0 };

  function beamMesh(b, style = normal) {
    const mesh = new THREE.Mesh(memberGeometry(b.mat, b.length), style);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function sync(next) {
    popMesh = null;
    members.clear(); joints.clear(); bars.clear(); bolts.clear(); points.clear();
    for (const mesh of pieces) layer.remove(mesh);
    pieces = [];
    build = next;
    for (const b of build.beams) {
      const mesh = beamMesh(b);
      bars.set(b.id, mesh); members.add(mesh);
    }
    for (const j of build.joints) {
      const mesh = new THREE.Mesh(j.anchor ? anchorGeo : jointGeo, hardware);
      bolts.set(j.id, mesh); joints.add(mesh);
      points.set(j.id, { x: j.x, y: j.y });
    }
    draw();
  }

  function updatePoints() {
    for (const j of build.joints) {
      const point = points.get(j.id);
      point.x = j.x;
      point.y = j.y;
      if (j.id === liftTip) {
        raisedTip.x = j.x * Math.cos(angle);
        raisedTip.y = j.x * Math.sin(angle);
      } else if (!j.anchor) {
        point.x += sag * .12;
        point.y -= sag * (.6 + .15 * (j.x % 2));
      }
    }
  }

  function draw() {
    if (!build) return;
    updatePoints();
    let failedBeam;
    for (const b of build.beams) {
      const mesh = bars.get(b.id), use = force[b.id], chosen = b.id === selected;
      const swings = lift && (b.id === lift.beam || b.id === lift.rope);
      const a = swings && b.a === liftTip ? raisedTip : points.get(b.a);
      const c = swings && b.b === liftTip ? raisedTip : points.get(b.b);
      mesh.material = chosen ? selectedMat : normal;
      if (use?.sign === 'tension' || use?.sign === 'compression') {
        mesh.material = forces[Number(use.sign === 'compression')][Number(chosen)][Math.round(Math.min(1, use.ratio) * 12)];
      }
      if (use?.sign === 'slack') mesh.material = chosen ? selectedSlack : slack;
      if (use?.ratio > 1) mesh.material = brokenMat;
      mesh.visible = !(b.id === broken && sag > 0);
      if (b.id === broken) {
        failedBeam = b;
        mesh.material = brokenMat;
        if (sag > 0 && pieces.length) {
          const x = (a.x + c.x) / 2, y = (a.y + c.y) / 2;
          firstBreak.x = mix(a.x, x, .91); firstBreak.y = y - sag * .34;
          secondBreak.x = mix(c.x, x, .91); secondBreak.y = y - sag * .58;
          position(pieces[0], a, firstBreak);
          position(pieces[1], secondBreak, c);
        }
      }
      position(mesh, a, c, mesh === popMesh ? popScale() : 1);
    }
    for (const j of build.joints) {
      const mesh = bolts.get(j.id), point = j.id === liftTip ? raisedTip : points.get(j.id);
      // Pull bank plates slightly into the opening so the face does not hide them.
      const inset = j.anchor && !j.rock && j.y <= 0 ? (j.x === 0 ? .045 : -.045) : 0;
      mesh.position.set(X(point.x) + inset, Y(point.y), 0);
      if (!j.anchor && (failedBeam?.a === j.id || failedBeam?.b === j.id)) {
        mesh.position.y += Math.sin(Math.min(1, sag) * Math.PI) * .35;
      }
    }
  }

  function popScale() {
    const t = Math.min(1, popTime / .15);
    return .93 + .07 * smooth(t) + .15 * Math.sin(t * Math.PI);
  }
  function tick(dt) {
    if (!popMesh) return;
    popTime += dt;
    const scale = popScale();
    popMesh.scale.multiplyScalar(scale / popMesh.scale.y);
    if (popTime >= .15) popMesh = null;
  }
  function showLabels(safe, exclusions = []) {
    labels.replaceChildren();
    if (!inspect || !build) return;
    const used = [];
    for (const b of build.beams) {
      if (!force[b.id]) continue;
      const a = project(points.get(b.a)), c = project(points.get(b.b));
      const text = Math.round(force[b.id].ratio * 100) + '%';
      const width = Math.max(42, text.length * 10 + 12);
      if (Math.hypot(a.x - c.x, a.y - c.y) < width) continue;
      const left = (a.x + c.x - width) / 2, top = (a.y + c.y) / 2 - 13;
      if (left < safe.l || left + width > safe.r || top < safe.t || top + 26 > safe.b) continue;
      if (exclusions.some(r => r && left < r.r && left + width > r.l && top < r.b && top + 26 > r.t)) continue;
      if (used.some(r => left < r.left + r.width + 3 && left + width > r.left - 3 && Math.abs(top - r.top) < 29)) continue;
      used.push({ left, top, width });
      const label = document.createElement('span');
      label.textContent = text;
      Object.assign(label.style, { left: left + 'px', top: top + 'px', width: width + 'px' });
      labels.append(label);
    }
  }
  function snap(id) {
    broken = id;
    const beam = build.beams.find(b => b.id === id);
    if (!beam) return;
    for (const mesh of pieces) layer.remove(mesh);
    pieces = [beamMesh(beam, splitMat), beamMesh(beam, splitMat)];
    for (const mesh of pieces) {
      mesh.visible = false; layer.add(mesh);
    }
    draw();
  }

  return {
    sync, project, showLabels, snap, tick,
    pop(id) {
      if (popMesh) popMesh.scale.multiplyScalar(1 / popMesh.scale.y);
      popMesh = bars.get(id);
      popTime = 0;
      if (popMesh) popMesh.scale.multiplyScalar(popScale());
    },
    highlight(id) { broken = id; draw(); },
    flash(t) {
      const mesh = bars.get(broken);
      if (mesh) mesh.material = flashMats[Math.round(11 * Math.abs(Math.sin(t * 2 * Math.PI)))];
    },
    setBuildMode(on) { grid.visible = on; },
    setForce(values, goggles) { force = values; inspect = goggles; draw(); },
    setSelection(id) { selected = id; draw(); },
    setSag(t) { sag = t; for (const p of pieces) p.visible = sag > 0; draw(); },
    setLift(which, progress) {
      if (which && !liftTip) {
        const deck = build.beams.find(b => b.id === which.beam);
        liftTip = points.get(deck.a).x > 0 ? deck.a : deck.b;
      }
      lift = which;
      angle = which ? which.angle * Math.PI / 180 * smooth(progress) : 0;
      if (!which) liftTip = null;
      draw();
    },
    clear() { broken = null; sag = 0; lift = null; liftTip = null; angle = 0; force = {}; for (const p of pieces) p.visible = false; draw(); },
    point(x, y) { const p = scene.pointAtScreen(x, y, front); return p && { x: p.x + .5, y: p.y - Y(0) }; },
    preview(a, b, mat, quote, screen) {
      const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
      preview.visible = length > .001;
      chip.hidden = !preview.visible || !quote;
      if (!preview.visible) return;
      preview.geometry = memberGeometry(mat, length);
      position(preview, a, b);
      if (!chip.hidden) {
        chip.textContent = quote;
        const left = Math.min(innerWidth - chip.offsetWidth - 6, screen.x + 14);
        chip.style.left = Math.max(6, left) + 'px';
        chip.style.top = Math.max(6, screen.y - 34) + 'px';
      }
    },
    sketch(layout) {
      ghosts.clear();
      for (const [x, y, u, v, mat] of layout || []) {
        const mesh = new THREE.Mesh(memberGeometry(mat, Math.hypot(u - x, v - y)), draftMat);
        position(mesh, { x, y }, { x: u, y: v }); mesh.renderOrder = 12; ghosts.add(mesh);
      }
    },
    failureShown: () => broken || null,
  };
}
