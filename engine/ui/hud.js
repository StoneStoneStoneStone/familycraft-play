// On-screen interface: profile chip with hearts, goal counter, hint sign, 6-slot hotbar + bag, action
// buttons (jump, dig/hit held, use/place) and view switch, settings. It shows state and forwards taps.
import { ITEMS, HOTBAR, RECIPES } from '../items/items.js';
import { TUNING } from '../data/tuning.js';
import { cards } from '../data/cards.js';
import { BLOCKS, blockMaterials } from '../world/voxel.js';
import * as THREE from 'three';
import { i18n } from '../core/i18n.js';
import { LEVELLED, visualId, levelOf, isCracked, slotItem } from '../items/levels.js';
import { vaultIcon } from '../rooms/dungeon/vault-ui.js';
import { store } from '../core/core.js';
import { profiles, profilesOn, ROLES } from '../data/profiles.js';
import { setNightMode, nightNow } from '../entity/hunters.js';
import { gemIcon } from './dressing-room.js';
import { initBtnSize, apply as applyBtnSize } from './btn-size.js';
import { harvestAction } from '../world/harvest.js';

const SVG = {
  cut_stone: '<svg viewBox="0 0 32 32"><path d="M16 5l10 5v12l-10 5-10-5V10Z" fill="#737A83" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M16 5l10 5-10 5-10-5Z" fill="#9AA1AA"/><path d="M16 15v12l10-5V10Z" fill="#555B63"/><path d="M10 8l8 4M9 17l4 2M19 20l4-2" stroke="#3A1F08" stroke-width="1.3" stroke-linecap="round" opacity=".6"/></svg>',
  ingot_iron: '<svg viewBox="0 0 32 32"><path d="M5 22l5-9h14l4 9Z" fill="#7E8A98" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 13h14l-2 4H11Z" fill="#B9C3CE"/><path d="M5 22h23l-1 3H6Z" fill="#2C3036" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M12 15h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></svg>',
  ingot_copper: '<svg viewBox="0 0 32 32"><path d="M5 22l5-9h14l4 9Z" fill="#A2462A" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 13h14l-2 4H11Z" fill="#E0703F"/><path d="M5 22h23l-1 3H6Z" fill="#7A3420" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M12 15h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></svg>',
  ingot_silver: '<svg viewBox="0 0 32 32"><path d="M5 22l5-9h14l4 9Z" fill="#DDE6F2" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 13h14l-2 4H11Z" fill="#F7FAFF"/><path d="M5 22h23l-1 3H6Z" fill="#8D99A7" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M12 15h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></svg>',
  ingot_gold: '<svg viewBox="0 0 32 32"><path d="M5 22l5-9h14l4 9Z" fill="#E5A92E" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 13h14l-2 4H11Z" fill="#FFD45E"/><path d="M5 22h23l-1 3H6Z" fill="#C88A1C" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M12 15h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></svg>',
  cut_diamond: '<svg viewBox="0 0 32 32"><path d="M9 7h14l5 7-12 13L4 14Z" fill="#53C3D6" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M9 7l3 7h8l3-7Z" fill="#A6EEF5"/><path d="M4 14h8l4 13Z" fill="#2C8796"/><path d="M20 14h8L16 27Z" fill="#3FA9BB"/><path d="M12 14l4 13 4-13" fill="none" stroke="#2C8796" stroke-width="1"/></svg>',
  ore_lucky_kernel: '<svg viewBox="0 0 32 32"><path d="M7 19c-2-6 3-12 10-12 6 0 10 4 9 10-1 6-6 9-11 8-4-1-7-2-8-6Z" fill="#477B4C" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 12c2-3 6-4 9-3" stroke="#A6D670" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M14 15c3-1 6 1 6 4s-3 4-5 3c-2-1-3-5-1-7Z" fill="#FFC94D" stroke="#3A1F08" stroke-width="1.4"/><path d="M8 21c3 3 9 4 14 0" stroke="#264C38" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  plan: '<svg viewBox="0 0 32 32"><path d="M6 5h16l4 4v18H6Z" fill="#A7D8FF" stroke="#3A1F08" stroke-width="2" stroke-linejoin="round"/><path d="M10 21v-7l6-4 6 4v7Z" fill="none" stroke="#FFF8EC" stroke-width="2" stroke-linejoin="round"/><path d="M14 21v-4h4v4" fill="none" stroke="#FFF8EC" stroke-width="2"/></svg>',
  fist: '<svg viewBox="0 0 32 32"><path d="M6 13.2a3.3 3.3 0 0 1 6.4-1.1 3.3 3.3 0 0 1 6.2-.3 3.3 3.3 0 0 1 6.4 1.2c.6 1 1 2.2 1 3.600V20c0 5-3.600 8.500-8.600 8.500h-2.800C9.600 28.500 6 25.300 6 20.500Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12.500 12.200v5.200M18.700 11.900v5.500" fill="none" stroke="#5a3414" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><rect x="8.500" y="17.600" width="15.500" height="6" rx="3" transform="rotate(-6 16 20.600)" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  hand: '<svg viewBox="0 0 32 32"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#5a3414" stroke-width="7.4"><path d="M11 18 9.8 9.5M14.6 17V6.6M18.4 17l.5-10M22 18.5l1.4-8.3M10 22.5 5.8 17.6"/></g><path d="M9 19.5c0-2 2-3.3 7-3.3s7.5 1.3 7.5 3.6c0 5-3 8.2-7.500 8.2S9 24.500 9 19.500Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2"/><g stroke="#fff3d6" stroke-width="3.6"><path d="M11 18 9.8 9.5M14.6 17V6.6M18.4 17l.5-10M22 18.5l1.4-8.3M10.500 22.500 5.8 17.6"/></g></g></svg>',
  apple: '<svg viewBox="0 0 32 32"><path d="M16 10.5c-3-2.5-9.5-1.5-9.5 6C6.5 23 10.5 29 13.5 29c1.2 0 1.6-.8 2.5-.8s1.3.8 2.5.8c3 0 7-6 7-12.5 0-7.5-6.5-8.5-9.5-6Z" fill="#ff4a3d" stroke="#5a1410" stroke-width="2" stroke-linejoin="round"/><path d="M16 10.5C16 7 17.5 4.5 20 3.5" fill="none" stroke="#5a3414" stroke-width="2.4" stroke-linecap="round"/><path d="M17 7.5c2.5-3 6-2.5 7.5-1.5-1.5 3-5 3.5-7.5 1.5Z" fill="#4fcf5e" stroke="#1f6a2c" stroke-width="1.4"/></svg>',
  sword: '<svg viewBox="0 0 32 32"><path d="M28.5 3.5 27 12 14.5 24.5 7.5 17.5 20 5Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/><path d="M6 14.5 17.5 26 15 28.5 3.5 17Z" fill="#e9b949" stroke="#6b4a12" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 22 10 23.5 5.5 28 4 26.5Z" fill="#a8693c" stroke="#5a3414" stroke-width="1.6"/></svg>',
  shovel: '<svg viewBox="0 0 32 32"><path d="M6 27 18 15" stroke="#5a3414" stroke-width="5" stroke-linecap="round"/><path d="M6 27 18 15" stroke="#c98a52" stroke-width="2.6" stroke-linecap="round"/><path d="M17 11.5 21.5 7c2-2 5-.6 5.5.9.5 1.5 1.9 3.5-.1 5.5L22.5 18Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/></svg>',
  axe: '<svg viewBox="0 0 32 32"><path d="M7 28 21 10" stroke="#5a3414" stroke-width="5" stroke-linecap="round"/><path d="M7 28 21 10" stroke="#c98a52" stroke-width="2.6" stroke-linecap="round"/><path d="M17.5 6.5C20 3 26 3 28.5 7.5L22.5 14 16 9.5Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/></svg>',
  rope: '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="17" rx="10" ry="8" fill="none" stroke="#5a3414" stroke-width="6"/><ellipse cx="16" cy="17" rx="10" ry="8" fill="none" stroke="#d9b27a" stroke-width="3.5"/><ellipse cx="16" cy="17" rx="5" ry="3.6" fill="none" stroke="#5a3414" stroke-width="4.5"/><ellipse cx="16" cy="17" rx="5" ry="3.6" fill="none" stroke="#e8c690" stroke-width="2.4"/><path d="M24 22l4 5" stroke="#5a3414" stroke-width="4" stroke-linecap="round"/><path d="M24 22l4 5" stroke="#d9b27a" stroke-width="2" stroke-linecap="round"/></svg>',
  straw: '<svg viewBox="0 0 32 32"><g stroke-linecap="round"><path d="M9 27L14 6M13 27l3-22M17 27l1-21M21 27l-1-21M24 26l-3-20" stroke="#7a4a08" stroke-width="4.2"/><path d="M9 27L14 6M13 27l3-22M17 27l1-21M21 27l-1-21M24 26l-3-20" stroke="#f2c14e" stroke-width="2.4"/></g><path d="M8 17h17" stroke="#5a3414" stroke-width="4.6" stroke-linecap="round"/><path d="M8 17h17" stroke="#b57a4e" stroke-width="2.6" stroke-linecap="round"/></svg>',
  gel: '<svg viewBox="0 0 32 32"><path d="M16 6c5 5 10 9 10 14a10 10 0 0 1-20 0c0-5 5-9 10-14Z" fill="#7fd7ff" stroke="#1f5d80" stroke-width="2" stroke-linejoin="round"/><path d="M11 19a5 5 0 0 1 3-5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
  hoe: '<svg viewBox="0 0 32 32"><path d="M7 28 21 12" stroke="#5a3414" stroke-width="5" stroke-linecap="round"/><path d="M7 28 21 12" stroke="#c98a52" stroke-width="2.6" stroke-linecap="round"/><path d="M17 8.5 25.5 4.5 28 9l-5 3.5-5.5-1.5Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/></svg>',
  can: '<svg viewBox="0 0 32 32"><path d="M8 13h13v12a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3Z" fill="#7fb3d9" stroke="#2a4a66" stroke-width="2" stroke-linejoin="round"/><path d="M21 16 29 9" stroke="#2a4a66" stroke-width="3.4" stroke-linecap="round"/><path d="M11 13a4 4 0 0 1 7 0" fill="none" stroke="#2a4a66" stroke-width="2.4"/><path d="M27 6.5l3-1M28.5 9.5l2.5.8" stroke="#7fd7ff" stroke-width="2" stroke-linecap="round"/></svg>',
  seeds: '<svg viewBox="0 0 32 32"><path d="M9 11c0-3 3-4 7-4s7 1 7 4l2 14a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3Z" fill="#e9c98a" stroke="#6b4a12" stroke-width="2" stroke-linejoin="round"/><path d="M11 11h10" stroke="#6b4a12" stroke-width="2"/><circle cx="14" cy="19" r="1.6" fill="#6b4a12"/><circle cx="18.5" cy="21.5" r="1.6" fill="#6b4a12"/><circle cx="16" cy="24.5" r="1.6" fill="#6b4a12"/><path d="M16 7c-1-3 1-5 4-5-1 2-1 4-4 5Z" fill="#4fcf5e" stroke="#1f6a2c" stroke-width="1.2"/></svg>',
  corn: '<svg viewBox="0 0 32 32"><path d="M17 5c4 1 6 5 5 11l-2 9c-1 3-4 3-5 0l-2-9c-1-6 1-10 4-11Z" fill="#ffc94d" stroke="#7a4a08" stroke-width="2" stroke-linejoin="round"/><path d="M15 10h5M14.5 14h6.5M15 18h5.5M16 22h3.5M17.5 7v17" stroke="#d9952a" stroke-width="1.4" stroke-linecap="round"/><path d="M13 27c-4-2-6-7-5-12 2 3 4 6 6 8M22 27c3-2 5-6 4-10-2 2-3 5-5 7" fill="#6baf5d" stroke="#2f6e28" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  carrot: '<svg viewBox="0 0 32 32"><path d="M20 9c3 0 5 2 4 5L11 28c-1 1-3 0-2-2l7-14c1-2 2-3 4-3Z" fill="#ff8a2a" stroke="#7a3a08" stroke-width="2" stroke-linejoin="round"/><path d="M14 19l2 1M12.5 23l2 1M17 14.5l2 1" stroke="#7a3a08" stroke-width="1.6" stroke-linecap="round"/><path d="M21 8c-1-3 0-5 2-6M23 9c1-3 4-4 6-3M22.5 8.5C24 6 27 6 28 8" fill="none" stroke="#2f9a3c" stroke-width="2.4" stroke-linecap="round"/></svg>',
  pickaxe: '<svg viewBox="0 0 32 32"><path d="M7 28 21 12" stroke="#5a3414" stroke-width="5" stroke-linecap="round"/><path d="M7 28 21 12" stroke="#c98a52" stroke-width="2.6" stroke-linecap="round"/><path d="M6.5 9C12 3 21 2 28 6c-3-.5-7 .2-10.5 3.2L23 15c-3-1-6.5-4-7.5-5.5C12.5 8 9 8.2 6.5 9Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/></svg>'
};
const BOLT = '<svg viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6.2Z"/></svg>';
const BUFF_ICON = {
  swim: '<path d="M3 12q3-4 6 0t6 0 6 0M3 17q3-4 6 0t6 0 6 0" fill="none" stroke="#a6e9ff" stroke-width="2.5" stroke-linecap="round"/><path d="M12 2c1 2 3 4 3 6a3 3 0 1 1-6 0c0-2 2-4 3-6Z" fill="#65cfff"/>',
  nightEyes: '<path d="M2 12q10-13 20 0-10 13-20 0Z" fill="#dbd0ff" stroke="#4b3975" stroke-width="1.5"/><circle cx="12" cy="12" r="4.5" fill="#6651a5"/><circle cx="13" cy="10.5" r="1.5" fill="#fff"/>',
  guard: '<path d="M12 2 21 5v6c0 5-4 9-9 11-5-2-9-6-9-11V5Z" fill="#ee7662" stroke="#742d29" stroke-width="1.5"/><path d="m8 12 3 3 5-6" fill="none" stroke="#fff4d9" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  energy: '<path d="m13.5 2-8.5 11h6l-1.5 9L19 9.5h-6Z" fill="#ffe47a" stroke="#975215" stroke-width="1.5" stroke-linejoin="round"/>'
};
i18n.add({
  th: { buff_swim: 'ว่ายน้ำปลอดภัย', buff_nightEyes: 'มองไกลในความมืด', buff_guard: 'เกราะป้องกัน', buff_energy: 'พลังงานเพิ่ม', buff_until: '{buff} · ถึงพระอาทิตย์ขึ้น',
    seeds: 'เมล็ดแครอท', need_sickle: 'ต้องใช้เคียวเกี่ยวนะ', tree_no_fruit: 'ยังไม่มีผลเลย รออีก {n} คืนนะ', tree_no_fruit_one: 'ยังไม่มีผลเลย รออีก {n} คืนนะ', sickle: 'เคียวไม้', sickle_stone: 'เคียวหิน', sickle_iron: 'เคียวเหล็ก', sickle_copper: 'เคียวทองแดง', sickle_silver: 'เคียวเงิน', sickle_gold: 'เคียวทอง', sickle_diamond: 'เคียวเพชร', crop_days: '{crop} ใช้เวลาปลูกประมาณ {days} วันในชีวิตจริง', did_you_know: 'รู้ไหม?', waterspinach: 'ผักบุ้ง', carrot: 'แครอท', tomato: 'มะเขือเทศ', corn: 'ข้าวโพด',
    seeds_waterspinach: 'เมล็ดผักบุ้ง', seeds_tomato: 'เมล็ดมะเขือเทศ', seeds_corn: 'เมล็ดข้าวโพด' },
  en: { buff_swim: 'Safe swimming', buff_nightEyes: 'Night vision', buff_guard: 'Guard', buff_energy: 'Extra stamina', buff_until: '{buff} · Until sunrise',
    seeds: 'Carrot seeds', need_sickle: 'You need a sickle for this.', tree_no_fruit: 'No apples yet. Come back in {n} nights.', tree_no_fruit_one: 'No apples yet. Come back tomorrow.', sickle: 'Wood sickle', sickle_stone: 'Stone sickle', sickle_iron: 'Iron sickle', sickle_copper: 'Copper sickle', sickle_silver: 'Silver sickle', sickle_gold: 'Gold sickle', sickle_diamond: 'Diamond sickle', crop_days: '{crop} takes about {days} days to grow in real life.', did_you_know: 'Did you know?', waterspinach: 'Water spinach', carrot: 'Carrot', tomato: 'Tomato', corn: 'Corn',
    seeds_waterspinach: 'Water spinach seeds', seeds_tomato: 'Tomato seeds', seeds_corn: 'Corn seeds' }
});
/* special fertiliser and the pull bar (crop harvest Task 3) */
i18n.add({
  th: { fertiliser: 'ปุ๋ยพิเศษ', fert_done: 'โรยปุ๋ยแล้ว แปลงนี้มีโอกาสได้ผักยักษ์', fert_already: 'แปลงนี้โรยปุ๋ยไว้แล้ว', fert_ripe: 'เก็บผักก่อน แล้วค่อยโรยปุ๋ยนะ', pull_hint: 'กดตอนอยู่บนสีทอง', pull_cancel: 'เลิกดึง' },
  en: { fertiliser: 'Special fertiliser', fert_done: 'Fertilised! This plot may grow a giant.', fert_already: 'This plot already has fertiliser.', fert_ripe: 'Pick the crop first, then fertilise.', pull_hint: 'Tap on the gold', pull_cancel: 'Stop pulling' }
});
/* the first-find card (engine/ui/card-popup.js, crop harvest 2026-12-16): part words, slot words, title, button */
i18n.add({
  th: { part_root: 'ราก', part_fruit: 'ผล', part_leafstem: 'ใบและลำต้น', part_seed: 'เมล็ด', card_new: 'ได้การ์ดใหม่!', card_gold: 'ผักยักษ์! การ์ดทอง', card_book: 'เก็บเข้าสมุด',
    card_eat: 'เรากิน “{part}”', card_days: '{n} วัน', card_vit: 'วิต {v}', card_good: 'ประโยชน์', card_rare: 'หายาก', card_know: 'รู้ไหม', card_fert: 'ปุ๋ย', card_giant: '{crop}ยักษ์',
    card_giant_fact: 'ผักยักษ์ได้จากดินที่โรยปุ๋ยพิเศษ ดินดีพืชก็โตดี' },
  en: { part_root: 'Root', part_fruit: 'Fruit', part_leafstem: 'Leaf & stem', part_seed: 'Seed', card_new: 'New card!', card_gold: 'Giant! Gold card', card_book: 'Put in the book',
    card_eat: 'We eat the {part}', card_days: '{n} days', card_vit: 'Vit {v}', card_good: 'Good for you', card_rare: 'Rare', card_know: 'Did you know?', card_fert: 'Fert.', card_giant: 'Giant {crop}',
    card_giant_fact: 'Giant crops come from soil with special fertiliser. Good soil, strong plants.' }
});
const $ = id => document.getElementById(id);

