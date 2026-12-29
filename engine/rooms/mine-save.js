// The family's mine, kept for good (owner 2026-12-16 "Fixed, keep it", dig zone A): which cells were dug and when, the lights set down, and the day the
// lift was powered. Pure data, no browser, so node tests can check it. A dug coal pocket comes back at the first sunrise (00:00 Bangkok) at least
// `nights` nights after it was dug; dug rubble stays open for good. Lift power lasts the Bangkok date it was put in.
export const MINE_KEY = 'fc-mine-v1';
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function loadMine(raw){ const s = raw && typeof raw === 'object' ? raw : {};
  return { ...(Array.isArray(s.pouches) && { pouches: s.pouches }), dug: s.dug && typeof s.dug === 'object' ? { ...s.dug } : {}, lit: Array.isArray(s.lit) ? s.lit.slice() : [], power: typeof s.power === 'string' ? s.power : null,
    sig: typeof s.sig === 'string' ? s.sig : null, bats: s.bats && typeof s.bats.date === 'string' && Array.isArray(s.bats.k) ? { date: s.bats.date, k: s.bats.k.slice() } : null }; }

// the map's signature: if the map changed (generator code or admin numbers), saved cells point at the wrong blocks, so dug cells reset and every
// placed light goes back to the family (returns their block ids). The first visit only signs (review 2026-12-17)
export function rekey(st, sig){ let back = [];
  if (st.sig && st.sig !== sig){ back = st.lit.map(l => l[3]); st.dug = {}; st.lit = []; }
  st.sig = sig; return back; }

// bats come back once a day (they drop coal): ids are 'floor:index'
export function batDown(st, id, date){ if (!st.bats || st.bats.date !== date) st.bats = { date, k: [] }; if (!st.bats.k.includes(id)) st.bats.k.push(id); }
export const batsLeft = (st, ids, date) => st.bats && st.bats.date === date ? ids.filter(i => !st.bats.k.includes(i)) : ids.slice();

// a cell was dug: coal remembers the date (it grows back), anything else is open for good (0)
export function recordDig(st, key, cell, date){ st.dug[key] = cell === 'coal_ore' ? date : 0; }

// at the visit's start: the coal keys that grow back today (not while a light or something else sits in the hole)
export function regrow(st, today, nights, occupied = () => false){ const back = [];
  for (const [k, d] of Object.entries(st.dug)) if (d && daysBetween(d, today) >= nights && !occupied(k)){ back.push(k); delete st.dug[k]; }
  return back; }

export const powered = (st, today) => st.power === today;
export function powerUp(st, today){ if (st.power === today) return false; st.power = today; return true; }
