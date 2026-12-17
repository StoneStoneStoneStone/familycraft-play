export const BREAKABLES = {
  mouth: [['box_small', 16, 9], ['barrel_small', 24, 9], ['keg', 23, 2]],
  m1: [['box_small_decorated', 18, 23], ['keg', 24, 21], ['barrel_small', 16, 21]],
  m2: [['box_small', 2, 26], ['keg', 2, 30], ['barrel_small', 9, 32]],
  lever: [['barrel_small', 16, 26], ['box_small_decorated', 24, 31], ['keg', 18, 32]],
  chest: [['box_small', 27, 14], ['barrel_small', 32, 20], ['keg', 28, 22]],
  key: [['box_small_decorated', 27, 32], ['keg', 32, 31], ['barrel_small', 30, 25]]
};

export function rollLoot(tuning, random = Math.random){
  const draw = random();
  const empty = Math.min(tuning.emptyChance, tuning.emptyCap);
  const appleStart = empty + tuning.coinChance;
  if (draw < empty) return null;
  if (draw < appleStart){
    return ['coin', tuning.coinMin + Math.floor(random() * (tuning.coinMax - tuning.coinMin + 1))];
  }
  if (draw < appleStart + tuning.appleChance) return ['apple', 1];
  if (draw < appleStart + tuning.appleChance + tuning.ropeChance) return ['rope', 1];
  return [random() < tuning.gelShare ? 'gel' : 'seeds', 1];
}
