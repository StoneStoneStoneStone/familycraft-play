// Night hunter cue (owner pick 2026-12-16, design/night-hunters/img/cue-a.png): a wooden skull chip slides along the screen edge,
// its little wooden pointer aimed at a skeleton that is hunting YOU and is off screen within TUNING.night.cueRange cells.
// One chip per such skeleton; none while it is on screen (you can see it). Art: img/ui/night-chip.png + night-tip.png (GPT, tools/night/chip.py).
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';

const v = new THREE.Vector3();
export function edgePoint(cam, p, W, H, pad){ v.set(p.x, p.y + 1, p.z).project(cam);
    let x = v.x, y = -v.y; const behind = v.z > 1; if (behind){ x = -x; y = -y; }
    if (!behind && Math.abs(x) < 1 && Math.abs(y) < 1) return null;
    const a = Math.atan2(y * H, x * W), hw = W / 2 - pad, hh = H / 2 - pad, c = Math.cos(a), s = Math.sin(a), k = Math.min(hw / Math.max(1e-6, Math.abs(c)), hh / Math.max(1e-6, Math.abs(s)));
    return { x: W / 2 + c * k, y: H / 2 + s * k, a }; }

export class NightCue {
  constructor(g){ this.g = g; this.root = document.createElement('div'); this.root.id = 'nightCue'; document.body.appendChild(this.root); this.els = []; }
  el(i){ while (this.els.length <= i){ const e = document.createElement('div'); e.className = 'nightChip';
      e.innerHTML = `<img class="tip" src="${new URL('../../img/ui/night-tip.png', import.meta.url).href}" alt=""><img class="chip" src="${new URL('../../img/ui/night-chip.png', import.meta.url).href}" alt="">`;
      this.root.appendChild(e); this.els.push(e); } return this.els[i]; }
  /* where the chip goes for world point p: null when p is on screen, else { x, y, a } in CSS px with a = the pointer's angle (radians, 0 = right) */
  place(p, W, H, pad){ return edgePoint(this.g.camera,p,W,H,pad); }
  update(){ const g = this.g, T = TUNING.night, me = g.net && g.net.on ? g.net.id : 'me', P = g.player.body, W = innerWidth, H = innerHeight, pad = Math.max(34, Math.min(W, H) * .1);
    let n = 0;
    for (const m of g.mobs ? g.mobs.list : []){ if (!m.hunter || m.dead || m.leaving || m.target !== me) continue;
      if (Math.hypot(m.body.x - P.x, m.body.z - P.z) > T.cueRange) continue;
      const at = this.place(m.body, W, H, pad); if (!at) continue; const e = this.el(n++);
      e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; e.firstChild.style.transform = `translate(-50%, -50%) rotate(${at.a.toFixed(3)}rad) translateX(var(--tip-off))`; e.classList.add('on'); }
    for (let i = n; i < this.els.length; i++) this.els[i].classList.remove('on');
    return n; }
}
