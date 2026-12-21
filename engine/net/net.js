import { isSchoolYear } from '../core/school-year.js';
import { receiveReward } from '../ui/reward.js';
// Play together: two (or more) devices on one island through a 4-letter room code.
// The device that makes the room is the host: its island is the shared world, and it runs the critters.
// Carriers, first that works: the family's Supabase (fc-config.js), the home Wi-Fi server (serve.mjs),
// or another window on the same device (BroadcastChannel).
//
// Messages (all small JSON, `f` = sender id):
//   hello {name, av}            a device arrived (host answers with snap)
//   snap  {world, farm, stars, drops, room, saveVer, N, hr, dy, boat, fruit}   the host's island (checked by the guest before use), hour of day, island day (dy) and whether its family boat is built, for a newcomer
//   st    {x,y,z,fa,sp,ph,g,vy,a,at,chair,h,av,nm,hr}  player state, 10 per second (hr: host's hour of day)
//   blk   {x,y,z,b}             a block changed (b = 0 dug)
//   drop  {id,i,x,y,z,to,w,kx,kz}  an item fell (to: the only player who may take it, it flies to them; w: seconds it lies free first; kx/kz: the roll after its first bounce) | took {id}  someone picked it up
//   reap  {kind,cells,tree}     a guest asks the host to harvest (crop harvest 2026-12-16); the host resolves each cell once; kind 'shake' + tree = a fruit trunk cell
//   fert  {x,y,z}               a guest asks the host to fertilise a plot (crop harvest Task 3); the host's farm 'fert' answer (by = the guest) uses up the sack
//   farm  {x,y,z,w,ty,st,rg,gi,fr,by}  a farm change; gi = a giant crop, w 'fert' with fr = fertiliser rounds left (both only believed from the host)
//   pullOpen {id,x,y,z,by} | pullHit {id,at} | pullLeave {id}   the giant pull bar, asked of the host; pull {...} the host's session (engine/world/harvest.js Pulls)
//   star  {n}                   star number n was collected
//   fruit {id,r,n,by,left}      an apple tree (crop harvest Task 4) is ripe (r 1) or bare (r 0), from the host; a shake adds n apples, by = who shook, left = nights to wait
//   mobs  {l:[[x,y,z,ry,dead]]} critter positions from the host | hit {i,dmg,x,z}  a guest hit a critter
//   bye   {}                    leaving
//   go    {room}                host saves and leads the party to another room
//   boss  {x,z,f,hp,st,mv}       host pose and fight state (face uses fa; f identifies the sender)
//   ball  {id,on,x,z,closed}            player's balloon state
//   bhit  {dmg,x,z,b}            guest hit, with weapon back bonus
//   key   {c,x,z}                host key position and carrier (null when on the ground)
//   door  {id}                  host opened a door
//   batt  {mv,x,z,fa,pass}       host attack, including the boomerang pass
//   breset {x,z}                 host reset the encounter after a party wipe
//   dbest {sec}                 host's recorded best time
//   reward {id,items}          items received by a family member
//   dexit {}                    guest asked the host to lead the party out of the dungeon (to the skull island)
//   fish  {e,id,x,z,fi,d}       fishing: e = cast|bite|catch|miss|reel, x/z the bobber (world), fi the animal id on a catch (f is the sender), d its difficulty; shown only
//   bbuild {q,planks,rope}       guest reserved a kit | bbok {to,q,ok} host receipt
//   boat  {builder,q}           the family boat and the one bag that paid for it
//   sail  {}                    the host's boat set sail (guests on the deck ride along)
import * as THREE from 'three';
import { leadTravel, travel } from '../rooms/dungeon/travel.js';
import { CHARACTERS, OLD_AVATAR, loadCharacter, Animator } from '../entity/character.js';
import { i18n } from '../core/i18n.js';
import { ITEMS } from '../items/items.js';
import { BLOCKS } from '../world/voxel.js';
import { TUNING } from '../data/tuning.js';
import { CROPS, liftCrop, placeLift } from '../world/farm.js';
import { wifiQueue } from './wifi-queue.js';
import { swingFlags } from '../fx/slash-logic.js';
const SWING_CLIP_OK = new Set(['FC_Chop', 'FC_ChopAxe', 'FC_Hoe', 'FC_Shovel', 'FC_Sickle', 'FC_Pick', 'FC_Tap', 'FC_Strike', 'FC_Spin', 'FC_TapSlash', 'Dig', 'Pickaxing', 'Digging', 'Working_A', 'Melee_1H_Attack_Slice_Horizontal', 'Melee_1H_Attack_Stab', 'Melee_Unarmed_Attack_Punch_A']);
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/* a swing descriptor from the wire is used only if every number is sane and the clip is one of ours */
function okSwing(w){ return !!w && Number.isInteger(w.i) && w.i > 0 && SWING_CLIP_OK.has(w.c) && typeof w.p === 'string' && w.p.length < 16 && fin(w.ph, 0, 1) && fin(w.d, .05, 5) && fin(w.cp, .01, .99) && fin(w.s0, 0, 20) && fin(w.sc, 0, 20) && fin(w.se, 0, 20) && (!w.se || w.s0 <= w.se); }

/* the host's pull session as a guest may use it (crop harvest Task 3): ids are 'x,y,z' cells, every number checked, at most 8 players and 4 zones */
const PULL_ID = /^-?\d{1,4},-?\d{1,4},-?\d{1,4}$/, pid = v => typeof v === 'string' && v.length <= 16 ? v : null;
function cleanPull(m){
  if (typeof m.id !== 'string' || !PULL_ID.test(m.id)) return null; const [x, y, z] = m.id.split(',').map(Number), id = m.id;
  if (m.miss !== undefined) return pid(m.miss) ? { id, miss: m.miss } : null;
  if (m.closed === 1) return { id, closed: 1, players: [] };
  if (m.done === 1) return { id, x, y, z, done: 1, by: pid(m.by), st: pid(m.st), ty: typeof m.ty === 'string' && Object.hasOwn(CROPS, m.ty) ? m.ty : null };
  if (!Array.isArray(m.zones) || m.zones.length > 4 || !Array.isArray(m.players) || m.players.length > 8 || !fin(m.age, 0, 36000)) return null;
  const zones = m.zones.filter(r => Array.isArray(r) && fin(r[0], 0, 1) && fin(r[1], 0, 1) && r[0] < r[1]).map(r => [r[0], r[1]]), players = m.players.filter(pid);
  return { id, x, y, z, age: m.age, zones, players, st: pid(m.st) };
}

