// Fishing rules (pure numbers and rolls, no rendering): the real-animal table, bait, rod power, tap window.
// Every number lives in TUNING.fishing so the back office (admin.html) can change it.
import { TUNING } from '../data/tuning.js';

const T = () => TUNING.fishing;

// 12 real animals, 3 per habitat (facts, fix4 2026-12-10: ONE simple true sentence a 6-year-old understands, TH <= ~40 chars, EN <= 14 words;
// the reveal and the fish book both read these): easy ('both' = any time), a day animal and a night animal (the hard ones).
// `sell` is a getter so admin edits to TUNING.fishing.sell<Id> apply at once.
const ROWS = [
  ['mackerel', 'ปลาทู', 'Indian Mackerel', 'sea', 'both', 1, 'sellMackerel',
    'ปลาทูว่ายเป็นฝูงใหญ่ จะได้ปลอดภัย', 'Mackerel swim together in big groups to stay safe.'],
  ['puffer', 'ปลาปักเป้า', 'Pufferfish', 'sea', 'day', 4, 'sellPuffer',
    'ปลาปักเป้าตกใจจะอมน้ำพองเป็นลูกบอลหนาม', 'Scared pufferfish gulp water and puff up into a spiky ball.'],
  ['squid', 'หมึกกล้วย', 'Squid', 'sea', 'night', 5, 'sellSquid',
    'หมึกพ่นน้ำหมึกเพื่อหนีศัตรู', 'Squid squirt ink to escape from danger.'],
  ['barb', 'ปลาตะเพียน', 'Silver Barb', 'creek', 'both', 1, 'sellBarb',
    'ปลาตะเพียนอยู่เป็นกลุ่มและกินพืชน้ำ', 'Silver barbs live in groups and eat water plants.'],
  ['perch', 'ปลาหมอ', 'Climbing Perch', 'creek', 'day', 3, 'sellPerch',
    'ปลาหมอหายใจอากาศได้ และคลานข้ามบกได้ด้วย', 'Climbing perch can breathe air and wriggle across land.'],
  ['catfish', 'ปลาดุก', 'Walking Catfish', 'creek', 'night', 4, 'sellCatfish',
    'ปลาดุกใช้หนวดรับรสอาหารในน้ำมืด', 'Catfish use their whiskers to taste food in dark water.'],
  ['tilapia', 'ปลานิล', 'Nile Tilapia', 'pond', 'both', 2, 'sellTilapia',
    'แม่ปลานิลอมลูกไว้ในปากให้ปลอดภัย', 'Tilapia mums keep their babies safe inside their mouths.'],
  ['snakehead', 'ปลาช่อน', 'Striped Snakehead', 'pond', 'day', 3, 'sellSnakehead',
    'ปลาช่อนฮุบอากาศได้ พ่อแม่ช่วยกันเฝ้าลูก', 'Snakeheads gulp air, and both parents guard their babies.'],
  ['eel', 'ปลาไหลนา', 'Swamp Eel', 'pond', 'night', 4, 'sellEel',
    'ปลาไหลซ่อนในโคลนกลางวัน ออกล่ากลางคืน', 'Swamp eels hide in mud by day and hunt at night.'],
  ['mullet', 'ปลากระบอก', 'Mullet', 'mouth', 'both', 2, 'sellMullet',
    'ปลากระบอกหาอาหารในโคลน และชอบกระโดดพ้นน้ำ', 'Mullet find tiny food in mud and love to leap out of water.'],
  ['mudskipper', 'ปลาตีน', 'Mudskipper', 'mouth', 'day', 3, 'sellMudskipper',
    'ปลาตีนเดินบนโคลนและหายใจทางผิวหนังได้', 'Mudskippers walk on mud and can breathe through their skin.'],
  ['mudcrab', 'ปูทะเล', 'Mud Crab', 'mouth', 'night', 5, 'sellMudcrab',
    'ปูทะเลเดินข้างและซ่อนในโคลนป่าชายเลน', 'Mud crabs walk sideways and hide in mangrove mud.'],
  /* two new neighbours at every water (owner pick A, 2026-12-16, design/fishing/redesign-2026-12-16): one more easy fish, one any-time challenger */
  ['anchovy', 'ปลากะตัก', 'Anchovy', 'sea', 'both', 1, 'sellAnchovy',
    'ปลากะตักว่ายรวมกันเป็นฝูงใหญ่ใกล้ฝั่ง', 'Anchovies swim together in big schools near the shore.'],
  ['sardine', 'ปลาหลังเขียว', 'Sardine', 'sea', 'both', 3, 'sellSardine',
    'ปลาหลังเขียวกินแพลงก์ตอนตัวจิ๋วในทะเล', 'Sardines eat tiny plankton in the sea.'],
  ['rasbora', 'ปลาซิว', 'Rasbora', 'creek', 'both', 1, 'sellRasbora',
    'ปลาซิวว่ายเป็นฝูงเล็ก ๆ ในน้ำใส', 'Rasboras swim in small groups in clear water.'],
  ['gourami', 'ปลากระดี่', 'Gourami', 'creek', 'both', 3, 'sellGourami',
    'พ่อปลากระดี่สร้างรังฟองอากาศให้ไข่', 'Gourami dads build bubble nests for their eggs.'],
  ['goldfish', 'ปลาทอง', 'Goldfish', 'pond', 'both', 1, 'sellGoldfish',
    'ปลาทองมีฟันอยู่ในคอ', 'Goldfish have teeth in their throats.'],
  ['carp', 'ปลาไน', 'Common Carp', 'pond', 'both', 3, 'sellCarp',
    'ปลาไนมีหนวดสองคู่ข้างปาก', 'Common carp have two pairs of whiskers beside their mouths.'],
  ['archerfish', 'ปลาเสือพ่นน้ำ', 'Archerfish', 'mouth', 'both', 2, 'sellArcherfish',
    'ปลาเสือพ่นน้ำยิงน้ำใส่แมลงให้ตกลงน้ำ', 'Archerfish spit jets of water to knock insects into the water.'],
  ['barramundi', 'ปลากะพงขาว', 'Barramundi', 'mouth', 'both', 3, 'sellBarramundi',
    'ปลากะพงขาวอยู่ได้ทั้งน้ำจืดและน้ำเค็ม', 'Barramundi can live in fresh water and salt water.'],
];
/* the any-time challengers: they join the harder pool (the bait's chance), not the easy one */
const CHALLENGER = new Set(['sardine', 'gourami', 'carp', 'barramundi']);

