// Robobit + TurBot unlock quest (spec docs/superpowers/specs/2026-12-02-coding-robots-design.md §4,
// plan docs/superpowers/plans/2026-12-10-robots-unlock-quest.md). Owner 2026-12-10: no order between islanders, so it is open from day one.
// Mirrors quest-beaver.js: unbuilt parts are see-through ghosts and glow when it is their turn.
//   Stage A, rebuild Robobit: planks -> head, stone -> body, rope -> legs (TUNING.robots), pressing Fit beside him.
//   Stage B, find TurBot: his shell, head and feet lie at three island spots (robotSpots) under a bobbing marker; walk up to pick
//   one up (one at a time, it rides over your head), walk back to TurBot and Fit it. No materials.
//   Done: they bicker, Robobit bumps into the player, and from then on talking to either ends in their code room (game.html?room=code).
//   Job close (owner 2026-12-16, like Beaver's bridge and Zoomy Fox's race): back on the island every code-room level pays TUNING.coins.codeJob
//   once, on its first clear; clearing every level of a band closes the job once (TUNING.robots.finishCoins, a cheer and a thank-you),
//   and from then on they offer a replay (robots-close.js).
// Lines: design/npc-coder/robots-script.md (owner-tuned Thai 2026-12-10), including the light teasing between the two.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { iconOf } from '../ui/hud.js';
import { partOf, PARTS, TPARTS, legCorner, BLINK_EYE } from './quest-robots-parts.js';
import { clearedJobs, settle } from './quest/robots-close.js';
import { DUO_LEVELS } from './quest/duo-levels.js';
import { batteryNeed } from './battery-logic.js';
import { openBench } from '../ui/battery-games.js';