const SHARED = ['home', 'skull', 'dungeon', 'mine'];   /* rooms a family plays in together; the host leads between them (the mine: account 2 job 1, 2026-12-20) */
/* a family device proves it holds its door pass without showing the pass to the room: everyone in a room sees every hello (GPT review 2026-12-21) */
export const famProof = (tk, id) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; const s = tk + ':' + id; for (let i = 0; i < s.length; i++){ const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36); };
const rid = n => { let s = ''; for (let i = 0; i < n; i++) s += 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]; return s; };
function loadScript(src){ return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }

export async function openTransport(code, id, onMsg){
  const cfg = window.FC_CONFIG || {}, want = (location.search.match(/net=(\w+)/) || [])[1];
  if ((!want || want === 'supabase') && cfg.supabaseUrl && cfg.supabaseAnonKey){
    try{
      if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js');
      const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 20 } } });
      const ch = sb.channel('familycraft-' + code, { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'm' }, e => onMsg(e.payload));
      await new Promise((ok, no) => { const to = setTimeout(() => no(new Error('timeout')), 8000);
        ch.subscribe(s => { if (s === 'SUBSCRIBED'){ clearTimeout(to); ok(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT'){ clearTimeout(to); no(new Error(s)); } }); });
      return { via: 'supabase', send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }), close: () => sb.removeChannel(ch) };
    }catch(e){ console.warn('FamilyCraft: Supabase failed, trying home Wi-Fi', e && e.message); }
  }
  if (want !== 'bc' && /^https?:$/.test(location.protocol)){
    try{
      const r = await fetch('fc/ping', { cache: 'no-store' }), j = r.ok ? await r.json() : null;
      if (j && j.fc){ const url = 'fc/room/' + code, es = new EventSource(url + '?id=' + id + '&key=' + rid(24)); let tok = '';
        const gotTok = new Promise(ok => es.addEventListener('tok', e => { tok = String(e.data || ''); ok(); }));   /* a reconnect brings a new key: read through tx.tok, never a copy */   /* the relay's key for this device's posts (serve.mjs) */
        es.onmessage = e => {
          try {
            const message = JSON.parse(e.data);
            if (message.k === 'batch' && Array.isArray(message.messages)){
              for (const m of message.messages){
                try { onMsg({ ...m, f: message.f }); } catch (_) {}
              }
            } else onMsg(message);
          } catch (_) {}
        };
        await new Promise((ok, no) => { es.onopen = ok; es.onerror = no; setTimeout(no, 5000); }); es.onerror = null;
        await Promise.race([gotTok, new Promise((ok, no) => setTimeout(no, 5000))]);
        const post = (message, keepalive) => fetch(url, {
          method: 'POST', body: JSON.stringify(message), keepalive, headers: { 'x-fc-tok': tok }
        });
        const queue = wifiQueue((messages, keepalive) => post(messages.length === 1 ? messages[0] :
          { k: 'batch', f: id, messages }, keepalive));
        return { via: 'wifi', lan: j.lan || '', get tok(){ return tok; }, send: queue.send,
          unload: () => queue.unload({ k: 'bye', f: id }),
          close: () => es.close() }; }
    }catch(e){}
  }
  if (window.BroadcastChannel){ const bc = new BroadcastChannel('familycraft-' + code); bc.onmessage = e => onMsg(e.data); return { via: 'window', send: m => bc.postMessage(m), close: () => bc.close() }; }
  return null;
}

class Remote {        // another player as seen on this device
  constructor(net, id){ this.net = net; this.id = id; this.root = new THREE.Group(); net.g.scene.add(this.root); this.anim = new Animator(net.g.scene); this.s = null; this.seen = performance.now(); this.t = 0; this.model = null; this.av = '';
    this.tag = document.createElement('div'); this.tag.className = 'nametag'; document.body.appendChild(this.tag); this.pos = new THREE.Vector3(); this.face = 0; }
  async avatar(av){ if (av === this.av) return; this.av = av; const def = CHARACTERS.find(c => c.id === (OLD_AVATAR[av] || av)) || CHARACTERS[0], m = await loadCharacter(def);
    if (this.av !== av || !m) return; if (this.model) this.root.remove(this.model); this.model = m; this.root.add(m); this.def = def; }
  set(s){ if (!this.s) this.pos.set(s.x, s.y, s.z), this.face = s.fa; this.s = s; this.seen = performance.now(); this.avatar(s.av); this.tag.textContent = s.nm || ''; }
  update(dt, t){
    const s = this.s; if (!s) return; this.pos.lerp(new THREE.Vector3(s.x, s.y, s.z), Math.min(1, dt * 12)); this.face += Math.atan2(Math.sin(s.fa - this.face), Math.cos(s.fa - this.face)) * Math.min(1, dt * 12);
    this.root.position.copy(this.pos); this.root.rotation.y = this.face; this.phase = (this.phase || 0) + dt * s.sp * 2;
    /* one action object per swing, so a one-shot clip plays once and a wind-up can climb its levels (charge swing, 2026-12-04) */
    /* a swing record from the other player (swing id, clip, phase): keyed by id, a new id restarts the clip, between packets it runs on
       our own clock, never backwards; older players send only type/at and use the old way */
    let act = null; const w = s.a && okSwing(s.sw) ? s.sw : null;
    if (w){ const o = this.act, fresh = this.lastS !== s; this.lastS = s;
      if (o && o.id === w.i){ act = o; act.t = Math.min(act.dur, Math.max(act.t + dt, fresh ? w.ph * w.d : 0)); }
      else if (!o || !o.id || w.i > o.id) act = this.act = { id: w.i, type: s.a, clip: w.c, pose: w.p, tool: w.tl, dur: w.d, contactPhase: w.cp, clipStart: w.s0, clipContact: w.sc, clipEnd: w.se, t: w.ph * w.d, level: s.lv, w0: null };
      else act = o;
      if (fresh && act.id === w.i) Object.assign(act, swingFlags(w));
      act.phase = Math.min(1, act.t / act.dur); }
    else if (s.a){ const o = this.act; act = o && !o.id && o.type === s.a && s.at >= o.t - .05 ? o : (this.act = { type: s.a, t: s.at, dur: 1 }); act.t = s.at; act.level = s.lv; act.full = !!s.fu; act.chair = s.a === 'sit' && s.chair; } else this.act = null;
    this.anim.update(dt, { model: this.model, speed: s.sp, phase: this.phase, ground: !!s.g, vy: s.vy, action: act, hold: s.h, face: this.face, t, hideHeld: s.a === 'lift' });
    this.liftShow(dt, s);
    const v = this.pos.clone().add(new THREE.Vector3(0, (this.def ? this.def.size : 1.25) + .35, 0)).project(this.net.g.camera);
    const on = v.z < 1; this.tag.style.display = on ? '' : 'none'; if (on) this.tag.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`;
  }
  /* a friend's first-find lift: the same big plant over his head (farm.js placeLift), on our own clock from the moment the lift starts */
  liftShow(dt, s){ const L = this.lift, on = s.a === 'lift' && s.lc;
    if (L && (!on || L.id !== s.lc)){ L.mesh.removeFromParent(); this.lift = null; }
    if (!on) return; if (!this.lift){ this.lift = { ...liftCrop(s.lc, s.lg, this.model, this.root.position.y), id: s.lc, t: Math.max(0, s.at || 0) }; this.net.g.scene.add(this.lift.mesh); }
    const l = this.lift; l.t += dt; placeLift(l, this.root.position, l.t, TUNING.harvest.liftSec); }
  remove(){ this.anim.disposeSlash(); if (this.lift) this.lift.mesh.removeFromParent(); this.net.g.scene.remove(this.root); this.tag.remove(); Object.values(this.anim.held).forEach(m => this.net.g.scene.remove(m)); }
}

export class Net {
  constructor(game){ this.g = game;
    try{ const full = sessionStorage.getItem('fc-room-full'); if (full){ sessionStorage.removeItem('fc-room-full'); setTimeout(() => { this.code = full; this.setStatus('full'); game.hud?.say(i18n.lang === 'th' ? 'ห้อง ' + full + ' เต็มแล้ว (' + TUNING.net.maxPlayers + ' เครื่อง) ลองใหม่ทีหลังนะ' : 'Room ' + full + ' is full (' + TUNING.net.maxPlayers + ' devices). Try again later', 6000); }, 4000); } }catch(e){} this.id = rid(8); this.tx = null; this.code = ''; this.host = false; this.remotes = new Map(); this.sendT = 0; this.mobT = 0; this.dropN = 0; this.status = 'off'; this.listeners = []; this.roles = new Map(); this.role = ''; }
  get on(){ return !!this.tx; }
  get guest(){ return this.on && !this.host; }
  onStatus(f){ this.listeners.push(f); }
  setStatus(s){ this.status = s; this.listeners.forEach(f => f(s)); }
  async start(code, host, role = 'friend'){
    this.leave(); if (this.shared) return false; const gen = this.gen = (this.gen || 0) + 1; this.code = code; this.host = host; this.role = host ? 'host' : role; if (host) this.fam = this.famCode(); this.setStatus('connecting');
    const tx = await openTransport(code, this.id, m => { if (gen === this.gen) this.recv(m); });
    if (gen !== this.gen){ try{ tx?.close(); }catch(e){} return false; }   /* a newer Join / Make started while this one was still connecting: this one is dropped whole (its 9 s timer used to close the newer room) */
    this.tx = tx; if (!this.tx){ this.setStatus('fail'); return false; }
    this.via = this.tx.via; this.lan = this.tx.lan || '';
    if (!host){ this.g.guest = true; this.joinTimer = setTimeout(() => { if (this.shared || gen !== this.gen) return; this.leave(); this.setStatus('nohost'); this.g.hud.say(i18n.lang === 'th' ? 'ไม่มีใครเปิดห้อง ' + code + ' อยู่ ลองกดเข้าห้องใหม่นะ' : 'No one is hosting ' + code + '. Try Join again', 5000); }, 9000); }   /* no host's world came in 9 s: stop being a guest altogether, so the child's own island saves, grows and fights as usual (it stayed a half-guest, unsaved, until Leave room); they can press Join again */
    this.setStatus(host ? 'waiting' : 'joining'); this.send(this.hello());
    if (host) this.openDoor();
    this.g.track('together_start', { role: host ? 'host' : 'guest', via: this.via });
    addEventListener('pagehide', this.byeFn = () => this.tx?.unload ? this.tx.unload() : this.send({ k: 'bye' }));
    return true;
  }
  make(){ return this.start(rid(4), true); }
  join(code, typed){ code = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);   /* typed: the child chose FRIEND on purpose, so no family pass is used */
    let k = null; try{ k = JSON.parse(sessionStorage.getItem('fc-fam-pass') || 'null'); }catch(e){}   /* following the host to another room reloads this page: a family device stays family */
    if (!typed && k && k.room === code && typeof k.tk === 'string'){ this.famTok = k.tk; this.fam = k.fam; return this.start(code, false, 'family'); }
    return this.start(code, false); }
  /* FAMILY and FRIEND codes (owner 2026-12-21, mockup option B). The FRIEND code is the room itself, new every time a room opens.
     The FAMILY code never changes (until the owner changes it): it is a small 'door' the host listens on while a room is open.
     A family device knocks there, and the host answers with this round's room code and a secret; the secret in the hello is
     what makes the host count that device as family. A friend who only knows the room code joins as a friend. */
  famCode(){ let c = ''; try{ c = localStorage.getItem('fc-family-code') || ''; }catch(e){} if (!/^[A-Z]{4}$/.test(c)){ c = rid(4); try{ localStorage.setItem('fc-family-code', c); }catch(e){} } return c; }
  newFamCode(){ try{ localStorage.removeItem('fc-family-code'); sessionStorage.removeItem('fc-fam-passes'); }catch(e){} for (const id of this.roles.keys()) this.roles.set(id, 'friend');   /* a new code shuts out the old one: who came in by it is a friend from now on */
    const c = this.famCode(); if (this.host && this.on) this.openDoor(); else this.fam = c; this.setStatus(this.status); return c; }
  async openDoor(){ this.closeDoor(); const fam = this.fam = this.famCode(), gen = this.gen;
    const tok = this.famTok = rid(8);   /* this door's own id: a stale door never answers */
    const tx = await openTransport('D' + fam, this.id, m => { if (!(m && m.k === 'knock' && typeof m.f === 'string' && this.door === tx && this.host && this.tx)) return;
      const K = this.knocks ||= new Map(); let pass = K.get(m.f); if (!pass){ pass = rid(10); K.set(m.f, pass); const P = this.passes(); P.push(pass); this.passes(P.slice(-TUNING.net.familyPasses)); }   /* a device knocks again until answered: same pass */   /* one pass per family device, kept through the host's trips between rooms (each reloads the page) */
      try{ tx.send({ k: 'door', f: this.id, to: m.f, room: this.code, tk: pass }); }catch(e){} });
    if (gen !== this.gen || !this.host || !this.tx || fam !== this.fam || tok !== this.famTok){ try{ tx?.close(); }catch(e){} return; }   /* the room closed, or the code changed, while the door was opening */
    this.door = tx; }
  closeDoor(){ try{ this.door?.close(); }catch(e){} this.door = null; }
  async joinFamily(code){ const fam = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (fam.length !== 4) return false;
    this.leave(); if (this.shared) return false; const gen = this.gen = (this.gen || 0) + 1; this.code = fam; this.fam = fam; this.setStatus('knocking');
    let done; const got = new Promise(ok => done = ok);
    const tx = await openTransport('D' + fam, this.id, m => { if (m && m.k === 'door' && m.to === this.id && /^[A-Z]{4}$/.test(m.room) && typeof m.tk === 'string') done(m); });
    if (gen !== this.gen){ try{ tx?.close(); }catch(e){} return false; }
    if (!tx){ this.setStatus('fail'); return false; }
    const knock = () => { try{ tx.send({ k: 'knock', f: this.id }); }catch(e){} }; knock(); const iv = setInterval(knock, TUNING.net.knockEverySec * 1000);
    const m = await Promise.race([got, new Promise(ok => setTimeout(() => ok(null), TUNING.net.knockSec * 1000))]); clearInterval(iv); try{ tx.close(); }catch(e){}
    if (gen !== this.gen) return false;
    if (!m){ this.setStatus('nofamily'); this.g.hud.say(i18n.lang === 'th' ? 'เกาะบ้าน FAMILY ' + fam + ' ยังไม่ได้เปิดห้อง ให้เจ้าของเกาะกด "สร้างห้อง" ก่อนนะ' : 'Home island FAMILY ' + fam + ' has no room open. Ask the owner to press "Make a room"', 5000); return false; }
    this.famTok = m.tk; try{ sessionStorage.setItem('fc-fam-pass', JSON.stringify({ room: m.room, tk: m.tk, fam })); }catch(e){} const ok = await this.start(m.room, false, 'family'); this.fam = fam; return ok; }
  roleOf(id){ return this.roles.get(id) || 'friend'; }
  passes(v){ try{ if (v) sessionStorage.setItem('fc-fam-passes', JSON.stringify(v)); const P = JSON.parse(sessionStorage.getItem('fc-fam-passes') || '[]'); return Array.isArray(P) ? P.filter(x => typeof x === 'string') : []; }catch(e){ return v || []; } }
  hello(){ return { k: 'hello', av: this.g.player.avatar && this.g.player.avatar.id, nm: this.name(), ...(this.role === 'family' && this.famTok ? { fp: famProof(this.famTok, this.id) } : {}) }; }
  /* the host decides a device's role from its hellos, whatever packet came first (a movement packet can make the player before its hello does) */
  admit(m){ const fam = typeof m.fp === 'string' && this.passes().some(p => famProof(p, m.f) === m.fp), was = this.roles.get(m.f);
    if (fam) this.roles.set(m.f, 'family'); else if (!was) this.roles.set(m.f, 'friend');
    const now = this.roles.get(m.f), nm = typeof m.nm === 'string' ? m.nm.slice(0, 24) : '';
    if (now !== was && nm) this.g.hud.say(i18n.lang === 'th' ? nm + (now === 'family' ? ' (ครอบครัว) เข้ามาในเกาะแล้ว' : ' (เพื่อน) มาช่วยเล่นแล้ว') : nm + (now === 'family' ? ' (family) is on the island' : ' (friend) came to play'), 3500); }
  leave(){ this.closeDoor(); if (!this.tx) return; this.roles.clear(); removeEventListener('pagehide', this.byeFn); this.send({ k: 'bye' }); try{ this.tx.close(); }catch(e){} this.tx = null; for (const r of this.remotes.values()) r.remove(); this.remotes.clear(); this.g.room.fishing?.clearRemotes();
    if (this.g.room.id === 'home'){ const R = this.g.room; R.boatPending = R.boatRefund = R.boatWinner = null; R.boatDecisions?.clear(); }
    clearTimeout(this.joinTimer);
    if (this.started) this.g.track('together_end', { sec: Math.round((Date.now() - this.started) / 1000) }); this.started = 0; this.setStatus('off');
    if (this.shared || this.tainted || this.g.room.joining){ const url = new URL(location.href); if (url.searchParams.has('join')){ url.searchParams.delete('join'); location.replace(url.href); } else location.reload(); }   // keep guest saving blocked through pagehide
    else this.g.guest = false; }
  name(){ const a = this.g.player.avatar; return a ? a[i18n.lang] : ''; }
  send(m){ if (!this.tx) return; m.f = this.id; if ((m.k === 'blk' || m.k === 'drop' || m.k === 'hit') && this.g.room) m.r = this.g.room.id;   /* a block, drop or hit is for one room: a late one from the room we just left is not put into the next (GPT review 2026-12-20) */
    try{ this.tx.send(m); }catch(e){} }
  peer(id){ let r = this.remotes.get(id); if (!r){ r = new Remote(this, id); this.remotes.set(id, r); if (!this.started) this.started = Date.now(); this.setStatus('together'); this.g.sound.play('pop'); } return r; }

  followHome(role = 'join', room = 'home'){   /* a guest follows to another room; in the dungeon finish the local victory ceremony first */
    const g = this.g;
    if (g.room.id === 'dungeon' && g.room.rewardClosed === false && !g.player.balloon)
      g.room.afterReward ??= () => travel(g, room, role || null);
    else travel(g, room, role || null);
  }

  recv(m){
    if (!this.tx || !m || m.f === this.id || typeof m.k !== 'string' || (!this.host && !this.shared && m.k !== 'snap' && m.k !== 'hello' && m.k !== 'full')) return; const g = this.g, W = g.world;
    const num = v => Number.isFinite(v) ? v : 0, int = v => Number.isInteger(v) ? v : -1;
    switch (m.k){
      case 'hello':
        if (this.leavingRoom) break;
        // The guest can finish loading before the host's new transport is ready.
        if (!this.host && !this.hostId && !this.remotes.has(m.f) && SHARED.includes(g.room.id))
          this.send(this.hello());
        // Fall through to the existing greeting handler.
      case 'hello': if (this.host && !this.remotes.has(m.f) && this.remotes.size >= TUNING.net.maxPlayers - 1){ this.send({ k: 'full', to: m.f }); break; }   /* the room holds TUNING.net.maxPlayers devices (owner 2026-12-20) */
        if (this.host) this.admit(m);   /* FAMILY / FRIEND codes (owner 2026-12-21) */
        if (this.host) this.send(this.snapshot()); this.peer(m.f); this.sendT = 0; break;
      case 'full': if (!this.host && !this.shared && m.to === this.id){   /* reload as myself (the bag was opened as a guest's), then say why (GPT review 2026-12-20) */
          try{ sessionStorage.setItem('fc-room-full', this.code); }catch(e){} this.tainted = true; this.leave(); } break;
      case 'fox': if (g.room.id === 'home'){ if (g.room.fox) g.room.fox.onCoop(m); else if (m.ev === 'st' && m.f === this.hostId) g.room.hostFox = m.s; } break;   /* Zoomy Fox's kart with friends (quest-fox.js) */
      case 'snap':
        if (g.room.id === 'home' && this.shared && m.f !== this.hostId) break;   /* only the original host can settle a reserved kit */
        if (!this.host){
          if (g.room.id === 'dungeon' && m.room === 'dungeon'){
            if (this.dungeonSnapshotHost === m.f) break;
            this.dungeonSnapshotHost = m.f;
          }
          if (g.room.id === 'mine' && m.room === 'mine' && this.shared && this.hostId === m.f) break;   /* the mine: once per host; a later joiner's snapshot would roll back my own digs and pickups not yet at the host */
          this.hostId = m.f;
          if (SHARED.includes(m.room) && SHARED.includes(g.room.id) && m.room !== g.room.id && new URLSearchParams(location.search).get('from') !== m.room) travel(g, m.room, 'join');   /* joining a host who is on another island: go there */
        }
        // Fall through to the existing snapshot handler.
        if (!this.host && m.f === this.hostId && m.room === g.room.id){
          if (m.dungeonKey){
            const { c, x, z, reveal, door } = m.dungeonKey;
            if (door === true) g.room.receiveDoor?.('key');
            if (c === null || typeof c === 'string') g.room.receiveKey?.(c, num(x), num(z), reveal);
          }
          if (m.dungeonExplore) g.room.explore?.receive(m.dungeonExplore, true);
          g.room.breakables?.sync(m.props);
          if (g.room.breakables && Array.isArray(m.drops)){
            for (const row of m.drops){
              if (!Array.isArray(row)) continue;
              const [uid, id, n, x, y, z] = row;
              if (typeof uid === 'string' && uid.startsWith(m.f + ':crate:'))
                this.recv({ k: 'drop', f: m.f, uid, id, n, x, y, z });
            }
          }
        }
      case 'snap': if (!this.host && m.room === g.room.id){
        let ok = false; try{ ok = g.applySnapshot(m); }catch(e){ console.warn('snapshot', e); }   /* a snapshot that breaks half way has already changed the world: tainted (game.js) makes leave() reload the child's own island instead of saving this one over it */
        if (!ok){ if (this.shared) break;   /* a bad repeat snapshot: keep the host's world we are in (leaving here un-guested the player with the host's world in memory, and the next save wrote it over their own island) */
          this.leave(); g.hud.say(g.t('together_bad_snapshot'), 5000); break; }
        this.shared = true; this.tainted = false; clearTimeout(this.joinTimer); this.peer(m.f); this.hour(m.hr, m.dy, m.mv, true);
        if (this.role === 'family' && this.fam) try{ localStorage.setItem('fc-family-join', this.fam); }catch(e){}   /* next time: one tap 'Go to the home island' */
        { const u = new URL(location.href); if (u.searchParams.has('from')){ u.searchParams.delete('from'); history.replaceState(history.state, '', u.href); } } } break;   /* 'from' only guards the trip itself: after a reload it must not stop me following the host home */
      case 'st': if (!this.host && m.f === this.hostId) this.hour(m.hr, m.dy, m.mv);   /* everyone sees the host's time of day (owner 2026-12-05: two devices showed different times) */
        this.peer(m.f).set({ sw: okSwing(m.sw) ? m.sw : null, x: num(m.x), y: num(m.y), z: num(m.z), fa: num(m.fa), sp: num(m.sp), ph: 0, g: !!m.g, vy: num(m.vy), a: ['punch', 'slash', 'eat', 'hurt', 'mine', 'sit', 'tap', 'charge', 'strike', 'water', 'till', 'reap', 'pick', 'lift'].includes(m.a) ? m.a : null, at: num(m.at), chair: m.a === 'sit' && m.chair === 1, lv: Math.max(0, Math.min(3, int(m.lv))), fu: !!m.fu, h: ITEMS[m.h] ? m.h : 'hand', av: String(m.av || '').slice(0, 12), nm: String(m.nm || '').slice(0, 16), lc: m.a === 'lift' && typeof m.lc === 'string' && Object.hasOwn(CROPS, m.lc) ? m.lc : null, lg: m.lg === 1, year: isSchoolYear(m.year) ? m.year : null });
        if (m.bq) this.bossAnswer(m.f, int(m.bq.seq), int(m.bq.choice));
        break;
      case 'bash': if (W.inside(int(m.x), int(m.y), int(m.z))) g.mobs.bash(null, { x: int(m.x), y: int(m.y), z: int(m.z) }, true, { x: +m.mx, z: +m.mz }, m.s === undefined ? undefined : int(m.s)); break;   /* a skeleton hit a wall in the host's game */
      case 'knock': if (W.inside(int(m.x), int(m.y), int(m.z))) g.mobs.knock(null, { x: int(m.x), y: int(m.y), z: int(m.z) }, true); break;   /* a skeleton knocked on a door in the host's game */
      case 'blk': { if (m.r ? m.r !== g.room.id : g.room.id === 'mine') break; if (this.host && g.room.hostDigs && !m.b) break;   /* the mine: a friend's break is a dig request (onMineMsg), never a plain block change */ const x = int(m.x), y = int(m.y), z = int(m.z), b = int(m.b); if (W.inside(x, y, z) && b >= 0 && b < BLOCKS.length && BLOCKS[b].id !== 'bedrock'){ const was = W.get(x, y, z); W.set(x, y, z, b); g.deco.clear(x, z); g.bus.emit(b ? 'block_place' : 'block_break', { x, y, z, b, was, remote: true, ...(Array.isArray(m.n) && { n: m.n.slice(0, 3).map(v => Math.sign(int(v))) }) }); } break; }
      case 'drop': if (m.r ? m.r !== g.room.id : g.room.id === 'mine') break; if (this.host && g.room.hostDigs) break;   /* finds in the mine come from the host only */ if (typeof m.id === 'string' && ITEMS[m.id] && typeof m.uid === 'string') g.drops.spawn(m.id, num(m.x), num(m.y), num(m.z), { uid: m.uid, n: Math.max(1, Math.min(64, int(m.n))), remote: true, ...(Number.isFinite(m.w) && { wait: m.w }), ...(Number.isFinite(m.kx) && Number.isFinite(m.kz) && { roll: [Math.max(-4, Math.min(4, m.kx)), Math.max(-4, Math.min(4, m.kz))] }), to: typeof m.to === 'string' ? m.to.slice(0, 16) : undefined }); break;
      case 'reap': if (this.host) g.reap({ kind: m.kind, cells: m.cells, tree: m.tree, by: m.f }); break;   /* only the host resolves; `by` is the sender, never a field it wrote */
      case 'fert': if (this.host){ const x = int(m.x), y = int(m.y), z = int(m.z), r = this.remotes.get(m.f); if (!W.inside(x, y, z) || !r?.pos || (W.lock && W.lock(x, z))) break;
        const c = W.center(x, y, z); if (Math.hypot(c.x - r.pos.x, c.z - r.pos.z) < 3.5 && Math.abs(c.y - r.pos.y) < 3) g.farm.fertilise(x, y, z, m.f); } break;   /* the guest stands by the plot; the sack goes only when the host's answer comes back */
      case 'pullOpen': if (this.host && this.remotes.has(m.f)) g.pulls?.open(m.f, int(m.x), int(m.y), int(m.z)); break;
      case 'pullHit': if (this.host && typeof m.id === 'string' && g.pulls && Object.hasOwn(g.pulls.sessions, m.id)) g.pulls.hostHit(m.f, m.id, num(m.at)); break;
      case 'pullLeave': if (this.host && typeof m.id === 'string' && g.pulls && Object.hasOwn(g.pulls.sessions, m.id)) g.pulls.drop(m.f, m.id); break;
      case 'pull': if (!this.host && m.f === this.hostId && g.pulls){ const p = cleanPull(m); if (p) g.pulls.apply(p); } break;
      case 'fruit': if (!this.host && m.f === this.hostId && g.room.fruitTrees){ const id = int(m.id); if (id >= 0 && id < g.room.fruitTrees.trees.length) g.room.fruitTrees.heard({ id, r: m.r === 1 ? 1 : 0, ...(typeof m.by === 'string' && { by: m.by.slice(0, 16), n: Math.max(0, Math.min(64, int(m.n))), left: Math.max(1, Math.min(99, int(m.left))) }) }); } break;   /* only the host's word counts */
      case 'took': g.drops.remove(String(m.uid)); break;
      case 'farm': { const x = int(m.x), y = int(m.y), z = int(m.z); if (!W.inside(x, y, z)) break;
        if (m.w === 'till') g.farm.till(x, y, z); else if (m.w === 'water') g.farm.water(x, y, z); else if (m.w === 'dry'){ if (W.get(x, y, z) === BLOCKS.findIndex(b => b.id === 'farmwet')) W.set(x, y, z, BLOCKS.findIndex(b => b.id === 'farmland')); }
        else if (m.w === 'fert'){ if (!this.host && m.f === this.hostId){ g.farm.setFert(x, y, z, Math.max(0, int(m.fr))); if (m.by === this.id) g.player.fertHeard?.(x, y, z); } }   /* fertiliser comes only from the host */
        else if (m.w === 'crop' && typeof m.ty === 'string' && Object.hasOwn(g.farm.CROPS, m.ty)){ g.player.reapHeard?.(x, y, z, m.ty); g.farm.set(x, y, z, m.ty, Math.max(-1, Math.min(3, int(m.st))), m.rg === 1, m.gi === 1 && !this.host && m.f === this.hostId); } break; }   /* a giant only from the host (it rolls them) */   /* reapHeard: a guest hears the rustle of a crop it asked to reap only now */
      case 'star': g.room.collect && g.room.collect(g, int(m.n), true); break;
      case 'mobs':
        if (!this.host && (!g.room.waves || m.f === this.hostId) && Array.isArray(m.l)){
          const death = g.room.id === 'dungeon' && m.l.some((pose, i) => {
            const mob = g.mobs.list[i], player = g.player.body;
            return pose?.[4] === 1 && mob && !mob.dead &&
              Math.hypot(mob.body.x - player.x, mob.body.z - player.z) < TUNING.dungeonFx.fogFar;
          });
          g.mobs.follow(m.l);
          if (death) g.sound.play('mob-die', { cue: 'critterDeath', rate: 1, vol: .5 });
        }
        break;
      case 'coins': if (!this.host && m.f === this.hostId && m.to === this.id && typeof m.why === 'string' && m.why.startsWith('miniboss_') && typeof m.uid === 'string' && !(this.paidAwards ||= new Set()).has(m.uid) && this.paidAwards.add(m.uid)) g.coins.add(Math.max(0, Math.min(TUNING.zone.bossCoins, int(m.n))), m.why.slice(0, 24)); break;   /* the host paid me for helping beat a mini-boss (island-zones.js down) */
      case 'card': if (m.to === this.id && m.id === 'nightbone') g.mobs.gotCard('nightbone', g.player.body); break;   /* the host rolled the night card for a skeleton I beat */
      case 'hit': { if (m.r ? m.r !== g.room.id : g.room.id === 'mine') break; const dmg = Math.min(TUNING.gear.guestMobDamageCap, num(m.dmg)); if (this.host && dmg > 0){ const mob = g.mobs.list[int(m.i)]; if (mob && !mob.dead){ const killed = g.mobs.hit(mob, dmg, { x: num(m.x), z: num(m.z) }, 1, m.f);
        if (g.room.id === 'dungeon'){
          g.sound.mobHit(mob.kind);
          if (killed) g.sound.play('mob-die', { cue: 'critterDeath', rate: 1, vol: .5 });
        }
        if (killed){ const p = mob.body; g.mobs.dropLoot(mob, { x: p.x, y: p.y + .5, z: p.z }, m.f); g.track('mob_defeat', { mob: mob.kind, weapon: 'partner', hits: mob.hits }); } } } } break;
      case 'go':
        if (!this.host && m.f === this.hostId && SHARED.includes(g.room.id) && SHARED.includes(m.room) && m.room !== g.room.id)
          g.room.id === 'dungeon' ? this.followHome('join', m.room) : travel(g, m.room, 'join');
        break;
      case 'trade': if (!this.host && m.f === this.hostId) g.room.shop?.onTrade(m); break;
      case 'tdel': g.room.shop?.onDeliver(m); break;
      case 'tdok': if (m.f === this.hostId) g.room.shop?.onTook(m); break;
      case 'bbuild': if (this.host) g.room.onBoatBuild?.(g, m); break;
      case 'bbok':
      case 'boat':
        if (this.guest && m.f === this.hostId) g.room.settleBoatBuild?.(g, m);
        break;
      case 'sail':
        if (!this.host && m.f === this.hostId) g.room.setSail?.(g, false);
        break;
      case 'boss':
        if (!this.host && m.f === this.hostId) g.room.boss?.receivePose({
          x: num(m.x), z: num(m.z), fa: num(m.fa), hp: num(m.hp), max: num(m.max),
          st: m.st, first: m.first === true, mv: m.mv, brain: m.brain, gate: !!m.gate, walk: !!m.walk,
          phase: Math.max(0, Math.min(1, num(m.phase))), summoned: !!m.summoned, encounter: int(m.encounter),
          cheer: int(m.cheer), dialogue: m.dialogue, quizCoins: Math.max(0, int(m.quizCoins)),
          tele: m.tele && { x: num(m.tele.x), z: num(m.tele.z), face: num(m.tele.face) },
          minions: Array.isArray(m.minions) ? m.minions.filter(Array.isArray).map(p => [num(p[0]), num(p[1]), typeof p[2] === 'string' ? p[2] : null]) : []
        });
        break;
      case 'bquiz': this.bossAnswer(m.f, int(m.seq), int(m.choice)); break;
      case 'bhit':
        if (this.host && !this.remotes.get(m.f)?.balloon && this.remotes.has(m.f)){
          const boss = g.room.boss, from = { x: num(m.x), z: num(m.z) };
          const bonus = ITEMS[this.remotes.get(m.f)?.s?.h]?.backBonus || 1;
          if (boss?.inRoom(from)) boss.hitFrom(Math.max(0, Math.min(TUNING.boss.guestDamageCap, num(m.dmg))), from, m.f, Math.max(1, Math.min(bonus, num(m.b))), m.charged === true);
        }
        break;
      case 'bhfx': {
        const boss = g.room.boss, seq = int(m.seq);
        if (!this.host && m.f === this.hostId && boss){
          boss.receiveHitFx({ seq, attacker: m.id, damage: num(m.dmg),
            badge: Math.max(1, Math.min(TUNING.combatFx.badgeCap, int(m.badge))),
            back: m.back === true, charged: m.charged === true, lethal: m.lethal === true,
            from: { x: num(m.x), z: num(m.z) } });
        }
        break;
      }
      case 'bheart':
        if (this.host) g.room.boss?.receiveHeartLoss(m.f, int(m.seq));
        break;
      case 'batt':
        if (!this.host && m.f === this.hostId) g.room.boss?.receiveAttack(m.mv, num(m.x), num(m.z), num(m.fa), int(m.pass), int(m.seq));
        break;
      case 'breset':
        if (!this.host && m.f === this.hostId) g.room.resetBalloon?.(num(m.x), num(m.z));
        break;
      case 'ball':
        if (m.id === m.f) g.room.receiveBalloon?.(this.remotes.get(m.f), m.on === true, num(m.x), num(m.z), m.closed === true);
        break;
      case 'key':
        if (!this.host && m.f === this.hostId && (m.c === null || typeof m.c === 'string'))
          g.room.receiveKey?.(m.c, num(m.x), num(m.z), m.reveal);
        break;
      case 'propHit':
        if (this.host && Number.isInteger(m.lv))
          g.room.breakables?.guestHit(int(m.i), m.f, m.seq, m.lv);
        break;
      case 'propState':
        if (this.guest && m.f === this.hostId) g.room.breakables?.apply(int(m.i), m.hits, true);
        break;
      case 'dExplore':
      case 'dPuzzle':
        if (this.host && this.remotes.has(m.f)) g.room.explore?.handle(m, m.f);
        break;
      case 'dExploreState':
        if (this.guest && m.f === this.hostId) g.room.explore?.receive(m);
        break;
      case 'dWaves':
        if (!this.host && m.f === this.hostId) g.room.waves?.receive(m);
        break;
      case 'dWaveHit':
        if (!this.host && m.f === this.hostId && m.id === this.id && g.room.waves &&
            (m.amount === TUNING.dungeonWaves.waveRushDamage || m.amount === TUNING.dungeonWaves.redHeartDamage))
          g.room.waves.receiveImpact(m.amount, m.seq);
        break;
      case 'door':
        if (!this.host && m.f === this.hostId && typeof m.id === 'string') g.room.receiveDoor?.(m.id);
        break;
      case 'dbest':
        if (!this.host && m.f === this.hostId) g.room.receiveBest?.(num(m.sec));
        break;
      case 'reward':
        if (m.id === m.f && this.remotes.has(m.f)) receiveReward(g, m.id, m.items);
        break;
      case 'dexit':
        if (this.host && g.room.canExit?.(this.remotes.get(m.f)?.s)) leadTravel(g, 'skull');
        break;
      case 'fish': g.room.fishing?.recvRemote(m); break;
      case 'mine': if (g.room.id === 'mine') g.room.onMineMsg?.(g, m); break;   /* the mine with friends: lift power, a guest's dig (mine.js) */
      case 'bite': if (!this.host && m.f === this.hostId && m.to === this.id && g.room.hostBites){ const mob = g.mobs.list[int(m.i)]; if (mob && !mob.dead) g.mobs.bite(mob); } break;   /* an angry critter in the host's game bit me (mine: owner pick 2026-12-20) */   /* another player's cast, bite, catch pop or cheer: shown only, never decides a catch; older clients ignore the unknown k */
      case 'bye':
        if (!this.traveling && this.host) g.room.dropKey?.(this.remotes.get(m.f));
        if (!this.traveling && !this.host && SHARED.includes(g.room.id) && m.f === this.hostId && this.remotes.has(m.f)){
          g.hud.say(i18n.lang === 'th' ? 'เจ้าของเกมออกไปแล้ว' : 'The host left', 2300);
          setTimeout(() => {
            if (this.hostId !== m.f) return;
            this.followHome(null);
          }, 2300);
        }
        // Fall through to the existing peer cleanup.
      case 'bye': { g.room.fishing?.dropRemote(m.f); if (this.host) g.pulls?.dropPeer(m.f); const r = this.remotes.get(m.f); if (r){ r.remove(); this.remotes.delete(m.f); } if (!this.remotes.size) this.setStatus(this.host ? 'waiting' : 'nohost'); break; }
    }
  }
  bossAnswer(id, seq, choice){
    if (this.host && this.remotes.has(id)) this.g.room.boss?.talk?.answer(seq, choice);
  }
  // the host's island clock is the shared one: guests take its hour from snap and from every host st message
  hour(h, dy, mv, snap){ const d = this.g.day; h = Number(h); if (!d || !Number.isFinite(h)) return; if (Number.isInteger(dy) && dy >= 0) d.d = dy;
    if (Number.isInteger(mv) && mv >= 0) d.hostMv = snap || !Number.isInteger(d.hostMv) ? mv : Math.max(d.hostMv, mv);   /* mv: the host's Fishy Cat move (2 x day + half), one-way: a late or old message never sends him back (final review 2, I2) */
    d.sync(((h % 24) + 24) % 24); }   /* dy: the host's island day (the Fishy Cat's stall stop); older hosts send neither dy nor mv */
  hostMove(){ const k = this.g.room && this.g.room.kradok; return this.host && k ? k.sched().m : null; }   /* the move the host's own clock gives now (sent with every 'st' and the snapshot) */
  snapshot(){ const g = this.g; return { k: 'snap', room: g.room.id, saveVer: g.room.saveVer, N: g.world.N, props: g.room.breakables?.snapshot(), dungeonExplore: g.room.explore?.state.snapshot(), dungeonKey: g.room.keySnapshot?.(), mine: g.room.mineSnapshot?.(), hr: g.day ? +g.day.h.toFixed(3) : null, dy: g.day ? g.day.d : null, mv: this.hostMove(), boat: g.room.boatBuilt ? 1 : 0, bridge: (g.room.beaver ? g.room.beaver.s : g.room.beaverSaved)?.bridgeBuilt ? 1 : 0, fox: g.room.fox?.coopState?.(), ...g.room.boatWinner, trade: g.room.trade ? g.room.trade.save() : null, world: g.world.save(), lights: g.lights ? g.lights.save() : undefined, farm: g.farm.save(), stars: g.room.got ? [...g.room.got] : [], fruit: g.room.fruitTrees ? g.room.fruitTrees.snapshot() : undefined, drops: g.drops.list.map(d => [d.uid, d.id, d.n, +d.body.x.toFixed(2), +d.body.y.toFixed(2), +d.body.z.toFixed(2), d.to || '']) }; }
  update(dt, t){
    if (!this.tx) return; const P = this.g.player, b = P.body;
    if (P.action?.id && P.action.id !== this.lastSw){ this.lastSw = P.action.id; this.sendT = 0; }   /* a new swing is sent at once, so the others see it restart */
    if ((this.sendT -= dt) <= 0){ this.sendT = .1; const a = P.seatSpot ? P.sitPose : P.action || P.sitPose;   // (owner 2026-12-09)
      this.send({ k: 'st', x: +b.x.toFixed(3), y: +b.y.toFixed(3), z: +b.z.toFixed(3), fa: +P.face.toFixed(3), sp: +P.speed.toFixed(2), g: b.ground ? 1 : 0, vy: +b.vy.toFixed(2), a: a ? a.type : null, ...(a?.chair ? { chair: 1 } : {}), ...(a?.type === 'lift' && a.crop ? { lc: a.crop, lg: a.giant ? 1 : 0 } : {}), at: a ? +a.t.toFixed(2) : 0, lv: a && a.level || 0, fu: a && a.full ? 1 : 0, ...(a && a.id ? { sw: { combat: a.effect === 'combat', crit: a.crit === true, i: a.id, c: a.clip, p: a.pose, tl: a.tool, ph: +a.phase.toFixed(3), d: a.dur, cp: a.contactPhase, s0: a.clipStart, sc: a.clipContact, se: a.clipEnd } } : {}), h: a && a.id ? a.itemId : this.g.holding(), av: P.avatar && P.avatar.id, nm: this.name(), year: this.g.profile?.year, bq: this.g.room.boss?.talk?.pendingAnswer, ...(this.host && this.g.day ? { hr: +this.g.day.h.toFixed(3), dy: this.g.day.d, ...(Number.isInteger(this.hostMove()) ? { mv: this.hostMove() } : {}) } : {}) }); }
    if (this.host && this.remotes.size && (this.mobT -= dt) <= 0){ this.mobT = .1; this.send({ k: 'mobs', l: this.g.mobs.list.map(m => [+m.body.x.toFixed(2), +m.body.y.toFixed(2), +m.body.z.toFixed(2), +m.g.rotation.y.toFixed(2), m.dead ? 1 : 0, m.raider || m.hunter ? m.kind : 0, +((m.hp ?? 1) / (m.maxHp || 1)).toFixed(2), +(m.fightT || 0).toFixed(1), m.hunter ? (m.isBig ? 2 : 1) + (m.leaving ? 4 : 0) : 0, m.hunter ? m.target : 0]) }); }   /* 6th: a night raider's or hunter's kind (0 = neither); 9th: a night hunter (1, 2 = big, +4 = crumbling at dawn), 10th: whom it hunts, 7th: HP left 0-1 and 8th: seconds the fight readout still shows (engine/ui/readouts.js), so both children see one gauge */
    for (const [id, r] of this.remotes){
      r.update(dt, t);
      if (performance.now() - r.seen > 12000) this.recv({ k: 'bye', f: id });
    }
  }
  joinUrl(){ const base = (this.lan && /localhost|127\.0\.0\.1/.test(location.hostname)) ? this.lan + location.pathname.replace(/^.*\//, '/') : location.origin + location.pathname; return base + '?join=' + this.code; }
}
