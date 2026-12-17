// Fixed storage, indexed oldest first. The animator reuses its scratch vectors.
export class BladeHistory {
  constructor(size){
    this.slots = Array.from({ length:size }, () => ({ tip:{}, inner:{} }));
    this.clear();
  }
  clear(){ this.start = this.count = 0; }
  at(i){ return this.slots[(this.start + i) % this.slots.length]; }
  push(tip, inner){
    const slot = this.at(this.count);
    for (const k of ['x','y','z']){ slot.tip[k] = tip[k]; slot.inner[k] = inner[k]; }
    if (this.count < this.slots.length) this.count++;
    else this.start = (this.start + 1) % this.slots.length;
  }
}

export function sampleFade(i, count, age){
  return count < 2 ? 0 : i / (count - 1) * Math.max(0, 1 - age);
}

export function weaponSwing(a, item){
  if (!a || !item?.melee || item.farm || (a.effect && a.effect !== 'combat' && a.effect !== 'none')) return false;
  return a.type === 'slash' || (a.type === 'strike' && a.level > 0 && (item.kind === 'sword' || a.effect === 'combat'));
}

export function activeStroke(a, cfg){
  const delta = a.contactPhase != null ? (a.phase * a.dur - a.contactPhase * a.dur) : a.t - (a.at ?? cfg.legacyContactMs / 1000);
  return delta * 1000 >= -cfg.leadMs && delta * 1000 <= cfg.followMs;
}

export function strokeStyle(a, cfg, calm){
  const split = !!(a.level > 0 || a.crit || a.back), scale = calm ? cfg.calmScale : 1;
  return { samples:Math.max(2, Math.round(cfg.samples * scale)), lifeMs:cfg.lifeMs * scale,
    opacity:calm ? cfg.calmOpacity : cfg.opacity, width:cfg.width * (split ? cfg.heavyScale : 1), split };
}

export function swingFlags(w){
  return { effect:w.combat === true ? 'combat' : 'none', crit:w.crit === true };
}

// Start dimming at the last blade sample, including the longer spin recovery.
export function releaseFade(ageMs, recoveryMs, lifeMs){
  return Math.min(1, ageMs / (recoveryMs + lifeMs || 1));
}

// Milliseconds relative to the contact pose, including negative wind-up time.
export function crescentFrame(ms, c, calm){
  const elapsed = ms / (calm ? c.calmScale : 1) + c.wipeMs / 2;
  const wipe = Math.max(0, Math.min(1, elapsed / c.wipeMs));
  const fade = Math.max(0, Math.min(1, (elapsed - c.wipeMs - c.holdMs) / c.fadeMs));
  return { wipe, opacity: wipe ? (calm ? c.calmOpacity : c.arcOpacity) * (1-fade) : 0,
    scale: calm ? 1 : 1 + (c.expand-1)*fade };
}

export function cutPlane(a){
  const pose = a.pose || ['straight','horizontal','stab'][a.cut] || 'chop';
  if (pose === 'horizontal' || pose === 'spin') return 'horizontal';
  return pose === 'straight' || pose === 'chop' || pose === 'tool' ? 'vertical' : 'diagonal';
}

// Include the echo and expansion in the budget, even on short landscape screens.
export function projectedRadius(height, viewport, split, expansion, c){
  return Math.min(height*c.radiusHeights*(split ? c.chargedScale : 1)*expansion, viewport*c.maxRadius);
}

export function arcBands(width, c, outline = c.outlinePx, edges = []){
  edges[0] = 0;
  edges[1] = Math.min(outline, width*(1-c.creamWidth)/2);
  edges[2] = width*(1-c.creamWidth);
  edges[3] = width;
  return edges;
}
