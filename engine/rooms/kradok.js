// Kradok (กระดก, fishing design 2026-12-10): the bamboo-basket fisher cat of the home island.
// Kradok: his basket stall stands on one of the 5 fishing stops (LAYOUT.catPads, pad = island day % 5); at each dawn he carries it to the next.
//   Beside it he walks a short loop of 8 dry cells, resting 3 s at each, and never steps on water, the pier berth or the trade boat.
// KradokShop: his talk cards (the first talk gives one free wood rod, once per player) and his panel: Bait (buy) and Sell fish.
//   The panel counts as an open panel for fishing (fishing.js panelOpen), so a line in the water reels in for free.
//   Coins are the player's own purse (game.coins, per device), so a guest buys and sells with their own coins and nothing touches the host's save.
import { TUNING } from '../data/tuning.js';
import { ITEMS } from '../items/items.js';
import { i18n } from '../core/i18n.js';
import { store } from '../core/core.js';
import { FISH, BAIT } from './fishing-rules.js';
import { LAYOUT, isWater } from './island-layout.js';

const WORDS = {
  th: { kr_title: 'ร้านกระดก', kr_bait: 'ซื้อเหยื่อ', kr_sell: 'ขายปลา', kr_x: 'ปิด', kr_buy: 'ซื้อ', kr_have: 'มี {n}', kr_hard: 'ปลาตัวยาก', kr_each: 'ตัวละ', kr_one: 'ขาย 1', kr_all: 'ขายหมด',
    kr_total: 'ปลาทั้งหมดขายได้', kr_none: 'ยังไม่มีปลาในกระเป๋า ไปตกปลากันก่อนนะ', kr_baitHint: 'เหยื่อดี ปลาตัวยากมากินบ่อยขึ้น', kr_short: 'เหรียญยังไม่พอ ขาดอีก {n} เหรียญ', kr_full: 'กระเป๋าเต็ม เก็บของให้ว่างสักช่องก่อนนะ',
    kr_got: 'ได้ {x} แล้ว!', kr_sold: 'ขายแล้ว ได้ {n} เหรียญ', bait_worm: 'ไส้เดือน', bait_shrimp: 'กุ้งฝอย', bait_glow: 'เหยื่อเรืองแสง',
    kr_hi: 'สวัสดี ฉันกระดก แมวตกปลาประจำเกาะ ทุกเช้าฉันหาบร้านไปจุดตกปลาจุดใหม่', kr_rod: 'นี่ คันเบ็ดไม้ ให้ฟรีหนึ่งคัน! ถือไว้ในมือ ไปยืนที่เสาตกปลา แล้วกดปุ่มเพื่อเหวี่ยงสาย', kr_rodNote: '+1 คันเบ็ดไม้',
    kr_rodFull: 'ฉันมีคันเบ็ดไม้ให้ฟรี แต่กระเป๋าเต็มแล้ว เก็บของให้ว่างสักช่อง แล้วกลับมาหาฉันนะ', kr_back: 'อ้าว มาอีกแล้ว วันนี้ปลากินเหยื่อดีนะ', kr_shopLine: 'เหยื่อดีช่วยให้ได้ปลาตัวยาก ส่วนปลาที่จับได้ เอามาขายให้ฉันได้เลย' },
  en: { kr_title: "Kradok's stall", kr_bait: 'Buy bait', kr_sell: 'Sell fish', kr_x: 'Close', kr_buy: 'Buy', kr_have: 'Have {n}', kr_hard: 'Harder fish', kr_each: 'each', kr_one: 'Sell 1', kr_all: 'Sell all',
    kr_total: 'All your fish sell for', kr_none: 'No fish in your bag yet. Go fishing first', kr_baitHint: 'Better bait brings the harder fish more often', kr_short: 'Not enough coins yet: {n} more', kr_full: 'Bag full. Free up a slot first',
    kr_got: 'Got {x}!', kr_sold: 'Sold for {n} coins', bait_worm: 'Worm', bait_shrimp: 'Shrimp', bait_glow: 'Glow bait',
    kr_hi: "Hi, I'm Kradok, the island's fishing cat. Every morning I carry my stall to a new fishing spot.", kr_rod: 'Here, a wood rod, free! Hold it, stand at a fishing post and press the button to cast.', kr_rodNote: '+1 wood rod',
    kr_rodFull: 'I have a free wood rod for you, but your bag is full. Free up a slot and come back.', kr_back: 'Back again? The fish are biting today.', kr_shopLine: 'Good bait helps you catch the harder fish. Bring me what you catch and I will buy it.' },
};
const KINDS = ['worm', 'shrimp', 'glow'], GUEST_ROD = 'fc-kradok-rod';
const COIN = '<svg class="kCoin" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17" r="12" fill="#E5A92E"/><circle cx="16" cy="15.5" r="12" fill="#FFC94D" stroke="#3A1F08" stroke-width="2"/><circle cx="16" cy="15.5" r="8" fill="none" stroke="#F5A623" stroke-width="2"/><path d="M16 10.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#FFF3C4"/></svg>';
/* the "harder fish" meter: 5 bars, filled = round(chance x 5) (none .10 = 1, worm .30 = 2, shrimp .55 = 3, glow .80 = 4) */
const meter = chance => { const on = Math.max(0, Math.min(5, Math.round(chance * 5 + 1e-9))); let s = '<svg class="kMeter" viewBox="0 0 74 14" aria-hidden="true">';
  for (let i = 0; i < 5; i++) s += `<rect class="${i < on ? 'on' : 'off'}" x="${1 + i * 14.6}" y="${13 - 6 - i * 1.5}" width="12" height="${6 + i * 1.5}" rx="2" fill="${i < on ? '#FFC94D' : '#F5E6D3'}" stroke="#3A1F08" stroke-width="1.5"/>`; return s + '</svg>'; };
