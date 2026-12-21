// Zoomy Fox's "fix my kart" quest: the first build-to-unlock quest (design/island/fox-quest-spec.md, by Codex).
// The kart starts as a see-through ghost. The family brings planks and a stone, fits three assemblies in order
// (frame, wheels, rear), the banner rises, and from then on talking to Fox opens his race.
// Built to the spec with these simplifications for the first play-test (listed in ENGINE.md): hints follow what is
// missing instead of a strict tutorial order, and co-op guests do not yet share the quest state.
import * as THREE from 'three';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { iconOf } from '../ui/hud.js';
import { batteryNeed, canRace, WORDS as BW } from './battery-logic.js';
import { openBench, openCircuit } from '../ui/battery-games.js';
import { BLOCK } from '../world/voxel.js';
import { guestLedger } from './trade-shop.js';

const PARTS = [
  { id: 'frame',  item: 'planks', n: () => TUNING.fox.framePlanks, th: 'ฐานรถ', en: 'Frame',      done: 'D1', sound: 'place' },
  { id: 'wheels', item: 'stone',  n: () => TUNING.fox.wheelStone,  th: 'ชุดล้อ', en: 'Wheel set',  done: 'D2', sound: 'pop' },
  { id: 'rear',   item: 'planks', n: () => TUNING.fox.rearPlanks,  th: 'ชุดท้ายรถ', en: 'Rear',    done: 'D3', sound: 'star' }
];
const T = {
  th: { O1: 'ฉันซิ่งเก่งนะ แต่รถยังประกอบไม่เสร็จ!', O2: 'ช่วยฉันหาของมาประกอบรถได้ไหม?', A1: 'เริ่มที่ฐานรถกันเลย!',
        T1: 'ใช้ขวานตัดต้นไม้หลังลานนะ!', T2: 'ใช้ท่อนไม้ทำไม้แผ่นในเมนูประดิษฐ์นะ!', T3: 'ใช้อีเต้อขุดหินทางใต้ของลานนะ!',
        R1: 'ของยังไม่พอ มาหาเพิ่มกันเถอะ!', D0: 'ไปที่รถแล้วกดใส่ชิ้นส่วนเลย!', D1: 'ฐานแน่นแล้ว หางฉันไม่หล่นแน่!', D2: 'ล้อครบแล้ว เท้าฉันได้พักซะที!',
        D3: 'แถบท้ายรถจี๊ดกว่าหางฉันอีก!', F1: 'รถเสร็จแล้ว ชูธงเลย!', F2: 'พร้อมซิ่งเมื่อไหร่ มาคุยกับฉันนะ!', W1: 'เอาแบบเพิงช่างไปให้บีเวอร์เลย!',
        help: 'ช่วยซ่อม', later: 'ไว้ก่อน', next: 'ต่อไป', close: 'ปิด', fit: 'ใส่',
        g_offer: 'คุยกับจิ้งจอกซิ่ง', g_frame: 'ทำฐานรถ: ไม้แผ่น {a}/{b}', g_wheels: 'ใส่ล้อ: หิน {a}/{b}', g_rear: 'ใส่ท้ายรถ: ไม้แผ่น {a}/{b}', g_open: 'คุยกับจิ้งจอกซิ่งเพื่อแข่งรถ', g_won: 'เอาแบบไปให้บีเวอร์ (เร็วๆ นี้)',
        apples: 'จิ้งจอกซิ่งให้แอปเปิล {n} ลูก', plan: 'ได้ "แบบเพิงช่างบีเวอร์"',
        /* battery step (owner 2026-12-16, S1; wording checked against KS2: โลหะ, ไฟฟ้า, วงจร; iron + copper from 2026-12-17) */
        B1: 'รถเสร็จแล้ว แต่ไฟหน้ายังมืดตื๋อ ไม่มีไฟฟ้าเลย!', B2: 'เคล็ดลับนะ: ทองแดงกับเหล็ก โลหะสองชนิดที่ต่างกัน มีครีมเคมีคั่นกลาง กลายเป็นแบตเตอรี่!',
        H1: 'เหล็กสีเทาซ่อนอยู่ใต้หิน ใช้อีเต้อขุดลงไปนะ!', H2: 'ทองแดงสีส้มซ่อนอยู่ใต้หิน ขุดลงไปเลย!', B3: 'ของครบแล้ว! ไปที่รถแล้วกดทำแบตเตอรี่เลย!',
        B5: 'ทำแบตเองได้ด้วย! เก่งกว่าฉันอีกนะเนี่ย', B6: 'ใส่แบตแล้วต่อวงจรให้ครบ ไฟฟ้าจะไหลครบวงเลย!', B7: 'ไฟติดแล้ว! รถฉันตาโตกว่าฉันอีก!',
        J1: 'รถเราแข่งได้แล้ว แต่ไฟหน้ายังมืดอยู่ ช่วยทำแบตเตอรี่ให้หน่อยได้ไหม?', helpBat: 'ช่วยทำ', race: 'แข่งเลย', bagFull: 'กระเป๋าเต็มแล้ว ทิ้งของบางชิ้นก่อนนะ',
        hostFirst: 'ให้เจ้าของเกาะมารับงานจากฉันก่อนนะ แล้วค่อยช่วยกันซ่อม!', helped: 'เพื่อนช่วยใส่{p}แล้ว!', helpedLamp: 'เพื่อนช่วยต่อไฟหน้ารถแล้ว!', thanks: 'จิ้งจอกซิ่งขอบคุณที่มาช่วย! ได้แอปเปิล {n} ลูก รออยู่ที่เกาะของเรา', make: 'ทำแบตเตอรี่', fitBat: 'ใส่แบตเตอรี่', g_bat: 'ทำแบตเตอรี่: เหล็ก {a}/{b} · ทองแดง {c}/{d}', g_make: 'ไปที่รถแล้วกดทำแบตเตอรี่', g_fit: 'ใส่แบตเตอรี่ที่รถ' },
  en: { O1: "I'm fast, but my kart is still in pieces!", O2: 'Will you find the bits to build my kart?', A1: "Let's start with the frame!",
        T1: 'Use your axe on a tree past the pit!', T2: 'Turn a log into planks in the crafting menu!', T3: 'Use your pickaxe on the rock south of the pit!',
        R1: "We're a bit short, so let's find some more!", D0: 'Walk up to the kart and press Fit part!', D1: "That's a sturdy frame for my fluffy tail!", D2: 'Wheels on, paws off!',
        D3: 'Those stripes are flashier than my tail!', F1: 'Kart complete, raise the banner!', F2: "Talk to me when you're ready to race!", W1: 'Take the workshop plan to Beaver!',
        help: 'Help fix it', later: 'Not now', next: 'Next', close: 'Close', fit: 'Fit ',
        g_offer: 'Talk to Zoomy Fox', g_frame: 'Build the frame: planks {a}/{b}', g_wheels: 'Fit the wheels: stone {a}/{b}', g_rear: 'Fit the rear: planks {a}/{b}', g_open: 'Talk to Zoomy Fox to race', g_won: 'Take the plan to Beaver (coming soon)',
        apples: 'Zoomy Fox gives you {n} apples', plan: 'You got "Beaver\'s Workshop Plan"',
        B1: "The kart's built, but the lamps are dead dark. No electricity!", B2: 'Secret trick: copper and iron, two different metals, with paste between. That makes a battery!',
        H1: 'Grey iron hides under the rock. Dig down with your pickaxe!', H2: 'Orange copper hides under the rock. Dig down!', B3: 'Got it all! Go to the kart and press Make battery!',
        B5: 'You made a battery yourself! Even cleverer than me!', B6: 'Fit it and complete the circuit, and electricity flows all the way round!', B7: "Lamps on! My kart's got bigger eyes than me!",
        J1: 'The kart races, but its lamps are still dark. Will you make it a battery?', helpBat: 'Help', race: 'Race now', bagFull: 'Your bag is full. Make some room first.',
        hostFirst: 'Ask the island owner to take my job first, then you can help fix it!', helped: 'A friend fitted the {p}!', helpedLamp: 'A friend lit the kart lamps!', thanks: 'Zoomy Fox thanks you for helping! {n} apples are waiting on your own island', make: 'Make battery', fitBat: 'Fit battery', g_bat: 'Make a battery: iron {a}/{b} · copper {c}/{d}', g_make: 'Go to the kart and press Make battery', g_fit: 'Fit the battery in the kart' }
};
const FACE = { O1: 'grin', O2: 'wow', A1: 'grin', T1: 'grin', T2: 'wow', T3: 'grin', R1: 'wow', D0: 'grin', D1: 'clap', D2: 'clap', D3: 'wow', F1: 'clap', F2: 'grin', W1: 'clap', B1: 'oops', B2: 'explain', H1: 'point', H2: 'point', B3: 'grin', B5: 'battery', B6: 'dare', B7: 'laugh', J1: 'oops' };

