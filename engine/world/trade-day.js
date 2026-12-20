// Daily trading boat rules, no DOM (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md).
// The boat comes at dawn and leaves at dusk; the shop stock and the family order are seeded from the trade day,
// so every device in an online game shows the same three items and the same order.
import { TUNING } from '../data/tuning.js';

export const CROPS = ['carrot', 'waterspinach', 'tomato', 'corn'];
export const SEED_OF = { carrot: 'seeds', waterspinach: 'seeds_waterspinach', tomato: 'seeds_tomato', corn: 'seeds_corn' };

function rng(day){
  let a = (Math.imul(day | 0, 7919) + 13) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function pick(list, n, r){ const a = list.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; }

export function boatPhase(h, T = TUNING.tradeBoat){
  if (h >= T.arrive && h < T.docked) return 'arriving';
  if (h >= T.docked && h < T.warn) return 'docked';
  if (h >= T.warn && h < T.leave) return 'leavingSoon';
  if (h >= T.leave && h < T.gone) return 'leaving';
  return 'away';
}

export function itemPrice(id, T = TUNING.tradeBoat, C = TUNING.crops){
  const crop = Object.keys(SEED_OF).find(k => SEED_OF[k] === id), base = crop ? C.seedPrice[crop] : T.stock[id];
  return Math.max(1, Math.round((base || 0) * T.stockMul));
}

/* today's three items, plus the special fertiliser, which is always on offer (crop harvest Task 3), priced from TUNING.harvest.fertiliser.price */
export function dailyStock(day, T = TUNING.tradeBoat){
  const pool = [...Object.values(SEED_OF), ...Object.keys(T.stock)];
  return [...pick(pool, T.stockCount, rng(day)).map(id => ({ id, price: itemPrice(id, T) })), { id: 'fertiliser', price: Math.max(1, Math.round(TUNING.harvest.fertiliser.price || 1)) }];
}

export function newOrder(day, T = TUNING.tradeBoat){
  const r = rng(day * 31 + 7), [k0, k1] = T.orderKinds, kinds = k0 + Math.floor(r() * (k1 - k0 + 1));
  const ids = pick(CROPS, kinds, r), total = T.orderMin + Math.floor(r() * (T.orderMax - T.orderMin + 1)), need = {}, got = {};
  ids.forEach((id, i) => { need[id] = i === ids.length - 1 ? total - Object.values(need).reduce((a, b) => a + b, 0) : Math.max(1, Math.round(total / ids.length)); got[id] = 0; });
  return { day, need, got, done: false };
}

export function applyDelivery(order, id, have){
  if (!order || order.done || !(id in order.need)) return 0;
  const take = Math.max(0, Math.min(Math.floor(have) || 0, order.need[id] - order.got[id]));
  order.got[id] += take;
  order.done = Object.keys(order.need).every(k => order.got[k] >= order.need[k]);
  return take;
}

export const sellValue = (id, n, C = TUNING.crops) => CROPS.includes(id) ? Math.max(0, n | 0) * (C.sellPrice[id] || 0) : 0;
export const canBuy = (coins, price) => coins >= price;
// what a finished family order pays (economy fix, owner 2026-12-20): the boat's price for every crop it asked for, plus orderBonus, never under orderCoins.
// Wild field corn handed in (order.wild) is worth nothing at the boat, so it adds no price. Before, a flat orderCoins could pay less than selling the same crops.
export function orderPay(order, T = TUNING.tradeBoat, C = TUNING.crops){
  if (!order || !order.need) return Math.max(0, T.orderCoins | 0);
  const value = Object.entries(order.need).reduce((a, [id, n]) => a + sellValue(id, n, C), 0) - sellValue('corn', Math.max(0, order.wild | 0), C);
  return Math.max(Math.max(0, T.orderCoins | 0), Math.max(0, value) + Math.max(0, T.orderBonus | 0));
}
// wild corn counts as corn for an order; the order takes it before planted corn, which the boat buys
export const WILD = { corn: 'corn_wild' };
