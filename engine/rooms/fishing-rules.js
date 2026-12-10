// Fishing rules (pure numbers and rolls, no rendering): the real-animal table, bait, rod power, tap window.
// Every number lives in TUNING.fishing so the back office (admin.html) can change it.
import { TUNING } from '../data/tuning.js';

const T = () => TUNING.fishing;

// 12 real animals, 3 per habitat: easy ('both' = any time), a day animal and a night animal (the hard ones).
// `sell` is a getter so admin edits to TUNING.fishing.sell<Id> apply at once.
const ROWS = [
  ['mackerel', 'ปลาทู', 'Indian Mackerel', 'sea', 'both', 1, 'sellMackerel',
    'ปลาทูว่ายเป็นฝูงใหญ่ ยิ่งอยู่ด้วยกันมาก ก็ยิ่งปลอดภัย', 'Swims in huge schools; many fish together are safer.'],
  ['puffer', 'ปลาปักเป้า', 'Pufferfish', 'sea', 'day', 4, 'sellPuffer',
    'ตกใจเมื่อไหร่ ก็อมน้ำจนพองเป็นลูกบอลมีหนาม', 'Gulps water to blow up into a spiky ball when scared.'],
  ['squid', 'หมึกกล้วย', 'Squid', 'sea', 'night', 5, 'sellSquid',
    'มี 8 แขนกับหนวดยาว 2 เส้น พ่นหมึกหนี และชอบมาหาแสงไฟตอนกลางคืน', '8 arms + 2 long tentacles; squirts ink to escape; comes to light at night.'],
  ['barb', 'ปลาตะเพียน', 'Silver Barb', 'creek', 'both', 1, 'sellBarb',
    'อยู่รวมกันเป็นกลุ่มในน้ำไหล และกินพืชน้ำ', 'Lives in groups in flowing water and eats water plants.'],
  ['perch', 'ปลาหมอ', 'Climbing Perch', 'creek', 'day', 3, 'sellPerch',
    'หายใจด้วยอากาศได้ และดิ้นข้ามบกไปหาบ่อใหม่ได้', 'Breathes air and can wriggle over land to another pond.'],
  ['catfish', 'ปลาดุก', 'Walking Catfish', 'creek', 'night', 4, 'sellCatfish',
    'หนวดของปลาดุกใช้สัมผัสและรับรสอาหารในน้ำมืด', 'Its whiskers feel and taste food in dark water.'],
  ['tilapia', 'ปลานิล', 'Nile Tilapia', 'pond', 'both', 2, 'sellTilapia',
    'แม่ปลาอมไข่และลูกปลาไว้ในปากให้ปลอดภัย', 'The mother keeps her eggs and babies safe in her mouth.'],
  ['snakehead', 'ปลาช่อน', 'Striped Snakehead', 'pond', 'day', 3, 'sellSnakehead',
    'ขึ้นมาฮุบอากาศเหนือน้ำ และพ่อแม่ช่วยกันเฝ้าลูก', 'Comes up to gulp air; both parents guard their babies.'],
  ['eel', 'ปลาไหลนา', 'Swamp Eel', 'pond', 'night', 4, 'sellEel',
    'แทบไม่มีครีบ ซ่อนในโคลนตอนกลางวัน แล้วออกล่าตอนกลางคืน', 'Almost no fins; hides in mud by day and hunts at night.'],
  ['mullet', 'ปลากระบอก', 'Mullet', 'mouth', 'both', 2, 'sellMullet',
    'กรองอาหารเล็กๆ จากโคลน และชอบกระโดดพ้นน้ำ', 'Sifts tiny food from mud and often leaps out of the water.'],
  ['mudskipper', 'ปลาตีน', 'Mudskipper', 'mouth', 'day', 3, 'sellMudskipper',
    'เดินบนโคลนด้วยครีบ และหายใจผ่านผิวหนังได้', 'Walks on mud with its fins and breathes through its skin.'],
  ['mudcrab', 'ปูทะเล', 'Mud Crab', 'mouth', 'night', 5, 'sellMudcrab',
    'เดินด้านข้าง ซ่อนในโคลนป่าชายเลน แล้วออกมาตอนกลางคืน', 'Walks sideways, hides in mangrove mud, comes out at night.'],
];

