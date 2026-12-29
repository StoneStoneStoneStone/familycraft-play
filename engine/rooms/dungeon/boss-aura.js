import * as THREE from 'three';
import { BossAuraParticles, smokeRearShift } from './boss-aura-logic.js';
import { TUNING } from '../../data/tuning.js';

function auraTexture(ember){
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const lobes = ember ? [[32, 32, 28, 1]] :
    [[29, 31, 27, .85], [19, 34, 17, .55], [32, 19, 17, .65], [43, 36, 18, .75], [33, 45, 16, .55]];
  for (const [x, y, radius, alpha] of lobes){
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,' + alpha + ')');
    gradient.addColorStop(.45, 'rgba(255,255,255,' + alpha * .65 + ')');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return new THREE.CanvasTexture(canvas);
}

export class BossAura {
  constructor(parent, tuning){
    this.cameraSide = new THREE.Vector3();
    this.particles = new BossAuraParticles(tuning);
    this.smokeColor = new THREE.Color(tuning.auraSmokeColor);
    this.root = new THREE.Group();
    this.root.name = 'Bone Bud aura';
    this.root.visible = false;
    parent.add(this.root);
    this.smoke = this.sprites(this.particles.smoke, false);
    this.embers = this.sprites(this.particles.embers, true);
  }

  sprites(pool, ember){
    if (!pool.length) return [];
    const map = auraTexture(ember);
    return pool.map((_, i) => {
      const material = new THREE.SpriteMaterial({
        map, color: ember ? (i % 2 ? '#FFC94D' : '#F29B35') : this.smokeColor,
        transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
        blending: ember ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      const sprite = new THREE.Sprite(material);
      // Three sorts identical render orders by camera depth. Floor attack decals draw after this pass.
      sprite.renderOrder = -1;
      if (!ember) material.rotation = i * Math.PI * (3 - Math.sqrt(5));
      sprite.visible = false;
      this.root.add(sprite);
      return sprite;
    });
  }

  drawPool(pool, sprites, clearance){
    for (let i = 0; i < pool.length; i++){
      const p = pool[i], sprite = sprites[i];
      sprite.visible = p.opacity > 0;
      if (!sprite.visible) continue;
      sprite.position.set(p.x, p.y, p.z);
      if (clearance !== undefined){
        const { x, z } = this.cameraSide;
        sprite.position.addScaledVector(this.cameraSide, -smokeRearShift(p, x, z, clearance));
      }
      sprite.scale.setScalar(p.size);
      sprite.material.opacity = p.opacity;
    }
  }

  update(dt, model, height, visible, attack){
    this.particles.step(dt, visible, attack, height, this.bodyHalfWidth);
    this.root.visible = this.particles.active;
    if (!this.root.visible) return;
    this.root.position.copy(model.position);
    this.root.scale.setScalar(height);
    // Keep the whole smoke quad on the far side of the boss footprint.
    this.camera.getWorldPosition(this.cameraSide);
    this.root.parent.worldToLocal(this.cameraSide).sub(model.position);
    this.cameraSide.y = 0;
    if (this.cameraSide.lengthSq() === 0) this.cameraSide.z = 1;
    this.cameraSide.normalize();
    const clearance = (this.bodyHalfWidth + this.particles.tuning.auraBodyGap) / height;
    // dark smoke puffs read as muddy dots over the boss (owner 2026-12-16): off unless TUNING.bossAura.smokeOn
    if (TUNING.bossAura.smokeOn) this.drawPool(this.particles.smoke, this.smoke, clearance);
    else this.smoke.forEach(s => { s.visible = false; });
    this.drawPool(this.particles.embers, this.embers);
  }

  clear(){
    this.root.visible = false;
    this.particles.clear();
  }
}
