// The mine lift (owner D5B 2026-12-10, look picked from design/mine/img/lift-b.jpg): a cage at a landing beside the central shaft on F1 and on F2,
// and a control panel on F1. A battery in the panel (battery_small: 1 iron + 1 copper, owner 2026-12-17) powers the lift until 00:00 Bangkok; standing in a
// cage then rides to the other landing. Simple built shapes show until the sculpts (models/prop-lift-cage.glb, prop-lift-panel.glb) load.
import * as THREE from 'three';
import { clay } from '../fx/materials.js';
import { store } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { i18n } from '../core/i18n.js';
import { takeFrom } from './mine-bag.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { propInto } from '../world/props.js';
import { bangkokDate } from './mine-layout.js';
import { powered, powerUp } from './mine-save.js';
import { iconOf } from '../ui/hud.js';

i18n.add({
  th: { battery_small: 'แบตเตอรี่', lift_need: 'ลิฟต์ต้องใช้แบตเตอรี่ (เหล็ก 1 + ทองแดง 1)', lift_put: 'ใส่แบตเตอรี่', lift_on: 'ลิฟต์ติดแล้ว ใช้ได้ทั้งวัน', lift_off: 'ใส่แบตเตอรี่ที่แผงข้างลิฟต์ชั้น 1 ก่อน', lift_host: 'ให้เจ้าของเกาะใส่แบตเตอรี่ที่แผงก่อน ลิฟต์จะติดให้ทุกคน' },
  en: { battery_small: 'Battery', lift_need: 'The lift needs a battery (1 iron + 1 copper)', lift_put: 'Put in the battery', lift_on: 'The lift is on for today', lift_off: 'Put a battery in the panel by the floor 1 lift first', lift_host: 'The host puts a battery in the panel, then the lift works for everyone' }
});
const C = { iron: '#5B5550', ironD: '#3E3934', sun: '#FFC94D', stripe: '#2E2A26', panel: '#8A8580', lampOff: '#6B5A3A' };

