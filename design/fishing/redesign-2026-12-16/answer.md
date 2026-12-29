# FamilyCraft · A cast you can call
**Fishing design review · 16 December 2026 · Landscape phones and tablets**

**Playtest A cast + A collection + A reel first.** Point the child along the jetty, hold until the gold ring reaches a shadow, then let go. Plop–whistle! Watch the white peg and tap the same rod button inside the green gate. A four-year-old can tap to cast and tap to catch. An older sibling can call a distant landing and chase two gold centres in a row.

| Decision | A | B |
|---|---|---|
| Place the float | [Facing and charge](aim-A.png) | [Steer a water marker](aim-B.png) |
| Find something new | 20 animal pages, four possible animals right now at each stop | 16 pages, three possible animals right now, more weight records |
| Land it | [Tap the travelling peg](frame-A.png) | [Hold and release the rising tide](frame-B.png) |

The choices are independent. The pictures compare the same sea stop. Both reel pictures show the second input of a two-input catch, just inside the safe edge. The gold star is optional.

## Game designer · Where the bobber goes

### Shared contract for the map

Keep the post interaction radius separate from line length. Each post owns a designer-painted patch of water, including **separate patches for the two sea posts**. Use the old cast cell to identify the connected patch and the outward direction. Never use it as an unconditional fallback. Start rays at the water-facing edge of the pier. Intersect the patch with current fishable surface cells, remove decks, banks, boats, solids and dry cells, and keep only water reachable from the entry edge without crossing an obstruction. Check the bobber footprint and the flight path. Never jump a spit of land to reach water behind it.

The preview stores an exact cell centre. Resolve ties by keeping the current cell, then by stable map order. Validate again at release and touchdown against the same post and live water. If invalid, retract free and refresh the preview. With no legal cell, lower the rod and show “ขยับไปที่น้ำ / Move towards water”. With one, show one ring and skip charging. Flag such a patch for map repair. Require near and far choices and lateral room in the map review of every post. Keep the landing in view by shifting the camera before aiming. Don't silently move a cast to avoid the HUD.

All numeric controls below are **flat keys under `TUNING.fishing`**. A grouped row expands in order into separate admin fields with the Thai label plus the corresponding suffix. Seconds, cells, grams and fractions of a full rail are used unless marked otherwise. Counts are integers. Formulae use normalized endpoints and ordinary unit conversions. Sample calculations, screen measurements and content counts are not additional gameplay constants.

| Key | Default | ป้ายใน admin.html |
|---|---:|---|
| castRange | 2.5 | ระยะยืนจากเสา (ช่อง) |
| castArc / castTravel | .9 / .38 | ความสูงวิถีเบ็ด (ช่อง) / เวลาเหวี่ยง (วิ) |
| aimReach / aimClearance | 6 / .18 | ระยะสายจากขอบน้ำ (ช่อง) / รัศมีทุ่นปลอดภัย (ช่อง) |
| aimFar | .67 | สัดส่วนระยะถึงเขตไกล |
| aimDead | .22 | ระยะฟรีของจอย |

Distance is horizontal range from the pier edge divided by the longest legal range **at this post**. At or above aimFar is far. Paint a double ripple on far previews. It means farther, never a claim about actual depth. Validate that each patch can reach both bands.

### A · Point, hold, let go — pick

1. Face the water with the stick. Rod down captures facing and parks the feet. Project facing into the outward fan, default straight out if facing inland. The stick can swivel while held. Use the nearest open ray and show it immediately.
2. A quick lift drops into the nearest legal cell on that ray. Holding moves a blue fill and a gold preview out together, pauses at the end, then returns and repeats. Map fill linearly to distance between the first and last reachable centres and highlight the nearest legal centre. Stop at the first barrier.
3. Lift to cast exactly there. No post-release scatter or power roll. Release the stick to neutral before walking resumes. Changing tools or cancelling the touch before launch is free.

