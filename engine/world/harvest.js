// Crop harvest (spec docs/superpowers/specs/2026-12-16-crop-harvest-design.md, owner picks 2026-12-16): ONE resolver says what the
// main button does at the aimed cell, and every path (button, use, dig, charged dig) asks it, so a pickaxe can never cut corn.
//   sickle crops (corn, water spinach) need a sickle; hand crops (carrot, tomato) are picked by hand with anything held;
//   a giant crop opens the pull bar (Task 3, Pulls below + engine/ui/pull-bar.js); a fruit-tree trunk shakes (Task 4) with anything but an axe.
// Reaping is host-authoritative: a guest only asks (net 'reap'); the host checks each cell once and the produce is addressed
// to whoever reaped it (drops.spawn ..., { to }), so it flies to them and only they can pick it up.
import { CROPS } from './farm.js';
import { ITEMS, sickleCells } from '../items/items.js';
import { TUNING } from '../data/tuning.js';

export const cutOf = type => CROPS[type]?.cut || 'hand';
const NONE = Object.freeze({ kind: null });

/* what the main button does at cell t (default: the player's aim) with the held item */
export function harvestAction(player, t = player.target){
  const g = player.g, it = g.inv.item, F = g.farm; if (!t) return NONE;
  if (it.tool !== 'axe' && g.room?.fruitTrees?.isTrunk?.(t.x, t.y, t.z)) return { kind: 'shake', tree: [t.x, t.y, t.z] };
  const c = F.at(t.x, t.y, t.z); if (!c || !F.ripe(c)) return NONE;
  const cells = [[t.x, t.y, t.z]];
  if (c.giant) return { kind: 'giant', cells };
  if (cutOf(c.type) === 'sickle') return { kind: it.tool === 'sickle' ? 'sickle' : 'need_sickle', cells };
  return { kind: 'hand', cells };
}

/* a cell that digging must leave alone: a giant plot (ripe or not) or a ripe crop (only the resolver harvests those) */
export function keepCell(g, x, y, z){ const c = g.farm.at(x, y, z); return !!c && (!!c.giant || g.farm.ripe(c)); }

/* the host resolves one reap request: each cell once, only ripe crops of the matching cut, never a giant; `by` gets the produce */
/* a guest's request (Task 1 review): the guest must be known, stand within reach of every cell it asks for (the row length + 2 cells)
   and, for a row cut, hold a sickle in its last state message; it gets at most its sickle's row length (1 for a hand pull) */
export function resolveReap(g, { kind, cells, tree, by }){
  if (kind === 'shake') return resolveShake(g, tree, by);
  if ((kind !== 'hand' && kind !== 'sickle') || !Array.isArray(cells)) return 0;
  let max = 32, near = null;
  if (by && by !== g.net.id){ const r = g.net.remotes.get(by), held = ITEMS[r?.s?.h]; if (!r?.pos) return 0;
    if (kind === 'sickle' && held?.tool !== 'sickle') return 0;
    max = kind === 'sickle' ? sickleCells(held) : 1; const reach = max + 2, W = g.world;
    near = (x, y, z) => { const c = W.center(x, y, z); return Math.hypot(c.x - r.pos.x, c.z - r.pos.z) <= reach && Math.abs(c.y - r.pos.y) < 3; }; }
  const F = g.farm, seen = new Set(); let n = 0;
  for (const cell of cells.slice(0, max)){
    if (!Array.isArray(cell)) continue; const [x, y, z] = cell.map(v => Number.isInteger(v) ? v : NaN), k = x + ',' + y + ',' + z;
    if (seen.has(k) || ![x, y, z].every(Number.isFinite)) continue; seen.add(k);
    if (near && !near(x, y, z)) continue;
    const c = F.at(x, y, z); if (!c || !F.ripe(c) || c.giant || cutOf(c.type) !== kind) continue;
    g.player.harvest(c, by); n++;
  }
  return n;
}

/* the host resolves a shake (Task 4): `tree` is the trunk cell [x, y, z] that was tapped; it must be a fruit-tree trunk (integer cell, checked by
   FruitTrees.idAt), and a guest must stand within 3 cells of it. The tree gives its apples once (fruit-trees.js shake), addressed to `by`. */