const cap = s => s[0].toUpperCase() + s.slice(1);

export class Kradok {
  constructor(game, npc, room){ this.g = game; this.npc = npc; this.room = room; this.pauseSec = 3; this.speed = 1.1; this.hold = 0; this.pad = -1; this.wait = 0;
    npc.prop.name = 'basket stall'; this.place(game.day.d % LAYOUT.catPads.length); }
  ok(x, z, top){ const W = this.g.world; return W.inside(x, 1, z) && !isWater(x, z) && !this.room.fishBlocked(x, z) && Math.abs(W.top(x, z) - top) <= 1.01; }
  /* a straight walk from a to b stays on good cells */
  clear(a, b, top){ const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4); for (let k = 0; k <= n; k++){ const x = Math.round(a[0] + (b[0] - a[0]) * k / n), z = Math.round(a[1] + (b[1] - a[1]) * k / n); if (!this.ok(x, z, top) || (x === this.stall[0] && z === this.stall[1])) return false; } return true; }
  /* stall on the pad cell farthest from the spot's cast water, facing the pad's middle; the 8 stops sit around the pad, ordered round it */
  place(i){
    const W = this.g.world, n = this.npc, [cx, cz] = LAYOUT.catPads[i], spot = (this.room.fishSpots || []).find(s => s.i === i), cast = spot ? spot.cast : [cx, cz + 3], top = W.top(cx, cz);
    let best = null; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++){ const x = cx + dx, z = cz + dz, d = Math.hypot(x - cast[0], z - cast[1]); if ((dx || dz) && this.ok(x, z, top) && (!best || d > best.d)) best = { x, z, d }; }
    this.pad = i; this.day = this.g.day.d; this.stall = best ? [best.x, best.z] : [cx, cz - 1];
    const k = n.prop; k.position.set(W.wx(this.stall[0]), Math.max(W.top(...this.stall), 1), W.wx(this.stall[1])); k.rotation.y = Math.atan2(cx - this.stall[0], cz - this.stall[1]);
    const ang = ([x, z]) => Math.atan2(z - cz, x - cx), ring = r => { const out = []; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && this.ok(cx + dx, cz + dz, top)) out.push([cx + dx, cz + dz]); return out.sort((a, b) => ang(a) - ang(b)); };
    let cells = ring(2); for (let r = 3; cells.length < 8 && r <= 4; r++) cells = cells.concat(ring(r)).sort((a, b) => ang(a) - ang(b));
    const pick = cells.length > 8 ? Array.from({ length: 8 }, (_, j) => cells[Math.floor(j * cells.length / 8)]) : cells;
    /* the route: stop to stop; a leg that would cross water goes through the pad's middle instead; a stop with no dry way in is left out */
    const via = (a, b) => this.clear(a, b, top) || (this.clear(a, [cx, cz], top) && this.clear([cx, cz], b, top));
    this.loop = []; for (const c of pick){ const prev = this.loop[this.loop.length - 1]; if (!prev || via(prev, c)) this.loop.push(c); }
    const fill = [[cx - 1, cz], [cx + 1, cz], [cx, cz - 1], [cx, cz + 1], [cx - 1, cz - 1], [cx + 1, cz + 1], [cx - 1, cz + 1], [cx + 1, cz - 1]].filter(c => this.ok(...c, top) && (c[0] !== this.stall[0] || c[1] !== this.stall[1]));
    while (this.loop.length < 8 && fill.length) this.loop.push(fill.shift());   /* a cramped stop: pad cells round the stall make up the 8 */
    this.route = []; this.loop.forEach((c, j) => { if (!this.clear(this.loop[(j + this.loop.length - 1) % this.loop.length], c, top)) this.route.push({ at: [cx, cz], stop: false }); this.route.push({ at: c, stop: true }); });
    if (!this.route.length) this.route.push({ at: this.loop[0] || [cx, cz], stop: true });   /* nowhere dry to walk: he stands by his stall */
    this.k = this.route.findIndex(r => r.stop); this.wait = this.pauseSec; this.moveTo(this.route[this.k].at); n.walking = false;
    n.home = Math.atan2(k.position.x - n.p.x, k.position.z - n.p.z);
  }
  moveTo([x, z]){ const W = this.g.world, n = this.npc; n.p.set(W.wx(x), Math.max(W.top(x, z), 1), W.wx(z)); n.m.position.copy(n.p); }
  update(dt){
    const g = this.g, n = this.npc, W = g.world; if (g.day.d !== this.day) this.place(g.day.d % LAYOUT.catPads.length);   /* a new island day (dawn): carry the stall to the next stop */
    if (this.hold > 0){ this.hold -= dt; return; }
    const P = g.player.body, near = Math.hypot(P.x - n.p.x, P.z - n.p.z) < TUNING.npc.talkRange + 1.5;
    if (g.npcs.talking === n || near){ n.walking = false; return; }   /* he stops for a customer */
    if (this.wait > 0){ this.wait -= dt; n.walking = false; return; }
    const r = this.route[(this.k + 1) % this.route.length], tx = W.wx(r.at[0]), tz = W.wx(r.at[1]), dx = tx - n.p.x, dz = tz - n.p.z, d = Math.hypot(dx, dz), step = this.speed * dt;
    n.walking = true; n.home = Math.atan2(dx, dz);
    if (d <= step){ this.k = (this.k + 1) % this.route.length; n.p.x = tx; n.p.z = tz; if (r.stop) this.wait = this.pauseSec; }
    else { n.p.x += dx / d * step; n.p.z += dz / d * step; }
    n.p.y = Math.max(W.top(Math.round(n.p.x + W.H0), Math.round(n.p.z + W.H0)), 1); n.m.position.copy(n.p);
  }
}

