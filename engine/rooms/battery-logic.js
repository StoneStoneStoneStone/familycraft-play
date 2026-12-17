// Zoomy Fox battery step rules (owner 2026-12-16, pick S1): make a toy cell at the bench, then complete the circuit at the kart.
// Science checked against England NC (AD + science review 2026-12-16, design/fox-battery/BRIEF.md):
//  - a cell = two different metals with a salty paste between (Y4 "cells"). Iron + copper is a real simple cell (like a lemon battery with a nail
//    and a copper coin), so the game teaches the true thing (owner 2026-12-17 changed it from coal + copper). Torch batteries: zinc + carbon (the fact sign).
//  - KS2 words: electricity / ไฟฟ้า, circuit / วงจร, switch, bulb; wood and plastic are insulators (Y4 conductors and insulators).
import { TUNING } from '../data/tuning.js';

export const batteryNeed = () => { const t = TUNING.mine.battery.small; return { iron: t.iron, copper: t.copper }; };

// the bench: the paste goes BETWEEN the copper and the iron, then the lid
export const BENCH = [
  { id: 'copper', pic: 'p-copper', th: 'ทองแดง', en: 'Copper' },
  { id: 'paste',  pic: 'p-paste',  th: 'ครีมเคมี', en: 'Paste' },
  { id: 'iron',   pic: 'p-iron',   th: 'เหล็ก', en: 'Iron' },
  { id: 'lid',    pic: 'p-battery', th: 'ปิดฝา', en: 'Lid on' }
];
export const benchStart = () => ({ step: 0 });
export function benchTap(s, id){ const want = BENCH[s.step]; if (!want || want.id !== id) return { ok: false, done: false, s }; const n = { step: s.step + 1 }; return { ok: true, done: n.step >= BENCH.length, s: n }; }

// the circuit: one gap in the wire; only a conductor closes it
export const PIECES = [
  { id: 'wire',    pic: 't-straight', conductor: true,  th: 'สายทองแดง', en: 'Copper wire' },
  { id: 'wood',    pic: 't-wood',     conductor: false, th: 'ไม้', en: 'Wood' },
  { id: 'plastic', pic: 't-plastic',  conductor: false, th: 'พลาสติก', en: 'Plastic' }
];
export function circuitPick(id){ const p = PIECES.find(p => p.id === id); return p && p.conductor ? { ok: true } : { ok: false, why: 'insulator' }; }
export const lit = ({ piece, on }) => !!(on && piece && circuitPick(piece).ok);

// karts finished before the battery step existed have no batReq flag: they keep racing, the lamps are a bonus job
export const canRace = s => s.stage >= 3 && (!s.batReq || !!s.lit);

// every word of the two mini-games and the battery part of the quest (Fox's lines live in quest-fox.js)
export const WORDS = {
  th: { bench: 'ทำแบตเตอรี่', order: 'ใส่ทีละชิ้นตามลำดับ', circuit: 'ต่อวงจรให้ครบ', pick: 'เลือกชิ้นที่ใช่', next: 'ต่อไป', close: 'ปิด',
        b_copper: 'ทองแดง นำไฟฟ้าได้', b_paste: 'ครีมเคมีคั่นกลาง', b_iron: 'เหล็ก โลหะอีกชนิดหนึ่ง', b_lid: 'ได้แบตเตอรี่แล้ว!',
        b_hint: 'โลหะ 2 ชนิด มีครีมเคมีคั่นกลาง', b_wrong: 'ลองชิ้นที่กะพริบนะ',
        c_gap: 'มีช่องว่าง 1 ที่ ไฟฟ้าไหลไม่ได้', c_ins: '{p} ไม่นำไฟฟ้า เป็นฉนวน ลองชิ้นอื่นนะ', c_ok: 'วงจรครบแล้ว! กดสวิตช์เลย',
        c_lit: 'ไฟติด! ไฟฟ้าไหลครบวงจร', c_safe: 'อย่าแกะแบตเตอรี่จริงนะ ข้างในอันตราย',
        fact: 'โลหะ 2 ชนิดที่ต่างกัน มีครีมเคมีคั่นกลาง \u2060ก็\u2060ทำ\u2060ไฟฟ้า\u2060ได้ เหมือนแบตมะนาว ไฟฟ้าไหลได้เมื่อวงจรครบเท่านั้น'   /* \u2060 word joiners keep ก็ทำไฟฟ้าได้ on one line */ },
  en: { bench: 'Make a battery', order: 'Add the parts in order', circuit: 'Complete the circuit', pick: 'Pick the right piece', next: 'Next', close: 'Close',
        b_copper: 'Copper carries electricity', b_paste: 'Paste goes in between', b_iron: 'Iron, a different metal', b_lid: 'You made a battery!',
        b_hint: 'Two different metals, paste between', b_wrong: 'Try the blinking piece',
        c_gap: "One gap, so electricity can't flow", c_ins: "{p} doesn't let electricity through. It's an insulator. Try another!", c_ok: 'Circuit complete! Flip the switch',
        c_lit: 'Light on! Electricity flows all the way round', c_safe: 'Never open a real battery. The inside is harmful',
        fact: 'Two different metals with a paste between make electricity, like a lemon battery. Electricity flows only round a complete circuit.' }
};
