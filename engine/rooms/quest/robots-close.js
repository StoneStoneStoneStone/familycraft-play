// Robobit + TurBot "job done" close (pure: no three, no DOM; runs in plain node).
// Like Uncle Beaver's bridge wages: back on the island, every code-room level pays once, on its first clear,
// and clearing every level of a band closes the job once, with a bonus (owner 2026-12-16: close the job like Beaver's and Zoomy Fox's games).

// progress: what the code room saves (localStorage fc-quest-code-duo): one entry per band a/b/c, { best: { levelIndex: stars } }
export function clearedJobs(progress, levels){
  if (!Array.isArray(progress)) return [];
  const out = [];
  ['a', 'b', 'c'].forEach((band, b) => {
    const best = progress[b]?.best || {};
    (levels[band] || []).forEach((lv, i) => { if (best[i] > 0) out.push(lv.id); });
  });
  return out;
}

const coin = v => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);

// state: the quest save (paid: level ids already paid, closed: bands already closed); mutated in place.
// Returns the newly paid level ids, the coins to give, and the bands closed just now.
export function settle(state, cleared, levels, { wage, bonus }){
  state.paid = Array.isArray(state.paid) ? state.paid : [];
  state.closed = Array.isArray(state.closed) ? state.closed : [];
  const jobs = cleared.filter(id => !state.paid.includes(id)); state.paid.push(...jobs);
  const closed = Object.keys(levels).filter(band => !state.closed.includes(band) && levels[band].length && levels[band].every(lv => state.paid.includes(lv.id)));
  state.closed.push(...closed);
  return { jobs, coins: jobs.length * coin(wage) + closed.length * coin(bonus), closed };
}
