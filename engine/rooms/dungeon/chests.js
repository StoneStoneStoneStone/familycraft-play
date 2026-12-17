import { cue } from './audio.js';
import * as THREE from 'three';
import { store } from '../../core/core.js';
import { TUNING } from '../../data/tuning.js';
import { cards } from '../../data/cards.js';
import { clearFamilyRewards, grantReward, openReward, rewardName } from '../../ui/reward.js';
import { HOME_SAVE, bossLoot, carryLoot, recordBossWin, secretLoot } from './rewards.js';
import { FLOOR } from './layout.js';

const projected = new THREE.Vector3();
const homeSave = () => store.get(HOME_SAVE) || {};

function chest(room, position, label, claim, hasModel = false){
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reward-world' + (hasModel ? ' reward-chest-world' : '');
  button.hidden = true;
  button.innerHTML = '<span class="reward-chest" aria-hidden="true"><i></i></span><small></small>';
  button.lastChild.textContent = label + ' [E]';
  document.body.append(button);
  const target = { position, button, opened: false };
  target.open = button.onclick = () => {
    if (!withinReach(room, target)) return;
    target.opened = button.hidden = true;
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
  return [room.rewardChest, room.secretChest].filter(target => target && withinReach(room, target));
}

export function mountSecretChest(room){
  const g = room.game;
  room.secretChest = chest(room, { x: g.world.wx(30), z: g.world.wx(19) }, 'เปิดหีบลับ / Open secret chest', () => {
    cue(g, 'chest');
    const save = homeSave(), items = secretLoot(!!save.dungeonChestOpened);
    save.dungeonChestOpened = true;
    carryLoot(save, items);
    grantReward(g, items, 'dungeon_secret_chest');
    const [{ id, n }] = items;
    g.hud.say(n + ' × ' + rewardName(id), 2300);
  }, true);
}

export function finishBoss(room, seconds){
  const save = homeSave();
  if (!(save.bonebud_best > 0)) save.bonebud_best = Number(localStorage.getItem('bonebud_best')) || 0;
  const first = recordBossWin(save, seconds);
  store.set(HOME_SAVE, save);
  showBossChest(room, first);
}

export function showBossChest(room, first){
  const g = room.game, p = g.player.body, face = g.player.face;
  if (room.rewardChest){
    room.rewardChest.button.remove();
    clearFamilyRewards(g);
  }
  room.rewardFirst = first;
  const newCard = !cards.has('bonebud');
  if (newCard) cards.own('bonebud');
  const reach = TUNING.dungeonRoom.reach / 2;
  const front = { x: p.x + Math.sin(face) * reach, z: p.z + Math.cos(face) * reach };
  const at = p.hits(g.world, front.x, p.y, front.z) ? p : front;
  const items = bossLoot(first).filter(item => item.n > 0);
  if (room.quizCoins > 0){
    const coins = items.find(item => item.id === 'coins');
    if (coins) coins.n += room.quizCoins;
    else items.push({ id: 'coins', n: room.quizCoins });
  }
  if (newCard && !first) items.push({ id: 'card_bonebud', n: 1 });
  room.rewardClosed = false;
  room.rewardChest = chest(room, { x: at.x, z: at.z }, 'เปิดหีบรางวัล / Open reward chest', () => {
    carryLoot(homeSave(), items);
    openReward(g, { items, title: 'รางวัล Bone Bud / Bone Bud rewards', reason: 'bonebud_win' })
      .then(() => {
        room.rewardClosed = true;
        room.afterReward?.();
      });
  });
}

export function positionChests(room){
  const { game: g } = room;
  g.camera.updateMatrixWorld();
  for (const target of [room.rewardChest, room.secretChest]){
    if (!target) continue;
    const { button, position } = target;
    button.hidden = !withinReach(room, target);
    if (button.hidden) continue;
    projected.set(position.x, FLOOR + .5, position.z).project(g.camera);
    if (target === room.secretChest && (projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1)){
      button.hidden = true;
      continue;
    }
    const clamp = THREE.MathUtils.clamp;
    button.style.left = clamp((projected.x + 1) * 50, 12, 88) + '%';
    button.style.top = clamp((1 - projected.y) * 50, 12, 84) + '%';
  }
}
