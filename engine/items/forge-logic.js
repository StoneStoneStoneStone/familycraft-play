// Uncle Buffy's forge rules, pure (no three.js, no DOM). familycraft-home/upgrade-system/SPEC.md 1-2c and FORGE-SCREEN.md
// (the Claude review numbers). Nothing changes the bag until commit(): a quote is free, closing the forge before the 3rd tap costs nothing.
import { ITEMS } from './items.js';
import { TUNING } from '../data/tuning.js';
import { LEVELLED, MAX_LV, levelOf, durAt, isCracked } from './levels.js';

const U = () => TUNING.upgrade, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// success chance in whole percent for a target level 1..7
export function chancePct({ target, current = 0, luckOre = 0, luk = 0, fails = 0 }){
  const C = U().chance, L = U().luckOre; if ((fails | 0) >= C.hardPityFails) return 100;
  const jump = Math.max(0, target - current - 1) * C.jumpPenaltyPp;
  const v = C.basePct[target - 1] - jump + clamp(luckOre | 0, 0, L.slotMax) * L.bonusPp + clamp(luk || 0, 0, TUNING.gear.lukCap) * C.lukBonusPp + Math.min((fails | 0) * C.pityStepPp, C.pityCapPp);
  return clamp(Math.round(v), 0, C.capPct[target - 1]);
}
// the kid read of a chance: hammer heads (1-4) + a word whose colour changes (Leaf / Sun / Oak / Ink)
export function gauge(pct){
  if (pct >= 100) return { heads: 4, th: 'สำเร็จแน่', en: 'Certain', tone: 'leaf' };
  if (pct >= 85) return { heads: 4, th: 'ง่าย', en: 'Easy', tone: 'leaf' };
  if (pct >= 65) return { heads: 3, th: 'มีลุ้น', en: 'Good chance', tone: 'sun' };
  if (pct >= 45) return { heads: 2, th: 'ต้องลุ้น', en: 'Tricky', tone: 'oak' };
  return { heads: 1, th: 'ยาก', en: 'Hard', tone: 'ink' };
}

const failsOf = (s, target) => (s && s.pity && s.pity[target]) | 0;
// what a forge would do. reasons: empty, notItem, top (already Lv7), max (no such level), low (at or below now), short (need more),
// noLuck (no luck ore to slot), tutorialUsed, noCoal, tutorialLevel (the free forge is Lv0 -> Lv1 only)
export function quote(inv, i, target, { luckOre = 0, luk = 0, tutorial = false, profile = {} } = {}){
  const s = inv.slots[i]; if (!s) return { ok: false, reason: 'empty' };
  if (!LEVELLED.has(s.id)) return { ok: false, reason: 'notItem' };
  const from = levelOf(s), base = { i, id: s.id, from, target, slot: s };
  if (from >= MAX_LV) return { ...base, ok: false, reason: 'top' };
  if (!(target >= 1 && target <= MAX_LV)) return { ...base, ok: false, reason: 'max' };
  if (target <= from) return { ...base, ok: false, reason: 'low' };
  if (!U().direct && target !== from + 1) return { ...base, ok: false, reason: 'low' };
  if (tutorial){
    if (profile.forgeTutorial) return { ...base, ok: false, reason: 'tutorialUsed' };
    if (from !== 0 || target !== 1) return { ...base, ok: false, reason: 'tutorialLevel' };
    const have = inv.count('coal_ore'); return { ...base, ok: have >= 1, reason: have >= 1 ? null : 'noCoal', cost: { id: 'coal_ore', n: 1 }, have, need: Math.max(0, 1 - have), refund: 0, chance: 100, luckOre: 0, fails: 0, tutorial: true };
  }
  const lvl = U().levels[target], cost = { id: lvl.item, n: lvl.cost }, have = inv.count(cost.id), fails = failsOf(s, target);
  luckOre = clamp(luckOre | 0, 0, U().luckOre.slotMax);
  const chance = chancePct({ target, current: from, luckOre, luk, fails }), refund = Math.floor(cost.n * U().failure.refundFraction);
  const q = { ...base, cost, have, need: Math.max(0, cost.n - have), refund, chance, luckOre, luk, fails, tutorial: false };
  if (have < cost.n) return { ...q, ok: false, reason: 'short' };
  if (luckOre && inv.count('ore_lucky_kernel') < luckOre) return { ...q, ok: false, reason: 'noLuck' };
  return { ...q, ok: true, reason: null };
}

