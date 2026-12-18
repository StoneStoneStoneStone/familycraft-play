// Keeps the sound-effects context awake (owner 2026-12-18: "เสียงในเกมหายหมด เหลือแต่เพลง").
// Browsers suspend a Web Audio context when the phone sleeps, the player switches apps or a call comes in (iOS says 'interrupted').
// The music is an mp3 <audio> that comes back by itself, but the effects only came back on the very first touch, so they stayed silent.
// Now every touch, key and return to the page wakes the context again. getCtx() -> the context or null; make() builds it on the first touch.
export const needsWake = c => !!c && (c.state === 'suspended' || c.state === 'interrupted');

export function keepAwake(getCtx, make, win = globalThis, doc = globalThis.document){
  const wake = gesture => {
    if (doc && doc.hidden) return;
    if (!getCtx() && gesture) make();   /* a context is only built on a touch or key, never on focus (browsers refuse to start it then) */
    const c = getCtx(); if (needsWake(c)) try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  };
  const tap = () => wake(true), back = () => wake(false);
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) win.addEventListener(ev, tap, { passive: true });
  win.addEventListener('pageshow', back); win.addEventListener('focus', back);
  if (doc) doc.addEventListener('visibilitychange', back);
  return tap;
}
