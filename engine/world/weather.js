// Rainy days (owner 2026-12-17): a pure function of the island day number, so the host and every guest agree
// without a new network message (the host already sends the day). A day rains when its roll is under the chance
// and the day before did not roll rain, so two rainy days never come in a row. Numbers: TUNING.rain.
export const roll = d => { let h = (Math.imul(d | 0, 2654435761) ^ 0x5bd1e995) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rainy = (d, C) => d >= (C.firstDay ?? 2) && roll(d) < C.chance && !(roll(d - 1) < C.chance);