export class MineLift {
  // L: the mine layout (L.lift), st/save: the family's mine save, at([x, z], y): cell -> world position, group: the room's scene group
  constructor(game, L, st, save, at, group, guest = false){
    this.g = game; this.st = st; this.guest = guest;   /* guest: rides on the host's power (st.power from the host), never puts a battery in (owner pick 2026-12-20) */ this.save = save; this.ride = null; this.hold = 0; this.say = 0;
    /* the battery goes in on a tap of this button, like the islanders' Fit button (owner picked the worded button, 2026-12-20: standing by the panel used to take the battery by itself, the same one Zoomy Fox and the robots ask for) */
    this.btn = document.createElement('button'); this.btn.className = 'npc-talk fit'; this.btn.hidden = true; this.btn.onclick = () => this.putBattery(); document.body.appendChild(this.btn);
    const { f1, f2 } = L.lift, mid = ([x, z], y) => at([x, z], y).add(new THREE.Vector3(.5, 0, .5));   /* a cage stands on 2 x 2 cells */
    this.cages = [{ p: mid(f1.cage, f1.y) }, { p: mid(f2.cage, f2.y) }];
    for (const c of this.cages){ c.g = new THREE.Group(); c.g.position.copy(c.p); group.add(c.g); const stand = this.cageLook(); c.g.add(stand); propInto(c.g, 'prop-lift-cage', { axis: 'x', size: 1.7, stand }); }
    this.panelP = at(f1.panel, f1.y); const pg = new THREE.Group(); pg.position.copy(this.panelP); pg.rotation.y = Math.PI / 2; group.add(pg);   /* faces the cage (+x) */
    const ps = this.panelLook(); pg.add(ps); propInto(pg, 'prop-lift-panel', { axis: 'y', size: 1.5, stand: ps }).then(m => { this.panelModel = m; this.light(); });   /* glows only when powered (playtest: the painted dome looked lit when off) */
    /* each landing has a lantern hanging by the cage, so the family can see the cage before the lift has power (owner QC 2026-12-17: too dark) */
    /* F1's landing opens toward -x of its cage, F2's toward +x: the lantern hangs over the open floor (playtest: F2's was in the rock, too dim) */
    this.cages.forEach((c, i) => { const sx = i ? 1 : -1, h = new THREE.Group(); h.position.set(c.p.x + sx * 1.4, c.p.y + 2.1, c.p.z - 1.1); group.add(h); propInto(h, 'light-lantern', { axis: 'y', size: .5, glow: .9 });
      const l = new THREE.PointLight('#FFB35C', 1.8, 7, 1.6); l.position.set(c.p.x + sx * 1.2, c.p.y + 2, c.p.z); group.add(l); });
    this.lampLight = new THREE.PointLight(C.sun, 0, 5, 1.6); this.lampLight.position.set(this.panelP.x, this.panelP.y + 1.6, this.panelP.z); group.add(this.lampLight);
    this.fade = document.createElement('div'); Object.assign(this.fade.style, { position: 'fixed', inset: 0, background: '#120D0A', opacity: 0, pointerEvents: 'none', transition: 'opacity .35s', zIndex: 40 }); document.body.appendChild(this.fade);
    this.light();
  }
  get on(){ return powered(this.st, bangkokDate()); }
  cageLook(){ const g = new THREE.Group(), iron = clay(C.iron, { roughness: .55 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){ const p = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.4, .12), iron); p.position.set(x * .9, 1.2, z * .9); g.add(p); }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.9, .08, 1.9), clay(C.ironD)); floor.position.y = .04; g.add(floor);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.95, .14, 1.95), iron); top.position.y = 2.4; g.add(top);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 3, 6), clay(C.ironD)); rope.position.y = 3.9; g.add(rope);
    for (const z of [-1, 1]){ const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8, .3, .06), clay(C.sun)); bar.position.set(0, .55, z * .9); g.add(bar); }
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g; }
  panelLook(){ const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.9, .9, .6), clay(C.panel, { roughness: .8 })); body.position.y = .45; g.add(body);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(.36, .26, .1), clay(C.stripe)); slot.position.set(-.18, .55, .3); g.add(slot);
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: C.lampOff, emissive: C.sun, emissiveIntensity: 0, roughness: .4 }));
    this.lamp.position.y = .92; g.add(this.lamp); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
  light(){ const on = this.on; this.lamp.material.color.set(on ? C.sun : C.lampOff); this.lamp.material.emissiveIntensity = on ? 1.4 : 0; this.lampLight.intensity = on ? 2.2 : 0;
    this.panelModel?.traverse(o => { if (!o.isMesh) return; const M = o.material; M.emissiveMap = M.map; M.emissive.set('#FFB050'); M.emissiveIntensity = on ? .45 : 0; M.needsUpdate = true; }); }
  // the battery is used up: take one off the bag here and off the home bag too (the mine only ever adds gains to the home)
  useBattery(startBag){ const g = this.g; g.inv.remove('battery_small', 1); g.bus.emit('inv', { gained: -1, slot: -1 });
    const save = store.get(HOME_SAVE), one = [{ id: 'battery_small', n: 1 }];   /* an emptied slot becomes null, never a 0-count stack */
    if (save && !g.net.guest){ takeFrom(save.inv, one); store.set(HOME_SAVE, save); } takeFrom(startBag, one); }
  toast(key, ms = 3200){ if (this.say > 0) return; this.say = 6; this.g.hud.say(this.g.t(key), ms); }
  update(dt, startBag){
    const g = this.g, P = g.player.body; this.say -= dt;
    if (this.ride){ this.btn.hidden = true; const r = this.ride; r.t += dt; const T = Math.max(.6, TUNING.mine.liftSec || 2.2);
      if (!r.moved && r.t >= T / 2){ r.moved = true; g.player.spawn(r.to.p.x, r.to.p.z); g.sound.play?.('step'); }
      /* knocked out on the way down: respawn moved the player off the cage, so the ride is off (review 2026-12-17) */
      if (!r.moved && Math.hypot(P.x - r.from.p.x, P.z - r.from.p.z) > 1.5){ r.from.g.position.y = r.from.p.y; this.fade.style.opacity = 0; this.ride = null; this.hold = -1; return; }
      if (!r.moved){ P.x = r.from.p.x; P.z = r.from.p.z; P.vy = 0; r.from.g.position.y = r.from.p.y - Math.min(1, r.t / (T / 2)) * .5; }
      else r.to.g.position.y = r.to.p.y - (1 - Math.min(1, (r.t - T / 2) / (T / 2))) * .5;
      if (r.t >= T * .5 - .35 && !r.moved) this.fade.style.opacity = 1; else if (r.moved) this.fade.style.opacity = 0;
      if (r.t >= T){ r.from.g.position.y = r.from.p.y; r.to.g.position.y = r.to.p.y; this.ride = null; this.hold = -1; }
      return; }
    /* the panel: stand at it with a battery and the Put in button comes up */
    let atPanel = false;
    if (Math.abs(P.y - this.panelP.y) < 1 && Math.hypot(P.x - this.panelP.x, P.z - this.panelP.z) < 1.4 && !this.on){
      this.startBag = startBag; atPanel = !this.guest && g.inv.count('battery_small') > 0 && !g.talking && !document.querySelector('#set.on, #bagP.on, #craftP.on');   /* never over an open panel (the button sits above them) */
      if (this.guest) this.toast('lift_host'); else if (!atPanel && !g.inv.count('battery_small')) this.toast('lift_need'); }
    const key = atPanel ? i18n.lang : ''; if (this.btn.hidden === atPanel || key !== this.btnKey){ this.btnKey = key; this.btn.hidden = !atPanel; if (atPanel) this.btn.innerHTML = `<i class="it">${iconOf('battery_small')}</i><span>${g.t('lift_put')}</span>`; }
    /* a cage: stand in it a moment and it rides to the other landing */
    const i = this.cages.findIndex(c => Math.abs(P.y - c.p.y) < .6 && Math.abs(P.x - c.p.x) < .85 && Math.abs(P.z - c.p.z) < .85);
    if (i < 0){ this.hold = 0; return; } if (this.hold < 0) return;   /* just arrived: step out first */
    if (!this.on){ this.toast(this.guest ? 'lift_host' : 'lift_off'); return; }
    if ((this.hold += dt) > .6){ this.hold = 0; this.ride = { from: this.cages[i], to: this.cages[1 - i], t: 0, moved: false }; g.sound.play?.('click'); g.cam.shake = .12; }
  }
  putBattery(){ const g = this.g; const P = g.player.body; if (this.guest || this.on || this.btn.hidden || !g.inv.count('battery_small') || Math.hypot(P.x - this.panelP.x, P.z - this.panelP.z) >= 1.4 || document.querySelector('#set.on, #bagP.on, #craftP.on')) return; this.btn.hidden = true; this.useBattery(this.startBag); powerUp(this.st, bangkokDate()); this.save(); this.light(); g.sound.play?.('star'); this.say = 0; this.toast('lift_on', 3500);
    if (g.net?.on && g.net.host) g.net.send({ k: 'mine', ev: 'power', d: this.st.power }); }   /* the friends' lifts light up too */
  // a guest: the host's lift power (from the snapshot, then live)
  hostPower(d){ if (!this.guest || typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return; const was = this.on; this.st.power = d; this.light(); if (!was && this.on) this.toast('lift_on', 3500); }
  dispose(){ this.fade.remove(); this.btn.remove(); }
}