// the 3rd tap: one roll, one change to the bag. Re-checks the quote first ('changed' = pick again, the bag is untouched)
export function commit(inv, q, rng = Math.random, profile = {}){
  if (!q || !q.ok || q.done) return { ok: false, reason: 'changed' };
  const now = quote(inv, q.i, q.target, { luckOre: q.luckOre, luk: q.luk || 0, tutorial: q.tutorial, profile });
  const s = inv.slots[q.i];
  if (!now.ok || s !== q.slot || now.from !== q.from || now.chance !== q.chance || now.cost.id !== q.cost.id || now.cost.n !== q.cost.n) return { ok: false, reason: 'changed' };
  q.done = true;
  const success = q.chance >= 100 || rng() * 100 < q.chance;
  if (q.luckOre) inv.remove('ore_lucky_kernel', q.luckOre);
  if (success){
    inv.remove(q.cost.id, q.cost.n);
    const was = durAt(s.id, q.from), spent = was - (s.d ?? was), cracked = isCracked(s), max = durAt(s.id, q.target);
    s.lv = q.target; s.d = cracked ? 0 : clamp(max - spent, 1, max);
    if (s.pity){ for (const k of Object.keys(s.pity)) if (+k <= q.target) delete s.pity[k]; if (!Object.keys(s.pity).length) delete s.pity; }
    if (q.tutorial) profile.forgeTutorial = true;
  } else {
    inv.remove(q.cost.id, q.cost.n - q.refund);
    s.pity = { ...(s.pity || {}), [q.target]: failsOf(s, q.target) + 1 };
  }
  inv.bus.emit('inv', { forged: s.id, slot: q.i, success });
  return { ok: true, success, lv: levelOf(s), refunded: success ? 0 : q.refund, spentLuck: q.luckOre };
}

// refining (SPEC 1): instant, batches; metals take 1 coal or 2 planks; gold comes from the gold block; a diamond is cut on a cut stone
export const REFINE_IDS = ['cut_stone', 'ingot_iron', 'ingot_copper', 'ingot_silver', 'ingot_gold', 'cut_diamond'];
const RAW = { ingot_iron: 'iron', ingot_copper: 'copper', ingot_silver: 'silver', ingot_gold: 'gold' };
export const needsFuel = id => !!RAW[id];
export function refineNeed(id, fuel = 'coal'){ const R = U().refine;
  if (id === 'cut_stone') return { stone: R.cutStone.stone };
  if (id === 'cut_diamond') return { diamond: R.cutDiamond.raw, cut_stone: R.cutDiamond.cutStone };
  if (RAW[id]) return fuel === 'planks' ? { [RAW[id]]: R.ingot.raw, planks: R.ingot.planks } : { [RAW[id]]: R.ingot.raw, coal_ore: R.ingot.coal };
  return null; }
const outPer = id => { const R = U().refine; return id === 'cut_stone' ? R.cutStone.out : id === 'cut_diamond' ? R.cutDiamond.out : R.ingot.out; };
// free room in the bag for this many of an item
const room = (inv, id) => { const max = ITEMS[id].stack || 1; return inv.slots.reduce((a, s) => a + (!s ? max : s.id === id ? max - s.n : 0), 0); };
export function refineMax(inv, id, fuel = 'coal'){ const need = refineNeed(id, fuel); if (!need) return 0;
  const byInput = Math.min(...Object.entries(need).map(([k, n]) => Math.floor(inv.count(k) / n)));
  return Math.max(0, Math.min(byInput, Math.floor(room(inv, id) / outPer(id)))); }
export function refine(inv, id, fuel = 'coal', batch = 1){
  const max = refineMax(inv, id, fuel), k = batch === 'all' ? max : Math.min(batch | 0, max); if (k <= 0) return 0;
  for (const [i, n] of Object.entries(refineNeed(id, fuel))) inv.remove(i, n * k);
  inv.add(id, k * outPer(id), true); inv.bus.emit('inv', { refined: id, n: k }); return k; }