const ROBOBIT = [
  { id: 'head', item: 'iron', n: () => TUNING.robots.headIron, th: 'หัว', en: 'Head', done: 'D1', pose: 3 },   /* all metal (owner 2026-12-17: planks looked wrong on a robot) */
  { id: 'body', item: 'iron', n: () => TUNING.robots.bodyIron, th: 'ตัว', en: 'Body', done: 'D2', pose: 3 },
  { id: 'legs', item: 'copper', n: () => TUNING.robots.legsCopper, th: 'ขา', en: 'Legs', done: 'D3', pose: 7 }
];
const FOUND = { body: 'P1', head: 'P2' }, PART_TH = { body: 'กระดอง', head: 'หัว', leg1: 'ขา', leg2: 'ขา', leg3: 'ขา', leg4: 'ขา' }, PART_EN = { body: 'shell', head: 'head', leg1: 'foot', leg2: 'foot', leg3: 'foot', leg4: 'foot' };
// each line: [speaker r = Robobit / t = TurBot, pose number of img/npc/robots/<robot>-<pose>.webp, Thai, English]
const L = {
  G1: ['r', 2, 'หวัดดี! ดูตรงนี้ ๆ กองที่กะพริบตาได้นี่ไง! ช่วยฉันหน่อยได้ไหม?', 'Hi! Over here, look! I’m the pile that blinks! Can you help me?'],
  G2: ['r', 3, 'ช่วยประกอบฉันทีนะ! หัวกับตัวใช้เหล็ก ขาใช้ทองแดง ไม่ยากเลย สัญญา!', 'Help build me? Iron for my head and body, copper for my legs. Easy, I promise!'],
  G3: ['r', 8, '(ตาเทอร์บอทกะพริบสองที) กะพริบสองทีแปลว่า "จริง" นะ ไม่ได้แปลว่า "ขี้โม้" สักหน่อย!', '(TurBot’s eye blinks twice) See? That means "true". It does NOT mean "show-off".'],
  A1: ['r', 2, 'เย่! เริ่มจากหัวก่อนเลยนะ', 'Yay! Let’s start with my head!'],
  R1: ['r', 4, 'ของยังไม่พอเลย ไปหามาเพิ่มอีกหน่อยนะ!', 'We’re a bit short. Let’s find some more!'],
  T1: ['r', 7, 'เหล็กสีเทาซ่อนอยู่ใต้หิน ใช้อีเต้อขุดลงไปนะ!', 'Grey iron hides under the rock. Dig down with your pickaxe!'],
  T2: ['r', 7, 'เหล็กยังไม่พอ ขุดหาก้อนสีเทาใต้หินเพิ่มอีกนะ!', 'Not enough iron yet. Dig for more grey ore under the rock!'],
  T3: ['r', 7, 'ทองแดงสีส้มซ่อนอยู่ใต้หิน ขุดลงไปเลย!', 'Orange copper hides under the rock. Dig down!'],
  D0: ['r', 2, 'ของครบแล้ว! ยืนใกล้ ๆ ฉันแล้วกดปุ่ม "ใส่" ได้เลย', 'All there! Stand by me and press Fit.'],
  D1: ['r', 3, 'หัวมาแล้ว! โห เห็นเส้นชัยแต่ไกลเลย ฮิฮิ', 'Head’s on! I can see the finish from here. Hee-hee!'],
  D2: ['r', 3, 'ตัวแน่นปึ้กเลย! ทีนี้มีที่ห้อยเหรียญรางวัลแล้วนะ', 'Solid! Now I’ve got somewhere to hang my medal.'],
  D2b: ['r', 8, 'มีตัวแล้ว ฉันหล่อขึ้นเยอะเลยใช่ไหม … (ตาเทอร์บอทกะพริบช้า ๆ) กะพริบช้าแบบนี้ อย่ามาว่าฉันหลงตัวเองนะ!', 'My body makes me way more handsome… (slow blink) Don’t you call me vain!'],
  D3: ['r', 8, 'ขาครบแล้ว! ขาซ้ายพร้อม ขาขวาก็อยากแซงซะแล้วสิ', 'Two feet! Left is ready. Right wants to overtake it.'],
  W1: ['r', 4, 'เด้ง! อ้าว หูออกตัวก่อนขาซะงั้น!', 'Boing! My ears got a head start!'],
  F1: ['r', 7, 'เห็นตาที่กะพริบข้าง ๆ ไหม? นั่นเพื่อนฉันเอง ช่วยกันตามหาชิ้นส่วนเขาหน่อยนะ!', 'See that blinking eye? That’s my friend. Help me find his parts?'],
  F2: ['r', 7, 'ชิ้นส่วนเขากระจายอยู่ทั่วเกาะ หัว กระดอง แล้วก็ขาอีกสี่ข้าง ดูป้ายสีเหลืองลอยอยู่นะ', 'His parts are all over the island: head, shell and four feet. Look for the yellow markers.'],
  C1: ['r', 3, 'ถือไว้แล้ว! เอาไปใส่ให้เทอร์บอทเลย', 'Got it! Take it to TurBot and fit it.'],
  P1: ['r', 3, 'กระดองอยู่ริมน้ำ! มิน่าล่ะ หนักเหมือนหินเลย', 'There’s his shell by the creek! That explains the weight.'],
  P2: ['r', 3, 'หัวไปติดอยู่บนก้อนหินนี่เอง! ต่อบล็อกปีนขึ้นไปได้ เก่งมาก!', 'His head was stuck up on the rock! Great block climbing!'],
  P3: ['r', 2, 'เจอขาเทอร์บอทแล้วหนึ่งข้าง! ยังมีขาอีกที่กระจายอยู่ทั่วเกาะนะ', 'One of TurBot’s feet! The others are scattered round the island.'],
  P4: ['r', 2, 'ขาครบสี่ข้างแล้ว! ทีนี้ได้แข่งกันจริง ๆ แล้ว', 'That’s all four feet! Now we can really race.'],
  /* the battery ending (owner 2026-12-17: both robots end on a battery, made at the bench like Zoomy Fox's kart lamps) */
  N1: ['r', 4, 'ตัวครบแล้ว แต่ขยับไม่ได้เลย… ไม่มีไฟฟ้า! ฉันต้องมีแบตเตอรี่', 'All built, but I can’t move… no electricity! I need a battery.'],
  N2: ['r', 7, 'เทอร์บอทครบแล้ว แต่ยังไม่ตื่นเลย เขาก็ต้องมีแบตเตอรี่เหมือนกันนะ', 'TurBot’s all there, but he won’t wake up. He needs a battery too.'],
  N3: ['r', 7, 'เคล็ดลับนะ: ทองแดงกับเหล็ก โลหะสองชนิดที่ต่างกัน มีครีมเคมีคั่นกลาง กลายเป็นแบตเตอรี่!', 'Secret trick: copper and iron, two different metals, with paste between. That makes a battery!'],
  N4: ['r', 2, 'ของครบแล้ว! ยืนใกล้ ๆ แล้วกดปุ่ม "ทำแบตเตอรี่" ได้เลย', 'All there! Stand close and press Make battery.'],
  N5: ['r', 3, 'แบตเสร็จแล้ว! กด "ใส่แบตเตอรี่" ได้เลย', 'Battery done! Press Fit battery.'],
  N6: ['r', 8, 'ซี่… ไฟเข้าแล้ว! ตาสว่างแจ๋วเลย ขอบใจนะ!', 'Bzzt… power on! My eyes are so bright. Thank you!'],
  K1: ['t', 3, 'ขอบใจนะที่ช่วยหา … ว่าแต่โรโบบิท เธอทำกระดองฉันหล่นอีกแล้วใช่ไหม?', 'Thank you for finding me… And you, Robobit, did you drop my shell again?'],
  K2: ['r', 4, 'ไม่ใช่ฉันนะ! มันกลิ้งไปเองนิดเดียวเอง', 'Not me! It just… rolled away a tiny bit.'],
  E1: ['t', 3, 'กึก… กึก… ขาครบดีแล้ว ขอลืมตาให้ครบก่อนนะ', 'Clunk, clunk… All four feet. Give the eyes a second.'],
  B1: ['r', 8, 'แข่งกันไปถึงประตูไหมล่ะ? ฉันซ้อมชนะไว้แล้วนะ!', 'Race you to the gate? I’ve already practiced winning!'],
  B2: ['t', 2, 'ได้สิ แต่ใครจะเหยียบปุ่มเปิดประตูให้เธอล่ะ?', 'Sure. Who’s going to stand on the switch for you?'],
  H1: ['r', 4, 'ปุ๊ก! โทษทีนะ ฉันลืมกะที่หยุดอีกแล้ว', 'Bop! Oops, I forgot to plan my stop again.'],
  H2: ['t', 1, 'ทายก่อนสิ ว่าจะหยุดช่องไหน?', 'Guess first. Which square will you stop on?'],
  X1: ['r', 8, 'ด่านนี้ฉันถึงก่อนแน่นอน!', 'I’m finishing first this time!'],
  X2: ['t', 4, 'เธอพูดแบบนี้ทุกด่านเลย แล้วก็ชนกำแพงทุกด่านด้วย', 'You say that every level. And you hit a wall every level too.'],
  Y1: ['r', 2, 'โรโบบิทพร้อมซิ่ง! เรียงลูกศรให้ฉันหน่อย ฮิฮิ', 'Robobit is ready to race! Line up my arrows. Hee-hee!'],
  Y2: ['t', 1, 'เทอร์บอทขอทายก่อน ทั้งคู่จะหยุดช่องไหน?', 'TurBot says guess first. Where will each of us stop?'],
  Y3: ['r', 7, 'ฉันไปไว เขาช่วยเปิดทาง ถึงด้วยกันมีของดี!', 'I go fast, he clears the way. Get us both there for a treat!'],
  Z1: ['r', 8, 'ครบทุกด่านแล้ว! เราถึงเส้นชัยพร้อมกันจริง ๆ ด้วย!', 'Every level done! We really did finish together!'],
  Z2: ['t', 3, 'เพราะเธอช่วยวางแผนให้นะ ไม่ใช่เพราะโรโบบิทวิ่งเร็วหรอก', 'Because you planned it. Not because Robobit runs fast.'],
  Z3: ['r', 2, 'นี่ค่าจ้างจากเวิร์กช็อปของเรา! อยากเล่นอีกเมื่อไหร่ก็แวะมานะ', 'Here’s your pay from our workshop! Come back and play any time.'],
  V1: ['r', 2, 'กลับมาซ้อมอีกไหม? คราวนี้ฉันจะไม่ชนกำแพงเลย สัญญา!', 'Back for more practice? I won’t hit a single wall this time. Promise!'],
  V2: ['t', 1, 'ลองเก็บดาวให้ครบทุกด่านดูสิ', 'Try to get every star on every level.']
};
const W = {
  th: { help: 'ช่วยประกอบ!', later: 'ไว้ก่อน', go: 'ไปห้องเวิร์กช็อป', again: 'เล่นอีกครั้ง', make: 'ทำแบตเตอรี่', fitBat: 'ใส่แบตเตอรี่', bagFull: 'กระเป๋าเต็มแล้ว ทิ้งของบางชิ้นก่อนนะ', g_bat: 'ทำแบตเตอรี่: เหล็ก {a}/{b} · ทองแดง {c}/{d}', g_make: 'กดทำแบตเตอรี่', g_fit: 'ใส่แบตเตอรี่ให้{w}', climb: 'หัวเทอร์บอทอยู่บนก้อนหิน ต่อบล็อกปีนขึ้นไปหยิบสิ!', wage: 'ได้ค่าจ้างเวิร์กช็อปหุ่นยนต์ {n} เหรียญ!', paid: 'ได้ {n} เหรียญ', done: 'ห้องหุ่นยนต์: ผ่านครบทุกด่านแล้ว!', fit: 'ใส่', take: 'เก็บ', g_part: 'ประกอบ{p}โรโบบิท: {item} {a}/{b}', g_find: 'ตามหาชิ้นส่วนเทอร์บอท {n}/{m}', g_carry: 'ถือ{p}อยู่ เอาไปใส่ให้เทอร์บอท' },
  en: { help: 'Help build!', later: 'Not now', go: 'To the workshop', again: 'Play again', make: 'Make battery', fitBat: 'Fit battery', bagFull: 'Your bag is full. Make some room first.', g_bat: 'Make a battery: iron {a}/{b} · copper {c}/{d}', g_make: 'Press Make battery', g_fit: 'Fit the battery in {w}', climb: 'TurBot’s head is up on the rock. Stack blocks and climb up to grab it!', wage: 'Robot workshop pay: {n} coins!', paid: '+{n} coins', done: 'Robot workshop: all done!', fit: 'Fit ', take: 'Pick up ', g_part: 'Build Robobit’s {p}: {item} {a}/{b}', g_find: 'Find TurBot’s parts {n}/{m}', g_carry: 'Carrying the {p}: take it to TurBot' }
};
const ITEM = { th: { iron: 'เหล็ก', copper: 'ทองแดง' }, en: { iron: 'iron', copper: 'copper' } };

