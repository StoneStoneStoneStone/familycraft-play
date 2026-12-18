import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { placeNumber } from './combat-fx-logic.js';

const controls = '#bossbar,.bonebud-short,.bonebud-dialogue,.hud,#act,#joy,.mm-mini,.mm-tucked,.journal,#dungeon-key-slot';
const out = 'cubic-bezier(.16,1,.3,1)';
const settle = 'cubic-bezier(.4,0,.2,1)';
const easeOut = u => 1 - (1 - u) ** 3;
const unit = n => Math.min(1, Math.max(0, n));
const rect = (left, top, radius) => ({ left: left - radius, right: left + radius, top: top - radius, bottom: top + radius });
export const reducedCombatMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class CombatFx {
  constructor({ bar, project, language, bust }){
    Object.assign(this, { bar, project, language, bust, T: TUNING.combatFx });
    this.numbers = [];
    this.sprites = new Set();
    this.pool = [];
    this.layer = document.createElement('div');
    this.layer.className = 'combat-fx';
    this.layer.setAttribute('aria-hidden', 'true');
    bar.before(this.layer);
    bar.classList.add('combat-meter');
    this.portrait = document.createElement('img');
    this.portrait.alt = '';
    this.portrait.className = 'combat-bust';
    bar.querySelector('label').prepend(this.portrait);
    this.readout = document.createElement('small');
    bar.querySelector('label').append(this.readout);
    const track = bar.querySelector('.vault-hp-track');
    track.insertAdjacentHTML('beforeend', '<i class="combat-trail"></i><b class="combat-fill"></b><em class="combat-pin"></em>');
    this.trail = track.querySelector('.combat-trail');
    this.fill = track.querySelector('.combat-fill');
    this.face('brag');
  }

  face(name){
    if (this.faceName === name) return;
    this.faceName = name;
    this.portrait.src = this.bust(name);
  }

  meter(hp, max, now){
    const T = this.T, ratio = hp / max, previous = this.ratio;
    if (hp === this.hp && max === this.max) return;
    const old = ratio < previous ? this.trailingAt(now) : ratio;
    this.hp = hp; this.max = max; this.ratio = ratio;
    this.readout.textContent = Math.round(hp) + ' / ' + max;
    this.fill.style.width = ratio * 100 + '%';
    this.trailMotion?.cancel();
    this.trail.style.width = ratio * 100 + '%';
    if (ratio < previous){
      this.trailState = { old, ratio, now };
      const hold = T.trailHoldMs / (T.trailHoldMs + T.trailCatchMs);
      this.trailMotion = this.trail.animate([
        { width: old * 100 + '%' }, { width: old * 100 + '%', offset: hold, easing: out },
        { width: ratio * 100 + '%' }
      ], T.trailHoldMs + T.trailCatchMs);
      this.shell?.cancel();
      if (!reducedCombatMotion()) this.shell = this.bar.animate([
        { translate: -T.shellStartPx + 'px' },
        { translate: T.shellReturnPx + 'px', offset: T.shellTurnMs / T.shellEndMs },
        { translate: '0px' }
      ], { duration: T.shellEndMs, easing: settle });
    } else this.trailState = null;
  }

  trailingAt(now){
    const state = this.trailState;
    if (!state) return this.ratio;
    const u = easeOut(unit((now - state.now - this.T.trailHoldMs) / this.T.trailCatchMs));
    return state.old + (state.ratio - state.old) * u;
  }

  sprite(kind, x, y, size, frames, duration, easing = out, world){
    const node = this.pool.pop() ?? document.createElement('i');
    node.className = 'combat-sprite combat-' + kind;
    node.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + size + 'vh';
    this.layer.append(node);
    const animation = node.animate(frames, { duration, easing });
    const item = { node, animation, world };
    this.sprites.add(item);
    animation.onfinish = () => this.release(item);
    return item;
  }

  release(item){
    if (!this.sprites.delete(item)) return;
    item.animation.cancel();
    item.node.remove();
    this.pool.push(item.node);
  }

  scatter(kind, point, count, radius, duration, size, scale, opacity = 1, lift = 0){
    const pos = this.project(point);
    if (!pos) return [];
    const emitted = [];
    const still = reducedCombatMotion();
    for (let i = 0; i < count; i++){
      const angle = i / count * 2 * Math.PI;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      const offset = (dx, dy, s) => 'translate(-50%,-50%) translate(' + dx + 'vh,' + dy + 'vh) scale(' + s + ')';
      const from = kind === 'chip' && !still ? offset(0, 0, 1) : offset(x, y, 1);
      const to = still && kind === 'chip' ? from : offset(x, y + (still ? 0 : lift), still ? 1 : scale);
      const frames = [{ transform: from, opacity }];
      if (kind === 'chip' && !still) frames.push({ transform: offset(x * .7, y - radius / 2, 1), offset: .55 });
      frames.push({ transform: to, opacity: 0 });
      const item = this.sprite(kind, pos.x, pos.y, size, frames, duration, out, point);
      emitted.push(item);
    }
    return emitted;
  }

  hit({ point, head, attacker, damage, back, heavy, local, badge, now }){
    if (back) this.bar.dispatchEvent(new CustomEvent('combat-back-hit', { bubbles:true, detail:{ attacker, local } }));
    const T = this.T, still = reducedCombatMotion();
    this.scatter('chip', point, heavy ? T.heavyChipCount : T.chipCount,
      heavy ? T.heavyFanVh : T.chipFanVh, T.chipMs, 3, 1, 1, T.chipFanVh);
    this.scatter('dust', point, heavy ? T.heavyDustCount : T.dustCount, 3, T.dustMs, 6, T.dustScale);
    this.scatter('burst', point, 1, 0, T.sparkMs, 8, 1);
    const pos = this.project(point), eyes = this.project(head);
    if (!pos || !eyes) return;
    const group = document.createElement('div');
    group.className = 'combat-number-anchor';
    const number = document.createElement('div');
    number.className = 'combat-number' + (back ? ' critical' : '');
    number.innerHTML = '<span class="combat-tag"></span><strong></strong><b></b>';
    group.append(number);
    this.layer.append(group);
    const fill = (total, critical, combo) => {
      number.classList.toggle('critical', critical);
      number.children[0].textContent = critical ? this.language('คริ!', 'CRIT') : '';
      number.children[1].textContent = '−' + total;
      number.children[2].textContent = combo > 1 ? 'x' + combo : '';
    };
    fill(damage, back, badge);
    const hud = Array.from(document.querySelectorAll(controls), node => node.getBoundingClientRect())
      .filter(r => r.width && r.height);
    const eyeRoom = Math.abs(pos.y - eyes.y);
    hud.push(rect(eyes.x, eyes.y, eyeRoom));
    const old = this.numbers.find(n => n.attacker === attacker && now - n.now <= T.mergeMs);
    const placement = exclude => {
      const boxes = Array.from(number.children).filter(node => node.textContent).map(node => node.getBoundingClientRect());
      const bounds = { left: Math.min(...boxes.map(r => r.left)), right: Math.max(...boxes.map(r => r.right)),
        top: Math.min(...boxes.map(r => r.top)), bottom: Math.max(...boxes.map(r => r.bottom)) };
      const rise = still ? 0 : innerHeight * T.riseVh / 100;
      const scale = !still && local ? T.punchScale : 1;
      const box = group.getBoundingClientRect();
      const w = (bounds.right - bounds.left) * scale, h = (bounds.bottom - bounds.top) * scale;
      const x = pos.x, y = eyes.y;
      const target = placeNumber(x, y - rise / 2, w, h + rise, innerWidth, innerHeight,
        hud.concat(this.numbers.filter(n => n !== exclude).map(n => n.reserve)));
      if (!target) return null;
      group.style.left = target.left - (bounds.left - box.left) + (w - (bounds.right - bounds.left)) / 2 + 'px';
      group.style.top = target.top + rise - (bounds.top - box.top) + (h - (bounds.bottom - bounds.top)) / 2 + 'px';
      return { left: target.left, top: target.top, right: target.left + w, bottom: target.top + h + rise };
    };
    let reserve = this.numbers.length < T.maxNumbers && placement();
    if (!reserve && old){
      fill(damage + old.damage, back || old.back, Math.max(badge, old.badge));
      reserve = placement(old);
      if (reserve){ damage += old.damage; back ||= old.back; badge = Math.max(badge, old.badge); this.removeNumber(old); }
    }
    if (!reserve && this.numbers.length >= T.maxNumbers){ this.removeNumber(this.numbers[0]); reserve = placement(); }
    if (!reserve){ group.remove(); return; }
    const duration = still ? T.fadeMs : back ? T.critMs : T.numberMs;
    const rise = still ? '0px' : '-' + T.riseVh + 'vh';
    const motion = group.animate([{ translate: '0 0' }, { translate: '0 ' + rise }], { duration, easing: out });
    const fade = group.animate([{ opacity: 1 }, { opacity: 1, offset: 1 - T.fadeMs / duration }, { opacity: 0 }], duration);
    if (local){
      const burst = document.createElement('i');
      burst.className = 'combat-sprite combat-burst combat-number-burst';
      burst.style.width = (back ? T.critBurstVh : T.burstVh) + 'vh';
      number.prepend(burst);
      burst.animate([{ opacity: 1 }, { opacity: 0 }], T.burstMs).onfinish = () => burst.remove();
      if (!still) number.animate([{ scale: T.punchScale }, { scale: 1 }], { duration: T.punchMs, easing: out });
    }
    const entry = { group, fade, motion, reserve, attacker, now, damage, back, badge };
    this.numbers.push(entry);
    fade.onfinish = () => this.removeNumber(entry);
  }

  removeNumber(entry){
    entry.fade.cancel();
    entry.motion.cancel();
    entry.group.remove();
    this.numbers = this.numbers.filter(n => n !== entry);
  }

  voice(point, text, duration, pant = false){
    const pos = this.project(point);
    if (!pos) return;
    const item = this.sprite('voice', pos.x, pos.y, 0, [{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }], duration, out, point);
    item.node.textContent = text;
    item.node.classList.toggle('pant', pant);
    return item;
  }

  update(){
    for (const item of this.sprites){
      if (!item.world) continue;
      const pos = this.project(item.world);
      item.node.hidden = !pos;
      if (pos){ item.node.style.left = pos.x + 'px'; item.node.style.top = pos.y + 'px'; }
    }
  }

  clear(){
    for (const item of this.sprites) this.release(item);
    for (const entry of [...this.numbers]) this.removeNumber(entry);
    this.resetMeter();
  }

  resetMeter(){
    this.trailMotion?.cancel();
    this.shell?.cancel();
    this.trailState = this.hp = this.max = this.ratio = null;
    this.face('brag');
  }
}

export function warningMaterial(spin, reverse, border){
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { elapsed: { value: 0 }, spin: { value: spin }, reverse: { value: reverse }, border: { value: border } },
    vertexShader: `varying vec2 p;
      void main(){ p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p;
      uniform float elapsed, border;
      uniform bool spin, reverse;
      void main(){
        vec2 v = p * 2. - 1.;
        float progress = spin ? fract(atan(v.x, v.y) / 6.2831853 + 1.) : reverse ? p.y : 1. - p.y;
        float edge = spin ? length(v) : max(abs(v.x), abs(v.y));
        bool boundary = edge > 1. - border;
        vec3 berry = vec3(.898,.282,.302), sun = vec3(1.,.788,.302), cream = vec3(.961,.902,.827);
        vec3 c = progress <= elapsed ? sun : berry;
        if (boundary || abs(progress - elapsed) < fwidth(progress)) c = cream;
        gl_FragColor = vec4(c, boundary ? .95 : spin && edge < .78 ? .21 : .71);
      }`
  });
}
