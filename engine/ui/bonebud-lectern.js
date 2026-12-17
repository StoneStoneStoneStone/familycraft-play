import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { duckVoice } from '../rooms/dungeon/boss-punch.js';
import { lockChoices } from '../rooms/dungeon/boss-talk-logic.js';

const activeSpeakers = new WeakMap();

export function attachSpeaker(root, game, def, id, text){
  // Buttonless combat cues yield to any voice already playing.
  if (!root && activeSpeakers.has(def)) return;
  const button = root?.querySelector('.npc-replay');
  const stem = id + '-' + i18n.lang;
  const lang = i18n.lang === 'th' ? 'th-TH' : 'en-GB';
  const synth = window.speechSynthesis;
  let audio, speaking;
  function release(){
    if (activeSpeakers.get(def) !== stop) return;
    activeSpeakers.delete(def);
    duckVoice(game.sound, false);
  }
  function stop(){
    release();
    audio?.pause();
    audio = null;
    if (speaking) synth.cancel();
    speaking = null;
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
    activeSpeakers.set(def, stop);
    duckVoice(game.sound, true);
    utterance.onend = utterance.onerror = () => {
      if (speaking === utterance){ speaking = null; release(); }
    };
    speaking = utterance;
    synth.speak(utterance);
  }
  function play(tapped){
    activeSpeakers.get(def)?.();
    if (!game.sound.on) return;
    if (!def.clips.includes(stem)){
      if (tapped) speak();
      return;
    }
    const clip = audio = new Audio(def.voice + stem + '.mp3');
    activeSpeakers.set(def, stop);
    duckVoice(game.sound, true);
    clip.onended = () => {
      if (audio === clip){ audio = null; release(); }
    };
    clip.onerror = () => {
      if (audio !== clip) return;
      audio = null;
      release();
      if (tapped) speak();
    };
    clip.play().catch(clip.onerror);
  }
  if (button){
    button.type = 'button';
    button.textContent = i18n.t('budListen');
    button.setAttribute('aria-label', i18n.lang === 'th' ? 'อ่านออกเสียง' : 'Read aloud');
    button.onclick = () => play(true);
  }
  play(false);
  stop.busy = () => !!audio || !!speaking;
  return stop;
}

export function showLectern(npcs, card, last){
  const root = npcs.dlg, def = npcs.talking.def;
  const quiz = !!card.choices, required = !!card.choices?.some(c => c.choose);
  const reveal = quiz && !required, picture = card.choices?.some(c => c.icon);
  const correct = card.choices?.some(c => c.picked && c.result === 'right');
  npcs.stopSpeaker?.();
  clearInterval(npcs.tw);
  npcs.tw = null;
  root.classList.toggle('npc-answer-required', required);
  root.classList.toggle('npc-answers', quiz);
  root.innerHTML = `<section class="counter ${quiz ? 'quiz' : 'talk'} ${picture ? 'picture' : ''} ${reveal ? 'reveal' : ''}">
    <div class="bust"><img alt=""></div>
    <article>
      <h1 class="who plank"></h1>
      <button class="npc-replay listen"></button>
      <div class="question-row"><p class="line"></p></div>
      <small class="note" hidden></small>
    </article></section>`;
  root.querySelector('.bust img').src = def.bust + card.face + def.ext;
  const page = root.querySelector('article');
  page.querySelector('.who').textContent = i18n.t(!quiz ? 'budName' : required ? 'budQuiz' : correct ? 'budRight' : 'budMiss');
  if (quiz){
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    const pick = lockChoices(tiles.children);
    for (const choice of card.choices){
      const tile = document.createElement('button');
      tile.className = 'opt';
      tile.disabled = !choice.choose;
      if (choice.choose) tile.onclick = () => pick(choice.choose);
      if (choice.icon){
        const image = document.createElement('img');
        image.src = choice.icon;
        image.alt = '';
        tile.append(image);
      }
      const label = document.createElement('span');
      label.textContent = choice.label;
      tile.append(label);
      if (choice.result){
        tile.dataset.result = choice.result;
        const mark = document.createElement('small');
        const feedback = document.createElement('div');
        feedback.className = 'mark';
        mark.textContent = i18n.t(choice.result === 'wrong' ? 'budPick' : choice.picked ? 'budPickedRight' : 'budCorrect');
        feedback.append(label, mark);
        tile.append(feedback);
      }
      tiles.append(tile);
    }
    page.append(tiles);
  }
  if (!required){
    const next = document.createElement('button');
    next.className = 'next primary';
    next.textContent = def.words[i18n.lang][last ? 'close' : 'next'];
    next.onclick = () => npcs.next();
    page.append(next);
  }
  npcs.stopSpeaker = attachSpeaker(root, npcs.g, def, card.id, card.text);
  const p = page.querySelector('.line');
  // Reserve the complete line before the typewriter starts. Only shrink outliers.
  const measure = () => {
    if (!page.isConnected) return;
    const current = p.textContent;
    p.style.minHeight = p.style.fontSize = '';
    p.textContent = card.text;
    fitCounter(page);
    if (!quiz){
      p.style.minHeight = p.offsetHeight / parseFloat(getComputedStyle(p).fontSize) + 'em';
      p.textContent = current;
    }
  };
  measure();
  if (!quiz){
    npcs.typeCard(p, card);
    p.style.minHeight = p.offsetHeight / parseFloat(getComputedStyle(p).fontSize) + 'em';
  }
  if (document.fonts.status === 'loading') document.fonts.ready.then(measure);
  page.querySelector('.opt:enabled,.next')?.focus({ preventScroll: true });
}

function fitCounter(page){
  const scene = page.parentElement;
  const scale = parseFloat(getComputedStyle(scene).fontSize);
  for (const label of page.querySelectorAll('.opt span')){
    label.style.fontSize = '';
    const tile = label.closest('.opt');
    const room = tile.clientHeight - (tile.querySelector('.mark') ? 24 : 8) * scale;
    const picture = tile.querySelector('img');
    let size = picture ? 20 : 26;
    while ((label.offsetHeight > room || label.scrollWidth > label.clientWidth) && size > 16)
      label.style.fontSize = --size + 'em';
  }
  const line = page.querySelector('.line');
  let size = scene.classList.contains('talk') ? 24 : 26;
  const reserve = scene.classList.contains('talk') ? 145 : scene.classList.contains('picture') ? 102 : 135;
  while (page.offsetHeight > (390 - reserve) * scale && size > 16)
    line.style.fontSize = --size + 'em';
}
