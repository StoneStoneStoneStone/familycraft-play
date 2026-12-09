const mix = (a, b, t) => a + (b - a) * t;
const clamp = value => Math.max(0, Math.min(1, value));
const attackStates = new Set(['telegraph', 'bone', 'boneReturn', 'spin', 'dizzy', 'summon']);
export const auraAttack = state => attackStates.has(state);

export class BossAuraParticles {
  constructor(tuning, random = Math.random){
    this.tuning = tuning;
    this.random = random;
    this.smoke = this.pool(tuning.auraSmokeCountMin, tuning.auraSmokeCountMax);
    this.embers = this.pool(tuning.auraEmberCountMin, tuning.auraEmberCountMax);
    this.smokeOpacity = 1;
    this.active = false;
  }

  pool(min, max){
    const count = this.tuning.on ? Math.round(this.range(min, max)) : 0;
    return Array.from({ length: count }, () => ({ life: 0, age: 0, opacity: 0, size: 0, x: 0, y: 0, z: 0, progress: 0 }));
  }

  range(min, max){
    return mix(min, max, this.random());
  }

  birth(p, ember, offset){
    const T = this.tuning;
    p.life = ember ? this.range(T.auraEmberLifeMin, T.auraEmberLifeMax) : this.range(T.auraSmokeLifeMin, T.auraSmokeLifeMax);
    p.age = offset * p.life;
    // Leave a gap in each third of the emitter ring.
    const sector = this.range(0, 3);
    p.angle = (Math.floor(sector) + (sector % 1) * T.auraArcCoverage) * (2 * Math.PI / 3);
    p.turn = this.range(T.auraTurnMin, T.auraTurnMax) * Math.PI / 180;
    p.radius = this.range(T.auraRadiusMin, T.auraRadiusMax);
    p.startY = this.range(T.auraEmitterMin, T.auraEmitterMax);
    p.rise = ember ? this.range(T.auraEmberRiseMin, T.auraEmberRiseMax) : this.range(T.auraSmokeRiseMin, T.auraSmokeRiseMax);
    p.startSize = ember ? this.range(T.auraEmberSizeMin, T.auraEmberSizeMax) : this.range(T.auraSmokeStartMin, T.auraSmokeStartMax);
    p.endSize = ember ? p.startSize : this.range(T.auraSmokeEndMin, T.auraSmokeEndMax);
    p.peak = ember ? this.range(T.auraEmberAlphaMin, T.auraEmberAlphaMax) : this.range(T.auraSmokeAlphaMin, T.auraSmokeAlphaMax);
  }

  advance(pool, ember, dt){
    const T = this.tuning;
    for (let i = 0; i < pool.length; i++){
      const p = pool[i];
      if (!this.active) this.birth(p, ember, i / pool.length);
      else {
        p.age += dt;
        if (p.age >= p.life) this.birth(p, ember, 0);
      }
      const u = p.progress = p.age / p.life;
      p.size = mix(p.startSize, p.endSize, u);
      const y = p.startY + p.rise * p.age;
      // Clamp the full quad, including its corners at oblique camera angles.
      const top = T.auraWaist - p.size / Math.SQRT2;
      p.y = Math.min(y, top);
      const angle = p.angle + p.turn * p.age;
      const radius = p.radius + T.auraSpread * p.age;
      p.x = Math.cos(angle) * radius;
      p.z = Math.sin(angle) * radius;
      const fade = clamp((top - y) / T.auraHeightFade);
      p.opacity = p.peak * Math.sin(Math.PI * u) * fade * (ember ? 1 : this.smokeOpacity);
    }
  }

  clear(){
    if (!this.active) return;
    for (const p of this.smoke) p.opacity = p.life = 0;
    for (const p of this.embers) p.opacity = p.life = 0;
    this.smokeOpacity = 1;
    this.active = false;
  }

  step(dt, visible, attack){
    if (!visible || !this.tuning.on){
      this.clear();
      return;
    }
    const dim = this.tuning.auraAttackAlpha;
    const step = (1 - dim) * dt / this.tuning.auraDimSec;
    this.smokeOpacity = attack ? Math.max(dim, this.smokeOpacity - step) : Math.min(1, this.smokeOpacity + step);
    this.advance(this.smoke, false, dt);
    this.advance(this.embers, true, dt);
    this.active = true;
  }
}
