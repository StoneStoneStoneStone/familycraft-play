# Critter voices (audio/sfx/mob)

Owner 2026-12-16: the first set (WebAudio tones) sounded "computer-made and stiff"; earshot agreed (20 of 24 judged
code-synthesized). This set is built from real recordings instead and pitched up so the critters sound small and cute.

How it was made (free, local, no paid generation):
1. `~/.venvs/earshot/bin/earshot make --spec tools/mob-voices/parts.json -o <parts>`: earshot's learned
   real-recording designs (toy squeak, mouse squeak, lip pop, kiss, frog croak, puppy whimper, children laughing,
   bubbles, bubble wrap, cloth rustle, twigs, hollow knocks, dice, snow steps, robin chirp...).
2. `python3 tools/mob-voices/build-mob.py <out>` (run where `snd/parts/` holds step 1's files): ffmpeg trims,
   pitches up (asetrate), layers and levels each `<kind>-<slot>-<take>.wav` (move -22, attack/ouch -17, die -16 LUFS).
3. Check: `earshot realness <out>` (this set: 41 real, 7 uncertain, 0 synthesized) and
   `earshot rank "a cute little animal squeak" <out>/*-ouch-* <out>/*-attack-*`.

The game picks one of the 2 takes at random and wobbles its pitch a little (engine/fx/mob-voices.js).
