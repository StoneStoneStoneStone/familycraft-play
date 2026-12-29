import { cue } from './audio.js';
import { store } from '../../core/core.js';
import { TUNING } from '../../data/tuning.js';
import { cards } from '../../data/cards.js';
import { clearFamilyRewards, grantReward, receiveReward, rewardName } from '../../ui/reward.js';
import { HOME_SAVE, bossLoot, carryLoot, recordBossWin, secretLoot } from './rewards.js';
import { openVictory } from '../../ui/victory.js';
import { FLOOR } from './layout.js';

const homeSave = () => store.get(HOME_SAVE) || {};

function chest(room, position, claim){
  const target = { position, opened: false };
  target.open = () => {
    if (!withinReach(room, target)) return;
    target.opened = true;
    claim();
  };
  return target;
}

function withinReach(room, target){
  const { player, talking } = room.game, p = player.body, q = target.position;
  if (target === room.secretChest && (!room.doors.chest.open || room.explore.blocked())) return false;
  return !talking && !player.balloon && !target.opened &&
    Math.abs(p.y - FLOOR) < TUNING.dungeonRoom.reach &&
    Math.hypot(p.x - q.x, p.z - q.z) <= TUNING.dungeonRoom.reach;
}

export function reachableChests(room){
  return [room.secretChest].filter(target => target && withinReach(room, target));
}

export function mountSecretChest(room){
  const g = room.game;
  room.secretChest = chest(room, { x: g.world.wx(30), z: g.world.wx(19) }, () => {
    cue(g, 'chest');
    const save = homeSave(), items = secretLoot(!!save.dungeonChestOpened);
    save.dungeonChestOpened = true;
    carryLoot(save, items);
    grantReward(g, items, 'dungeon_secret_chest');
    const [{ id, n }] = items;
    room.journal.complete(n + ' × ' + rewardName(id));
  });
}

export function finishBoss(room, seconds){
  const save = homeSave();
  if (!(save.bonebud_best > 0)) save.bonebud_best = Number(localStorage.getItem('bonebud_best')) || 0;
  const first = recordBossWin(save, seconds);
  store.set(HOME_SAVE, save);
  showBossChest(room, first);
}

export function showBossChest(room, first){
  if (room.victoryStarted) return;
  room.victoryStarted = true;
  const g = room.game;
  clearFamilyRewards(g);
  room.rewardFirst = first;
  const newCard = !cards.has('bonebud');
  const items = bossLoot(first).filter(item => item.n > 0 && item.id !== 'card_bonebud');
  if (room.quizCoins > 0){
    const coins = items.find(item => item.id === 'coins');
    if (coins) coins.n += room.quizCoins;
    else items.push({ id: 'coins', n: room.quizCoins });
  }
  if (newCard) items.push({ id: 'card_bonebud', n: 1 });
  room.rewardClosed = false;
  openVictory(g, items, newCard, room.quizCoins, () => {
    carryLoot(homeSave(), items);
    grantReward(g, items, 'bonebud_win');
    const id = g.net.on ? g.net.id : 'me';
    receiveReward(g, id, items);
    if (g.net.on) g.net.send({ k: 'reward', id, items });
  }, () => {
    room.rewardClosed = true;
    const after = room.afterReward;
    room.afterReward = null;
    after?.call(room);
  });
}
