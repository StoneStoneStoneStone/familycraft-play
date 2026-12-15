// Game numbers in one place. The code keeps sensible defaults (items.js, voxel.js, things.js and TUNING below);
// data/game-data.json, written by the back-office page (admin.html), overrides them at start-up. A "try it" copy
// in localStorage (fc-data-try) wins over the file so a designer can test without saving.
import { ITEMS, RECIPES } from '../items/items.js';
import { restoreBoneSwordRecipe } from '../items/items.js';
import { BLOCKS } from '../world/voxel.js';
import { KINDS } from '../entity/things.js';
import { store } from '../core/core.js';

// Declaration functions let the catalogs read defaults during the circular module load.
export function gearWeaponDefaults(id){
  return { shovel: 1, axe: 2, pickaxe: 2, hoe: 1, sword: 2, sword_stone: 3, sword_iron: 4, sword_copper: 5, sword_silver: 6, sword_gold: 7, sword_diamond: 9, sword_bone: 3 }[id];
}
export function gearMobDefaults(kind){
  const [hp, speed] = { bonelet: [1, 1.8], jelly: [2, 2.2], beetle: [3, 1.6], spiky: [4, 1.7], moss: [3, 1.8], frost: [3, 2.0] }[kind];
  return { hp, speed };
}

export const TUNING = {
  dungeonLoot: { propHits: 2, emptyChance: .45, coinChance: .35, appleChance: .12, coinMin: 1, coinMax: 3, gelShare: .5, creamMix: .15, stoneMix: .20, woodGlow: .035, rimRange: 2.4, rimGlow: .12, propReach: 1.65, propHitHeight: 1.35, remoteReachPad: .5, wobbleSec: .24, wobbleSize: .16, chunkCount: 8, chunkSize: .65, chunkSec: .8, lootLift: .5 },
  gear: { handAtk: 1, damageFloor: 1, atkCap: 99, atkBarMax: 12, defCap: 10, defPerPoint: 1, dodgeCap: .20, speedCap: 1.25, staBonusCap: 50, lukCap: 10, critPerLuck: .01, critCap: .45, rarePerLuck: .01, rareCap: .10, doublePerLuck: .02, doubleCap: .20, hotbarSlots: 8, bagSlots: 22, bagBonusCap: 12, mobContactAtk: 1, guestMobDamageCap: 5, hurtCooldownSec: 1.1 },
  gearItems: { explorer: { sta: 5 }, explorer_fern: { luk: 1 }, explorer_sky: { critChance: .03 }, acorn_vest: { def: 1 }, duckling_shield: { def: 1 }, sprout_shorts: { dodge: .05 }, puddle_boots: { spd: .08 }, honey_pin: { luk: 2 }, oat_charm: { sta: 10 }, toast_pack: { bagExtra: 4 } },
  gearMobs: Object.fromEntries(Object.keys(KINDS).map(kind => [kind, { def: 0, dodge: 0, luk: 0 }])),
  items: { swordBoneBackBonus: 1.25 },
  player: { hp: 10, stamina: 100, walk: 3.6, tiredWalk: 2.0, jump: 7.4, tiredJump: 6.2, run: 5.4, runAt: .85, runSteps: 1.35 },   /* run: speed when the stick is pushed past runAt (0-1) and there is stamina; runSteps = how much faster the feet go when running */
  pier: { seatReach: 1.4, seatHeight: .34, lampGlow: .6 },   // (owner 2026-12-09) horizontal sit reach, seat rise above deck, daytime lantern emission
  runDust: { n: 4, size: .85, nSand: 7, sizeSand: 1.6, lightSand: -.1, nDirt: 6, sizeDirt: 1.35, life: .5, back: 1.1, up: .8, spread: .26, light: .3, opacity: .9, lift: .07, plant: .025, runVol: 1.25 },   /* running dust (owner 2026-12-05, option B): little clay cubes in the colour of the ground, a puff comes out of each foot as it lands, n = cubes per puff, lift/plant = how high a foot must rise and how low it must come back (blocks) to count as a step, runVol = footstep loudness when running, back/up = how fast they drift behind and up, light = how much paler than the ground (0-1); nSand/sizeSand/lightSand and nDirt/sizeDirt (fix7, 2026-12-10): cubes per puff, cube size and paleness on sand (below 0 = a touch darker than the sand, so pale puffs still show on pale sand), and on dirt (soil, trail, farmland), bigger so the puffs read at phone size */
  crit: { chance: .1, jumpChance: .3, mult: 2, knock: 1.6, stopMs: 90, shake: .55, stars: 12, textSize: 1.5, airReachY: 2.2 },   /* critical hits: chance on the ground / when swinging in the air, damage x mult, knockback x knock, freeze-frame ms, camera shake, gold stars, size of the number, how far up/down a swing in the air still reaches */
  stamina: { jump: 3, hit: 5, airSwing: 1, digPerSec: 4, runPerSec: 1.2, sprintPerSec: 3, till: 3, restSit: 16, restIdle: 3 },
  npc: { talkRange: 2.6, noticeRange: 7, swaySec: 3.2, swayDeg: 2.5, nodDeg: 5, greetSec: 3 },   // hosts: the talk button shows within this many cells; they turn and wave within this many
  fox: { framePlanks: 6, wheelStone: 1, rearPlanks: 4, deliveryRange: 2.6, rewardApples: 2, kartScale: .5, lapSpeed: 1.8 },   // Zoomy Fox's fix-my-kart quest (design/island/fox-quest-spec.md)
  pickup: { magnet: 1.8, streakWindow: 1.2 },
  crops: {
    quick: 180, garden: 480, field: 900, wetSec: 240,
    regrow: { waterspinach: 120, tomato: 240 },
    harvest: { produce: 2, seed: 1, regrowProduce: 1 },
    startSeeds: 6, newSeeds: 3,
    buff: { sunrise: 6, nightEyesFog: 1.8, guardReduction: .25, energyStamina: 30 },
    heal: { waterspinach: 1, carrot: 3, tomato: 2, corn: 2 },
    realDays: { waterspinach: 28, carrot: 75, tomato: 75, corn: 80 },
    seedPrice: { waterspinach: 1, carrot: 2, tomato: 3, corn: 3 },
    sellPrice: { waterspinach: 1, carrot: 3, tomato: 2, corn: 6 }
  },
  coins: { start: 0, bridgeJob: 10 },
  shop: { hatSand: 0, hatFern: 15, hatSky: 20 },
  tradeBoat: { arrive: 6, docked: 6.5, warn: 18, leave: 18.5, gone: 19, sailSec: 20, stock: { apple: 3, rope: 4, planks: 5 }, stockCount: 3, stockMul: 1, orderMin: 4, orderMax: 8, orderKinds: [1, 2], orderCoins: 15, orderSeeds: 5, hornVol: .5, hornReach: 60 },   /* daily trading boat + Boss Otter (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md): hours it appears, docks, warns, leaves, is gone; sail-in seconds; shop items besides seeds (seeds cost crops.seedPrice, crops sell at crops.sellPrice); daily order size and reward; the soft ship horn when it comes and goes (loudness, heard up to this many cells away) */   // dress-up shop prices in coins (0 = free starter item)
  shop: { hatSand: 0, hatFern: 15, hatSky: 20 },   // dress-up shop prices in coins (0 = free starter item)
  dress: { bodyFrac: .57, armTuck: .14, bgZoom: 1, cheerSec: 1.4, headZoom: 1.4, feetZoom: 1.7 },   /* dressing room: how much of the screen height a kid fills (adults by their size), how far the arms rest in towards the body, cheer length when an item goes on, how close the camera comes for hats and glasses (head) and for shoes (feet), how far the room picture is zoomed past filling the screen */
  // Uncle Beaver's bridge game (familycraft-home/bridge, spec docs/superpowers/specs/2026-11-26-bridge-guild-design.md); nested like bridge/rules.js DEFAULTS.
  // After changing cap, ball, price, spanStep or ropeStep run node familycraft-home/bridge/tests/jobs.test.mjs (a change can make a story job unsolvable).
  bridge: { cap: { straw: 1, wood: 4, stone: 8, rope: 6, iron: 12 }, ball: { beach: { w: 1, d: 2 }, marble: { w: .5, d: .5 }, wood: { w: 3, d: 1 }, stone: { w: 6, d: 1 }, iron: { w: 10, d: 1 } },
    price: { straw: 0, wood: 2, stone: 4, rope: 1, iron: 6 }, spanStep: .5, ropeStep: .25 },
  beaverQuest: { floorPlanks: 6, wallStone: 3, roofRope: 4, deliveryRange: 2.6 },   // fix Uncle Beaver's workshop (mirrors the fox's kart quest)
  clock: { dayMinutes: 20, startHour: 6, nightLight: .32, nightFogNear: 9, nightFogFar: 26, playerGlow: .2, moonLight: 1.1, fogK: .6, glowHigh: 4.5 },   /* fogK: daytime fog distances x this (smaller = haze closer); glowHigh: how high the faint night light floats above the player (blocks) */   /* moonLight: strength of the blue moonlight that casts shadows at night */   // nightLight: lowest light at night (0-1); fog in cells; playerGlow: faint light round the player so small children are never lost
  trees: { trunkExtra: 2 },   /* island block trees: extra trunk blocks added to every tree's height (the layout gives 3-5; owner 2026-12-08 picked +2 so trunks show from a high camera). Saved islands are raised once on load (home.js liftOld) */
  regrow: { saplingNights: 1, treeNights: 1 },
  oreRegrow: { ironNights: 2, copperNights: 2, silverNights: 3, diamondNights: 5, ironCap: 4, copperCap: 4, silverCap: 2, diamondCap: 1, seamSec: 180 },   /* mined island ores grow back in the same cell (owner pick D8A 2026-12-10, design/mine/MINE-SPEC.md): nights until each ore comes back at sunrise, how many of each may come back per sunrise (oldest first), and seconds of play before a volcano coal seam cell comes back. Gold never grows on the island */   /* felled island trees grow back (owner 2026-12-08): nights until a sapling appears at sunrise, then nights until the sapling becomes the full tree */
  sky: { stars: 1, twinkle: 1.6, bright: 1, size: 1, swirl: 1, lines: 1, swirlSpeed: .15, reflect: .6, moonSize: 1, moonHigh: 7 },   /* night sky (engine/world/sky.js): star amount (1 = normal), twinkle speed, star brightness, star size; swirl = strength of the painted swirls when the player picks them in Settings, lines = how bright the thin swirl lines are, swirlSpeed = how fast they turn; reflect = stars on the far sea (0-1); moon size and height above the horizon (degrees) */
  sea: { style: 1, shallow: 6, foam: 1, rings: 1, ringSpeed: .6, lines: 1, sparkle: 1, flow: 1 },   /* painted sea (engine/world/sea.js): style 1 = painted strokes, 0 = toon lagoon (the default; a player can pick in Settings); shallow = how far the clear shallow water reaches from the shore (blocks); foam = white shore foam; rings = foam bubbles / rolling bands; ringSpeed = how fast the wave lines roll out; lines = wave line brightness (0 = none); sparkle = sun/moon glints; flow = how fast the water drifts */
  zone: { moss: 6, lava: 5, corn: 6, water: 7, respawnMin: 15, respawnMax: 30, playerClear: 10, bossOn: true, bossScale: 1.5, bossHp: 2, bossSpeed: .8, bossRespawnSec: 120, bossDrops: 3, bossCoins: 5, cornStageSec: 45, cornRegrowSec: 8, cornDryGrow: 0, strawEvery: 4, strawDrop: 1, hayStraw: 6, lavaCooldown: 1, lavaDamage: 1, lavaLight: 2 },   /* monster zones on the home island (owner 2026-12-09, design/zones): critters per zone (the first is the mini-boss), seconds before one comes back (random between min and max), never within playerClear cells of a player; the mini-boss is bossScale times bigger, bossHp times tougher, bossSpeed times as fast, back after bossRespawnSec, drops bossDrops of its kind's drop and pays bossCoins; corn grows one stage per cornStageSec, picking takes a plant back to a young one, which grows on watered soil (cornDryGrow = its speed on dry soil, 0 = only with water); a plant that is gone sprouts again after cornRegrowSec; every strawEvery hits on the scarecrow shake out strawDrop straw, and hayStraw straw craft one hay bale block; lava pushes you back at most once per lavaCooldown seconds and costs lavaDamage hearts; lavaLight is how bright its glow on the rock is by day (three times that at night) */
  mob: { bodySize: 1.2, nightSize: 1.4, nightPuff: .12, nightSight: 1.7, nightSpeed: 1.15, angryTime: 12, callRange: 8, nightMax: 5, nightEvery: 12, nightNear: 9, nightFar: 13, nightSafe: 7, raidSpeed: 1.25 },   /* bodySize: how big critters look by day (1 = old size), nightSize at night, nightPuff = how much rounder (wider) they get at night; night raiders: at most nightMax extra critters, a new one every nightEvery seconds, appearing nightNear-nightFar cells from the player, never within nightSafe cells of the pier; raidSpeed = how much faster they run */   // critters: at night they see this many times further and run a bit faster; by day a hit one stays angry this many seconds and calls its kind within this many cells   // island day: real minutes of play per day, hour a new island starts at, lowest soft light at night (0-1)   // coins: what a new player starts with; Uncle Beaver's wage for a won bridge job (owner 2026-11-27)
  ore: { ironChance: .05, copperChance: .04, silverChance: .025, diamondChance: .012, silverDepth: 3, diamondDepth: 2 },   // chance a buried stone block is that ore; silver/diamond only at or below that layer (bedrock = 0)
  // chopSec: one chop takes this long (the dig animation speeds up or slows down to match); the tool lands at 54% of it
  dig: { wrongTool: 1, swordDig: .25, chopSec: .5, tiredSlow: 2 },
  // how digging feels (mining juice study 2026-12-02): freeze frames, block wobble/flash, glowing cracks, break chunks, rising sounds, loot pop
  juice: { strikeStopMs: 25, breakStopMs: 70, strikeShake: .1, breakShake: .3, wobble: .1, flash: .12, glowHits: 1, chunks: 7, chunkSize: 1, ring: 1.4, pitchRise: 4, rareHop: 1.6 },
  /* charge swing: hold to wind up, release to strike. dead = seconds before it counts as a hold; l1/l2/l3 = seconds held for each level; strikesL1 = blocks one L1 swing may hit;
     dmgL* = damage multiplier; spinReach* = cells of the L2/L3 spin sweep; knock = knockback; crackHold = hits worth of crack an L3 pickaxe/axe hold-dig gives; walk = walk speed while charging;
     staminaL* = stamina a release costs; scoopDip = the same dip while scooping with the shovel, so its handle stays below the chin; sliceDip = how far the arm dips in the sideways sword cut (radians) so the blade passes below the chin; hairClear = how far out from the side of the head (hair included) the fist stays while swinging, in blocks; carryLow = how much the tool arm stays down while walking or running, 0-1 (1 = no arm swing at all); tierMax = highest level each material can reach */
  charge: { dead: .18, l1: .6, l2: 1.2, l3: 1.8, strikesL1: 3, dmgL1: 2, dmgL2: 2.5, dmgL3: 3, spinReach: 2.2, spinReachL3: 3, knock: 4, crackHold: 3, walk: .5, carryLow: .85, hairClear: .12, sliceDip: .4, scoopDip: .3, staminaL1: 8, staminaL2: 12, staminaL3: 16,
    tierMax: { wood: 1, stone: 1, copper: 2, iron: 2, silver: 3, gold: 3, diamond: 3 } },
  /* tool swings (Codex design 2026-12-05): one swing = one clock for the animation and the hit. Per tool and swing: durationSec = how long
     it lasts, impactSec = when the hit lands, sourceStartSec / sourceContactSec / sourceEndSec = the part of the clip it plays and the clip
     moment that is the touch (end 0 = clip end; contact 0 = 54% of the window). legacy = hold-to-dig chops (game.html?fam=old), contactPhase
     0-1 of chopSec; air = anything swung from a jump plays the straight chop, touching at sourceContactSec. pickaxe groundContactSec: a pickaxe swung at the floor under his feet plays FC_Hoe's lower strike and hits at this clip time, when the point enters the floor (owner 2026-12-10: the floor broke before the pickaxe reached it). shovelStabSec: FC_Shovel clip time when the blade goes into the soil; from there to the hit (sourceContactSec, the pry) the blade is held in the soil (owner 2026-12-10). shovelTopSec: while charging, the shovel lifts upright in front along FC_Shovel and holds at this clip time (owner 2026-12-10). canTiltRad: how far (radians) the watering can tips its spout forward and down to pour, about his own left-right axis (owner 2026-12-10). holdInRad: how far (radians, about the fist) the held pickaxe/axe leans in toward him while standing or walking. chopTopSec / chopLiftRate: while charging, the pickaxe and axe lift straight up along their chop clip at chopLiftRate clip-seconds per second and hold at chopTopSec (the top of the lift, owner 2026-12-10). entryBlendSec: the pose blends from
     the one before over this long; legacyRaise*: the pickaxe raise key on the way to the hit; legacyWhiffSec: an empty legacy chop. Contact clip times measured 2026-12-05 (node tests/swing.test.mjs with CALIB=1: the first frame the working point reaches the target face on the down stroke; the shovel scoop plays Dig .6-1.45 s, starting where the charge holds it); scoopReach 0-1 = how fully the shovel blade is turned to meet the ground it was swung at, scoopSlide = how far (blocks) the shaft may slide in the fist for that */
  /* chop = the pickaxe/axe overhead chop (engine/entity/chop.js, GPT design 2026-12-09), in blocks unless said: apexSide = how far out past the side of the head (hair included) the
     working point is lifted, apexUp = how high above the head's middle; frontUp / frontGap = where it crosses to the middle: height above the head's middle and gap in front of the face;
     clear = least gap kept between the handle and the head; pickInset = how far in from the near edge the pick lands on a block's top; sideUp = where the axe meets a block's near side,
     above its middle; rebound / reboundStrike = bounce up off the block after a tap / a charged strike; raiseSec = time to lift for a tap (seconds); chestFwd = forward lean at contact (degrees) */
  swing: { shovelStabSec: .42, shovelTopSec: .21, canTiltRad: 1, holdInRad: -.8, chopTopSec: .25, chopLiftRate: .8, chop: { apexSide: .15, apexUp: .25, frontUp: .22, frontGap: .1, clear: .04, pickInset: .2, sideUp: 0, rebound: .08, reboundStrike: .12, raiseSec: .17, chestFwd: 5 },
    centerMaxDeg: 40, centerHead: .8, entryBlendSec: .07, scoopReach: 1, scoopSlide: .25, legacyRaisePhase: .38, legacyRaiseSec: 1.85, legacyWhiffSec: .4,
    profiles: {
      pickaxe: { groundContactSec: .47, tap: { durationSec: .54, impactSec: .29, sourceStartSec: 0, sourceContactSec: .4, sourceEndSec: 0 }, strike: { durationSec: .72, impactSec: .25, sourceStartSec: .25, sourceContactSec: .375, sourceEndSec: 0 }, legacy: { contactPhase: .54, sourceStartSec: 1.2, sourceContactSec: 2.13, sourceEndSec: 2.3 } },
      axe: { tap: { durationSec: .54, impactSec: .29, sourceStartSec: 0, sourceContactSec: .44, sourceEndSec: 0 }, strike: { durationSec: .72, impactSec: .25, sourceStartSec: .25, sourceContactSec: .41, sourceEndSec: 0 }, legacy: { contactPhase: .54, sourceStartSec: 1.2, sourceContactSec: 2.13, sourceEndSec: 2.3 } },
      shovel: { tap: { durationSec: .54, impactSec: .29, sourceStartSec: 0, sourceContactSec: .6, sourceEndSec: 0 }, strike: { durationSec: .72, impactSec: .25, sourceStartSec: .25, sourceContactSec: .6, sourceEndSec: 0 }, legacy: { contactPhase: .54, sourceStartSec: 0, sourceContactSec: .75, sourceEndSec: 0 } },
      hoe: { tap: { durationSec: .54, impactSec: .29, sourceStartSec: 0, sourceContactSec: .455, sourceEndSec: 0 }, strike: { durationSec: .72, impactSec: .25, sourceStartSec: .25, sourceContactSec: .455, sourceEndSec: 0 }, legacy: { contactPhase: .54, sourceStartSec: 0, sourceContactSec: .75, sourceEndSec: 0 } },
      sword: { straight: { durationSec: .42, impactSec: .2, sourceStartSec: 0, sourceContactSec: .28, sourceEndSec: .588 }, horizontal: { durationSec: .42, impactSec: .2, sourceStartSec: 0, sourceContactSec: .32, sourceEndSec: .672 }, stab: { durationSec: .42, impactSec: .2, sourceStartSec: 0, sourceContactSec: .32, sourceEndSec: .672 },
        strike: { durationSec: .72, impactSec: .25, sourceStartSec: 0, sourceContactSec: .25, sourceEndSec: 0 }, spin: { durationSec: .76, impactSec: .3, sourceStartSec: 0, sourceContactSec: .3, sourceEndSec: 0 } },
      hand: { punch: { durationSec: .3, impactSec: .12, sourceStartSec: 0, sourceContactSec: .192, sourceEndSec: .48 }, legacy: { contactPhase: .54, sourceStartSec: 0, sourceContactSec: 0, sourceEndSec: .7 } },
      air: { sourceContactSec: .28 } } },
  swordFx: { trailMs: 200, trailLead: 1.2, trailAfterMs: 50, trailMinStep: .03, trailSweepCos: .5, trailGain: 1.25, trailOpacity: .8, size: 1.4, stopMs: 32, sparks: 5, sparksCrit: 8, sliceVol: .9, steelVol: .35, chopVol: .5 },   /* sword trail + hit (engine/fx/sword-fx.js, owner pick B 2026-12-09): how long the crescent trail lasts (ms), how far before contact it starts (x trailMs, so the wind-up is left out), how long after contact it keeps drawing (ms), smallest blade-tip move that adds to the trail (blocks; stops wobble zig-zags), how sideways the blade must sweep on screen to draw (cosine: 0 = only straight across, 1 = anything; stabs draw nothing), its strength, how see-through it is (0..1, lower = softer), size of the hit cut line/ring, freeze on a normal hit (ms; a crit uses crit.stopMs), spark streaks normal/crit. Sounds on contact (owner 2026-12-09 'ฟันโช๊ะๆ'): sliceVol the blade cut, steelVol the steel shimmer of metal swords, chopVol the wooden chop of wood/stone/bone swords. */
  blockedSfx: { clangVol: .9, blockVol: .5, sparks: 5, shake: .12, everyMs: 300 },   /* a dig that can't break what it hits (bedrock, paths, boat deck, locked ground; owner 2026-12-09): how loud the tool's clang is, the block's own knock under it, sparks, camera shake, and the shortest gap between two clangs (ms) */
  hitSfx: { bone: 1, soft: 1, squish: 1, shell: 1, leaf: 1, moss: 1, ice: 1, pitchVar: .07, critPitch: 1.12, critSting: 1, critThump: 1, bossPitch: .85 },   /* weapon-hit sounds by critter kind (engine/fx/fx.js HIT_BY_KIND): loudness of each (1 = normal), random pitch wobble (.07 = up to 7% either way), a critical plays its hit this much higher plus a sting and a thump (loudness), the boss's bone hit is this much lower */
  lava: { flow: .7, fallSpeed: 1.4, glow: 1.1, crust: .85, sink: .15, slope: .06 },   /* the liquid lava on the volcano (engine/world/lava.js, owner 2026-12-09, the Minecraft way): how fast it runs down the stream (blocks a second), how fast it pours down the steps, how much each cell leans toward the next drop (slope, blocks), how bright it glows, how much dark crust floats on it (0 = none), how far below the edge of its channel the surface sits */
  creekFall: { speed: 1.4, opacity: .85, foam: .8 },   /* the little falls where the creek steps down (home-island.js buildFalls, owner 2026-12-09): how fast the streaks run down (texture lengths per second), how see-through the falling sheet is, how strong the foam where it lands */
  audio: { musicVol: .45, sfxVol: 1, sfxBoost: .55, musicTop: .38 },   /* starting volume 0-1 of the music and of sound effects (with the sounds of the place) before a player moves the sliders in Settings; music sits under the effects (owner 2026-12-05); sfxBoost / musicTop = how loud effects and music are at a full slider (owner 2026-12-09: effects louder, music a little softer; were .35 and .5). A limiter keeps loud effects from crackling */
  ambience: { volume: .6, seaRange: 7, forestRange: 6 },   /* sounds of the place (engine/fx/ambience.js): loudness 0-1 (0 = off), how many cells away you still hear the sea, and the trees */
  joy: { idleOpacity: .4, fadeMs: 180 },   /* walk stick (owner 2026-12-10): see-through while untouched, full colour while the thumb is on it */
  minimap: { radius: 14, phoneSize: 112, deskSize: 176, fps: 10, repaintSec: 4, critters: 1 },   // corner map (engine/ui/minimap.js): cells shown each side, width in px, redraws a second, safety repaint, critters 1 show / 0 hide
  quest: { robotStepMs: 500, robotMaxBeats: 200, levels: 4, stars: 3, hintRungs: 3, sinkDelay: .6, codeStepMs: 450, codeMaxSteps: 200, digLayers: 5, peekMs: 3000,
    codeMaxLoop: 9, codeFreeA: 4, codeFreeB: 5, codeFreeC: 6, blueprintFree: 6, digMaxPerEra: 2, digFree: 3, escapeFree: 3, escapeHit: .55 },   // quest mini-game rooms
  dungeonWaves: { largeParty: 3, smallJellies: 1, largeJellies: 2, smallSpikies: 1, largeSpikies: 2, firstReds: 1, smallReds: 1, largeReds: 2, mixedJellies: 1, waveRestSec: 3, cueGapSec: .7, redHp: 4, redWarnSec: 1.4, redChargeCells: 3, redHeartDamage: 2, redRestSec: 2, redChargeSpeed: 10, jellyWarnSec: .9, jellyLeapCells: 2, jellyLeapLift: 3.2, spikyWarnSec: 1.2, spikyRushCells: 1.5, lightStepSec: .13, waveRushSpeedFactor: 3, waveRushDamage: 1, waveHitHeight: 1 },
  dungeon: { ringSec: 10, goFirstSec: 20, repeatCoins: 15, chestCoins: 5, critters: 3, firstWinBones: 3, firstWinApples: 3, firstWinCoins: 20, repeatBonesMin: 1, repeatBonesMax: 2 },   // dungeon entry, rewards and critter count
  bossFx: { introSec: 3, runeRadius: 3.2, reactSec: .55, touchRange: .65, minionSpeed: 1.8, runeWidth: .4, boneGlow: .2, arenaFill: .45, teleOpacityMin: .45, teleOpacityMax: .6, telePulseRate: 22, teleEdgeWidth: .075, cameraRadius: 6.6, cameraHeight: 4.45, cameraSide: .52, cameraPush: 1.25, cameraAim: .23, cameraFollow: 8, cameraFov: 56, cameraLift: .52 },
  fishing: { castArc: .9, castTravel: .38, waitMin: 3, waitMax: 8, nibblesMax: 3, windowBase: .6, windowPerPower: .25, windowPerDiff: .2, windowMin: .35, windowEasyMin: .6, rodBites: 60, nightFrom: 19, nightTo: 5, baitChanceNone: .1, baitChanceWorm: .3, baitChanceShrimp: .55, baitChanceGlow: .8, baitPriceWorm: 1, baitPriceShrimp: 3, baitPriceGlow: 6, sellMackerel: 1, sellPuffer: 6, sellSquid: 10, sellBarb: 1, sellPerch: 4, sellCatfish: 6, sellTilapia: 2, sellSnakehead: 4, sellEel: 6, sellMullet: 2, sellMudskipper: 4, sellMudcrab: 10, cheerRange: 12, castRange: 2.5, catMoveHour2: 13, catWalkSpeed: 1.6, shadowSizeSmall: .55, shadowSizeMedium: .8, shadowSizeLarge: 1, shadowIdleMin: 1, shadowIdleMax: 3, shadowIdleSpeed: .28, shadowApproachDistance: .9, shadowApproachTime: .9, shadowFadeIn: .2, shadowWiggleHz: 1.6, shadowWiggleDegrees: 8, shadowNibbleTime: .22, shadowNibbleDistance: .08, shadowBiteDimTime: .12, shadowEscapeSpeed: 2.8, shadowEscapeTime: .4, shadowEscapeFade: .2, shadowCatchFade: .24, shadowBankClearance: .12, shadowDayColor: '#21495C', shadowNightColor: '#173B4C', shadowDayIdleAlpha: .22, shadowDayActiveAlpha: .34, shadowNightIdleAlpha: .26, shadowNightActiveAlpha: .42, shadowEdgeSoftness: .08, junkChanceNone: .25, junkChanceWorm: .07, junkChanceShrimp: .04, junkChanceGlow: .02, junkFirstFishBites: 3, junkMinFishBitesBetween: 5, junkMinFishBitesBetweenNone: 1, junkWindowMin: .85, junkSellPrice: 1, meowVolume: .55, meowRange: 4, meowCooldown: 12, meowTalkVolume: .35 },   // fishing (owner 2026-12-09): cast arc height and travel seconds, seconds to wait for a bite and false nibbles before it, tap window = base + perPower x rod power - perDiff x difficulty (never below min; the easy any-time fish never below windowEasyMin), real bites one rod lasts (x tool tier uses), night hours (from-to), chance the harder animal bites per bait, bait prices in coins, coins each animal sells for, how far friends cheer a catch, how far a cast reaches in cells, the Fishy Cat's afternoon move hour (he also moves at dawn, the end of night nightTo, 05:00 by default, when the island day turns; an hour at night means no afternoon move) and his walking speed between stops in cells a second; fish shadows (design/fishing/shadows/motion.md, owner 2026-12-10: ONE fish shape in 3 sizes for every catch, no night rim): S/M/L length in cells, idle shadows per stop, idle swim speed, the approach to the bobber (distance, seconds, fade-in), tail wiggle, nibble nudge, bite dim, escape on a miss, fade on a catch, room kept from the bank, day/night colour and opacity, soft edge; odd finds (design/fishing/junk/junk.md, Option 1 'joke catch'): the chance a real bite is an odd find per bait (0.10 = 10%), the first real bites that are always animals, animal bites needed between two odd finds (with bait; without bait junkMinFishBitesBetweenNone, owner 2026-12-10: no bait = 25%, never two in a row), the shortest tap window for an odd find (s), coins one odd find sells for; Fishy Cat's meows (fix7, code-made in fx.js Sound.meow): loudness when a player walks up to him, how near in cells, seconds before he meows again at the same player, loudness of the soft meows with his talk lines
  boat: { planks: 12, rope: 3, speed: 5, offshore: 28, sail: 14, ring: 1.6, giveUp: 14 },   /* family boat (owner 2026-12-05): recipe, sailing speed in cells per second, how far out the skull island sits on the horizon, how many cells the boat sails before the skull island loads (less than offshore, so it never sails into the far silhouette), radius of the boarding ring on the deck, seconds before a trip that never started brings the boat back to the jetty */
  dungeonRoom: { fillLight: 1.25, brazierLight: 24, reach: 1.35, loadingFogNear: 12, loadingFogFar: 30 },   // dungeon ambient light, brazier light and interaction radius
  dungeonExplore: { reach: 1.35, hintAfterTries: 2, assistAfterTries: 3 },
  dungeonKeySpot: { plateReach: .43, plateFootHeight: .24, plateDrop: .06, pressSec: .3, splitSec: .5, riseSec: .8, glideSec: 1.4,
    splitDistance: .42, riseHeight: 1.38, broadsideYaw: -.55, seamGlow: .65, placeRate: .92, placeVolume: .35,
    seamStartHz: 330, seamEndHz: 600, seamToneSec: .26, seamVolume: .08 },
  dungeonFx: { fogNear: 3, fogFar: 16, mistCount: 10, mistOpacity: .09, emberCount: 4, emberSize: .062, mistDrift: .32, puffInterval: .18, puffLife: .5, puffMax: 40, puffSize: .15, puffRise: .25, puffTrail: .22, emberRise: .72, flameFlicker: .12, fireLight: 16, fireLightOut: .45, fireLightLift: .2, fireLightRange: 6, fireLightFade: .18, mobSoundGapMs: 125, warningMusic: .76, heavyFreezeMs: 50, bossFlashMs: 80, heavyShake: .35, heavyVibrateMs: 12, hurtVibrateMs: 20, vibrateGapMs: 250, caveVolume: .052, fireVolume: .034, windVolume: .022, dripVolume: .027, dripMinSec: 2, dripMaxSec: 6, ambientFadeSec: .25, introAmbient: .45, friendStepRange: 8, keyHeight: .6, keyBob: .08, keyBobSec: 1.6, keySpin: .7, keyFlySec: .4, keyArc: .45, keyBeltHeight: .62, keyHudPopMs: 230 },
  boss: { hp: 96, guestDamageCap: 9, hpPerExtra: .5, hitDamageCap: 6, backMult: 1.5, backDeg: 160, telegraph: 1.6, dizzySec: 3, reviveSec: 2, soloReturnSec: 4, touchDmg: 0, boneDmg: 1, spinDmg: 1, minionHp: 1, minions: 3, speed: 1.6, boneRange: 7, boneWidth: 1, spinRange: 3.2, restSec: 2, scale: 2.2, phase2Hp: .5, phase2PauseSec: 2, returnWarnSec: 1.2, spinAfterBoneCycles: 1, phase2SpeedMult: 1.15 },   // Bonebud combat, minions and recovery
  /* grassN, puffN, bushN = thin grass tufts, low round clumps and fluffy bushes on the island (soft look only, engine/fx/softgrass.js); lowGrass = share kept on low quality */
  /* "Soft painted" graphics style (engine/fx/softlook.js; Settings > Graphics). 0-1 strengths from the Style Lab preset the owner approved 2026-12-05:
     filter = painterly filter, toon = banded light + coloured shadows, cloud = drifting cloud shadows, air = falling leaves + light motes, glow = orange glow, radius = filter softness in pixels (0-6);
     charRim / charWarm = warm rim light and warm tone on characters, charSat = character colour strength (.5 = unchanged); band = how much darker the middle light band is than full sun (the Style Lab used .31; the island's stronger sun needs more so block sides stay darker than tops); hemiBoost / sunBoost = extra sky / sun light with the toon look;
     low* = the "Low" quality (phones): largest filter radius, share of leaves and motes kept, shadow picture size in pixels */
  soft: { filter: .7, toon: .8, cloud: .6, air: .6, glow: .6, radius: 3, charRim: .5, charWarm: .4, charSat: .5, band: .55, hemiBoost: .1, sunBoost: 0, lowRadius: 2, lowAir: .55, lowShadow: 1024, grassN: 320, puffN: 120, bushN: 45, lowGrass: .4 }
};
TUNING.dungeonFx.keyHudSize = 36;
Object.assign(TUNING.dungeonFx, { fireLight: 9, fireLightRange: 4.5 });
TUNING.dungeonRoom.brazierLight = 9;
TUNING.dungeonFx.floorWarn = 0;   // red floor warnings (monster rush strips, boss bone lane, red arena runes): 0 = hidden until the GPT art pass lands (owner 2026-12-09)
TUNING.dungeonLight = { ambientScale: .42, hemiScale: .5, hemiSky: '#A7C0C5', hemiGround: '#574436', torchColor: '#FFB66B', torchIntensity: 12, torchDistance: 4.5, brazierIntensity: 6, heroFill: .8, heroFillToCamera: 1.2, heroFillDistance: 3, stoneTint: 1, stoneUpper: '#777069', stoneBody: '#625B53', stoneJoint: '#4A443E', floorJoint: '#4E5254', torchDecay: 2, torchFlicker: .05, fogColor: '#292E2D', goldColor: '#FFC94D', goldGlow: .22, runeColor: '#FFD47A', runeGlow: .55 };
TUNING.dungeonUi = { signWidth: 360, signHeight: 56, chipWidth: 220, chipHeight: 52, chipTop: 116, hpWidth: 328, hpHeight: 12, hpTrailMs: 450, toastWidth: 312, toastHeight: 56, toastCenter: 396, toastMs: 2300, keyToastMs: 2000, keyWidth: 96, keyHeight: 48, keyGap: 8, introWidth: 432, introHeight: 112, spotWidth: 560, spotHeight: 240, spotArt: 144, codeWidth: 864, codeHeight: 368, rewardWidth: 568, rewardHeight: 344, rewardStage: 152, edgeInset: 16, emblem: 32, emblemGap: 12, chipEmblem: 28, keyEmblem: 28, introEmblem: 64, hpName: 22, introSubtitle: 18, socketSize: 22, socketBorder: 2, modalPadding: 20, spotHeader: 48, codeHeader: 56, codeInput: 64, actionHeight: 48, rewardHeader: 52 };
TUNING.bossAura = { on: 1, auraSmokeCountMin: 18, auraSmokeCountMax: 24, auraEmberCountMin: 6, auraEmberCountMax: 8, auraSmokeStartMin: .10, auraSmokeStartMax: .16, auraSmokeEndMin: .22, auraSmokeEndMax: .32, auraSmokeColor: '#4A3830', auraSmokeAlphaMin: .12, auraSmokeAlphaMax: .28, auraSmokeRiseMin: .070, auraSmokeRiseMax: .105, auraRadiusMin: .22, auraRadiusMax: .35, auraEmitterMin: .020, auraEmitterMax: .055, auraSmokeLifeMin: 2.0, auraSmokeLifeMax: 3.0, auraWaist: .40, auraEmberSizeMin: .006, auraEmberSizeMax: .012, auraEmberAlphaMin: .60, auraEmberAlphaMax: .85, auraEmberRiseMin: .11, auraEmberRiseMax: .19, auraEmberLifeMin: .60, auraEmberLifeMax: 1.1, auraTurnMin: 10, auraTurnMax: 20, auraSpread: .025, auraArcCoverage: .74, auraHeightFade: .07, auraAttackAlpha: .40, auraDimSec: .18 };
if (KINDS.bonelet){ KINDS.bonelet.hp = TUNING.boss.minionHp; KINDS.bonelet.speed = TUNING.bossFx.minionSpeed; }   /* boss minions read the boss numbers (kept here: things.js cannot read TUNING while loading) */

