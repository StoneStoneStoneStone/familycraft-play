import { store } from '../../core/core.js';
import { TUNING } from '../../data/tuning.js';

export const HOME_SAVE = 'fc-save2-home';

export function recordBossWin(save, seconds){
  const first = !save.bonebud_won;
  save.bonebud_won = true;
  if (Number.isFinite(seconds) && seconds > 0 && (!(save.bonebud_best > 0) || seconds < save.bonebud_best))
    save.bonebud_best = seconds;
  return first;
}

export function bossLoot(first, roll = Math.random){
  const T = TUNING.dungeon;
  if (first) return [
    { id: 'bone_bud_bone', n: T.firstWinBones }, { id: 'apple', n: T.firstWinApples },
    { id: 'coins', n: T.firstWinCoins }, { id: 'card_bonebud', n: 1 }
  ];
  const min = Math.round(T.repeatBonesMin), max = Math.max(min, Math.round(T.repeatBonesMax));
  return [{ id: 'bone_bud_bone', n: min + Math.floor(roll() * (max - min + 1)) }, { id: 'coins', n: T.repeatCoins }];
}

export function secretLoot(openedBefore){
  return openedBefore ? [{ id: 'coins', n: TUNING.dungeon.chestCoins }] : [{ id: 'sword_stone', n: 1 }];
}

// Dungeon inventories are temporary. Stage the awarded gear for the next home load.
export function carryLoot(save, items){
  const pending = save.dungeonLoot ??= {};
  for (const { id, n } of items)
    if (id !== 'coins' && id !== 'card_bonebud' && n > 0) pending[id] = (pending[id] || 0) + n;
  store.set(HOME_SAVE, save);
}
