import { cue } from '../rooms/dungeon/audio.js';
import { ITEMS } from '../items/items.js';
import { cards } from '../data/cards.js';
import { iconOf } from './hud.js';
import { i18n } from '../core/i18n.js';

const partyLoot = new WeakMap();
const active = new WeakMap();
const names = {
  coins: 'เหรียญ / Coins',
  card_bonebud: 'การ์ด Bone Bud / Bone Bud card'
};
export const rewardName = id => names[id] || (ITEMS[id] ? rewardItemName(id) : id);

function rewardItemName(id){
  return [i18n.t(id, null, 'th'), i18n.t(id, null, 'en')].join(' / ');
}

const rewardWords = (th, en) => i18n.lang === 'en' ? en : th;
function rewardLocale(text){
  const [th, en = th] = text.split(' / ');
  return rewardWords(th, en);
}

function element(tag, className, text){
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function itemView({ id, n }, detail = false){
  const item = element('li', 'reward-item');
  item.dataset.item = id;
  const icon = element('span', 'reward-icon');
  icon.setAttribute('aria-hidden', 'true');
  if (id === 'card_bonebud')
    icon.append(element('span', 'reward-card'), element('span', 'reward-bone'));
  else if (id === 'coins') icon.append(element('span', 'reward-coin'));
  else icon.innerHTML = iconOf(id);
  const label = element('strong', '');
  if (n > 1 || id === 'coins') label.append(element('span', 'vault-quantity', n + ' × '));
  label.append(rewardLocale(rewardName(id)));
  item.append(icon, label);
  if (detail && id === 'card_bonebud') item.append(element('small', '', rewardWords('เก็บไว้ในสมุดการ์ด', 'Saved to your card book')));
  return item;
}

export function grantReward(g, items, reason){
  for (const { id, n } of items){
    if (id === 'coins') g.coins.add(n, reason);
    else if (id === 'card_bonebud') cards.own('bonebud');
    else g.inv.add(id, n);
  }
}

export function clearFamilyRewards(g){
  partyLoot.delete(g);
}

export function receiveReward(g, id, items){
  if (!Array.isArray(items)) return;
  items = items.filter(item => item && (Object.hasOwn(ITEMS, item.id) || Object.hasOwn(names, item.id)) &&
    Number.isSafeInteger(item.n) && item.n > 0);
  if (!items.length) return;
  if (!partyLoot.has(g)) partyLoot.set(g, new Map());
  partyLoot.get(g).set(id, items);
  active.get(g)?.family();
}

export function openReward(g, { items, title, reason = 'reward' }){
  if (active.has(g)) return active.get(g).done;
  if (!items.length) return Promise.resolve();
  const panel = element('dialog');
  panel.id = 'reward';
  const sheet = element('div', 'reward-sheet vault-frame');
  const heading = element('h2', '', rewardLocale(title));
  heading.id = 'reward-title';
  panel.setAttribute('aria-labelledby', heading.id);
  const stage = element('div', 'reward-stage');
  stage.setAttribute('aria-live', 'polite');
  const next = element('button', 'reward-next', rewardWords('แตะเพื่อเปิด', 'Tap to open'));
  next.type = 'button';
  const chest = element('span', 'reward-chest');
  chest.setAttribute('aria-hidden', 'true');
  chest.append(element('i'));
  next.prepend(chest);
  const hint = element('small', 'reward-hint');
  next.append(hint);
  const family = element('section', 'reward-family');
  family.hidden = true;
  family.append(element('h3', '', rewardWords('ครอบครัวได้อะไร', 'What the family got')));
  const rows = element('div', 'reward-family-rows');
  family.append(rows);
  sheet.append(heading, stage, family, next);
  panel.append(sheet);
  document.body.append(panel);

  const id = g.net?.on ? g.net.id : 'me';
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  const renderFamily = () => {
    if (family.hidden) return;
    const loot = partyLoot.get(g) || new Map();
    const peers = new Set([id, ...loot.keys(), ...(g.net?.remotes?.keys() || [])]);
    rows.replaceChildren(...Array.from(peers, peerId => {
      const row = element('div', 'reward-family-row');
      const name = peerId === id ? rewardWords('คุณ', 'You') : g.net?.remotes?.get(peerId)?.s?.nm || rewardWords('สมาชิกครอบครัว', 'Family member');
      row.append(element('b', '', name));
      if (loot.has(peerId)){
        const list = element('ul');
        list.append(...loot.get(peerId).map(item => itemView(item)));
        row.append(list);
      } else row.append(element('small', '', rewardWords('กำลังเปิดหีบ', 'Opening chest')));
      return row;
    }));
  };
  active.set(g, { done, family: renderFamily });
  grantReward(g, items, reason);
  receiveReward(g, id, items);
  if (g.net?.on) g.net.send({ k: 'reward', id, items });

  let taps = 0, index = 0;
  const dungeonSound = (name, step) => { if (reason === 'bonebud_win') cue(g, name, step); };
  function showItem(){
    dungeonSound('rewardItem');
    const current = element('ul', 'reward-current');
    current.append(itemView(items[index++], true));
    stage.replaceChildren(current);
    next.textContent = index === items.length ? rewardWords('ดูของทั้งหมด', 'See all rewards') : rewardWords('ชิ้นถัดไป', 'Next item');
  }
  next.onclick = () => {
    if (taps < 3){
      taps++;
      dungeonSound('rewardTap', taps - 1);
      if (taps < 3){
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches){
          chest.getAnimations().forEach(animation => animation.cancel());
          chest.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-7deg)' },
            { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }], { duration: 360 });
        }
        hint.textContent = taps + ' / 3';
        return;
      }
      dungeonSound('rewardBurst');
      sheet.classList.add('burst');
      showItem();
      chest.classList.add('reward-burst-chest');
      stage.append(chest);
    } else if (index < items.length) {
      sheet.classList.remove('burst');
      showItem();
    } else if (family.hidden) {
      sheet.classList.remove('burst');
      const summary = element('ul', 'reward-summary');
      summary.append(...items.map(item => itemView(item)));
      stage.replaceChildren(summary);
      family.hidden = false;
      renderFamily();
      next.textContent = rewardWords('เสร็จแล้ว', 'Done');
    } else { dungeonSound('rewardConfirm'); panel.close(); }
  };
  panel.addEventListener('keydown', event => event.stopPropagation());
  panel.addEventListener('cancel', event => event.preventDefault());
  panel.addEventListener('close', () => {
    panel.remove();
    active.delete(g);
    g.talking = wasTalking;
    finish();
  }, { once: true });
  const wasTalking = g.talking;
  g.talking = true;
  g.player?.mineUp();
  panel.showModal();
  next.focus();
  return done;
}