// fields the editor may change, per group (anything else in the file is ignored)
export const FIELDS = {
  item:   ['dmg', 'reach', 'dig', 'heal', 'stack', 'dur'],
  block:  ['hard'],
  critter:['hp', 'speed', 'sight', 'respawn', 'roam'],
  tuning: Object.fromEntries(Object.entries(TUNING).map(([k, v]) => [k, Object.keys(v)]))
};
const num = v => typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e5, HEX = /^#[0-9a-fA-F]{6}$/;

// the current values, as plain data (what the editor shows and what gets saved)
export function snapshot(){
  const items = {}, blocks = {}, critters = {};
  for (const [id, it] of Object.entries(ITEMS)){ const o = {};
    if (it.melee){ o.dmg = it.melee.dmg; o.reach = it.melee.reach; } if (it.tool) o.dig = it.dig ?? 4; if (it.food) o.heal = it.food.heal; if (it.stack) o.stack = it.stack; if (it.dur && it.kind !== 'rod') o.dur = it.dur;   /* rods: bites come from TUNING.fishing.rodBites x tier uses, the one admin knob (final review I2) */
    if (Object.keys(o).length) items[id] = o; }
  for (const b of BLOCKS) if (b.solid && b.hard !== Infinity) blocks[b.id] = { hard: b.hard };
  for (const [id, k] of Object.entries(KINDS)) critters[id] = { hp: k.hp, speed: k.speed, sight: k.sight, respawn: k.respawn, roam: k.roam ?? 8 };
  return { v: 1, items, blocks, critters, recipes: RECIPES.map(r => ({ out: r.out, n: r.n, need: { ...r.need } })), tuning: JSON.parse(JSON.stringify(TUNING)) };
}

