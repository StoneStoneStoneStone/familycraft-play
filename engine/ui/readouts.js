// Combat readouts (owner pick 2026-12-16, design/combat-readouts: look "T", numbers from option B).
// 1. A critter's name floats above it as small outlined text in the game's language (owner 2026-12-16), no plaque, when the player comes near.
// 2. Its HP shows as one strip like the stamina strip once a fight starts (a hit either way) and hides after a quiet spell.
// 3. The player's hearts and stamina rows show by themselves when either drops, and fade when full or idle.
// Numbers: TUNING.readout. Times count game time (dt), so they pause with play. Readouts never take touches.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';

const NAMES = { moss: ['มอสจิ๋ว', 'Moss Pip'], dummy: ['น้องฟาง', 'Straw Pal'], jelly: ['หยดเด้ง', 'Bobble Drop'], beetle: ['ด้วงแอบมอง', 'Peek Pip'],
  spiky: ['หนามกลิ้ง', 'Tumble Burr'], bonelet: ['กระดูกจิ๋ว', 'Bonelet'], frost: ['หยดหิมะ', 'Snow Drop'], nightbone: ['โครงกระดูกยามดึก', 'Night Bones'] };
/* screen parts a name must never cover (with TUNING.readout.hudGapPx round them) */
const AVOID = '#pcard,#hint,#clock,#coins,#stars,#gear,#togChip,#bar,#bView,#joy,#act .btn,.mm-mini,#bossbar';

