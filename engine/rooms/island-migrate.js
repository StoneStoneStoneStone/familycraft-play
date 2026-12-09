// Island v5 -> v6 save migration (owner 2026-12-09: the island grew to 104 x 104 for the monster zones, design/zones).
// v6 added 8 rows of sea and volcano on the north and 8 columns on the east, so every v5 cell (x, z) is v6 cell (x, z + 8).
// A v5 save keeps everything the family built: the fresh v6 island is laid first, then each saved v5 column is copied over its v6 cell,
// except where the ground itself changed (the volcano, the corn field, the wider shallow creek, and 4 cells around them), which stay fresh.
// Pure functions: tests/island-v6-migrate.test.mjs runs them in node.
import { V5 } from './island-layout.js';

const DZ = V5.dz;
// world units: v5 cell c sat at c - 47.5; v6 cell c sits at c - 51.5; so x moves -4 and z (+8 cells) moves +4
export const shiftWorld = (x, z, N5 = V5.size, N6 = 104) => [x + (N5 - 1) / 2 - (N6 - 1) / 2, z + DZ + (N5 - 1) / 2 - (N6 - 1) / 2];
const rekey = (k, iz) => { const a = k.split(',').map(Number); a[iz] += DZ; return a.join(','); };

// the saved room object as game.js reads it (rv 4) -> the same object for v6 (rv 5), with the old world kept aside for overlayV5
export function migrateSave(saved, ver6 = 5){
  if (!saved || saved.rv !== 4) return saved;
  const out = { ...saved, rv: ver6, v5world: saved.world }; delete out.world;
  if (saved.player){ const [x, z] = shiftWorld(saved.player.x, saved.player.z); out.player = { ...saved.player, x, z }; }
  if (Array.isArray(saved.drops)) out.drops = saved.drops.map(d => { const [x, z] = shiftWorld(d[2], d[4]); return [d[0], d[1], x, d[3], z]; });
  if (saved.farm) out.farm = { crops: (saved.farm.crops || []).map(([x, y, z, ...r]) => [x, y, z + DZ, ...r]), wet: (saved.farm.wet || []).map(([k, v]) => [rekey(k, 2), v]) };
  if (saved.regrow) out.regrow = Object.fromEntries(Object.entries(saved.regrow).map(([k, v]) => [rekey(k, 1), v]));
  return out;
}
// lay the saved v5 blocks (run-length cells, 96 x 22 x 96) into a fresh v6 world; columns marked by changed() keep the fresh ground
export function overlayV5(cells6, N6, H6, rle, changed = V5.changed()){
  const N5 = V5.size, H5 = V5.height, old = new Uint8Array(N5 * N5 * H5);
  let i = 0; for (let k = 0; k < rle.length; k += 2){ old.fill(rle[k], i, i + rle[k + 1]); i += rle[k + 1]; }
  let copied = 0;
  for (let z = 0; z < N5; z++) for (let x = 0; x < N5; x++){
    const z6 = z + DZ; if (changed[z6 * N6 + x]) continue; copied++;
    for (let y = 0; y < H6; y++) cells6[(y * N6 + z6) * N6 + x] = y < H5 ? old[(y * N5 + z) * N5 + x] : 0;
  }
  return copied;
}
