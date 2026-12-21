// Boss Otter (เถ้าแก่นาก) and his shop on the trading boat (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md, shop B):
// sell crops for coins, buy one of today's three items or the special fertiliser (always on offer, crop harvest Task 3), and fill the family order together.
// Talk: his first meeting (4 lines) once, then a short greeting, then a choice: Nothing (he says bye) or Buy & sell (the shop panel). Every shop action gets one of his lines.
// Online: the host owns the order; a guest asks the host before taking crops out of its bag ('tdel' -> 'tdok'),
// the host sends the whole order to everyone ('trade'), and each player takes the reward once in their own save.
import { TUNING } from '../data/tuning.js';
import { store } from '../core/core.js';
import { NPCS, npcSay } from '../entity/npc.js';
import { i18n } from '../core/i18n.js';
import { iconOf } from '../ui/hud.js';
import { TRADE_BOAT } from './home-island.js';
import { HOME_SAVE } from './dungeon/rewards.js';
import { CROPS, SEED_OF, dailyStock, applyDelivery, sellValue, canBuy, orderPay, WILD } from '../world/trade-day.js';

const UI = {
  th: { sell: 'ขาย', buy: 'ซื้อ', order: 'ใบสั่ง', sell1: 'ขาย 1', sellAll: 'ขายหมด', buyIt: 'ซื้อ', give: 'ส่งของ', close: 'กลับไปเล่น', have: 'มี {n}', each: '{n} เหรียญ/ชิ้น', price: '{n} เหรียญ', reward: 'รางวัล: {c} เหรียญ + เมล็ด {s} ถุง', done: 'ส่งครบแล้ว', guest: 'มาเป็นแขก: ช่วยส่งของใบสั่งได้ ขายและซื้อที่เกาะของตัวเองนะ', full: 'กระเป๋าเต็ม คืนเหรียญให้แล้ว', rope: 'เชือก', planks: 'แผ่นไม้' },
  en: { sell: 'Sell', buy: 'Buy', order: 'Order', sell1: 'Sell 1', sellAll: 'Sell all', buyIt: 'Buy', give: 'Hand in', close: 'Back to play', have: 'have {n}', each: '{n} coins each', price: '{n} coins', reward: 'Reward: {c} coins + {s} seed packs', done: 'All done', guest: 'Visiting: you can help with the order. Sell and buy on your own island.', full: 'Bag is full, coins given back', rope: 'Rope', planks: 'Planks' }
};
const u = (k, v) => { let s = UI[i18n.lang][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; };
const nameOf = id => { const s = i18n.t(id); return s && s !== id ? s : (UI[i18n.lang][id] || id); };
const line = key => { const L = NPCS.otter.say[i18n.lang][key], i = Math.floor(Math.random() * L.length); return [L[i][0], L[i][1], key + '-' + i]; };   /* [pose, text, recording] */
/* a guest's bag on a friend's island is not saved, so what the friend's boat order really took from it and gave to it is written into the guest's own
   home save (guestTrade) and settled the next time the child is home alone (home.js): the seeds stay, and the crops handed in are gone there too */
export function guestLedger(kind, id, n){ if (!(n > 0)) return; const s = store.get(HOME_SAVE) || {};   /* no home save yet: a bare one with only this is read by home.js and ignored as an island (game.js: no world) */ const L = s.guestTrade ||= { add: {}, take: {} };
  /* one net count per item: a battery made here (add) and then fitted (take) cancels out, so home never takes before it adds and keeps one (GPT review 2026-12-20) */
  L.add ||= {}; L.take ||= {}; const net = (L.add[id] || 0) - (L.take[id] || 0) + (kind === 'add' ? n : -n);
  if (net > 0){ L.add[id] = net; delete L.take[id]; } else if (net < 0){ L.take[id] = -net; delete L.add[id]; } else { delete L.add[id]; delete L.take[id]; }
  store.set(HOME_SAVE, s); }
i18n.add({ th: { trade_seeds_home: 'ได้{s} {n} เม็ด รออยู่ที่เกาะของเรา กลับบ้านแล้วจะได้เลย' }, en: { trade_seeds_home: '{n} {s} are waiting on your own island. You get them when you go home.' } });
const tick = '<svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" fill="none" stroke="#2f9a3c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export class TradeShop {
  constructor(game, room){
    this.g = game; this.room = room; this.tab = 'sell'; this.chatDay = 0; this.n = null; this.pend = {}; this.q = 0;
    const T = TRADE_BOAT, [x, z] = T.trader;
    game.npcs.add('otter', x, z, { face: Math.PI / 2 }).then(n => { if (!n) return; this.n = n; n.p.y = T.deckY + T.step; n.m.position.y = n.p.y;   /* on the step behind the counter */
      n.quest = { script: () => this.script() }; this.sync(); });
    this.off = game.bus.on ? game.bus.on('trade', () => this.sync()) : null;
    if (!document.querySelector('link[href$="trade-shop.css"]')){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/trade-shop.css', import.meta.url).href; document.head.appendChild(l); }
    this.el = document.createElement('div'); this.el.id = 'tradeP';
    this.el.innerHTML = `<div class="card clay"><div class="talk"><img class="bust" alt=""><p class="line"></p></div><div class="tabs"></div><div class="list"></div><button class="wide close"></button></div>`;
    this.el.querySelector('.close').onclick = () => this.close();
    this.el.addEventListener('pointerdown', e => { if (e.target === this.el) this.close(); });
    document.body.appendChild(this.el);
  }
  get trade(){ return this.room.trade; }
  /* a guest's bag is not saved (the host's island is not theirs), so a guest only helps with the order; selling or buying there would make or lose coins */
  get guest(){ const net = this.g.net; return !!(net && net.on && !net.host); }
  /* the shop only trades while the boat is at the pier: a panel left open, or a late tap, does nothing once it sails */
  get here(){ const ph = this.trade && this.trade.phase; return ph === 'docked' || ph === 'leavingSoon'; }
  bag(n){ this.g.bus.emit('inv', { gained: n, slot: -1 }); }
  sync(){ const n = this.n, ph = this.trade && this.trade.phase; if (!n) return; this.g.npcs.hide(n, !(ph === 'docked' || ph === 'leavingSoon')); if (n.hidden && this.isOpen) this.close(); }
  /* his lines as talk cards; the last one opens the shop */
  script(){
    const R = this.trade, card = ([face, text, voice]) => ({ face, text, voice }), out = [];
    if (!R.met){ NPCS.otter.say[i18n.lang].first.forEach((l, i) => out.push(card([l[0], l[1], 'first-' + i]))); R.met = true; this.g.saveSoon && this.g.saveSoon(); }
    else {
      out.push(card(line(R.phase === 'leavingSoon' ? 'soon' : 'morning')));
      if (this.chatDay !== R.day){ this.chatDay = R.day; out.push(card(line('chat'))); }
    }
    const last = out[out.length - 1], W = NPCS.otter.words[i18n.lang]; last.ok = W.shop; last.onOk = () => { setTimeout(() => this.open(), 0); };
    last.later = W.nothing; last.onLater = () => { const b = line('bye'); this.g.hud.say(NPCS.otter[i18n.lang] + ': ' + b[1], 3000, { plain: true }); npcSay(this.g, NPCS.otter, b[2]); };   /* talk first, then choose: nothing (he says goodbye) or buy & sell (owner 2026-12-09) */
    return out;
  }
  open(){ this.isOpen = true; this.el.classList.add('on'); this.tab = this.guest ? 'order' : 'sell'; this.say(this.trade.order.done ? 'orderAlready' : this.guest ? 'orderNew' : 'open'); this.draw(); this.g.track('trade_open', { day: this.trade.day }); }
  close(){ this.isOpen = false; this.el.classList.remove('on'); npcSay(null, null, null); }
  say(key){ const [face, text, clip] = line(key); npcSay(this.g, NPCS.otter, clip); this.el.querySelector('.bust').src = NPCS.otter.bust + face + NPCS.otter.ext; this.el.querySelector('.line').textContent = text; }
  draw(){
    const tabs = this.el.querySelector('.tabs'), list = this.el.querySelector('.list'), inv = this.g.inv, coins = this.g.coins.get();
    this.el.querySelector('.close').textContent = u('close');
    tabs.innerHTML = ''; (this.guest ? ['order'] : ['sell', 'buy', 'order']).forEach(k => { const b = document.createElement('button'); b.className = 'tab' + (this.tab === k ? ' on' : ''); b.textContent = u(k); b.onclick = () => { this.tab = k; this.g.sound.play('pop'); if (k === 'order') this.say(this.trade.order.done ? 'orderAlready' : 'orderNew'); this.draw(); }; tabs.appendChild(b); });
    list.innerHTML = '';
    const row = (id, info, buttons) => { const r = document.createElement('div'); r.className = 'trow'; r.innerHTML = `<span class="ic">${iconOf(id)}</span><span class="nm"><b>${nameOf(id)}</b><small>${info}</small></span>`; buttons.forEach(b => r.appendChild(b)); list.appendChild(r); };
    const btn = (label, ok, fn) => { const b = document.createElement('button'); b.className = 'tbtn' + (ok ? '' : ' off'); b.textContent = label; b.onclick = () => { if (!ok){ this.g.sound.play('no'); return; } fn(); this.draw(); }; return b; };
    if (this.tab === 'sell') CROPS.forEach(id => { const have = inv.count(id), each = sellValue(id, 1);
      row(id, u('have', { n: have }) + ' · ' + u('each', { n: each }), [btn(u('sell1'), have > 0, () => this.sell(id, 1)), btn(u('sellAll'), have > 0, () => this.sell(id, inv.count(id)))]); });
    if (this.tab === 'buy') dailyStock(this.trade.day).forEach(({ id, price }) => {
      row(id, u('price', { n: price }), [btn(u('buyIt'), true, () => this.buy(id, price))]); if (!canBuy(coins, price)) list.lastChild.classList.add('poor'); });
    if (this.tab === 'order'){ const o = this.trade.order, T = TUNING.tradeBoat;
      const owned = id => inv.count(id) + (WILD[id] ? inv.count(WILD[id]) : 0);   /* wild field corn fills a corn order too */
      Object.keys(o.need).forEach(id => { const full = o.got[id] >= o.need[id]; row(id, `${o.got[id]}/${o.need[id]}` + ' · ' + u('have', { n: owned(id) }), full ? [Object.assign(document.createElement('span'), { className: 'tick', innerHTML: tick })] : []); });
      const foot = document.createElement('div'); foot.className = 'tfoot'; foot.textContent = o.done ? u('done') : u('reward', { c: orderPay({ ...o, wild: (o.wild | 0) + Object.keys(WILD).reduce((a, id) => a + (o.need[id] ? Math.min(inv.count(WILD[id]), Math.max(0, o.need[id] - o.got[id])) : 0), 0) }), s: T.orderSeeds }); list.appendChild(foot);
      if (this.guest){ const gn = document.createElement('div'); gn.className = 'tfoot'; gn.textContent = u('guest'); list.appendChild(gn); }
      if (!o.done){ const can = Object.keys(o.need).some(id => o.got[id] < o.need[id] && owned(id) > 0); list.appendChild(btn(u('give'), can, () => this.give())); } }
  }
  sell(id, n){
    if (this.guest || !this.here || !CROPS.includes(id)) return; n = Math.min(n, this.g.inv.count(id)); if (n <= 0) return; const coins = sellValue(id, n);
    this.g.inv.remove(id, n); this.bag(-n); this.g.coins.add(coins, 'trade_sell'); this.g.sound.play('star'); this.say('sold');
    this.g.track('trade_sell', { id, n, coins });
  }
  buy(id, price){
    if (this.guest || !this.here) return;
    if (!canBuy(this.g.coins.get(), price) || !this.g.coins.spend(price, 'trade_buy')){ this.g.sound.play('no'); this.say('poor'); return; }
    if (this.g.inv.add(id, 1) < 1){ this.g.coins.add(price, 'trade_refund'); this.g.sound.play('no'); this.g.hud.say(u('full'), 2500); return; }
    this.g.sound.play('star'); this.say('bought'); this.g.track('trade_buy', { id, price });
  }
  /* hand in every crop the order still needs; a guest asks the host first */
  give(){
    const o = this.trade.order, net = this.g.net; if (!this.here) return;
    for (const need of Object.keys(o.need)){ let left = Math.max(0, o.need[need] - o.got[need]);
     for (const id of WILD[need] ? [WILD[need], need] : [need]){ const have = Math.min(this.g.inv.count(id), this.guest ? left : Infinity); if (have <= 0 || left <= 0) continue; left -= have;   /* wild corn goes in before planted corn; a guest offers no more than the order still needs */
      if (this.guest){   /* take the crops out now (a second tap finds none); the host says how many it used and the rest come back */
        const q = ++this.q, msg = { k: 'tdel', id, n: have, q }; this.pend[q] = { id, n: have }; this.g.inv.remove(id, have); this.bag(-have); net.send(msg);
        /* no answer yet: ask again with the same request (the host answers a repeat with its first answer), and only give the crops back after the last try
           (GPT review 2026-12-20: a late "yes" used to arrive after the crops had come back, so they were in the order and in the bag) */
        const retry = k => setTimeout(() => { if (!this.pend[q]) return; if (k < TUNING.tradeBoat.deliverTries && net.on){ net.send(msg); retry(k + 1); } else this.onTook({ to: net.id, q, n: 0 }); }, 4000);
        retry(1); continue; }
      const took = applyDelivery(o, need, have); if (took){ if (id !== need) o.wild = (o.wild | 0) + took; this.g.inv.remove(id, took); this.bag(-took); } } }
    this.afterOrder();
  }
  afterOrder(){
    const o = this.trade.order, net = this.g.net;
    if (net && net.on && net.host) net.send({ k: 'trade', day: this.trade.day, order: o });
    this.payIfDone(); if (!o.done) this.say('orderPart'); this.g.saveSoon && this.g.saveSoon(); if (this.isOpen) this.draw();
  }
  payIfDone(){
    const o = this.trade.order, T = TUNING.tradeBoat; if (!o.done) return;
    if (this.guest){   /* a guest's island save is not written, so its record of paid host orders lives next to its coins */
      const sig = o.day + '|' + JSON.stringify(Object.entries(o.need).sort()), paid = store.get('fc-trade-paid-guest', []);
      if (paid.includes(sig)) return; store.set('fc-trade-paid-guest', [...paid, sig].slice(-30)); }
    else { if (this.trade.paid === o.day) return; this.trade.paid = o.day; }
    const seed = Object.values(SEED_OF).reduce((a, b) => this.g.inv.count(b) < this.g.inv.count(a) ? b : a);
    if (this.guest){   /* a guest's seeds wait in its own home save, not in this bag (planted here or dropped from a full bag, they came twice: GPT review 2026-12-20) */
      guestLedger('add', seed, T.orderSeeds); this.g.coins.add(orderPay(o), 'trade_order');
      this.g.hud.say(i18n.t('trade_seeds_home', { n: T.orderSeeds, s: i18n.t(seed) }), 4000, { plain: true }); this.g.sound.play('star'); this.say('orderDone');
      this.g.track('trade_order_done', { day: o.day, together: true }); return; }
    this.g.save && this.g.save();   /* the order's done and paid mark is written before the coins, so a crash cannot pay the same order twice */
    this.g.coins.add(orderPay(o), 'trade_order'); const left = T.orderSeeds - this.g.inv.add(seed, T.orderSeeds);
    if (left > 0){ const P = this.g.player.body; this.g.drops.spawn(seed, P.x + .5, P.y + .3, P.z, { n: left, pop: false }); } this.g.sound.play('star'); this.say('orderDone');
    this.g.track('trade_order_done', { day: o.day, together: !!(this.g.net && this.g.net.on) });
  }
  /* net: host takes a guest's crops into the order and tells it how many it may remove from its bag */
  onDeliver(m){ const net = this.g.net; if (typeof m.id !== 'string') return; const need = CROPS.includes(m.id) ? m.id : Object.keys(WILD).find(k => WILD[k] === m.id); if (!net.host || !need) return;
    /* the host only takes a hand-in from a guest standing at the docked boat, once per request (economy fix review 2026-12-20: a page could repeat or
       send requests from anywhere); anything refused goes back to the guest's bag through the same tdok answer with n 0 */
    const r = net.remotes.get(m.f), at = this.n?.p, q = m.f + ':' + (m.q | 0), seen = this.seenQ ||= new Map();
    if (seen.has(q)){ net.send({ k: 'tdok', to: m.f, id: m.id, n: seen.get(q), q: m.q | 0 }); return; }   /* a repeat of a request: the same answer again, never counted twice */
    const near = r?.pos && at && Math.hypot(r.pos.x - at.x, r.pos.z - at.z) <= TUNING.tradeBoat.deliverRange;
    if (!this.here || !near){ net.send({ k: 'tdok', to: m.f, id: m.id, n: 0, q: m.q | 0 }); return; }
    const o = this.trade.order, took = applyDelivery(o, need, Math.max(0, Math.min(64, m.n | 0))); if (took && need !== m.id) o.wild = (o.wild | 0) + took;
    seen.set(q, took); if (seen.size > TUNING.tradeBoat.deliverMemory) seen.delete(seen.keys().next().value);
    net.send({ k: 'tdok', to: m.f, id: m.id, n: took, q: m.q | 0 }); this.afterOrder(); }
  onTook(m){ if (m.to !== this.g.net.id) return; const p = this.pend[m.q | 0]; if (!p) return; delete this.pend[m.q | 0];
    const took = Math.max(0, Math.min(p.n, m.n | 0)), back = p.n - took; if (this.guest) guestLedger('take', p.id, took); if (back > 0){ this.g.inv.add(p.id, back, true); this.bag(back); } if (this.isOpen) this.draw(); }
  onTrade(m){ const R = this.trade; if (!R || !m.order || !m.order.need || typeof m.order.need !== 'object') return;
    const need = {}, got = {}; for (const id of CROPS) if (id in m.order.need){ need[id] = Math.max(0, Math.min(64, m.order.need[id] | 0)); got[id] = Math.max(0, Math.min(need[id], (m.order.got || {})[id] | 0)); }
    R.day = Math.max(1, m.day | 0); R.order = { day: m.order.day | 0, need, got, done: Object.keys(need).every(k => got[k] >= need[k]), wild: Math.max(0, Math.min(got.corn || 0, m.order.wild | 0)) };
    this.payIfDone(); if (this.isOpen) this.draw(); }
}
