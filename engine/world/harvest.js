// Crop harvest (spec docs/superpowers/specs/2026-12-16-crop-harvest-design.md, owner picks 2026-12-16): ONE resolver says what the
// main button does at the aimed cell, and every path (button, use, dig, charged dig) asks it, so a pickaxe can never cut corn.
//   sickle crops (corn, water spinach) need a sickle; hand crops (carrot, tomato) are picked by hand with anything held;
//   a giant crop opens the pull bar (Task 3); a fruit-tree trunk shakes (Task 4) with anything but an axe.
// Reaping is host-authoritative: a guest only asks (net 'reap'); the host checks each cell once and the produce is addressed
// to whoever reaped it (drops.spawn ..., { to }), so it flies to them and only they can pick it up.
import { CROPS } from './farm.js';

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
export function resolveReap(g, { kind, cells, by }){
  if ((kind !== 'hand' && kind !== 'sickle') || !Array.isArray(cells)) return 0;
  const F = g.farm, seen = new Set(); let n = 0;
  for (const cell of cells.slice(0, 32)){
    if (!Array.isArray(cell)) continue; const [x, y, z] = cell.map(v => Number.isInteger(v) ? v : NaN), k = x + ',' + y + ',' + z;
    if (seen.has(k) || ![x, y, z].every(Number.isFinite)) continue; seen.add(k);
    const c = F.at(x, y, z); if (!c || !F.ripe(c) || c.giant || cutOf(c.type) !== kind) continue;
    g.player.harvest(c, by); n++;
  }
  return n;
}
