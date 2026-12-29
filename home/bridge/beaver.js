import { LINES as RECORDED_LINES, FACE, MOOD, VOICE_FILES } from './lines.js';
import { C_LINES } from './c/lines.js';
import { BAND_LINES } from './band-lines.js';
import { splitSpeech } from '/engine/rooms/quest/speech.js';

const LINES = { ...RECORDED_LINES, ...C_LINES, ...BAND_LINES };
const RECORDED = new Set([...VOICE_FILES, ...Object.keys({ ...C_LINES, ...BAND_LINES }).flatMap(id => [id + '-th', id + '-en'])]);
const MUTE_KEY = 'fc-bridge-mute';
// Only the moments Beaver walks in to talk (job intro, first tutorial) blur the scene.
const BIG_LINE = /^(?:(?:[bc]-)?(?:g2|d1|j2|m1|c1|n1)(?:$|[-_]|[abc]$)|hi\d|c-drag$)/;
const MOUTH_BEATS = [89, 134, 74, 106, 121, 92];
const art = name => new URL(`../art/${name}`, import.meta.url).href;
const CSS = `
#bBeaver{position:absolute;inset:0;z-index:25;display:none;color:#3A1F08;pointer-events:none}
#bBeaver.show{display:block}
#bBeaver.big.show{pointer-events:auto;touch-action:manipulation}
@media (orientation:portrait){#bBeaver.show{display:none}}
#bBeaver .bTalkShade{position:absolute;inset:0;background:rgba(40,20,5,.25);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:bTalkFade .3s ease-out both;transition:opacity .35s ease-out}
#bBeaver.big.finished .bTalkShade{opacity:0}
#bBeaver:not(.big) .bTalkShade{display:none}
#bBeaver .bTalkBust{position:absolute;left:var(--talk-left,12px);bottom:var(--talk-bottom,0px);height:min(30vh,145px);aspect-ratio:509/720}
#bBeaver .bTalkBust img{position:absolute;inset:0;width:100%;height:100%}
#bBeaver .bTalkBust img+img{visibility:hidden}
#bBeaver.mouth-open .bTalkBust img:first-child{visibility:hidden}
#bBeaver.mouth-open .bTalkBust img+img{visibility:visible}
#bBeaver .bTalkFrame{box-sizing:border-box;position:absolute;left:calc(var(--talk-left,12px) + min(21vh,103px) - 4px);bottom:calc(var(--talk-bottom,0px) + 5px);width:min(47vw,var(--talk-width,360px));padding:5px;border:3px solid #3A1F08;border-radius:12px;background:#B57A4E url("${art('ui-wood/oak-tile.webp')}") 0 0/160px repeat;box-shadow:0 4px #3A1F08}
#bBeaver .bTalkPaper{background:#F5E6D3;border:2px solid #3A1F08;border-radius:7px;padding:10px 8px 5px}
#bBeaver .bTalkText{margin:0;padding:4px 0;font:700 clamp(18px,2.3vw,20px)/1.35 var(--fc-font-body,Prompt,sans-serif);text-wrap:balance;overflow-wrap:anywhere}
#bBeaver .bTalkName{position:absolute;left:12px;top:-15px;background:#F2A33A;border:2px solid #3A1F08;border-radius:8px;padding:1px 8px;font-size:16px;font-weight:700;line-height:1.35}
#bBeaver .bTalkCue{display:none;text-align:right;color:#754920;font-size:16px;line-height:1.35}
#bBeaver.big .bTalkCue{display:block;position:absolute;right:16px;bottom:12px}
#bBeaver.big.finished .bTalkCue{animation:bTalkCue .9s infinite ease-in-out}
#bBeaver.big .bTalkBust{left:clamp(12px,12vw,180px);bottom:0;height:min(57vh,460px);animation:bTalkRise .22s ease-out both}
#bBeaver.big .bTalkFrame{left:calc(clamp(12px,12vw,180px) + min(40vh,325px) - 8px);bottom:14px;width:min(55vw,680px);padding:8px;border-radius:14px;animation:bTalkFade .18s both}
#bBeaver.big .bTalkPaper{display:flex;flex-direction:column;justify-content:center;min-height:min(22vh,150px);box-sizing:border-box;padding:16px 16px 22px}
#bBeaver.big .bTalkText{font-size:clamp(22px,calc(1.6vw + 1.6vh),32px)}
#bBeaver.big .bTalkName{left:18px}
@keyframes bTalkFade{from{opacity:0}}
@keyframes bTalkRise{0%{translate:0 100%}78%{translate:0 -4px}100%{translate:0 0}}
@keyframes bTalkCue{50%{translate:0 -3px}}
@media (prefers-reduced-motion:reduce){#bBeaver.big .bTalkBust{animation:bTalkFade .18s both}#bBeaver.big.finished .bTalkCue{animation:none}}
`;