export class Readouts {
  constructor(g){
    this.g = g; this.root = document.getElementById('readouts');
    if (!this.root){ this.root = document.createElement('div'); this.root.id = 'readouts'; this.root.setAttribute('aria-hidden', 'true'); document.body.appendChild(this.root); }
    this.root.textContent = ''; this.groups = new Map(); this.pool = []; this.v = new THREE.Vector3(); this.box = new THREE.Box3();
    this.list = []; this.candT = 0; this.rectT = 0; this.avoid = []; this.localT = 0; this.vit = null; this.vars();
    i18n.onChange(() => { for (const [m, e] of this.groups) this.name(e, m); });
  }
  vars(){ const T = TUNING.readout, st = document.documentElement.style;
    st.setProperty('--rd-tag-fade', T.tagFadeMs + 'ms'); st.setProperty('--rd-bar-fade', T.barFadeMs + 'ms'); st.setProperty('--rd-vit-fade', T.vitalsFadeMs + 'ms'); st.setProperty('--rd-pulse', T.lowHpPulseMs + 'ms'); }
  /* a fight event on this critter: a confirmed hit, or its bite going for the player. local = it involves this player (keeps their own hearts up) */
  fight(m, local){ const T = TUNING.readout; if (m) m.fightT = T.barHideSec; if (local) this.localT = T.barHideSec; if (m && this.groups.has(m)) this.candT = 0; }
  hpOf(m){ if (this.g.net && this.g.net.guest && m.hpK != null) return m.hpK; return Math.max(0, Math.min(1, (m.hp ?? 1) / (m.maxHp || 1))); }
  /* height of the model's top above its feet, without the squash-and-stretch bob; measured now and then because sculpted models arrive later */
  headOf(m){ if (m.headH == null || (m.headAt = (m.headAt || 0) - 1) <= 0){ m.headAt = 60; this.box.setFromObject(m.g); const sy = m.g.scale.y || 1;
      if (isFinite(this.box.max.y)) m.headH = (this.box.max.y - m.g.position.y) / sy; else m.headH = m.K.h * (m.big || 1); }
    return m.headH; }
  update(dt){
    const g = this.g, T = TUNING.readout, mobs = g.mobs && g.mobs.list || [];
    this.localT = Math.max(0, this.localT - dt);
    for (const m of mobs){ if (m.fightT > 0) m.fightT = Math.max(0, m.fightT - dt); if (m.glowT > 0) m.glowT -= dt; }
    this.vitals(dt);
    if (!g.player || !g.camera) return;
    if ((this.rectT -= dt) <= 0){ this.rectT = .5; this.avoid = [...document.querySelectorAll(AVOID)].map(e => { if (e.hidden) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05 ? r : null; }).filter(Boolean); }
    const P = g.player.body, dist = m => Math.hypot(m.body.x - P.x, m.body.z - P.z);
    if ((this.candT -= dt) <= 0){ this.candT = 1 / Math.max(1, T.candidateHz);
      this.list = mobs.map((m, i) => ({ m, i, d: m.dead || m.leaving || !m.body || m.kind === 'boss' ? 1e9 : dist(m) }))
        .filter(c => c.d <= T.tagShowDist || (c.d <= T.tagHideDist && (this.groups.has(c.m) || c.m.fightT > 0)))
        .sort((a, b) => ((b.m.fightT > 0) - (a.m.fightT > 0)) || a.d - b.d || a.i - b.i).slice(0, Math.max(0, T.tagMax | 0)); }
    const want = new Set(this.list.map(c => c.m).filter(m => !m.dead && !m.leaving)), placed = [], W = innerWidth, H = innerHeight;
    for (const [m, e] of this.groups) if (!want.has(m)) this.drop(m, e, m.dead || m.leaving || !m.g.parent);   /* died, despawned or a night skeleton crumbling at dawn: gone at once; walked away: fades */
    for (const m of want){
      let e = this.groups.get(m); const fresh = !e; if (fresh){ e = this.take(m); this.groups.set(m, e); }
      const fight = m.fightT > 0 && !m.K.dummy; e.classList.toggle('fight', fight); e.classList.toggle('big', (m.big || 1) > 1); e.classList.toggle('glow', m.glowT > 0);
      if (fight) e.lastChild.firstChild.style.width = (this.hpOf(m) * 100).toFixed(1) + '%';
      this.v.set(m.body.x, m.body.y + this.headOf(m), m.body.z).project(g.camera);
      const x = (this.v.x * .5 + .5) * W, y = (-this.v.y * .5 + .5) * H;
      if (this.v.z > 1 || x < 0 || x > W || y < 0 || y > H){ this.hide(e, true); continue; }   /* behind the camera or out of frame: no detached labels */
      const w = e.offsetWidth, h = e.offsetHeight, S = T.shiftPx, L = T.liftPx, base = [x - w / 2, y - T.headGapPx - h];
      const tries = [e.off, [0, 0], [-S, 0], [S, 0], [0, -L], [-S, -L], [S, -L]].filter(Boolean);
      const ok = ([dx, dy]) => { const r = { l: base[0] + dx, t: base[1] + dy }; r.r = r.l + w; r.b = r.t + h;
        if (r.l < 2 || r.t < 2 || r.r > W - 2 || r.b > H - 2) return null;
        if (this.avoid.some(a => r.l < a.right + T.hudGapPx && r.r > a.left - T.hudGapPx && r.t < a.bottom + T.hudGapPx && r.b > a.top - T.hudGapPx)) return null;
        if (placed.some(a => r.l < a.r + T.tagGapPx && r.r > a.l - T.tagGapPx && r.t < a.b + T.tagGapPx && r.b > a.t - T.tagGapPx)) return null; return r; };
      let at = null, r = null; for (const t of tries) if ((r = ok(t))){ at = t; break; }
      if (!r){ this.hide(e, false); continue; }   /* no safe room this frame: the less important name steps back */
      e.off = at; placed.push(r); e.style.transform = `translate(${r.l.toFixed(1)}px,${r.t.toFixed(1)}px)`;
      if (!e.classList.contains('on')){ e.classList.toggle('now', fight); void e.offsetWidth; e.classList.add('on'); }   /* a fight shows at once; a calm name fades in */
    }
  }
  take(m){ const e = this.pool.pop() || (() => { const d = document.createElement('div'); d.className = 'rd'; d.innerHTML = '<b class="nm"></b><span class="hp"><i></i></span>'; this.root.appendChild(d); return d; })();
    this.name(e, m); e.className = 'rd'; e.off = null; clearTimeout(e.bye); return e; }
  name(e, m){ const n = NAMES[m.kind] || [m.kind, m.kind], en = i18n.lang === 'en'; e.firstChild.textContent = en ? n[1] : n[0]; e.firstChild.lang = en ? 'en' : 'th'; }
  hide(e, now){ if (now) e.classList.add('now'); e.classList.remove('on'); }
  drop(m, e, now){ this.groups.delete(m); this.hide(e, now); clearTimeout(e.bye); e.bye = setTimeout(() => { if (!e.classList.contains('on')) this.pool.push(e); }, now ? 0 : TUNING.readout.tagFadeMs + 50); }
  /* the player's hearts + stamina rows (spec "Player card"): show on any loss, stay through a fight or recovery, fade after a quiet spell; low HP keeps them up and glowing */
  vitals(dt){
    const p = this.g.player, card = document.getElementById('pcard'); if (!p || !card) return; const T = TUNING.readout;
    const hp = p.hp, mh = p.maxHp || 1, sp = p.sp ?? 0, ms = p.maxSp || 1, V = this.vit;
    const below = hp < mh * T.vitalsShowBelow || sp < ms * T.vitalsShowBelow - 1e-3, low = hp <= mh * T.lowHpPulseBelow;
    if (!V || V.card !== card){ this.vit = { card, hp, sp, shown: below, quiet: 0 }; card.classList.toggle('vitHide', !below); card.classList.toggle('vitLow', low); return; }
    const dec = hp < V.hp || sp < V.sp - 1e-4, chg = dec || hp !== V.hp || Math.abs(sp - V.sp) > 1e-4; V.hp = hp; V.sp = sp;
    if (dec || low || (below && (chg || this.localT > 0))){ V.shown = true; V.quiet = 0; }
    else if (V.shown){ if (chg) V.quiet = 0; else if (this.localT <= 0) V.quiet += dt; if (V.quiet >= T.vitalsHideSec) V.shown = false; }
    card.classList.toggle('vitHide', !V.shown); card.classList.toggle('vitLow', low);
  }
}
