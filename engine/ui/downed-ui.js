import * as THREE from 'three';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { cue } from '../rooms/dungeon/audio.js';
import { edgePoint } from './night-cue.js';

i18n.add({
  th:{ downWait:'รอเพื่อนช่วย', downStart:'ลุกที่จุดเริ่ม', downWarp:'ลุกที่แท่นวาป', downBed:'ลุกที่เตียง',
    downTimer:'รอเพื่อนมาช่วย', downSolo:'ลุกใน', downHelp:'{name}ล้ม! ไปช่วยกัน', downHold:'กดค้าง {n} วิ ช่วยเพื่อน',
    downThanks:'ขอบคุณนะ!', downSaved:'บันทึกจุดเกิดที่เตียงนี้', downFriend:'เพื่อน' },
  en:{ downWait:'Wait for help', downStart:'Get up at the start', downWarp:'Get up at the warp', downBed:'Get up at my bed',
    downTimer:'Waiting for a friend', downSolo:'Getting up in', downHelp:'{name} needs help!', downHold:'Hold {n} s to help',
    downThanks:'Thanks!', downSaved:'This bed is your get-up spot', downFriend:'Friend' }
});

const art = key => new URL('../../img/ui/downed/'+key+'.png',import.meta.url).href;
const tau = Math.PI*2;
function symbol(heart){
  const s = new THREE.Shape();
  if (heart){
    s.moveTo(0,-.9);
    s.bezierCurveTo(-1.9,.4,-.6,1.4,0,.55);
    s.bezierCurveTo(.6,1.4,1.9,.4,0,-.9);
  } else for (let i=0;i<10;i++){
    const a = tau*i/10, r = i%2 ? .51 : 1;
    if (!i) s.moveTo(0,1);
    else s.lineTo(r*Math.sin(a),r*Math.cos(a));
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

export class DownedUI {
  constructor(g){
    this.g = g;
    this.stars = new Map(); this.bags = new Map(); this.badges = new Map(); this.effects = [];
    this.icons = {};
    for (const key of ['pin','pouch']){
      const img = this.icons[key] = new Image();
      img.src = art(key);
    }
    const root = this.root = document.createElement('div');
    root.id = 'downUI';
    root.innerHTML = `<div id="downClock" hidden><img src="${art('cloud')}" alt=""><div><b></b><i></i></div></div>
      <div id="downChoices"><button id="downWait" hidden><img src="${art('hand')}" alt=""><span></span></button>
      <button id="downSelf" hidden><img alt=""><span></span></button></div>`;
    document.body.append(root);
    this.clock = root.querySelector('#downClock');
    this.self = root.querySelector('#downSelf');
    this.wait = root.querySelector('#downWait');
    this.self.onclick = () => g.recovery.chooseSelf();
    this.wait.onclick = () => { this.clock.animate([{scale:'1.06'},{scale:'1'}],250); };
    this.resources = [];
    const keep = obj => { this.resources.push(obj); return obj; };
    const material = color => keep(new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
    this.star = new THREE.Mesh(keep(symbol(false)),material('#ffda46'));
    this.heart = new THREE.Mesh(keep(symbol(true)),material('#ff5852'));
    this.ribbon = keep(new THREE.PlaneGeometry(.085,.21));
    this.colors = ['#ffb533','#41dfbc','#ff7954','#fff2a0'].map(material);
    this.rim = keep(new THREE.RingGeometry(.94,1,56));
    const tex = keep(new THREE.TextureLoader().load(art('pouch')));
    tex.colorSpace = THREE.SRGBColorSpace;
    this.bagMaterial = keep(new THREE.SpriteMaterial({map:tex,depthWrite:false}));
    this.gold = material('#ffda62');
    this.helpRing = new THREE.Mesh(this.rim,this.gold);
    this.helpRing.rotation.x = -Math.PI/2;
    this.helpRing.scale.setScalar(.88);
  }

  dispose(){
    this.root.remove();
    this.helpRing.removeFromParent();
    document.body.classList.remove('isDown');
    for (const node of [...this.stars.values(),...this.bags.values()]) node.removeFromParent();
    for (const fx of this.effects){ fx.node.removeFromParent(); fx.dispose?.(); }
    for (const obj of this.resources) obj.dispose();
  }

  pins(){
    const g = this.g, pins = [];
    for (const r of g.recovery.friends()) if (r.down) pins.push({kind:'hand',x:r.s.x,z:r.s.z});
    for (const p of g.pouches.list) if (p.owner === g.ownerKey) pins.push({kind:'pouch',x:p.x,z:p.z});
    return pins;
  }

  controls(){
    const g = this.g, p = g.player, s = p.down;
    if (!s && this.clock.hidden) return;
    document.body.classList.toggle('isDown',!!s);
    this.self.hidden = !s || s.phase === 'daze';
    this.wait.hidden = this.self.hidden || !g.recovery.friends().length;
    this.clock.hidden = !s;
    if (!s) return;
    const bed = g.room.id !== 'mine' && p.bed?.room === g.room.id;
    const warp = g.room.id !== 'mine' && g.room.warp;
    const src = art(bed ? 'bed' : 'warp');
    if (this.self.firstChild.src !== src) this.self.firstChild.src = src;
    const key = bed ? 'downBed' : warp ? 'downWarp' : 'downStart';
    if (this.label !== key || this.lang !== i18n.lang){
      this.label = key; this.lang = i18n.lang;
      this.self.lastChild.textContent = g.t(key);
      this.wait.lastChild.textContent = g.t('downWait');
    }
    const n = Math.ceil(s.left), text = g.t(s.hadCompany ? 'downTimer' : 'downSolo');
    const time = text+' '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
    if (this.time !== time) this.clock.querySelector('b').textContent = this.time = time;
    this.clock.querySelector('i').style.setProperty('--left',s.left/(s.left+s.elapsed || 1));
  }

  orbit(p,dt){
    const T = TUNING.downed;
    let group = this.stars.get(p);
    if (!group){
      group = new THREE.Group(); this.g.scene.add(group); this.stars.set(p,group);
      group.rotation.y = p.down.elapsed*tau*T.starSpin;
    }
    const count = Math.max(0,Math.round(T.starCount));
    while (group.children.length < count) group.add(this.star.clone());
    while (group.children.length > count) group.remove(group.children.at(-1));
    const head = p.model?.userData.bones?.head?.b;
    if (head){ head.getWorldPosition(group.position); group.position.y += .64; }
    else { group.position.copy(p.body || p.pos); group.position.y += 1.45; }
    group.rotation.y += dt*tau*T.starSpin;
    group.children.forEach((star,i)=>{
      const a = tau*i/count;
      star.position.set(.61*Math.cos(a),.06*Math.sin(a*2+group.rotation.y),.61*Math.sin(a));
      star.scale.setScalar(.15);
      star.quaternion.copy(group.quaternion).invert().multiply(this.g.camera.quaternion);
    });
  }

  badge(r){
    const at = edgePoint(this.g.camera,r.pos,innerWidth,innerHeight,38);
    let el = this.badges.get(r);
    if (!at){ el?.classList.remove('on'); return; }
    /* never on top of the joystick (left) or the action buttons (right): slide up the edge instead */
    if ((at.x > innerWidth*.72 || at.x < innerWidth*.26) && at.y > innerHeight*.5) at.y = innerHeight*.5;
    else if (at.y > innerHeight*.8) at.y = innerHeight*.8;   /* and never on the hotbar */
    if (!el){
      el = document.createElement('div'); el.className = 'downBadge';
      el.innerHTML = `<img src="${art('badge')}" alt=""><b></b>`;
      this.root.append(el); this.badges.set(r,el);
    }
    el.lastChild.textContent = this.g.t('downHelp',{name:r.def?.[i18n.lang] || r.s.nm || this.g.t('downFriend')});
    el.classList.toggle('right',at.x>innerWidth/2);
    el.classList.add('on');
    el.style.transform = `translate(${at.x}px,${at.y}px)`;
  }

  pouches(){
    const rows = this.g.pouches.list;
    for (const [r,node] of this.bags) if (!rows.includes(r)){ node.removeFromParent(); this.bags.delete(r); }
    for (const r of rows) if (!this.bags.has(r)){
      const node = new THREE.Group(), bag = new THREE.Sprite(this.bagMaterial);
      bag.scale.setScalar(.93); bag.position.y = .46;
      const ring = new THREE.Mesh(this.rim,this.gold);
      ring.rotation.x = -Math.PI/2; ring.scale.setScalar(.53);
      node.add(bag,ring); node.position.set(r.x,r.y+.035,r.z);
      this.g.scene.add(node); this.bags.set(r,node);
    }
  }

  effect(node,duration,move,dispose){
    this.g.scene.add(node);
    this.effects.push({node,duration,move,dispose,t:0});
  }

  feedback(kind,pos){
    const g = this.g, sound = g.sound;
    if (kind === 'fall'){
      sound.play('place',{cue:'fall',rate:.8,vol:.42});
      sound.tone(880,880,.16,'sine',.07,.23);
      sound.tone(1175,1175,.2,'sine',.06,.43);
    } else if (kind === 'cancel') sound.play('pop',{cue:kind,vol:.25});
    else if (kind === 'self') sound.play('slash',{cue:kind,rate:.8,vol:.32});
    else if (kind === 'bed'){
      g.hud.say(g.t('downSaved'),2500);
      const mat = new THREE.MeshBasicMaterial({color:'#4bffe2',transparent:true,side:THREE.DoubleSide});
      const ring = new THREE.Mesh(this.rim,mat);
      ring.rotation.x = -Math.PI/2; ring.position.copy(pos); ring.position.y += .05;
      this.effect(ring,1.6,t=>{ring.scale.setScalar(.5+t); mat.opacity=1-t/1.6;},()=>mat.dispose());
    }
  }

  rescue(p,id){
    const g = this.g, T = TUNING.downed, helper = id === g.net.id ? g.player : g.net.remotes.get(id);
    p.reaction = {clip:'Sit_Floor_StandUp',left:p.model?.userData.kay?.clips.Sit_Floor_StandUp?.duration ?? 1};
    if (helper){
      helper.reaction = {clip:'Cheering',left:T.cheerSec};
      const heart = this.heart.clone();
      this.effect(heart,1.25,t=>{
        heart.position.copy(helper.body || helper.pos); heart.position.y += 1.9+t*.75;
        heart.quaternion.copy(g.camera.quaternion); heart.scale.setScalar(.24*Math.sin(t*Math.PI/1.25));
      });
    }
    if (p === g.player || helper === g.player){
      cue(g,'revive'); cue(g,'cheer'); g.hud.say(g.t('downThanks'),T.thanksSec*1000);
    }
    const origin = new THREE.Vector3().copy(p.body || p.pos);
    for (let i=0;i<T.confetti;i++){
      const piece = new THREE.Mesh(this.ribbon,this.colors[i%this.colors.length]);
      const a = tau*i/T.confetti, v = 2.6+Math.random()*1.6;
      this.effect(piece,1.1,t=>{
        piece.position.copy(origin); piece.position.x += Math.cos(a)*t*1.8;
        piece.position.z += Math.sin(a)*t*1.8; piece.position.y += 1.1+v*t-4*t*t;
        piece.rotation.set(t*6,a+t*8,t*4); piece.scale.setScalar(Math.min(1,(1.1-t)*5));
      });
    }
  }

  update(dt){
    const g = this.g, p = g.player;
    if (g.rules.balloon) return;
    this.controls();
    const active = new Set([p,...g.recovery.friends()]);
    for (const r of active){
      if (r.reaction && (r.reaction.left -= dt) <= 0) r.reaction = null;
      if (!r.down) continue;
      this.orbit(r,dt);
      if (r !== p) this.badge(r);
    }
    for (const [r,node] of this.stars) if (!active.has(r) || !r.down){
      node.removeFromParent(); this.stars.delete(r); this.badges.get(r)?.remove(); this.badges.delete(r);
    }
    const target = g.recovery.target();
    if (target){
      if (!this.helpRing.parent) g.scene.add(this.helpRing);
      this.helpRing.position.copy(target.pos); this.helpRing.position.y += .04;
    } else this.helpRing.removeFromParent();
    const down = g.net.remotes.get(p.helping?.to)?.down;
    const progress = down?.helper === g.net.id ? down.held/TUNING.downed.holdSec : 0;
    const beat = progress ? Math.min(2,Math.floor(progress*3)) : -1;
    if (beat >= 0 && beat !== this.beat) g.sound.tone(380+beat*120,450+beat*120,.12,'sine',.1);
    this.beat = beat;
    this.pouches();
    for (let i=this.effects.length-1;i>=0;i--){
      const fx = this.effects[i];
      if ((fx.t+=dt) < fx.duration) fx.move(fx.t);
      else { fx.node.removeFromParent(); fx.dispose?.(); this.effects.splice(i,1); }
    }
  }
}