export function apply(d){
  if (!d || typeof d !== 'object') return;
  for (const [id, o] of Object.entries(d.items || {})){ const it = ITEMS[id]; if (!it || !o) continue;
    if (it.melee && num(o.dmg)) it.melee.dmg = o.dmg; if (it.melee && num(o.reach)) it.melee.reach = o.reach;
    if (it.tool && num(o.dig) && o.dig > 0) it.dig = o.dig; if (it.food && num(o.heal)) it.food.heal = o.heal; if (num(o.stack) && o.stack >= 1) it.stack = Math.round(o.stack); if (it.dur && it.kind !== 'rod' && num(o.dur) && o.dur >= 1) it.dur = Math.round(o.dur); }   /* an old saved rod dur is ignored, so rodBites keeps working */
  for (const [id, o] of Object.entries(d.blocks || {})){ const b = BLOCKS.find(x => x.id === id); if (b && o && num(o.hard) && o.hard > 0 && b.hard !== Infinity) b.hard = o.hard; }
  for (const [id, o] of Object.entries(d.critters || {})){ const k = KINDS[id]; if (!k || !o) continue; for (const f of FIELDS.critter) if (num(o[f])) k[f] = o[f]; }
  if (Array.isArray(d.recipes) && d.recipes.length){ const ok = d.recipes.filter(r => r && ITEMS[r.out] && num(r.n) && r.n >= 1 && r.need && Object.keys(r.need).length && Object.entries(r.need).every(([i, n]) => ITEMS[i] && num(n) && n >= 1));
    if (ok.length) RECIPES.splice(0, RECIPES.length, ...ok.map(r => ({ out: r.out, n: Math.round(r.n), need: Object.fromEntries(Object.entries(r.need).map(([i, n]) => [i, Math.round(n)])) }))); }
  restoreBoneSwordRecipe();
  // numbers copy over at any depth (TUNING.bridge.cap.wood ...); only keys TUNING already has, only finite non-negative numbers
  const deep = (dst, src) => { for (const k of Object.keys(dst)){ const v = src && src[k]; if (dst[k] && typeof dst[k] === 'object') deep(dst[k], v); else if (typeof dst[k] === 'string' ? HEX.test(v) : num(v)) dst[k] = v; } };   /* colours (fish shadows) copy as #rrggbb only */
  if (d.tuning) deep(TUNING, d.tuning);
  if (KINDS.bonelet){ KINDS.bonelet.hp = TUNING.boss.minionHp; KINDS.bonelet.speed = TUNING.bossFx.minionSpeed; }
}