// a little isometric cube drawn with the block's own pixel textures
const cubeCache = {};
function cube(blockId){
  if (cubeCache[blockId]) return cubeCache[blockId];
  const mats = blockMaterials[blockId], c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const img = i => mats[i].map.image, s = 22, cx = 32, top = 8;
  g.setTransform(1, .5, -1, .5, cx, top); g.drawImage(img(2), 0, 0, 16, 16, 0, 0, s, s);
  g.setTransform(1, .5, 0, 1, cx - s, top + s * .5); g.drawImage(img(4), 0, 0, 16, 16, 0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, s, s);
  g.setTransform(1, -.5, 0, 1, cx, top + s); g.drawImage(img(0), 0, 0, 16, 16, 0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, s, s);
  return cubeCache[blockId] = `<img src="${c.toDataURL()}" alt="">`;
}
// painted item pictures (owner 2026-11-27: the drawn icons looked cheap); items without one keep their drawn icon or block cube
const PAINTED = new Set(['apple', 'axe', 'battery_small', 'bed', 'can', 'carrot', 'copper', 'diamond', 'gel', 'hoe', 'iron', 'log', 'pickaxe', 'plan_beaver', 'planks', 'rope', 'seeds', 'shovel', 'silver', 'sword', 'sword_copper', 'sword_diamond', 'sword_gold', 'sword_iron', 'sword_silver', 'sword_stone']);   /* every item icon drawn by GPT (owner 2026-11-27), cut by tools/iconcut.py */
PAINTED.add('bone_bud_bone').add('sword_bone').add('bone').add('bone_meal').add('bone_bundle').add('door').add('window').add('fence').add('gate');
for (const id of ['torch', 'lantern', 'campfire', 'candle']) PAINTED.add(id);   /* the placeable lights, cut from design/mine/img/lights-a.png (owner 2026-12-15) */
PAINTED.add('fertiliser');   /* the GPT sack icon (crop harvest Task 3) */
for (const id of ['waterspinach', 'tomato', 'corn', 'seeds_waterspinach', 'seeds_tomato', 'seeds_corn']) PAINTED.add(id);
for (const [id, it] of Object.entries(ITEMS)) if (it.line && it.mat) PAINTED.add(id);   /* material tier icons, including the watering cans (owner 2026-12-05) */
for (const [id, it] of Object.entries(ITEMS)) if (it.fish || it.bait || it.junk) PAINTED.add(id);   /* fishing (2026-12-10): the painted fish and bait icons (rods come in through line + mat above) */
const FISHING = new Set(Object.entries(ITEMS).filter(([, it]) => it.fish || it.bait || it.junk).map(([id]) => id));   /* premium pass (2026-12-10): the bag shows the same clay icon as the shop and the book (img/fishing/items) */
for (const id of ['cut_stone', 'ingot_iron', 'ingot_copper', 'ingot_silver', 'ingot_gold', 'cut_diamond', 'ore_lucky_kernel']) PAINTED.add(id);   /* forge materials, cut from familycraft-home/art/forge-chips.png by tools/cut_forge_art.py */
// a bag slot's picture: the look of its level (sword Lv3 = the iron sword icon) plus a drawn ★n badge (SPEC 5, Q3-A); cracked items get an ink crack
const CRACK = '<svg class="crack" viewBox="0 0 32 32"><path d="M19 3l-4 8 5 4-6 7 3 7" fill="none" stroke="#3A1F08" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 11l-5 2M14 22l-5 1" fill="none" stroke="#3A1F08" stroke-width="1.6" stroke-linecap="round"/></svg>';
// level badge, star A (owner pick 2026-12-10): a rounded clay star with depth (gradient, under-bevel, highlight) and the number inside
const STAR = 'M20 4.5c1.4 0 2.2 1 2.8 2.3l3 6.2 6.8 1c1.5.2 2.6.8 3 2 .4 1.3-.2 2.4-1.2 3.4l-5 4.8 1.2 6.8c.3 1.5 0 2.7-1.1 3.4-1.1.8-2.3.6-3.6-.1L20 33l-6 3.2c-1.3.7-2.5.9-3.6.1-1.1-.7-1.4-1.9-1.1-3.4l1.2-6.8-5-4.8c-1-1-1.6-2.1-1.2-3.4.4-1.2 1.5-1.8 3-2l6.8-1 3-6.2C17.8 5.5 18.6 4.5 20 4.5Z';
let starDefs = false;
const starGrad = () => { if (starDefs || typeof document === 'undefined') return; starDefs = true;
  const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = '<svg width="0" height="0"><defs><linearGradient id="fcStarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE98A"/><stop offset=".55" stop-color="#FFC94D"/><stop offset="1" stop-color="#F0A21E"/></linearGradient></defs></svg>';
  (document.body || document.documentElement).appendChild(d); };
