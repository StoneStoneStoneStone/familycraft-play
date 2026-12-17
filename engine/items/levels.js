// Item levels Lv0-7 (Uncle Buffy's forge, familycraft-home/upgrade-system/SPEC.md rev 3). The level lives on the bag slot ({ id, n, d?, lv? }),
// the id is always the base item (sword, pickaxe, axe, shovel, hoe, can, sword_bone). Stats come from TUNING.upgrade by level.
// The old tier ids (sword_iron, pickaxe_gold, can_silver ...) stay in ITEMS only as looks: visualId() picks the mesh and painted icon
// for a level, so the held model, the icon and what other players see keep working unchanged.
import { ITEMS, MATS } from './items.js';
import { TUNING } from '../data/tuning.js';
export { MATS };

export const LADDER = ['plain', 'wood', 'stone', 'iron', 'copper', 'silver', 'gold', 'diamond'];
export const TOOL_IDS = ['pickaxe', 'axe', 'shovel', 'hoe'];
export const LEVELLED = new Set(['sword', 'sword_bone', ...TOOL_IDS, 'can']);
export const MAX_LV = 7;

// old tier id -> [base, level] (SPEC section 3). Only for saves written before the levels (inventory v1).
export const LEGACY_TIER = (() => { const t = {};
  LADDER.forEach((m, lv) => { if (!lv) return;
    t[lv === 1 ? 'sword' : 'sword_' + m] = ['sword', lv];
    for (const tool of TOOL_IDS) t[lv === 2 ? tool : tool + '_' + m] = [tool, lv];
    t[lv === 1 ? 'can' : 'can_' + m] = ['can', lv]; });
  t.can_wood = ['can', 1];   // renamed 2026-12-08
  return t; })();
const VISUAL = {}; for (const [old, [b, lv]] of Object.entries(LEGACY_TIER)) if (old !== 'can_wood') VISUAL[b + '|' + lv] = old;

export const levelOf = s => { const v = Math.floor(Number(s && s.lv) || 0); return Math.max(0, Math.min(MAX_LV, v)); };
// the id whose mesh / painted icon shows this level: sword Lv3 -> sword_iron, can Lv0 -> can_plain
export const visualId = (id, lv = 0) => !LEVELLED.has(id) || id === 'sword_bone' ? id : lv ? VISUAL[id + '|' + lv] : id + '_plain';

export function durAt(id, lv){ const U = TUNING.upgrade;
  if (id === 'sword') return U.swordUses[lv];
  if (id === 'sword_bone') return Math.max(U.boneUses, U.swordUses[lv]);   /* the boss sword keeps its 140 until the sword ladder passes it */
  return Math.round(U.toolUses[id] * U.usesMul[lv]); }

let cache = new Map();
export const clearLevelCache = () => { cache = new Map(); };
// what a levelled item does at a level (a view over ITEMS[id], so getters such as the bone sword's backBonus stay live).
// cracked: the item stays in the bag but does nothing until repaired (SPEC 2c)
export function itemAt(id, lv = 0, cracked = false){
  const base = ITEMS[id]; if (!base || !LEVELLED.has(id)) return base;
  const key = id + '|' + lv + '|' + (cracked ? 1 : 0); let v = cache.get(key); if (v) return v;
  const U = TUNING.upgrade; v = Object.create(base); v.lv = lv; v.mat = id === 'sword_bone' ? 'bone' : LADDER[lv]; v.dur = durAt(id, lv); v.chargeMax = U.chargeMax[lv]; v.visual = visualId(id, lv);
  if (id === 'sword') v.melee = { ...base.melee, dmg: U.swordAtk[lv] };
  else if (id === 'sword_bone') v.melee = { ...base.melee, dmg: Math.min(U.boneAtkCap, base.melee.dmg + U.swordAtk[lv] - U.swordAtk[0]) };
  if (base.tool) v.dig = U.digSpeed[lv];
  if (cracked){ v.cracked = true; v.tool = undefined; v.farm = undefined; v.melee = undefined; v.dig = undefined; v.chargeMax = 0; }
  cache.set(key, v); return v;
}

export const keepsOnBreak = s => !!s && (levelOf(s) >= 1 || !!(ITEMS[s.id] && ITEMS[s.id].keepOnBreak));
export const isCracked = s => !!s && LEVELLED.has(s.id) && keepsOnBreak(s) && s.d !== undefined && s.d <= 0;
// the item a slot holds, with its level applied
export const slotItem = s => !s ? ITEMS.hand : LEVELLED.has(s.id) ? itemAt(s.id, levelOf(s), isCracked(s)) : ITEMS[s.id];

// inventory v1 -> v2: old tier ids become { base, lv }; counts, uses and positions are kept; unknown ids are left alone
export function migrateSlots(slots){
  return (slots || []).map(s => { if (!s || !LEGACY_TIER[s.id]) return s; const [id, lv] = LEGACY_TIER[s.id]; const o = { ...s, id }; if (lv) o.lv = lv; return o; });
}
// the bag from a save: migrate once (saves written by this version carry invV 2)
export const loadInv = saved => !saved ? null : saved.invV === 2 ? saved.inv : migrateSlots(saved.inv);
export const INV_V = 2;
