// Skeletons crack and slowly break house blocks (owner 2026-12-17: "show the house cracking like a sword on a block; it can
// break, a normal skeleton only after very many hits, a big one a bit faster, softer materials sooner (soil easiest); it
// tries to break the other parts before doors and windows"). Pure rules, no three.js (tests/house-damage.test.mjs).
//   breakHits(hard, T): hits from a normal skeleton to break a block of that hardness (a big one deals T.bigBash per hit)
//   crackStage(hits, need): -1 (no crack) or 0..4 (the 5 crack pictures the player's digging uses)
//   pickSpot(spots, info, { focus, rand }): where to hit next. info(wall) -> { piece, hard, frac, claimed, recent }

export const breakHits = (hard, T) => Number.isFinite(hard) ? Math.max(1, Math.round(hard * T.wallHits)) : Infinity;
export const crackStage = (hits, need) => hits <= 0 ? -1 : Math.min(4, Math.floor(hits / need * 5));

export function pickSpot(spots, info, { focus = false, rand = Math.random } = {}){
  let c = spots.map(s => ({ s, i: info(s.wall) })).filter(o => Number.isFinite(o.i.hard));
  if (!c.length) return null;
  const free = c.filter(o => !o.i.claimed); if (free.length) c = free;   /* one skeleton per block */
  const hole = c.find(o => o.s.wall.y > o.s.y);   /* the block above a hole it already made (even a window): finish the way in */
  if (hole) return hole.s;
  const walls = c.filter(o => !o.i.piece); if (walls.length) c = walls;   /* walls before doors, windows, fences */
  if (focus){ const hurt = c.filter(o => o.i.frac > 0).sort((a, b) => b.i.frac - a.i.frac || a.i.hard - b.i.hard); if (hurt.length) return hurt[0].s; }
  const fresh = c.filter(o => !o.i.recent); if (fresh.length) c = fresh;
  c = c.slice(0, 14); const w = c.map(o => 1 / Math.max(.25, o.i.hard) ** 1.5), sum = w.reduce((a, b) => a + b, 0);   /* softer blocks more often */
  let r = rand() * sum; for (let k = 0; k < c.length; k++){ r -= w[k]; if (r <= 0) return c[k].s; } return c.at(-1).s; }