export class KradokShop {
  constructor(game, npc, fishing, saved){
    this.g = game; this.npc = npc; this.F = fishing; this.cur = 'bait'; i18n.add(WORDS);
    if (saved && saved.freeRod) fishing.freeRod = true;   /* the fishing room save (optional `fishing` key) holds freeRod; old saves: none given */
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
  /* the free rod: once per player. A guest never writes the host's save, so a guest's own device remembers it */
  given(){ return this.F.freeRod || (!!this.g.guest && !!store.get(GUEST_ROD)); }
  giveRod(){ if (this.given()) return 'had'; if (!this.F.giveFreeRod()) return 'full'; if (this.g.guest) store.set(GUEST_ROD, 1);
    this.g.sound.play('star'); this.g.track('kradok_free_rod', { guest: !!this.g.guest }); return 'given'; }
  /* talk cards (Npcs.talk uses n.quest.script()); the last one opens the shop */
  script(){
    const rod = this.given() ? 'had' : this.giveRod(), cards = [];
    if (rod === 'had') cards.push({ face: 'smug', text: this.t('kr_back') });
    else { cards.push({ face: 'smug', text: this.t('kr_hi') }); cards.push(rod === 'given' ? { face: 'laugh', text: this.t('kr_rod'), note: this.t('kr_rodNote') } : { face: 'point', text: this.t('kr_rodFull') }); }
    cards.push({ face: 'point', text: this.t('kr_shopLine'), ok: this.npc.def.words[i18n.lang].shop, later: this.npc.def.words[i18n.lang].later, onOk: () => { this.open(); } });
    return cards;
  }
  open(tab = 'bait'){ this.g.hud.bag && this.g.hud.bag(false); this.F.state !== 'idle' && this.F.reelIn(); this.el.classList.add('on'); this.say(''); this.tab(tab); }
  close(){ this.el.classList.remove('on'); }
  tab(t){ this.cur = t; this.say(''); this.draw(); }
  say(s){ this.el.querySelector('.kMsg').textContent = s || ''; }
  purse(){ this.el.querySelector('.kPurse').innerHTML = COIN + '<b>' + this.g.coins.get() + '</b>'; }
  pop(e, at){ const q = this.el.querySelector(at); if (!q) return; q.classList.remove(e); void q.offsetWidth; q.classList.add(e); }
  draw(){
    const el = this.el, th = i18n.lang === 'th', I = this.g.inv; el.querySelector('h2').textContent = this.t('kr_title'); el.querySelector('.kX').textContent = this.t('kr_x'); this.purse();
    el.querySelectorAll('.kTabs button').forEach(b => { b.textContent = this.t('kr_' + b.dataset.t); b.classList.toggle('on', b.dataset.t === this.cur); });
    this.list.innerHTML = ''; this.list.className = 'kList ' + this.cur; const tot = el.querySelector('.kTotal');
    const item = (id, icon, name, other) => { const e = document.createElement('div'); e.className = 'kItem'; e.dataset.id = id; e.innerHTML = `<img class="kIc" alt="" draggable="false" src="img/items/${icon}.png"><div class="kTx"><b></b><small></small></div>`;
      e.querySelector('b').textContent = name; e.querySelector('small').textContent = other; this.list.append(e); return e; };
    const btn = (host, cls, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; b.onclick = fn; host.append(b); return b; };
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
      const e = item(f.id, 'fish_' + f.id, th ? f.th : f.en, `×${n} · ${this.t('kr_each')} `), sm = e.querySelector('small'); sm.insertAdjacentHTML('beforeend', COIN + `<span>${f.sell}</span>`);
      const row = document.createElement('div'); row.className = 'kRow'; e.append(row);
      btn(row, 'kOne', this.t('kr_one'), () => this.sell(f.id, 1)); btn(row, 'kAll', `${this.t('kr_all')} ${COIN}<span>${n * f.sell}</span>`, () => this.sell(f.id, I.count('fish_' + f.id))); }
    if (!sum){ const e = document.createElement('p'); e.className = 'kEmpty'; e.textContent = this.t('kr_none'); this.list.append(e); }
    tot.innerHTML = ''; tot.append(this.t('kr_total') + ' '); tot.insertAdjacentHTML('beforeend', COIN + `<b>${sum}</b>`);
  }
  /* one piece of bait: room in the bag first, then the coins; refused (nothing changes) when short or full */
  buy(kind){
    const B = BAIT[kind]; if (!B || !B.item) return false; const g = this.g, I = g.inv, price = Math.max(0, Math.round(TUNING.fishing[B.priceKey] || 0)), max = ITEMS[B.item].stack || 1;
    if (!I.slots.some(s => !s || (s.id === B.item && s.n < max))){ this.say(this.t('kr_full')); g.sound.play('no'); return false; }
    if (price > 0 && !g.coins.spend(price, 'kradok_' + kind)){ this.say(this.t('kr_short', { n: price - g.coins.get() })); g.sound.play('no'); this.pop('short', '.kPurse'); return false; }
    this.busy = true; I.add(B.item, 1); this.busy = false; g.sound.play('pop'); g.track('kradok_buy', { bait: kind, price, coins: g.coins.get() });
    if (this.isOpen){ this.draw(); this.say(this.t('kr_got', { x: this.t('bait_' + kind) })); } return true;
  }
  /* sell n of a fish (id 'squid' or 'fish_squid'): never more than the bag holds; returns how many were sold */
  sell(id, n = 1){
    id = String(id).replace(/^fish_/, ''); const f = FISH.find(x => x.id === id), g = this.g, I = g.inv; if (!f) return 0;
    n = Math.min(Math.floor(n) || 0, I.count('fish_' + id)); if (n <= 0) return 0;
    const coins = n * f.sell; this.busy = true; I.remove('fish_' + id, n); g.bus.emit('inv', { gained: -n, slot: -1 }); this.busy = false;
    if (coins > 0) g.coins.add(coins, 'kradok_sell'); g.sound.play('star'); g.track('kradok_sell', { fish: id, n, coins }); g.saveSoon();
    if (this.isOpen){ this.draw(); this.say(this.t('kr_sold', { n: coins })); this.pop('pop', '.kPurse'); } return n;
  }
  save(){ return { freeRod: this.F.freeRod }; }
}
