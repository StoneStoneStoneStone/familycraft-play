// Items and the inventory. What an item does is data:
//   place: block id        -> the use button builds it
//   tool:  'shovel'|'axe'|'pickaxe'  -> digs matching blocks fast (and lets hard blocks drop); dig: speed x (default 4)
//   dur: uses before the tool wears out and breaks (owner 2026-11-27, like a block game); a bar under the slot shows what is left
//   melee: { dmg, reach }  -> the mine button swings it at critters (reach in world units, 1.5 = one cell around)
//   reach: cells          -> how far this item digs/places (default 1); for future long tools
//   food:  { heal }        -> the use button eats it
// Inventory: 6 hotbar slots + 24 bag slots, each { id, n } or null.
import { BLOCK } from '../world/voxel.js';
import { TUNING, gearWeaponDefaults } from '../data/tuning.js';
import { cards } from '../data/cards.js';
import { LEVELLED, LEGACY_TIER, levelOf, durAt, slotItem, keepsOnBreak } from './levels.js';
import { ROD_POWER, FISH, JUNK } from '../rooms/fishing-rules.js';

function cropFood(id, buff){
  return { get heal(){ return TUNING.crops.heal[id]; }, set heal(n){ TUNING.crops.heal[id] = n; }, buff };
}

export const ITEMS = {
  hand:    { icon: 'hand' },
  soil:    { place: BLOCK.soil,   stack: 64 }, grass: { place: BLOCK.grass, stack: 64 }, stone: { place: BLOCK.stone, stack: 64 },
  log:     { place: BLOCK.log,    stack: 64 }, planks: { place: BLOCK.planks, stack: 64 }, leaves: { place: BLOCK.leaves, stack: 64 },
  sand:    { place: BLOCK.sand,   stack: 64 }, brick: { place: BLOCK.brick, stack: 64 }, gold: { place: BLOCK.gold, stack: 64 },
  packed_trail: { place: BLOCK.packed_trail, stack: 64 }, ochre_clay: { place: BLOCK.ochre_clay, stack: 64 }, moss_turf: { place: BLOCK.moss_turf, stack: 64 }, pebble_bed: { place: BLOCK.pebble_bed, stack: 64 },
  basalt:  { place: BLOCK.basalt, stack: 64 }, coal_ore: { place: BLOCK.coal_ore, stack: 64 }, shell_limestone: { place: BLOCK.shell_limestone, stack: 64 }, chalk_sand: { place: BLOCK.chalk_sand, stack: 64 }, ripple_sand: { place: BLOCK.ripple_sand, stack: 64 },
  coin:    { stack: 64 },
  apple:   { icon: 'apple', food: { heal: 2 }, stack: 16 },
  shovel:  { icon: 'shovel',  tool: 'shovel',  melee: { dmg: gearWeaponDefaults('shovel'), reach: 1.5 }, stack: 1, dur: 120 },
  axe:     { icon: 'axe',     tool: 'axe',     melee: { dmg: gearWeaponDefaults('axe'), reach: 1.5 }, stack: 1, dur: 120 },
  pickaxe: { icon: 'pickaxe', tool: 'pickaxe', melee: { dmg: gearWeaponDefaults('pickaxe'), reach: 1.5 }, stack: 1, dur: 120 },
  bed:     { place: BLOCK.bed, stack: 1 },
  hoe:     { icon: 'hoe',     tool: 'hoe',     melee: { dmg: gearWeaponDefaults('hoe'), reach: 1.5 }, stack: 1, farm: 'till', dur: 80 },
  can:     { icon: 'can',     stack: 1, farm: 'water', dur: 150 },
  seeds:   { icon: 'seeds',   stack: 64, farm: 'plant', crop: 'carrot' },
  seeds_waterspinach: { icon: 'seeds_waterspinach', stack: 64, farm: 'plant', crop: 'waterspinach' },
  seeds_tomato: { icon: 'seeds_tomato', stack: 64, farm: 'plant', crop: 'tomato' },
  seeds_corn: { icon: 'seeds_corn', stack: 64, farm: 'plant', crop: 'corn' },
  fertiliser: { icon: 'fertiliser', stack: 16, farm: 'fert' },   // special fertiliser (crop harvest Task 3): one sack = one plot for one growing round, a better chance of a giant carrot; sold on the trading boat
  carrot: { icon: 'carrot', food: cropFood('carrot', 'nightEyes'), stack: 32 },
  waterspinach: { icon: 'waterspinach', food: cropFood('waterspinach', 'swim'), stack: 32 },
  tomato: { icon: 'tomato', food: cropFood('tomato', 'guard'), stack: 32 },
  corn: { icon: 'corn', food: cropFood('corn', 'energy'), stack: 32 },
  gel:     { icon: 'gel', stack: 64 },
  straw:   { icon: 'straw', stack: 64 },   // shaken out of the scarecrow in the corn field; craft it into hay bales
  hay:     { place: BLOCK.hay, stack: 64 },   // a hay bale block: build with it, tap it to sit, two side by side make a bed
  rope:    { icon: 'rope', stack: 64 },   // for Uncle Beaver's workshop roof; twisted from leaves
  battery_small: { icon: 'battery_small', stack: 16 },   // a small toy cell: copper + paste + iron (Zoomy Fox's kart lamps 2026-12-16, the mine lift); recipe in TUNING.mine.battery.small
  // lights to carry into the mine and set down (owner 2026-12-15); light: true = may be placed even where building is off (the mine)
  torch:    { place: BLOCK.torch,    light: true, stack: 64 },
  lantern:  { place: BLOCK.lantern,  light: true, stack: 16 },
  campfire: { place: BLOCK.campfire, light: true, stack: 8 },
  candle:   { place: BLOCK.candle,   light: true, stack: 32 },
  plan_beaver: { icon: 'plan', stack: 1, quest: true }   // Beaver's workshop plan: the reward for the first race win against Zoomy Fox
};
// Crafting: what you put in -> what you get. Shown in the craft panel in this order.
export const RECIPES = [
  { out: 'planks',  n: 4, need: { log: 1 } },
  { out: 'bed',     n: 1, need: { planks: 3, gel: 3 } },
  { out: 'sword',   n: 1, need: { planks: 1 } },   /* Lv0 plain items (owner 2026-12-09): a crafted item is always Lv0; Uncle Buffy's forge raises the level */
  { out: 'pickaxe', n: 1, need: { planks: 2 } },
  { out: 'axe',     n: 1, need: { planks: 2 } },
  { out: 'shovel',  n: 1, need: { planks: 2 } },
  { out: 'brick',   n: 4, need: { stone: 2, sand: 2 } },
  { out: 'hoe',     n: 1, need: { planks: 2 } },
  { out: 'can',     n: 1, need: { planks: 2 } },
  { out: 'rope',    n: 2, need: { leaves: 3 } },
  // lights (recipes approved by the owner 2026-12-15)
  { out: 'torch',    n: 4, need: { coal_ore: 1, planks: 1 } },
  { out: 'lantern',  n: 1, need: { iron: 1, torch: 1 } },
  { out: 'campfire', n: 1, need: { log: 3, coal_ore: 1 } },
  { out: 'candle',   n: 1, need: { gel: 1, planks: 1 } },
  // the mine lift's battery (owner 2026-12-17: 1 iron + 1 copper, lasts the day); its cost lives in TUNING.mine.battery.small, shared with Zoomy Fox's battery bench
  { out: 'battery_small', n: 1, get need(){ return { ...(TUNING.mine.battery?.small || { iron: 1, copper: 1 }) }; } },
  { out: 'hay',     n: 1, get need(){ return { straw: Math.max(1, TUNING.zone.hayStraw | 0) }; } }   /* read when shown (tuning.js loads after this file) */   /* a hay bale from the scarecrow's straw (owner 2026-12-09) */
];
// Swords by material (owner 2026-11-27): one chunky short-sword shape, recoloured per material; better material = harder hit, lasts longer.
// The first sword is wood (id 'sword', so old saves keep it). Iron, copper, silver and diamond are set up here but are not found in the world yet,
// so their recipes stay hidden until the player holds that material. Damage and uses can be tuned in admin.html (weapons tab).
export const MATS = {
  wood:    { th: 'ไม้',     en: 'Wood',    blade: '#E3AD72', guard: '#9A6334', grip: '#7A4A2B', wrap: '#C98B5A', metal: 0 },
  stone:   { th: 'หิน',     en: 'Stone',   blade: '#AEB6BF', guard: '#7E8792', grip: '#7A4A2B', wrap: '#C98B5A', metal: 0 },
  iron:    { th: 'เหล็ก',   en: 'Iron',    blade: '#B9C3CE', guard: '#7E8A98', grip: '#5A3A22', wrap: '#C97A5C', metal: .35 },
  copper:  { th: 'ทองแดง', en: 'Copper',  blade: '#E0703F', guard: '#A2462A', grip: '#5A3A22', wrap: '#2FB39E', metal: .4 },
  silver:  { th: 'เงิน',    en: 'Silver',  blade: '#F7FAFF', guard: '#DDE6F2', grip: '#3A4A6B', wrap: '#4A9BD8', metal: .5 },
  gold:    { th: 'ทอง',    en: 'Gold',    blade: '#FFD45E', guard: '#E5A92E', grip: '#6B2E2A', wrap: '#D9504A', metal: .5 },
  diamond: { th: 'เพชร',   en: 'Diamond', blade: '#A6EEF5', guard: '#53C3D6', grip: '#184B52', wrap: '#2AA69B', metal: .15 },   /* teal grip and wrap: no purple (owner rule) */
  plain:   { th: 'ธรรมดา', en: 'Plain', blade: '#CDBFAE', guard: '#B9AC9A', grip: '#B57A4E', wrap: '#C98B5A', metal: 0 }   /* Lv0: raw clay with an oak grip (SPEC 5) */
};
export const SWORDS = [   // [material, item id, damage, uses, recipe]
  ['wood',    'sword',         gearWeaponDefaults('sword'),  60, { planks: 2 }],
  ['stone',   'sword_stone',   gearWeaponDefaults('sword_stone'), 100, { planks: 1, stone: 2 }],
  ['iron',    'sword_iron',    gearWeaponDefaults('sword_iron'), 160, { planks: 1, iron: 2 }],
  ['copper',  'sword_copper',  gearWeaponDefaults('sword_copper'), 200, { planks: 1, copper: 2 }],
  ['silver',  'sword_silver',  gearWeaponDefaults('sword_silver'), 260, { planks: 1, silver: 2 }],
  ['gold',    'sword_gold',    gearWeaponDefaults('sword_gold'), 320, { planks: 1, gold: 2 }],
  ['diamond', 'sword_diamond', gearWeaponDefaults('sword_diamond'), 500, { planks: 1, diamond: 2 }]
];
for (const m of ['iron', 'copper', 'silver', 'diamond']) ITEMS[m] = { icon: 'ore', mat: m, stack: 64, rare: true, look: BLOCK[m + '_ore'] };   // dug from ore blocks; shown as a small ore block
SWORDS.forEach(([mat, id, dmg, dur]) => { ITEMS[id] = { icon: id, kind: 'sword', line: 'sword', mat, melee: { dmg, reach: 1.5 }, stack: 1, dur }; });   /* tier swords are looks only now (levels.js visualId); no recipes */
ITEMS.bone_bud_bone = { icon: 'bone_bud_bone', kind: 'mat', stack: 64 };
// refined materials, made at Uncle Buffy's forge (SPEC 1), and the lucky kernel ore that raises a forge's chance (SPEC 2b)
for (const id of ['cut_stone', 'ingot_iron', 'ingot_copper', 'ingot_silver', 'ingot_gold', 'cut_diamond', 'ore_lucky_kernel']) ITEMS[id] = { icon: id, kind: 'mat', stack: 64 };
/* night hunters (owner 2026-12-16): skeletons drop bones; bone meal makes a crop grow one stage; a bone bundle unties into 3 bones */
ITEMS.bone = { icon: 'bone', kind: 'mat', stack: 64 };
ITEMS.bone_meal = { icon: 'bone_meal', stack: 64, farm: 'grow' };
ITEMS.bone_bundle = { icon: 'bone_bundle', kind: 'mat', stack: 64, rare: true };
RECIPES.push({ out: 'bone_meal', n: 2, need: { bone: 1 } }, { out: 'bone', n: 3, need: { bone_bundle: 1 } });
// build pieces (night hunters Part 2, owner pick A 2026-12-17): placed like blocks, but a door is 2 tall and doors / gates open with a tap (player.js placePiece / toggle)
for (const [id, k] of [['door', 'door'], ['window', 'window'], ['fence', 'fence'], ['gate', 'gate']]) ITEMS[id] = { icon: id, piece: k, place: BLOCK[k === 'door' ? 'door_lc0' : k === 'gate' ? 'gate_c0' : k === 'window' ? 'window_0' : 'fence'], stack: 16 };
RECIPES.splice(RECIPES.findIndex(r => r.out === 'bed') + 1, 0, ...['door', 'window', 'fence', 'gate'].map(id => ({ out: id, get n(){ return TUNING.night[id + 'Get']; }, get need(){ return { planks: TUNING.night[id + 'Planks'] }; } })));
ITEMS.sword_bone = { icon: 'sword_bone', kind: 'sword', mat: 'bone', keepOnBreak: true, melee: { dmg: gearWeaponDefaults('sword_bone'), reach: 1.5 }, stack: 1, dur: 140, get backBonus(){ return TUNING.items.swordBoneBackBonus; } };
const boneSwordRecipe = { out: 'sword_bone', n: 1, need: { bone_bud_bone: 6, planks: 1 }, needsCard: 'bonebud' };
RECIPES.push(boneSwordRecipe);

