# Fishing redesign brief (2026-12-16)

You are the design team for FamilyCraft (a cozy voxel co-op game for families, kids aged 4-12, UK curriculum, Thai + English, landscape phones and tablets only). Think as these roles, each writing its own part: **game designer**, **UX designer**, **art director**. Write everything into `design/fishing/redesign-2026-12-16/answer.md`. Then draw the frames asked for at the end.

## What the owner said (2026-12-16, after playing)
- "Wherever I cast, the bobber goes to the same spot." Today each fishing stop has ONE fixed cast cell (`spot.cast` in `engine/rooms/fishing.js` `cast()`); facing or distance does nothing.
- "I keep getting the same fish, it is not much fun." Today each kind of water (sea, creek, pond, river mouth) has only 3 animals: an easy one (any time), a harder day one, a harder night one (`engine/rooms/fishing-rules.js` ROWS, `pickAnimal`). Bait only moves the odds between easy and hard.
- "You said there would be a gauge bar to press and judge the distance, random, whose difficulty depends on the fish, the rod and so on." Today a bite is a single tap inside a time window: window = 0.6 s + 0.25 s x rod power - 0.2 s x difficulty (min 0.35 s).

## What was already approved (build on it, do not undo it)
Read `ref-rules-v2.md` (owner rules v2) and look at `ref-ingame.jpg` (fishing now, with the yellow bite ring) and `ref-catch.jpg` (the catch reveal).
- Rods crafted in 7 tiers (wood to diamond, rod power 1-7). Bait from the Fishy Cat: none / worm / shrimp / glow lure.
- 12 REAL animals with one true kid fact each (learning matters). Fish shadows swim to the bobber; nibbles before the bite; odd finds (junk) as joke catches; bite cue sound C (plop + whistle).
- IMPORTANT history: a "tug gauge" where luck decided was REJECTED on 2026-12-10 ("looks like it takes skill" was the owner's reason to pick timing). So any bar must be **skill (timing), not luck**. "Random" here means the target moves / lands in a random place each time, so you must watch and judge, never memorise.
- Every number goes into `TUNING.fishing` (engine/data/tuning.js) with a Thai label in admin.html.

## Decisions to design: give TWO full options (A and B) for each, then your pick and why
1. **Cast aiming.** How the child decides where the bobber lands (direction from facing, distance from a hold-to-charge power bar, or a target marker on the water you drag/aim, etc). One button play on phones (the big round action button + the joystick). It must stay inside that stop's water and never land on land or a deck. Show what a 4-year-old does vs a 12-year-old.
2. **Fish variety.** More different catches per water so it stays fun: more real species per water (suggest real Thai/UK-friendly species with one true kid fact each, TH <= 40 chars, EN <= 14 words), and/or sizes (S/M/L with weight in grams or kg shown), rarity tiers (common / uncommon / rare / legendary-ish), "deeper / farther cast = bigger or rarer", time of day, weather, and a rule that avoids repeats (e.g. less chance for the animal you just caught). Give a table per water. Keep the fish book (collection) in mind: new entries = new reasons to fish.
3. **Reel / timing bar mini-game** after the bite. A gauge bar where something moves and the child presses at the right moment (or holds and releases). Difficulty from **fish** (speed, zone size, how many presses for big fish), **rod** (bigger zone or slower marker), **bait** (attracts bigger/rarer fish; maybe a small extra help). Must be readable for a 4-year-old (big, clear, forgiving first fish) and still exciting for a 12-year-old (perfect zone, combo). Say what happens on a miss (fish escapes with a funny splash, bait used, as approved). Co-op: friends nearby cheer; can a friend help?
   Length: one catch should take about 2-6 seconds of bar play, never a long chore.

For each option give: the loop step by step, the numbers (as TUNING keys with defaults), the risk, and how it feels. Then **your pick** for each decision and why.

## Art direction rules (hard)
- CI palette (css/brand.css): leaf #6BAF5D / #3F7F3A, oak #B57A4E / #E0A86C / #7A4A22, bark #5A3414, ink #3A1F08, cream #F5E6D3, paper #FFF8EC, sky #A7D8FF / #4A9BD8, sun #FFC94D, berry #E5484D, teal #2FB39E. **Never purple / plum / violet.**
- Fonts: Fredoka (Latin) + Mitr (Thai) for headings, Prompt for body.
- Look: chunky carved-wood game UI with nail heads, raised plaques, glossy round gem buttons, real depth (see the HUD in ref-ingame.jpg), mixed with papercraft (kraft paper, torn edges, washi tape). Soft cute clay. Not flat web UI, no thin line icons, no emoji.
- Reuse the real UI kit: `img/ui/dlg/` (btn-primary.svg green button, btn-secondary.svg, name-plate.svg title plate, panel-v2.svg + paper-tile.svg text box), round buttons `img/ui/btn-*.png`.
- Landscape 16:9 only. Text never clipped, big enough for a phone (Thai body >= 16 px at 844x390).

## Frames to draw (image generation)
Draw 2 game-screen frames in 16:9 landscape, the same scene as ref-ingame.jpg (child on the wooden fishing deck, sea, the HUD around):
- `frame-A.png`: your option A reel/timing bar in the middle of a catch.
- `frame-B.png`: your option B reel/timing bar in the middle of a catch.
Put both into `design/fishing/redesign-2026-12-16/`. If you can also draw a small cast-aiming frame for each option (`aim-A.png`, `aim-B.png`), do.
Do not edit any code. Only write answer.md and the images.