| Key | Default | ป้ายไทย |
|---|---:|---|
| aimFanDeg | 65 | มุมเล็งแต่ละข้าง (องศา) |
| aimTapSec / aimSweepSec / aimEndSec | .24 / 1.35 / .32 | เวลาสะกิดใกล้ / เวลาชาร์จหนึ่งเที่ยว / เวลาค้างปลายทาง (วิ) |

**Age 4** taps from any stance and lands a near cast on the first try. **Age 12** angles left and waits for the double ripple. This feels like flicking a real line. The risk is a narrow creek where several charge values select one cell. Tick only on cell changes and end the scale at the actual bank. **Pick A** because release has a visible consequence, quick play survives, and siblings can say “hold a little longer”.

### B · Park a marker, then cast

1. Tap the rod once. Feet lock and a gold ring starts on the nearest forward legal centre. Show paper-white ripples on reachable neighbours only. No countdown.
2. Push the stick to step to the next legal centre in that direction. Hold to repeat. A blocked direction bumps the rim and stays put. Returning to neutral leaves the ring parked. Touching the water is unnecessary.
3. Tap the rod again to confirm. Use the same validation, camera and cancellation rules. The first tap never doubles as confirmation.

| Key | Default | ป้ายไทย |
|---|---:|---|
| aimStepDelay / aimStepRepeat | .38 / .20 | เวลาก่อนเลื่อนซ้ำ / เวลาต่อช่อง (วิ) |
| aimNeighbourRings | 8 | จำนวนวงข้างเคียงสูงสุด |

**Age 4** taps twice or nudges once and looks. **Age 12** threads a narrow inlet and can reliably revisit a favourite tile. More deliberate and accessible for anyone who struggles with release timing. Risk is a child thinking the joystick is broken while their feet are parked. Replace the stick cap with the matching four-way cue in aim mode and restore it on exit. Prefer B if testing shows children repeatedly overshoot A.

## Game designer · What comes up

### A · Two new neighbours at every water — pick

1. Reserve at the scheduled bite hour, including a cast spanning dusk. Keep the existing Odd finds check first. On an animal draw, use the approved bait chance to choose the challenge pool. Otherwise choose the easy pool.
2. At each water the easy pool contains the original anytime animal and the new common. The challenge pool contains the active day or night animal and the new anytime challenger. Start equal within a pool. Multiply the last landed species' weight by repeatWeight in this habitat, then normalize **inside** the pool. Example after mackerel, anchovy gets 80% of easy draws. With glow, challenge still gets 80%. Remember per player across both sea posts. Escapes and junk never erase that memory.
3. Draw size from the near or far row below. Draw whole grams uniformly within that species' size band. Show the familiar generic fish silhouette at the rolled size, including crabs and squid. Reserve the same result through nibbles, gauge and reveal.
4. Stamp the species once, add S/M/L stamps and keep the heaviest specimen. A heavier duplicate gets “สถิติใหม่ / New best”. Keep species sale prices fixed. A large easy fish stays easy. Casting far increases size, bait changes challenge, rods change timing. Weather is scenery in both designs. No waiting for rain.

**Feel and risk.** A bare hook can still surprise you after breakfast. Two day/night exclusives per habitat remain reasons to return. Splitting the challenge pool can slow a specific hunt. Show the active silhouettes and time on the page before buying bait. **Pick A** because even glow users have two challenge outcomes at the same hour, and each new page teaches something.

### B · A smaller book with weight records

1. Use the same odd-find check, bait split and clock. Include only rows marked AB. The original timed animal is the sole challenge and the two anytime animals share the easy pool with the same repeat penalty.
2. For a repeat of the timed species, filter out its last landed size and renormalize the two remaining weights. Apply this only to consecutive landings of that species in the habitat. No additional bait roll. This prevents an identical size stamp while preserving paid odds.
3. Use B's stronger distance effect, then the same gram draw. On reveal place the previous record beside the new weight. Show empty size outlines under each unlocked portrait. The first animal fills a page even if all size outlines are not complete.

**Feel and risk.** Children compare their own biggest catches rather than waiting for a rare entry. Four fewer clay models and simpler targeted night hunts. Glow can still bring the same squid repeatedly and tiny species have little weight variation. Size stamps soften this but do less for the owner's repetition complaint.