export function restoreBoneSwordRecipe(){
  if (!RECIPES.some(r => r.out === boneSwordRecipe.out)) RECIPES.push(boneSwordRecipe);
  for (const recipe of RECIPES) if (recipe.out === boneSwordRecipe.out) recipe.needsCard = boneSwordRecipe.needsCard;
}
// Tools by material (charge swing, 2026-12-03): the bare ids pickaxe/axe/shovel/hoe are the stone tier, so old saves keep them; the rest are '<tool>_<mat>'.
// Better material digs faster and lasts longer (uses scale like SWORDS: x of the stone tool); its charge swing reaches higher levels (TUNING.charge.tierMax).
export const TOOLS = { pickaxe: 3, axe: 2, shovel: 1, hoe: 2 };   // tool -> pieces of material in its recipe (plus 2 planks); wood tools take 3 planks
export const TOOL_TIERS = { wood: [3, .6], stone: [4, 1], iron: [5, 1.6], copper: [5.5, 2], silver: [6, 2.6], gold: [6.5, 3.2], diamond: [8, 5] };   // [dig speed, uses x stone tool]
for (const [t, k] of Object.entries(TOOLS)){ const base = ITEMS[t]; base.line = t; 
  for (const [mat, [dig, uses]] of Object.entries(TOOL_TIERS)){ const tier = Object.keys(MATS).indexOf(mat);
    if (mat === 'stone'){ Object.assign(base, { mat, tier, dig }); continue; }
    const id = t + '_' + mat; ITEMS[id] = { ...base, melee: { ...base.melee }, icon: id, mat, tier, dig, dur: Math.round(base.dur * uses) }; } }   /* tier tools are looks only now (levels.js visualId); no recipes */