export function resolveShake(g, tree, by){
  const F = g.room?.fruitTrees; if (!F || !Array.isArray(tree) || tree.length !== 3 || !tree.every(Number.isInteger)) return 0;
  const [x, y, z] = tree, id = F.idAt(x, y, z); if (id < 0) return 0;
  if (by && by !== g.net.id){ const r = g.net.remotes.get(by); if (!r?.pos) return 0; const c = g.world.center(x, y, z);
    if (Math.hypot(c.x - r.pos.x, c.z - r.pos.z) > 3 || Math.abs(c.y - r.pos.y) > 4) return 0; }
  return F.shake(id, by || g.net.id);
}

/* the row one sickle swing cuts: from the aimed cell straight ahead along the facing axis, nearest first; other crops in the row
   (unripe, a hand crop, a giant) are stepped over, a cell with no crop ends the row; at most n cells are returned */
export function sickleRow(g, t, face, n){
  const F = g.farm, dx = Math.abs(Math.sin(face)) > Math.abs(Math.cos(face)) ? Math.sign(Math.sin(face)) : 0, dz = dx ? 0 : Math.sign(Math.cos(face)) || 1, out = [];
  for (let i = 0, y = t.y; i < 32 && out.length < n; i++){ const x = t.x + dx * i, z = t.z + dz * i;
    const yy = [y, y + 1, y - 1].find(v => F.at(x, v, z)); if (yy === undefined) break; y = yy;   /* follows a gentle slope one step up or down */
    const c = F.at(x, y, z); if (F.ripe(c) && !c.giant && cutOf(c.type) === 'sickle') out.push([x, y, z]); }
  return out;
}

// ---- the giant pull (crop harvest Task 3, spec 3) ----
/* where the marker is (0..1 along the track) `sec` seconds after the bar's start: it sweeps there and back once per lapSec */
export function markerAt(sec, lap = TUNING.harvest.bar.lapSec){ const u = (((sec / Math.max(.1, lap)) % 1) + 1) % 1; return u < .5 ? u * 2 : 2 - u * 2; }

/* the gold zones for `players` pulling (everyone, yourself included): one player gets 1-2 zones of zoneMin..zoneMax each; 2+ players share
   coopWidth[min(players, 4) - 1] in total over 1-2 zones. Placed left to right with random gaps (at least .05 between zones), so it never retries. */
export function pullZones(rand, players = 1){
  const B = TUNING.harvest.bar, n = Math.max(1, Math.floor(players) || 1), two = rand() >= .5;
  let widths;
  if (n === 1) widths = (two ? [0, 1] : [0]).map(() => B.zoneMin + rand() * (B.zoneMax - B.zoneMin));
  else { const total = B.coopWidth[Math.min(n, 4) - 1]; if (!two) widths = [total]; else { const a = total * (.35 + rand() * .3); widths = [a, total - a]; } }
  const GAP = .05, free = Math.max(0, 1 - widths.reduce((a, b) => a + b, 0) - GAP * (widths.length - 1)), w = [...widths, 0].map(() => .05 + rand()), sw = w.reduce((a, b) => a + b, 0);
  let x = 0; return widths.map((wd, i) => { x += free * w[i] / sw + (i ? GAP : 0); const z = [x, x + wd]; x += wd; return z; });
}

/* The pull session, host-authoritative. Messages (net.js):
     pullOpen {id,x,y,z,by}   someone presses the main button at a giant: the host opens a session there or adds them (by = the sender, never the field)
     pull {id,x,y,z,t0,age,zones,players,st}   the host's session, sent whenever players join or leave (st = the starter, who gets the carrots);
          {done,by,ty} it came out | {miss} who missed | {closed} nobody pulls any more
     pullHit {id,at}          a press: `at` = seconds since t0 on the presser's bar; the host checks the marker there against the zones
     pullLeave {id}           cancel, walked more than leaveCells away (a disconnect is the 'bye')
   Every bar draws the marker from the host's t0 (a guest keeps its own copy of the start: now - age). A hit resolves once: the session is gone
   before the yield (TUNING.harvest.giantYield carrots addressed to the starter) is spawned, so a second hit in the same tick finds nothing.
   A miss costs that presser missStamina (never below 0) and never removes the crop. */
