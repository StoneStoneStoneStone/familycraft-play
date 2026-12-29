import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';

export const WALRUS = {
  id: 'walrus', th: 'กัปตันวอลรัส', en: 'Captain Walrus', file: 'models/npc-walrus.glb', ownAnim: true,
  get size(){ return TUNING.harbour.captainSize; },
  bust: 'img/npc/walrus/', ext: '.webp', mapFace: 'img/npc/walrus/talk.webp',
  voice: 'music/voice/walrus/', voiceLangs: ['th'],   /* recorded Thai lines <face>-th.mp3 (ElevenLabs voice ToNCe, owner pick 2026-12-30); English keeps the typed blips */
  words: {
    th: { closer: 'เข้ามาใกล้อีกนิดนะ', later: 'ไว้ก่อน', next: 'ต่อไป', close: 'ปิด', help: 'ช่วย',
      nudge: 'ไปหากัปตันวอลรัสที่อู่เรือ',
      fuss: 'โอ๊ยยยย! พายุพังท่าเรือของฉันยับเลย! เรือของฉันก็ลอยหายไปแล้ว!',
      worry: 'ไม่มีใครมาช่วยเลย ฉันออกเรือไม่ได้ คิดถึงการผจญภัยจัง!',
      point: 'เห็นเกาะโน้นไหม? ช่วยต่อเรือไปเกาะหัวกะโหลกกันเถอะ',
      cheer: 'ไชโย! เปิดเมนูประดิษฐ์ ใช้ท่อนไม้ทำไม้แผ่น ใช้ใบไม้ทำเชือก หรือซื้อเชือกจากเถ้าแก่นากก็ได้',
      talk: 'ของครบแล้วก็ไปยืนข้างโครงเรือ แล้วกดปุ่มต่อเรือนะ เราจะได้ออกไปผจญภัยด้วยกัน!',
      planks: 'ไม้แผ่น', rope: 'เชือก', wink: 'เรือพร้อมแล้ว!', board: 'ขึ้นเรือ' },
    en: { closer: 'Come a little closer!', later: 'Not now', next: 'Next', close: 'Close', help: 'Help',
      nudge: 'Meet Captain Walrus at the boatyard',
      fuss: 'That storm wrecked my harbour! And my ship floated away!',
      worry: 'Nobody came to help, so I’m stuck here. I miss going on adventures!',
      point: 'See that island? Let’s sail there together! Build the boat to go to Skull Island!',
      cheer: 'Hooray! In the Craft menu, turn logs into planks and leaves into rope. Boss Otter sells rope too!',
      talk: 'Got everything? Stand by the boat frame and tap Build the boat, then we’ll sail off together!',
      planks: 'Planks', rope: 'Rope', wink: 'The boat is ready!', board: 'Board' }
  }
};

export class WalrusQuest {
  constructor(game, npc, saved){
    npc.p.y += TUNING.harbour.crateH; npc.m.position.y = npc.p.y;   /* both the talk target and his boots ride the crate */
    this.g = game; this.npc = npc; npc.quest = this;
    this.local = { accepted: !!saved?.accepted, nudged: !!saved?.nudged, met: !!(saved?.met || saved?.accepted) };
    // loadCharacter keeps only the scene. Play the captain’s own clips on its clone so the coat stays in one piece.
    new GLTFLoader().load(npc.def.file, gl => {
      npc.clipList = Object.fromEntries(gl.animations.map(c => [c.name, c]));
      npc.mixer = new THREE.AnimationMixer(npc.m.children[0]); this.pose();
    });
  }
  // A child can join after the captain loads. Keep each visit across trips without writing the guest's home save.
  get s(){
    const g = this.g;
    if (!g.guest) return this.local;
    const key = 'fc-walrus-' + g.net.code;
    if (this.key !== key){
      this.key = key; this.visit = { accepted: false, nudged: false, met: false };
      try{ Object.assign(this.visit, JSON.parse(sessionStorage.getItem(key))); }catch{}
    }
    return this.visit;
  }
  save(){ return { ...this.s }; }
  remember(){
    if (this.g.guest) sessionStorage.setItem(this.key, JSON.stringify(this.s));
    else this.g.saveSoon();
  }
  updateNudge(t){
    const g = this.g, R = g.room, s = this.s;
    if (s.met || s.nudged || R.boatBuilt || g.talking || performance.now() < g.hud.holdUntil) return;
    if (g.net.status === 'connecting' || (g.guest && !g.net.shared)) return;
    // Robobit alone is only halfway. Wait for both robots, or the first finished kart or workshop.
    if (!(R.fox?.s.stage >= 3 || R.beaver?.s.stage >= 3 || R.robots?.s.done)) return;
    g.hud.say(WALRUS.words[i18n.lang].nudge, TUNING.harbour.nudgeMs);
    s.nudged = true; this.remember();
  }
  faceScale(t){
    const s = this.s, H = TUNING.harbour;
    if (!s.nudged || s.met || this.g.room.boatBuilt || H.pulseSec <= 0) return 1;
    return 1 + H.pulseGain * Math.sin(Math.PI * t / H.pulseSec) ** 2;
  }
  script(){
    const w = WALRUS.words[i18n.lang];
    // Help remembers the invitation. Anyone can finish the family boat, even before the captain loads.
    if (this.g.room.boatBuilt) return [{ face: 'wink', text: w.wink, voice: 'wink', ok: w.board, later: w.later, onOk: () => {
      const g = this.g;
      if (g.room.boatBuilt && (!g.net.guest || g.net.shared)) g.room.voyage.board();
    } }];
    if (this.s.accepted) return this.recipe('talk');
    return [{ face: 'fuss', text: w.fuss, voice: 'fuss' }, { face: 'worry', text: w.worry, voice: 'worry' },
      { face: 'point', text: w.point, voice: 'point', ok: w.help, later: w.later, onOk: () => {
        this.s.accepted = true; this.remember(); return this.recipe('cheer');
      } }];
  }
  recipe(face){
    const w = WALRUS.words[i18n.lang], I = this.g.inv, T = TUNING.boat;
    return [{ face, text: w[face], voice: face, note: `${w.planks} ${I.count('planks')}/${T.planks} · ${w.rope} ${I.count('rope')}/${T.rope}` }];
  }
  onCard(index){
    if (!this.s.met){ this.s.met = true; this.remember(); }   // even “Not now” means they found him
    this.pose();
  }
  pose(){
    const n = this.npc, N = this.g.npcs, name = N.talking !== n ? 'Idle' : N.cards[N.ci].face === 'fuss' ? 'Fuss' : 'Talk';
    if (!n.mixer || n.act?.getClip().name === name) return;
    n.act?.stop(); n.act = n.mixer.clipAction(n.clipList[name]).play();
  }
  update(dt, t){
    this.pose(); this.npc.mixer?.update(dt);
    // Keep the greeting up to the pause before the old deck instructions.
    const N = this.g.npcs, a = N.audio;
    if (N.talking === this.npc && a && !a.paused && N.cards[N.ci].voice === 'wink' && a.currentTime >= TUNING.harbour.winkEndSec) a.pause();
  }
}