export class FoxQuest {
  // npc: the entry from Npcs.add (its prop is the kart, built with named parts); plot: the scene from buildRacePlot (has the banner)
  constructor(game, npc, plot, saved, spots, lap){
    this.g = game; this.lap = lap ? lapPath(game.world, lap) : null; this.lapS = 0; this.kartY = npc.prop.position.y; this.npc = npc; this.banner = plot.userData.banner; this.spots = spots; this.kart = npc.prop; npc.quest = this;
    this.s = Object.assign({ stage: 0, accepted: false, t0: 0, won: false, apples: false, batReq: false, lit: false, batJob: false }, saved || {});   // stage: 0..2 = next part to fit, 3 = kart built; batReq: built after the battery step existed, so the lamps must be lit before racing; batJob: an older kart took the lamps as a bonus job
    this.ghost = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .34, depthWrite: false, roughness: 1 });
    this.glow = new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#ffb300', emissiveIntensity: .5, transparent: true, opacity: .5, depthWrite: false });
    for (const p of PARTS) this.kart.userData.parts[p.id].traverse(o => { if (o.isMesh){ o.userData.solid = o.material; o.userData.shadow = o.castShadow; } });
    this.lamps0(); this.bannerY = this.banner.position.y; this.rise = canRace(this.s) ? 1 : 0;
    this.btn = document.createElement('button'); this.btn.className = 'npc-talk fit'; this.btn.hidden = true; this.btn.onclick = () => this.fit(); document.body.appendChild(this.btn);
    const m = this.mark = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(.22, .42, 4), new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#ffb300', emissiveIntensity: .7 })); cone.rotation.x = Math.PI; m.add(cone); game.scene.add(m);
    game.bus.on('inv', () => this.refresh()); this.paint(); this.refresh();
    if (this.guest && game.room.hostFox) this.hostState(game.room.hostFox);   /* the host's kart came before Fox loaded */
    this.share();   /* a host whose Fox loaded after a friend's snapshot: the friends get the kart now */
  }
  w(k, v){ let s = T[i18n.lang][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; }
  part(){ return PARTS[this.s.stage]; }
  have(){ const p = this.part(); return p ? this.g.inv.count(p.item) : 0; }
  // kart looks: fitted parts solid, the next one glowing, later ones faint
  paint(){ PARTS.forEach((p, i) => this.kart.userData.parts[p.id].traverse(o => { if (!o.isMesh) return; const solid = i < this.s.stage; o.material = solid ? o.userData.solid : i === this.s.stage && this.s.accepted ? this.glow : this.ghost; o.castShadow = solid && o.userData.shadow; })); }
  goal(){ const s = this.s; if (this.batOn()) return this.batGoal(); if (s.stage >= 3 || !s.accepted) return '';   /* open world (owner 2026-12-03): the sign shows only a quest the player took, never 'go talk to...' */ const p = this.part(); return this.w('g_' + p.id, { a: Math.min(this.have(), p.n()), b: p.n() }); }
  // the one goal sign: this quest's goal first, else Beaver's (bug 2026-12-17: an empty fox goal wiped Beaver's sign on every pickup and reload)
  line(){ const B = this.g.room && this.g.room.beaver, R = this.g.room && this.g.room.robots; return this.goal() || (B && B.goal()) || (R && R.goal()) || ''; }
  refresh(){ const h = this.g.hud; if (h && !(performance.now() < Math.max(this.factUntil || 0, h.holdUntil || 0))) h.say(this.line()); this.btnKey = ''; }   // a pickup never cuts a timed sign (fun fact, rain, wage) short; the 1 s keeper brings the goal back after   // a pickup never cuts the fun-fact sign short
  card(id, extra){ return Object.assign({ face: FACE[id], text: this.w(id), voice: 'quest/' + id }, extra); }   // voice: <npc voice>/quest/<id>-<th|en>.mp3 (ElevenLabs, 2026-12-05; battery lines B*/H*/J1 2026-12-17, voice 'FamilyCraft - จิ้งจอกซิ่ง')
  // what is still missing decides the hint: no logs and no planks -> chop; logs in the bag -> craft; stone -> dig
  hint(){ const p = this.part(), inv = this.g.inv; if (p.item === 'stone') return 'T3'; return inv.count('log') > 0 ? 'T2' : 'T1'; }
  // the cards Talk shows in the current state; null hands over to the islander's own mini-game challenge
  script(){
    const s = this.s; if (this.batOn() && !(s.batJob && !s.batReq && this.batLater)) return this.batScript();   // the bonus lamps job never blocks the race: 'race now' skips it
    if (this.guest && !s.accepted) return [this.card('O1'), { ...this.card('O2'), text: this.w('hostFirst') }];   /* the island owner takes and hands in the job; friends help with the work (owner 2026-12-20) */
    if (s.stage >= 3 && !s.lit && !s.batReq && !this.batLater && !this.guest) return [this.card('J1', { ok: this.w('helpBat'), later: this.w('race'),   // older kart: offer the lamps once as a bonus job
      onOk: () => { s.batJob = true; this.share(); this.refresh(); this.g.saveSoon(); return this.batScript(); }, onLater: () => { this.batLater = true; setTimeout(() => this.g.npcs.talk(this.npc), 60); } })];   // asked again next visit, never blocks the race
    if (s.stage >= 3) return null;
    if (!s.accepted) return [this.card('O1'), this.card('O2', { ok: this.w('help'), later: this.w('later'), onOk: () => this.accept() })];
    return this.have() >= this.part().n() ? [this.card('D0')] : [this.card('R1'), this.card(this.hint())];
  }
  accept(){ const s = this.s; if (this.guest) return [];   /* only the island owner takes the job */ s.accepted = true; s.t0 = Date.now(); this.share(); this.g.track('fox_offer_answered', { answer: 'help', party_size: this.party() }); this.paint(); this.refresh(); this.g.saveSoon();
    return [this.card('A1'), ...(this.have() >= this.part().n() ? [this.card('D0')] : [this.card(this.hint())])]; }
  party(){ return 1 + (this.g.net && this.g.net.peers ? this.g.net.peers.size || 0 : 0); }
  // "Fit part" at the kart: the whole assembly at once, or a reminder of what is missing
  fit(){
    if (this.batOn()) return this.batFit();
    const g = this.g, s = this.s, p = this.part(); if (!p || !s.accepted || g.talking || !this.nearKart()) return; const need = p.n(), have = this.have();
    if (have < need){ g.sound.play('no'); g.track('fox_delivery_attempted', { slot: p.id, outcome: 'short', missing_count: need - have, contributor_count: 1 }); return g.npcs.say(this.npc, [this.card('R1'), this.card(this.hint())]); }
    if (this.guest) return this.ask(p.id, [[p.item, need]]);   /* on a friend's island: the host fits it on the one kart (co-op, owner 2026-12-20) */
    g.inv.remove(p.item, need); g.bus.emit('inv', { gained: -need, slot: -1 }); this.advance(p, true);
  }
  // a part goes on (the host's own or a friend's, already checked): the kart, the sounds, the save, and the friends' karts
  advance(p, mine){ const g = this.g, s = this.s; s.stage++; if (s.stage >= 3) s.batReq = true; this.pop = .45; this.paint(); g.sound.play(p.sound); g.cam.shake = .15;
    g.particles.burst(this.kart.position.clone().add(new THREE.Vector3(0, .6, 0)), { color: '#ffc94d', shape: 'star', n: 14, speed: 3 });
    g.track('fox_delivery_attempted', { slot: p.id, outcome: 'fitted', missing_count: 0, contributor_count: mine ? 1 : 2 });
    if (s.stage >= 3){ g.sound.play('star'); g.track('fox_kart_completed', { elapsed_since_accept_s: Math.round((Date.now() - s.t0) / 1000), party_size: this.party(), reward_granted: false }); }
    this.refresh(); g.saveSoon(); g.save && g.save(); this.share();
    if (mine) g.npcs.say(this.npc, this.doneCards(p)); else g.hud.say(this.w('helped', { p: p[i18n.lang] }), 3500);
  }
  doneCards(p){ const cards = [this.card(p.done)]; if (this.s.stage >= 3) cards.push(this.card('B1'), this.card('B2'), ...this.batScript()); return cards; }   // the battery step comes before the banner (owner 2026-12-16, S1)
  // the race came back: remember the first win (free order, owner 2026-12-09: no plan for Beaver any more, he asks for help himself)
  result(r){ const s = this.s, first = r.place === 1 && !s.won && !this.guest;   /* a friend's race win is not the host's first win */ this.g.track('fox_race_finished', { subject: r.theme, difficulty: r.level, result: r.place === 1 ? 'win' : 'loss', race_duration_s: r.seconds, first_win_reward_granted: first });
    if (!first) return null; s.won = true; this.refresh(); this.g.saveSoon(); return null; }
  // the prizes the race's result card shows on a win are really handed over, once per finished race (bug hunt 2, 2026-12-20: they were only a picture)
  prize(r){ if (!r || r.place !== 1 || !Array.isArray(r.rewards) || typeof r.round !== 'string') return; const g = this.g, F = TUNING.fox, seen = new Set(), b = g.player.body;
    this.paidRounds ??= new Set(); if (this.paidRounds.has(r.round)) return; this.paidRounds.add(r.round);   /* one finished race pays once */
    for (const row of r.rewards.slice(0, 4)){ const [id, n] = Array.isArray(row) ? row : [], k = Math.max(0, Math.min(Math.floor(F.racePrizeMax) || 0, Math.floor(Number(n)) || 0));
      if (!k || seen.has(id)) continue; seen.add(id);
      if (id === 'box') g.coins.add(F.raceBoxCoins, 'race_box');
      else if (id === 'log' || id === 'stone' || id === 'seeds'){ if (this.guest){ guestLedger('add', id, k); g.inv.add(id, k); continue; }   /* a friend's bag here is not saved: the prize waits at its own island, never also dropped here */ const got = g.inv.add(id, k); if (got < k) g.drops.spawn(id, b.x, b.y + .6, b.z, { n: k - got }); } }   /* a full bag: the rest lies at the child's feet */
    g.saveSoon(); }
  // once built, the kart drives laps of the painted oval by itself (owner 2026-12-09: "make it run on its own, it looks alive")
  drive(dt, t){ const L = this.lap, K = this.kart; if (!L) return;
    if (!this.lapOn){ this.lapOn = true; this.lapS = L.near(K.position.x, K.position.z); }
    const curve = L.curve(this.lapS), v = TUNING.fox.lapSpeed * (1 - curve * .35); this.lapS = (this.lapS + v * dt) % L.len;
    const p = L.at(this.lapS), q = L.at((this.lapS + .25) % L.len), dx = q.x - p.x, dz = q.z - p.z;
    K.position.set(p.x, this.kartY + Math.abs(Math.sin(t * 13)) * .025, p.z); K.rotation.set(0, Math.atan2(-dx, -dz), curve * .12);   // nose is the -z end; lean into the bend
  }
  nearKart(){ const P = this.g.player.body, K = this.kart.position; return Math.hypot(P.x - K.x, P.z - K.z) < TUNING.fox.deliveryRange; }
  update(dt, t){
    const g = this.g, s = this.s, P = g.player.body, K = this.kart.position, p = this.part();
    if (this.pop > 0){ this.pop -= dt; const k = 1 + Math.sin(Math.max(0, this.pop) / .45 * Math.PI) * .12; this.kart.scale.setScalar(TUNING.fox.kartScale * k); }
    if (canRace(s) && !this.batOn() && !(this.pop > 0)) this.drive(dt, t);   // an older kart doing the lamps job parks so it can be reached
    if (this.factDue && !g.talking){ this.factDue = false; this.factUntil = performance.now() + 14000; g.hud.say(BW[i18n.lang].fact, 14000, { icon: 'img/ui/fact-bulb.png', fact: true }); }
    if (s.accepted && p){ this.glow.opacity = .38 + Math.sin(t * 4) * .16; }
    const up = canRace(s) ? 1 : 0; this.rise += (up - this.rise) * Math.min(1, dt * 2.2); this.banner.position.y = this.bannerY - (1 - this.rise) * 3.4; this.banner.visible = this.rise > .02;
    // "Fit part" button near the kart
    const bat = this.batOn(), near = !!(((s.accepted && p) || bat) && !g.talking && this.nearKart()), key = near ? (bat ? 'bat' + this.batKey() : p.id + this.have()) + i18n.lang : '';
    if (this.btn.hidden === near) this.btn.hidden = !near;
    if (key !== this.btnKey && bat){ this.btnKey = key; if (near) this.batButton(); }
    else if (key !== this.btnKey){ this.btnKey = key; if (near){ const have = Math.min(this.have(), p.n()), ok = have >= p.n(); this.btn.classList.toggle('short', !ok);
      this.btn.innerHTML = `<i class="it">${iconOf(p.item)}</i><span>${this.w('fit')}${p[i18n.lang]} ${have}/${p.n()}</span>`; } }
    // the bouncing marker shows where to go next: the tree or rock to gather from, or the kart when the items are ready
    let at = null; if (bat && !g.talking) at = this.batMark(); else if (s.accepted && p && !g.talking){ const ready = this.have() >= p.n(), W = g.world;
      if (ready) at = [K.x, K.y + 1.5, K.z]; else { const c = p.item === 'stone' ? this.spots.rock : g.inv.count('log') ? null : this.spots.tree; if (c) at = [W.wx(c[0]), W.top(c[0], c[1]) + (p.item === 'stone' ? .6 : 1.2), W.wx(c[1])]; } }
    if ((this.sayT = (this.sayT || 0) + dt) > 1){ this.sayT = 0; const h = document.getElementById('hint'); if (h && h.style.opacity === '0' && !g.talking) g.hud.say(this.line()); }   // after a passing message fades, the goal comes back
    this.mark.visible = !!at; if (at){ this.mark.position.set(at[0], at[1] + Math.sin(t * 4) * .14, at[2]); this.mark.rotation.y = t * 2; }
  }
  // ---- the battery step (owner 2026-12-16, S1): gather iron + copper, make a simple cell at the bench, fit it, complete the circuit, lamps on
  batOn(){ const s = this.s; return s.stage >= 3 && (s.batReq || s.batJob) && !s.lit; }
  batHave(){ const inv = this.g.inv, n = batteryNeed(); return { cell: inv.count('battery_small'), iron: inv.count('iron'), copper: inv.count('copper'), n }; }
  batKey(){ const h = this.batHave(); return [h.cell > 0, Math.min(h.iron, h.n.iron), Math.min(h.copper, h.n.copper)].join(); }
  batReady(){ const h = this.batHave(); return h.iron >= h.n.iron && h.copper >= h.n.copper; }
  batHint(){ const h = this.batHave(); return h.iron < h.n.iron ? 'H1' : 'H2'; }
  batGoal(){ const h = this.batHave(); if (h.cell) return this.w('g_fit'); if (this.batReady()) return this.w('g_make');
    return this.w('g_bat', { a: Math.min(h.iron, h.n.iron), b: h.n.iron, c: Math.min(h.copper, h.n.copper), d: h.n.copper }); }
  batScript(){ const c = this.batHave().cell ? this.card('B6') : this.batReady() ? this.card('B3') : this.card(this.batHint());
    if (this.s.batJob && !this.s.batReq) Object.assign(c, { ok: this.w('helpBat'), later: this.w('race'), onLater: () => { this.batLater = true; setTimeout(() => this.g.npcs.talk(this.npc), 60); } });   // old saves: the bonus job can be left for a race any time
    return [c]; }
  batButton(){ const h = this.batHave(), ready = h.cell || this.batReady(); this.btn.classList.toggle('short', !ready);
    const icon = h.cell ? '<img class="pic" src="img/items/battery_small.png" alt="">' : iconOf(h.iron < h.n.iron ? 'iron' : 'copper');
    const label = h.cell ? this.w('fitBat') : ready ? this.w('make') : this.w('make') + ' ' + (Math.min(h.iron, h.n.iron) + Math.min(h.copper, h.n.copper)) + '/' + (h.n.iron + h.n.copper);
    this.btn.innerHTML = `<i class="it">${icon}</i><span>${label}</span>`; }
  batFit(){
    const g = this.g, s = this.s; if (g.talking || (this.games && this.games.root.isConnected) || !this.nearKart()) return; const h = this.batHave();   // never two mini-games at once
    if (h.cell) return this.games = openCircuit(g, () => { if (s.lit || !g.inv.count('battery_small')) return;
      if (this.guest) return this.ask('lamp', [['battery_small', 1]]);
      g.inv.remove('battery_small', 1); g.bus.emit('inv', { gained: -1, slot: -1 }); this.light(true); });
    if (this.batReady()) return this.games = openBench(g, () => { if (!this.batReady()) return; const n = batteryNeed(); g.inv.remove('iron', n.iron); g.inv.remove('copper', n.copper);   // counted again: the bag may have changed while the bench was open
      if (!g.inv.add('battery_small', 1)){ g.inv.add('iron', n.iron, true); g.inv.add('copper', n.copper, true); g.bus.emit('inv', {}); g.sound.play('no'); return g.hud.say(this.w('bagFull'), 3500); }   // full bag: the metals go back, nothing is lost
      if (this.guest){ guestLedger('take', 'iron', n.iron); guestLedger('take', 'copper', n.copper); guestLedger('add', 'battery_small', 1); }   /* the friend's own metals: its home save learns too */
      g.track('fox_battery_made', {}); this.refresh(); g.saveSoon(); g.npcs.say(this.npc, [this.card('B5'), this.card('B6')]); });
    g.sound.play('no'); g.npcs.say(this.npc, [this.card('R1'), this.card(this.batHint())]);
  }
  // the lamps come on (the host's own circuit or a friend's, already checked); every friend who fitted a part earns the same apples (owner 2026-12-20), and so does every family device on the island (FAMILY code, owner 2026-12-21)
  light(mine){ const g = this.g, s = this.s; s.lit = true; this.lampsOn(true); this.pop = .45; g.cam.shake = .15;
    g.particles.burst(this.kart.position.clone().add(new THREE.Vector3(0, .6, 0)), { color: '#ffc94d', shape: 'star', n: 18, speed: 3 }); g.sound.play('star'); g.track('fox_lamps_lit', { required: !!s.batReq });
    const cards = [this.card('B7')], n = TUNING.fox.rewardApples;
    if (s.batReq){ cards.push(this.card('F1'), this.card('F2')); if (!s.apples){ s.apples = true; g.inv.add('apple', n); g.bus.emit('inv', { gained: n }); cards[cards.length - 1].note = this.w('apples', { n }); }
      const net = g.net; if (net?.on && net.host) for (const id of new Set([...(this.helpers || []), ...[...net.remotes.keys()].filter(id => net.roleOf(id) === 'family')])) if (net.remotes.has(id)) net.send({ k: 'fox', ev: 'prize', to: id, n, c: net.code + ':' + (s.t0 || 0) }); }   /* c: this island's one kart job, so a later room with the same code still pays */
    this.factDue = true; this.refresh(); g.saveSoon(); g.save && g.save(); this.share();
    if (mine) g.npcs.say(this.npc, cards); else g.hud.say(this.w('helpedLamp'), 3500); }
  // ---- co-op (owner 2026-12-20): the host's kart is the one quest on its island; friends help from their own bags, the host checks and fits
  get guest(){ return !!this.g.net?.guest; }
  coopState(){ const s = this.s; return { stage: s.stage, accepted: s.accepted, batReq: s.batReq, batJob: s.batJob, lit: s.lit, won: s.won }; }
  share(){ const net = this.g.net; if (net?.on && net.host) net.send({ k: 'fox', ev: 'st', s: this.coopState() }); }
  // a friend: the host's kart as it stands (its own Fox progress stays in its own save, which a guest never writes)
  hostState(d){ if (!this.guest || !d || typeof d !== 'object') return; const s = this.s;
    s.stage = Math.max(0, Math.min(3, d.stage | 0)); s.accepted = !!d.accepted; s.batReq = !!d.batReq; s.batJob = !!d.batJob; s.lit = !!d.lit; s.won = !!d.won;
    this.paint(); this.lampsOn(s.lit); this.rise = canRace(s) ? this.rise : 0; this.btnKey = ''; this.refresh(); }
  // a friend asks the host to fit what it holds: the things leave its bag now and come back if the host says no or never answers
  ask(part, items){ const g = this.g, net = g.net, q = this.q = (this.q || 0) + 1, F = TUNING.fox, pend = this.pend ||= {};
    for (const [id, n] of items){ g.inv.remove(id, n); guestLedger('take', id, n); } g.bus.emit('inv', { gained: -1, slot: -1 });   /* spent at home at once: a reload before the answer is no free part (GPT review 2026-12-20) */
    pend[q] = { part, items, tries: 0, stage: this.s.stage };
    const go = () => { const e = pend[q]; if (!e) return;
      if (e.tries++ >= F.helpTries){ delete pend[q]; if (!this.wentOn(e)) this.giveBack(items); return; }   /* no answer, but the host's kart moved on: it was fitted, nothing comes back */
      net.send({ k: 'fox', ev: 'fit', q, part, stage: e.stage }); e.t = setTimeout(go, F.helpRetrySec * 1000); };
    go(); }
  giveBack(items){ const g = this.g; for (const [id, n] of items){ g.inv.add(id, n, true); guestLedger('add', id, n); } g.bus.emit('inv', {}); g.sound.play('no'); }
  wentOn(e){ return e.part === 'lamp' ? this.s.lit : this.s.stage > e.stage; }
  answered(m){ const e = this.pend?.[m.q | 0]; if (!e) return; clearTimeout(e.t); delete this.pend[m.q | 0];
    if (!m.took){ this.giveBack(e.items); return this.g.npcs.say(this.npc, [this.card('R1')]); }
    const p = PARTS.find(p => p.id === e.part); this.g.sound.play(p ? p.sound : 'star');
    this.g.npcs.say(this.npc, p ? [this.card(p.done)] : [this.card('B7')]); }
  // every co-op message about the kart (net.js 'fox')
  onCoop(m){ const g = this.g, net = g.net;
    if (m.ev === 'st'){ if (m.f === net.hostId) this.hostState(m.s); return; }
    if (m.ev === 'ok'){ if (m.to === net.id && m.f === net.hostId) this.answered(m); return; }
    if (m.ev === 'prize'){ if (m.to !== net.id || m.f !== net.hostId) return; const key = 'fc-fox-helped', seen = JSON.parse(localStorage.getItem(key) || '[]');
      const c = String(m.c || '').slice(0, 32); if (seen.includes(c)) return; seen.push(c); localStorage.setItem(key, JSON.stringify(seen.slice(-50)));
      const n = TUNING.fox.rewardApples; guestLedger('add', 'apple', n); g.inv.add('apple', n, true); g.bus.emit('inv', { gained: n }); g.sound.play('star'); return g.hud.say(this.w('thanks', { n }), 5000); }
    if (!net.host) return; const s = this.s;
    if (m.ev !== 'fit') return;
    const q = m.f + ':' + (m.q | 0), seen = this.seenQ ||= new Map(), say = took => net.send({ k: 'fox', ev: 'ok', to: m.f, q: m.q | 0, took });
    if (seen.has(q)) return say(seen.get(q));   /* a repeat: the same answer, never fitted twice */
    const r = net.remotes.get(m.f), K = this.kart.position, near = !!r?.pos && Math.hypot(r.pos.x - K.x, r.pos.z - K.z) <= TUNING.fox.deliveryRange + TUNING.fox.helpSlack, p = this.part();
    const ok = near && (m.part === 'lamp' ? this.batOn() : !!p && s.accepted && m.part === p.id && (m.stage | 0) === s.stage) ? 1 : 0;
    seen.set(q, ok); if (seen.size > 200) seen.delete(seen.keys().next().value); say(ok); if (!ok) return;
    (this.helpers ||= new Set()).add(m.f); if (m.part === 'lamp') this.light(false); else this.advance(p, false); }
  // where the bouncing marker points: the kart when there is something to do there, else the nearest buried iron (then copper)
  batMark(){ const h = this.batHave(), K = this.kart.position, W = this.g.world; if (h.cell || this.batReady()) return [K.x, K.y + 1.5, K.z];
    const want = h.iron < h.n.iron ? 'iron_ore' : 'copper_ore', now = performance.now();
    if (!this.ore || this.oreWant !== want || now - this.oreT > 5000){ this.oreT = now; this.oreWant = want; this.ore = this.nearOre(BLOCK[want]); }
    return this.ore ? [W.wx(this.ore[0]), W.top(this.ore[0], this.ore[1]) + 1.2, W.wx(this.ore[1])] : null; }
  nearOre(id){ const W = this.g.world, K = this.kart.position, c0 = W.cellOf(K.x, 0, K.z), R = 26; let best = null, bd = 1e9;
    for (let x = Math.max(0, c0[0] - R); x <= Math.min(W.N - 1, c0[0] + R); x++) for (let z = Math.max(0, c0[2] - R); z <= Math.min(W.N - 1, c0[2] + R); z++){
      const d = Math.hypot(x - c0[0], z - c0[2]); if (d >= bd) continue; for (let y = 1; y < W.H - 1; y++) if (W.get(x, y, z) === id){ best = [x, z]; bd = d; break; } }
    return best; }
  // the kart's two headlamps: dark until the circuit is complete, then glowing with a soft beam each
  lamps0(){ this.lenses = []; this.kart.traverse(o => { const m = o.isMesh && (o.userData.solid || o.material); if (!m || !m.emissive || m.emissive.getHexString() !== 'ffe58a') return;
      const c = m.clone(); if (o.userData.solid) o.userData.solid = c; if (o.material === m) o.material = c; this.lenses.push(o); });
    // the light: a soft glow on each lens (camera-facing sprite); no 3D cones, they cut through the nose and the ground (owner 2026-12-17)
    const tex = this.glowTex || (this.glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(.35, 'rgba(255,225,140,.55)'); gr.addColorStop(1, 'rgba(255,215,120,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })());
    const keep = m => { m.userData.solid = m.material; m.userData.shadow = false; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; return m; };
    this.beams = this.lenses.map(o => { const sp = keep(new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffe9a8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: TUNING.fox.beam * 2.4 })));
      sp.scale.setScalar(.9); sp.position.copy(o.position); sp.position.z -= .08; o.parent.add(sp); return sp; });
    this.lampsOn(!!this.s.lit); }
  lampsOn(on){ for (const o of this.lenses){ const m = o.userData.solid || o.material; m.emissiveIntensity = on ? TUNING.fox.lampGlow : .06; m.color.set(on ? '#FFF6C8' : '#9c968a'); }
    for (const b of this.beams) b.visible = !!on; }
  save(){ return { ...this.s }; }
}