export function createBeaver({ root, lang, scene, safeRect, sfx = null, band = 'a' }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const card = document.createElement('div');
  card.id = 'bBeaver';
  const name = lang === 'th' ? 'ลุงบีเวอร์' : 'Uncle Beaver';
  card.innerHTML = `<div class="bTalkShade"></div><div class="bTalkBust" aria-hidden="true">
    <img alt="" src="${art('bridge-v5talk/bust-shut.webp')}"><img alt="" src="${art('bridge-v5talk/bust-open.webp')}">
    </div><div class="bTalkFrame"><div class="bTalkName">${name}</div><div class="bTalkPaper">
    <p class="bTalkText" aria-live="polite"></p><div class="bTalkCue">${lang === 'th' ? 'แตะเพื่อไปต่อ ▸' : 'Tap to continue ▸'}</div>
    </div></div>`;
  root.append(card);
  const frame = card.querySelector('.bTalkFrame');
  const words = card.querySelector('.bTalkText');

  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch {}
  let cur = null, last = null, queue = [], timer = 0, audio = null, run = 0;
  let mouthTimer = 0, pendingActivation = false, finished = false, fit = null;

  function talking(on) {
    if (card.classList.contains('talking') === on) return;
    card.classList.toggle('talking', on);
    scene.setBeaverFace(on ? 1 : 0);
    sfx?.duck(on);
    clearTimeout(mouthTimer);
    card.classList.toggle('mouth-open', on);
    if (on) {
      let beat = 0;
      const swap = () => {
        card.classList.toggle('mouth-open');
        mouthTimer = setTimeout(swap, MOUTH_BEATS[beat++ % MOUTH_BEATS.length]);
      };
      mouthTimer = setTimeout(swap, MOUTH_BEATS[beat++]);
    }
  }
  function stopVoice() {
    run++;
    clearTimeout(timer);
    pendingActivation = false;
    if (audio) { audio.pause(); audio = null; }
    globalThis.speechSynthesis?.cancel();
    talking(false);
  }
  function next() {
    stopVoice();
    const done = cur?.onClose;
    if (queue.length) show(queue.shift());
    else {
      cur = null;
      relayout();
    }
    done?.();
  }
  function finish() {
    if (finished) return;
    stopVoice();
    finished = true;
    card.classList.add('finished');
    timer = setTimeout(next, cur.big ? 1200 : 600);
  }
  function voice(id) {
    const text = LINES[id][lang];
    const estimate = Math.max(1800, 700 + text.length * (lang === 'th' ? 65 : 45));
    if (muted) {
      timer = setTimeout(finish, estimate);
      return;
    }
    const token = run, key = `${id}-${lang}`;
    if (!RECORDED.has(key)) {
      const synth = globalThis.speechSynthesis;
      const parts = synth ? splitSpeech(text, lang) : [];
      let remaining = parts.length;
      timer = setTimeout(() => { synth?.cancel(); finish(); }, estimate);
      for (const part of parts) {
        const utterance = new SpeechSynthesisUtterance(part.text);
        utterance.lang = part.lang;
        utterance.onstart = () => { if (token === run) talking(true); };
        utterance.onend = utterance.onerror = () => {
          if (token === run && --remaining === 0) finish();
        };
        synth.speak(utterance);
      }
      return;
    }
    const a = new Audio(new URL(`../voice/beaver/${key}.mp3`, import.meta.url).href);
    audio = a;
    a.volume = 1;
    a.addEventListener('playing', () => { if (audio === a) talking(true); });
    a.addEventListener('waiting', () => { if (audio === a) talking(false); });
    a.addEventListener('ended', () => { if (audio === a) finish(); });
    a.addEventListener('error', () => { if (audio === a) finish(); });
    timer = setTimeout(() => { if (audio === a) finish(); }, estimate * 1.5 + 3000);
    a.play().catch(error => {
      if (audio !== a) return;
      pendingActivation = error.name === 'NotAllowedError';
      clearTimeout(timer);
      timer = setTimeout(finish, estimate);
    });
  }

  function show(line) {
    stopVoice();
    cur = line;
    last = line.base;
    finished = false;
    if (line.big && !card.classList.contains('show')) sfx?.play?.('dialog-open');
    card.classList.toggle('big', line.big);
    card.classList.remove('finished');
    words.textContent = LINES[line.id][lang];
    relayout();
    voice(line.id);
  }
  function say(base, { queue: enqueue = false, big, onClose } = {}) {
    const id = band !== 'a' && LINES[band + '-' + base] ? band + '-' + base : base;
    if (!LINES[id]) { onClose?.(); return; }
    const line = { id, base, big: big ?? BIG_LINE.test(id), onClose };
    if (enqueue && cur) { queue.push(line); return; }
    const dropped = dropAll();
    show(line);
    for (const done of dropped) done();
  }
  function dropAll() {
    const dropped = [cur, ...queue].map(line => line?.onClose).filter(Boolean);
    if (cur) cur.onClose = null;
    queue = [];
    return dropped;
  }
  function replay() {
    if (last) say(last, { big: true });
  }
  function advance() {
    if (finished) next();
    else finish();
  }
  card.addEventListener('click', () => {
    if (cur?.big) advance();
  });
  for (const event of ['pointerdown', 'pointerup', 'keydown']) {
    addEventListener(event, e => {
      if (event === 'keydown' && cur?.big && card.classList.contains('show') &&
          ['Enter', ' ', 'Escape'].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) advance();
        return;
      }
      if (pendingActivation && cur && e.isTrusted && navigator.userActivation?.isActive) {
        stopVoice();
        voice(cur.id);
      }
    }, true);
  }

  function relayout() {
    const modal = root.querySelector('.bmodal');
    fit = cur ? (modal ? 'modal' : cur.big ? 'big' : 'small') : null;
    card.classList.toggle('show', !!cur && !modal);
    if (fit !== 'small') return;
    const safe = safeRect();
    const bustWidth = Math.min(.21 * innerHeight, 103);
    const left = Math.max(safe.l + 4, Math.min(16, scene.launcherRect()?.l ?? 12));
    card.style.setProperty('--talk-left', `${left}px`);
    card.style.setProperty('--talk-bottom', `${innerHeight - safe.b}px`);
    card.style.setProperty('--talk-width', `${safe.r - left - bustWidth - 4}px`);
  }

  addEventListener('resize', relayout);
  const observer = new MutationObserver(records => {
    if (cur && records.some(m => !card.contains(m.target))) relayout();
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  return {
    say, replay, relayout,
    stop() { const dropped = queue.map(line => line.onClose).filter(Boolean); queue = []; next(); for (const done of dropped) done(); },
    skip: next,
    get muted() { return muted; },
    setMuted(on) {
      muted = !!on;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
      if (muted && cur && !finished) {
        stopVoice();
        voice(cur.id);
      }
    },
    get current() { return cur && { id: cur.id, base: cur.base, face: FACE[cur.base] ?? 0, mood: MOOD[cur.base], queued: queue.map(line => line.id) }; },
    get fit() { return fit; },
    get anchor() {
      if (fit !== 'small') return null;
      const r = frame.getBoundingClientRect();
      return { box: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
    },
    get el() { return card; },
  };
}
