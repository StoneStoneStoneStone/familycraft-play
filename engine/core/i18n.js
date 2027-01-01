// Thai / English words. Elements with data-t="key" are filled automatically; rooms can add their own words.
import { store } from './core.js';

const WORDS = {
  th: { load:'กำลังปั้นเกาะ…', swap:'แตะเพื่อเปลี่ยนตัว', set:'ตั้งค่า', langL:'ภาษา', skinL:'หน้าตาปุ่ม', skA:'ดินปั้น', skB:'ลูกกวาด', skC:'ช่างไม้',
        soundL:'เสียงเอฟเฟกต์', nightL:'มอนสเตอร์กลางคืน (โครงกระดูกออกล่า 3 ทุ่ม - ตี 4 ครึ่ง)', nOff:'ปิด', nEasy:'ง่าย', nNormal:'ปกติ', nHard:'ยาก', wardrobe:'ร้านแต่งตัว', tool_broke:'เครื่องมือพังแล้ว ไปประดิษฐ์อันใหม่ที่ปุ่มประดิษฐ์นะ', on:'เปิด', off:'ปิด', mission:'ไปภารกิจกันน้ำท่วม', goHome:'เกาะบ้าน', backFJ:'กลับ Family Journey', goTower:'ภารกิจหอคอย', parent:'หน้าพ่อแม่', close:'กลับไปเล่น', rest:'พักก่อนนะ แล้วลุยใหม่', saved:'บันทึกแล้ว', bag:'กระเป๋า', tired:'เหนื่อยแล้ว นั่งพักก่อนนะ', slept:'นอนหลับเต็มอิ่ม พลังเต็มแล้ว', craft:'ประดิษฐ์', craftHint:'มีของครบ กดเพื่อสร้าง', music:'เพลง', bagHint:'แตะของ แล้วแตะอีกช่องเพื่อสลับ' },
  en: { load:'Shaping the island…', swap:'tap to switch', set:'Settings', langL:'Language', skinL:'Button style', skA:'Clay', skB:'Candy', skC:'Workshop',
        soundL:'Sound effects', nightL:'Night monsters (skeletons hunt 9 pm - 4:30 am)', nOff:'Off', nEasy:'Easy', nNormal:'Normal', nHard:'Hard', wardrobe:'Dress-up shop', tool_broke:'Your tool broke. Make a new one with the craft button', on:'On', off:'Off', mission:'Go to the flood mission', goHome:'Home island', backFJ:'Back to Family Journey', goTower:'Tower challenge', parent:'Parents', close:'Back to play', rest:'Take a rest, then try again', saved:'Saved', bag:'Bag', tired:'Tired. Sit down for a rest', slept:'A good sleep. Full of energy', craft:'Craft', craftHint:'Tap a recipe when you have everything', music:'Music', bagHint:'Tap an item, then another slot to swap' }
};
Object.assign(WORDS.th, { bone: 'กระดูก', bone_meal: 'ผงกระดูก (โรยพืชให้โตเร็ว)', bone_bundle: 'มัดกระดูก', bone_bud_bone: 'กระดูกโบนบัด', sword_bone: 'ดาบกระดูก' });
Object.assign(WORDS.en, { bone: 'Bone', bone_meal: 'Bone meal (sprinkle on a crop to grow it)', bone_bundle: 'Bone bundle', bone_bud_bone: 'Bone Bud bone', sword_bone: 'Bone Sword' });
Object.assign(WORDS.th, { door: 'ประตู (แตะเพื่อเปิด/ปิด)', window: 'หน้าต่าง', fence: 'รั้ว', gate: 'ประตูรั้ว (แตะเพื่อเปิด/ปิด)', noDoorRoom: 'ประตูต้องมีที่ว่างสูง 2 ช่อง' });
Object.assign(WORDS.en, { door: 'Door (tap to open/shut)', window: 'Window', fence: 'Fence', gate: 'Gate (tap to open/shut)', noDoorRoom: 'A door needs a gap 2 blocks tall' });
Object.assign(WORDS.th, { coin: 'เหรียญ' });
Object.assign(WORDS.en, { coin: 'Coin' });
Object.assign(WORDS.th, { rain_day: 'วันนี้ฝนตก! ไม่ต้องรดน้ำ', rain_fact: 'แดดทำให้น้ำทะเลลอยขึ้นเป็นเมฆ แล้วตกลงมาเป็นฝน' });
Object.assign(WORDS.en, { rain_day: 'Rainy day! No watering today.', rain_fact: 'The sun lifts sea water into clouds. Then it rains!' });
Object.assign(WORDS.th, { apple: 'แอปเปิล', sword_stone: 'ดาบหิน' });
Object.assign(WORDS.en, { apple: 'Apple', sword_stone: 'Stone sword' });
Object.assign(WORDS.th, { can_empty: 'ฝักบัวหมดน้ำ! เดินไปหาน้ำ แล้วแตะเพื่อเติม', can_fill: 'เติมน้ำ', can_full: 'น้ำเต็มแล้ว!' });   /* watering-can water (owner 2026-12-16) */
Object.assign(WORDS.en, { can_empty: 'Out of water! Walk to the water and tap to refill', can_fill: 'Fill', can_full: 'Full of water!' });
Object.assign(WORDS.th, { vibL: 'สั่นเมื่อโดนโจมตี', headNameL: 'ชื่อเหนือหัว' });   /* Settings ticks, one language (owner 2027-01-01) */
Object.assign(WORDS.en, { vibL: 'Combat vibration', headNameL: 'Name above head' });
/* no saved pick yet: follow the device language (Thai device -> Thai, anything else -> English); a pick in the start screen or Settings is saved in fc-lang and wins */
export const deviceLang = (nav = typeof navigator !== 'undefined' ? navigator : null) => /^th\b/i.test(String((nav && (nav.language || (nav.languages || [])[0])) || '')) ? 'th' : 'en';
let lang = store.get('fc-lang', null); if (lang !== 'th' && lang !== 'en') lang = deviceLang();
const listeners = [];

