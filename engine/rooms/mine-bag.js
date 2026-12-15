// The mine uses a copy of the home bag (like the dungeon). On the way home only what was gained is staged for the next home load
// (carryLoot in dungeon/rewards.js): items the bag holds more of than it did at the start. Used or worn items are never taken away, coins are kept elsewhere.
const totals = bag => { const t = new Map();
  if (Array.isArray(bag)) for (const s of bag){ if (s && typeof s.id === 'string' && s.n > 0) t.set(s.id, (t.get(s.id) || 0) + s.n); }
  else if (bag && typeof bag === 'object') for (const [id, n] of Object.entries(bag)) if (n > 0) t.set(id, n);
  return t; };
export function mineGains(start, now){
  const a = totals(start), out = [];
  for (const [id, n] of totals(now)){ const d = n - (a.get(id) || 0); if (d > 0 && id !== 'coins') out.push({ id, n: d }); }
  return out;
}