// the oval's centre line, clockwise seen from above (down the east straight first, like the painted arrows), sampled every 5 cm
function lapPath(W, [cx, cz, hx, hz, r]){
  const pts = [], seg = (fn, len) => { const n = Math.max(2, Math.ceil(len / .05)); for (let i = 0; i < n; i++) pts.push(fn(i / n)); }, ax = hx - r, az = hz - r, arc = (ox, oz, a0) => seg(k => [ox + r * Math.cos(a0 + k * Math.PI / 2), oz + r * Math.sin(a0 + k * Math.PI / 2), 1], r * Math.PI / 2);
  seg(k => [cx + hx, cz - az + k * 2 * az, 0], 2 * az); arc(cx + ax, cz + az, 0);
  seg(k => [cx + ax - k * 2 * ax, cz + hz, 0], 2 * ax); arc(cx - ax, cz + az, Math.PI / 2);
  seg(k => [cx - hx, cz + az - k * 2 * az, 0], 2 * az); arc(cx - ax, cz - az, Math.PI);
  seg(k => [cx - ax + k * 2 * ax, cz - hz, 0], 2 * ax); arc(cx + ax, cz - az, Math.PI * 1.5);
  const P = pts.map(([x, z, c]) => ({ x: W.wx(x), z: W.wx(z), c })), cum = [0];
  for (let i = 1; i <= P.length; i++){ const a = P[i - 1], b = P[i % P.length]; cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const len = cum[P.length], idx = s => { let lo = 0, hi = P.length; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } return lo; };
  return { len,
    at(s){ const i = idx(s), a = P[i], b = P[(i + 1) % P.length], k = (s - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; },
    curve(s){ let c = 0; for (const d of [-.4, -.2, 0, .2, .4]) c += P[idx(((s + d) % len + len) % len)].c; return c / 5; },   // eases in and out of the bends
    near(x, z){ let best = 0, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd){ bd = d; best = cum[i]; } }); return best; } };
}