export const lvBadge = lv => { if (!(lv > 0)) return ''; starGrad();
  return `<b class="lvb" aria-label="Lv ${lv}"><svg viewBox="0 0 40 40"><path d="${STAR}" fill="#B8741A" transform="translate(0 2)"/><path d="${STAR}" fill="url(#fcStarG)" stroke="#3A1F08" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="15.5" cy="15" rx="4" ry="2.4" fill="#fff" opacity=".75" transform="rotate(-28 15.5 15)"/><circle cx="23" cy="11.5" r="1.3" fill="#fff" opacity=".7"/></svg><i>${lv}</i></b>`; };
// the tile behind a levelled item is its material (owner 2026-12-10: no glow, the colour is the background): light top-left face, darker bottom
const MAT_BG = ['#CDBFAE', '#E3AD72', '#9AA1AA', '#B9C3CE', '#E0703F', '#DDE6F2', '#FFD45E', '#7FD9E6'];
const mix = (a, b, t) => '#' + [1, 3, 5].map(k => Math.round(parseInt(a.substr(k, 2), 16) * (1 - t) + parseInt(b.substr(k, 2), 16) * t).toString(16).padStart(2, '0')).join('');
export const matBg = lv => { const c = MAT_BG[lv] || MAT_BG[0]; return `<i class="mbg" style="background:linear-gradient(160deg,${mix(c, '#FFFFFF', .55)} 0,${c} 55%,${mix(c, '#3A1F08', .3)} 100%)"></i>`; };
export const slotIcon = s => !s ? '' : LEVELLED.has(s.id) ? matBg(levelOf(s)) + iconOf(visualId(s.id, levelOf(s))) + lvBadge(levelOf(s)) + (isCracked(s) ? CRACK : '') : iconOf(s.id);
export const iconOf = id => { if (PAINTED.has(id)) return `<img class="pic" src="${new URL(FISHING.has(id) ? `../../img/fishing/items/${id}.png` : `../../img/items/${id}.png`, import.meta.url).href}" alt="${id === 'bone_bud_bone' || id === 'sword_bone' || ITEMS[id]?.crop || ITEMS[id]?.food?.buff ? i18n.t(id) : ''}" draggable="false">`; const it = ITEMS[id]; return it && it.look !== undefined ? cube(it.look) : it && it.place !== undefined ? cube(it.place) : (SVG[id] || SVG.hand); };

