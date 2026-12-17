// The dress-up shop's catalogue (owner 2026-11-27): what can be worn, which slot, and its price in coins (TUNING.shop, admin.html).
// Owned items are kept in localStorage 'fc-owned'; what is worn now is 'fc-wear' (the game reads it when a character loads).
// Only hats exist so far; the other slots show as "coming soon" until their 3D items are designed (wearables must be real 3D).
import { TUNING } from './tuning.js';
import { store } from '../core/core.js';
export const SLOTS = [
  { id: 'hat',   th: 'หมวก',      en: 'Hats' },
  { id: 'top',   th: 'เสื้อ',       en: 'Tops' },
  { id: 'bag',   th: 'กระเป๋า',    en: 'Bags',  soon: true },
  { id: 'shoes', th: 'รองเท้า',    en: 'Shoes', soon: true }
];
export const WARDROBE = [
  { id: 'explorer',      slot: 'hat', th: 'หมวกสีทราย', en: 'Sand hat',  price: () => TUNING.shop.hatSand, swatch: '#E0A86C' },
  { id: 'explorer_fern', slot: 'hat', th: 'หมวกสีใบไม้', en: 'Fern hat', price: () => TUNING.shop.hatFern, swatch: '#6BAF5D' },
  { id: 'explorer_sky',  slot: 'hat', th: 'หมวกสีฟ้า', en: 'Sky hat',  price: () => TUNING.shop.hatSky,  swatch: '#A7D8FF' },
  // owner 2026-12-18 ("put them in"): the woven straw hat and the leaf set from the starter-outfit design pass, free for everyone for now
  { id: 'straw',         slot: 'hat', th: 'หมวกสาน',   en: 'Straw hat', price: () => 0, swatch: '#EBCB7E' },
  { id: 'leaf',          slot: 'top', th: 'ชุดใบไม้',   en: 'Leaf set',  price: () => 0, swatch: '#6BAF5D' }
];
export const owned = () => { const o = new Set(store.get('fc-owned', [])); WARDROBE.forEach(w => { if (!(w.price() > 0)) o.add(w.id); }); return o; };
export const own = id => { const o = owned(); o.add(id); store.set('fc-owned', [...o]); };
// Gear planned for the dressing room's Gear tab (room-v3/DESIGN.md, owner pick 2026-12-08 "panel like the reference"). Shown locked with
// where it will come from; none can be earned or worn yet (no 3D, no grant). Stats are the design's and live in TUNING.gearItems once built.
export const PLANNED_GEAR = [
  { id: 'bonecap',           slot: 'hat',    set: 'bonebud', th: 'หมวกปุ่มกระดูก',       en: 'Bonecap',            stat: 'LUK +2' },
  { id: 'rib_padding',       slot: 'top',    set: 'bonebud', th: 'เสื้อบุลายซี่โครง',      en: 'Rib Padding',        stat: 'DEF +2' },
  { id: 'knuckle_knees',     slot: 'pants',  set: 'bonebud', th: 'กางเกงสนับข้อกระดูก',   en: 'Knuckle Knees',      stat: 'DODGE +6%' },
  { id: 'bone_petal_shield', slot: 'shield', set: 'bonebud', th: 'โล่กลีบกระดูก',        en: 'Bone Petal Shield',  stat: 'DEF +2' },
  { id: 'ranger_hat',        slot: 'hat',    set: 'ranger',  th: 'หมวกผู้พิทักษ์ป่า',      en: 'Ranger Hat',         stat: 'LUK +1' },
  { id: 'acorn_vest',        slot: 'top',    set: 'ranger',  th: 'เสื้อกั๊กลูกโอ๊ก',        en: 'Acorn Vest',         stat: 'DEF +1' },
  { id: 'sprout_shorts',     slot: 'pants',  set: 'ranger',  th: 'กางเกงต้นกล้า',        en: 'Sprout Shorts',      stat: 'DODGE +5%' },
  { id: 'puddle_boots',      slot: 'shoes',  set: 'ranger',  th: 'รองเท้าบูตลุยแอ่งน้ำ',   en: 'Puddle Boots',       stat: 'SPD +8%' }
];
export const GEAR_FROM = { bonebud: { th: 'ชนะ Bonebud', en: 'Beat Bonebud', short: 'Bonebud' }, ranger: { th: 'ภารกิจผู้พิทักษ์ป่า', en: 'Ranger quests', short: { th: 'พิทักษ์ป่า', en: 'Ranger' } } };
