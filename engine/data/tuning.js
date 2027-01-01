// Game numbers in one place. The code keeps sensible defaults (items.js, voxel.js, things.js and TUNING below);
// data/game-data.json, written by the back-office page (admin.html), overrides them at start-up. A "try it" copy
// in localStorage (fc-data-try) wins over the file so a designer can test without saving.
import { ITEMS, RECIPES } from '../items/items.js';
import { restoreBoneSwordRecipe, restoreSickleRecipes } from '../items/items.js';
import { BLOCKS } from '../world/voxel.js';
import { KINDS } from '../entity/things.js';
import { store } from '../core/core.js';

// Declaration functions let the catalogs read defaults during the circular module load.
export function gearWeaponDefaults(id){
  return { shovel: 1, axe: 2, pickaxe: 2, hoe: 1, sword: 2, sword_stone: 3, sword_iron: 4, sword_copper: 5, sword_silver: 6, sword_gold: 7, sword_diamond: 9, sword_bone: 3 }[id];
}
export function gearMobDefaults(kind){
  const [hp, speed] = { bonelet: [1, 1.8], jelly: [2, 2.2], beetle: [3, 1.6], spiky: [4, 1.7], moss: [3, 1.8], frost: [3, 2.0], coalbat: [2, 2.0] }[kind];
  return { hp, speed };
}

