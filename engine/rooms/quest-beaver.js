// Uncle Beaver's "fix my workshop" quest (bridge-game session request, familycraft-home/bridge/ISLAND-REQUEST.md sections 3, 7, 8).
// Mirrors quest-fox.js: the workshop starts as a see-through ghost; the family brings planks, stone and rope and fits floor, walls and roof.
// Then talking to Beaver opens his bridge game. Wages: the island pays (never msg.coins) on 'fc-bridge-result': a story job on its first pass,
// the daily job once per calendar day across both bands. The first job 1 pass also builds a real wooden bridge on the island.
import * as THREE from 'three';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { iconOf } from '../ui/hud.js';
import { clay } from '../fx/materials.js';
import { BLOCK } from '../world/voxel.js';

const PARTS = [
  { id: 'floor', item: 'planks', n: () => TUNING.beaverQuest.floorPlanks, th: 'พื้นเพิง', en: 'Floor', done: 'D1', sound: 'place' },
  { id: 'walls', item: 'stone',  n: () => TUNING.beaverQuest.wallStone,   th: 'ฐานและผนัง', en: 'Walls', done: 'D2', sound: 'pop' },
  { id: 'roof',  item: 'rope',   n: () => TUNING.beaverQuest.roofRope,    th: 'หลังคา', en: 'Roof', done: 'D3', sound: 'star' }
];
const T = {
  th: { O1: 'โอ๊ะ แบบเพิงช่างของลุง! ขอบใจมากนะ', O2: 'ช่วยลุงสร้างเพิงช่างหน่อยได้ไหม? ต้องมีที่ทำงานก่อนถึงจะสร้างสะพานได้', A1: 'เริ่มที่พื้นก่อนเลย!',
        N0: 'ลุงอยากสร้างเพิงช่าง แต่ยังไม่มีแบบเลย ลองไปถามจิ้งจอกซิ่งดูสิ', R1: 'ของยังไม่พอนะ ไปหาเพิ่มกัน!', T1: 'ไม้แผ่นทำจากท่อนไม้ในเมนูประดิษฐ์', T2: 'ใช้อีเต้อขุดหินมานะ', T3: 'เชือกทำจากใบไม้ในเมนูประดิษฐ์',
        D0: 'ไปที่เพิงแล้วกดใส่ชิ้นส่วนเลย!', D1: 'พื้นแน่นดี!', D2: 'ผนังตั้งตรงสวยเลย!', D3: 'หลังคามัดเชือกแน่นแล้ว!', F1: 'เพิงช่างเสร็จแล้ว!', F2: 'มาคุยกับลุงเมื่อพร้อมสร้างสะพานนะ',
        B1: 'สะพานจริงสร้างเสร็จแล้ว ข้ามได้เลย!', help: 'ช่วยสร้าง', later: 'ไว้ก่อน', fit: 'ใส่',
        g_plan: 'หาแบบเพิงช่างจากจิ้งจอกซิ่ง', g_offer: 'คุยกับลุงบีเวอร์', g_floor: 'ทำพื้นเพิง: ไม้แผ่น {a}/{b}', g_walls: 'ทำผนัง: หิน {a}/{b}', g_roof: 'ทำหลังคา: เชือก {a}/{b}', g_open: 'คุยกับลุงบีเวอร์เพื่อสร้างสะพาน' },
  en: { O1: "Oh, my workshop plan! Thank you!", O2: "Will you help me build my workshop? I need a place to work before I can build bridges.", A1: "Let's start with the floor!",
        N0: "I'd love a workshop, but I have no plan yet. Ask Zoomy Fox!", R1: "We're a bit short, let's find some more!", T1: 'Turn logs into planks in the crafting menu', T2: 'Dig some stone with your pickaxe', T3: 'Twist leaves into rope in the crafting menu',
        D0: 'Walk up to the workshop and press Fit!', D1: 'Nice solid floor!', D2: 'The walls stand nice and straight!', D3: 'The roof is tied down tight!', F1: 'The workshop is finished!', F2: "Talk to me when you're ready to build bridges!",
        B1: 'The real bridge is built. Off you go across!', help: 'Help build', later: 'Not now', fit: 'Fit ',
        g_plan: 'Get the workshop plan from Zoomy Fox', g_offer: 'Talk to Uncle Beaver', g_floor: 'Build the floor: planks {a}/{b}', g_walls: 'Build the walls: stone {a}/{b}', g_roof: 'Tie the roof: rope {a}/{b}', g_open: 'Talk to Uncle Beaver to build bridges' }
};
const FACE = { O1: 'laugh', O2: 'point', A1: 'smug', N0: 'shock', R1: 'shock', T1: 'point', T2: 'point', T3: 'point', D0: 'smug', D1: 'laugh', D2: 'laugh', D3: 'laugh', F1: 'laugh', F2: 'smug', B1: 'laugh' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export class BeaverQuest {
  // npc: from Npcs.add (prop = workshop with named parts); bridgeAt: [x0, x1, z] cells the real bridge spans
  constructor(game, npc, saved, bridgeAt){
    this.g = game; this.npc = npc; this.shop = npc.prop; this.bridgeAt = bridgeAt; npc.quest = this;
    this.s = Object.assign({ stage: 0, accepted: false, t0: 0, bridgePaid: [], bridgeDailyDay: '', bridgeBuilt: false }, saved || {});
    this.ghost = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .34, depthWrite: false, roughness: 1 });
    this.glow = new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#ffb300', emissiveIntensity: .5, transparent: true, opacity: .5, depthWrite: false });
    for (const p of PARTS) this.shop.userData.parts[p.id].traverse(o => { if (o.isMesh){ o.userData.solid = o.material; o.userData.shadow = o.castShadow; } });
    this.btn = document.createElement('button'); this.btn.className = 'npc-talk fit'; this.btn.hidden = true; this.btn.onclick = () => this.fit(); document.body.appendChild(this.btn);
    game.npcs.onBridge = r => this.paid(r);
    game.bus.on('inv', () => this.refresh()); this.paint(); this.bridgeOn = false; this.syncBridge();
  }
  w(k, v){ let s = T[i18n.lang][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; }
  part(){ return PARTS[this.s.stage]; }
  have(){ const p = this.part(); return p ? this.g.inv.count(p.item) : 0; }
  hasPlan(){ return this.g.inv.count('plan_beaver') > 0; }
  paint(){ PARTS.forEach((p, i) => this.shop.userData.parts[p.id].traverse(o => { if (!o.isMesh) return; const solid = i < this.s.stage; o.material = solid ? o.userData.solid : i === this.s.stage && this.s.accepted ? this.glow : this.ghost; o.castShadow = solid && o.userData.shadow; })); }
  goal(){ const s = this.s; if (s.stage >= 3 || !s.accepted) return '';   /* open world (owner 2026-12-03): no sign until the player takes the job */ const p = this.part(); return this.w('g_' + p.id, { a: Math.min(this.have(), p.n()), b: p.n() }); }
  // the fox quest owns the goal line until its kart is built; after that Beaver's goal shows when he has something to ask
  refresh(){ this.btnKey = ''; }
  sign(){ const F = this.g.room && this.g.room.fox; this.g.hud.say(F ? F.line() : this.goal()); }   // one shared goal sign (fox first, then Beaver), so finishing here never blanks a fox job
  card(id, extra){ return Object.assign({ face: FACE[id], text: this.w(id), voice: 'quest/' + id }, extra); }   // voice: <npc voice>/quest/<id>-<th|en>.mp3 (ElevenLabs, 2026-12-05)
  hint(){ return { planks: 'T1', stone: 'T2', rope: 'T3' }[this.part().item]; }
  script(){
    const s = this.s; if (s.stage >= 3) return null;
    // free order (owner 2026-12-09): Beaver asks for help on the first talk, no plan from Zoomy Fox needed
    if (!s.accepted) return [this.card('O2', { ok: this.w('help'), later: this.w('later'), onOk: () => this.accept() })];
    return this.have() >= this.part().n() ? [this.card('D0')] : [this.card('R1'), this.card(this.hint())];
  }
  accept(){ const s = this.s; s.accepted = true; s.t0 = Date.now(); if (this.hasPlan()){ this.g.inv.remove('plan_beaver', 1); this.g.bus.emit('inv', { gained: -1, slot: -1 }); } this.g.track('beaver_offer_answered', { answer: 'help' });
    this.paint(); this.sign(); this.g.saveSoon(); return [this.card('A1'), ...(this.have() >= this.part().n() ? [this.card('D0')] : [this.card(this.hint())])]; }
  near(){ const P = this.g.player.body, K = this.shop.position; return Math.hypot(P.x - K.x, P.z - K.z) < TUNING.beaverQuest.deliveryRange; }
  fit(){
    const g = this.g, s = this.s, p = this.part(); if (!p || !s.accepted || g.talking || !this.near()) return; const need = p.n(), have = this.have();
    if (have < need){ g.sound.play('no'); return g.npcs.say(this.npc, [this.card('R1'), this.card(this.hint())]); }
    g.inv.remove(p.item, need); g.bus.emit('inv', { gained: -need, slot: -1 }); s.stage++; this.paint(); g.sound.play(p.sound); g.cam.shake = .15;
    g.particles.burst(this.shop.position.clone().add(new THREE.Vector3(0, .8, 0)), { color: '#ffc94d', shape: 'star', n: 14, speed: 3 });
    g.track('beaver_delivery', { slot: p.id }); const cards = [this.card(p.done)];
    if (s.stage >= 3){ cards.push(this.card('F1'), this.card('F2')); g.sound.play('star'); g.track('beaver_workshop_completed', { elapsed_since_accept_s: Math.round((Date.now() - s.t0) / 1000) }); }
    this.sign(); g.saveSoon(); g.save && g.save(); g.npcs.say(this.npc, cards);
  }
  // wage from the bridge page: story jobs pay on their first pass only, the daily job once per calendar day (both bands share one daily flag)
  paid(r){
    if (!r || r.passed !== true || typeof r.job !== 'string') return; const s = this.s, g = this.g, wage = TUNING.coins.bridgeJob; let pay = false;
    if (r.job.startsWith('daily-')){ const d = today(); if (s.bridgeDailyDay !== d){ s.bridgeDailyDay = d; pay = true; } }
    else if (/^[abc][1-8]$/.test(r.job) && !s.bridgePaid.includes(r.job)){ s.bridgePaid.push(r.job); pay = true; }
    if (pay && wage > 0){ g.coins.add(wage, 'bridge_job'); this.afterGame(() => g.hud.say(g.npcs.w(this.npc, 'wage', { n: wage }), 4000)); }   /* shown once the game page is closed (it sat hidden under the frame) */
    if (['a1', 'b1', 'c1'].includes(r.job) && !s.bridgeBuilt){ s.bridgeBuilt = true; if (!g.guest){ this.bridgeOn = true; this.buildBridge(true); if (g.net.host && g.net.remotes.size) g.net.send(g.net.snapshot()); } }   /* guests already here get the bridge with a fresh snapshot (its planks are not block events) */   /* on a friend's island the bridge is the host's to build: ours waits at home */
    g.saveSoon(); g.save && g.save();
  }
  // a real wooden bridge on the island (decoration you can walk on: plank blocks across the gap, rope rails as models)
  buildBridge(cheer, railsOnly = false){
    const g = this.g, W = g.world, [x0, x1, z] = this.bridgeAt; let y = 1; for (const x of [x0 - 1, x1 + 1]) y = Math.max(y, W.top(x, z) || 1);
    const lk = W.lock; W.lock = null; if (!railsOnly) for (let x = x0; x <= x1; x++) for (const dz of [0, 1]) W.set(x, y - 1, z + dz, BLOCK.planks); W.lock = lk;
    if (!this.rails){ const grp = this.rails = new THREE.Group(), rope = clay('#D9B27A'), post = clay('#8A5A34');
      for (const dz of [-.5, 1.5]) for (let x = x0; x <= x1 + 1; x += 2){ const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .9, 8), post); p.position.set(W.wx(x) - .5, y + .45, W.wx(z) + dz); p.castShadow = true; grp.add(p); }
      for (const dz of [-.5, 1.5]){ const r = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, x1 - x0 + 1, 8), rope); r.rotation.z = Math.PI / 2; r.position.set((W.wx(x0) + W.wx(x1)) / 2, y + .75, W.wx(z) + dz); grp.add(r); }
      g.scene.add(grp); }
    this.rails.visible = true;
    if (cheer){ g.sound.play('star'); g.particles.burst(new THREE.Vector3((W.wx(x0) + W.wx(x1)) / 2, y + 1, W.wx(z) + .5), { color: '#ffc94d', shape: 'star', n: 20, speed: 4 }); g.track('beaver_bridge_built', {}); this.afterGame(() => setTimeout(() => g.npcs.say(this.npc, [this.card('B1')]), 1500)); }
  }
  // runs fn once Beaver's game page is closed and no talk is open (bug hunt 2, 2026-12-20: the B1 card and the wage line came while the frame covered the island, so nobody saw them)
  afterGame(fn){ const g = this.g, go = () => g.npcs.frameEl || g.npcs.talking ? setTimeout(go, 400) : fn(); go(); }
  // a guest sees the host's bridge, never its own (bug hunt 2: the guest's bridge stood on a host island that had none, and the host saw the guest walk on air)
  syncBridge(){ const g = this.g, want = g.guest ? g.room.hostBridge === true : this.s.bridgeBuilt === true; if (want === this.bridgeOn) return; this.bridgeOn = want;
    if (want) this.buildBridge(false, g.guest); else if (this.rails) this.rails.visible = false; }
  update(dt, t){
    this.syncBridge();
    const g = this.g, s = this.s, p = this.part(); if (s.accepted && p) this.glow.opacity = .38 + Math.sin(t * 4) * .16;
    const near = !!(s.accepted && p && !g.talking && this.near()), key = near ? p.id + this.have() + i18n.lang : '';
    if (this.btn.hidden === near) this.btn.hidden = !near;
    if (key !== this.btnKey){ this.btnKey = key; if (near){ const have = Math.min(this.have(), p.n()), ok = have >= p.n(); this.btn.classList.toggle('short', !ok);
      this.btn.innerHTML = `<i class="it">${iconOf(p.item)}</i><span>${this.w('fit')}${p[i18n.lang]} ${have}/${p.n()}</span>`; } }
  }
  save(){ return { ...this.s }; }
}