export const FISH = ROWS.map(([id, th, en, habitat, time, diff, sellKey, factTh, factEn]) => ({
  id, th, en, habitat, time, diff, factTh, factEn, pool: CHALLENGER.has(id) ? 'U' : time === 'both' ? 'C' : time === 'day' ? 'R' : 'N',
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
/* (owner pick A, 2026-12-16) each pool now holds two: easy = the new easy fish and the old any-time fish; hard = the day or night animal and
   the new any-time challenger. The animal landed last at this water (last) is repeatWeight as likely, so the same fish doesn't keep coming */
export function pickAnimal(habitat, hour, bait, rnd, last = null){
  const spot = FISH.filter(f => f.habitat === habitat), t = T();
  const hard = [spot.find(f => f.time === (isNight(hour) ? 'night' : 'day')), ...spot.filter(f => f.pool === 'U')].filter(Boolean);
  const easy = [...spot.filter(f => f.pool === 'C' && f.time === 'both')].reverse();   /* the new easy fish first, the old one last */
  const pool = rnd() < t[BAIT[bait].chanceKey] ? hard : easy; if (pool.length < 2) return pool[0];
  const w = pool.map(f => f.id === last ? (t.repeatWeight ?? .25) : 1), sum = w.reduce((a, b) => a + b, 0); let r = rnd() * sum;
  for (let i = 0; i < pool.length; i++){ r -= w[i]; if (r < 0) return pool[i]; } return pool[pool.length - 1];
}
/* the size of a landed animal: S, M or L, bigger more often from a far cast (far 0 near .. 1 far); TUNING.fishing.sizeNear*, sizeFar* */
export function rollSize(far, r){ const t = T(), k = Math.max(0, Math.min(1, far || 0)), m = (a, b) => a + (b - a) * k;
  const s = m(t.sizeNearS ?? .55, t.sizeFarS ?? .2), md = m(t.sizeNearM ?? .35, t.sizeFarM ?? .45), l = m(t.sizeNearL ?? .1, t.sizeFarL ?? .35), x = r * (s + md + l);
  return x < s ? 'S' : x < s + md ? 'M' : 'L'; }

// how long to wait for the bite and how many false nibbles come first
export function rollWait(rnd){
  const t = T();
  return { wait: t.waitMin + rnd() * (t.waitMax - t.waitMin), nibbles: 1 + Math.floor(rnd() * t.nibblesMax) };
}

/* ---- fish shadows (design/fishing/shadows/motion.md; owner 2026-12-10: ONE fish shape in 3 sizes for every catch, so children guess) ----
   the size class of each animal's shadow (the crab, squid and eel use the fish shape of their size: a big shadow might be anything) */
export const SHADOW_SIZE = { anchovy: 'S', sardine: 'S', rasbora: 'S', gourami: 'S', goldfish: 'S', carp: 'L', archerfish: 'M', barramundi: 'L', mackerel: 'S', puffer: 'M', squid: 'L', barb: 'S', perch: 'M', catfish: 'L', tilapia: 'M', snakehead: 'L', eel: 'L', mullet: 'M', mudskipper: 'S', mudcrab: 'L' };
/* the size class of a catch (an animal row, or anything with a .size), 'M' when unknown */
export function shadowSize(c){ return (c && (c.size || SHADOW_SIZE[c.id])) || 'M'; }
/* the shadow's length in cells for a size class (TUNING.fishing.shadowSizeSmall / Medium / Large) */
export function shadowLength(size){ const t = T(); return size === 'S' ? t.shadowSizeSmall : size === 'L' ? t.shadowSizeLarge : t.shadowSizeMedium; }
/* the island hour `sec` real seconds from `hour` (the clock runs one day per TUNING.clock.dayMinutes): the catch is reserved for the hour of its scheduled bite */
export function hourAfter(hour, sec, dayMinutes = 20){ return ((hour + sec * 24 / (Math.max(1, dayMinutes) * 60)) % 24 + 24) % 24; }

/* ---- odd finds (junk catches, design/fishing/junk/junk.md, Option 1 "joke catch", owner 2026-12-10) ----
   ten curiosities for the fish book's Odd finds page, sold to the Fishy Cat for TUNING.fishing.junkSellPrice each; no other use.
   [id, Thai, English, waters, shadow size, joke TH, joke EN, fact TH, fact EN] (Mug and Sock facts replaced by the owner's lines) */
const JUNK_ROWS = [
  ['boot', 'รองเท้าบูต', 'Boot', ['creek', 'mouth'], 'L', 'อีกข้างไปไหนนะ?', 'Where’s the other one?',
    'บูตยางช่วยให้เท้าแห้งเวลาเดินลุยน้ำ', 'Rubber boots keep feet dry in puddles.'],
  ['underpants', 'กางเกงใน', 'Underpants', ['pond', 'creek'], 'M', 'เกือบได้ปลากางเกงในแล้ว!', 'I nearly caught an underpants fish!',
    'เส้นใยฝ้ายงอกออกมาจากเมล็ดฝ้าย', 'Cotton fibres grow from cotton seeds.'],
  ['rubber_duck', 'เป็ดยาง', 'Rubber duck', ['pond', 'mouth'], 'S', 'เป็ดตัวนี้ไม่ต้องให้อาหาร', 'This duck doesn’t need feeding.',
    'ของเล่นอาบน้ำที่หล่นลงทะเลในปี 1992 ช่วยให้นักวิทยาศาสตร์ศึกษากระแสน้ำ', 'Bath toys lost at sea in 1992 helped scientists study ocean currents.'],
  ['sock', 'ถุงเท้า', 'Sock', ['creek', 'pond'], 'S', 'ปลาตัวไหนใส่ถุงเท้ากันนะ?', 'Which fish wears socks?',
    'ถุงเท้าช่วยเก็บความอุ่นและซับเหงื่อที่เท้า', 'Socks keep feet warm and soak up sweat.'],
  ['bucket', 'ถัง', 'Bucket', ['sea', 'mouth'], 'L', 'วันนี้ตกได้ถังเปล่า!', 'Today I caught an empty bucket!',
    'น้ำหนึ่งลิตรหนักประมาณหนึ่งกิโลกรัม', 'One litre of water weighs about one kilogram.'],
  ['mug', 'แก้วมีหู', 'Mug', ['pond', 'creek'], 'M', 'ปลาพักดื่มชาด้วยเหรอ?', 'Do fish take tea breaks?',
    'แก้วเซรามิกทำจากดินเหนียวที่เผาในเตาร้อนมาก', 'Ceramic mugs are made of clay baked in a very hot kiln.'],
  ['plastic_bottle', 'ขวดพลาสติก', 'Plastic bottle', ['sea', 'mouth'], 'M', 'ขวดมีฝา แต่ปลาไม่มี!', 'Bottles have caps. Fish don’t!',
    'ขวดพลาสติกอาจใช้เวลาหลายร้อยปีกว่าจะแตกเป็นชิ้นเล็ก ๆ', 'A plastic bottle can take hundreds of years to break into smaller pieces.'],
  ['sponge', 'ฟองน้ำ', 'Sponge', ['sea', 'pond'], 'S', 'ใครจะล้างจานใต้น้ำกันนะ?', 'Who does the washing-up underwater?',
    'ฟองน้ำทะเลเป็นสัตว์', 'Sea sponges are animals.'],
  ['comb', 'หวี', 'Comb', ['sea', 'creek'], 'S', 'ปลาต้องหวีผมด้วยเหรอ?', 'Do fish need a comb?',
    'คนสมัยก่อนเคยแกะหวีจากกระดูก', 'Long ago, people carved combs from bone.'],
  ['bowl', 'ชาม', 'Bowl', ['pond', 'mouth'], 'L', 'ใครทำชามหล่นนะ?', 'Who dropped their bowl?',
    'คนทำชามจากดินเหนียวมาหลายพันปีแล้ว', 'People have made clay bowls for thousands of years.'],
];
/* junk: true marks an odd find everywhere (bag item junk_<id>, book page, reveal badge); diff 1 + time 'both' = the easy timing, never a big cheer */
export const JUNK = JUNK_ROWS.map(([id, th, en, waters, size, jokeTh, jokeEn, factTh, factEn]) => ({
  id, th, en, waters, size, jokeTh, jokeEn, factTh, factEn, junk: true, diff: 1, time: 'both',
  get sell() { return Math.max(0, Math.round(T().junkSellPrice)); },
}));
export const JUNK_BAIT_KEY = { none: 'junkChanceNone', worm: 'junkChanceWorm', shrimp: 'junkChanceShrimp', glow: 'junkChanceGlow' };
/* the chance a real bite is an odd find with this bait */
export function junkChance(bait){ return T()[JUNK_BAIT_KEY[bait] || 'junkChanceNone'] || 0; }
/* may this real bite be an odd find? st = the player's counters { bites: real bites so far, since: animal bites since the last odd-find bite, or null before the first };
   bait: without bait (none) the gap is junkMinFishBitesBetweenNone (owner 2026-12-10: no bait = 25% odd finds, never two in a row), with bait junkMinFishBitesBetween */
export function junkEligible(st, bait = 'none'){
  const t = T(), bites = (st && st.bites) || 0, since = st && st.since;
  const gap = (!bait || bait === 'none') && t.junkMinFishBitesBetweenNone != null ? t.junkMinFishBitesBetweenNone : t.junkMinFishBitesBetween;
  return bites >= Math.round(t.junkFirstFishBites) && (since == null || since >= Math.round(gap));
}
/* the odd finds of one water, chosen equally (same list day and night) */
export function junkOf(habitat){ return JUNK.filter(j => j.waters.includes(habitat)); }
/* the catch of a real bite: an odd find first when eligible (jr() < the bait's junk chance), else the usual animal roll (rnd) */
export function pickCatch(habitat, hour, bait, rnd, st, jr = rnd, last = null){
  const list = junkOf(habitat);
  if (list.length && junkEligible(st, bait) && jr() < junkChance(bait)) return list[Math.min(list.length - 1, Math.floor(jr() * list.length))];
  return pickAnimal(habitat, hour, bait, rnd, last);
}
/* the tap window for an odd find: the rod's normal difficulty-1 timing, never below junkWindowMin */
export function junkWindow(power){ return Math.max(tapWindow(power, 1), T().junkWindowMin); }
/* the counters after a real bite (landed or missed) */
export function countBite(st, junk){ const bites = ((st && st.bites) || 0) + 1; return { bites, since: junk ? 0 : (st && st.since != null ? st.since + 1 : null) }; }
