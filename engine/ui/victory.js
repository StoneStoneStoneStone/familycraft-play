import { TUNING } from '../data/tuning.js';
import { victoryBeats } from '../rooms/dungeon/victory-logic.js';
import { rewardName } from './reward.js';
import { i18n } from '../core/i18n.js';

const art = 'img/ui/victory/';
const pair = (th,en) => `<span lang="${i18n.lang}">${i18n.lang === 'en' ? en : th}</span>`;   /* one language on screen (owner 2027-01-01) */
const drops = { bone_bud_bone: 'pickup-stone', apple: 'harvest', coins: 'pickup-metal' };

export function openVictory(g, items, newCard, bonus, grant, finish){
  const T = TUNING.victory, beats = victoryBeats(items, newCard);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const panel = document.createElement('dialog');
  panel.id = 'victory';
  panel.dataset.beat = 'death';
  panel.setAttribute('aria-label', i18n.lang === 'en' ? 'Victory!' : 'ชนะแล้ว!');
  panel.innerHTML = `
    <h1>${pair('ชนะแล้ว!', 'Victory!')}</h1>
    <div class="v-stage">
      <img class="v-boss" src="img/npc/bonebud/defeat.webp" alt="${i18n.one('โบนบัด / Bone Bud')}">
      <div class="v-chest" hidden role="img" aria-label="${i18n.one('หีบรางวัล / Reward chest')}">
        <img src="${art}chest.webp" alt=""><img src="${art}chest.webp" alt="">
      </div>
      <div class="v-loot" aria-live="polite" hidden></div>
      ${newCard ? `<div class="v-card" hidden>
        <img src="${art}card-back.webp" alt="${i18n.one('หลังการ์ด / Card back')}">
        <img src="${art}card-bonebud.webp" alt="${i18n.one('การ์ดโบนบัด / Bone Bud card')}">
      </div>` : ''}
    </div>
    <div class="v-caption">Bone Bud</div>
    <section hidden>
      ${newCard ? `<h1>${pair('การ์ดใหม่!', 'New card!')}</h1>
      <div class="v-caption">${pair('เก็บเข้าชุดแล้ว','Added to collection')}</div>` : ''}
      <button type="button" hidden>${pair('ไปต่อ','Continue')}</button>
    </section>`;
  const find = selector => panel.querySelector(selector);
  const title = find('h1'), caption = find('.v-caption'), chest = find('.v-chest');
  const loot = find('.v-loot'), card = find('.v-card'), button = find('button');
  for (const { id,n } of items){
    if (id === 'card_bonebud') continue;
    const drop = document.createElement('div');
    drop.dataset.item = id;
    drop.style.visibility = 'hidden';
    const src = id === 'coins' ? 'img/dress/ui/coin.png' : 'img/items/' + id + '.png';
    drop.innerHTML = `<img src="${src}" alt="${rewardName(id)}"><b>×${n}</b>`;
    loot.append(drop);
  }
  const wasTalking = g.talking;
  g.talking = true;
  g.player.mineUp();
  document.body.classList.add('victorious');
  document.body.append(panel);
  panel.showModal();
  let index = 0, timer, granted = false;
  function collect(){
    if (granted) return;
    granted = true;
    grant();
  }
  function tally(){
    find('.v-boss').hidden = chest.hidden = true;
    title.innerHTML = pair('รับของแล้ว!', 'Loot collected!');
    loot.hidden = false;
    caption.hidden = !bonus;
    if (bonus) caption.innerHTML = pair('รวมโบนัสตอบถูก +' + bonus,'Includes +' + bonus + ' quiz coins');
  }
  function reveal(){
    title.hidden = loot.hidden = caption.hidden = find('.v-boss').hidden = chest.hidden = true;
    card.hidden = find('section').hidden = false;
    panel.classList.add('v-front');
  }
  function settle(){
    if (!newCard){
      tally();
      for (const drop of loot.children) drop.style.visibility = '';
    }
    find('section').hidden = button.hidden = false;
    button.focus({ preventScroll: true });
  }
  function advance(){
    clearTimeout(timer);
    if (index >= beats.length) return;
    for (const animation of panel.getAnimations({subtree:true})) animation.finish();
    const { name, at } = beats[index++];
    panel.dataset.beat = name;
    if (name === 'banner'){
      g.sound.take('levelup');
      g.player.action = { type:'cheer', t:0, dur:T.victoryCheerMs / 1000 };
      title.animate([{transform:'translateY(100%)', opacity:0},{}],T.bannerRiseMs);
    } else if (name === 'chest'){
      find('.v-boss').hidden = true;
      chest.hidden = false;
      caption.innerHTML = pair('เจอหีบแล้ว!','Treasure found!');
      chest.animate([{ transform:'translateY(-90%) scale(.45)' },{transform:'translateY(0) scale(1)'}],
        { duration:T.chestDropMs, easing:'ease-in' });
    } else if (name === 'open'){
      collect();
      g.sound.take('land');
      chest.lastElementChild.animate([{transform:'translateY(31%) scaleY(.8)'},{transform:'none'}],
        { duration:T.lidMs, easing:'ease-out' });
    } else if (drops[name]){
      if (loot.hidden){
        tally();
        g.sound.take('pickup-metal');
        chest.hidden = false;
        chest.style.position = 'absolute';
        chest.style.zIndex = '-1';
        chest.animate([{ transform:'scale(1)', opacity:1 },{ transform:'translateY(35%) scale(.45)', opacity:0 }],
          { duration:T.lootMs, fill:'forwards' });
      }
      const drop = find('[data-item="' + name + '"]');
      drop.style.visibility = '';
      const r = drop.getBoundingClientRect(), dx = innerWidth / 2 - r.left - r.width / 2;
      drop.animate([{transform:`translate(${dx}px,45%) scale(.2)`},
        {transform:`translate(${dx/2}px,-32%) scale(1.1)`},{transform:'none'}],T.lootMs);
      g.sound.take(drops[name],name === 'coins' ? 1 : 0);
    } else if (name === 'back'){
      if (loot.hidden) tally();
      card.hidden = false;
      card.animate([{transform:'translateY(90%) scale(.4)',opacity:0},{}],{duration:T.cardBackMs,easing:'ease-out'});
      g.sound.take('ting');
    } else if (name === 'flip'){
      const from = card.getBoundingClientRect();
      reveal();
      const to = card.getBoundingClientRect();
      const x = from.left + from.width/2 - to.left - to.width/2;
      card.animate([{transform:`translateX(${x}px) scale(${from.height/to.height}) rotate(6deg)`},
        {transform:'perspective(1000px) rotateY(90deg)'}],{duration:T.flipMs/2,fill:'forwards'});
    } else if (name === 'face'){
      card.getAnimations().forEach(a => a.cancel());
      card.classList.add('v-shine');
      card.animate([{transform:'perspective(1000px) rotateY(-90deg)'},{transform:'none'}],T.flipMs/2);
      g.sound.take('rare');
    } else settle();
    if (index < beats.length) timer = setTimeout(advance,beats[index].at - at);
  }
  panel.oncancel = e => e.preventDefault();
  panel.onkeydown = e => {
    e.stopPropagation();
    if (button.hidden && ['Enter',' '].includes(e.key)){ e.preventDefault(); advance(); }
  };
  panel.onclick = e => {
    if (!panel.open) return;
    if (button.hidden) return advance();
    if (!button.contains(e.target)) return;
    g.sound.take('ui-pop');
    panel.close();
    panel.remove();
    document.body.classList.remove('victorious');
    g.talking = wasTalking;
    finish();
  };
  panel.style.setProperty('--flip',T.flipMs / 2 + 'ms');
  if (reduced){
    collect();
    panel.dataset.beat = 'continue';
    if (newCard){ reveal(); card.classList.add('v-shine'); }
    settle();
  } else timer = setTimeout(advance,beats[0].at);
}
