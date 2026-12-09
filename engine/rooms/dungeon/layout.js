// Inclusive voxel footprints. Door cells bridge the single-cell walls between rooms.
export const SIZE = 56, HEIGHT = 10, FLOOR = 2, ROOF = HEIGHT - 1;
export const SPAWN = [20, 9], BOSS = [20, 44], BOSS_RADIUS = 10;
export const LEVER = [22, 28], KEY = [29, 29];
export const KEY_PLATE = [27, 29], KEY_PEDESTAL = [30, 26];
export const KEY_BANNERS = [[26, 25], [31, 25]], KEY_CANDLES = [[26, 26], [31, 26]];

export const ROOMS = [
  { id: 'mouth', box: [16, 2, 24, 11], door: 'mouth' },
  { id: 'm1', box: [16, 13, 24, 23], door: 'm1' },
  { id: 'm2', box: [2, 25, 11, 32], door: 'm2' },
  { id: 'lever', box: [16, 25, 24, 32], door: 'bigDoor' },
  { id: 'chest', box: [26, 14, 32, 22], door: 'chest' },
  { id: 'key', box: [26, 25, 32, 32], door: 'key' },
  { id: 'boss', box: [BOSS[0] - BOSS_RADIUS, BOSS[1] - BOSS_RADIUS,
    BOSS[0] + BOSS_RADIUS, BOSS[1] + BOSS_RADIUS], door: 'bigDoor' }
];

export const DOORS = [
  { id: 'mouth', at: [20, 12], axis: 'z', joins: ['mouth', 'm1'], open: true },
  { id: 'm1', at: [15, 18], axis: 'x', joins: ['m1', 'm2'] },
  { id: 'm2', at: [12, 28], axis: 'x', joins: ['m2', 'lever'] },
  { id: 'chest', at: [25, 18], axis: 'x', joins: ['m1', 'chest'] },
  { id: 'key', at: [25, 29], axis: 'x', joins: ['lever', 'key'] },
  { id: 'bigDoor', at: [20, 33], axis: 'z', joins: ['lever', 'boss'] }
];

export function contains({ id, box: [x0, z0, x1, z1] }, x, z){
  // Continue the three-cell-wide gate into the circular footprint.
  const bossEntry = z === BOSS[1] - BOSS_RADIUS && Math.abs(x - BOSS[0]) <= 1;
  return x >= x0 && x <= x1 && z >= z0 && z <= z1 &&
    (id !== 'boss' || bossEntry || Math.hypot(x - BOSS[0], z - BOSS[1]) <= BOSS_RADIUS);
}

export function doorFootprint({ at: [x, z], axis }){
  return [-1, 0, 1].map(i => axis === 'z' ? [x + i, z] : [x, z + i]);
}

// The bend and the lever connector share the same three-cell width as the gates.
const corridors = [[5, 17, 14, 19], [5, 20, 7, 24], [13, 27, 15, 29]];

export function footprint(){
  const walkable = new Set();
  for (const room of ROOMS){
    const [x0, z0, x1, z1] = room.box;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++)
      if (contains(room, x, z)) walkable.add(z * SIZE + x);
  }
  for (const [x0, z0, x1, z1] of corridors)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) walkable.add(z * SIZE + x);
  for (const door of DOORS)
    for (const [x, z] of doorFootprint(door)) walkable.add(z * SIZE + x);
  return (x, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE && walkable.has(z * SIZE + x);
}

export function dungeonStyle(search){
  const query = new URLSearchParams(search);
  const style = query.get('style');
  return query.has('debug') && (style === 'kit' || style === 'hybrid') ? style : 'voxel';
}
