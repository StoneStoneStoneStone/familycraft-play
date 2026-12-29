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

// ...and what was used up (crafting inputs, lights placed for good): those come off the home bag when the family leaves (review 2026-12-17:
// otherwise every visit copied them). Worn tools (slots that carry wear `d`) are never taken, and neither are coins.
const counted = bag => Array.isArray(bag) ? bag.filter(s => !(s && s.d != null)) : bag;
export function mineLosses(start, now){
  const a = totals(counted(start)), b = totals(counted(now)), out = [];
  for (const [id, n] of a){ const d = n - (b.get(id) || 0); if (d > 0 && id !== 'coins') out.push({ id, n: d }); }
  return out;
}
// take counts out of a saved bag in place; a slot that reaches 0 becomes empty
export function takeFrom(inv, list){ if (!Array.isArray(inv)) return inv;
  for (const { id, n } of list){ let left = n; for (let i = 0; i < inv.length && left > 0; i++){ const s = inv[i]; if (!s || s.id !== id || s.d != null) continue;
    const k = Math.min(left, s.n); s.n -= k; left -= k; if (s.n <= 0) inv[i] = null; } }
  return inv;
}
