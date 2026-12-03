// Robobit & TurBot levels (data only). Grid chars and commands: see duo-logic.js. Band b = ages 7–9 (spec §6), levels 1–5:
// b1 both robots, plain sequences · b2 cooperation (TurBot pushes a stone into the water, Robobit crosses) · b3 repeat ×n ·
// b4 repeat with a two-turn body (staircase) · b5 WAIT keeps the two robots in time (plate and gate).
// tests/duo.test.mjs proves each solution passes at par and that each level really needs its concept.
const T_BASIC = { rabbit: ['F', 'L', 'R'], turtle: ['F', 'L', 'R'] };
const T_ABIL = { rabbit: ['F', 'L', 'R', 'HOP'], turtle: ['F', 'L', 'R', 'PUSH'] };
const T_LOOP = { rabbit: [...T_ABIL.rabbit, 'loop'], turtle: [...T_ABIL.turtle, 'loop'] };
const T_WAIT = { rabbit: [...T_LOOP.rabbit, 'WAIT'], turtle: [...T_LOOP.turtle, 'WAIT'] };

export const DUO_LEVELS = {
  b: [
    { id: 'b1', teaches: 'both robots, plain sequences',
      grid: ['R...T', '.....', '.....', '.....', '.....'],
      starts: { rabbit: { x: 4, z: 2, dir: 3 }, turtle: { x: 2, z: 4, dir: 0 } },
      tiles: T_BASIC, slots: { rabbit: 8, turtle: 8 }, par: 15,
      solution: { rabbit: ['F', 'F', 'F', 'F', 'R', 'F', 'F'], turtle: ['R', 'F', 'F', 'L', 'F', 'F', 'F', 'F'] },
      goalText: { th: 'พาโรโบบิทไปหาแครอท พาเทอร์บอทไปที่ธง อย่าให้ชนกันนะ', en: 'Take Robobit to the carrot and TurBot to the flag. No bumping into each other!' },
      hint: { th: 'โรโบบิทเดินซ้ายก่อน ส่วนเทอร์บอทอ้อมไปทางขวา', en: 'Robobit goes left first; TurBot goes round on the right' } },
    { id: 'b2', teaches: 'cooperation: stepping stone',
      grid: ['..R..', '~~~~~', '~~~~~', '..S..', '....T'],
      starts: { rabbit: { x: 0, z: 4, dir: 1 }, turtle: { x: 2, z: 4, dir: 0 } },
      tiles: T_ABIL, slots: { rabbit: 8, turtle: 8 }, par: 12,
      solution: { rabbit: ['F', 'F', 'L', 'F', 'F', 'HOP'], turtle: ['PUSH', 'R', 'F', 'F', 'R', 'F'] },
      goalText: { th: 'โรโบบิทว่ายน้ำไม่เป็น! ให้เทอร์บอทดันหินลงน้ำทำทางเดินให้หน่อย', en: "Robobit can't swim! Have TurBot push the stone into the water to make a path" },
      hint: { th: 'ดันหินก่อน แล้วโรโบบิทค่อยเหยียบหินแล้วกระโดดข้ามน้ำ', en: 'Push the stone first, then Robobit steps on it and hops over the water' } },
    { id: 'b3', teaches: 'repeat ×n',
      grid: ['R..#..T', '.......', '..#.#..', '.......', '..#.#..', '.......', '.......'],
      starts: { rabbit: { x: 0, z: 6, dir: 0 }, turtle: { x: 6, z: 6, dir: 0 } },
      tiles: T_LOOP, slots: { rabbit: 3, turtle: 3 }, par: 4,
      solution: { rabbit: [{ loop: 6, body: ['F'] }], turtle: [{ loop: 6, body: ['F'] }] },
      goalText: { th: 'ทางยาวมาก แต่ช่องคำสั่งมีนิดเดียว ใช้ "ทำซ้ำ" ช่วยสิ', en: 'Long way, tiny program. Use repeat!' },
      hint: { th: 'เดินหน้า 1 ก้อน ใส่ในทำซ้ำ แล้วนับช่องว่ากี่รอบ', en: 'Put one walk tile inside repeat and count the squares' } },
    { id: 'b4', teaches: 'repeat with a two-turn body (staircase)',
      grid: ['#######', '#######', '#######', '##.R###', '#..#T.#', '..###..', '.#####.'],
      starts: { rabbit: { x: 0, z: 6, dir: 0 }, turtle: { x: 6, z: 6, dir: 0 } },
      tiles: T_LOOP, slots: { rabbit: 6, turtle: 6 }, par: 10,
      solution: { rabbit: [{ loop: 3, body: ['F', 'R', 'F', 'L'] }], turtle: [{ loop: 2, body: ['F', 'L', 'F', 'R'] }] },
      goalText: { th: 'ขึ้นบันไดกัน! ทุกขั้นเหมือนกันเป๊ะ ลองหาท่าที่ซ้ำ', en: 'Up the stairs! Every step is the same. Find the move that repeats' },
      hint: { th: 'ขึ้น 1 ขั้น = เดิน เลี้ยว เดิน เลี้ยวกลับ', en: 'One stair = walk, turn, walk, turn back' } },
    { id: 'b5', teaches: 'WAIT keeps the two robots in time',
      grid: ['..R..', '##D##', '.....', '.....', 'P....'],
      starts: { rabbit: { x: 2, z: 3, dir: 0 }, turtle: { x: 3, z: 4, dir: 3 } },
      tiles: T_WAIT, slots: { rabbit: 5, turtle: 4 }, par: 5,
      solution: { rabbit: ['WAIT', { loop: 3, body: ['F'] }], turtle: [{ loop: 3, body: ['F'] }] },
      goalText: { th: 'ประตูเปิดเฉพาะตอนเทอร์บอทยืนบนแผ่นกด โรโบบิทใจเย็นหน่อย!', en: 'The gate opens only while TurBot stands on the plate. Patience, Robobit!' },
      hint: { th: 'โรโบบิทรีบเกินไป ลองใส่ "รอ" ให้เทอร์บอทไปถึงก่อน', en: 'Robobit is too fast. Add a wait so TurBot gets there first' } }
  ]
};

const clone = o => JSON.parse(JSON.stringify(o));
// a deep copy of one level; unknown bands fall back to b, the index is clamped
export function makeDuoLevel(band, index){
  const list = DUO_LEVELS[band] || DUO_LEVELS.b, i = Math.max(0, Math.min(list.length - 1, index | 0));
  return clone(list[i]);
}