export const i18n = {
  get lang(){ return lang; },
  add(dict){ for (const l of ['th', 'en']) Object.assign(WORDS[l], dict[l] || {}); },
  t(key, vars, language = lang){ let s = WORDS[language][key] ?? WORDS.th[key] ?? key; if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]); return s; },
  /* one('ไทย / English') -> the half for the chosen language (one language on screen, owner 2027-01-01) */
  one(text, language = lang){ const i = text.indexOf(' / '); if (i < 0) return text; const a = text.slice(0, i), b = text.slice(i + 3), th = /[\u0E00-\u0E7F]/.test(a) ? a : b, en = th === a ? b : a; return language === 'en' ? en : th; },
  set(l){ lang = l; store.set('fc-lang', l); this.apply(); listeners.forEach(f => f(l)); },
  onChange(f){ listeners.push(f); },
  apply(root = document){ document.documentElement.lang = lang; root.querySelectorAll('[data-t]').forEach(e => { e.textContent = this.t(e.dataset.t); }); }
};

Object.assign(WORDS.th, {
  koSolo: 'มึนนิดหน่อย!', koHelp: 'เพื่อนช่วยได้', koTime: 'เวลาที่เหลือให้เพื่อนช่วย',
  koDoor: 'ลองใหม่ที่ประตูบอสได้เลย', koWait: 'รอเพื่อน', koRetry: 'ลองอีกครั้ง', koSpawn: 'กลับจุดเกิด',
  budQuiz: 'ทายสิ!', budRight: 'เก่งมาก!', budMiss: 'เกือบแล้ว!', budPick: 'ที่เลือก',
  budCorrect: 'ถูกต้อง', budPickedRight: 'เลือกถูกต้อง', budListen: 'ฟังซ้ำ', budName: 'โบนบัด'
});
Object.assign(WORDS.en, {
  koSolo: 'A little dizzy!', koHelp: 'Help is near', koTime: 'Time for a friend to help',
  koDoor: 'Try again at the boss door.', koWait: 'Wait for friend', koRetry: 'Try again', koSpawn: 'Back to spawn',
  budQuiz: 'Quick quiz!', budRight: 'You got it!', budMiss: 'Almost!', budPick: 'Your pick',
  budCorrect: 'Correct', budPickedRight: 'Your pick · Correct', budListen: 'Replay', budName: 'Bone Bud'
});