// a sign shows one short page at a time: "|" marks pages by hand, otherwise sentences, then words packed up to a page length (Thai lines are denser)
export function signPages(text, lang){ const max = lang === 'th' ? 46 : 64; text = String(text);
  const bits = text.includes('|') ? text.split('|') : text.split(/(?<=[.!?])\s+/);
  const out = []; for (let b of bits){ b = b.trim(); if (!b) continue; if (b.length <= max){ out.push(b); continue; }
    let cur = ''; for (const w of b.split(' ')){ if (cur && (cur + ' ' + w).length > max){ out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } if (cur) out.push(cur); }
  return out.length ? out : [text]; }
export class Hud {
  constructor(game){
    this.g = game; if (game._coinOff) game._coinOff(); game._coinOff = game.bus.on('coins', e => game.hud && game.hud.coins(e)); queueMicrotask(() => this.coins());
    this.bar = $('bar'); this.heartsEl = $('hearts'); this.bagEl = $('bagGrid');
    for (let i = 0; i < HOTBAR; i++){ const d = document.createElement('div'); d.className = 'slot'; d.onclick = () => game.inv.select(i); this.bar.appendChild(d); }
    const bagBtn = document.createElement('div'); bagBtn.className = 'slot bagbtn'; bagBtn.id = 'bBag'; bagBtn.innerHTML = '<svg viewBox="0 0 32 32"><path d="M8 11h16l1.5 16h-19Z" fill="#c98a52" stroke="#4a2a0e" stroke-width="2" stroke-linejoin="round"/><path d="M12 11V9a4 4 0 0 1 8 0v2" fill="none" stroke="#4a2a0e" stroke-width="2.2"/><path d="M11 17h10" stroke="#ffd76b" stroke-width="2.4" stroke-linecap="round"/></svg>';
    bagBtn.onclick = () => this.bag(true); bagBtn.hidden = true; bagBtn.style.display = 'none'; this.bar.appendChild(bagBtn);   // the bag now opens from the round button beside the main one
    const vitals = document.createElement('div'); vitals.className = 'heartRow';
    this.heartsEl.replaceWith(vitals); vitals.append(this.heartsEl);
    this.buffEl = document.createElement('span'); this.buffEl.className = 'foodBuff';
    this.buffEl.hidden = true; this.buffEl.setAttribute('role', 'img'); vitals.append(this.buffEl);
    this.heartsEl.innerHTML = '<i></i><u></u>'; this.heartsEl.classList.add('hpStrip'); $('stam').innerHTML = '<i></i><u></u>';   /* HP is a red strip like the stamina strip (owner 2026-12-16: no hearts) */
    if (!document.getElementById('hdefs')) document.body.insertAdjacentHTML('beforeend', '<svg id="hdefs" width="0" height="0" style="position:absolute"><defs><linearGradient id="halfHeart"><stop offset=".5" stop-color="#ff3f4d"/><stop offset=".5" stop-color="#5a3a2a"/></linearGradient></defs></svg>');
    const cr = document.createElement('div'); cr.className = 'slot bagbtn'; cr.id = 'bCraft'; cr.innerHTML = '<svg viewBox="0 0 32 32"><path d="M6 26 17 15" stroke="#4a2a0e" stroke-width="5" stroke-linecap="round"/><path d="M6 26 17 15" stroke="#c98a52" stroke-width="2.6" stroke-linecap="round"/><path d="M14.5 8.5 20 3l9 9-5.5 5.5Z" fill="#fff3d6" stroke="#5a3414" stroke-width="2" stroke-linejoin="round"/></svg>'; cr.onclick = () => this.craft(true); this.bar.appendChild(cr);
    game.bus.on('inv', e => { this.slots(); if (e.gained > 0 && e.slot >= 0) this.bump(e.slot); });
    const setP = $('set'); $('gear').onclick = () => setP.classList.add('on'); $('setX').onclick = () => setP.classList.remove('on');
    setP.addEventListener('pointerdown', e => { if (e.target === setP) setP.classList.remove('on'); });
    $('lTh').onclick = () => { i18n.set('th'); game.track('setting_change', { key: 'lang', value: 'th' }); }; $('lEn').onclick = () => { i18n.set('en'); game.track('setting_change', { key: 'lang', value: 'en' }); };
    const vibration = $('vibrationSetting');
    vibration.checked = store.get('fc-vibration', true);
    vibration.onchange = () => store.set('fc-vibration', vibration.checked); const headName = $('headNameSetting'); if (headName){ headName.checked = store.get('fc-head-name', true); headName.onchange = () => { store.set('fc-head-name', headName.checked); game.track('setting_change', { key: 'headName', value: headName.checked }); }; }
    document.querySelectorAll('#nightMode button').forEach(b => { if (b.dataset.v === 'hard') b.hidden = !TUNING.night.hardOn; b.onclick = () => { setNightMode(b.dataset.v); game.track && game.track('setting_change', { key: 'night', value: b.dataset.v }); this.syncSet(); }; });   /* night hunters (owner 2026-12-16): the host's choice rules a shared game */
    $('sOn').onclick = () => { game.sound.set(true); this.syncSet(); }; $('sOff').onclick = () => { game.sound.set(false); this.syncSet(); };
    document.querySelectorAll('#skins button').forEach(b => b.onclick = () => this.skin(b.dataset.s));
    this.skin((location.search.match(/skin=([abc])/) || [])[1] || store.get('fc-skin', 'c'));
    initBtnSize((part, k) => game.track('setting_change', { key: part === 'joy' ? 'btn_size_joy' : 'btn_size_act', value: k }));   /* touch-button size per player (owner pick A 2026-12-16) */
    i18n.onChange(() => { this.syncSet(); this.who(); this.buff(); });
    const dressOn = profilesOn(), db = $('dressBtn'); db.hidden = !dressOn; const sw = document.querySelector('#who .swap'); if (sw) sw.hidden = dressOn; db.onclick = e => { e.stopPropagation(); game.openDress && game.openDress(); };   /* the dressing room opens from the player card (owner pick A) */
    $('who').onclick = () => dressOn ? game.openDress && game.openDress() : game.nextAvatar();
    $('bView').onclick = () => game.toggleView();
    $('craftX').onclick = () => this.craft(false); $('craftP').addEventListener('pointerdown', e => { if (e.target === $('craftP')) this.craft(false); });
    /* volume sliders (owner 2026-12-05): music and sound effects separately; 0-100 on screen, 0-1 saved */
    const vol = (id, get, set, key) => { const r = $(id), n = $(id + 'N'), show = () => { n.textContent = r.value + '%'; }; r.value = Math.round(get() * 100); show(); r.oninput = () => { set(r.value / 100); show(); }; r.onchange = () => game.track('setting_change', { key, value: +r.value }); };
    vol('sVol', () => game.sound.volume(), v => game.sound.setVolume(v), 'sfx_vol'); vol('mVol', () => game.music.volume(), v => game.music.setVolume(v), 'music_vol');
    $('mOn').onclick = () => { game.music.set(true); this.syncSet(); }; $('mOff').onclick = () => { game.music.set(false); this.syncSet(); };
    /* Graphics: art style (Classic / Soft painted) and quality; engine/fx/softlook.js applies them at once and saves them */
    document.querySelectorAll('#gfxStyle button').forEach(b => b.onclick = () => { if (!game.look) return; game.look.setStyle(b.dataset.v); this.syncSet(); game.track('setting_change', { key: 'gfx_style', value: b.dataset.v }); });
    document.querySelectorAll('#gfxQ button').forEach(b => b.onclick = () => { if (!game.look) return; game.look.setQuality(b.dataset.v); this.syncSet(); game.track('setting_change', { key: 'gfx_quality', value: b.dataset.v }); });
    $('bagX').onclick = () => this.bag(false); $('bagXT').onclick = () => this.bag(false); $('bagP').addEventListener('pointerdown', e => { if (e.target === $('bagP')) this.bag(false); });
    this.slots(); this.syncSet(); this.view(game.cam ? game.cam.mode : 'third');
  }
  skin(k){ document.body.classList.remove('skin-a', 'skin-b', 'skin-c'); document.body.classList.add('skin-' + k); store.set('fc-skin', k); document.querySelectorAll('#skins button').forEach(b => b.classList.toggle('on', b.dataset.s === k)); }
  syncSet(){ const nm = nightNow().name; document.querySelectorAll('#nightMode button').forEach(b => b.classList.toggle('on', b.dataset.v === nm)); $('lTh').classList.toggle('on', i18n.lang === 'th'); $('lEn').classList.toggle('on', i18n.lang === 'en'); $('sOn').classList.toggle('on', this.g.sound.on); $('sOff').classList.toggle('on', !this.g.sound.on); $('mOn').classList.toggle('on', this.g.music.on); $('mOff').classList.toggle('on', !this.g.music.on);
    const L = this.g.look; if (L){ document.querySelectorAll('#gfxStyle button').forEach(b => b.classList.toggle('on', b.dataset.v === L.style)); document.querySelectorAll('#gfxQ button').forEach(b => b.classList.toggle('on', b.dataset.v === L.q)); } }
  slotHtml(s){ if (!s) return ''; const it = slotItem(s), k = it.dur && s.d !== undefined ? s.d / it.dur : 1, warn = k <= TUNING.upgrade.durability.warnFraction;
    const bar = k < 1 ? `<i class="dur"><u style="width:${Math.max(4, k * 100).toFixed(0)}%;background:${warn ? '#F08A24' : k > .5 ? '#6BCB4F' : k > .2 ? '#FFC94D' : '#E5484D'}"></u></i>` : '';   // wear bar, shown once used; orange near cracking (SPEC 2c)
    return slotIcon(s) + (it.stack > 1 ? `<b class="n">${s.n}</b>` : '') + bar; }
  slots(){
    const inv = this.g.inv;
    for (let i = 0; i < HOTBAR; i++){ const c = this.bar.children[i]; c.innerHTML = this.slotHtml(inv.slots[i]); c.classList.toggle('on', i === inv.sel); c.classList.toggle('none', !inv.slots[i]); }
    this.mainButton(); this.ring();
    if ($('bagP').classList.contains('on')) this.drawBag(); if ($('craftP').classList.contains('on')) this.drawCraft();
  }
  // one main button whose picture follows what is held (owner, 2026-11-26): hammer = digging tools, sword = weapons, hand = nothing,
  // watering can = watering, box = things you place, sprout = seeds, apple = food. The pictures are painted buttons in img/ui/b/.
  // Crop harvest (2026-12-16): at a ripe crop the harvest resolver wins: a hand at a carrot or tomato, a sickle at corn when one is held.
  // Called on every bag change and every frame (player.update), so it follows the aim.
  mainButton(){ const g = this.g, it = g.inv.item, reap = g.player && !g.player.mobInReach() ? harvestAction(g.player).kind : null;   /* a critter in melee reach: combat keeps the button (Task 1 review) */
    const held = it.kind === 'rod' ? 'rod' : it.melee && !it.tool ? 'sword' : it.tool ? 'hammer' : it.farm === 'water' ? 'water' : it.farm === 'plant' || it.farm === 'fert' ? 'sprout' : it.food ? 'apple' : it.place !== undefined ? 'box' : 'hand';
    const kind = reap === 'sickle' ? 'sickle' : reap === 'hand' || reap === 'giant' || reap === 'shake' ? 'hand' : held;
    const m = $('bMine'); if (m.dataset.kind !== kind){ m.dataset.kind = kind; m.innerHTML = ''; m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); this.ring(m); }
    this.mainUses = !!reap || ['water', 'sprout', 'apple', 'box', 'rod'].includes(held); }   // these act once per press (harvest, place, plant, water, eat, cast the rod); the rest dig or hit while held
  // the ring round the main button (owner pick A 2026-12-16): a can's water in blue; for anything else that wears out (tools,
  // swords, rods) the wear left in green / yellow / red once it has been used; nothing for items that never run out
  ring(m = $('bMine')){ let r = $('actRing'); if (!r){ r = document.createElement('i'); r.id = 'actRing'; } if (r.parentNode !== m) m.appendChild(r);
    const inv = this.g.inv, s = inv.slots[inv.sel], it = s && slotItem(s), w = inv.water(); let k = null, c = '';
    if (w){ k = w.w / w.cap; c = '#3fb6ff'; r.dataset.kind = 'water'; }
    else if (it && it.dur && s.d !== undefined && s.d < it.dur){ k = s.d / it.dur; c = k > .5 ? '#6BCB4F' : k > .2 ? '#FFC94D' : '#E5484D'; r.dataset.kind = 'wear'; }
    r.hidden = k === null; if (k !== null){ r.style.setProperty('--k', k.toFixed(3)); r.style.setProperty('--c', c); r.style.setProperty('--fill', (w && this.filling ? TUNING.can.fillSec : .25) + 's'); }
    m.classList.toggle('dry', !!w && w.w <= 0); this.filling = false; }
  // facing water with a can that is not full: a small "Fill" tag sits over the main button
  fillChip(on){ const m = $('bMine'); let f = $('fillChip'); if (!on){ if (f) f.hidden = true; return; } if (!f){ f = document.createElement('b'); f.id = 'fillChip'; } if (f.parentNode !== m) m.appendChild(f);
    const tx = i18n.t('can_fill'); if (f.textContent !== tx) f.textContent = tx; f.hidden = false; }
  // the can is full: the ring fills up over fillSec and a word pops up over the player
  canFull(){ const e = document.createElement('div'); e.className = 'canPop'; e.textContent = i18n.t('can_full'); document.body.appendChild(e); setTimeout(() => e.remove(), 1300); }
  bag(open){ $('bagP').classList.toggle('on', open); if (open){ this.pick = null; this.drawBag(); this.bagRail(); } }
  /* the bag's own scroll rail (owner 2026-12-10: phones hide the browser scrollbar): shows how far down you are, drag it or tap it to scroll */
  bagRail(){ const G = $('bagGrid'), R = $('bagRail'), T = $('bagThumb'); if (!G || !R) return;
    const sync = () => { const over = G.scrollHeight - G.clientHeight; R.classList.toggle('off', over <= 2); if (over <= 2) return;
      const h = Math.max(28, R.clientHeight * G.clientHeight / G.scrollHeight); T.style.height = h + 'px'; T.style.top = (R.clientHeight - h) * G.scrollTop / over + 'px'; };
    if (!this.bagRailOn){ this.bagRailOn = true; G.addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync);
      const go = e => { const r = R.getBoundingClientRect(), h = T.offsetHeight, u = Math.min(1, Math.max(0, (e.clientY - r.top - h / 2) / Math.max(1, r.height - h))); G.scrollTop = u * (G.scrollHeight - G.clientHeight); };
      R.addEventListener('pointerdown', e => { e.preventDefault(); R.setPointerCapture(e.pointerId); go(e); R.onpointermove = go; });
      R.addEventListener('pointerup', () => { R.onpointermove = null; }); R.addEventListener('pointercancel', () => { R.onpointermove = null; }); }
    requestAnimationFrame(sync); }
  drawBag(){
    const inv = this.g.inv, el = this.bagEl; el.innerHTML = '';
    inv.slots.forEach((s, i) => { const d = document.createElement('div'); d.className = 'slot' + (i < HOTBAR ? ' hot' : '') + (i === this.pick ? ' on' : ''); d.innerHTML = this.slotHtml(s);
      d.onclick = () => { if (this.pick === null || this.pick === undefined){ this.pick = i; } else { if (this.pick !== i) inv.swap(this.pick, i); this.pick = null; } this.drawBag(); };
      el.appendChild(d); if (i === HOTBAR - 1){ const br = document.createElement('div'); br.className = 'bagsep'; el.appendChild(br); } });
  }
  craft(open){ $('craftP').classList.toggle('on', open); if (open) this.drawCraft(); }
  drawCraft(){
    const inv = this.g.inv, el = $('craftList'); el.innerHTML = '';
    RECIPES.forEach(r => { if (Object.keys(r.need).some(i => ITEMS[i] && ITEMS[i].rare && !inv.count(i))) return;   // recipes needing a material not found yet stay hidden
      if (r.needsCard && !cards.has(r.needsCard)) return;
      const ok = inv.canCraft(r), d = document.createElement('button'); d.className = 'recipe' + (ok ? ' ok' : '');
      d.innerHTML = `<span class="out">${iconOf(visualId(r.out, 0))}${r.n > 1 ? `<b class="n">${r.n}</b>` : ''}</span><span class="eq">=</span>` + Object.entries(r.need).map(([id, n]) => `<span class="ing ${inv.count(id) >= n ? 'have' : 'miss'}">${iconOf(id)}<b class="n">${inv.count(id) >= n ? n : inv.count(id) + '/' + n}</b></span>`   /* enough: just the amount it uses, on green; short: have/need on red (bug 2026-12-17: '8/3' puzzled kids) */).join('');
      d.onclick = () => { if (inv.craft(r)){ this.g.sound.play('star'); this.g.track('craft', { item: r.out, n: r.n }); this.drawCraft(); } else { this.g.sound.play('no'); d.classList.remove('no'); void d.offsetWidth; d.classList.add('no'); } };
      el.appendChild(d); });
  }
  stamina(sp, max){ const k = Math.max(0, sp / max); $('stam').firstChild.style.width = $('stam').lastChild.style.width = (k * 100).toFixed(1) + '%'; $('stam').classList.toggle('low', k < .25); $('stam').classList.toggle('empty', sp <= 0); }
  fade(mid){ const f = $('fade'); f.classList.add('on'); setTimeout(() => { mid && mid(); setTimeout(() => f.classList.remove('on'), 600); }, 900); }
  bump(i){ const c = this.bar.children[i]; if (!c) return; c.classList.remove('got'); void c.offsetWidth; c.classList.add('got'); }
  shake(i){ const c = i === undefined ? this.bar : this.bar.children[i]; if (!c) return; c.classList.remove('no'); void c.offsetWidth; c.classList.add('no'); }
  hearts(hp, max){ const was = this.hpWas; this.hpWas = hp; const k = Math.max(0, Math.min(1, hp / (max || 1))), w = (k * 100).toFixed(1) + '%', el = this.heartsEl;
    el.firstChild.style.width = el.lastChild.style.width = w;   /* the pale <u> trail drains a moment later (css/wood.css), like stamina */
    el.classList.toggle('low', k <= .25); if (was !== undefined && was !== hp){ const c = hp < was ? 'lost' : 'gain'; el.classList.remove('lost', 'gain'); void el.offsetWidth; el.classList.add(c); clearTimeout(this.hpFx); this.hpFx = setTimeout(() => el.classList.remove(c), 700); } }
  /* the player's own name floats above the head (owner 2026-12-15: name only, no bars); a switch in settings turns it off */
  headTag(){ const g = this.g, e = this.headEl || (this.headEl = Object.assign(document.createElement('div'), { className: 'headtag' })); if (!e.isConnected) document.body.appendChild(e);
    const P = g.player && g.player.body, show = P && store.get('fc-head-name', true) && !g.talking && !g.dressing && !g.fp; if (!show){ e.style.display = 'none'; return; }
    const v = new THREE.Vector3(P.x, P.y + (P.h || 1.6) + .12, P.z).project(g.camera); if (v.z > 1){ e.style.display = 'none'; return; }
    const nm = $('whoName').textContent; if (e.textContent !== nm) e.textContent = nm; e.style.display = '';
    e.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`; }
  // a picked-up item flies from where it was in the world to its hotbar slot, then the slot bumps
  fly(id, pos, slot){ const c = this.bar.children[slot]; if (!c || slot < 0 || slot >= HOTBAR) return; const v = pos.clone().project(this.g.camera), r = c.getBoundingClientRect(), e = document.createElement('div');
    e.className = 'flyitem'; e.innerHTML = iconOf(id); const x0 = (v.x * .5 + .5) * innerWidth, y0 = (-v.y * .5 + .5) * innerHeight; e.style.transform = `translate(${x0}px,${y0}px) translate(-50%,-50%) scale(1.2)`; document.body.appendChild(e);
    requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transform = `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px) translate(-50%,-50%) scale(.7)`; e.style.opacity = '.85'; }));
    setTimeout(() => { e.remove(); this.bump(slot); }, 380); }
  hurt(){ this.heartsEl.classList.remove('hit'); void this.heartsEl.offsetWidth; this.heartsEl.classList.add('hit'); $('hurt').classList.add('on'); setTimeout(() => $('hurt').classList.remove('on'), 120); }
  who(){ applyBtnSize(); const d = this.g.player.avatar; if (!d) return; const p = profilesOn() && profiles.active(), on = p && ROLES[p.role].base() === d.id;
    $('whoName').textContent = on ? profiles.label(p, i18n.lang) : d[i18n.lang]; $('faceImg').src = on ? ROLES[p.role].pic : 'img/face-' + d.id + '.png';
    const db = $('dressBtn'); if (db && !db.hidden) db.innerHTML = gemIcon('hanger') + `<span>${i18n.lang === 'en' ? 'Dress up' : 'แต่งตัว'}</span>`; }
  view(mode){ document.body.classList.toggle('fp', mode === 'first'); }
  goal(text){ $('goalN').textContent = text; $('stars').style.display = text ? 'flex' : 'none'; document.body.classList.toggle('goal-on', !!text); }
  // coin counter: counts up a little at a time and bounces when coins come in; shakes when there are not enough
  coins(e){ const el = $('coins'), nEl = $('coinN'); if (!el) return; const to = e ? e.n : this.g.coins.get();
    if (e && e.short){ el.classList.remove('short'); void el.offsetWidth; el.classList.add('short'); this.g.sound.play('no'); return; }
    cancelAnimationFrame(this.coinRaf); const from = this.coinShown ?? to; this.coinShown = to;
    if (!e || from === to){ nEl.textContent = to; return; }
    if (e.delta > 0){ el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); this.g.sound.play('star'); }
    const t0 = performance.now(), dur = Math.min(1200, 300 + Math.abs(to - from) * 40);
    const step = now => { const k = Math.min(1, (now - t0) / dur), v = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); nEl.textContent = v; if (k < 1) this.coinRaf = requestAnimationFrame(step); };
    this.coinRaf = requestAnimationFrame(step); }
  buff(){
    const buff = this.g.player?.buff, el = this.buffEl;
    el.hidden = !buff;
    if (!buff){ this.buffLabel = null; return; }
    const label = i18n.t('buff_until', { buff: i18n.t('buff_' + buff.id) });
    if (label !== this.buffLabel){
      this.buffLabel = label; el.title = label; el.setAttribute('aria-label', label);
      el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${BUFF_ICON[buff.id]}</svg>
        <svg class="buffSun" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="8" fill="#553417" stroke="#997750" stroke-width="2"/>
          <circle class="buffArc" cx="10" cy="10" r="8" pathLength="1" fill="none" stroke="#ffe191" stroke-width="2" transform="rotate(-90 10 10)"/>
          <circle cx="10" cy="10" r="2.5" fill="#ffd46e"/><path d="M10 5v1m0 8v1m-5-5h1m8 0h1m-8.5-3.5.7.7m5.6 5.6.7.7m0-7-.7.7m-5.6 5.6-.7.7" stroke="#ffd46e" stroke-linecap="round"/>
        </svg>`;
      this.buffArc = el.querySelector('.buffArc');
    }
    this.buffArc.setAttribute('stroke-dasharray', (this.g.day.hoursUntil(buff.until) / 24).toFixed(3) + ' 1');
  }
  cropCard(id, opts){ this.g.discover(id, opts); }   /* the first find of a crop: the lift and the teaching card (engine/ui/card-popup.js), no longer a say-box */
  /* Owner 2026-12-08 (sign design C): a cream card with dark text; optional topic icon that pops up on the left
     (no circle) and an optional heading on its own brown tag with white text. */
  setDungeonGoal(text){
    if (text === this.dungeonGoal) return;
    this.dungeonGoal = text;
    const h = $('hint');
    if (text || h.dataset.vaultGoal === 'true') this.restoreDungeonGoal();
  }
  restoreDungeonGoal(){
    if (this.dungeonGoal){
      this.say(this.dungeonGoal);
      $('hint').dataset.vaultGoal = 'true';
    } else { clearInterval(this.pageT); $('hint').style.opacity = 0; }
  }
  say(text, ms = 0, { icon, title, plain, fact } = {}){ if (!text){ if (performance.now() < (this.holdUntil || 0)) return; return this.hideHint(); }   /* empty = no sign, never a bare plank; but a goal refresh with no goal never cuts a timed message (rain sign, fun fact) short: it ends by itself */
    const h = $('hint'), parts = [];
    if (this.g.room?.journal){
      this.g.room.journal.hint = text;
      clearTimeout(this.sayT);
      if (ms) this.sayT = setTimeout(() => this.clearMessage(), ms);
      return;
    }
    if (icon){ const im = document.createElement('img'); im.className = 'hIcon'; im.src = icon; im.alt = ''; parts.push(im); }
    if (title){ const hd = document.createElement('span'); hd.className = 'hHead'; hd.textContent = title; parts.push(hd); }
    // long text is shown a short sentence at a time (owner 2026-12-17: split it so it stays short and never runs into the HUD)
    const pages = signPages(text, i18n.lang), tx = document.createElement('span'); tx.className = 'hTxt'; tx.textContent = pages[0]; parts.push(tx);
    h.replaceChildren(...parts); h.classList.toggle('hasIcon', !!icon); h.classList.toggle('hasHead', !!title); h.classList.toggle('noRope', !!plain); h.classList.toggle('fact', !!fact);   /* plain: a character calling out, a sign with no hanging ropes (owner 2026-12-09) */ h.style.opacity = 1;
    clearTimeout(this.sayT); clearInterval(this.pageT); this.fitSign();
    const per = ms ? Math.max(3200, ms / pages.length) : 4500; let i = 0;
    if (pages.length > 1) this.pageT = setInterval(() => { i = (i + 1) % pages.length; if (ms && i === 0) return clearInterval(this.pageT); tx.textContent = pages[i]; this.fitSign(); }, per);
    this.holdUntil = ms ? performance.now() + Math.max(ms, per * pages.length) : 0;
    if (ms) this.sayT = setTimeout(() => { clearInterval(this.pageT); this.restoreDungeonGoal(); }, ms > per * pages.length ? ms : per * pages.length);
    this.watchSign(); }
  hideHint(ms = 0){ this.holdUntil = 0; clearTimeout(this.sayT); this.sayT = setTimeout(() => { clearInterval(this.pageT); this.restoreDungeonGoal(); }, ms); }
  // keep the sign in the free gap between the left HUD (player card) and the right HUD (coins, clock, map), and below them when the gap is too small
  fitSign(){ const h = $('hint'); if (!h) return; this.fitKey = innerWidth + 'x' + innerHeight + document.body.classList.contains('talking'); if (document.body.classList.contains('talking')) return;   /* the HUD is hidden while talking: measure after, watchSign refits */ for (const k of ['max-width', 'left', 'top']) h.style.removeProperty(k);
    const vw = innerWidth, M = 10, obs = ['pcard', 'coins', 'stars', 'clock', 'set', 'gear', 'togChip'].map(id => $(id)).concat([...document.querySelectorAll('.mm-mini,.mm-tucked')])
      .filter(e => e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0').map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const r0 = h.getBoundingClientRect(), band = obs.filter(r => r.top < r0.bottom + 40 && r.bottom > r0.top);
    let L = M, R = vw - M; for (const r of band){ if (r.left + r.width / 2 < vw / 2) L = Math.max(L, r.right + M); else R = Math.min(R, r.left - M); }
    const icon = h.querySelector('.hIcon'), pad = icon ? Math.max(0, r0.left - icon.getBoundingClientRect().left) : 0;   // the fact bulb hangs off the card's left edge
    L += pad;
    if (R - L >= 240){ h.style.setProperty('max-width', (R - L) + 'px', 'important'); h.style.setProperty('left', ((L + R) / 2 - pad / 2) + 'px', 'important'); return; }
    const low = Math.max(...obs.filter(r => r.top < 160).map(r => r.bottom), 0) + M;   // no room beside them: drop under the top HUD row
    h.style.setProperty('top', low + 'px', 'important'); h.style.setProperty('max-width', (vw * .7) + 'px', 'important'); }
  // name tags floating over islanders and players hide while the sign covers them
  watchSign(){ clearInterval(this.watchT); const h = $('hint');
    const tick = () => { const on = h && +getComputedStyle(h).opacity > .05; if (on && this.fitKey !== innerWidth + 'x' + innerHeight + document.body.classList.contains('talking')) this.fitSign();   /* phone turned, window resized or a dialog closed */ const r = on && h.getBoundingClientRect();
      for (const t of document.querySelectorAll('.npc-tag,.nametag')){ const q = t.getBoundingClientRect(); t.classList.toggle('under-sign', !!(on && q.width && q.left < r.right + 12 && q.right > r.left - 12 && q.top < r.bottom + 12 && q.bottom > r.top - 12)); }
      if (!on && !document.body.classList.contains('talking')){ clearInterval(this.watchT); for (const t of document.querySelectorAll('.under-sign')) t.classList.remove('under-sign'); } };
    tick(); this.watchT = setInterval(tick, 250); }
}
