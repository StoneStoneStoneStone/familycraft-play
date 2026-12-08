// Inclusive voxel footprints. Door cells bridge the single-cell walls between rooms.
export const SIZE = 56, HEIGHT = 10, FLOOR = 2, ROOF = HEIGHT - 1;
export const SPAWN = [20, 9], BOSS = [20, 44], BOSS_RADIUS = 10;
export const LEVER = [22, 28], KEY = [29, 29];

export const ROOMS = [
  { id: 'mouth', box: [16, 2, 24, 11], door: 'mouth' },
  { id: 'm1', box: [16, 13, 24, 23], door: 'm1' },
  { id: 'lever', box: [16, 25, 24, 32], door: 'bigDoor' },
  { id: 'chest', box: [26, 14, 32, 22], door: 'chest' },
  { id: 'key', box: [26, 25, 32, 32], door: 'key' },
  { id: 'boss', box: [BOSS[0] - BOSS_RADIUS, BOSS[1] - BOSS_RADIUS,
    BOSS[0] + BOSS_RADIUS, BOSS[1] + BOSS_RADIUS], door: 'bigDoor' }
];

export const DOORS = [
  { id: 'mouth', at: [20, 12], axis: 'z', joins: ['mouth', 'm1'], open: true },
  { id: 'm1', at: [20, 24], axis: 'z', joins: ['m1', 'lever'] },
  { id: 'chest', at: [25, 18], axis: 'x', joins: ['m1', 'chest'], open: true },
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

export function footprint(){
  const walkable = new Set();
  for (const room of ROOMS){
    const [x0, z0, x1, z1] = room.box;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++)
      if (contains(room, x, z)) walkable.add(z * SIZE + x);
  }
  for (const door of DOORS)
    for (const [x, z] of doorFootprint(door)) walkable.add(z * SIZE + x);
  return (x, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE && walkable.has(z * SIZE + x);
}