// repair (SPEC 2c): iron ingots by level, gives back half of max uses rounded up, capped at max; no chance, no taps
export function repairQuote(inv, i){
  const s = inv.slots[i]; if (!s || !LEVELLED.has(s.id)) return { ok: false, reason: 'notItem' };
  const lv = levelOf(s), max = durAt(s.id, lv), d = s.d ?? max, iron = U().repair.ironByLevel[lv] ?? U().repair.iron;
  const after = Math.min(max, d + Math.ceil(max * U().repair.restore)), q = { i, max, d, after, cost: { id: 'ingot_iron', n: iron }, cracked: isCracked(s) };
  if (d >= max) return { ...q, ok: false, reason: 'full' };
  if (inv.count('ingot_iron') < iron) return { ...q, ok: false, reason: 'short' };
  return { ...q, ok: true }; }
export function repair(inv, i){ const q = repairQuote(inv, i); if (!q.ok) return false;
  inv.remove('ingot_iron', q.cost.n); inv.slots[i].d = q.after; inv.bus.emit('inv', { repaired: inv.slots[i].id, slot: i }); return true; }

// lucky kernel ore: a coal block mined on the volcano may give one (SPEC 2b)
export const luckOreDrop = (blockId, onVolcano, rng = Math.random) => blockId === 'coal_ore' && !!onVolcano && rng() < U().luckOre.dropProbability;

// the forge screen's state machine, DOM-free (FORGE-SCREEN B): pick an item and a target, optional luck ore, then three taps.
// Taps 1 and 2 are only show; tap 3 commits once. Back before tap 3 leaves the bag exactly as it was.
// stage: 'pick' -> 'stage' (taps) -> 'result'
export class ForgeFlow {
  constructor(inv, { rng = Math.random, profile = {}, luk = 0 } = {}){
    this.inv = inv; this.rng = rng; this.profile = profile; this.luk = luk; this.i = -1; this.target = 0; this.luck = 0; this.stage = 'pick'; this.taps = 0; this.result = null; this.quote = null;
  }
  get tutorial(){ return !this.profile.forgeTutorial; }
  // bag slots the smith can forge, in bag order
  items(){ return this.inv.slots.map((s, i) => s && LEVELLED.has(s.id) ? i : -1).filter(i => i >= 0); }
  free(i = this.i){ const s = this.inv.slots[i]; return this.tutorial && !!s && levelOf(s) === 0; }
  requote(){ const free = this.free() && this.target === 1;
    this.quote = this.i < 0 ? null : quote(this.inv, this.i, this.target, { luckOre: free ? 0 : this.luck, luk: this.luk, tutorial: free, profile: this.profile }); return this.quote; }
  // pick an item: the nearest affordable higher level, else the next one up
  select(i){ const s = this.inv.slots[i]; if (!s || !LEVELLED.has(s.id) || this.stage === 'stage') return false;
    this.i = i; this.luck = 0; const from = levelOf(s); this.target = Math.min(MAX_LV, from + 1);
    if (!this.free()) for (let t = from + 1; t <= MAX_LV; t++){ if (quote(this.inv, i, t, { luk: this.luk }).ok){ this.target = t; break; } }
    this.requote(); return true; }
  pickTarget(t){ if (this.i < 0 || this.stage === 'stage') return false; this.target = t; this.requote(); return true; }
  setLuck(n){ const max = Math.min(U().luckOre.slotMax, this.inv.count('ore_lucky_kernel')); this.luck = clamp(n | 0, 0, max); this.requote(); return this.luck; }
  start(){ if (this.stage !== 'pick' || !this.requote() || !this.quote.ok) return false; this.stage = 'stage'; this.taps = 0; this.result = null; return true; }
  // one deliberate tap on the stage; returns { beat, result? } or null when a tap means nothing
  tap(){ if (this.stage !== 'stage') return null; const beat = ++this.taps;
    if (beat < U().taps) return { beat };
    const r = commit(this.inv, this.quote, this.rng, this.profile); this.result = r; this.stage = r.ok ? 'result' : 'pick';
    if (!r.ok) this.requote(); return { beat, result: r }; }
  cancel(){ if (this.stage !== 'stage') return false; this.stage = 'pick'; this.taps = 0; this.requote(); return true; }
  // after a result: back to choosing, luck slot empty, quote fresh (pity may have risen)
  again(){ this.stage = 'pick'; this.taps = 0; this.luck = 0; this.result = null; if (this.i >= 0 && this.inv.slots[this.i]) this.select(this.i); else this.i = -1; }
}
