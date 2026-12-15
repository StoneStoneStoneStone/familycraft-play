import { intToRoman, makePuzzle, pressPlate, startState } from '../../quest/escape-logic.js';

const shapes = {
  circle: ['●', 'วงกลม', 'Circle', '#FFC94D'],
  square: ['■', 'สี่เหลี่ยม', 'Square', '#B57A4E'],
  triangle: ['▲', 'สามเหลี่ยม', 'Triangle', '#F5E6D3'],
  star: ['★', 'ดาว', 'Star', '#E5484D']
};
const rule = { th: 'ใส่คำตอบช่อง 1 แล้วช่อง 2', en: 'Enter the answer to clue 1, then clue 2.' };

export const romanTable = Array.from({ length: 12 }, (_, i) => intToRoman(i + 1) + ' = ' + (i + 1));

export function clueCode(band, level){
  const puzzle = makePuzzle(band, level);
  const options = puzzle.plates.map(p => {
    if (!p.shape) return { id: p.id, glyph: p.label, label: { th: p.label, en: p.label } };
    const [glyph, th, en, color] = shapes[p.shape];
    return { id: p.shape, glyph, label: { th, en }, color };
  });
  const ids = new Map(options.map((o, i) => [puzzle.plates[i].id, o]));
  const answer = puzzle.answer.map(id => ids.get(id).id);
  const data = puzzle.clue.data;
  const clues = band === 'a' ? puzzle.answer.map(id => ids.get(id)) :
    band === 'b' ? data.numerals.map(glyph => ({ glyph })) :
    [...data.eqs.map(eq => ({ glyph: eq.text })), { label: rule }];
  return {
    options, clues, answer, slots: answer.length,
    valid: input => Array.isArray(input) && input.length === answer.length &&
      input.every(id => typeof id === 'string' && id.length <= 8 && options.some(o => o.id === id)),
    check(input){
      let state = startState(puzzle);
      for (const id of input){
        const plate = puzzle.plates[options.findIndex(o => o.id === id)];
        const next = pressPlate(state, plate.id);
        if (next.result === 'wrong') return false;
        state = next.state;
      }
      return state.pos === answer.length;
    }
  };
}
