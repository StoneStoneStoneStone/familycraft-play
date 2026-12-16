// Crop harvest (spec docs/superpowers/specs/2026-12-16-crop-harvest-design.md, owner picks 2026-12-16): ONE resolver says what the
// main button does at the aimed cell, and every path (button, use, dig, charged dig) asks it, so a pickaxe can never cut corn.
//   sickle crops (corn, water spinach) need a sickle; hand crops (carrot, tomato) are picked by hand with anything held;
//   a giant crop opens the pull bar (Task 3); a fruit-tree trunk shakes (Task 4) with anything but an axe.
// Reaping is host-authoritative: a guest only asks (net 'reap'); the host checks each cell once and the produce is addressed
// to whoever reaped it (drops.spawn ..., { to }), so it flies to them and only they can pick it up.
import { CROPS } from './farm.js';
import { ITEMS, sickleCells } from '../items/items.js';

export const cutOf = type => CROPS[type]?.cut || 'hand';
const NONE = Object.freeze({ kind: null });

/* what the main button does at cell t (default: the player's aim) with the held item */
export function harvestAction(player, t = player.target){
  const g = player.g, it = g.inv.item, F = g.farm; if (!t) return NONE;
  if (it.tool !== 'axe' && g.room?.fruitTrees?.isTrunk?.(t.x, t.y, t.z)) return { kind: 'shake', tree: [t.x, t.y, t.z] };
  const c = F.at(t.x, t.y, t.z); if (!c || !F.ripe(c)) return NONE;
  const cells = [[t.x, t.y, t.z]];
  if (c.giant) return { kind: 'giant', cells };
  if (cutOf(c.type) === 'sickle') return { kind: it.tool === 'sickle' ? 'sickle' : 'need_sickle', cells };
  return { kind: 'hand', cells };
}

/* a cell that digging must leave alone: a giant plot (ripe or not) or a ripe crop (only the resolver harvests those) */
export function keepCell(g, x, y, z){ const c = g.farm.at(x, y, z); return !!c && (!!c.giant || g.farm.ripe(c)); }

/* the host resolves one reap request: each cell once, only ripe crops of the matching cut, never a giant; `by` gets the produce */
/* a guest's request (Task 1 review): the guest must be known, stand within reach of every cell it asks for (the row length + 2 cells)
   and, for a row cut, hold a sickle in its last state message; it gets at most its sickle's row length (1 for a hand pull) */
export function resolveReap(g, { kind, cells, by }){
  if ((kind !== 'hand' && kind !== 'sickle') || !Array.isArray(cells)) return 0;
  let max = 32, near = null;
  if (by && by !== g.net.id){ const r = g.net.remotes.get(by), held = ITEMS[r?.s?.h]; if (!r?.pos) return 0;
    if (kind === 'sickle' && held?.tool !== 'sickle') return 0;
    max = kind === 'sickle' ? sickleCells(held) : 1; const reach = max + 2, W = g.world;
    near = (x, y, z) => { const c = W.center(x, y, z); return Math.hypot(c.x - r.pos.x, c.z - r.pos.z) <= reach && Math.abs(c.y - r.pos.y) < 3; }; }
  const F = g.farm, seen = new Set(); let n = 0;
  for (const cell of cells.slice(0, max)){
    if (!Array.isArray(cell)) continue; const [x, y, z] = cell.map(v => Number.isInteger(v) ? v : NaN), k = x + ',' + y + ',' + z;
    if (seen.has(k) || ![x, y, z].every(Number.isFinite)) continue; seen.add(k);
    if (near && !near(x, y, z)) continue;
    const c = F.at(x, y, z); if (!c || !F.ripe(c) || c.giant || cutOf(c.type) !== kind) continue;
    g.player.harvest(c, by); n++;
  }
  return n;
}

/* the row one sickle swing cuts: from the aimed cell straight ahead along the facing axis, nearest first; other crops in the row
   (unripe, a hand crop, a giant) are stepped over, a cell with no crop ends the row; at most n cells are returned */
export function sickleRow(g, t, face, n){
  const F = g.farm, dx = Math.abs(Math.sin(face)) > Math.abs(Math.cos(face)) ? Math.sign(Math.sin(face)) : 0, dz = dx ? 0 : Math.sign(Math.cos(face)) || 1, out = [];
  for (let i = 0, y = t.y; i < 32 && out.length < n; i++){ const x = t.x + dx * i, z = t.z + dz * i;
    const yy = [y, y + 1, y - 1].find(v => F.at(x, v, z)); if (yy === undefined) break; y = yy;   /* follows a gentle slope one step up or down */
    const c = F.at(x, y, z); if (F.ripe(c) && !c.giant && cutOf(c.type) === 'sickle') out.push([x, y, z]); }
  return out;
}
