import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';

export const WALRUS = {
  id: 'walrus', th: 'กัปตันวอลรัส', en: 'Captain Walrus', file: 'models/npc-walrus.glb', ownAnim: true,
  get size(){ return TUNING.harbour.captainSize; },
  bust: 'img/npc/walrus/', ext: '.webp', mapFace: 'img/npc/walrus/talk.webp',
  words: {
    th: { closer: 'เข้ามาใกล้อีกนิดนะ', later: 'ไว้ก่อน', next: 'ต่อไป', close: 'ปิด', help: 'ช่วย',
      fuss: 'โธ่เอ๊ย! พายุพังท่าเรือของฉันยับเลย! เรือของฉันก็ลอยหายไปแล้ว!',
      worry: 'ไม่มีใครมาช่วยเลย ฉันออกเรือไม่ได้ คิดถึงการผจญภัยจัง!',
      point: 'เห็นเกาะโน้นไหม? ช่วยต่อเรือไปเกาะหัวกะโหลกกันเถอะ',
      cheer: 'ไชโย! เปิดเมนูประดิษฐ์ ใช้ท่อนไม้ทำไม้แผ่น ใช้ใบไม้ทำเชือก หรือซื้อเชือกจากเถ้าแก่นากก็ได้',
      talk: 'ของครบแล้วก็ไปยืนข้างโครงเรือ แล้วกดปุ่มต่อเรือนะ เราจะได้ออกไปผจญภัยด้วยกัน!',
      planks: 'ไม้แผ่น', rope: 'เชือก', wink: 'เรือพร้อมแล้ว! ยืนบนเรือเพื่อออกเดินทาง' },
    en: { closer: 'Come a little closer!', later: 'Not now', next: 'Next', close: 'Close', help: 'Help',
      fuss: 'That storm wrecked my harbour! And my ship floated away!',
      worry: 'Nobody came to help, so I’m stuck here. I miss going on adventures!',
      point: 'See that island? Let’s sail there together! Build the boat to go to Skull Island!',
      cheer: 'Hooray! In the Craft menu, turn logs into planks and leaves into rope. Boss Otter sells rope too!',
      talk: 'Got everything? Stand by the boat frame and tap Build the boat, then we’ll sail off together!',
      planks: 'Planks', rope: 'Rope', wink: 'The boat is ready! Stand on the boat to sail' }
  }
};

export class WalrusQuest {
  constructor(game, npc, saved){
    npc.p.y += TUNING.harbour.crateH; npc.m.position.y = npc.p.y;   /* both the talk target and his boots ride the crate */
    this.g = game; this.npc = npc; npc.quest = this; this.accepted = !!saved?.accepted;
    // loadCharacter keeps only the scene. Play the captain’s own clips on its clone so the coat stays in one piece.
    new GLTFLoader().load(npc.def.file, gl => {
      npc.clipList = Object.fromEntries(gl.animations.map(c => [c.name, c]));
      npc.mixer = new THREE.AnimationMixer(npc.m.children[0]); this.pose();
    });
  }
  save(){ return { accepted: this.accepted }; }
  script(){
    const w = WALRUS.words[i18n.lang];
    // Help remembers the invitation. Anyone can finish the family boat, even before the captain loads.
    if (this.g.room.boatBuilt) return [{ face: 'wink', text: w.wink }];
    if (this.accepted) return this.recipe('talk');
    return [{ face: 'fuss', text: w.fuss }, { face: 'worry', text: w.worry },
      { face: 'point', text: w.point, ok: w.help, later: w.later, onOk: () => {
        this.accepted = true; this.g.saveSoon(); return this.recipe('cheer');
      } }];
  }
  recipe(face){
    const w = WALRUS.words[i18n.lang], I = this.g.inv, T = TUNING.boat;
    return [{ face, text: w[face], note: `${w.planks} ${I.count('planks')}/${T.planks} · ${w.rope} ${I.count('rope')}/${T.rope}` }];
  }
  onCard(index){ this.pose(); }
  pose(){
    const n = this.npc, N = this.g.npcs, name = N.talking !== n ? 'Idle' : N.cards[N.ci].face === 'fuss' ? 'Fuss' : 'Talk';
    if (!n.mixer || n.act?.getClip().name === name) return;
    n.act?.stop(); n.act = n.mixer.clipAction(n.clipList[name]).play();
  }
  update(dt, t){ this.pose(); this.npc.mixer?.update(dt); }
}
