// Start-up order (kid feedback 2026-12-01: "the game is slow to start on the phone").
// The player's own character comes first; helpers (NPCs) and the sculpted monsters wait until the island is on screen,
// so they do not fight the player's model for the phone's slow connection. Also moves the loading bar in game.html.
let playing; const started = new Promise(r => { playing = r; });
/* only game.html has the loading bar (window.FC_LOAD); other pages that share these files (wardrobe, motions, trailer) load everything at once.
   On game.html a late start never holds the background models back for more than 25 s. */
if (typeof window === 'undefined' || !window.FC_LOAD) playing(); else setTimeout(playing, 25000);
const bar = (p, step) => { try{ window.FC_LOAD && window.FC_LOAD.set(p, step); }catch(e){} };
export const boot = {
  started,                                        /* resolves a moment after the first frame is drawn */
  progress: bar,                                  /* progress(0..1, 'files'|'island'|'hero'|'ready') */
  play(){ bar(1, 'ready'); setTimeout(playing, 1200); },
  // wait for the game to be playing, then take turns: one background model at a time, in the order asked
  later(){ const t = boot.queue.then(() => started); boot.queue = t.then(() => new Promise(r => setTimeout(r, 400))); return t; },
  queue: Promise.resolve()
};