export class Pulls {
  constructor(g){ this.g = g; this.sessions = {}; this.view = null; }
  now(){ return performance.now() / 1000; }
  // ---- this device ----
  request(x, y, z){ const n = this.g.net; if (n.guest){ n.send({ k: 'pullOpen', id: x + ',' + y + ',' + z, x, y, z, by: n.id }); return; } this.open(n.id, x, y, z); }
  hit(at){ const v = this.view, n = this.g.net; if (!v) return; if (n.guest) n.send({ k: 'pullHit', id: v.id, at: +at.toFixed(3) }); else this.hostHit(n.id, v.id, at); }
  leave(){ const v = this.view, n = this.g.net; if (!v) return; this.view = null; this.g.pullBar?.close(); if (n.guest) n.send({ k: 'pullLeave', id: v.id }); else this.drop(n.id, v.id); }
  // ---- the host ----
  open(by, x, y, z){ const g = this.g; if (![x, y, z].every(Number.isInteger)) return; const c = g.farm.at(x, y, z); if (!c || !c.giant) return;
    if (by !== g.net.id && !this.near(this.peerPos(by), x, y, z, .5)) return;   /* a guest must stand by the giant (with a little slack for lag) */
    const id = x + ',' + y + ',' + z; let s = Object.hasOwn(this.sessions, id) ? this.sessions[id] : null;
    if (!s) s = this.sessions[id] = { id, x, y, z, t0: this.now(), zones: [], players: new Set(), starter: by, last: new Map() };
    if (!s.players.has(by)){ s.players.add(by); s.zones = pullZones(Math.random, s.players.size); }
    this.share(s); }
  drop(by, id){ if (!Object.hasOwn(this.sessions, id)) return; const s = this.sessions[id]; if (!s.players.delete(by)) return;
    if (!s.players.size){ delete this.sessions[id]; this.share(s, { closed: 1 }); return; }
    if (s.starter === by) s.starter = s.players.values().next().value;   /* the starter left: the carrots go to whoever is still pulling */
    s.zones = pullZones(Math.random, s.players.size); this.share(s); }
  dropPeer(by){ for (const id of Object.keys(this.sessions)) this.drop(by, id); }
  hostHit(by, id, at){ if (!Object.hasOwn(this.sessions, id)) return; const s = this.sessions[id], B = TUNING.harvest.bar; if (!s.players.has(by)) return;
    const ms = performance.now(); if (ms - (s.last.get(by) ?? -1e9) < (B.tapGapMs ?? 150)) return; s.last.set(by, ms);   /* two taps closer than tapGapMs count once */
    const el = this.now() - s.t0; if (!Number.isFinite(at) || at < 0 || Math.abs(at - el) > B.tapLagSec) at = el;   /* a press time far from the host's clock: judged on the host's own */
    const p = markerAt(at);
    if (s.zones.some(([a, b]) => p >= a && p <= b)) return this.resolve(s, by);
    if (by === this.g.net.id) this.missed(); else this.g.net.send({ k: 'pull', id, miss: by }); }
  resolve(s, by){ const g = this.g, F = g.farm, c = F.at(s.x, s.y, s.z); delete this.sessions[s.id];
    if (!c || !c.giant){ this.share(s, { closed: 1 }); return; }
    const K = CROPS[c.type], p = g.world.center(s.x, s.y, s.z), n = Math.max(1, Math.round(TUNING.harvest.giantYield ?? 5));
    F.useFert(s.x, s.y, s.z); F.remove(c); F.share(s.x, s.y, s.z, 'crop', { type: c.type, stage: -1 });
    g.drops.spawn(K.give, p.x, p.y + .9, p.z, { n, to: s.starter });
    g.track('farm', { action: 'giant', crop: c.type, n, players: s.players.size });
    this.share(s, { done: 1, by, ty: c.type }); g.saveSoon(); }
  share(s, extra = {}){ const n = this.g.net, m = { k: 'pull', id: s.id, x: s.x, y: s.y, z: s.z, t0: +s.t0.toFixed(3), age: +(this.now() - s.t0).toFixed(3), zones: s.zones.map(z => z.map(v => +v.toFixed(4))), players: [...s.players], st: s.starter, ...extra };
    if (n.on) n.send(m); this.apply(m, s.t0); }
  // ---- every device: what the host said ----
  apply(m, hostT0){ const g = this.g, me = g.net.id, v = this.view;
    if (m.miss){ if (m.miss === me) this.missed(); return; }
    if (m.done){ if (v?.id === m.id){ this.view = null; g.pullBar?.close(); } this.cameOut(m); return; }
    if (m.closed || !m.players.includes(me)){ if (v?.id === m.id){ this.view = null; g.pullBar?.close(); } return; }
    const c = g.farm.at(m.x, m.y, m.z);
    this.view = { id: m.id, x: m.x, y: m.y, z: m.z, t0: hostT0 ?? this.now() - m.age, zones: m.zones, players: m.players, st: m.st, type: c?.type || 'carrot' };
    g.pullBar?.open(this.view); }
  /* it came out: a deep pop, a dirt burst and a small shake for everyone; the starter pulls it (FC_Pick with the step-in) and gets the gold card */
  cameOut(m){ const g = this.g, P = g.player, at = g.world.center(m.x, m.y, m.z); at.y += .6;
    g.sound.play('giantpop'); g.particles.burst(at, { color: '#b47a46', n: 26, speed: 4, up: 4.5, size: 1.1 }); g.particles.burst(at, { color: '#ffd23f', shape: 'star', n: 12, speed: 3.5, up: 4 });
    g.particles.ring?.(at, '#fff6dc', 2.2); g.cam.shake = Math.max(g.cam.shake || 0, .6);
    if (m.st !== g.net.id) return;
    if (!P.action || P.action.type === 'charge'){ const st = P.stepPlan([m.x, m.y, m.z], 'hand'); P.action = null; const sw = P.beginSwing({ type: 'pick', effect: 'none' }); if (st){ sw.step = st; sw.face = st.yaw; } }
    const ty = Object.hasOwn(CROPS, m.ty) ? m.ty : null; if (!ty) return;
    g.learnedCrops?.add(ty); if (CROPS[ty].giant) g.discover(ty, { giant: true }); else g.discover(ty); }   /* only crops with a gold picture (card-<id>-giant.png) get the giant card */
  missed(){ const g = this.g, P = g.player, B = TUNING.harvest.bar;
    if (g.rules.damage !== false){ P.sp = Math.max(0, P.sp - (B.missStamina ?? 8)); g.hud.stamina(P.sp, P.maxSp); }
    g.sound.play('boing'); g.pullBar?.miss(); g.cam.shake = Math.max(g.cam.shake || 0, .18);
    if (!P.action) P.action = { type: 'hurt', t: 0, dur: .3, at: 9 }; }   /* a small stagger, no damage */
  peerPos(id){ return id === this.g.net.id ? this.g.player.body : this.g.net.remotes.get(id)?.pos; }
  near(pos, x, y, z, slack = 0){ if (!pos) return false; const c = this.g.world.center(x, y, z), R = (TUNING.harvest.bar.leaveCells ?? 3) + slack; return Math.hypot(c.x - pos.x, c.z - pos.z) <= R && Math.abs(c.y - pos.y) < 3; }
  update(){ const g = this.g, v = this.view;
    if (v && !this.near(g.player.body, v.x, v.y, v.z)) this.leave();   /* walked away: off the bar */
    if (g.net.guest) return;
    for (const s of Object.values(this.sessions)){ const c = g.farm.at(s.x, s.y, s.z);
      if (!c || !c.giant){ delete this.sessions[s.id]; this.share(s, { closed: 1 }); continue; }
      for (const p of [...s.players]) if (p !== g.net.id && !this.near(this.peerPos(p), s.x, s.y, s.z, .5)) this.drop(p, s.id); } }
}
