import { Vector3 } from 'three';
import { TUNING } from '../../data/tuning.js';
import { i18n } from '../../core/i18n.js';
import { bubblePosition, journalDock, questId } from './vault-ui.js';
import { FLOOR } from './layout.js';

const ui = TUNING.dungeonUi;
const words = (th, en) => i18n.lang === 'th' ? th : en;
const goals = {
  find: ['หาคันโยก', 'Find the lever'],
  fight: ['ปราบมอนสเตอร์', 'Beat the monsters', 'dunGoal'],
  plate: ['เหยียบแผ่นหิน', 'Step on the plate', 'dunPlate'],
  grab: ['เดินไปเก็บกุญแจ', 'Pick up the key', 'dunGrab'],
  door: ['ไปที่ประตูบอส', 'Go to the boss door'],
  enter: ['เข้าห้องบอส', 'Enter the arena'],
  boss: ['ปราบโบนบัด', 'Beat Bone Bud'],
  won: ['กลับเกาะกระดูก', 'Return to Skull Island']
};
const labels = {
  quest: ['ภารกิจ', 'Quest'], fresh: ['ภารกิจใหม่', 'New quest'], done: ['สำเร็จ!', 'Complete!'],
  near: ['อยู่ตรงนี้แล้ว', 'In reach'], boss: ['ศึกบอส', 'Boss fight']
};
const map = 'ui/journal/map.webp', sword = 'items/sword_gold.png', hand = 'ui/b/hand.png';
const icons = { boss:sword, fight:sword, plate:'ui/journal/shoe.webp', grab:'ui/b/bag.png' };
const controls = '#pcard,#joy,#knob,#act,#bar,#bossbar,#dungeon-key-slot,.mm-mini,.mm-tucked,#gear,#coins,#bView,.journal';
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Journal {
  constructor(room, footer){
    this.room = room;
    this.hero = document.getElementById('pcard');
    this.card = document.createElement('section');
    this.card.className = 'journal';
    this.card.innerHTML = '<button type="button" class="journal-task" disabled><span class="journal-medal"><img alt=""></span>' +
      '<span class="journal-copy"><span class="journal-label"></span><span class="journal-goal" role="status" aria-live="polite"></span></span></button>';
    this.task = this.card.firstChild;
    this.label = this.task.querySelector('.journal-label');
    this.text = this.task.querySelector('.journal-goal');
    this.icon = this.task.querySelector('img');
    this.card.append(footer);
    this.bubble = document.createElement('button');
    this.bubble.type = 'button';
    this.bubble.className = 'journal-bubble';
    this.bubble.hidden = true;
    this.bubble.innerHTML = '<img alt="" src="img/' + hand + '"><span></span>';
    for (const b of [this.task, this.bubble]){
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.onclick = () => { if (b.dataset.target) room.explore.use(b.dataset.target); };
    }
    document.body.append(this.card, this.bubble);
    this.dock = () => Object.assign(this.card.style, journalDock(this.hero.getBoundingClientRect(), ui.keyGap));
    this.resize = new ResizeObserver(this.dock);
    this.resize.observe(this.hero, { box:'border-box' });
    addEventListener('resize', this.dock);
    this.dock();
    this.goal = 'find';
    this.draw();
  }
  get detail(){
    const [th,en,key] = goals[this.goal];
    return key ? this.room.game.t(key) : words(th,en);
  }
  update(fighting){
    const next = questId(this.room, fighting);
    if (this.goal === next) return;
    this.goal = next;
    this.hint = '';
    this.notice = null;
    this.freshUntil = performance.now() + ui.questNewMs;
    if (next === 'door') this.complete(words('ได้กุญแจแล้ว','Key collected'));
  }
  complete(text, slot){
    this.notice = { text, slot, until: performance.now() + ui.questDoneMs };
    this.freshUntil = 0;
  }
  found(spot){
    if (this.active || ['fight','boss'].includes(this.goal)) return;
    const slot = spot.gives?.clue.slot;
    this.complete(slot ? words('พบเบาะแสที่ ', 'Found clue ') + slot : spot.name[i18n.lang], slot);
  }
  draw(fallback){
    const now = performance.now(), goal = this.goal;
    const done = this.notice && now < this.notice.until;
    const mode = goal === 'boss' ? 'boss' : fallback ? 'near' : done ? 'done' :
      now < this.freshUntil ? 'fresh' : this.active ? 'near' : 'quest';
    const hint = goal === 'boss' && !this.room.game?.player.balloon ? '' : this.hint;
    const message = fallback?.text || (done ? this.notice.text : hint || words(...goals[goal]));
    const icon = fallback ? hand : done ? 'ui/victory/chest.webp' : icons[goal] || map;
    const key = [goal,mode,message,i18n.lang,fallback?.id].join('/');
    if (key === this.last) return;
    this.last = key;
    this.card.dataset.goal = goal;
    this.card.dataset.mode = mode;
    this.task.disabled = !fallback?.use;
    if (fallback) this.task.dataset.target = fallback.id;
    else delete this.task.dataset.target;
    this.icon.src = 'img/' + icon;
    this.label.textContent = words(...labels[mode]);
    if (this.text.textContent !== message) this.text.textContent = message;
    if (motion() && (mode === 'fresh' || mode === 'done')){
      this.task.animate([{transform:'translateY('+ui.questRise+'px)'},{transform:'none'}], {duration:ui.questRiseMs,easing:'ease-out'});
      if (mode === 'done' && this.notice.slot)
        this.card.querySelectorAll('.vault-socket')[this.notice.slot-1]?.animate(
          [{scale:1},{scale:ui.clueScale},{scale:1}], ui.cluePopMs);
    }
  }
  // Project the hero's body bounds as well as the prop, using the final camera for this frame.
  placement(action){
    const { camera, player, cam } = this.room.game;
    const point = new Vector3();
    if (action.mark) action.mark.getWorldPosition(point);
    else point.set(action.point.x, FLOOR + action.height, action.point.z);
    point.project(camera);
    if (Math.abs(point.z)>1 || Math.abs(point.x)>1 || Math.abs(point.y)>1) return null;
    const obstacles = Array.from(document.querySelectorAll(controls), el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    if (cam.mode !== 'first'){
      const {x,y,z,h,r} = player.body;
      const box = {left:Infinity, right:-Infinity, top:Infinity, bottom:-Infinity};
      for (const dx of [-r,r]) for (const dz of [-r,r]) for (const dy of [0,h]){
        const v = new Vector3(x+dx,y+dy,z+dz).project(camera);
        const px = (1+v.x)*innerWidth/2, py = (1-v.y)*innerHeight/2;
        box.left = Math.min(box.left,px); box.right = Math.max(box.right,px);
        box.top = Math.min(box.top,py); box.bottom = Math.max(box.bottom,py);
      }
      obstacles.push(box);
    }
    return bubblePosition((1+point.x)*innerWidth/2, (1-point.y)*innerHeight/2,
      this.bubble.offsetWidth, this.bubble.offsetHeight, innerWidth, innerHeight, obstacles, ui.bubbleGap);
  }
  position(action){
    this.active = action;
    const b = this.bubble;
    if (!action){
      b.hidden = true;
      delete b.dataset.target;
      this.draw();
      return;
    }
    if (b.lastChild.textContent !== action.text) b.lastChild.textContent = action.text;
    b.disabled = !action.use;
    if (b.hidden) b.hidden = false;
    const pos = this.placement(action);
    b.hidden = !pos;
    if (pos){
      b.dataset.target = action.id;
      b.dataset.side = pos.side;
      b.style.left = pos.left + 'px';
      b.style.top = pos.top + 'px';
    } else delete b.dataset.target;
    this.draw(pos ? null : action);
  }
}