### Field guide for both options

AB appears in both. C = common/easy, U = uncommon/anytime challenge, R = rare/day challenge, ★ = night trophy/challenge. These are book labels for availability, not fixed probability ranks under every bait. Stars never mean mythical species. D is difficulty, then sale coins. The three gram values are **game reference weights** for S/M/L, not published biological ranges. Use the existing animal IDs and facts from [the live rows](../../../engine/rooms/fishing-rules.js). The cards below use shortened wording where needed. New fact links are for reviewers, not the child UI.

#### Sea · ทะเล

| Set | Animal | Pool · time | D / coins | S/M/L g | Fact TH · EN |
|---|---|---|---|---|---|
| AB | ปลาทู / Indian mackerel | C both | 1 / 1 | 60/140/240 | ปลาทูว่ายเป็นฝูงใหญ่เพื่อความปลอดภัย · Mackerel swim in large groups to stay safe. |
| AB | ปลาปักเป้า / Pufferfish | R day | 4 / 6 | 70/180/360 | ปลาปักเป้าอมน้ำจนพองเมื่อกลัว · Scared pufferfish gulp water and puff up. |
| AB | หมึกกล้วย / Squid | ★ night | 5 / 10 | 80/220/450 | หมึกพ่นน้ำหมึกเพื่อหนีศัตรู · Squid squirt ink to escape danger. |
| AB | ปลาแอนโชวี / [Northern anchovy](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/northern-anchovy) | C both | 1 / 1 | 6/14/24 | ปลาแอนโชวีว่ายรวมกันเป็นฝูง · Anchovies swim together in schools. |
| A | ปลาซาร์ดีน / [Pacific sardine](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/pacific-sardine) | U both | 3 / 4 | 40/85/150 | นกทะเลหลายชนิดกินปลาซาร์ดีน · Many seabirds eat sardines. |

#### Creek · ลำธาร

