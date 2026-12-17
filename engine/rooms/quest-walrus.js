import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';

export const WALRUS = {
  id: 'walrus', th: 'กัปตันวอลรัส', en: 'Captain Walrus', file: 'models/npc-walrus.glb', ownAnim: true,
  get size(){ return TUNING.harbour.captainSize; },
  bust: 'img/npc/walrus/', ext: '.webp', mapFace: 'img/npc/walrus/talk.webp',
  words: {
    th: { closer: 'เข้ามาใกล้อีกนิดนะ', later: 'ไว้ก่อน', next: 'ต่อไป', close: 'ปิด', hello: 'สวัสดี ลูกเรือ! ยินดีต้อนรับสู่อู่เรือ!' },
    en: { closer: 'Come a little closer!', later: 'Not now', next: 'Next', close: 'Close', hello: 'Ahoy, sailor! Welcome to the boatyard!' }
  }
};

export class WalrusQuest {
  constructor(game, npc, saved){
    this.g = game; this.npc = npc; npc.quest = this;
    // loadCharacter keeps only the scene. Play the captain’s own clips on its clone so the coat stays in one piece.
    new GLTFLoader().load(npc.def.file, gl => {
      npc.clipList = Object.fromEntries(gl.animations.map(c => [c.name, c]));
      npc.mixer = new THREE.AnimationMixer(npc.m.children[0]); this.pose();
    });
  }
  script(){ return [{ face: 'talk', text: WALRUS.words[i18n.lang].hello }]; }
  onCard(index){ this.pose(); }
  pose(){
    const n = this.npc, name = this.g.npcs.talking === n ? 'Talk' : 'Idle';
    if (!n.mixer || n.act?.getClip().name === name) return;
    n.act?.stop(); n.act = n.mixer.clipAction(n.clipList[name]).play();
  }
  update(dt, t){ this.pose(); this.npc.mixer?.update(dt); }
}
