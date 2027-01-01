// The lost-puppy quest (spec Q2 = A, mockup design/pet/out/frame-questA.png): a new player has no dog yet. Paw prints lead from the end of the
// boardwalk to a puppy waiting in the meadow. Beside it a button shows: without a dog biscuit it tells you how to bake one (craft panel: apples);
// with one, you feed it, it eats, hops, and is yours (engine/entity/pet.js join). Stages live in pet-logic.js questStage. Spots and numbers: TUNING.pet.
import * as THREE from 'three';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { trail, questStage } from './pet-logic.js';

const WORDS = {
  th: { petq_trail: 'มีรอยเท้าเล็ก ๆ บนพื้น ตามไปดูสิ', petq_hi: 'ลูกหมาหิว', petq_feed: 'ให้ขนมหมา', petq_hungry: 'ลูกหมาหิว ทำขนมหมาจากแอปเปิล {n} ลูกให้หน่อย',
        petq_joined: 'บิสกิตมาเป็นเพื่อนแล้ว! มันช่วยถือของให้ด้วย', petq_guest: 'ลูกหมาตัวนี้รอเจ้าของเกาะอยู่' },
  en: { petq_trail: 'Little paw prints on the ground. Follow them!', petq_hi: 'Hungry puppy', petq_feed: 'Give a biscuit', petq_hungry: 'Hungry puppy! Bake a dog biscuit from {n} apples',
        petq_joined: 'Biscuit is your friend now! It carries things too', petq_guest: 'This puppy is waiting for the island owner' } };
const icon = new URL('../../img/items/dog_biscuit.png', import.meta.url).href;

export class PetQuest {
  constructor(game, pet){
    this.g = game; this.pet = pet; this.prints = null; this.stage = ''; this.told = false; i18n.add(WORDS);
    const b = this.btn = document.createElement('button'); b.className = 'npc-talk fit pet-open'; b.hidden = true; b.onclick = () => this.tap(); document.body.appendChild(b);
    i18n.onChange(() => { this.stage = ''; });
  }
  t(k, v){ return this.g.t(k, v); }
  dispose(){ this.btn.remove(); this.clear(); }
  clear(){ if (this.prints){ this.g.scene.remove(this.prints); this.prints.traverse(o => o.geometry && o.geometry.dispose()); this.mat.dispose(); this.prints = null; } }
  /* the paw prints: a pad and three toes pressed flat on the ground, left and right in turn, only on real floor */
  lay(){
    const T = TUNING.pet, W = this.g.world, at = this.pet.lostAt; if (!at) return;
    const g = this.prints = new THREE.Group(), mat = this.mat = new THREE.MeshStandardMaterial({ color: '#4a2a12', roughness: 1, transparent: true, opacity: .72 });
    const pad = new THREE.CylinderGeometry(.14, .14, .02, 14), toe = new THREE.CylinderGeometry(.06, .06, .02, 10);
    trail([T.trailX, T.trailZ], at, Math.max(1, T.trailStep)).forEach(([cx, cz, yaw], k) => {
      const y = this.pet.floor(cx, cz, this.pet.ground(cx, cz)); if (y == null) return;
      const p = new THREE.Group(), m = new THREE.Mesh(pad, mat); m.scale.set(1, 1, .85); p.add(m);
      for (const [x, z] of [[-.15, .18], [0, .24], [.15, .18]]){ const o = new THREE.Mesh(toe, mat); o.position.set(x, 0, z); p.add(o); }
      p.position.set(W.wx(cx) + Math.cos(yaw) * (k % 2 ? .2 : -.2), y + .015, W.wx(cz) - Math.sin(yaw) * (k % 2 ? .2 : -.2)); p.rotation.y = yaw; g.add(p); });
    this.g.scene.add(g);
  }
  tap(){
    const g = this.g, T = TUNING.pet;
    if (g.guest){ g.hud.say(this.t('petq_guest'), 2600); return; }
    if (this.stage === 'hungry'){ g.sound.play('pop'); this.pet.nudge(); g.hud.say(this.t('petq_hungry', { n: Math.max(1, T.biscuitApples | 0) }), 5200); return; }
    if (this.stage !== 'feed' || g.inv.count('dog_biscuit') < 1) return; g.inv.remove('dog_biscuit', 1);   /* remove() returns nothing, so count first */
    g.bus.emit('inv', { swap: true }); this.pet.join(); this.clear(); this.stage = 'done'; this.btn.hidden = true; g.sound.play('star'); g.hud.say(this.t('petq_joined'), 4200); g.track && g.track('pet_joined', {}); g.saveSoon();
  }
  update(){
    const g = this.g, T = TUNING.pet, pet = this.pet;
    if (pet.data.owned || !T.show || !pet.ready){ if (!this.btn.hidden) this.btn.hidden = true; if (pet.data.owned && this.prints) this.clear(); return; }
    if (!this.prints && pet.lostAt) this.lay();
    const B = g.player.body, W = g.world;
    if (!this.told && Math.hypot(B.x - W.wx(T.trailX), B.z - W.wx(T.trailZ)) < 5){ this.told = true; g.hud.say(this.t('petq_trail'), 3600); }
    const busy = g.talking || (g.npcs && g.npcs.talking) || document.querySelector('#set.on, #craftP.on, #bagP.on, #fishBookP.on, #kradokP.on, #catchReveal.on');
    const stage = questStage(pet.data, pet.near(T.questRange), g.inv.count('dog_biscuit'));
    if (stage !== this.stage){ this.stage = stage; if (stage === 'hungry' || stage === 'feed') this.btn.innerHTML = '<i class="it"><img src="' + icon + '" alt="" draggable="false"></i><span>' + this.t(stage === 'feed' ? 'petq_feed' : 'petq_hi') + '</span>'; this.btn.classList.toggle('short', stage === 'hungry'); }
    const show = (stage === 'hungry' || stage === 'feed') && !busy; if (this.btn.hidden === show) this.btn.hidden = !show;
  }
}