| Set | Animal | Pool · time | D / coins | S/M/L g | Fact TH · EN |
|---|---|---|---|---|---|
| AB | ปลาตะเพียน / Silver barb | C both | 1 / 1 | 80/240/600 | ปลาตะเพียนอยู่เป็นกลุ่มและกินพืชน้ำ · Silver barbs live in groups and eat water plants. |
| AB | ปลาหมอ / Climbing perch | R day | 3 / 4 | 35/85/160 | ปลาหมอหายใจอากาศและคลานข้ามบกได้ · Climbing perch can breathe air and wriggle across land. |
| AB | ปลาดุก / Walking catfish | ★ night | 4 / 6 | 120/350/800 | ปลาดุกใช้หนวดรับรสอาหารในน้ำมืด · Catfish use their whiskers to taste food in dark water. |
| AB | ปลาหางนกยูง / [Guppy](https://emid.nus.edu.sg/Inland/vguide_pond.pdf#page=71) | C both | 1 / 1 | 1/2/3 | ปลาหางนกยูงออกลูกเป็นตัว · Guppies give birth to live young. |
| A | ปลาม้าลาย / [Zebrafish](https://www.usgs.gov/labs/fish-health-program/science/zebrafish-danio-rerio-fhp) | U both | 3 / 4 | 1/2/3 | ปลาม้าลายมีแถบยาวไปถึงหาง · A zebrafish’s stripes run along its body to its tail. |

#### Pond · บ่อน้ำ

| Set | Animal | Pool · time | D / coins | S/M/L g | Fact TH · EN |
|---|---|---|---|---|---|
| AB | ปลานิล / Nile tilapia | C both | 2 / 2 | 150/450/900 | แม่ปลานิลอมลูกไว้ในปากให้ปลอดภัย · Tilapia mums keep their babies safe inside their mouths. |
| AB | ปลาช่อน / Striped snakehead | R day | 3 / 4 | 250/750/1600 | พ่อแม่ปลาช่อนช่วยกันเฝ้าลูก · Both snakehead parents guard their babies. |
| AB | ปลาไหลนา / Swamp eel | ★ night | 4 / 6 | 80/240/500 | ปลาไหลซ่อนในโคลนกลางวัน ออกล่ากลางคืน · Swamp eels hide in mud by day and hunt at night. |
| AB | ปลาทอง / [Goldfish](https://mdc.mo.gov/discover-nature/field-guide/goldfish) | C both | 1 / 1 | 12/45/130 | ปลาทองมีฟันอยู่ในคอ · Goldfish have teeth in their throats. |
| A | ปลาไน / [Common carp](https://www.georgiaaquarium.org/animal/common-carp/) | U both | 3 / 4 | 400/1200/3200 | ปลาไนมีหนวดสองคู่ข้างปาก · Common carp have two pairs of whiskers beside their mouths. |

#### River mouth · ปากแม่น้ำ

| Set | Animal | Pool · time | D / coins | S/M/L g | Fact TH · EN |
|---|---|---|---|---|---|
| AB | ปลากระบอก / Mullet | C both | 2 / 2 | 100/300/700 | ปลากระบอกหาอาหารเล็ก ๆ ในโคลน · Mullet find tiny food in mud. |
| AB | ปลาตีน / Mudskipper | R day | 3 / 4 | 5/18/40 | ปลาตีนเดินบนโคลนและหายใจทางผิวหนังได้ · Mudskippers walk on mud and can breathe through their skin. |
| AB | ปูทะเล / Mud crab | ★ night | 5 / 10 | 180/450/950 | ปูทะเลเดินข้างและซ่อนในโคลนป่าชายเลน · Mud crabs walk sideways and hide in mangrove mud. |
| AB | ปลาเสือพ่นน้ำ / [Banded archerfish](https://australian.museum/learn/animals/fishes/banded-archerfish-toxotes-jaculatrix/) | C both | 2 / 2 | 20/65/140 | ปลาเสือพ่นน้ำยิงน้ำใส่แมลง · Archerfish spit jets of water to knock insects down. |
| A | ปลากะพงขาว / [Barramundi](https://marinewaters.fish.wa.gov.au/resource/fact-sheet-barramundi-swt/) | U both | 3 / 4 | 350/1100/3000 | ปลากะพงขาวอยู่ได้ทั้งน้ำจืดและน้ำเค็ม · Barramundi can live in fresh water and salt water. |

This is a mixed-world collection. Label the stop “Find in game” separately from habitat in nature. The Pacific species are guests, with no implication they are native to Thailand or Britain. Never encourage releasing aquarium pets. For science, ask “Which two breathe air?” or “Which mouth protects babies?” after the card, outside the timed task.

### Collection controls and admin labels

| Flat keys | Defaults | ป้ายไทย |
|---|---|---|
| nightFrom / nightTo | 19 / 5 | เริ่มกลางคืน / สิ้นสุดกลางคืน (นาฬิกา) |
| baitChanceNone / Worm / Shrimp / Glow | .10 / .30 / .55 / .80 | โอกาสเจอตัวท้าทาย · ไม่ใส่เหยื่อ / ไส้เดือน / กุ้ง / เหยื่อเรืองแสง |
| baitPriceWorm / Shrimp / Glow | 1 / 3 / 6 | ราคาเหยื่อ · ไส้เดือน / กุ้ง / เหยื่อเรืองแสง |
| poolWeight / repeatWeight | 1 / .25 | น้ำหนักปกติ / ตัวคูณตัวล่าสุด |
| sizeANearS / M / L | .55 / .35 / .10 | สัดส่วน A ใกล้ · เล็ก / กลาง / ใหญ่ |
| sizeAFarS / M / L | .20 / .45 / .35 | สัดส่วน A ไกล · เล็ก / กลาง / ใหญ่ |
| sizeBNearS / M / L | .65 / .30 / .05 | สัดส่วน B ใกล้ · เล็ก / กลาง / ใหญ่ |
| sizeBFarS / M / L | .10 / .40 / .50 | สัดส่วน B ไกล · เล็ก / กลาง / ใหญ่ |
| weightSpread | .12 | สัดส่วนสุ่มรอบน้ำหนักกลาง |

Each table row defines `diff<Id>`, `sell<Id>`, `grams<Id>S`, `grams<Id>M`, `grams<Id>L` in that order. Admin labels use ความยาก / ราคาขาย / น้ำหนักเล็ก / น้ำหนักกลาง / น้ำหนักใหญ่ (กรัม) plus the Thai animal name. Use existing sell-key casing and new suffixes Anchovy, Sardine, Guppy, Zebrafish, Goldfish, Carp, Archerfish, Barramundi. Expand abbreviated groups by replacing the final suffix, e.g. sizeANearM. Draw between reference × (1 ± weightSpread), rounding bounds inward to whole grams. Require positive, disjoint bands and positive weight totals. Tiny entries can have one value per stamp. At a kilogram switch to kg with up to three decimals, trimming trailing zeros. Store integer grams and tie records exactly. Old saves keep all unlocks with blank records until the next catch.

## Game designer · The bite and the reel

**One skill check.** Keep the flight, approaching shadow, little nibble rings and pop. Tapping while waiting scares the fish and keeps both bait and durability. The big yellow ring and sound C (plop + whistle) start the gauge directly. Replace the old windowBase/windowPerPower/windowPerDiff/windowMin/windowEasyMin and junkWindowMin test in gauge mode. Never require a reaction tap to open it. At that transition consume the equipped bait and one rod use exactly once, even across two inputs, interruption or escape. A rod on its last use finishes this catch.

Keep Kradok's free starter, [recipes and tier wear](ref-rules-v2.md). Wood, stone, iron, copper, silver, gold and diamond use powers 1 through 7 in that order. Keep the existing tier use multipliers. Never increase success odds behind the scenes. Bait changes the encounter, with no extra gauge aid. A glow lure on wood can still hook a demanding squid.

| Shared key | Default | ป้ายไทย |
|---|---:|---|
| rodBites | 60 | จำนวนครั้งที่ปลากินเบ็ดก่อนคูณระดับ |
| powerWood / Stone / Iron / Copper / Silver / Gold / Diamond | 1 / 2 / 3 / 4 / 5 / 6 / 7 | พลังคันเบ็ด · ไม้ / หิน / เหล็ก / ทองแดง / เงิน / ทอง / เพชร |
| waitMin / waitMax / nibblesMax | 3 / 8 / 3 | เวลารอต่ำสุด / สูงสุด (วิ) / จำนวนตอดสูงสุด |
| biteSound / cheerRange | C / 12 | เสียงปลากินเบ็ด / ระยะเชียร์ (ช่อง) |
| junkChanceNone / Worm / Shrimp / Glow | .25 / .07 / .04 / .02 | โอกาสเจอของแปลกแยกตามเหยื่อ |
| junkFirstFishBites / junkMinFishBitesBetween / junkMinFishBitesBetweenNone | 3 / 5 / 1 | จำนวนครั้งแรกที่เจอสัตว์ / เว้นเมื่อใส่เหยื่อ / เว้นเมื่อไม่ใส่เหยื่อ |
| junkSellPrice / junkDiff | 1 / 1 | ราคาของแปลก / ความยากของแปลก |
| reelEasySteps / reelBigSteps / reelBigDiff | 1 / 2 / 4 | จำนวนจังหวะง่าย / จังหวะยาก / ความยากที่เพิ่มจังหวะ |
| reelIntroSec / reelRoundSec / reelResetSec | .55 / 2.5 / .25 | เวลาให้ดู / เวลาต่อจังหวะ / เวลาตั้งใหม่ (วิ) |
| reelFirstWidth / reelFirstSec / reelJunkWidth | .60 / 4 / .48 | ความกว้างครั้งแรก / เวลาครั้งแรก (วิ) / ความกว้างของแปลก |
| reelPerfect / reelEdge / reelCentreMax | .09 / .05 / .74 | ความกว้างดาว / ขอบเว้นว่าง / ตำแหน่งกลางไกลสุด |
| reelCentreMin / reelCombo | .54 / 2 | ตำแหน่งกลางใกล้สุด / จำนวนดาวต่อเนื่อง |

**Round contract.** D is fish difficulty, P is rod power. Use one round unless D reaches reelBigDiff or an L challenger bites, then two. Easy animals and all ten Odd finds always take one. On a player's first unbaited tutorial cast before any landing, preview a friendly common from this water, force S and give one wide round. Repeat this assistance until a landing on that route. Paid bait always gets its normal draw and difficulty. Give junk at least reelJunkWidth and retain its joke, fact and own book page. No bonus cheer for junk.

Use width W from the option below, applying the tutorial or junk floor. Choose a fresh uniform centre from reelCentreMin to min(reelCentreMax, 1 − reelEdge − W/2). Mirror the rail at random for A, including the starting edge. For B always fill from the left. Show the entire target before motion and keep it still for that round. Re-draw on the next round. Reject tuning that makes this interval empty or hides the star. A centre-line hit within W/2 inclusive wins. Within reelPerfect/2 earns a star. The second consecutive star adds a gold print to the reveal, no extra coins or roll. A normal success or miss breaks the chain. Carry the chain between one-step animals, skip junk.

The first preview lasts reelIntroSec. The round clock begins after that preview. A second round follows reelResetSec with the new target already visible during reset. End immediately on success or committed miss. The longest ordinary two-round attempt is **.55 + 2.5 + .25 + 2.5 = 5.80 s**. Tutorial is capped at 4.55 s. These durations exclude the existing wait and reveal. Quick successes can finish early. No artificial delay after the winning press.

### A · Tap the travelling peg — pick

1. See the notched green gate and the white peg at the far side of the rail from its centre. During preview an early press only lifts the peg. Require a fresh down after it starts.
2. The peg crosses at constant speed, reflecting at the ends. Tap the big rod button when the white centre line is inside. The button and gate brighten together on entry. Letting the peg pass without touching is safe until timeout.
3. Seat a brass stud per hit. For a second round lift the thumb and tap afresh after reset. Use the input timestamp on the displayed clock, never packet arrival time. Holding does not repeat.
4. On a hit finish with the familiar metal reel sound and reveal. Off-gate tap or timeout ends the catch. In the tutorial only, ignore off-gate taps until timeout and show the next entry with a gentle bump.

| Key | Default | ป้ายไทย |
|---|---:|---|
| tapWidth / tapLoss / tapRod / tapCap | .46 / .055 / .025 / .56 | ช่องแตะตั้งต้น / ลดต่อความยาก / เพิ่มต่อพลัง / กว้างสุด |
| tapSpeed / tapAccel / tapFirstSpeed | .44 / .05 / .36 | ความเร็วหมุด / เพิ่มต่อความยาก / ความเร็วครั้งแรก (รางต่อวิ) |

W = min(tapCap, tapWidth − tapLoss × (D−1) + tapRod × (P−1)). Speed = tapSpeed + tapAccel × (D−1) rail lengths per second, replaced by tapFirstSpeed for teaching. Wood mackerel gives .46/.44 ≈ **1.05 s** of continuous green. Wood squid gives .24/.64 = **.375 s** per pass, diamond squid .39/.64 ≈ **.61 s**. Teaching gives about **1.67 s**. A centre at .65 takes about 2.03 s from bite to a centred wood mackerel tap. The pictured .39-wide gate is a diamond squid example.

**Feel and risk.** One clear “now” for small hands, a double star to master later. Tapping wildly could spoil a catch, so ignore carried touches and light the button only on entry. **Pick A** for the single deliberate downstroke, the hands-free preview and the obvious link between a better rod and a wider safe interval.

### B · Hold the tide, lift in the gate

1. Plop opens an empty trough with the target visible. Press and hold the same rod button. A press during preview is armed if still held at the start. Show “กดค้าง / Hold” until down, then “ปล่อย / Let go”.
2. Blue water fills toward the target at constant speed while held. The white leading edge is the scoring line. Lift within the gate. Going beyond the far edge loses immediately. There is no reverse sweep to wait for.
3. Drain and re-arm for a fresh hold on a second round. A premature release or timeout loses. In teaching, an early lift drains freely and allows another hold within the original clock. Pause at the gate centre for the teaching hold only, then continue.
4. The round clock includes the time to begin holding. Highlight the already-active button during preview so the child can begin at the sound.

| Key | Default | ป้ายไทย |
|---|---:|---|
| holdWidth / holdLoss / holdRod / holdCap | .42 / .045 / .02 / .54 | ช่องปล่อยตั้งต้น / ลดต่อความยาก / เพิ่มต่อพลัง / กว้างสุด |
| holdSpeed / holdAccel / holdFirstPause | .46 / .045 / .55 | ความเร็วเติม / เพิ่มต่อความยาก / เวลาหยุดสอน (วิ) |

W = min(holdCap, holdWidth − holdLoss × (D−1) + holdRod × (P−1)). Fill rate = holdSpeed + holdAccel × (D−1). Wood mackerel gets **.91 s**, wood squid **.375 s**, diamond squid **.56 s**. A wood mackerel centre at .65 takes 1.41 s of hold plus preview and reaction. In the illustrated B round a copper rod facing D5 gives .30 width. Require tuning that allows a complete pass from an immediate hold.

**Feel and risk.** Casting A and reeling B share a release gesture. Older children can anticipate exactly when to lift. A tired thumb can release unintentionally and a late starter loses part of the interval. Use pointer capture, allow drift outside the button and treat OS cancellation separately from an intentional release. Choose B if children consistently try to hold through A in testing.

### Miss, family play and fairness

A committed miss in either option gives a comic string twang, a splash and a waving escape. The rod itself only breaks at zero durability. Show “ลองอีกที / Try again” and the stopped peg against the gate briefly so children see early versus late. No sale, stamp, record or second charge. After a bite, abandoning the catch uses the already-committed cost. Before a bite it costs nothing. A full bag follows the existing release message. Never silently discard an item to make room.

Nearby friends see the line, bite ring and progress studs. They can call “now” or cheer with the existing reaction. Keep the input local to the angler in both options. No remote taps, stacking boosts, compulsory partner or second gauge. Spectators cannot shorten or extend a round. Preserve the existing nearby catch cheer and the quieter Odd finds reveal.

## UX designer · One thumb, one decision

| Moment | Thai / English | What a non-reader sees |
|---|---|---|
| A aim | ปล่อยเพื่อโยน / Release to cast | Blue fill and a matching ring sliding outward |
| B aim | เล็งแล้วโยน / Aim, then cast | Open neighbour rings and a parked gold pointer |
| Wait | รอก่อน / Wait | Small ripples, quiet button, no scoring rail |
| A bite | แตะในช่องเขียว / Tap in green | White peg enters a bracket, button lights |
| B bite | กดค้าง / Hold → ปล่อยในช่องเขียว / Release in green | Tide grows while pressed, cap sinks under thumb |
| Success | ได้แล้ว / Caught! | Stud fills, line reels in, then the animal |
| Record | สถิติใหม่ / New best | Weight beside the old best on torn paper |

Use one locale at a time. Lock walking while aiming or reeling and dim unrelated shortcuts. Keep the rod in its learned bottom-right position. Leave the ring and line clear above the hotbar. If the camera faces the opposite bank, move the rail to open water, keep the thumb target fixed. Never move a live rail mid-round. The reel is an indicator, not a second touch target. Screen readers get state changes, not every frame. Pair the whistle with the large ring, peg, lit rim and optional device feedback. Reduced motion keeps the measurable peg motion and removes decorative bounce, shake and confetti.

**Layout controls** under the same fishing prefix, in logical CSS pixels unless stated. At 844 × 390 centre a 693.33 × 390 gameplay rectangle inside safe insets and extend scenery into the side gutters. Keep controls clear of camera cutouts. Scale typography separately from the art. At this size the 1600 × 900 mockups' 39-pixel Mitr type reads at about 16.9 px. Preserve full Thai vowel and tone-mark headroom. Test both languages with the longest fact, no ellipsis or squeezing.

| Key | Default | ป้ายไทย |
|---|---:|---|
| uiBodyMin / uiHeadingMin / uiLine | 16 / 17 / 1.55 | ขนาดเนื้อหาต่ำสุด / หัวข้อต่ำสุด / ระยะบรรทัด |
| uiActionMin / uiSafe / uiRailWidth | 80 / 8 / .416 | ขนาดปุ่มต่ำสุด / ขอบปลอดภัย / สัดส่วนความกว้างราง |
| uiMissSec | .65 | เวลาชี้จุดที่พลาด (วิ) |

### Walkthrough to test with families

- Let a new player try with sound muted and wood. Watch whether they cast without explanation and wait through a nibble. Ask them to point to where the float will land before release.
- Repeat aiming left, right, close and far at every post, including the narrowest creek, a covered deck cell and a changed tile during flight. Preview and touchdown must coincide or cancel free.
- With the same bait and hour, log animal draws separately from landings and junk. Check pool proportions, recent-species weights, new pages, both sea posts and a cast across dusk. Verify the shadow and reveal match.
- Replay identical boundary inputs on wood and diamond, at slow and fast frame rates and with co-op delay. The same visible timing must always return the same verdict. Verify a missed second input costs only one bait and one use.
- Ask an older child to explain whether the star is required and demonstrate a far cast. If they watch the thumb instead of the gate, strengthen the peg silhouette before increasing speed.

## Art director · A piece of the pier

Keep the child, Kradok’s hat, warm planks and open teal water visible throughout. The left-side rail is a carved strip of the pier with a recessed bark channel, paired brass nails, a raised cream label and a short torn strip of teal washi. Borrow the red tip from the float for the pointer. The white centre line is the only judgement point. Leaf green, a thick paper border and two inward chevrons mark safety. A small sun inlay with a star means perfect. Maintain the same visual grammar through both options. A has an empty groove behind a travelling peg. B has a blue fill behind its leading edge. Gold studs under the groove show progress, never remaining lives.

| A · direction and tap | B · marker and release |
|---|---|
| ![Charge cast with gold water preview](aim-A.png) | ![Steer to an open water cell](aim-B.png) |
| ![Tap as the peg enters the outlined gate](frame-A.png) | ![Lift as the blue fill reaches the gate](frame-B.png) |

**Production handoff.** The four 1600 × 900 concept stills share a generated clean scene based on [the owner capture](ref-ingame.jpg), with the original HUD crops, actual `img/ui/dlg/name-plate.svg`, `img/ui/btn-green.png`, `img/items/rod_wood.png` and Mitr lettering composited over it. The rod icon denotes the action in every tier. The views illustrate control states, not live map coordinates or implemented gameplay. In production preserve the selected rod tier in the hotbar and the existing bag count.

On landing retire the timing strip completely. Use [the approved framed wash](ref-catch.jpg) with the animal large against its bright centre, a raised name-plate above and a taped kraft weight slip beside the specimen. Use `img/ui/dlg/panel-v2.svg` with `paper-tile.svg` for the fact, `btn-primary.svg` for “ต่อ / Next” and `btn-secondary.svg` for “สมุดปลา / Book”. Leave room to wrap the fact above the buttons. Reuse the approved animal art and one shadow silhouette. Differentiate new fish by anatomy, especially the archerfish bands, carp barbels and zebrafish stripes. Preserve eight squid arms plus two tentacles. Do not recolour a duplicate to imply a new species.

**Brand lock.** Fredoka for English titles, Mitr for Thai titles, Prompt for body. Leaf #6BAF5D / #3F7F3A, oak #B57A4E / #E0A86C / #7A4A22, bark #5A3414, ink #3A1F08, cream #F5E6D3, paper #FFF8EC, sky #A7D8FF / #4A9BD8, sun #FFC94D, berry #E5484D and teal #2FB39E. Use ink on paper and paper on bark. Round glossy gems, carved bevels, soft clay, sturdy silhouettes and visible fasteners. No purple family, emoji or hairline symbols.

These are proposed tuning defaults for a family playtest. All setting names and Thai labels are a handoff for the existing admin editor. No game or admin changes are part of this review.
