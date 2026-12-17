// Critter voices (owner 2026-12-16): every critter has the 4 sounds a classic MMO gives a monster: move (hop), attack, ouch, die.
// Second pass, same day: the first WebAudio-made voices sounded "computer-made and stiff" (owner; earshot judged 20 of 24
// code-synthesized), so these are real recordings made cute: toy and mouse squeaks, lip pops, bubbles, leaves, a giggle,
// pitched up and layered. Files: audio/sfx/mob/<kind>-<slot>-<take>.wav; how they were made: tools/mob-voices/README.md.
// The blade sound is Sound.swordCut and the body thud is Sound.mobHit; this file is only the critter's own voice.
// Loudness and range: TUNING.mobSfx.

const KINDS = ['jelly', 'moss', 'beetle', 'spiky', 'bonelet', 'frost'], SLOTS = ['move', 'attack', 'ouch', 'die'], TAKES = 2;
/* the night-hunter skeleton (owner 2026-12-16): its own slots and take counts; moan (3 takes) while it hunts, crumble at dawn. Made by tools/night/build-night.py */
const OWN = { nightbone: { move: 2, attack: 2, ouch: 2, die: 2, moan: 3, crumble: 2 }, piece: { open: 2, shut: 2, knock: 2, latch: 2, place: 2, bash: 2 } };   /* piece = door / gate / building sounds (night hunters Part 2, tools/night/build-pieces.py) */
const takes = (kind, slot) => OWN[kind] ? OWN[kind][slot] || 0 : KINDS.includes(kind) && SLOTS.includes(slot) ? TAKES : 0;
export const MOB_SAMPLES = [...KINDS.flatMap(k => SLOTS.flatMap(s => Array.from({ length: TAKES }, (_, i) => `${k}-${s}-${i + 1}`))),
  ...Object.entries(OWN).flatMap(([k, o]) => Object.entries(o).flatMap(([s, n]) => Array.from({ length: n }, (_, i) => `${k}-${s}-${i + 1}`)))];

/* true when this kind has its own voice (else the caller falls back to the shared sound) */
export const hasVoice = kind => KINDS.includes(kind) || !!OWN[kind];
/* plays one sound now: slot = move | attack | ouch | die; S = { sample name: AudioBuffer } (a sample still loading is skipped) */
export function mobVoice(ctx, out, S, kind, slot, vol = 1){
  const n = takes(kind, slot); if (!n || vol <= .001) return false;
  const b = S && S[`${kind}-${slot}-${1 + (Math.random() * n | 0)}`]; if (!b) return true;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = 1 + (Math.random() - .5) * .08;   // a small pitch wobble so repeats never sound the same
  g.gain.value = vol; s.connect(g); g.connect(out); s.start(ctx.currentTime + .005); return true;
}
