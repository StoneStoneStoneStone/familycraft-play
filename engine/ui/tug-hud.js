// A toot must never let go of either thumb. Each button owns only the fingers that started there.
import { TUNING } from '../data/tuning.js';

export function createTugHud(game){
  const root = document.getElementById('tugHud'), cue = root.querySelector('#tugCue'), arrow = cue.querySelector('img');
  const H = TUNING.harbour, events = new AbortController(), { signal } = events, holds = {};
  for (const k of ['slowPx','boostPx','hornPx','buttonGap','tugLabelPx','tugCuePx','tugArrowPx','tugStrokePx'])
    root.style.setProperty('--' + k, H[k] + 'px');
  for (const k of ['tugIconPct','tugPressPct']) root.style.setProperty('--' + k, H[k] + '%');
  for (const btn of root.querySelectorAll('button')){
    const key = btn.dataset.tug, ids = holds[key] = new Set();
    const end = e => { ids.delete(e.pointerId); btn.classList.toggle('down', !!ids.size); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); btn.setPointerCapture(e.pointerId); ids.add(e.pointerId); btn.classList.add('down');
      game.input.onAny();
      if (key === 'horn') game.sound.play('horn');
    }, { signal });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) btn.addEventListener(type, end, { signal });
  }
  function reset(){
    for (const btn of root.querySelectorAll('button')){
      const ids = holds[btn.dataset.tug];
      for (const id of ids) if (btn.hasPointerCapture(id)) btn.releasePointerCapture(id);
      ids.clear(); btn.classList.remove('down');
    }
  }
  function show(active){
    if (!active) reset();
    root.hidden = !active; document.body.classList.toggle('tugging', active);
    for (const id of ['act','bar']) document.getElementById(id).inert = active;
  }
  window.addEventListener('blur', reset, { signal });
  return {
    get slow(){ return !!holds.slow.size; }, get boost(){ return !!holds.boost.size; },
    show, reset,
    point(dest, inbound){
      const b = game.player.body, label = inbound ? 'ท่าเรือ / Berth' : 'ประตูทะเล / Sea Gate';
      if (cue.firstElementChild.textContent !== label) cue.firstElementChild.textContent = label;
      // The kit chevron faces right. Stick up follows camera yaw, even while the hull is turning.
      arrow.style.transform = 'rotate(' + (game.cam.yaw - Math.atan2(dest.x - b.x, dest.z - b.z) - Math.PI / 2) + 'rad)';
    },
    dispose(){ show(false); events.abort(); }
  };
}
