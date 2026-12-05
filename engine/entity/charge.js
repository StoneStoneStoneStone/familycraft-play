// Charge swing rules (pure logic, no three.js): hold the dig button to wind up, release to strike (spec 2026-12-03-charge-swing-design).
import { TUNING } from '../data/tuning.js';
const clampLv = n => Math.max(0, Math.min(3, Math.floor(Number(n) || 0)));
// 0 below l1; then 1, 2, 3 as the hold passes l1, l2, l3; never above maxLevel
export function levelAt(heldSec, maxLevel){ const C = TUNING.charge, lv = heldSec >= C.l3 ? 3 : heldSec >= C.l2 ? 2 : heldSec >= C.l1 ? 1 : 0; return Math.min(lv, clampLv(maxLevel)); }
// highest charge level the held item reaches: tools, swords and watering cans by material (owner 2026-12-05), everything else 0
export function maxLevelFor(item){ if (!item || !(item.tool || item.kind === 'sword' || item.farm === 'water')) return 0; return clampLv(TUNING.charge.tierMax[item.mat || 'wood'] ?? 1); }
// cells one charged swing reaches: level 0/1 the target; 2 the target and two more straight ahead; 3 a 3x3 on the target's layer, one cell ahead
export function cellsFor(t, face, level){ const dx = Math.abs(Math.sin(face)) > Math.abs(Math.cos(face)) ? Math.sign(Math.sin(face)) : 0, dz = dx ? 0 : Math.sign(Math.cos(face)) || 1, out = [{ x: t.x, y: t.y, z: t.z }];
  if (level === 2) for (let k = 1; k <= 2; k++) out.push({ x: t.x + dx * k, y: t.y, z: t.z + dz * k });
  if (level >= 3){ const cx = t.x + dx, cz = t.z + dz; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++){ const x = cx + a, z = cz + b; if (x !== t.x || z !== t.z) out.push({ x, y: t.y, z }); } }
  return out; }
