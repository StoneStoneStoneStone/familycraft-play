import { TUNING } from './tuning.js';
import { KINDS } from '../entity/things.js';

export const SLOTS = ['hat', 'glasses', 'weapon', 'shield', 'top', 'pants', 'bag', 'shoes', 'accessory1', 'accessory2'];
export const STATS = ['atk', 'def', 'spd', 'dodge', 'sta', 'luk', 'critChance', 'bagExtra'];

const clamp = (n, min, max) => Math.min(Math.max(min, max), Math.max(min, n));

export function currentWear(){ return {}; }

export function gearBonus(wearMap){
  const total = Object.fromEntries(STATS.map(stat => [stat, 0]));
  for (const slot of SLOTS){ const item = TUNING.gearItems[wearMap[slot]]; if (!item) continue;
    for (const stat of STATS) total[stat] += item[stat] ?? 0; }
  return total;
}

export function playerStats(baseHandDmg = TUNING.gear.handAtk, wearMap = currentWear()){
  const G = TUNING.gear, B = gearBonus(wearMap);
  return { atk: B.atk ? clamp(baseHandDmg + B.atk, G.damageFloor, G.atkCap) : baseHandDmg,
    def: clamp(B.def, 0, G.defCap), spd: speedMul(B.spd), dodge: clamp(B.dodge, 0, Math.min(1, G.dodgeCap)),
    sta: clamp(B.sta, 0, G.staBonusCap), luk: clamp(B.luk, 0, G.lukCap) };
}

export function mobStats(kind){
  const G = TUNING.gear, K = KINDS[kind] || KINDS.spiky, B = TUNING.gearMobs[kind] || TUNING.gearMobs.spiky;
  return { atk: G.mobContactAtk, def: clamp(B.def, 0, G.defCap), spd: K.speed, dodge: clamp(B.dodge, 0, Math.min(1, G.dodgeCap)), sta: K.hp, luk: clamp(B.luk, 0, G.lukCap) };
}

export function applyDef(raw, def){
  const G = TUNING.gear, points = clamp(def, 0, G.defCap);
  return points ? Math.max(G.damageFloor, Math.round(raw - points * G.defPerPoint)) : raw;
}

export function rollDodge(p, rng = Math.random){
  const chance = clamp(p, 0, Math.min(1, TUNING.gear.dodgeCap));
  return chance > 0 && rng() < chance;
}

export function critChance(base, luk, extra){
  const G = TUNING.gear, bonus = clamp(luk, 0, G.lukCap) * G.critPerLuck + extra;
  return bonus ? clamp(base + bonus, 0, Math.max(G.critCap, base)) : base;
}

export function speedMul(spd){ return clamp(1 + spd, 1, TUNING.gear.speedCap); }
export function maxStamina(base, sta){ return base + clamp(sta, 0, TUNING.gear.staBonusCap); }