// the newest numbers published from the back office (Supabase table game_data, readable by anyone).
// Gives up after `ms` so a slow or missing connection never holds the game back; null when there is nothing.
export async function fetchPublished(ms = 1500){
  try{
    if (!window.FC_CONFIG) await import(new URL('../../fc-config.js', import.meta.url).href);   /* pages that did not load fc-config.js themselves */
    const c = window.FC_CONFIG || {}; if (!c.supabaseUrl || !c.supabaseAnonKey) return null;
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
    try{
      const r = await fetch(c.supabaseUrl.replace(/\/$/, '') + '/rest/v1/game_data?select=id,data&status=eq.published&order=id.desc&limit=1',
        { headers: { apikey: c.supabaseAnonKey }, cache: 'no-store', signal: ctl.signal });
      if (!r.ok) return null; const rows = await r.json();
      return rows && rows[0] && rows[0].data && typeof rows[0].data === 'object' ? rows[0] : null;
    } finally { clearTimeout(to); }
  }catch(e){ return null; }
}

// where the numbers in play came from: 'online #12', 'file' or 'defaults' (shown in the back office, handy when testing)
export let dataSource = 'defaults';

// start-up: the file and the online copy are fetched side by side; the file is applied first, the newest published
// online numbers on top (offline or empty online = the file alone), then a "try it" copy from the editor if there is one
export async function loadData(){
  const online = fetchPublished(); dataSource = 'defaults';
  // absolute URL, so pages under /home/ load it too
  try{ const r = await fetch(new URL('../../data/game-data.json', import.meta.url), { cache: 'no-store' }); if (r.ok){ apply(await r.json()); dataSource = 'file'; } }catch(e){}
  const row = await online; if (row){ apply(row.data); dataSource = 'online #' + row.id; }
  const t = store.get('fc-data-try', null); if (t) apply(t);
}
