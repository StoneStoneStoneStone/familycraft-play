// Build pieces (night hunters Part 2, owner pick A "cozy cottage" 2026-12-17, design/night-hunters/part2): door, lattice window,
// fence and gate are ordinary block cells, so saving and co-op ('blk') carry them like any block. Which way a piece faces and
// whether a door/gate is open live in the block id itself. No three.js here (node tests use it); engine/world/pieces.js draws them.
//   door  : 2 cells (lower + upper), 4 facings, open/closed     gate  : 1 cell, 4 facings, open/closed
//   window: 1 cell, 2 axes (always solid, see-through)          fence : 1 cell (its rails follow its neighbours)
// Facing f: the piece's plane runs along local x; f turns it by f x 90 degrees (f even = plane along world x, odd = along world z).
// Closed doors, gates, windows and fences are solid; an open door or gate is not. Fences and closed gates also block the cell
// above them for walking (1.5 blocks tall: nobody jumps over), see World.boxHits.

export const PIECE_DEFS = [];
const add = (id, piece, solid, drop, tall = false) => PIECE_DEFS.push({ id, piece, solid, tool: 'axe', hard: piece.kind === 'fence' ? 1.5 : 2, drop, tall, see: true });
for (const upper of [0, 1]) for (const open of [0, 1]) for (let f = 0; f < 4; f++) add(`door_${upper ? 'u' : 'l'}${open ? 'o' : 'c'}${f}`, { kind: 'door', f, open: !!open, upper: !!upper }, !open, 'door');
for (const open of [0, 1]) for (let f = 0; f < 4; f++) add(`gate_${open ? 'o' : 'c'}${f}`, { kind: 'gate', f, open: !!open, upper: false }, !open, 'gate', !open);
for (let f = 0; f < 2; f++) add(`window_${f}`, { kind: 'window', f, open: false, upper: false }, true, 'window');
add('fence', { kind: 'fence', f: 0, open: false, upper: false }, true, 'fence', true);

/* the block id string of a piece state (look up its index with BLOCK[...]) */
export function pieceName(kind, f = 0, open = false, upper = false){
  if (kind === 'door') return `door_${upper ? 'u' : 'l'}${open ? 'o' : 'c'}${f & 3}`;
  if (kind === 'gate') return `gate_${open ? 'o' : 'c'}${f & 3}`;
  if (kind === 'window') return `window_${f & 1}`;
  return 'fence'; }

/* which way a piece should face for a player looking along angle a (radians, 0 = +z, like Player.face): its plane across the look, front (normalOf) toward the player */
export function facingFor(a){ const sx = Math.sin(a), cz = Math.cos(a); return Math.abs(cz) >= Math.abs(sx) ? (cz > 0 ? 2 : 0) : (sx > 0 ? 1 : 3); }

/* the outward normal of a piece plane for facing f (local +z turned by f x 90 deg) */
export function normalOf(f){ return [[0, 1], [-1, 0], [0, -1], [1, 0]][f & 3]; }

export const ROT = f => -(f & 3) * Math.PI / 2;   /* a model's y rotation for facing f (local +z becomes normalOf(f)) */
