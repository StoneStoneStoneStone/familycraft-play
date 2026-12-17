import { TUNING } from '../data/tuning.js';

export function advanceChain(hits, attacker, now, tuning = TUNING.combatFx){
  const previous = hits.get(attacker);
  const count = previous && now - previous.now <= tuning.chainMs ? previous.count + 1 : 1;
  hits.set(attacker, { count, now });
  return { count, badge: Math.min(count, tuning.badgeCap) };
}

export function crossings(previous, ratio, seen, tuning = TUNING.combatFx){
  if (ratio <= 0) return [];
  const crossed = [];
  for (const [key, qualifies] of [
    ['half', previous > tuning.halfHp && ratio <= tuning.halfHp],
    ['low', previous >= tuning.lowHp && ratio < tuning.lowHp]
  ]){
    if (!qualifies || seen.has(key)) continue;
    seen.add(key);
    crossed.push(key);
  }
  return crossed;
}

const variants = { low: ['08','09'], half: ['06','07'], back: ['04','05'],
  chain3: ['01','02'], chain5: ['03'], player: ['10'] };

export class LinePicker {
  next = -Infinity;
  nextHit = -Infinity;
  rotation = new Map();

  pick(now, triggers, blocked, tuning = TUNING.combatFx){
    if (blocked || now < this.next) return null;
    const hit = key => key === 'back' || key.startsWith('chain');
    const key = Object.keys(variants).find(key => triggers.includes(key) && (!hit(key) || now >= this.nextHit));
    if (!key) return null;
    const index = this.rotation.get(key) ?? 0;
    this.rotation.set(key, (index + 1) % variants[key].length);
    this.next = now + tuning.jokeGapMs;
    if (hit(key)) this.nextHit = now + tuning.hitJokeGapMs;
    return variants[key][index];
  }
}

export function placeNumber(x, y, w, h, width, height, obstacles, gap = TUNING.combatFx.clearancePx){
  const want = Math.max(gap, Math.min(y - h / 2, height - h - gap));
  // try the wanted height first, then slide up/down in small steps (nearest first) until clear of the HUD
  const tops = [want];
  for (let d = 8; d <= height; d += 8) tops.push(want + d, want - d);
  for (const top of tops){
    if (top < gap || top + h + gap > height) continue;
    for (const [side, left] of [['right', x + gap], ['left', x - w - gap]]){
      if (left < gap || left + w + gap > width) continue;
      if (obstacles.every(r => left + w + gap <= r.left || left - gap >= r.right ||
        top + h + gap <= r.top || top - gap >= r.bottom)) return { side, left, top };
    }
  }
  return null;
}
