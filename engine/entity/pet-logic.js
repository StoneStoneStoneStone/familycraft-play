// Pet dog rules: no three.js, no DOM (tests/pet-logic.test.mjs). Spec: docs/superpowers/specs/2026-12-17-pet-dog.md.
export const MAX_SLOTS = 12;
export const IDLES = ['sit', 'nap', 'shake', 'hop', 'roll', 'eat', 'stick'];

// The pack grows with friendship: 6 -> 9 -> 12 slots.
export function slotCount(hearts, T) {
  return hearts >= T.heartsLv3 ? T.slots12 : hearts >= T.heartsLv2 ? T.slots9 : T.slots6;
}

// Where the dog wants to stand: `dist` away, behind the player and a little to the right. face 0 looks along +z.
export function followSpot(p, dist) {
  const a = p.face + Math.PI + .6;
  return { x: p.x + Math.sin(a) * dist, z: p.z + Math.cos(a) * dist };
}

// dist = distance to the follow spot, still = seconds the dog has been at its spot, stuck = seconds without getting nearer.
export function nextMode(s, T) {
  if (s.dist > T.teleportDist || s.stuck >= T.stuckSec) return 'teleport';
  if (s.dist > T.runAt) return 'run';
  if (s.dist > .6) return 'follow';
  return s.still >= T.idleAfter ? 'sit' : 'wait';
}

export function pickIdle(rand, last) {
  const pool = IDLES.filter(n => n !== last);
  return pool[Math.min(pool.length - 1, Math.floor(rand * pool.length))];
}

// Tap-pick, tap-place between any two slot arrays. Same item: pour as much as the stack takes. Otherwise swap.
export function moveSlot(from, i, to, j, stackOf) {
  if (from === to && i === j) return;
  const a = from[i], b = to[j];
  if (!a) return;
  if (b && b.id === a.id && stackOf(a.id) > 1) {
    const take = Math.min(a.n, stackOf(a.id) - b.n);
    b.n += take; a.n -= take;
    if (a.n <= 0) from[i] = null;
    return;
  }
  from[i] = b || null; to[j] = a;
}

// Put `count` of `id` into the first `n` dog slots; returns how many went in.
export function overflow(slots, n, id, count, stackOf) {
  const max = stackOf(id); let left = count;
  for (let k = 0; k < n && left > 0; k++) { const s = slots[k]; if (s && s.id === id && s.n < max) { const t = Math.min(left, max - s.n); s.n += t; left -= t; } }
  for (let k = 0; k < n && left > 0; k++) if (!slots[k]) { const t = Math.min(left, max); slots[k] = { id, n: t }; left -= t; }
  return count - left;
}

// One heart a day for a pat. Hearts are never lost.
export function pat(pet, day) {
  if (pet.patDay === day) return false;
  pet.patDay = day; pet.hearts += 1; return true;
}

export function normalize(saved) {
  const s = saved && Array.isArray(saved.slots) ? saved.slots : [];
  const slots = Array.from({ length: MAX_SLOTS }, (_, k) => {
    const v = s[k]; return v && typeof v.id === 'string' && v.n > 0 ? { ...v } : null;
  });
  const hearts = saved && saved.hearts > 0 ? Math.floor(saved.hearts) : 0;
  // owned: a save from before the lost-puppy quest (it has a pet but no `owned`) keeps its dog; a player with no pet saved meets the quest
  const owned = saved ? saved.owned !== false : false;
  return { slots, hearts, patDay: saved && Number.isFinite(saved.patDay) ? saved.patDay : -1, owned };
}

// The lost-puppy quest (spec Q2 = A): paw prints lead from `from` to the puppy at `to`, one every `step` cells.
// Returns [cellX, cellZ, yaw] for each print: it starts one step in and stops short of the puppy.
export function trail(from, to, step) {
  const dx = to[0] - from[0], dz = to[1] - from[1], len = Math.hypot(dx, dz), out = [];
  if (len < step * 2) return out;
  const yaw = Math.atan2(dx, dz);
  for (let d = step; d <= len - 1.5; d += step) out.push([Math.round(from[0] + dx / len * d), Math.round(from[1] + dz / len * d), yaw]);
  return out;
}

// find = follow the prints; hungry = beside the puppy without a biscuit; feed = beside it with one; done = it is yours.
export function questStage(pet, near, biscuits) {
  if (pet.owned) return 'done';
  if (!near) return 'find';
  return biscuits > 0 ? 'feed' : 'hungry';
}
