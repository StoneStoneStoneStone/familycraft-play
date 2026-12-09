// Kradok (กระดก, fishing design 2026-12-10): the bamboo-basket fisher cat of the home island.
// Kradok: his basket stall stands on one of the 5 fishing stops (LAYOUT.catPads, pad = island day % 5); at each dawn he carries it to the next.
//   Beside it he walks a short loop of 8 dry cells, resting 3 s at each, and never steps on water, the pier berth or the trade boat.
// KradokShop: his talk cards (the first talk gives one free wood rod, once per player) and his panel: Bait (buy) and Sell fish.
//   The panel counts as an open panel for fishing (fishing.js panelOpen), so a line in the water reels in for free.
//   Trading is for a player on their own island: a guest's bag is never saved, so for guests the buttons are off (with a TH/EN line) and there is no free rod.
import { TUNING } from '../data/tuning.js';
import { ITEMS } from '../items/items.js';
import { i18n } from '../core/i18n.js';
import { FISH, BAIT } from './fishing-rules.js';
import { LAYOUT, isWater } from './island-layout.js';
import { kradokModel, basketStall } from './fishing-look.js';

const WORDS = {
  th: { kr_title: 'ร้านกระดก', kr_bait: 'ซื้อเหยื่อ', kr_sell: 'ขายปลา', kr_x: 'ปิด', kr_buy: 'ซื้อ', kr_have: 'มี {n}', kr_hard: 'ปลาตัวยาก', kr_each: 'ตัวละ', kr_one: 'ขาย 1', kr_all: 'ขายหมด',
    kr_total: 'ปลาทั้งหมดขายได้', kr_none: 'ยังไม่มีปลาในกระเป๋า ไปตกปลากันก่อนนะ', kr_baitHint: 'เหยื่อดี ปลาตัวยากมากินบ่อยขึ้น', kr_short: 'เหรียญยังไม่พอ ขาดอีก {n} เหรียญ', kr_full: 'กระเป๋าเต็ม เก็บของให้ว่างสักช่องก่อนนะ',
    kr_got: 'ได้ {x} แล้ว!', kr_n: '{n} ตัว', kr_guest: 'ซื้อขายได้ที่เกาะของตัวเองนะ', kr_sold: 'ขายแล้ว ได้ {n} เหรียญ', bait_worm: 'ไส้เดือน', bait_shrimp: 'กุ้งฝอย', bait_glow: 'เหยื่อเรืองแสง',
    kr_hi: 'สวัสดี ฉันกระดก แมวตกปลาประจำเกาะ ทุกเช้าฉันหาบร้านไปจุดตกปลาจุดใหม่', kr_rod: 'นี่ คันเบ็ดไม้ ให้ฟรีหนึ่งคัน! ถือไว้ในมือ ไปยืนที่เสาตกปลา แล้วกดปุ่มเพื่อเหวี่ยงสาย', kr_rodNote: '+1 คันเบ็ดไม้',
    kr_rodFull: 'ฉันมีคันเบ็ดไม้ให้ฟรี แต่กระเป๋าเต็มแล้ว เก็บของให้ว่างสักช่อง แล้วกลับมาหาฉันนะ', kr_back: 'อ้าว มาอีกแล้ว วันนี้ปลากินเหยื่อดีนะ', kr_shopLine: 'เหยื่อดีช่วยให้ได้ปลาตัวยาก ส่วนปลาที่จับได้ เอามาขายให้ฉันได้เลย' },
  en: { kr_title: "Kradok's stall", kr_bait: 'Buy bait', kr_sell: 'Sell fish', kr_x: 'Close', kr_buy: 'Buy', kr_have: 'Have {n}', kr_hard: 'Harder fish', kr_each: 'each', kr_one: 'Sell 1', kr_all: 'Sell all',
    kr_total: 'All your fish sell for', kr_none: 'No fish in your bag yet. Go fishing first', kr_baitHint: 'Better bait brings the harder fish more often', kr_short: 'Not enough coins yet: {n} more', kr_full: 'Bag full. Free up a slot first',
    kr_got: 'Got {x}!', kr_n: '{n} caught', kr_guest: 'Trade on your own island', kr_sold: 'Sold for {n} coins', bait_worm: 'Worm', bait_shrimp: 'Shrimp', bait_glow: 'Glow bait',
    kr_hi: "Hi, I'm Kradok, the island's fishing cat. Every morning I carry my stall to a new fishing spot.", kr_rod: 'Here, a wood rod, free! Hold it, stand at a fishing post and press the button to cast.', kr_rodNote: '+1 wood rod',
    kr_rodFull: 'I have a free wood rod for you, but your bag is full. Free up a slot and come back.', kr_back: 'Back again? The fish are biting today.', kr_shopLine: 'Good bait helps you catch the harder fish. Bring me what you catch and I will buy it.' },
};
// KRADOK: his islander def, added to NPCS by home.js (registerNpc). He carries his basket stall to the next fishing stop at each dawn,
// gives each player one wood rod (once), sells bait and buys fish (below). His talk is cards from KradokShop.script().
// ready:true since Task 10: models/npc-kradok.glb (local Hunyuan3D-2mv from design/fishing/kradok3d views -> paint3d -> rig3, like Uncle Beaver); set ready:false to fall back to the low-poly stand-in (standIn) without fetching a file. bustOne: one bust picture for every face.
// No bust art yet: bust stays null (no request, the card shows no picture) until it is set to 'img/npc/kradok/bust.webp'; a picture that fails to load is hidden, never shown broken.
export const KRADOK = {
  id: 'kradok', file: 'models/npc-kradok.glb', ready: true, standIn: kradokModel, size: 1.45, th: 'กระดก', en: 'Kradok', bust: null, bustOne: true, voice: 'music/voice/kradok/',
  prop: 'basketStall', propR: .85, subjects: [], levels: [],
  lines: { th: () => [['smug', null, 'สวัสดี ฉันกระดก แมวตกปลา']], en: () => [['smug', null, "Hi, I'm Kradok the fishing cat."]] },
  words: { th: { talk: 'คุยกับ', next: 'ต่อไป', later: 'ไว้ก่อน', close: 'ปิด', closer: 'เดินเข้าไปใกล้กระดกอีกนิดนะ', shop: 'ร้าน / Shop' },
           en: { talk: 'Talk to', next: 'Next', later: 'Not now', close: 'Close', closer: 'Walk a little closer to Kradok', shop: 'Shop / ร้าน' } }
};
export const KRADOK_PROPS = { basketStall };
const KINDS = ['worm', 'shrimp', 'glow'];
const COIN = '<svg class="kCoin" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17" r="12" fill="#E5A92E"/><circle cx="16" cy="15.5" r="12" fill="#FFC94D" stroke="#3A1F08" stroke-width="2"/><circle cx="16" cy="15.5" r="8" fill="none" stroke="#F5A623" stroke-width="2"/><path d="M16 10.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#FFF3C4"/></svg>';
/* the "harder fish" meter: 5 bars, filled = round(chance x 5) (none .10 = 1, worm .30 = 2, shrimp .55 = 3, glow .80 = 4) */
const meter = chance => { const on = Math.max(0, Math.min(5, Math.round(chance * 5 + 1e-9))); let s = '<svg class="kMeter" viewBox="0 0 74 14" aria-hidden="true">';
  for (let i = 0; i < 5; i++) s += `<rect class="${i < on ? 'on' : 'off'}" x="${1 + i * 14.6}" y="${13 - 6 - i * 1.5}" width="12" height="${6 + i * 1.5}" rx="2" fill="${i < on ? '#FFC94D' : '#F5E6D3'}" stroke="#3A1F08" stroke-width="1.5"/>`; return s + '</svg>'; };
