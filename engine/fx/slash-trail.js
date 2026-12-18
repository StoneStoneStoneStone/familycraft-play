import * as THREE from 'three';
import { arcBands, projectedRadius, BladeHistory, crescentFrame, cutPlane, releaseFade, sampleFade, strokeStyle } from './slash-logic.js';

const ink = new THREE.Color('#3A1F08'), cream = new THREE.Color('#F5E6D3');
const colors = [cream, cream, new THREE.Color('#FFC94D'), new THREE.Color('#A96D32'), cream];
const stride = colors.length * 2;
function mesh(scene, n, indices, vertexColors){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  if (vertexColors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(indices);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors, color:vertexColors ? 0xffffff : cream,
    transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, fog:false }));
  m.material.forceSinglePass = true;
  m.frustumCulled = m.visible = false;
  m.userData.softChar = true; // Keep the strips out of the painterly world filter.
  scene.add(m);
  return m;
}

const segments = 64, arcStride = 12;
function overlay(m, order){
  m.material.depthTest = false;
  m.renderOrder = order;
  return m;
}

function crescent(scene){
  const indices = [];
  // Main and parallel arcs, each with separate Ink, Sun and Cream strips.
  for (let j = 0; j < segments*arcStride; j += 2)
    indices.push(j,j+1,j+arcStride, j+1,j+arcStride+1,j+arcStride);
  return overlay(mesh(scene, (segments+1)*arcStride, indices, true), 990);
}

const bands = [ink, colors[2], cream];
function shapeArc(m, c, split, plane, opacity, outline = c.thickness*c.inkWidth, flat = 1){
  const { position, color } = m.geometry.attributes, edges = [];
  const sweep = THREE.MathUtils.degToRad(c.sweepDeg), diagonal = THREE.MathUtils.degToRad(c.diagonalDeg);
  for (let i = 0; i <= segments; i++){
    const u = i/segments, angle = (u-.5)*sweep;
    const theta = plane === 'diagonal' ? -diagonal-angle : angle;
    const x = -Math.sin(theta), y = Math.cos(theta);
    // Compensate for the tilted ellipse along the normal to the edge.
    const line = outline*Math.hypot(x,y/flat);
    for (let echo = 0; echo <= 1; echo++){
      const radius = split ? c.chargedRadius + echo*c.parallelGap : c.radius;
      const width = c.thickness*Math.sqrt(u)*(echo ? (split ? c.parallelWidth : 0) : 1);
      arcBands(width,c,line,edges);
      for (let j = 0; j < 6; j++){
        const band = j>>1, k = i*arcStride+echo*6+j, col = bands[band];
        const r = radius-edges[band+(j&1)];
        position.setXYZ(k,x*r,y*r,0);
        color.setXYZW(k,col.r,col.g,col.b,band ? opacity : 1);
      }
    }
  }
  position.needsUpdate = color.needsUpdate = true;
}

const wedges = 6, starPoints = 8, burstVertices = (wedges+starPoints)*6;
function shapeBurst(m, c, travel){
  const { position, color } = m.geometry.attributes;
  let k = 0;
  for (const col of [ink, cream]){
    const pad = col === ink ? c.outline : 0;
    function point(angle, r, side = 0){
      const x = Math.cos(angle), y = Math.sin(angle);
      position.setXYZ(k, x*r-y*side, y*r+x*side, 0);
      color.setXYZW(k++, col.r,col.g,col.b,1);
    }
    for (let i = 0; i < wedges; i++){
      const angle = (i+.5)*2*Math.PI/wedges, d = c.rayGap+travel, w = c.rayWidth/2+pad;
      point(angle,d-pad,w);
      point(angle,d-pad,-w);
      point(angle,d+c.rayLength+pad);
    }
    for (let i = 0; i < starPoints; i++){
      point(0,0);
      for (let j = i; j <= i+1; j++) point(j*2*Math.PI/starPoints, c.starRadius*(j%2 ? c.starInset : 1)+pad);
    }
  }
  position.needsUpdate = color.needsUpdate = true;
}

