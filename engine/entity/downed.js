// Downed + revive: plain rules, times in seconds from impact, including the daze.
export function fall(friends, T){
  const hadCompany = friends.length > 0;
  const left = !hadCompany ? T.soloSec : friends.some(p => !p.down) ? T.waitSec : Math.min(T.waitSec, T.allDownSec);
  return { phase: 'daze', elapsed: 0, left, helper: null, held: 0, graceLeft: 0, hadCompany }; }

export function canHelp(a, b, T){
  return a.id !== b.id && a.room === b.room && !a.down && !!b.down && Math.hypot(a.x - b.x, a.z - b.z) <= T.helpRange; }

const EPS = 1e-9;   // frame-sized steps can round an exact finish past the deadline

/* helpers are eligible held ids in arrival order. Keep one clock even if the order changes. */
export function stepDown(s, dt, { friends, helpers, getUp }, T){
  if (s.phase === 'self' || s.phase === 'revived') return s;
  const hadCompany = s.hadCompany || friends.length > 0;
  const left = hadCompany && !friends.some(p => !p.down) ? Math.min(s.left, T.allDownSec) : s.left;
  const continuing = s.helper != null && helpers.includes(s.helper);
  const helper = continuing ? s.helper : left > 0 ? helpers[0] ?? null : null;
  const held = continuing ? s.held : 0;
  const finish = helper == null ? Infinity : Math.max(0, T.holdSec - held);
  // Only the hold already underway at expiry gets the extra time.
  const limit = helper == null ? left : s.phase === 'grace' ? s.graceLeft : left + T.holdGrace;
  const choice = getUp ? Math.max(0, T.dazeSec - s.elapsed) : Infinity;
  const end = Math.min(limit, choice), advance = Math.min(dt, finish, end);
  const elapsed = s.elapsed + advance;
  const phase = finish <= advance + EPS ? 'revived' : end <= advance + EPS ? 'self' :
    advance + EPS >= left ? 'grace' : elapsed + EPS >= T.dazeSec ? 'wait' : 'daze';
  return { phase, elapsed, left: left > advance + EPS ? left - advance : 0, helper, held: phase === 'revived' ? T.holdSec : helper == null ? 0 : held + advance,
    graceLeft: phase === 'grace' ? limit - advance : 0, hadCompany }; }

export function getUpSpot(room, player){
  if (room.id !== 'mine' && player.bed?.room === room.id) return [...player.bed.at];
  // The warp pad (home sets room.warpSpawn), except in the mine; a bed saved later wins, a warp save clears the bed (home.js onSave).
  return [...(room.id !== 'mine' && room.warpSpawn || room.spawn)]; }

/* isDry checks bounds and safe ground. Ascending x then z settles equal distances. */
export function nearestBank(cx, cz, isDry, T){
  const r = Math.floor(T.bankCells); let best = Infinity, bank = null;
  for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++){
    const d = (x - cx) ** 2 + (z - cz) ** 2;
    if (d <= T.bankCells ** 2 && d < best && isDry(x, z)){ best = d; bank = [x, z]; } }
  return bank; }

/* A tool's mat describes what it is made of. Only food and supplies go into a pouch. */
export function pouchable(it){
  if (!it || it.quest || it.tool || it.melee || it.dur != null || it.line === 'can' ||
      it.kind === 'sword' || it.kind === 'rod' || it.id === 'hand' || it.id === 'coin') return false;
  return !!it.food || it.kind === 'mat' || it.icon === 'ore' || (it.place != null && it.stack > 1) ||
    ['plant', 'fert', 'grow'].includes(it.farm) || ['gel', 'straw', 'rope', 'battery_small'].includes(it.id); }

export function splitBag(slots, items){
  const moved = [];
  const kept = slots.map(s => {
    if (!s || !pouchable(items[s.id])) return s && { ...s };
    moved.push({ id: s.id, n: s.n }); return null; });
  return { slots: kept, items: moved }; }
