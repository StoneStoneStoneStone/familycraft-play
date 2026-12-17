import { yearBand } from '../../core/school-year.js';

export function factBag(facts, year, storage, random = Math.random){
  const key = 'fc-bonebud-facts';
  const band = yearBand(year);
  const groups = [
    facts.filter(fact => fact.year === year),
    facts.filter(fact => fact.year !== year && fact.year !== 'mix' && fact.band === band),
    facts.filter(fact => fact.year === 'mix')
  ];
  const eligible = new Map(groups.flat().map(fact => [fact.id, fact]));
  let saved;
  try { saved = JSON.parse(storage.getItem(key)); } catch {}
  const used = new Set(Array.isArray(saved?.used) ? saved.used : []);
  let order = Array.isArray(saved?.order) ? [...new Set(saved.order)] : [];
  const shuffle = ids => {
    for (let i = ids.length - 1; i > 0; i--){
      const j = Math.floor(random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  };
  order.push(...shuffle(facts.map(fact => fact.id).filter(id => !order.includes(id))));
  const prioritized = () => groups.flatMap(group => {
    const ids = new Set(group.map(fact => fact.id));
    return order.filter(id => ids.has(id));
  });
  let priority = prioritized();
  const persist = () => {
    try { storage.setItem(key, JSON.stringify({ order, used: [...used] })); } catch {}
  };
  return {
    peek(excluded = new Set()){
      const next = priority.find(id => !used.has(id) && !excluded.has(id));
      if (next) return eligible.get(next);
      if (priority.some(id => !used.has(id))) return;
      for (const id of priority) used.delete(id);
      order = order.filter(id => !eligible.has(id)).concat(shuffle(priority));
      priority = prioritized();
      return eligible.get(priority.find(id => !excluded.has(id)));
    },
    consume(id){
      if (!eligible.has(id)) return;
      used.add(id);
      persist();
    }
  };
}

export function quizOutcome(springs, correct, maxHp, tuning){
  if (springs >= tuning.maxSprings) return { kind: 'collapse' };
  if (correct) return { kind: 'win', bonus: springs === 0 };
  return { kind: 'spring', hp: Math.max(1, Math.ceil(maxHp * tuning.springHp)) };
}

export function canSpeak({ state, next, now, remaining, lineSec }){
  return ['chase', 'dizzy', 'hold'].includes(state) && now >= next && remaining >= lineSec;
}

export const pictureQuiz = year => year === 'R' || year === 'Y1';

export function lockChoices(buttons){
  let locked = false;
  return choose => {
    if (locked) return;
    locked = true;
    for (const button of buttons) button.disabled = true;
    choose();
  };
}