// One reusable set per attacking animator. Each band has its own boundary
// vertices so the paper edges stay sharp even as the strip narrows.
export class SlashTrail {
  constructor(scene, cfg){
    this.cfg = cfg;
    const n = Math.max(2, Math.round(cfg.samples)), indices = [];
    this.history = new BladeHistory(n);
    for (let j = 0; j < (n - 1) * stride; j += 2)
      indices.push(j, j+1, j+stride, j+1, j+stride+1, j+stride);
    this.ribbon = mesh(scene, n * stride, indices, true);
    this.arc = crescent(scene);
    this.rays = overlay(mesh(scene, burstVertices, Array.from({ length:burstVertices }, (_, i) => i), true), 991);
    this.v = new THREE.Vector3();
    this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  }
  update(dt, a, blade){
    const h = this.history, c = this.cfg;
    if (this.rays.visible){
      this.rayAge += dt * 1000;
      this.rays.visible = this.rayAge < c.rayMs;
      shapeBurst(this.rays,c,c.burstTravel*this.rayAge/c.rayMs);
      this.rays.material.opacity = this.style.opacity;
    }
    if (blade && a !== this.action){
      h.clear();
      this.action = a;
      this.style = strokeStyle(a, c, this.motion?.matches);
      this.calm = !!this.motion?.matches;
      this.plane = cutPlane(a);
      this.back = false;
    }
    if (blade){
      this.arcMs = a.contactPhase != null ? (a.phase-a.contactPhase)*a.dur*1000 : a.t*1000-(a.at*1000 || c.legacyContactMs);
      h.push(blade.tip, this.v.copy(blade.tip).lerp(blade.fist, c.width));
      this.recovery = a.id ? Math.max(0, a.dur - a.t) * 1000 : 0;
      this.age = 0;
    } else if (h.count){
      this.age += dt * 1000;
      this.arcMs += dt * 1000;
    }
    if (!h.count) return;
    this.fade = releaseFade(this.age, this.recovery, this.style.lifeMs);
    if (this.fade >= 1){
      h.clear();
      this.action = null;
      this.arc.visible = this.ribbon.visible = false;
      return;
    }
    if (a === this.action && a.crit && !this.style.split) this.impact(false);
    if (this.model?.parent) this.drawArc();
    this.draw();
  }
  drawArc(){
    const c = this.cfg, m = this.arc, f = crescentFrame(this.arcMs, c, this.calm);
    m.visible = f.opacity > 0;
    if (!m.visible) return;
    m.geometry.setDrawRange(0, Math.round(segments*f.wipe)*arcStride*3);
    shapeArc(m,c,this.style.split,this.plane,f.opacity,c.thickness*c.inkWidth*f.opacity);
    m.scale.setScalar(f.scale);
    const root = this.model.parent;
    root.getWorldPosition(m.position);
    m.position.y += this.model.userData.H*c.chest;
    root.getWorldQuaternion(m.quaternion);
    m.translateZ(c.forward);
    if (this.plane === 'horizontal') m.rotateX(THREE.MathUtils.degToRad(90-c.tiltDeg));
    else if (this.plane === 'vertical') m.rotateZ(Math.PI/2);
    else m.scale.x *= -1;
  }
  // Project feet and crown separately so pitch and perspective affect the
  // measured height. The local billboard pivots at the actual chest.
  present(camera, viewport = globalThis.innerHeight){
    const m = this.arc, c = this.cfg;
    if (!m.visible) return;
    const f = crescentFrame(this.arcMs,c,this.calm), H = this.model.userData.H;
    this.model.parent.getWorldPosition(m.position);
    const feet = this.v.copy(m.position).project(camera).y;
    m.position.y += H;
    const height = Math.abs(this.v.copy(m.position).project(camera).y-feet)*viewport/2;
    m.position.y -= H*(1-c.chest);
    const depth = -this.v.copy(m.position).applyMatrix4(camera.matrixWorldInverse).z;
    if (!(depth > 0 && height > 0)){ m.visible = false; return; }
    const split = this.style.split, outer = split ? c.chargedRadius+c.parallelGap : c.radius;
    const px = projectedRadius(height,viewport,split,f.scale,c)/outer;
    const size = px*2*depth/(viewport*camera.projectionMatrix.elements[5]);
    const tilt = Math.asin(Math.abs(camera.matrixWorld.elements[9])) + THREE.MathUtils.degToRad(c.tiltDeg);
    const flat = this.plane === 'horizontal' ? Math.sin(tilt) : 1;
    m.quaternion.copy(camera.quaternion);
    if (this.plane === 'vertical') m.rotateZ(-Math.PI/2);
    m.scale.set(this.plane === 'vertical' ? -size : size, size*flat, 1);
    shapeArc(m,c,split,this.plane,f.opacity,c.outlinePx*f.opacity/px,flat);
  }
  impact(back, camera){
    if (!this.history.count || (back && this.back)) return;
    this.style = strokeStyle({ crit:true }, this.cfg, this.motion?.matches);
    if (this.model?.parent) this.drawArc();
    this.draw();
    if (!back) return;
    this.back = true;
    const r = this.rays, c = this.cfg;
    r.position.copy(this.history.at(this.history.count - 1).tip);
    r.quaternion.copy(camera.quaternion);
    shapeBurst(r,c,0);
    this.rayAge = 0;
    r.material.opacity = this.style.opacity;
    r.visible = true;
  }
  draw(){
    const h = this.history, c = this.cfg, s = this.style, n = Math.min(h.count, s.samples);
    this.ribbon.visible = n > 1;
    if (n < 2) return;
    const g = this.ribbon.geometry, { position, color } = g.attributes;
    const edge = [0, c.inkWidth, c.inkWidth+c.creamWidth, 1-c.brassWidth, 1,
      -c.echoGap, -c.echoGap-(s.split ? c.echoWidth : 0)];
    for (let i = 0; i < n; i++){
      const { tip, inner } = h.at(h.count-n+i);
      const alpha = s.opacity * sampleFade(i, n, this.fade);
      const taper = Math.sqrt(i / (n-1)) * s.width / (c.width || 1);
      for (let j = 0; j < stride; j++){
        const band = j >> 1, k = i*stride+j, col = colors[band];
        const u = edge[band + (j & 1) + (band === 4 ? 1 : 0)];
        const v = this.v.copy(tip).lerp(inner, taper * u);
        position.setXYZ(k, v.x, v.y, v.z);
        color.setXYZW(k, col.r, col.g, col.b, alpha);
      }
    }
    g.setDrawRange(0, (n-1)*stride*3);
    position.needsUpdate = color.needsUpdate = true;
  }
  dispose(){
    for (const m of [this.ribbon, this.arc, this.rays]){
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