// Watering can tiers (owner 2026-12-05): every tier pours. The bare id 'can' is the WOOD can (owner 2026-12-08: "the first one is wood"),
// so old saves and new starters both hold a wooden can; the rest are can_<mat> (can_stone ... can_diamond).
const can = ITEMS.can, CAN_DUR = can.dur;
for (const [mat, [, uses]] of Object.entries(TOOL_TIERS)){ const tier = Object.keys(MATS).indexOf(mat), dur = Math.round(CAN_DUR * uses);
  if (mat === 'wood'){ Object.assign(can, { line: 'can', mat, tier, dur }); continue; }
  const id = 'can_' + mat; ITEMS[id] = { ...can, icon: id, line: 'can', mat, tier, dur }; }
// Lv0 looks (raw clay, SPEC 5): visual-only ids, never in a bag
for (const t of ['sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'can']){ const b = ITEMS[t]; ITEMS[t + '_plain'] = { ...b, ...(b.melee && { melee: { ...b.melee } }), icon: t + '_plain', mat: 'plain' }; }
// Sickles (crop harvest, owner 2026-12-16): one swing cuts a row of corn / water spinach (TUNING.harvest.sickleCells by tier). The line follows the
// watering can exactly: the bare id 'sickle' is the WOOD sickle (every save gets one), the rest are sickle_<mat>; recipes right after the can tiers.
const SICKLE_DUR = CAN_DUR, sickleRecipes = []; let canAt = RECIPES.findIndex(r => r.out === 'can') + 1;   /* sickles are not levelled yet: they keep their tier recipes, right after the can */
for (const [mat, [, uses]] of Object.entries(TOOL_TIERS)){ const tier = Object.keys(MATS).indexOf(mat), id = mat === 'wood' ? 'sickle' : 'sickle_' + mat;
  ITEMS[id] = { icon: id, tool: 'sickle', line: 'sickle', mat, tier, stack: 1, dur: Math.round(SICKLE_DUR * uses) };
  const r = { out: id, n: 1, need: mat === 'wood' ? { planks: 3 } : { planks: 2, [mat]: 2 } }; sickleRecipes.push(r); RECIPES.splice(canAt++, 0, r); }
/* an old admin recipes list (data/game-data.json, published online) was saved before sickles existed: put them back after the can tiers */
export function restoreSickleRecipes(){ let at = RECIPES.reduce((a, r, i) => ITEMS[r.out]?.line === 'can' ? i + 1 : a, -1); if (at < 0) at = RECIPES.length;
  for (const r of sickleRecipes){ const i = RECIPES.findIndex(x => x.out === r.out); if (i >= 0){ at = i + 1; continue; } RECIPES.splice(at++, 0, { ...r, need: { ...r.need } }); } }
// how many cells one swing of this sickle cuts (0 = not a sickle); read at call time, as tuning.js loads after this file
export const sickleCells = it => it && it.tool === 'sickle' ? Math.max(1, Math.round(TUNING.harvest?.sickleCells?.[it.tier ?? 0] ?? 1)) : 0;
// Fishing (owner 2026-12-09): rods are crafted wood..diamond (power from ROD_POWER, bites per rod = TUNING.fishing.rodBites x tool-tier uses); bait is bought, never crafted.
{ let at = RECIPES.findIndex(r => r.out === 'can');
  for (const [mat, [, uses]] of Object.entries(TOOL_TIERS)){ const id = 'rod_' + mat;
    ITEMS[id] = { icon: id, kind: 'rod', line: 'rod', mat, tier: Object.keys(MATS).indexOf(mat), power: ROD_POWER[mat], get dur(){ return this._dur ?? Math.round(TUNING.fishing.rodBites * uses); }, set dur(v){ this._dur = v; }, stack: 1 };   /* rodBites x uses unless code sets an explicit override; admin saves leave rods out (tuning.js snapshot/apply), so rodBites stays the one knob */   /* getter: tuning.js imports this file, so TUNING does not exist yet while it loads */
    RECIPES.splice(at++, 0, { out: id, n: 1, need: mat === 'wood' ? { planks: 2, rope: 1 } : { planks: 1, rope: 1, [mat]: 2 } }); } }
for (const { id } of FISH) ITEMS['fish_' + id] = { icon: 'fish_' + id, fish: id, stack: 16 };
for (const { id } of JUNK) ITEMS['junk_' + id] = { icon: 'junk_' + id, junk: id, kind: 'junk', stack: 16 };   /* odd finds (2026-12-10): only sold to the Fishy Cat, 1 coin each */
for (const k of ['worm', 'shrimp', 'glow']) ITEMS['bait_' + k] = { icon: 'bait_' + k, bait: k, stack: 32 };
export const ALIAS = { can_wood: 'can', corn_seeds: 'seeds_corn' };   // ids that were renamed: saves made 2026-12-05..08 hold can_wood, which is now 'can'; the web island v6 build (2026-12-09) gave corn_seeds, merged into seeds_corn 2026-12-10
// Watering-can water (owner 2026-12-16): how many pours a full can of this tier holds (0 = not a can); read at call time, as tuning.js loads after this file
export const canCap = it => it && it.line === 'can' ? Math.max(1, Math.round(TUNING.can['cap' + it.mat[0].toUpperCase() + it.mat.slice(1)] ?? 5)) : 0;
export const toolTier = it => (it && (it.tool || it.kind === 'sword' || it.kind === 'rod') && it.mat) || 'wood';   // material of a held tool, sword or rod; anything else counts as wood
for (const [id, it] of Object.entries(ITEMS)){ it.id = id; if (it.place !== undefined) it.icon = 'block'; }
export const HOTBAR = 8, BAG = 22;   // 8 shortcut slots (owner 2026-11-27); 30 slots in all, so older saves still fit

export class Inventory {
  constructor(bus, start = []){
    this.bus = bus; this.slots = Array(HOTBAR + BAG).fill(null); this.sel = 0;
    if (Array.isArray(start)) start.forEach((s, i) => { if (s && ALIAS[s.id]) s = { ...s, id: ALIAS[s.id] }; if (s && ITEMS[s.id]) this.slots[i] = this.fresh(s.id, s.n, levelOf(s), s.d, s.pity, s.w); });
    else for (const [id, v] of Object.entries(start || {})) v && typeof v === 'object' ? this.add(id, v.n || 1, true, v.lv || 0) : this.add(id, v, true);   /* starter kits may give a level: { pickaxe: { n: 1, lv: 2 } } */
  }
  // a slot as saved: { id, n, d? (uses left), lv? (0 left out), pity? (forge misses by target level) }
  fresh(id, n, lv = 0, d, pity, w){ const dur = LEVELLED.has(id) ? durAt(id, lv) : ITEMS[id].dur, s = { id, n }, cap = canCap(slotItem({ id, lv }));
    if (dur) s.d = d ?? dur; if (cap) s.w = Math.min(cap, w ?? cap);   /* a can's water: full when new or when a save has none */ if (lv) s.lv = lv; if (pity && Object.keys(pity).length) s.pity = { ...pity }; return s; }
  get item(){ return slotItem(this.slots[this.sel]); }
  itemAt(i){ return slotItem(this.slots[i]); }
  count(id){ return this.slots.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0); }
  add(id, n = 1, quiet = false, lv = 0){
    if (id === 'coin') return this.collectCoins?.(n) ?? 0;
    if (LEGACY_TIER[id] && !LEVELLED.has(id)) [id, lv] = LEGACY_TIER[id];   /* an old tier id (a saved drop, an older client, ?kit) arrives as base + level */
    const it = ITEMS[id]; if (!it) return 0; const max = LEVELLED.has(id) ? 1 : it.stack || 1; let left = n, first = -1;
    if (max > 1) for (let i = 0; i < this.slots.length && left; i++){ const s = this.slots[i]; if (s && s.id === id && s.n < max){ const k = Math.min(left, max - s.n); s.n += k; left -= k; if (first < 0) first = i; } }
    for (let i = 0; i < this.slots.length && left; i++) if (!this.slots[i]){ const k = Math.min(left, max); this.slots[i] = this.fresh(id, k, lv); left -= k; if (first < 0) first = i; }
    if (!quiet) this.bus.emit('inv', { id, gained: n - left, slot: first }); return n - left;
  }
  takeSel(n = 1){ const s = this.slots[this.sel]; if (!s || s.n < n) return false; s.n -= n; if (!s.n) this.slots[this.sel] = null; this.bus.emit('inv', { gained: -n, slot: this.sel }); return true; }
  // one use of the held tool. A plain Lv0 item breaks and leaves the slot (returns true when it broke); a Lv1+ or boss item cracks
  // instead: it stays, keeps its level, and does nothing until it is repaired with an iron ingot (SPEC 2c)
  wear(n = 1){ const s = this.slots[this.sel], it = this.item; if (!s || !it || !it.dur || it.cracked) return false; s.d = Math.max(0, (s.d ?? it.dur) - n);
    if (s.d > 0){ this.bus.emit('inv', { wear: true, slot: this.sel, left: s.d / it.dur }); return false; }
    if (keepsOnBreak(s)){ this.bus.emit('inv', { cracked: s.id, slot: this.sel }); return false; }
    this.slots[this.sel] = null; this.bus.emit('inv', { broke: s.id, slot: this.sel }); return true; }
  select(i){ if (i >= 0 && i < HOTBAR){ this.sel = i; this.bus.emit('inv', { select: true, slot: i }); } }
  swap(a, b){ [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]; this.bus.emit('inv', { swap: true }); }
  remove(id, n){ for (let i = this.slots.length - 1; i >= 0 && n; i--){ const s = this.slots[i]; if (s && s.id === id){ const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.slots[i] = null; } } }
  canCraft(r){ return (!r.needsCard || cards.has(r.needsCard)) && Object.entries(r.need).every(([id, n]) => this.count(id) >= n); }
  craft(r){ if (!this.canCraft(r)) return false; for (const [id, n] of Object.entries(r.need)) this.remove(id, n); this.add(r.out, r.n); return true; }   /* always Lv0 */
  save(){ return this.slots.map(s => s && this.fresh(s.id, s.n, levelOf(s), s.d, s.pity, s.w)); }
  // the held can's water: pour uses n (never more than is left, returns how much), refill fills it (owner 2026-12-16)
  water(i = this.sel){ const s = this.slots[i], it = s && slotItem(s), cap = canCap(it); return cap ? { w: s.w ?? cap, cap } : null; }
  pour(n = 1){ const s = this.slots[this.sel], c = this.water(); if (!c) return 0; const k = Math.max(0, Math.min(n, c.w)); s.w = c.w - k; if (k) this.bus.emit('inv', { water: true, slot: this.sel }); return k; }
  refill(){ const s = this.slots[this.sel], c = this.water(); if (!c) return false; s.w = c.cap; this.bus.emit('inv', { water: true, refill: true, slot: this.sel }); return true; }
}
