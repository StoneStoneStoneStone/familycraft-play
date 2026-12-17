import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { glyph } from './bonebud-icons.js';

export function attachSpeaker(root, game, def, id, text){
  const button = root.querySelector('.npc-replay');
  const stem = id + '-' + i18n.lang;
  const lang = i18n.lang === 'th' ? 'th-TH' : 'en-GB';
  const synth = window.speechSynthesis;
  let audio, speaking = false;
  function stop(){
    audio?.pause();
    audio = null;
    if (speaking) synth.cancel();
    speaking = false;
  }
  function speak(){
    if (!synth || !game.sound.on || !root.isConnected) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.pitch = TUNING.bossTalk.voicePitch;
    utterance.rate = TUNING.bossTalk.voiceRate;
    const voices = synth.getVoices();
    const match = voices.find(v => v.lang === lang) || voices.find(v => v.lang.split('-')[0] === i18n.lang);
    if (match) utterance.voice = match;
    speaking = true;
    synth.speak(utterance);
  }
  function play(tapped){
    stop();
    if (!game.sound.on) return;
    if (!def.clips.includes(stem)){
      if (tapped) speak();
      return;
    }
    const clip = audio = new Audio(def.voice + stem + '.mp3');
    clip.play().catch(() => { if (tapped && audio === clip) speak(); });
  }
  button.type = 'button';
  button.innerHTML = glyph('speaker');
  button.setAttribute('aria-label', i18n.lang === 'th' ? 'อ่านออกเสียง' : 'Read aloud');
  button.onclick = () => play(true);
  play(false);
  return stop;
}

export function showLectern(npcs, card, last){
  const root = npcs.dlg, def = npcs.talking.def, en = i18n.lang === 'en';
  const quiz = !!card.choices, required = !!card.choices?.some(c => c.choose);
  npcs.stopSpeaker?.();
  clearInterval(npcs.tw);
  npcs.tw = null;
  root.classList.toggle('npc-answer-required', required);
  root.classList.toggle('npc-answers', quiz);
  root.style.setProperty('--pop-time', TUNING.bossTalk.badgePopMs + 'ms');
  root.innerHTML = `<div class="scene">
    <div class="portrait"><img class="bust" alt=""><b class="who nameplate"></b></div>
    <div class="board">
      <div class="heading"><h1 class="plank">${en ? 'Quiz!' : 'ทายสิ!'}</h1></div>
      <div class="frame"><i class="fasteners"></i>
        <div class="paper question-row"><p class="line"></p><button class="npc-replay listen"></button></div>
        <div class="tiles"></div><small class="note"></small>
      </div>
    </div></div>`;
  root.querySelector('.bust').src = def.bust + card.face + def.ext;
  root.querySelector('.who').textContent = def[i18n.lang];
  const heading = root.querySelector('.heading'), frame = root.querySelector('.frame');
  if (!quiz) heading.remove();
  if (!required){
    const next = document.createElement('button');
    next.className = 'next action';
    next.textContent = def.words[i18n.lang][last ? 'close' : 'next'];
    next.insertAdjacentHTML('beforeend', glyph('arrow'));
    next.onclick = () => npcs.next();
    (quiz ? heading : frame).append(next);
  }
  const tiles = root.querySelector('.tiles');
  if (!quiz) tiles.remove();
  else {
    frame.classList.add('quiz-frame');
    tiles.classList.toggle('numbers', card.choices.every(c => !c.icon && /^[\d.,]+$/.test(c.label)));
    for (const choice of card.choices){
      const tile = document.createElement('button');
      tile.className = 'opt tile';
      tile.disabled = !choice.choose;
      tile.onclick = choice.choose;
      if (choice.icon){
        tile.innerHTML = '<span class="well"><img alt=""></span>';
        tile.querySelector('img').src = choice.icon;
      }
      const label = document.createElement('span');
      label.className = 'tile-label';
      label.textContent = choice.label;
      tile.append(label);
      if (choice.result){
        tile.dataset.result = choice.result;
        const right = choice.result === 'right';
        const result = right ? (en ? 'Correct' : 'ถูก') : (en ? 'Incorrect' : 'ผิด');
        tile.setAttribute('aria-label', choice.label + ' ' + result);
        tile.insertAdjacentHTML('beforeend', '<span class="mark">' + glyph(choice.result) + '</span>');
      }
      tiles.append(tile);
    }
  }
  npcs.stopSpeaker = attachSpeaker(root, npcs.g, def, card.id, card.text);
  const p = root.querySelector('.line');
  if (quiz) p.textContent = card.text;
  else npcs.typeCard(p, card);
}