export const FISH = ROWS.map(([id, th, en, habitat, time, diff, sellKey, factTh, factEn]) => ({
  id, th, en, habitat, time, diff, factTh, factEn,
  get sell() { return Math.max(0, Math.round(T()[sellKey])); },   /* whole coins: the admin steps .01 (final review I8) */
}));

// bait the cat sells; chanceKey = TUNING.fishing key for the chance the harder animal bites
export const BAIT = {
  none:   { chanceKey: 'baitChanceNone' },
  worm:   { item: 'bait_worm',   priceKey: 'baitPriceWorm',   chanceKey: 'baitChanceWorm' },
  shrimp: { item: 'bait_shrimp', priceKey: 'baitPriceShrimp', chanceKey: 'baitChanceShrimp' },
  glow:   { item: 'bait_glow',   priceKey: 'baitPriceGlow',   chanceKey: 'baitChanceGlow' },
};

export const ROD_POWER = { wood: 1, stone: 2, iron: 3, copper: 4, silver: 5, gold: 6, diamond: 7 };

// habitat of fishing spot 0..4 (spots 0 and 4 are both the sea)
export const SPOT_HABITAT = ['sea', 'creek', 'pond', 'mouth', 'sea'];

// night from nightFrom (19:00) up to nightTo (05:00); hour is 0..24
export function isNight(hour){ const t = T(); return hour >= t.nightFrom || hour < t.nightTo; }

// seconds the child has to tap when the fish bites: wider with a better rod, shorter for harder animals.
// easy = the spot's any-time ('both') animal: never below windowEasyMin, so the youngest player gets 0.6 s with a wood rod (controller ruling, final review I6)
export function tapWindow(power, diff, easy = false){
  const t = T(), w = Math.max(t.windowMin, t.windowBase + t.windowPerPower * power - t.windowPerDiff * diff);
  return easy ? Math.max(w, t.windowEasyMin) : w;
}

// which animal bites: the harder one of this habitat (night animal at night, else day animal) when rnd() < the bait's chance,
// otherwise the habitat's easy 'both' animal
export function pickAnimal(habitat, hour, bait, rnd){
  const spot = FISH.filter(f => f.habitat === habitat);
  const hard = spot.find(f => f.time === (isNight(hour) ? 'night' : 'day'));
  const easy = spot.find(f => f.time === 'both');
  return rnd() < T()[BAIT[bait].chanceKey] ? hard : easy;
}

// how long to wait for the bite and how many false nibbles come first
export function rollWait(rnd){
  const t = T();
  return { wait: t.waitMin + rnd() * (t.waitMax - t.waitMin), nibbles: 1 + Math.floor(rnd() * t.nibblesMax) };
}

/* ---- fish shadows (design/fishing/shadows/motion.md; owner 2026-12-10: ONE fish shape in 3 sizes for every catch, so children guess) ----
   the size class of each animal's shadow (the crab, squid and eel use the fish shape of their size: a big shadow might be anything) */
export const SHADOW_SIZE = { mackerel: 'S', puffer: 'M', squid: 'L', barb: 'S', perch: 'M', catfish: 'L', tilapia: 'M', snakehead: 'L', eel: 'L', mullet: 'M', mudskipper: 'S', mudcrab: 'L' };
/* the size class of a catch (an animal row, or anything with a .size), 'M' when unknown */
export function shadowSize(c){ return (c && (c.size || SHADOW_SIZE[c.id])) || 'M'; }
/* the shadow's length in cells for a size class (TUNING.fishing.shadowSizeSmall / Medium / Large) */
export function shadowLength(size){ const t = T(); return size === 'S' ? t.shadowSizeSmall : size === 'L' ? t.shadowSizeLarge : t.shadowSizeMedium; }
/* the island hour `sec` real seconds from `hour` (the clock runs one day per TUNING.clock.dayMinutes): the catch is reserved for the hour of its scheduled bite */
export function hourAfter(hour, sec, dayMinutes = 20){ return ((hour + sec * 24 / (Math.max(1, dayMinutes) * 60)) % 24 + 24) % 24; }
