// The skull island (32 x 32 cells), reached by boat from the home island. Pure data and maths: no three.js, no DOM, so node can test it
// (tests/skull-layout.test.mjs). Shapes from design/island-v5/island-design.md "Skull island and landing". Cells are (x, z); north is -z.
// skullTop(x, z) is the land height in blocks: 0 = open sea, 1 = a lagoon bed under water, 2+ = dry land.

export const SKULL = {
  size: 32, sea: 0,
  landing: [11, 27], landingRect: [9, 13, 26, 29],
  route: [[10, 28], [10, 22], [8, 22], [8, 16], [6, 16], [6, 11]],
  arch: [6, 9], forecourt: [6, 11],
  coin: [8, 21], shell: [7, 15],
  boat: [16, 27]   /* the family boat moors east of the landing, stern against the beach, so the camera behind a player on the landing sees open sea (deck cells x14-18, z27-28) */
};

const inEllipse = (x, z, cx, cz, rx, rz) => ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 <= 1;
const side = (ax, az, bx, bz, x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
function inTriangle(x, z, a, b, c){ const d1 = side(...a, ...b, x, z), d2 = side(...b, ...c, x, z), d3 = side(...c, ...a, x, z);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); }
const inRect = (x, z, [x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

function jaw(x, z){ if (x < 8 || x > 23 || z < 17 || z > 25) return false;
  if ((x === 8 || x === 23) && z >= 24) return false; if ((x === 9 || x === 22) && z === 25) return false; return true; }   /* bottom corners trimmed */
const notch = (x, z) => z >= 24 && z <= 25 && (x === 11 || x === 15 || x === 19);
const lagoon = (x, z) => inEllipse(x, z, 11, 12, 3, 2) || inEllipse(x, z, 21, 12, 3, 2) || inTriangle(x, z, [16, 14], [14, 17], [18, 17]);

export function skullTop(x, z){
  if (x < 0 || z < 0 || x >= SKULL.size || z >= SKULL.size) return 0;
  if (inRect(x, z, SKULL.landingRect)) return 2;
  if (notch(x, z)) return 0;
  const cranium = inEllipse(x, z, 16, 12, 12, 9);
  if (cranium && lagoon(x, z)) return 1;
  let t = 0;
  if (cranium) t = z <= 5 ? 7 : z === 6 ? 6 : 5;   /* the brow along the north, with a softer step down */
  if (inEllipse(x, z, 8, 17, 4, 4) || inEllipse(x, z, 23, 17, 4, 4)) t = Math.max(t, 4);
  if (jaw(x, z)) t = Math.max(t, 3);
  return t;
}

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const onRoute = (x, z) => SKULL.route.some(([rx, rz], i) => { const n = SKULL.route[i + 1]; if (!n) return rx === x && rz === z;
  return x >= Math.min(rx, n[0]) && x <= Math.max(rx, n[0]) && z >= Math.min(rz, n[1]) && z <= Math.max(rz, n[1]); });

export function skullKind(x, z){
  const t = skullTop(x, z);
  if (t === 0) return 'sea';
  if (t === 1) return 'lagoon';
  if (inRect(x, z, SKULL.landingRect)) return 'beach';
  if (z >= 24 && jaw(x, z)) return 'tooth';
  if (!onRoute(x, z) && hash(x, z) < .22) return 'grass';   /* sparse wind-bent grass on the pale limestone */
  return 'rock';
}
export const skullOnRoute = onRoute;