const cap = s => s[0].toUpperCase() + s.slice(1);

export class Kradok {
  constructor(game, npc, room){ this.g = game; this.npc = npc; this.room = room; this.pauseSec = 3; this.speed = 1.1; this.hold = 0; this.pad = -1; this.wait = 0;
    npc.prop.name = 'basket stall'; this.place(game.day.d % LAYOUT.catPads.length); }
  /* a cell he may stand on: dry land at the pad's height, not the pier, berth, trade boat or boardwalk, never the stall's own cell */
  ok(x, z, top){ const W = this.g.world; return W.inside(x, 1, z) && !isWater(x, z) && !this.room.fishBlocked(x, z) && Math.abs(W.top(x, z) - top) <= 1.01 && !(this.stall && x === this.stall[0] && z === this.stall[1]); }
  /* the shortest walk from a to b in side-by-side steps over good cells (a step never cuts a corner), within 5 cells of the pad; null if there is none */
  walk(a, b, top){ const [cx, cz] = LAYOUT.catPads[this.pad], key = c => c[0] + ',' + c[1], from = new Map([[key(a), null]]), q = [a];
    while (q.length){ const c = q.shift(); if (c[0] === b[0] && c[1] === b[1]){ const out = []; for (let k = key(c); k; k = from.get(k)) out.unshift(k.split(',').map(Number)); return out.slice(1); }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const n = [c[0] + dx, c[1] + dz]; if (from.has(key(n)) || Math.max(Math.abs(n[0] - cx), Math.abs(n[1] - cz)) > 5 || !this.ok(n[0], n[1], top)) continue; from.set(key(n), key(c)); q.push(n); } }
    return null; }
  /* stall on the pad cell farthest from the spot's cast water, facing the pad's middle; the 8 stops sit round the pad, ordered round it, joined by dry walks */
  place(i){
    const W = this.g.world, n = this.npc, [cx, cz] = LAYOUT.catPads[i], spot = (this.room.fishSpots || []).find(s => s.i === i), cast = spot ? spot.cast : [cx, cz + 3], top = W.top(cx, cz);
    this.pad = i; this.day = this.g.day.d; this.stall = null;
    let best = null; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++){ const x = cx + dx, z = cz + dz, d = Math.hypot(x - cast[0], z - cast[1]); if ((dx || dz) && this.ok(x, z, top) && (!best || d > best.d)) best = { x, z, d }; }
    this.stall = best ? [best.x, best.z] : [cx, cz - 1];
    const k = n.prop; k.position.set(W.wx(this.stall[0]), Math.max(W.top(...this.stall), 1), W.wx(this.stall[1])); k.rotation.y = Math.atan2(cx - this.stall[0], cz - this.stall[1]);
    const ang = ([x, z]) => Math.atan2(z - cz, x - cx), ring = r => { const out = []; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && this.ok(cx + dx, cz + dz, top)) out.push([cx + dx, cz + dz]); return out; };
    let cells = ring(2); for (let r = 3; cells.length < 8 && r <= 4; r++) cells = cells.concat(ring(r)); if (cells.length < 8) cells = cells.concat(ring(1));
    const start = cells.find(c => this.walk(c, [cx, cz], top) || (c[0] === cx && c[1] === cz)) || null; cells = start ? cells.filter(c => c === start || this.walk(start, c, top)).sort((a, b) => ang(a) - ang(b)) : [];   /* only stops he can walk between */
    this.loop = cells.length > 8 ? Array.from({ length: 8 }, (_, j) => cells[Math.floor(j * cells.length / 8)]) : cells;
    /* the route: every step of every walk (stop to stop, wrapping round); the stops are where he rests */
    this.route = []; this.loop.forEach((c, j) => { const prev = this.loop[(j + this.loop.length - 1) % this.loop.length], w = this.loop.length > 1 ? this.walk(prev, c, top) || [c] : [c]; w.forEach((s, m) => this.route.push({ at: s, stop: m === w.length - 1 })); });
    if (!this.route.length) this.route.push({ at: [cx, cz], stop: true });   /* nowhere to walk: he stands on the pad */
    this.k = this.route.findIndex(r => r.stop); this.wait = this.pauseSec; this.moveTo(this.route[this.k].at); n.walking = false;
    n.home = Math.atan2(k.position.x - n.p.x, k.position.z - n.p.z);
  }
  moveTo([x, z]){ const W = this.g.world, n = this.npc; n.p.set(W.wx(x), Math.max(W.top(x, z), 1), W.wx(z)); n.m.position.copy(n.p); }
  update(dt){
    const g = this.g, n = this.npc, W = g.world;
    if (g.day.d !== this.day){ if (this.onMove) this.onMove(); this.place(g.day.d % LAYOUT.catPads.length); }   /* a new island day (dawn; a guest takes it only from the host): close his shop, carry the stall to the next stop */
    if (this.hold > 0){ this.hold -= dt; return; }
    const P = g.player.body, near = Math.hypot(P.x - n.p.x, P.z - n.p.z) < TUNING.npc.talkRange + 1.5;
    if (g.npcs.talking === n || near){ n.walking = false; return; }   /* he stops for a customer */
    if (this.wait > 0){ this.wait -= dt; n.walking = false; return; }
    const r = this.route[(this.k + 1) % this.route.length], tx = W.wx(r.at[0]), tz = W.wx(r.at[1]), dx = tx - n.p.x, dz = tz - n.p.z, d = Math.hypot(dx, dz), step = this.speed * dt;
    n.walking = d > 1e-6; n.speed = this.speed; if (n.walking) n.home = Math.atan2(dx, dz);
    if (d <= step){ this.k = (this.k + 1) % this.route.length; n.p.x = tx; n.p.z = tz; if (r.stop) this.wait = this.pauseSec; }
    else { n.p.x += dx / d * step; n.p.z += dz / d * step; }
    n.p.y = Math.max(W.top(Math.round(n.p.x + W.H0), Math.round(n.p.z + W.H0)), 1); n.m.position.copy(n.p);
  }
}

