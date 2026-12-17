import { TUNING } from '../../data/tuning.js';

// Times are relative to the won event. The quiz can hold the fight indefinitely.
export function victoryBeats(items, newCard, T = TUNING.victory){
  let at = T.bannerDelayMs;
  const beats = [];
  function add(name, duration){
    beats.push({ name, at });
    at += duration;
  }
  add('banner', T.bannerMs);
  add('chest', T.chestDropMs);
  add('open', T.lidMs);
  for (const item of items) if (item.id !== 'card_bonebud') add(item.id, T.lootMs);
  if (newCard){
    add('back', T.cardBackMs);
    add('flip', T.flipMs / 2);
    add('face', T.flipMs / 2);
  }
  add('continue', 0);
  return beats;
}
