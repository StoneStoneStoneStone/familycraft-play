// Placeable lights (owner 2026-12-15, recipes approved): the family carries them into the mine and sets them down, like a block game.
// Pure rules, no browser: how a light mounts on the face it was placed against, and which few lights get a real light source
// (a fixed pool, so the number of lights in the scene never changes and nothing recompiles).
// power / dist / color are defaults; TUNING.lights overrides them (admin.html).
export const LIGHT_KINDS = {
  torch:    { color: '#FFB35C', power: 2.6, dist: 8,  wall: true,  ceiling: false, flicker: .18 },
  lantern:  { color: '#FFC870', power: 3,   dist: 9,  wall: false, ceiling: true,  flicker: .05 },
  campfire: { color: '#FF9A3C', power: 3.6, dist: 10, wall: false, ceiling: false, flicker: .25 },
  candle:   { color: '#FFD890', power: 1.4, dist: 5,  wall: false, ceiling: false, flicker: .12 }
};
// n = the aimed face's normal (the light sits in the cell on that side). Side faces mount on the wall (facing out along n) when the kind allows,
// the underside of a block hangs a lantern, everything else stands on the floor.
export function mountOf(kind, n){
  const K = LIGHT_KINDS[kind] || {}, [x, y, z] = Array.isArray(n) ? n : [0, 1, 0];
  if (y < 0) return K.ceiling ? { on: 'ceiling', yaw: 0 } : { on: 'floor', yaw: 0 };
  if (y === 0 && (x || z) && K.wall) return { on: 'wall', yaw: Math.atan2(x, z) };
  return { on: 'floor', yaw: 0 };
}
// the k lights closest to p (squared distance), nearest first
export function nearest(list, p, k){
  return list.map(l => [l, (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, Math.max(0, k)).map(e => e[0]);
}