export class KradokShop {
  constructor(game, npc, fishing, saved){
    this.g = game; this.npc = npc; this.F = fishing; this.cur = 'bait'; i18n.add(WORDS);
    /* one source of truth for the free rod: Fishing.freeRod, saved in the room's optional `fishing` key (`saved` is that same key, kept for the interface) */
    const el = this.el = document.createElement('div'); el.id = 'kradokP';
    el.innerHTML = '<div class="kCard"><div class="kHead"><h2></h2><span class="kPurse"></span><button class="kX" type="button"></button></div><div class="kTabs"><button type="button" data-t="bait"></button><button type="button" data-t="sell"></button></div><div class="kList"></div><div class="kFoot"><span class="kMsg"></span><span class="kTotal"></span></div></div>';
    document.body.append(el); this.list = el.querySelector('.kList');
    el.querySelector('.kX').onclick = () => this.close(); el.addEventListener('pointerdown', e => { if (e.target === el) this.close(); });
    el.querySelectorAll('.kTabs button').forEach(b => b.onclick = () => { this.g.sound.play('pop'); this.tab(b.dataset.t); });
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.isOpen) this.close(); });
    game.bus.on('coins', () => this.isOpen && this.purse()); game.bus.on('inv', () => this.isOpen && !this.busy && this.draw());
    i18n.onChange(() => this.isOpen && this.draw());
  }
  t(k, v){ return this.g.t(k, v); }
  get isOpen(){ return this.el.classList.contains('on'); }
  /* a guest's bag is never saved (game.save stops for guests) while coins are, so a guest cannot trade and gets no free rod: it would vanish, or fish could be sold twice */
  get guest(){ return !!this.g.guest; }
  /* the free rod: once per player, on their own island */
  given(){ return this.F.freeRod; }
  giveRod(){ if (this.given()) return 'had'; if (!this.F.giveFreeRod()) return 'full'; this.g.sound.play('star'); this.g.track('kradok_free_rod', {}); return 'given'; }
  /* talk cards (Npcs.talk uses n.quest.script()); the last one opens the shop */
  script(){
    const rod = this.guest || this.given() ? 'had' : this.giveRod(), cards = [];
    if (rod === 'had') cards.push({ face: 'smug', text: this.t('kr_back') });
    else { cards.push({ face: 'smug', text: this.t('kr_hi') }); cards.push(rod === 'given' ? { face: 'laugh', text: this.t('kr_rod'), note: this.t('kr_rodNote') } : { face: 'point', text: this.t('kr_rodFull') }); }
    cards.push({ face: 'point', text: this.t('kr_shopLine'), ok: this.npc.def.words[i18n.lang].shop, later: this.npc.def.words[i18n.lang].later, onOk: () => { this.open(); } });
    return cards;
  }
  open(tab = 'bait'){ this.g.hud.bag && this.g.hud.bag(false); this.F.state !== 'idle' && this.F.reelIn(); this.el.classList.add('on'); this.tab(tab); }
  close(){ this.el.classList.remove('on'); }
  tab(t){ this.cur = t; this.say(this.guest ? this.t('kr_guest') : ''); this.draw(); }
  say(s){ this.el.querySelector('.kMsg').textContent = s || ''; }
  purse(){ this.el.querySelector('.kPurse').innerHTML = COIN + '<b>' + this.g.coins.get() + '</b>'; }
  pop(e, at){ const q = this.el.querySelector(at); if (!q) return; q.classList.remove(e); void q.offsetWidth; q.classList.add(e); }
  draw(){
    const el = this.el, th = i18n.lang === 'th', I = this.g.inv; el.querySelector('h2').textContent = this.t('kr_title'); el.querySelector('.kX').textContent = this.t('kr_x'); this.purse();
    el.querySelectorAll('.kTabs button').forEach(b => { b.textContent = this.t('kr_' + b.dataset.t); b.classList.toggle('on', b.dataset.t === this.cur); });
    this.list.innerHTML = ''; this.list.className = 'kList ' + this.cur; const tot = el.querySelector('.kTotal');
    const item = (id, icon, name, other) => { const e = document.createElement('div'); e.className = 'kItem'; e.dataset.id = id; e.innerHTML = `<img class="kIc" alt="" draggable="false" src="img/items/${icon}.png"><div class="kTx"><b></b><small></small></div>`;
      e.querySelector('b').textContent = name; e.querySelector('small').textContent = other; this.list.append(e); return e; };
    const btn = (host, cls, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; b.onclick = fn; b.disabled = this.guest; host.append(b); return b; };
    if (this.cur === 'bait'){
      tot.textContent = this.t('kr_baitHint');
      for (const k of KINDS){ const B = BAIT[k], price = TUNING.fishing[B.priceKey], other = th ? cap(k === 'glow' ? 'glow bait' : k) : WORDS.th['bait_' + k];
        const e = item(k, B.item, this.t('bait_' + k), other), m = document.createElement('div'); m.className = 'kMeterRow'; m.innerHTML = meter(TUNING.fishing[B.chanceKey]) + `<span>${this.t('kr_hard')}</span>`; e.append(m);
        const row = document.createElement('div'); row.className = 'kRow'; row.innerHTML = `<i class="kHave">${this.t('kr_have', { n: I.count(B.item) })}</i>`; e.append(row);
        btn(row, 'kBuy', `${this.t('kr_buy')} ${COIN}<span>${price}</span>`, () => this.buy(k)); }
      return;
    }
    let sum = 0;
    for (const f of FISH){ const n = I.count('fish_' + f.id); if (!n) continue; sum += n * f.sell;
      const e = item(f.id, 'fish_' + f.id, th ? f.th : f.en, `${this.t('kr_n', { n })} · ${this.t('kr_each')} `), sm = e.querySelector('small'); sm.insertAdjacentHTML('beforeend', COIN + `<span>${f.sell}</span>`);
      const row = document.createElement('div'); row.className = 'kRow'; e.append(row);
      btn(row, 'kOne', this.t('kr_one'), () => this.sell(f.id, 1)); btn(row, 'kAll', `${this.t('kr_all')} ${COIN}<span>${n * f.sell}</span>`, () => this.sell(f.id, I.count('fish_' + f.id))); }
    if (!sum){ const e = document.createElement('p'); e.className = 'kEmpty'; e.textContent = this.t('kr_none'); this.list.append(e); }
    tot.innerHTML = ''; tot.append(this.t('kr_total') + ' '); tot.insertAdjacentHTML('beforeend', COIN + `<b>${sum}</b>`);
  }
  /* one piece of bait: room in the bag first, then the coins; refused (nothing changes) when short or full */
  buy(kind){
    const B = BAIT[kind]; if (!B || !B.item || this.guest) return false; const g = this.g, I = g.inv, price = Math.max(0, Math.round(TUNING.fishing[B.priceKey] || 0)), max = ITEMS[B.item].stack || 1;
    if (!I.slots.some(s => !s || (s.id === B.item && s.n < max))){ this.say(this.t('kr_full')); g.sound.play('no'); return false; }
    if (price > 0 && !g.coins.spend(price, 'kradok_' + kind)){ this.say(this.t('kr_short', { n: price - g.coins.get() })); g.sound.play('no'); this.pop('short', '.kPurse'); return false; }
    this.busy = true; I.add(B.item, 1); this.busy = false; g.sound.play('pop'); g.track('kradok_buy', { bait: kind, price, coins: g.coins.get() });
    if (this.isOpen){ this.draw(); this.say(this.t('kr_got', { x: this.t('bait_' + kind) })); } return true;
  }
  /* sell n of a fish (id 'squid' or 'fish_squid'): never more than the bag holds; returns how many were sold */
  sell(id, n = 1){
    id = String(id).replace(/^fish_/, ''); const f = FISH.find(x => x.id === id), g = this.g, I = g.inv; if (!f || this.guest) return 0;
    n = Math.min(Math.floor(n) || 0, I.count('fish_' + id)); if (n <= 0) return 0;
    const coins = n * f.sell; this.busy = true; I.remove('fish_' + id, n); g.bus.emit('inv', { gained: -n, slot: -1 }); this.busy = false;
    if (coins > 0) g.coins.add(coins, 'kradok_sell'); g.sound.play('star'); g.track('kradok_sell', { fish: id, n, coins }); g.saveSoon();
    if (this.isOpen){ this.draw(); this.say(this.t('kr_sold', { n: coins })); this.pop('pop', '.kPurse'); } return n;
  }
}