export class RobotsQuest {
  // rabbit, turtle: from Npcs.add; spots: robotSpots() from island-layout (cells)
  constructor(game, rabbit, turtle, saved, spots){
    this.g = game; this.r = rabbit; this.t = turtle; this.spots = spots; rabbit.quest = this; turtle.quest = this;
    this.s = Object.assign({ stage: 0, accepted: false, fitted: [], carry: '', t0: 0, done: false, paid: [], closed: [], rBat: false }, saved || {});
    if (saved && saved.rBat === undefined && saved.stage >= 3) this.s.rBat = true;   // saves from before the battery ending: Robobit was already awake
    if (this.s.fitted.includes('legs')) this.s.fitted = [...this.s.fitted.filter(id => id !== 'legs'), 'leg1', 'leg2', 'leg3', 'leg4'];   // saves from when the feet were one part
    if (this.s.carry === 'legs') this.s.carry = '';
    this.ghost = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .3, depthWrite: false, roughness: 1 });
    this.glow = new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#ffb300', emissiveIntensity: .5, transparent: true, opacity: .5, depthWrite: false });
    this.parts = { rabbit: this.collect(rabbit, 'rabbit'), turtle: this.collect(turtle, 'turtle') };
    this.btn = document.createElement('button'); this.btn.className = 'npc-talk fit'; this.btn.hidden = true; this.btn.onclick = () => this.press(); document.body.appendChild(this.btn);
    game.bus.on('inv', () => { this.btnKey = ''; });
    this.lay(); this.paint(); this.clips(); this.closeJobs();
  }
  // every mesh of a robot sorted into head / body / legs, remembering its own material
  collect(n, robot){
    const out = { head: [], body: [], legs: [], eye: null };
    n.m.traverse(o => { if (!o.isMesh) return; o.userData.solid = o.material; out[partOf(robot, o.name)].push(o); if (BLINK_EYE[robot].test(o.name)) out.eye = o; });
    if (robot === 'turtle'){   // each foot on its own, by where its meshes sit round TurBot's middle
      n.m.updateMatrixWorld(true); const mid = new THREE.Box3().setFromObject(n.m).getCenter(new THREE.Vector3()); n.m.worldToLocal(mid);
      for (const k of ['leg1', 'leg2', 'leg3', 'leg4']) out[k] = [];
      for (const o of out.legs){ const c = n.m.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())); out[legCorner(c.x - mid.x, c.z - mid.z)].push(o); } }
    return out;
  }
  // TurBot's three parts as still copies at their spots, each under a bobbing marker; copies keep the turtle's look and size
  lay(){
    const g = this.g, Wd = g.world; this.loose = {};
    this.t.m.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.t.m.matrixWorld).invert();
    for (const id of TPARTS){
      const grp = new THREE.Group(), meshes = this.parts.turtle[id];
      for (const o of meshes){ const c = new THREE.Mesh(o.geometry, o.userData.solid); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(inv, o.matrixWorld); c.castShadow = true; grp.add(c); }
      const box = new THREE.Box3().setFromObject(grp), inner = new THREE.Group(); inner.add(grp); grp.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      const holder = new THREE.Group(); holder.add(inner); holder.scale.copy(this.t.m.scale).multiplyScalar(TUNING.robots.partScale); holder.userData.inner = inner;
      const [x, z] = this.spots[id]; holder.position.set(Wd.wx(x), Math.max(Wd.top(x, z), 1), Wd.wx(z)); holder.userData.home = holder.position.clone();
      const mark = new THREE.Mesh(new THREE.OctahedronGeometry(.22), new THREE.MeshStandardMaterial({ color: '#FFC94D', emissive: '#ff9d00', emissiveIntensity: .45, roughness: .5 }));
      mark.scale.y = 1.5; mark.position.set(holder.position.x, holder.position.y + 1.7, holder.position.z); g.scene.add(holder, mark);
      this.loose[id] = { holder, mark };
    }
  }
  clips(){
    new GLTFLoader().load(this.r.def.file, gl => this.mix(this.r, gl.animations)); new GLTFLoader().load(this.t.def.file, gl => this.mix(this.t, gl.animations));
  }
  mix(n, list){
    const keep = list.map(c => { const k = c.clone(); k.tracks = k.tracks.filter(tr => !/^root\.position/.test(tr.name)); return k; });   // in place on the island: no root walk
    n.mixer = new THREE.AnimationMixer(n.m.children[0]); n.clipList = Object.fromEntries(keep.map(c => [c.name, c])); this.pose(n);
  }
  play(n, name, once){
    if (!n.mixer || !n.clipList[name]) return; const a = n.mixer.clipAction(n.clipList[name]);
    if (n.act && n.act !== a) n.act.fadeOut(.25); a.reset().fadeIn(.25); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); n.act = a; n.once = once ? name : null;
  }
  // a robot that is still a pile sleeps (Robobit) or stands still (TurBot has no sleep clip); awake robots idle
  pose(n){ const s = this.s, awake = n === this.r ? this.awakeR() : s.done; this.play(n, awake ? 'idle' : n === this.r ? 'sleep' : 'idle'); if (!awake && n === this.t && n.act) n.act.paused = true; }
  // ---- what is solid, ghost or glowing ----
  paint(){
    const s = this.s, P = this.parts;
    ROBOBIT.forEach((p, i) => P.rabbit[p.id].forEach(o => { o.material = i < s.stage ? o.userData.solid : i === s.stage && s.accepted ? this.glow : this.ghost; o.castShadow = i < s.stage; }));
    for (const id of TPARTS){ const on = s.fitted.includes(id), next = this.awakeR() && !on && s.carry === id;
      P.turtle[id].forEach(o => { o.material = on ? o.userData.solid : next ? this.glow : this.ghost; o.castShadow = on; });
      const L2 = this.loose[id]; if (L2){ const lying = this.awakeR() && !on && s.carry !== id; L2.mark.visible = lying; L2.holder.visible = lying || s.carry === id; } }
    if (P.rabbit.eye && s.stage < 1) P.rabbit.eye.material = P.rabbit.eye.userData.solid;
    if (P.turtle.eye && !s.fitted.includes('head')) P.turtle.eye.material = P.turtle.eye.userData.solid;
    this.r.def.near = this.awakeR() ? { th: [this.th('มาแข่งกับฉันไหม? ฉันชนะเทอร์บอทมาแล้ว… ศูนย์ครั้ง! เอ๊ะ เดี๋ยวนะ')], en: ['Wanna race? I’ve beaten TurBot… zero times! Wait.'] } : { th: [L.G1[2]], en: [L.G1[3]] };
    if (this.finished()) this.r.def.near = { th: [this.th('ครบทุกด่านแล้ว! อยากเล่นอีกรอบไหม?')], en: ['All levels done! Fancy another round?'] };
    this.t.def.near = this.finished() ? { th: [this.th('โรโบบิทเล่าเรื่องชนะให้ทุกคนฟังทั้งวันเลย')], en: ['Robobit has told everyone about winning. All day.'] } : s.done ? { th: [this.th('ถ้ามาเล่นด้วย ช่วยเตือนโรโบบิทให้ทายก่อนวิ่งทีนะ')], en: ['If you’re coming, please tell Robobit to guess before running.'] } : null;
  }
  // ---- cards ----
  card(id, extra){ const [who, pose, th, en] = L[id], n = who === 't' ? this.t : this.r;
    return Object.assign({ who: n.def[i18n.lang], bust: n.def.bust + pose + n.def.ext, text: i18n.lang === 'th' ? this.th(th) : en, voice: id }, extra); }   /* voice: music/voice/robots/<id>-th.mp3 */
  // Chrome breaks unknown Thai words anywhere; word joiners between the name's syllables keep โรโบบิท / เทอร์บอท whole on a line
  th(s){ return s.replace(/โรโบบิท/g, 'โร\u2060โบ\u2060บิท').replace(/เทอร์บอท/g, 'เท\u2060อร์\u2060บอท'); }
  w(k, v){ let s = W[i18n.lang][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; }
  part(){ return ROBOBIT[this.s.stage]; }
  awakeR(){ return this.s.stage >= 3 && this.s.rBat; }
  // who is waiting for a battery: Robobit once built, TurBot once all six parts are on; null when nobody
  batFor(){ const s = this.s; if (!s.accepted || s.done) return null; if (s.stage >= 3 && !s.rBat) return this.r; if (s.fitted.length >= TPARTS.length) return this.t; return null; }
  batHave(){ const inv = this.g.inv, n = batteryNeed(); return { cell: inv.count('battery_small'), iron: inv.count('iron'), copper: inv.count('copper'), n }; }
  batReady(){ const h = this.batHave(); return h.iron >= h.n.iron && h.copper >= h.n.copper; }
  batGoal(){ const h = this.batHave(), who = this.batFor().def[i18n.lang]; if (h.cell) return this.w('g_fit', { w: who }); if (this.batReady()) return this.w('g_make');
    return this.w('g_bat', { a: Math.min(h.iron, h.n.iron), b: h.n.iron, c: Math.min(h.copper, h.n.copper), d: h.n.copper }); }
  batCards(){ const h = this.batHave(); return h.cell ? [this.card('N5')] : this.batReady() ? [this.card('N4')] : [this.card('N3'), this.card(h.iron < h.n.iron ? 'T1' : 'T3')]; }
  have(){ const p = this.part(); return p ? this.g.inv.count(p.item) : 0; }
  hint(){ return this.part().item === 'copper' ? 'T3' : this.s.stage ? 'T2' : 'T1'; }
  goal(){ const s = this.s; if (!s.accepted || s.done) return '';
    if (s.stage < 3){ const p = this.part(); return this.w('g_part', { p: p[i18n.lang], item: ITEM[i18n.lang][p.item], a: Math.min(this.have(), p.n()), b: p.n() }); }
    if (this.batFor()) return this.batGoal();
    return s.carry ? this.w('g_carry', { p: (i18n.lang === 'th' ? PART_TH : PART_EN)[s.carry] }) : this.w('g_find', { n: s.fitted.length, m: TPARTS.length }); }
  script(){
    const s = this.s;
    if (!s.accepted) return [this.card('G1'), this.card('G2'), this.card('G3', { ok: this.w('help'), later: this.w('later'), onOk: () => this.accept() })];
    if (s.stage < 3) return this.have() >= this.part().n() ? [this.card('D0')] : [this.card('R1'), this.card(this.hint())];
    if (this.batFor()) return [this.card(this.batFor() === this.r ? 'N1' : 'N2'), ...this.batCards()];
    if (!s.done) return s.carry ? [this.card('C1')] : [this.card('F1'), this.card('F2')];
    if (this.finished()) return [this.card('V1'), this.card('V2', { ok: this.w('again'), later: this.w('later'), onOk: () => this.enterRoom() })];
    return [this.card('X1'), this.card('X2'), this.card('Y1'), this.card('Y2'), this.card('Y3', { ok: this.w('go'), later: this.w('later'), onOk: () => this.enterRoom() })];
  }
  finished(){ return !!this.s.done && this.s.closed.length > 0; }
  // ---- the job close: wages for newly cleared code-room levels, and the thank-you when a whole band is done ----
  closeJobs(){
    const g = this.g, s = this.s; if (!s.done) return; let progress = null;
    try { progress = JSON.parse(localStorage.getItem('fc-quest-code-duo')); } catch (e) {}
    const r = settle(s, clearedJobs(progress, DUO_LEVELS), DUO_LEVELS, { wage: TUNING.coins.codeJob, bonus: TUNING.robots.finishCoins });
    if (!r.jobs.length && !r.closed.length) return;
    if (r.coins > 0) g.coins.add(r.coins, 'code_job');
    g.track('robots_jobs_paid', { jobs: r.jobs.length, coins: r.coins, bands_closed: r.closed.join(',') }); g.saveSoon(); g.save && g.save(); this.paint();
    setTimeout(() => {
      if (!r.closed.length){ if (r.coins > 0) g.hud.say(this.w('wage', { n: r.coins }), 4000); return; }
      g.track('robots_workshop_completed', { bands: r.closed.join(',') }); g.sound.play('star'); this.play(this.r, 'cheer', true); this.play(this.t, 'win', true);
      for (const n of [this.r, this.t]) g.particles.burst(n.p.clone().add(new THREE.Vector3(0, 1.2, 0)), { color: '#ffc94d', shape: 'star', n: 18, speed: 4 });
      g.hud.say(this.w('done'), 4000);
      if (!g.talking) g.npcs.say(this.r, [this.card('Z1'), this.card('Z2'), this.card('Z3', r.coins > 0 ? { note: this.w('paid', { n: r.coins }) } : {})]);
    }, TUNING.robots.closeDelay * 1000);
  }
  accept(){ const s = this.s; s.accepted = true; s.t0 = Date.now(); this.g.track('robots_offer_answered', { answer: 'help' }); this.paint(); this.say(); this.g.saveSoon();
    return [this.card('A1'), ...(this.have() >= this.part().n() ? [this.card('D0')] : [this.card(this.hint())])]; }
  enterRoom(){ const g = this.g; g.track('robots_room_opened', {}); g.save && g.save(); this.leaving = true; setTimeout(() => location.assign('game.html?room=code'), 250); return []; }
  say(){ const t = this.goal(); if (t) this.g.hud.say(t); }
  // ---- doing ----
  dist(n){ const P = this.g.player.body; return Math.hypot(P.x - n.p.x, P.z - n.p.z); }
  action(){
    const s = this.s; if (!s.accepted || s.done || this.g.talking) return null;
    if (s.stage < 3) return this.dist(this.r) < TUNING.robots.fitRange ? { kind: 'fit', p: this.part() } : null;
    const bat = this.batFor(); if (bat) return this.dist(bat) < TUNING.robots.fitRange ? { kind: 'bat', id: bat === this.r ? 'r' : 't' } : null;
    if (s.carry) return this.dist(this.t) < TUNING.robots.fitRange ? { kind: 'fitT', id: s.carry } : null;
    const P = this.g.player.body; for (const id of TPARTS){ if (s.fitted.includes(id)) continue; const h = this.loose[id].holder.position;
      if (Math.hypot(P.x - h.x, P.z - h.z) >= TUNING.robots.spotRange) continue;
      if (this.spots.high === id && P.y < h.y - TUNING.robots.reachUp){ if (!this.climbTold){ this.climbTold = true; this.g.hud.say(this.w('climb')); } continue; }   /* the part on the rock: stand on top to pick it up */
      return { kind: 'take', id }; }
    return null;
  }
  press(){ const a = this.action(); if (!a) return; if (a.kind === 'fit') this.fitRabbit(); else if (a.kind === 'take') this.take(a.id); else if (a.kind === 'bat') this.batFit(); else this.fitTurtle(); }
  fitRabbit(){
    const g = this.g, s = this.s, p = this.part(), need = p.n(), have = this.have();
    if (have < need){ g.sound.play('no'); return g.npcs.say(this.r, [this.card('R1'), this.card(this.hint())]); }
    g.inv.remove(p.item, need); g.bus.emit('inv', { gained: -need, slot: -1 }); s.stage++; this.paint(); g.sound.play(s.stage === 2 ? 'pop' : 'place'); g.cam.shake = .15;
    g.particles.burst(this.r.p.clone().add(new THREE.Vector3(0, .8, 0)), { color: '#ffc94d', shape: 'star', n: 14, speed: 3 }); g.track('robots_delivery', { slot: p.id });
    const cards = [this.card(p.done)]; if (p.id === 'body') cards.push(this.card('D2b'));
    if (s.stage >= 3) cards.push(this.card('N1'), ...this.batCards());   // built, but no power yet: the battery wakes him
    this.say(); g.saveSoon(); g.save && g.save(); g.npcs.say(this.r, cards);
  }
  take(id){ const g = this.g, s = this.s; s.carry = id; this.paint(); g.sound.play('pop'); g.track('robots_part_found', { part: id }); this.say(); g.saveSoon();
    const feet = TPARTS.filter(k => k.startsWith('leg') && (s.fitted.includes(k) || k === id)).length;
    g.npcs.say(this.r, [this.card(FOUND[id] || (feet >= 4 ? 'P4' : 'P3')), this.card('C1')]); }
  fitTurtle(){
    const g = this.g, s = this.s, id = s.carry; s.fitted.push(id); s.carry = ''; this.paint(); g.sound.play('place'); g.cam.shake = .15;
    g.particles.burst(this.t.p.clone().add(new THREE.Vector3(0, .6, 0)), { color: '#ffc94d', shape: 'star', n: 14, speed: 3 }); g.track('robots_part_fitted', { part: id });
    let cards = id === 'head' ? [this.card('K1'), this.card('K2')] : [];
    if (s.fitted.length >= TPARTS.length) cards = [...cards, this.card('N2'), ...this.batCards()];   // all six on, but no power yet
    this.say(); g.saveSoon(); g.save && g.save(); if (cards.length) g.npcs.say(this.r, cards);
  }
  // the battery (owner 2026-12-17): make one at Zoomy Fox's bench game from iron + copper, then fit it; the robot wakes
  batFit(){
    const g = this.g, s = this.s, n = this.batFor(); if (!n || g.talking || (this.games && this.games.root.isConnected)) return; const h = this.batHave();   // never two mini-games at once
    if (h.cell){ g.inv.remove('battery_small', 1); g.bus.emit('inv', { gained: -1, slot: -1 }); g.cam.shake = .15; g.sound.play('star');
      g.particles.burst(n.p.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#ffc94d', shape: 'star', n: 18, speed: 3 }); g.track('robots_battery_fitted', { robot: n === this.r ? 'robobit' : 'turbot' });
      let cards;
      if (n === this.r){ s.rBat = true; this.paint(); this.play(this.r, 'hop', true); cards = [this.card('N6'), this.card('W1'), this.card('F1'), this.card('F2')]; }
      else { s.done = true; this.paint(); this.pose(this.t); this.play(this.r, 'cheer', true); this.play(this.t, 'win', true);
        g.track('robots_unlocked', { elapsed_since_accept_s: Math.round((Date.now() - s.t0) / 1000) });
        cards = [this.card('E1'), this.card('B1'), this.card('B2', { onOk: () => { this.bump(); return [this.card('H1'), this.card('H2')]; } })]; }
      this.btnKey = ''; this.say(); g.saveSoon(); g.save && g.save(); return g.npcs.say(n === this.r ? this.r : this.t, cards); }
    if (this.batReady()) return this.games = openBench(g, () => { if (!this.batReady()) return; const need = batteryNeed(); g.inv.remove('iron', need.iron); g.inv.remove('copper', need.copper);   // counted again: the bag may have changed while the bench was open
      if (!g.inv.add('battery_small', 1)){ g.inv.add('iron', need.iron, true); g.inv.add('copper', need.copper, true); g.bus.emit('inv', {}); g.sound.play('no'); return g.hud.say(this.w('bagFull'), 3500); }   // full bag: the metals go back
      g.bus.emit('inv', {}); g.track('robots_battery_made', {}); this.btnKey = ''; this.say(); g.saveSoon(); g.npcs.say(this.r, [this.card('N5')]); });
    g.sound.play('no'); g.npcs.say(this.r, this.batCards());
  }
  // the intro's gag: Robobit hops into the player's back (storyboard s056-s057)
  bump(){ const g = this.g; this.play(this.r, 'hop', true); g.cam.shake = .25; g.sound.play('pop'); }
  update(dt, t){
    const s = this.s, P = this.parts;
    for (const n of [this.r, this.t]){ if (!n.mixer) continue; n.mixer.update(dt); if (n.once && n.act && !n.act.isRunning()){ n.once = null; this.pose(n); } }
    if (s.accepted && !s.done) this.glow.opacity = .38 + Math.sin(t * 4) * .16;
    const blink = Math.sin(t * Math.PI * 2 / TUNING.robots.blinkSec) > -.55;   // lit most of the time, a short dark beat each period
    if (P.rabbit.eye && s.stage < 1) P.rabbit.eye.visible = blink;
    if (P.turtle.eye && !s.fitted.includes('head')) P.turtle.eye.visible = blink;
    for (const id of TPARTS){ const L2 = this.loose[id]; if (!L2) continue; L2.mark.position.y = L2.holder.userData.home.y + 1.7 + Math.sin(t * 2.4) * .12; L2.mark.rotation.y = t * 1.6;
      if (s.carry === id){ const B = this.g.player.body; L2.holder.position.set(B.x, B.y + B.h + .2 + Math.sin(t * 3) * .05, B.z);   /* just over the player's head, under the islanders' bubbles */ L2.holder.scale.setScalar(this.t.m.scale.x * TUNING.robots.carryScale); }
      else if (!s.fitted.includes(id)){ L2.holder.position.copy(L2.holder.userData.home); L2.holder.scale.copy(this.t.m.scale).multiplyScalar(TUNING.robots.partScale); } }
    const a = this.action(), key = a ? a.kind + (a.id || a.p.id) + this.have() + (a.kind === 'bat' ? JSON.stringify(this.batHave()) : '') + i18n.lang : '';
    if (this.btn.hidden === !!a) this.btn.hidden = !a;
    if (key !== this.btnKey){ this.btnKey = key; if (a){
      if (a.kind === 'fit'){ const p = a.p, have = Math.min(this.have(), p.n()), ok = have >= p.n(); this.btn.classList.toggle('short', !ok);
        this.btn.innerHTML = `<i class="it">${iconOf(p.item)}</i><span>${this.w('fit')}${p[i18n.lang]} ${have}/${p.n()}</span>`; }
      else if (a.kind === 'bat'){ const h = this.batHave(), ready = h.cell > 0 || this.batReady(); this.btn.classList.toggle('short', !ready);
        const icon = h.cell ? iconOf('battery_small') : iconOf(h.iron < h.n.iron ? 'iron' : 'copper');
        this.btn.innerHTML = `<i class="it">${icon}</i><span>${h.cell ? this.w('fitBat') : this.w('make') + (ready ? '' : ' ' + (Math.min(h.iron, h.n.iron) + Math.min(h.copper, h.n.copper)) + '/' + (h.n.iron + h.n.copper))}</span>`; }
      else { this.btn.classList.remove('short'); const nm = (i18n.lang === 'th' ? PART_TH : PART_EN)[a.id]; this.btn.innerHTML = `<span>${this.w(a.kind === 'take' ? 'take' : 'fit')}${nm}</span>`; } } }
  }
  save(){ return { ...this.s, fitted: [...this.s.fitted] }; }
}
