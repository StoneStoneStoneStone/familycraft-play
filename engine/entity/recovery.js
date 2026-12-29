// Local player owns the fall clock. Only the room owner saves world pouches.
import { store } from '../core/core.js';
import { TUNING } from '../data/tuning.js';
import { Inventory, ITEMS } from '../items/items.js';
import { BLOCK } from '../world/voxel.js';
import { SEA } from '../physics/body.js';
import { HOME_SAVE } from '../rooms/dungeon/rewards.js';
import { mineGains, takeFrom } from '../rooms/mine-bag.js';
import { MINE_KEY } from '../rooms/mine-save.js';
import { fall, stepDown, getUpSpot, nearestBank } from './downed.js';
import { Pouches } from './pouches.js';

const uid = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export class Recovery {
  constructor(g){
    this.g = g; this.epoch = this.seq = this.helpSeq = 0;
    this.setOwner();
  }

  setOwner(){
    const g = this.g;
    this.profile = g.profile?.id;
    const key = 'fc-owner-' + (this.profile || store.get('fc-profile', 'child'));
    g.ownerKey = store.get(key);
    if (!g.ownerKey) store.set(key, g.ownerKey = uid());
  }

  load(saved){
    const g = this.g, { room, player:P } = g;
    const home = room.persist ? saved : store.get(HOME_SAVE);
    const rows = room.persist ? saved?.pouches : room.id === 'mine' ? room.st.pouches : home?.roomPouches?.[room.id];
    g.pouches = new Pouches(ITEMS, rows);
    if (!g.rules.damage || g.rules.balloon) return;
    // A visit borrows the home bag. Once borrowed stock is spent, new finds
    // of the same kind must not be debited from home on a later fall.
    this.copied = new Map(mineGains([], home?.inv ?? g.inv.slots).map(s => [s.id,s.n]));
    g.bus.on('inv', () => {
      if (room.id === 'skull' || g.guest)
        for (const [id,n] of this.copied) this.copied.set(id, Math.min(n,g.inv.count(id)));
    });
    P.bed = saved?.bed ?? null;
    if (saved?.down || P.hp <= 0) this.begin('reload', saved?.down);
  }

  friends(){
    const { net, room } = this.g;
    return net.on ? [...net.remotes.values()].filter(r => r.s && (!r.s.rm || r.s.rm === room.id)) : [];
  }

  inRange(r){
    const b = this.g.player.body;
    return Math.hypot(b.x-r.s.x,b.z-r.s.z) <= TUNING.downed.helpRange;
  }

  target(){
    const {player:P, rules} = this.g;
    if (!this.g.net.on || P.down || rules.balloon || !rules.damage) return null;
    const distance = r => Math.hypot(P.body.x-r.s.x,P.body.z-r.s.z);
    return this.friends().filter(r => r.down && this.inRange(r) &&
      (!P.helping || (P.helping.to === r.id && P.helping.epoch === r.down.epoch)))
      .sort((a,b) => distance(a)-distance(b) || a.id.localeCompare(b.id))[0] ?? null;
  }

  press(){
    const { player:P, net, room } = this.g, r = this.target();
    if (!r) return false;
    if (!P.helping){
      P.stand();
      P.helping = this.intent = { room:room.id, to:r.id, epoch:r.down.epoch, on:true, seq:++this.helpSeq };
      // The last periodic pose may still be outside the circle.
      net.send({ k:'help', ...this.intent, x:P.body.x, z:P.body.z });
    }
    return true;
  }

  release(success=false){
    const { player:P, net } = this.g;
    if (!P.helping) return false;
    this.intent = { ...P.helping, on:false, seq:++this.helpSeq };
    P.helping = null;
    net.send({ k:'help', ...this.intent });
    if (!success) this.g.downedUI?.feedback('cancel');
    return true;
  }

  frame(){
    const { player:P, room, net } = this.g, s = P.down;
    return { room:room.id, id:net.id, epoch:this.epoch, seq:s ? ++this.seq : this.seq,
      phase:s?.phase ?? 'up', elapsed:s?.elapsed ?? 0, left:s?.left ?? 0,
      helper:s ? s.helper : this.winner, held:s?.held ?? 0, ...this.pos };
  }

  state(){
    if (this.g.rules.balloon) return;
    return { rm:this.g.room.id, down:this.epoch ? this.frame() : undefined, help:this.intent };
  }

  snapshot(){
    const g = this.g;
    if (g.rules.balloon) return;
    const downs = this.friends().filter(r => r.down).map(r => ({...r.down,nm:r.s.nm,av:r.s.av}));
    if (g.player.down) downs.push({...this.frame(),nm:g.net.name(),av:g.player.avatar?.id});
    return { downs, pouches:g.pouches.save() };
  }

  arrive(m){
    const g = this.g;
    if (g.rules.balloon) return;
    g.pouches = new Pouches(ITEMS);
    for (const row of Array.isArray(m.pouches) ? m.pouches : []) g.pouches.applyChange({...row,k:'pouchPut'});
    for (const row of Array.isArray(m.downs) ? m.downs : []){
      if (!row?.id || row.id === g.net.id || ![row.x,row.y,row.z].every(Number.isFinite)) continue;
      const r = g.net.peer(row.id);
      if (!r.s) r.set({x:row.x,y:row.y,z:row.z,rm:m.room,fa:0,sp:0,g:true,vy:0,h:'hand',av:row.av,nm:row.nm});
      this.receive({...row,k:'down',f:r.id});
    }
  }

  receive(m){
    const g = this.g, r = g.net.remotes.get(m.f);
    if (g.rules.balloon || m.room !== g.room.id || m.f === g.net.id) return;
    if (m.k === 'pouchPut' || m.k === 'pouchTake'){
      if (g.pouches.applyChange(m) && g.net.host) this.savePouches();
      return;
    }
    if (!g.rules.damage || !r?.s || r.s.rm !== m.room || !Number.isSafeInteger(m.seq) || !Number.isSafeInteger(m.epoch)) return;
    if (m.k === 'help'){
      if (m.seq <= (r.helpSeq ?? 0)) return;
      r.helpSeq = m.seq;
      const target = m.to === g.net.id ? g.player : g.net.remotes.get(m.to);
      const epoch = target === g.player ? this.epoch : target?.down?.epoch;
      r.helping = m.on === true && !r.down && target?.down && m.epoch === epoch ? m : null;
      if (r.helping && Number.isFinite(m.x) && Number.isFinite(m.z)) Object.assign(r.s,{x:m.x,z:m.z});
      if (g.player.down) this.update(0);
      return;
    }
    if (m.id !== r.id || m.epoch < (r.epoch ?? 0) || m.seq <= (r.downSeq ?? 0) ||
        !['up','daze','wait','grace'].includes(m.phase) ||
        ![m.elapsed,m.left,m.held].every(n => Number.isFinite(n) && n >= 0) ||
        ![m.x,m.y,m.z].every(Number.isFinite)) return;
    r.epoch = m.epoch; r.downSeq = m.seq;
    const wasDown = r.down;
    r.down = m.phase === 'up' ? null : m;
    if (r.down){
      r.reaction = null;
      r.helping = null;
      Object.assign(r.s,{x:m.x,y:m.y,z:m.z});
    } else if (wasDown){
      if (g.player.helping?.to === r.id) this.release(true);
      if (m.helper) g.downedUI?.rescue(r,m.helper);
    }
  }

  left(id){
    if (!id || this.g.player.helping?.to === id) this.release();
    if (this.g.player.down) this.update(0);
  }

  begin(cause, resume){
    const g = this.g, { player:P, room, world:W } = g, b = P.body;
    if (P.down || !g.rules.damage || g.rules.balloon) return;
    this.release(); P.reaction = null; this.epoch++; this.winner = null;
    P.stand(); room.fishing?.reelIn(true);
    P.action?.liftMesh?.removeFromParent();
    P.chg = P.action = P.target = P.tapped = null;
    P.mining = P.running = P.wading = P.cursor.visible = false;
    P.stopDig(); P.guide.hide(); P.pickFollow(); P.liftFollow(); P.pulled = [];
    P.swing = P.speed = P.wetT = P.restT = P.hp = P.safe = P.shieldT = 0;
    b.vx = b.vy = b.vz = b.kx = b.kz = 0;
    g.pulls.leave(); g.hud.bag(false); g.hud.craft(false); g.hud.bar.inert = true;
    g.input.resetHeld(); g.hud.hearts(0, P.maxHp);
    P.down = fall(this.friends(), TUNING.downed);
    this.cause = resume?.cause ?? cause;
    if (resume){
      Object.assign(b, resume.pos);
      Object.assign(P.down, { elapsed:resume.elapsed, left:resume.left, hadCompany:resume.hadCompany });
      P.down = stepDown(P.down, 0, { friends:this.friends(), helpers:[] }, TUNING.downed);
    }
    const [cx,,cz] = W.cellOf(b.x, 0, b.z);
    const wet = (x,z,y) => (room.isWater?.(x,z) ?? true) && y < (room.waterHeight?.(x,z) ?? SEA) + .1;
    let stranded = false;
    if (!resume && (cause === 'water' || wet(cx,cz,b.y))){
      const bank = nearestBank(cx, cz, (x,z) => {
        if (x < 0 || z < 0 || x >= W.N || z >= W.N) return false;
        const y = W.top(x,z);
        return y > 0 && W.get(x,y-1,z) !== BLOCK.lava && !(room.isWater?.(x,z) ?? wet(x,z,y))
          && !b.hits(W,W.wx(x),y+.01,W.wx(z));
      }, TUNING.downed);
      if (bank) P.spawn(W.wx(bank[0]),W.wx(bank[1]));
      else stranded = true;
    }
    b.peak = b.y;
    this.pos = { x:b.x, y:b.y, z:b.z };
    P.down.epoch = this.epoch;
    g.net.send({k:'down',...this.frame()});
    if (!resume) g.downedUI?.feedback('fall');
    if (stranded) this.finish('self');
    else if (!resume) g.save();
  }

  chooseSelf(){ this.update(0, true); }
  update(dt, getUp = false){
    if (this.profile !== this.g.profile?.id) this.setOwner();
    const P = this.g.player;
    if (!P.down){
      if (P.helping && !this.target()) this.release();
      return this.collect();
    }
    const friends = this.friends(), helpers = [];
    for (const r of friends){
      if (r.helping?.to !== this.g.net.id || r.helping.epoch !== this.epoch) continue;
      if (r.down || !this.inRange(r)) r.helping = null;
      else helpers.push(r);
    }
    const prev = P.down;
    const s = P.down = stepDown(prev, dt, { friends, helpers:helpers.map(r=>r.id), getUp }, TUNING.downed);
    s.epoch = this.epoch;
    if (s.phase === 'self' || s.phase === 'revived') this.finish(s.phase, s.helper);
    else if (s.phase !== prev.phase || s.helper !== prev.helper) this.g.net.send({k:'down',...this.frame()});
  }

  finish(how, helperId){
    const g = this.g, { player:P, room } = g;
    if (!P.down) return;
    P.down = null; g.hud.bar.inert = false;
    if (how === 'self'){
      const copied = new Map(this.copied);
      const row = g.pouches.put(uid(), g.ownerKey, this.pos, g.inv);
      if (row){
        this.reconcile(copied, row.items);
        g.net.send({k:'pouchPut',room:room.id,...row});
      }
      P.spawn(...getUpSpot(room.id === 'mine' ? { id:'mine', spawn:room.entrance } : room, P));
      P.hp = P.maxHp; P.safe = P.shieldT = TUNING.night.respawnShield;
      g.track('respawn', { cause:this.cause });
    } else {
      P.hp = Math.min(P.maxHp, TUNING.downed.reviveHp);
      P.safe = P.shieldT = TUNING.downed.reviveShield;
    }
    this.winner = how === 'revived' ? helperId : null;
    if (this.winner) g.downedUI?.rescue(P,this.winner);
    else g.downedUI?.feedback('self');
    this.seq++;
    g.net.send({k:'down',...this.frame()});
    g.hud.hearts(P.hp, P.maxHp); this.savePouches();
  }

  collect(){
    const g = this.g, { player:P, inv, pouches } = g, b = P.body;
    if (P.down || (g.guest && !g.net.shared)) return;
    for (let i = pouches.list.length - 1; i >= 0; i--){
      const r = pouches.list[i];
      if (r.owner !== g.ownerKey || Math.hypot(b.x-r.x,b.z-r.z) >= .55 || Math.abs(b.y-r.y) >= 1.9) continue;
      const before = inv.save();
      if (pouches.take(r.uid, g.ownerKey, inv)){
        g.net.send({k:'pouchTake',room:g.room.id,uid:r.uid,items:r.items});
        this.reconcile(null, mineGains(before, inv.slots)); this.savePouches();
      }
    }
  }

  reconcile(copied, items){
    const g = this.g;
    if (!g.guest && g.room.id !== 'skull') return;
    const home = store.get(HOME_SAVE) || {};
    if (!home.inv && g.room.persist) home.inv = new Inventory(g.bus, g.room.start).save();
    if (copied){
      for (const {id,n} of mineGains([], items)){
        const debit = Math.min(n, copied.get(id) || 0);
        const pending = Math.min(debit, this.overflow?.[id] || 0);
        if (pending){
          this.overflow[id] -= pending;
          home.dungeonLoot[id] -= pending;
        }
        takeFrom(home.inv, [{id, n:debit-pending}]);
      }
    } else if (g.room.id !== 'mine'){ // Mine.stage already credits gains
      const bag = new Inventory(g.bus, home.inv);
      for (const {id,n} of items){
        const left = home.inv ? n - bag.add(id,n,true) : n;
        this.copied.set(id, (this.copied.get(id) || 0) + n);
        if (left){ // the local bag can be fuller than the visiting one
          this.overflow ??= {}; this.overflow[id] = (this.overflow[id] || 0) + left;
          home.dungeonLoot ??= {}; home.dungeonLoot[id] = (home.dungeonLoot[id] || 0) + left;
        }
      }
      if (home.inv) home.inv = bag.save();
    }
    store.set(HOME_SAVE,home);
  }

  savePouches(){
    const g = this.g, { room } = g;
    if (room.persist) return g.save();
    if (room.id === 'mine'){
      room.stage(g);
      if (!g.guest){ room.st.pouches = g.pouches.save(); store.set(MINE_KEY,room.st); }
    } else if (!g.guest){
      const home = store.get(HOME_SAVE) || {};
      home.roomPouches ??= {}; home.roomPouches[room.id] = g.pouches.save();
      store.set(HOME_SAVE,home);
    }
  }
}