export const MAX_IDLE_REFRESH_MS = 1000;
export const TUNING = {
  realtime: { idleRefreshMs: MAX_IDLE_REFRESH_MS },   // Supabase only. Zero restores legacy sending.
  victory: { cameraMs: 600, bannerDelayMs: 1200, bannerRiseMs: 240, bannerMs: 1400, chestDropMs: 420, lidMs: 300, lootMs: 500, cardBackMs: 900, flipMs: 600, victoryCheerMs: 1667 },
  bossMotion: { coilMs: 1100, spinLeadMs: 200, drawMs: 1300, crouchMs: 600, landMs: 500, sitMs: 400, standMs: 433, recoilMs: 260, backHitMs: 380, blendMs: 120, recoilInMs: 60, recoilOutMs: 90, landBlendMs: 80, recoverMs: 150, poseBlendMs: 160 },
  dungeonLoot: { propHits: 2, emptyChance: .45, coinChance: .35, appleChance: .12, coinMin: 1, coinMax: 3, gelShare: .5, creamMix: .15, stoneMix: .20, woodGlow: .035, rimRange: 2.4, rimGlow: .12, propReach: 1.65, propHitHeight: 1.35, remoteReachPad: .5, wobbleSec: .24, wobbleSize: .16, chunkCount: 8, chunkSize: .65, chunkSec: .8, lootLift: .5 },
  gear: { handAtk: 1, damageFloor: 1, atkCap: 99, atkBarMax: 12, defCap: 10, defPerPoint: 1, dodgeCap: .20, speedCap: 1.25, staBonusCap: 50, lukCap: 10, critPerLuck: .01, critCap: .45, rarePerLuck: .01, rareCap: .10, doublePerLuck: .02, doubleCap: .20, hotbarSlots: 8, bagSlots: 22, bagBonusCap: 12, mobContactAtk: 1, guestMobDamageCap: 5, hurtCooldownSec: 1.1 },
  gearItems: { explorer: { sta: 5 }, explorer_fern: { luk: 1 }, explorer_sky: { critChance: .03 }, acorn_vest: { def: 1 }, duckling_shield: { def: 1 }, sprout_shorts: { dodge: .05 }, puddle_boots: { spd: .08 }, honey_pin: { luk: 2 }, oat_charm: { sta: 10 }, toast_pack: { bagExtra: 4 } },
  gearMobs: Object.fromEntries(Object.keys(KINDS).map(kind => [kind, { def: 0, dodge: 0, luk: 0 }])),
  items: { swordBoneBackBonus: 1.25 },
  harvest: { sickleCells: [1, 2, 3, 4, 6, 9, 15], liftSec: .8, stepSec: .12, stepMax: .5, reachReap: .55, reachPick: .2, giantChance: .005, giantChanceFert: .03, giantYield: 5, giantScale: 2.2,
    bar: { lapSec: 1.4, zoneMin: .10, zoneMax: .25, coopWidth: [.20, .40, .60, .75], missStamina: 8, leaveCells: 3, tapGapMs: 150, tapLagSec: 0.5 }, fertiliser: { rounds: 1, price: 3 } },   /* crop harvest (owner 2026-12-16): sickleCells = cells one sickle swing cuts along the row, by tier wood..diamond; liftSec = the first-find lift, the crop held overhead before the card; step* (2026-12-17) = a reap or pick slides him up to stepMax cells toward the crop over stepSec, so the blade (reachReap: blade tip ~.6 / blade ~.5 in front of him at contact) or the hands (reachPick: ~.2 in front at the pull) reach the cell centre; giant* (Task 3, spec 3) = the giant carrot: chance without / with special fertiliser, carrots it gives, how big it is drawn; bar = the pull bar: seconds per lap (there and back), one player's gold zone widths, everyone's total gold by players 1..4, stamina a miss costs, cells away that close it, two taps closer than this many ms count once; fertiliser = growing rounds one sack lasts, its price on the trading boat */
  can: { capWood: 5, capStone: 7, capIron: 9, capCopper: 11, capSilver: 13, capGold: 16, capDiamond: 20, perPour: 1, fillSec: .6 },   /* watering-can water (owner 2026-12-16): pours a full can holds by tier (wood..diamond), water one tap pour uses (a charged pour uses perPour x its level, never more than is left), seconds a refill at the sea/creek/pond takes. A new can starts full */
  player: { hp: 10, stamina: 100, walk: 3.6, tiredWalk: 2.0, jump: 7.4, tiredJump: 6.2, run: 5.4, runAt: .85, runSteps: 1.35, swingMove: .3 },   /* swingMove: walk speed x this while a swing plays (no running then), so the body does not slide (owner 2026-12-16); run: speed when the stick is pushed past runAt (0-1) and there is stamina; runSteps = how much faster the feet go when running */
  pier: { seatReach: 1.4, seatHeight: .34, lampGlow: .6 },   // (owner 2026-12-09) horizontal sit reach, seat rise above deck, daytime lantern emission
  runDust: { n: 4, size: .85, nSand: 7, sizeSand: 1.6, lightSand: -.1, nDirt: 6, sizeDirt: 1.35, life: .5, back: 1.1, up: .8, spread: .26, light: .3, opacity: .9, lift: .07, plant: .025, runVol: 1.25 },   /* running dust (owner 2026-12-05, option B): little clay cubes in the colour of the ground, a puff comes out of each foot as it lands, n = cubes per puff, lift/plant = how high a foot must rise and how low it must come back (blocks) to count as a step, runVol = footstep loudness when running, back/up = how fast they drift behind and up, light = how much paler than the ground (0-1); nSand/sizeSand/lightSand and nDirt/sizeDirt (fix7, 2026-12-10): cubes per puff, cube size and paleness on sand (below 0 = a touch darker than the sand, so pale puffs still show on pale sand), and on dirt (soil, trail, farmland), bigger so the puffs read at phone size */
  crit: { chance: .1, jumpChance: .3, mult: 2, knock: 1.6, stopMs: 90, shake: .55, stars: 12, textSize: 1.5, airReachY: 2.2 },   /* critical hits: chance on the ground / when swinging in the air, damage x mult, knockback x knock, freeze-frame ms, camera shake, gold stars, size of the number, how far up/down a swing in the air still reaches */
  stamina: { jump: 3, hit: 5, airSwing: 1, digPerSec: 4, runPerSec: 1.2, sprintPerSec: 3, till: 3, restSit: 16, restIdle: 3 },
  pet: { show: 1, followDist: 2, teleportDist: 12, stuckSec: 3, openRange: 3, slots6: 6, slots9: 9, slots12: 12, heartsLv2: 5, heartsLv3: 15, walkSpeed: 3.2, runSpeed: 6, runAt: 5, idleAfter: 2.5, idleEvery: 6, size: 0.9, wagDeg: 20, questX: 60, questZ: 72, trailX: 54, trailZ: 89, trailStep: 2, questRange: 3, biscuitApples: 2, biscuitOut: 2 },   // pet dog (owner 2026-12-17, spec docs/superpowers/specs/2026-12-17-pet-dog.md): show 1/0; cells it keeps behind the player; cells before it teleports beside you; seconds stuck before it teleports; cells within which its pack opens; pack slots at friendship level 1/2/3 and the hearts that reach level 2 and 3 (one heart a day for a pat, never lost); walk and run speed in cells a second and the gap in cells where it starts to run; seconds the player stands still before it sits, seconds between idle moves; its height in cells; tail wag in degrees; the lost-puppy quest: the cell where the puppy waits (questX, questZ), the cell where its paw prints start (trailX, trailZ), cells between prints, cells within which you can greet or feed it, apples for one bake of dog biscuits and how many biscuits a bake gives
  npc: { talkRange: 2.6, noticeRange: 7, swaySec: 3.2, swayDeg: 2.5, nodDeg: 5, greetSec: 3 },   // hosts: the talk button shows within this many cells; they turn and wave within this many
  fox: { framePlanks: 6, wheelStone: 1, rearPlanks: 4, deliveryRange: 2.6, rewardApples: 2, lampGlow: 3.5, beam: .3, kartScale: .5, lapSpeed: 1.8 },   // Zoomy Fox's fix-my-kart quest (design/island/fox-quest-spec.md)
  pickup: { magnet: 1.8, streakWindow: 1.2, fallSec: 1.2 },   /* fallSec (crop harvest Task 4 fix): a drop that falls from high up (shaken apples) is seen falling, bouncing and rolling this long before it flies to the player */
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
  coins: { start: 0, bridgeJob: 10, codeJob: 10 },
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
  fruitTree: { count: 3, apples: 3, regrowNights: 2 },   /* apple trees (crop harvest Task 4, owner 2026-12-17): how many island trees carry apples (at most 12), apples one shake gives, sunrises before the fruit is back (engine/world/fruit-trees.js) */
  mine: { coalF1: 10, coalF2: 14, batsF1: 1, batsF2: 2, mineFill: .35, lanternLight: 2.2, pocketNights: 1, liftSec: 2.2, battery: { small: { iron: 1, copper: 1 } } },   /* the mine under Uncle Buffy's forge (owner picks 2026-12-10, design/mine/MINE-SPEC.md): coal blocks on floor 1 / floor 2 walls, Coal Bats on floor 1 / floor 2, how bright the cave's soft fill light is, how bright each lantern is; dig zone A (owner 2026-12-16): nights until a dug coal pocket grows back, seconds a lift ride takes; the lift's battery (battery_small, lasts the day): owner 2026-12-17 changed it to 1 iron + 1 copper (a real simple cell, like a nail and a copper coin in a lemon; shared with Zoomy Fox's kart quest) */
  lights: { pool: 6, power: 1, torchPower: 2.6, torchDist: 8, lanternPower: 3, lanternDist: 9, campfirePower: 3.6, campfireDist: 10, candlePower: 1.4, candleDist: 5 },   /* placed lights (owner 2026-12-15): how many real light sources follow the player (the nearest lights get them), overall brightness, then brightness and reach (blocks) of each kind */
  oreRegrow: { ironNights: 2, copperNights: 2, silverNights: 3, diamondNights: 5, ironCap: 4, copperCap: 4, silverCap: 2, diamondCap: 1, seamSec: 180 },   /* mined island ores grow back in the same cell (owner pick D8A 2026-12-10, design/mine/MINE-SPEC.md): nights until each ore comes back at sunrise, how many of each may come back per sunrise (oldest first), and seconds of play before a volcano coal seam cell comes back. Gold never grows on the island */   /* felled island trees grow back (owner 2026-12-08): nights until a sapling appears at sunrise, then nights until the sapling becomes the full tree */
  sky: { stars: 1, twinkle: 1.6, bright: 1, size: 1, swirl: 1, lines: 1, swirlSpeed: .15, reflect: .6, moonSize: 1, moonHigh: 7 },   /* night sky (engine/world/sky.js): star amount (1 = normal), twinkle speed, star brightness, star size; swirl = strength of the painted swirls when the player picks them in Settings, lines = how bright the thin swirl lines are, swirlSpeed = how fast they turn; reflect = stars on the far sea (0-1); moon size and height above the horizon (degrees) */
  sea: { style: 1, shallow: 6, foam: 1, rings: 1, ringSpeed: .6, lines: 1, sparkle: 1, flow: 1, strokes: 1, strokeSize: 1, strokeSpeed: 1 },   /* painted sea (engine/world/sea.js): style 1 = painted strokes, 0 = toon lagoon (the default; a player can pick in Settings); shallow = how far the clear shallow water reaches from the shore (blocks); foam = white shore foam; rings = foam bubbles / rolling bands; ringSpeed = how fast the wave lines roll out; lines = wave line brightness (0 = none); sparkle = sun/moon glints; flow = how fast the water drifts; strokes = random brush-stroke waves over the open sea (0 = none, 1 = normal), strokeSize = their size, strokeSpeed = how fast they drift and fade */
  zone: { moss: 6, lava: 5, corn: 6, water: 7, respawnMin: 15, respawnMax: 30, playerClear: 10, bossOn: true, bossScale: 1.5, bossHp: 2, bossSpeed: .8, bossRespawnSec: 120, bossDrops: 3, bossCoins: 5, cornStageSec: 45, cornRegrowSec: 8, cornDryGrow: 0, strawEvery: 4, strawDrop: 1, hayStraw: 6, lavaCooldown: 1, lavaDamage: 1, lavaLight: 2 },   /* monster zones on the home island (owner 2026-12-09, design/zones): critters per zone (the first is the mini-boss), seconds before one comes back (random between min and max), never within playerClear cells of a player; the mini-boss is bossScale times bigger, bossHp times tougher, bossSpeed times as fast, back after bossRespawnSec, drops bossDrops of its kind's drop and pays bossCoins; corn grows one stage per cornStageSec, picking takes a plant back to a young one, which grows on watered soil (cornDryGrow = its speed on dry soil, 0 = only with water); a plant that is gone sprouts again after cornRegrowSec; every strawEvery hits on the scarecrow shake out strawDrop straw, and hayStraw straw craft one hay bale block; lava pushes you back at most once per lavaCooldown seconds and costs lavaDamage hearts; lavaLight is how bright its glow on the rock is by day (three times that at night) */
  mob: { bodySize: 1.2, nightSize: 1.4, nightPuff: .12, nightSight: 1.7, nightSpeed: 1.15, angryTime: 12, callRange: 8, nightMax: 5, nightEvery: 12, nightNear: 9, nightFar: 13, nightSafe: 7, raidSpeed: 1.25 },   /* bodySize: how big critters look by day (1 = old size), nightSize at night, nightPuff = how much rounder (wider) they get at night; night raiders: at most nightMax extra critters, a new one every nightEvery seconds, appearing nightNear-nightFar cells from the player, never within nightSafe cells of the pier; raidSpeed = how much faster they run */   // critters: at night they see this many times further and run a bit faster; by day a hit one stays angry this many seconds and calls its kind within this many cells   // island day: real minutes of play per day, hour a new island starts at, lowest soft light at night (0-1)   // coins: what a new player starts with; Uncle Beaver's wage for a won bridge job (owner 2026-11-27)
  downed: { dazeSec: 1.5, waitSec: 45, soloSec: 5, allDownSec: 4, helpRange: 2.5, holdSec: 3, holdGrace: 2, reviveHp: 5, reviveShield: 3, bankCells: 5, starCount: 5, starSpin: .5, camPush: .08, confetti: 12, cheerSec: .8, thanksSec: 2, pinPx: 22 },
  night: { doorPlanks: 4, doorGet: 1, windowPlanks: 4, windowGet: 2, fencePlanks: 2, fenceGet: 3, gatePlanks: 4, gateGet: 1, doorSwing: 7, knockWobble: .45, doorReach: 2.5, riseSec: 2.7, pathEvery: 1.5, wallHits: 17, bigBash: 1.5, siegeHits: 2, siegeHitEvery: 1.2, prowlR: 6, knockEvery: 3, knockN: 3, peekSec: 2.5, from: 21, to: 4.5, near: 16, far: 22, hardNear: 14, hardFar: 20, homeSafe: 7, respawnShield: 3, bigScale: 1.25, bigHp: 2.5, bigAtk: 1, cueRange: 18, moanMin: 4, moanMax: 7, moanRange: 16, dawnSec: 2.5, mobLeash: 1.8, hardOn: 1, skelHeight: 1.1, smokePuffs: 8, smokeLife: 1.3, smokeRise: 1.1, smokeColor: '#E6DDCB', clubLen: .8, offPer: 0, offMax: 0, offEvery: 0, offHp: 0, offAtk: 0, offAtkEvery: 0, offSpeed: 0, offBig: 0, offSight: 0, offMobSpeed: 1, offMobAtk: 1, offLoot: 1, easyPer: 1, easyMax: 3, easyEvery: 30, easyHp: 4, easyAtk: .5, easyAtkEvery: 2.5, easySpeed: 2, easyBig: 0, easySight: 1.5, easyMobSpeed: 1.1, easyMobAtk: 1, easyLoot: 1, normalPer: 2, normalMax: 5, normalEvery: 18, normalHp: 8, normalAtk: 1, normalAtkEvery: 1.5, normalSpeed: 2.6, normalBig: .1, normalSight: 2, normalMobSpeed: 1.25, normalMobAtk: 1, normalLoot: 1, hardPer: 4, hardMax: 10, hardEvery: 8, hardHp: 30, hardAtk: 2, hardAtkEvery: 1.1, hardSpeed: 3.4, hardBig: .25, hardSight: 2.4, hardMobSpeed: 1.4, hardMobAtk: 1.5, hardLoot: 1.5, boneChance: .85, boneMin: 1, boneMax: 2, coinChance: .4, coinMin: 1, coinMax: 2, bundleChance: .05, cardChance: .01, bigBoneMin: 3, bigBoneMax: 5, bigCoinMin: 4, bigCoinMax: 6, bigBundleChance: .3, bigCardChance: .05 },   /* night hunters (owner 2026-12-16, docs/superpowers/specs/2026-12-16-night-hunters-design.md): skeletons hunt from `from` to `to` o'clock; per mode (Settings: off / easy / normal / hard): Per = hunters per player, Max = in the whole room, Every = seconds between new ones per player, Hp, Atk (hearts), AtkEvery (s), Speed (cells/s; a child walks 3.6), Big = chance of a big one, Sight/MobSpeed/MobAtk = ordinary monsters at night (Sight 0 = calm), Loot = loot multiplier; spawn near-far cells from the player (Hard hardNear-hardFar), never within homeSafe cells of home; respawnShield s after a knock-out; big one bigScale x size, bigHp x HP, +bigAtk; edge chip shows within cueRange cells; moan every moanMin-moanMax s, heard within moanRange; dawn crumble dawnSec s; ordinary monsters chase up to roam x mobLeash; hardOn 1 shows Hard in Settings (needs doors); loot chances and counts (big one = big*) */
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
      hand: { punch: { durationSec: .3, impactSec: .12, sourceStartSec: 0, sourceContactSec: .192, sourceEndSec: .48 }, legacy: { contactPhase: .54, sourceStartSec: 0, sourceContactSec: 0, sourceEndSec: .7 }, pick: { durationSec: .3, impactSec: .17, sourceStartSec: 0, sourceContactSec: .167, sourceEndSec: 0 } },
      sickle: { reap: { durationSec: .5, impactSec: .26, sourceStartSec: 0, sourceContactSec: .24, sourceEndSec: 0 } },   /* crop harvest (2026-12-17): the hand pull (FC_Pick, hands rise at .167 s) and the sickle sweep (FC_Sickle, blade crosses the front at .240 s), measured on the Blender keys */
      air: { sourceContactSec: .28 } } },
  swordFx: { trailMs: 200, trailLead: 1.2, trailAfterMs: 50, trailMinStep: .03, trailSweepCos: .5, trailGain: 1.25, trailOpacity: .8, size: 1.4, stopMs: 32, sparks: 5, sparksCrit: 8, sliceVol: .9, mobCutVol: 1, critCutVol: 1.1, swingVol: .9, steelVol: .35, chopVol: .5 },   /* sword trail + hit (engine/fx/sword-fx.js, owner pick B 2026-12-09): how long the crescent trail lasts (ms), how far before contact it starts (x trailMs, so the wind-up is left out), how long after contact it keeps drawing (ms), smallest blade-tip move that adds to the trail (blocks; stops wobble zig-zags), how sideways the blade must sweep on screen to draw (cosine: 0 = only straight across, 1 = anything; stabs draw nothing), its strength, how see-through it is (0..1, lower = softer), size of the hit cut line/ring, freeze on a normal hit (ms; a crit uses crit.stopMs), spark streaks normal/crit. Sounds on contact (owner 2026-12-09 'ฟันโช๊ะๆ'): sliceVol the blade cut, steelVol the steel shimmer of metal swords, chopVol the wooden chop of wood/stone/bone swords. */
  blockedSfx: { clangVol: .9, thudVol: .8, blockVol: .5, sparks: 5, shake: .12, everyMs: 300 },   /* a dig that can't break what it hits (bedrock, paths, boat deck, locked ground; owner 2026-12-09): how loud the tool's clang is (metal tools), thudVol = the soft thud for hands, wood and stone tools (owner 2026-12-16), the block's own knock (metal tools only) under it, sparks, camera shake, and the shortest gap between two clangs (ms) */
  hitSfx: { bone: 1, soft: 1, squish: 1, shell: 1, leaf: 1, moss: 1, ice: 1, pitchVar: .07, critPitch: 1.12, critSting: 1, critThump: 1, bossPitch: .85 },   /* weapon-hit sounds by critter kind (engine/fx/fx.js HIT_BY_KIND): loudness of each (1 = normal), random pitch wobble (.07 = up to 7% either way), a critical plays its hit this much higher plus a sting and a thump (loudness), the boss's bone hit is this much lower */
  lava: { flow: .7, fallSpeed: 1.4, glow: 1.1, crust: .85, sink: .15, slope: .06 },   /* the liquid lava on the volcano (engine/world/lava.js, owner 2026-12-09, the Minecraft way): how fast it runs down the stream (blocks a second), how fast it pours down the steps, how much each cell leans toward the next drop (slope, blocks), how bright it glows, how much dark crust floats on it (0 = none), how far below the edge of its channel the surface sits */
  water: { clear: .42, deep: .96, fade: 1.1, angle: .3, tint: .6, shallowColor: '#7fe3e8', seaShore: .6, seaSlope: .3, inland: 1.8 },   /* clear water (engine/fx/clear-water.js, owner 2026-12-16): clear = how solid knee-deep water looks from straight above (0 = glass, 1 = solid; legs show below ~.45); deep = how solid the deepest water gets; fade = how fast it clouds over the deeper you look; angle = how much a slanted look makes it cloudier (0 = not at all); tint = how much the shallows turn the light shallow colour; shallowColor = that colour; seaShore = sea depth at the shore (blocks); seaSlope = how much deeper the sea gets per block out from the shore; inland = how deep the deep creek and pond look (the knee-deep upper creek uses its real depth, .6) */
  wade: { speed: .75, swing: 1.15, tire: 1.3, splashVol: .9, stepVol: .7, plopVol: .6, plopRange: 10, fallsVol: .8, fallsRange: 10 },   /* in the water (owner 2026-12-16): walk speed x speed, a swing takes x swing as long, stamina costs x tire; loudness of the splash (jumping in), a step in the water, a critter landing in it (heard up to plopRange cells) and the falls (heard up to fallsRange cells) */
  /* (batteries live in mine: above: one small battery, battery_small = 1 iron + 1 copper, shared by Zoomy Fox's kart lamps and the mine lift) */
  sites: { show: false },   /* the roped building sites for islanders not here yet (mole, pangolin, frog): fence, cones, planks and a '?' board. Hidden until an islander's quest is built (owner 2026-12-16: 'อะไรที่ยังไม่ได้สร้างอะไรก็ไม่ต้องใส่ รก') */
  creekFall: { style: 'a', speed: 1.4, opacity: .85, foam: .8 },   /* style (owner pick 2026-12-18): 'a' soft clay cascade (engine/fx/creek-falls.js), 'old' the flat sheets; */   /* the little falls where the creek steps down (home-island.js buildFalls, owner 2026-12-09): how fast the streaks run down (texture lengths per second), how see-through the falling sheet is, how strong the foam where it lands */
  audio: { musicVol: .45, sfxVol: 1, sfxBoost: .55, musicTop: .38 },   /* starting volume 0-1 of the music and of sound effects (with the sounds of the place) before a player moves the sliders in Settings; music sits under the effects (owner 2026-12-05); sfxBoost / musicTop = how loud effects and music are at a full slider (owner 2026-12-09: effects louder, music a little softer; were .35 and .5). A limiter keeps loud effects from crackling */
  rain: { chance: .35, firstDay: 2, drops: 1300, splashes: 90, speed: 1, slant: .18, sky: .6, sun: .55, fog: .3, sound: .5, fade: 4 },   /* rainy days (engine/world/weather.js + rain.js, owner 2026-12-17): a day rolls rain at this chance but never right after a rainy day (so about 1 day in 4-5); no rain before firstDay; rain waters every crop all day. drops = raindrops round the player, splashes = little rings on the ground, speed = how fast they fall, slant = wind lean, sky/sun/fog = how grey and dim it gets (0-1), sound = rain hiss loudness (0-1), fade = seconds to start/stop */
  ambience: { volume: .6, seaRange: 7, forestRange: 6 },   /* sounds of the place (engine/fx/ambience.js): loudness 0-1 (0 = off), how many cells away you still hear the sea, and the trees */
  readout: { tagShowDist: 5, tagHideDist: 6.5, tagMax: 2, tagFadeMs: 180, barHideSec: 5, barFadeMs: 250, vitalsShowBelow: 1, vitalsHideSec: 4, vitalsFadeMs: 300, lowHpPulseBelow: .2, lowHpPulseMs: 1600, dummyGlowMs: 300, headGapPx: 8, hudGapPx: 6, tagGapPx: 4, shiftPx: 16, liftPx: 20, candidateHz: 10 },   /* combat readouts (engine/ui/readouts.js, owner pick 2026-12-16: name as small outlined text, HP as one strip like stamina): a critter's name shows within tagShowDist cells and goes beyond tagHideDist, at most tagMax at once, fading in/out in tagFadeMs; its HP strip shows on a hit (either way) and hides barHideSec after the last one, fading in barFadeMs. The player's hearts + stamina rows show when either drops below vitalsShowBelow (1 = any loss) and fade after vitalsHideSec quiet seconds over vitalsFadeMs; at or below lowHpPulseBelow of max HP they stay and the hearts glow softly every lowHpPulseMs. Straw Pal flashes dummyGlowMs on a practice hit. Screen spacing in px: headGapPx above the head, hudGapPx around buttons, tagGapPx between two names, shiftPx sideways / liftPx up to dodge a button, candidateHz checks per second */
  mobSfx: { move: .6, attack: .8, ouch: .8, die: .9, moan: .7, crumble: .9, range: 10, moveGapMs: 180 },   /* critter voices (engine/fx/mob-voices.js, owner 2026-12-16: real recordings made cute, audio/sfx/mob): loudness 0-1 of the hop, the bite at you, the 'ouch' when hit and the death; heard up to range cells away (quieter further off); moveGapMs = at least this long between two hop sounds so a crowd does not chatter */
  joy: { idleOpacity: .4, fadeMs: 180 },   /* walk stick (owner 2026-12-10): see-through while untouched, full colour while the thumb is on it */
  btnSize: { small: .85, medium: 1, large: 1.15, xlarge: 1.3, joyStart: 1, actStart: 1, min: .7, max: 1.4 },   /* touch-button size (owner pick A 2026-12-16, 'ปุ่มที่จิ้ม ... ขยาย-ลด ได้ เผื่อนิ้วคนเล่น'): the four steps a player picks in Settings for the walk stick and the action buttons (1 = today's size), the size a new player starts with, and the smallest/largest any size may be. On a small screen the game steps a size down by itself (not below min) if the buttons would touch the hotbar, the corner map or the edge; on an 844x390 phone the action buttons' XL comes out about 1.2 because the corner map is right above them */
  minimap: { radius: 14, phoneSize: 112, deskSize: 176, fps: 10, repaintSec: 4, critters: 1 },   // corner map (engine/ui/minimap.js): cells shown each side, width in px, redraws a second, safety repaint, critters 1 show / 0 hide
  robotFeedback: { tickA: 600, tickB: 500, tickC: 420, effectsVolume: .55, voiceVolume: .095, ambientVolume: .024, zoom: .12, facePopMs: 1800, mechVolume: .8, talkVolume: .95 },
  robots: { headIron: 2, bodyIron: 3, legsCopper: 2, spotRange: 2.2, reachUp: .8, ledgeUp: 3, fitRange: 3, blinkSec: 1.4, rabbitSize: 1.7, turtleSize: 1.5, partScale: 1.8, carryScale: 1.2, finishCoins: 30, closeDelay: 1.5 },   /* Robobit + TurBot unlock quest (spec 2026-12-02 §4, owner 2026-12-10: no order between islanders): metal for Robobit's head/body/legs (iron, iron, copper: owner 2026-12-17; both robots then wake on a battery made at the bench, TUNING.mine.battery.small), cells to pick up a TurBot part / to fit at a robot, eye blink period (s), island heights, how much bigger a lying / carried TurBot part shows than on TurBot (so kids can see it) */
  robotYard: { gearRpm: 12, seamSpeed: 3, buttonBeat: .7, pressCycle: 1.6, hearRange: 14, humVolume: .09, beepVolume: .04, tickGap: .45, tickVolume: .13, whirrGap: 5, whirrVolume: .09, hissGap: 9, hissVolume: .05, pressVolume: .26 },   /* the robots' tinker yard (owner 2026-12-10, design/npc-coder/scene): big gear turns per minute, running light speed on the floor seams (cells/s), seconds per button in the up-right-up program, press cycle (s), cells you hear the yard from, volumes of server hum / computer beeps / gear ticks (and seconds between ticks) / press thunk */
  robotArt: {
    boardWidth: .51, frameClearance: 1.55, frameHeight: .59, bevel: .10,
    grassColor: '#91c94d', soilColor: '#80512e', soilBand: .075, grassRoughness: .46,
    clayRoughness: .59, speckle: .20, tileVariation: 1, contactOpacity: .38,
    keyLight: 2.45, clayFillLight: 1.30, rimLight: .65, shadowRadius: 3.5,
    matTop: '#1e4c86', matBottom: '#173e70', matGrid: '#78cbd7', matGridSize: .24, gapGlow: .75, gapInset: .14
  },
  quest: { robotStepMs: 500, robotMaxBeats: 200, robotMinCellPx: 40, robotCountdownBeats: 3,
    robotCameraPitch: .98, robotCameraAzimuth: .035, robotOrbitYaw: .7, robotPitchMin: .62, robotPitchMax: 1.3, robotOrbitSpeed: .007, robotCameraDistance: 12, robotBoardPadding: .65, robotBoardDepth: .24,
    robotModelScale: .76, robotWallHeight: .69, robotBlockHeight: .87, robotMarkerSize: .34,
    robotTileGap: .04, robotPropSize: .58, robotGuessOpacity: .72, levels: 4, stars: 3, hintRungs: 3, sinkDelay: .6, codeStepMs: 450, codeMaxSteps: 200, digLayers: 5, peekMs: 3000,
    codeMaxLoop: 9, codeFreeA: 4, codeFreeB: 5, codeFreeC: 6, blueprintFree: 6, digMaxPerEra: 2, digFree: 3, escapeFree: 3, escapeHit: .55 },   // quest mini-game rooms
  dungeonWaves: { largeParty: 3, smallJellies: 1, largeJellies: 2, smallSpikies: 1, largeSpikies: 2, firstReds: 1, smallReds: 1, largeReds: 2, mixedJellies: 1, waveRestSec: 3, cueGapSec: .7, redHp: 4, redWarnSec: 1.4, redChargeCells: 3, redHeartDamage: 2, redRestSec: 2, redChargeSpeed: 10, jellyWarnSec: .9, jellyLeapCells: 2, jellyLeapLift: 3.2, spikyWarnSec: 1.2, spikyRushCells: 1.5, lightStepSec: .13, waveRushSpeedFactor: 3, waveRushDamage: 1, waveHitHeight: 1 },
  dungeon: { ringSec: 10, goFirstSec: 20, repeatCoins: 15, chestCoins: 5, critters: 3, firstWinBones: 3, firstWinApples: 3, firstWinCoins: 20, repeatBonesMin: 1, repeatBonesMax: 2 },   // dungeon entry, rewards and critter count
  bossFx: { introSec: 3, runeRadius: 3.2, reactSec: .55, touchRange: .65, minionSpeed: 1.8, runeWidth: .4, boneGlow: .2, arenaFill: .45, teleOpacityMin: .45, teleOpacityMax: .6, telePulseRate: 22, teleEdgeWidth: .075, cameraRadius: 6.6, cameraHeight: 4.45, cameraSide: .52, cameraPush: 1.25, cameraAim: .23, cameraFollow: 8, cameraFov: 56, cameraLift: .52 },
  fishing: { aimReach: 6, aimFanDeg: 65, aimTapSec: .24, aimSweepSec: 1.35, aimEndSec: .32, aimFar: .67, tapWidth: .46, tapLoss: .055, tapRod: .025, tapCap: .56, tapSpeed: .44, tapAccel: .05, tapFirstSpeed: .36, tapTwoAt: 4, tapPreview: .35, tapTimeout: 5.8, repeatWeight: .25, sizeNearS: .55, sizeNearM: .35, sizeNearL: .1, sizeFarS: .2, sizeFarM: .45, sizeFarL: .35, castArc: .9, castTravel: .38, waitMin: 3, waitMax: 8, nibblesMax: 3, windowBase: .6, windowPerPower: .25, windowPerDiff: .2, windowMin: .35, windowEasyMin: .6, rodBites: 60, nightFrom: 19, nightTo: 5, baitChanceNone: .1, baitChanceWorm: .3, baitChanceShrimp: .55, baitChanceGlow: .8, baitPriceWorm: 1, baitPriceShrimp: 3, baitPriceGlow: 6, sellMackerel: 1, sellAnchovy: 1, sellSardine: 4, sellRasbora: 1, sellGourami: 4, sellGoldfish: 1, sellCarp: 4, sellArcherfish: 2, sellBarramundi: 4, sellPuffer: 6, sellSquid: 10, sellBarb: 1, sellPerch: 4, sellCatfish: 6, sellTilapia: 2, sellSnakehead: 4, sellEel: 6, sellMullet: 2, sellMudskipper: 4, sellMudcrab: 10, cheerRange: 12, castRange: 2.5, catMoveHour2: 13, catWalkSpeed: 1.6, shadowSizeSmall: .55, shadowSizeMedium: .8, shadowSizeLarge: 1, shadowIdleMin: 1, shadowIdleMax: 3, shadowIdleSpeed: .28, shadowApproachDistance: .9, shadowApproachTime: .9, shadowFadeIn: .2, shadowWiggleHz: 1.6, shadowWiggleDegrees: 8, shadowNibbleTime: .22, shadowNibbleDistance: .08, shadowBiteDimTime: .12, shadowEscapeSpeed: 2.8, shadowEscapeTime: .4, shadowEscapeFade: .2, shadowCatchFade: .24, shadowBankClearance: .12, shadowDayColor: '#21495C', shadowNightColor: '#173B4C', shadowDayIdleAlpha: .22, shadowDayActiveAlpha: .34, shadowNightIdleAlpha: .26, shadowNightActiveAlpha: .42, shadowEdgeSoftness: .08, junkChanceNone: .25, junkChanceWorm: .07, junkChanceShrimp: .04, junkChanceGlow: .02, junkFirstFishBites: 3, junkMinFishBitesBetween: 5, junkMinFishBitesBetweenNone: 1, junkWindowMin: .85, junkSellPrice: 1, meowVolume: .55, meowRange: 4, meowCooldown: 12, meowTalkVolume: .35, catOffPath: 6, catHop: .45, reelSound: 'A', reelVolume: .35, reelClickRate: 22, reelSpeedCatch: .85, reelSpeedEmpty: 1.3, reelSecCatch: .6, biteSound: 'C', biteVolume: .55 },   // fishing (owner 2026-12-09): cast arc height and travel seconds, seconds to wait for a bite and false nibbles before it, tap window = base + perPower x rod power - perDiff x difficulty (never below min; the easy any-time fish never below windowEasyMin), real bites one rod lasts (x tool tier uses), night hours (from-to), chance the harder animal bites per bait, bait prices in coins, coins each animal sells for, how far friends cheer a catch, how far a cast reaches in cells, the Fishy Cat's afternoon move hour (he also moves at dawn, the end of night nightTo, 05:00 by default, when the island day turns; an hour at night means no afternoon move) and his walking speed between stops in cells a second; fish shadows (design/fishing/shadows/motion.md, owner 2026-12-10: ONE fish shape in 3 sizes for every catch, no night rim): S/M/L length in cells, idle shadows per stop, idle swim speed, the approach to the bobber (distance, seconds, fade-in), tail wiggle, nibble nudge, bite dim, escape on a miss, fade on a catch, room kept from the bank, day/night colour and opacity, soft edge; odd finds (design/fishing/junk/junk.md, Option 1 'joke catch'): the chance a real bite is an odd find per bait (0.10 = 10%), the first real bites that are always animals, animal bites needed between two odd finds (with bait; without bait junkMinFishBitesBetweenNone, owner 2026-12-10: no bait = 25%, never two in a row), the shortest tap window for an odd find (s), coins one odd find sells for; Fishy Cat's meows (fix7, code-made in fx.js Sound.meow): loudness when a player walks up to him, how near in cells, seconds before he meows again at the same player, loudness of the soft meows with his talk lines; his walk (owner 2026-12-16): catOffPath = how much he dislikes leaving the brick paths (1 = no preference), catHop = how high he hops a one-block step (cells); fishing sounds (owner 2026-12-16, code-made in fx/voices.js, listen on sounds.html): which reel option (A metal ratchet, B wooden clicker, C fast spin) and its loudness, reel clicks a second at speed 1, reel speed with a fish on (heavier = slower; S fish x1.15, L x.85) and with an empty line, seconds the reel clicks on a catch; which bite cue (A plop + ding, B bloops + bell jingle, C plop + whistle) and its loudness
  npcVoice: { beaver: 'A', sing: 'A', otter: 'A', buffy: 'C', robobit: 'A', turbot: 'A', volume: .3, everyLetters: 4, maxPerLine: 8, recordedMax: 1 },   // islander voice blips as talk lines appear (owner 2026-12-16, fx/voices.js, listen on sounds.html): option per islander (beaver A hum / B bwom, sing = Zoomy Fox A chirp / B yip, otter A bossy blub / B bubbles, buffy A grunt / B hmph / C grunt + anvil tink), loudness, one blip every N letters, most blips per line, blips on a line that also has a recorded voice clip
  warpCube: { glowRadiusBlocks: 6, interactRadiusBlocks: 2.5, spinDegPerSec: 18, bobHeight: .08, bobPeriodSec: 3.8, lightMax: 1.7, startAtCube: 1, blurPx: 3, humVol: .11 },   /* save/warp cube (owner 2026-12-10): it starts to glow within glowRadiusBlocks and is fully bright and touchable within interactRadiusBlocks; turning speed (degrees per second, faster when near); float height and period; its light at full glow; startAtCube 1 = new players start and wake beside the cube (0 = the old pier start); blur behind its board (px); hum loudness at full glow */
  leaves: { drop: .6 },   /* chance a broken leaf block gives a leaf (when no apple fell); 3 leaves twist into 2 rope */
  boat: { planks: 12, rope: 3, buildRetrySec: 1, speed: 5, offshore: 28, sail: 14, ring: 1.6, giveUp: 14 },   /* family boat (owner 2026-12-05): recipe, sailing speed in cells per second, how far out the skull island sits on the horizon, how many cells the boat sails before the skull island loads (less than offshore, so it never sails into the far silhouette), radius of the boarding ring on the deck, seconds before a trip that never started brings the boat back to the jetty */
  harbour: { captainDx: -4, captainDz: 2, captainSize: 1.6, captainYaw: -.64,   /* faces south-west, down the brick path kids walk up (x70) */
    nudgeMs: 5000, pulseSec: 1.2, pulseGain: .18,
    crateH: .5, crateW: .9, slat: .07, lampStem: .14, lampScale: 1.45,
    lampLift: .15, lampRange: 3.9, lampRibSides: 3, tentW: 2.2, tentD: 1.8, tentH: 1.6, stripes: 5,
    tieX: .54, tieY: .32, poleR: .055, knobR: .1, chestW: .87, chestH: .38,
    lidR: .27, band: .085, barrelH: .8, cargoH: 1.05, boardsH: .42, coilH: .32,
    wreck: [['kk-box', -1, -1, .7, .3], ['kk-pallet', 1, -1, .22, .6], ['kk-log', 2, -2, .36, 1.2], ['kk-plank', 3, -1, .12, -.5], ['kk-box', -2, -2, .55, -.4]],   /* KayKit storm junk north of the frame: [model, dx, dz, height, turn] */
    tripodH: .92,
    tripodR: .39, tubeL: 1.05, tubeR: .115, pitch: .18, lineH: 2.2,
    lineSag: .22, lineR: .02, flags: 7, flagW: .59, flagH: .48, facets: 6,
    ringSides: 8, legs: 3,
    /* Pocket Tug: steering, cabin light, hull and fittings, smoke and motion */
    slowPx: 64, boostPx: 84, hornPx: 52, buttonGap: 12, boostMul: 1.8, boostSec: .4, slowMul: .4,
    tugLabelPx: 12, tugStrokePx: 3, tugIconPct: 60, tugPressPct: 80, tugCuePx: 16, tugArrowPx: 32, gateDistance: 28,
    hornHz: 220, hornEndHz: 196, hornSec: .36, hornVol: .32,
    boatSpeed: 5, boatTurn: 3, boatAccel: 8, boatDead: .12, camBack: 10, hullRadius: 1.6,
    bumpBounce: .65, bumpSquash: .14, bumpSec: .25, bumpStars: 6, bumpSpray: 10, berthRows: 2,
    gateHalfWidth: 6.5, gateRadius: .9, gateNightGlow: 1, gateRough: .5, gateBump: .006,
    gateStoneRough: .55, towerOffset: 1.2, buoyCount: 6, buoyStart: 4.5, buoySpacing: 2.6,
    buoyOffset: 3.6, buoyFlare: .7, buoyLightStep: 3, buoyLight: 4, buoyRange: 7,
    buoyDecay: 2, buoyLightY: .8, buoyDay: 1.1, buoyNight: 3, buoyBob: .08,
    buoyBobRate: 1.4, buoyRoll: .06, buoyRollRate: 1.1, towerDay: .15, towerNight: 1.8,
    lensDay: 1.2, lensNight: 3.2, bulbDay: 1.5, bulbNight: 4, towerLight: 18,
    towerRange: 20, towerDecay: 1.5, beamY: 5.6, beamEndY: 6.4, beamEndX: 1,
    beamCross: .45, beamDay: .26, beamNight: .38, beamPulse: .06, beamRate: 1.6,
    beamPhase: 1.7, poolSides: 40, poolY: .14, poolOrder: 2, poolRate: .15,
    gateTex: 256, gateAniso: 4, brickRows: 4, brickCols: 8, brickJoint: 2,
    brickRound: 6, brickRepeat: 3, brickShade: .1, brickTint: .06, brickInset: 7,
    brickTrim: 16, brickLine: 3, stoneCols: 4, stoneGap: 3, stoneRound: 10,
    stoneTint: .03, rockDots: 260, rockDotR: 3, rockDotSpread: 11, rockRepeat: 2,
    mossDots: 30, mossY: .8, mossBand: 40, mossR: 6, mossSpread: 7,
    poolCore: 10, poolStop: .6, poolLine: 3, poolCount: 70, poolAngle: 2.39,
    poolSpread: 100, poolRipple: 6, poolVariation: 8, poolHeight: 2, beamTex: 8,
    brickRowSeed: 7, brickColSeed: 13, brickSeed: 20, brickTones: 5, stoneXSeed: 5,
    stoneYSeed: 3, stoneTones: 4, rockHighlight: 3, rockXSeed: 97, rockYSeed: 53,
    rockSizeSeed: 37, mossXSeed: 71, mossYSeed: 13, poolSeed: 37, brickAlpha: .2,
    rockDarkAlpha: .16, rockLightAlpha: .18, mossAlpha: .4, poolAlpha: .75, poolEdgeAlpha: .28,
    poolLineAlpha: .7,
    beamStop: .45, rockR: 1.9, rockAX: .8, rockAY: .05, rockAZ: .7,
    rockAR: 1.2, rockBX: .9, rockBY: .1, rockBZ: .5, rockBR: 1.15,
    rockCX: .3, rockCY: .1, rockCZ: .9, rockCR: 1.0, rockDetail: 2,
    rockScaleX: 1.15, rockScaleY: .45, plinthTop: 1.35, plinthBase: 1.5, plinthH: .5,
    plinthSides: 32, plinthY: .75, stepTop: 1.08, stepBase: 1.12, stepH: .16,
    towerSides: 28, stepY: 1.08, towerDrums: 4, drumR: .95, drumTaper: .09,
    drumY: 1.61, drumH: .9, drumLip: .005, drumTube: .035, gateTubeSides: 6,
    archR: .2, archH: .4, archD: .06, archBevel: .02, gateBevelSteps: 2,
    archY: 1.16, archZ: .9, knobGateR: .03, gateBallSides: 8, knobGateX: .1,
    knobGateY: 1.42, knobGateZ: .99, winLowY: 2.5, winLowR: .87, winLowA: .35,
    winMidY: 3.4, winMidR: .79, winMidA: .45, winHighY: 4.3, winHighR: .7,
    winHighA: .2, gateWinR: .13, gateWinSides: 18, gateWinOut: .01, gateRimR: .14,
    gateRimTube: .03, gateRimOut: .015, neckTop: .84, neckBase: .59, neckH: .32,
    neckY: 4.91, corbels: 12, corbelW: .1, corbelH: .3, corbelD: .14,
    corbelR: .03, corbelOut: .72, corbelY: 4.9, galleryTop: .9, galleryBase: .86,
    galleryH: .14, galleryY: 5.14, galleryR: .82, galleryTube: .04, gallerySides: 8,
    galleryRailY: 5.46, galleryPosts: 12, galleryPostR: .025, galleryPostH: .32, galleryPostY: 5.3,
    lensR: .55, lensH: .75, lensSides: 24, lensRough: .25, lensY: 5.59,
    bulbR: .22, bulbH: .5, bulbSides: 12, lensPosts: 6, lensPostR: .045,
    lensPostH: .8, lensPostOut: .56, towerCapR: .7, towerCapRows: 10, towerCapRough: .4,
    towerCapY: 5.97, towerCapScale: .8, finialR: .15, finialY: 6.55, beamR: .75,
    beamSides: 20, buoyTop: .42, buoyBase: .5, buoyH: .5, buoySides: 16,
    buoyY: .1, buoyBandR: .44, buoyBandH: .16, buoyBandY: .42, buoyLensR: .2,
    buoyLensH: .34, buoyLensSides: 12, buoyLensY: .67, buoyPosts: 4, buoyYaw: .4,
    buoyPostR: .025, buoyPostH: .36, buoyCapR: .28, buoyCapH: .2, buoyCapY: .94,
    buoyRingR: .1, buoyRingTube: .03, buoyRingY: 1.1,
    wipeSec: 1.5, crestPx: 48, foamPx: 6, wipeLayer: 100,
    berthGlow: 1, berthRim: .16, berthBottomPct: 22, skullLaunchDx: .5, arrivalOffset: 7, gateClearMargin: .5, towerWash: .55, winkEndSec: 1.4,
    seaLimit: 82, dockReach: 3, cabinGlow: 1.2,
    tugRough: .38, tugBump: .004, tugCorners: 3, tugSphereRatio: .75, tugLength: 3.1, tugBeam: .95,
    tugCurve: 2.6, tugRailY: .74, tugRise: .3, tugBow: .1, tugDraft: .5, keelRise: .82,
    keelCurve: 2.4, hullRows: 14, keelRows: 9, keelRound: .6, hullInset: .03, hullSteps: 32,
    flareH: 1.3, flareGain: .26, flareCurve: .8, railSteps: 48, railSides: 10, portR: .16,
    portTube: .06, portSides: 8, portSteps: 22, glassR: .165, glassSteps: 28, glassInset: .01,
    glintR: .05, glintSteps: 14, glintGlow: .5, glintOffset: .055, glintInset: .004, smokeCount: 12,
    smokeR: .13, smokeDetail: 1, smokeAlpha: .95, smokeGlow: .5, smokeRough: .6, smokeBase: .3,
    boostSmokeRate: 1.1, smokeTrail: .7, smokeStretch: 2.6, smokeLift: .05, smokeRise: 1.4, smokeDrop: .5,
    smokeWave: 3, smokeSway: .05, smokeSpread: .12, smokeScale: .6, smokeGrowth: 1.3, smokeBoostSize: .5,
    smokeFade: 5, smokeCut: .02, railOut: .01, railR: .12, fenderDrop: .24, fenderOut: .06,
    fenderR: .11, anchorU: .76, anchorY: .26, anchorOut: .02, anchorYaw: .45, anchorR: .026,
    anchorH: .26, anchorSides: 8, stockR: .02, stockW: .15, stockY: .08, armR: .1,
    armSteps: 16, armDrop: .06, eyeR: .035, eyeTube: .016, eyeSteps: 12, eyeY: .16,
    rudderW: .24, rudderH: .32, rudderD: .05, rudderR: .02, rudderU: .03, rudderKeel: .06,
    rudderLift: .2, deckY: .5, deckSteps: 40, deckEnd: .04, deckInset: .04, deckD: .06,
    deckShrink: .03, seamCount: 5, seamGap: .3, seamL: 2.6, seamH: .012, seamW: .02,
    cabinX: .22, cabinL: 1.5, cabinW: 1.0, cabinH: 1.18, cabinR: .2, cabinSteps: 6,
    portOut: .01, portFront: .34, portBack: .02, portY: .74, doorW: .3, doorH: .66,
    doorD: .05, doorR: .08, doorBack: .42, doorY: .55, doorInset: .005, doorKnobR: .028,
    doorKnobBack: .33, doorKnobOut: .03, doorKnobSteps: 10, roofL: .3, roofH: .22, roofW: .28,
    roofR: .11, roofLift: .05, domeR: .5, domeLift: .12, domeSteps: 20, domeExtra: .12,
    domeScale: .26, stackBack: .2, stackLift: .2, stackR: .23, stackH: .2, stackSides: 28,
    stackTopR: .24, stripeR: .25, stripeH: .14, bandR: .255, bandH: .17, capR: .26,
    lipR: .23, lipTube: .045, lipSteps: 10, flueR: .19, flueH: .02, flueLift: .005,
    flueSteps: 20, puffLift: .03, bobRate: 1.5, bobY: .03, rollRate: 1.1, rollPhase: 1,
    rollAngle: .02, pitchRate: .9, pitchAngle: .015, speedPitch: .03, boostPitch: .05,
    camp: {   /* cell offsets from the frame; the dais shares the captain's own offsets */
      westLampDx: -6, westLampDz: 2, eastLampDx: -2, eastLampDz: 2, tentDx: -3, tentDz: 7,
      chestDx: -5, chestDz: 5, cargoDx: -1, cargoDz: 8, barrelDx: -1, barrelDz: 6,
      scopeDx: -1, scopeDz: 4, coilDx: -1, coilDz: 2, boardsDx: -1, boardsDz: 3,
      westPoleDx: 0, westPoleDz: 4, eastPoleDx: 0, eastPoleDz: 9,
    }
  },
  dungeonRoom: { fillLight: 1.25, brazierLight: 24, reach: 1.35, loadingFogNear: 12, loadingFogFar: 30 },   // dungeon ambient light, brazier light and interaction radius
  dungeonExplore: { reach: 1.35, hintAfterTries: 2, assistAfterTries: 3 },
  dungeonKeySpot: { plateReach: .43, plateFootHeight: .24, plateDrop: .06, pressSec: .3, splitSec: .5, riseSec: .8, glideSec: 1.4,
    leverSwingSec: .25, platePulseSec: 1.6, plateGlowOpacity: .72,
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
TUNING.bossPunch = {
  comboStep: .055,
  pitchJitter: .025,   /* owner 2026-12-18: one tone sounded dull and samey; 5 different punch takes, a bit more pitch wobble (kept under half the combo step so combos still rise) */
  clackVol: 1.8,
  crackSec: .045,
  crackHz: 3600,
  crackVol: 1.25,
  punchHz: 90,
  punchEndHz: 60,
  punchSec: .11,
  punchVol: .95,
  heavyVol: 1.45,
  tingVol: .85,
  rattleCount: 4,
  rattleRate: .85,
  rattleRise: .85,
  rattleVol: .68,
  windRate: .72,
  windVol: .95,
  swirlVol: 1.55,
  swooshVol: .9,
  returnRate: 1.28,
  swirlDelay: .18,
  stompRate: .72,
  stompVol: 1.6,
  boomHz: 115,
  boomEndHz: 38,
  boomSec: .5,
  boomVol: 1.35,
  rumbleSec: .65,
  rumbleHz: 155,
  rumbleVol: 2,
  throwVol: 1.55,
  whistleHz: 780,
  whistleEndHz: 1610,
  whistleSec: .33,
  whistleVol: .35,
  hurtTakeVol: 1.35,
  thudHz: 155,
  thudEndHz: 48,
  thudSec: .21,
  thudVol: 1.05,
  lastVol: 1.65,
  hitVol: .8,      /* owner 2026-12-17: arcade 'โช๊ะ' takes (audio/sfx/boss-hit-*), no wooden bone clack */
  critVol: 2,
  windTakeVol: 1.5,
  stompTakeVol: 2,
  playerHurtVol: 1.8,
  hurtFlashMs: 250,
  hurtKick: .32,
  lastKick: .52,
  duckGain: .5,
  duckSec: .015,
  rimPower: 2.4,
  rimRange: 3,
  rimHeight: 1.65,
  rimBehind: 1,
};
TUNING.combatFx = {
  chainMs: 900,
  badgeCap: 3,
  halfHp: .5,
  lowHp: .2,
  jokeMs: 2500,
  jokeGapMs: 5000,
  hitJokeGapMs: 7000,
  clearancePx: 8,
  mergeMs: 120,
  maxNumbers: 2,
  stopMs: 32,
  heavyStopMs: 50,
  creamFlashMs: 80,
  recoilNormal: .08,
  recoilHeavy: .16,
  leanNormal: 5,
  leanHeavy: 10,
  recoilOutMs: 60,
  reboundDeg: 2,
  settleNormalMs: 260,
  settleHeavyMs: 380,
  punchScale: 1.35,
  punchMs: 105,
  riseVh: 9,
  numberMs: 620,
  critMs: 780,
  fadeMs: 160,
  chipCount: 4,
  heavyChipCount: 8,
  chipFanVh: 7,
  heavyFanVh: 11,
  chipMs: 380,
  dustCount: 3,
  heavyDustCount: 5,
  dustScale: 1.6,
  dustMs: 300,
  sparkMs: 100,
  burstVh: 19,
  critBurstVh: 27,
  burstMs: 180,
  localShakePx: 3,
  localShakeMs: 80,
  trailHoldMs: 160,
  trailCatchMs: 420,
  shellStartPx: 4,
  shellReturnPx: 2,
  shellTurnMs: 45,
  shellEndMs: 110,
  eyeMs: 120,
  smokeCount: 6,
  smokeMs: 900,
  smokeRiseVh: 12,
  lowSmokeAlpha: .25,
  roarMs: 650,
  pushFraction: .06,
  pushInMs: 180,
  pushHoldMs: 120,
  pushOutMs: 360,
  shoulderDeg: 3,
  breathMs: 720,
  jointDeg: 8,
  jointMs: 240,
  breathCount: 3,
  exhaleMs: 420,
  bossPreview: 1,
  spinBoundaryMs: 1600,
  crackExpandMs: 140,
  crackMs: 480,
  stompDustCount: 10,
  windTurnMs: 360,
  boneSamples: 6,
  boneSampleMs: 20,
  boneTrailMs: 120,
};

Object.assign(TUNING.dungeonLoot, { emptyChance: .15, emptyCap: .2, coinChance: .45, ropeChance: .03, gelShare: .4 });
TUNING.dungeonFx.keyHudSize = 36;
Object.assign(TUNING.dungeonFx, { fireLight: 9, fireLightRange: 4.5 });
TUNING.dungeonRoom.brazierLight = 9;
TUNING.dungeonFx.floorWarn = 0;   // red floor warnings (monster rush strips, boss bone lane, red arena runes): 0 = hidden until the GPT art pass lands (owner 2026-12-09)
TUNING.dungeonLight = { ambientScale: .42, hemiScale: .5, hemiSky: '#A7C0C5', hemiGround: '#574436', torchColor: '#FFB66B', torchIntensity: 12, torchDistance: 4.5, brazierIntensity: 6, heroFill: .8, heroFillToCamera: 1.2, heroFillDistance: 3, stoneTint: 1, stoneUpper: '#777069', stoneBody: '#625B53', stoneJoint: '#4A443E', floorJoint: '#4E5254', torchDecay: 2, torchFlicker: .05, fogColor: '#292E2D', goldColor: '#FFC94D', goldGlow: .22, runeColor: '#FFD47A', runeGlow: .55 };
TUNING.dungeonUi = { signWidth: 360, signHeight: 56, chipWidth: 220, chipHeight: 52, chipTop: 116, hpWidth: 328, hpHeight: 12, hpTrailMs: 450, toastWidth: 312, toastHeight: 56, toastCenter: 396, toastMs: 2300, keyToastMs: 2000, keyWidth: 96, keyHeight: 48, keyGap: 8, introWidth: 432, introHeight: 112, spotWidth: 560, spotHeight: 240, spotArt: 144, codeWidth: 864, codeHeight: 368, rewardWidth: 568, rewardHeight: 344, rewardStage: 152, edgeInset: 16, emblem: 32, emblemGap: 12, chipEmblem: 28, keyEmblem: 28, introEmblem: 64, hpName: 22, introSubtitle: 18, socketSize: 22, socketBorder: 2, modalPadding: 20, spotHeader: 48, codeHeader: 56, codeInput: 64, actionHeight: 48, rewardHeader: 52 };
Object.assign(TUNING.dungeonUi, {
  questGap: 12, questSmallGap: 8, questPadding: 10, questSmallPadding: 7, questSmallInset: 9,
  questFooterGap: 9, questSmallFooterGap: 6, questSocketGap: 4, questSmallSocketGap: 3,
  chestAnchor: .5, doorAnchor: 1.5,
  questNewMs: 2200, questDoneMs: 1800, questRiseMs: 160, questRise: 8, cluePopMs: 240, clueScale: 1.12,
  bubbleGap: 12, questTap: 56, questFont: 25, questSmallFont: 20, questMedal: 60, questSmallMedal: 46,
  questHand: 50, questSmallHand: 40, questLabel: 16, questSmallLabel: 14, questCount: 21, questSmallCount: 19,
  questSocket: 27, questSmallSocket: 23, questSocketHeight: 29, questSmallSocketHeight: 26
});
TUNING.bossAura = { on: 1, auraSmokeCountMin: 18, auraSmokeCountMax: 24, auraEmberCountMin: 6, auraEmberCountMax: 8, auraSmokeStartMin: .10, auraSmokeStartMax: .16, auraSmokeEndMin: .22, auraSmokeEndMax: .32, auraSmokeColor: '#4A3830', auraSmokeAlphaMin: .12, auraSmokeAlphaMax: .28, auraSmokeRiseMin: .070, auraSmokeRiseMax: .105, auraRadiusMin: .22, auraRadiusMax: .35, auraEmitterMin: .020, auraEmitterMax: .055, auraSmokeLifeMin: 2.0, auraSmokeLifeMax: 3.0, auraWaist: .40, auraEmberSizeMin: .006, auraEmberSizeMax: .012, auraEmberAlphaMin: .60, auraEmberAlphaMax: .85, auraEmberRiseMin: .11, auraEmberRiseMax: .19, auraEmberLifeMin: .60, auraEmberLifeMax: 1.1, auraTurnMin: 10, auraTurnMax: 20, auraSpread: .025, auraArcCoverage: .74, auraHeightFade: .07, auraAttackAlpha: .40, auraDimSec: .18 };
TUNING.bossKO = { rescueWindowSec: 8 };
TUNING.bossTalk = { lineSec: 2.5, voiceMaxSec: 8, afterVoiceSec: 1.5, speechCooldown: 5, hitCooldown: 7, pendingSec: 1.5, springHp: .25, maxSprings: 2, coinBonus: 5 };
Object.assign(TUNING.bossTalk, { voicePitch: 1.3, voiceRate: .95, badgePopMs: 180 });
Object.assign(TUNING.bossAura, { auraSmokeStartMin: .07, auraSmokeStartMax: .11, auraSmokeEndMin: .14, auraSmokeEndMax: .19, auraSmokeAlphaMin: .08, auraSmokeAlphaMax: .16, auraSmokeRiseMin: .025, auraSmokeRiseMax: .045, auraBodyGap: .15, auraWaist: .17, auraHeightFade: .04 });
if (KINDS.bonelet){ KINDS.bonelet.hp = TUNING.boss.minionHp; KINDS.bonelet.speed = TUNING.bossFx.minionSpeed; }   /* boss minions read the boss numbers (kept here: things.js cannot read TUNING while loading) */

// fields the editor may change, per group (anything else in the file is ignored)
export const FIELDS = {
  item:   ['dmg', 'reach', 'dig', 'heal', 'stack', 'dur'],
  block:  ['hard'],
  critter:['hp', 'speed', 'sight', 'respawn', 'roam'],
  tuning: Object.fromEntries(Object.entries(TUNING).map(([k, v]) => [k, Object.keys(v)]))
};
export const signedHarbour = key => key === 'captainYaw' || key === 'pitch' || /D[xz]$/.test(key);
const num = v => typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e5, HEX = /^#[0-9a-fA-F]{6}$/, OPT = /^[A-Z]$/;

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
  restoreBoneSwordRecipe(); restoreSickleRecipes();   /* an old recipes list keeps the bone sword and the sickles (crop harvest 2026-12-16) */
  // numbers copy over at any depth (TUNING.bridge.cap.wood ...); only keys TUNING already has, only harbour angles and cell offsets can go negative
  const deep = (dst, src) => {
    for (const k of Object.keys(dst)){
      const v = src?.[k];
      if (dst[k] && typeof dst[k] === 'object') deep(dst[k], v);
      else if ((dst === TUNING.harbour || dst === TUNING.harbour.camp) && signedHarbour(k)){
        if (typeof v === 'number' && num(Math.abs(v)) && (!/D[xz]$/.test(k) || Number.isInteger(v))) dst[k] = v;
      } else if (typeof dst[k] === 'string' ? (OPT.test(dst[k]) ? OPT.test(v) : HEX.test(v)) : num(v)) dst[k] = v;
    }
  };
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
Object.assign(TUNING.bossAura, { smokeOn: 0 }); Object.assign(TUNING.bossFx, { lightShaft: 0, runeInFight: 0 });   /* owner 2026-12-16: muddy smoke dots over the boss and the grey light cone looked blurry/blocky; 1 = show again */
TUNING.slashTrail = { samples:10, lifeMs:160, leadMs:100, followMs:85, legacyContactMs:200, width:.6, opacity:1, heavyScale:1.3, echoGap:.08, echoWidth:.12, inkWidth:.045, creamWidth:.23, brassWidth:.09, calmScale:.6, calmOpacity:.45, rayMs:120, rayLength:.32, rayWidth:.035, rayGap:.08 };
TUNING.slashTrail = { ...TUNING.slashTrail, sweepDeg:150, tiltDeg:20, diagonalDeg:45, radius:1.25, chargedRadius:1.6, thickness:.32, parallelGap:.18, parallelWidth:.35, forward:.35, chest:.58, wipeMs:80, holdMs:40, fadeMs:130, expand:1.12, arcOpacity:.95, calmOpacity:.6, screenArea:.055, rayMs:140, rayLength:.62, rayWidth:.11, rayGap:.18, burstTravel:.28, starRadius:.24, starInset:.32, outline:.016 };
TUNING.slashTrail = { ...TUNING.slashTrail, on:0, radiusHeights:1.8, chargedScale:1.3, maxRadius:.22, outlinePx:2.5, arcOpacity:1 }; delete TUNING.slashTrail.screenArea;
