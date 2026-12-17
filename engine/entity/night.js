// Night hunters: the plain rules (no three.js, so tests/night.test.mjs runs them in node).
// Owner 2026-12-16 (docs/superpowers/specs/2026-12-16-night-hunters-design.md): from 21:00 to 04:30 skeletons come looking
// for the players; how many, how tough and how often follow the Settings mode (off / easy / normal / hard); all numbers in TUNING.night.

export const MODES = ['off', 'easy', 'normal', 'hard'];
const KEYS = { per: 'Per', max: 'Max', every: 'Every', hp: 'Hp', atk: 'Atk', atkEvery: 'AtkEvery', speed: 'Speed', big: 'Big', sight: 'Sight', mobSpeed: 'MobSpeed', mobAtk: 'MobAtk', loot: 'Loot' };

/* the player (from a list of { id, x, y, z }) nearest to pos on the ground; { p: null, d: Infinity } when nobody is there */
export function nearest(pos, players){ let p = null, d = Infinity;
  for (const q of players){ const e = Math.hypot(q.x - pos.x, q.z - pos.z); if (e < d){ d = e; p = q; } } return { p, d }; }

/* is island hour h inside the hunting hours from..to (wrapping past midnight)? */
export function huntHour(h, from, to){ return from > to ? h >= from || h < to : h >= from && h < to; }

/* the numbers of one mode, read from the flat TUNING.night keys (easyHp, normalPer...); Hard only while T.hardOn (it needs doors) */
export function modeOf(name, T){ if (!MODES.includes(name) || (name === 'hard' && !T.hardOn)) name = 'normal';
  const m = { name }; for (const [k, s] of Object.entries(KEYS)) m[k] = T[name + s] ?? 0; return m; }

/* which player still needs a hunter: each player has m.per of their own, the room at most m.max; hunters = [{ target: playerId }] */
export function needHunter(players, hunters, m){ if (!(m.per > 0) || hunters.length >= m.max) return null;
  for (const p of players) if (hunters.filter(h => h.target === p.id).length < m.per) return p.id; return null; }

/* a hunter never appears within homeSafe cells of home (it may still walk there) */
export function okSpawn(at, home, homeSafe){ return Math.hypot(at.x - home[0], at.z - home[1]) >= homeSafe; }

/* what a beaten hunter leaves: [[itemId, n], ...]; 'card_nightbone' means the night card (the caller adds it to the card book).
   lootK (Hard 1.5) multiplies the counts, never the chances. */
export function rollLoot(big, lootK, rnd, T){ const out = [], P = big ? 'big' : '', n = (lo, hi) => Math.ceil((lo + Math.floor(rnd() * (hi - lo + 1))) * lootK);
  const ch = k => T[P ? P + k : k[0].toLowerCase() + k.slice(1)];
  if (big || rnd() < T.boneChance) out.push(['bone', n(T[P ? 'bigBoneMin' : 'boneMin'], T[P ? 'bigBoneMax' : 'boneMax'])]);
  if (big || rnd() < T.coinChance) out.push(['coin', n(T[P ? 'bigCoinMin' : 'coinMin'], T[P ? 'bigCoinMax' : 'coinMax'])]);
  if (rnd() < ch('BundleChance')) out.push(['bone_bundle', 1]);
  if (rnd() < ch('CardChance')) out.push(['card_nightbone', 1]);
  return out; }
