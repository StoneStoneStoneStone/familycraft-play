import * as THREE from 'three';
import { tintProp } from './breakables.js';
import { FLOOR, BOSS, BOSS_RADIUS, KEY_BANNERS, KEY_CANDLES } from './layout.js';

// The exported 2-unit floor tile spans one voxel cell.
const SCALE = .5;
const quarter = Math.PI / 2;
// KayKit's export heights vary. Keep the table at .75 to its tabletop
// and leave the stacked crates at the base tile scale (1.07 high).
const propScales = {
  barrel_large: [.4, .4, .4],
  box_stacked: [.35, .35, .35],
  table_medium_decorated_A: [.5, .75, .5],
  trunk_medium_A: [.4, .4, .4],
  candle_triple: [.25, .25, .25],
  rubble_half: [.32, .32, .32]
};
const back = Math.PI; // The follow camera faces toward increasing z.
const placements = {
  mouth: [
    ['barrel_large', 16.1, 11.1], ['crates_stacked', 23.9, 10.92],
    ['banner_patternA_red', 17.8, 11.62, 1.05, back],
    ['banner_patternA_yellow', 22.2, 11.62, 1.05, back],
    ['sword_shield', 23.6, 11.44, 1.67, back],
    ['shelf_small_candles', 16.3, 11.48, 1.35, back],
    ['barrel_small_stack', 16, 8.2, 0, quarter],
    ['barrel_large', 24.1, 7.1], ['box_stacked', 24, 3.7]
  ],
  m1: [
    ['crates_stacked', 16.13, 22.92], ['barrel_large', 17.2, 23.12],
    ['box_stacked', 23.9, 22.83],
    ['banner_patternA_yellow', 17.8, 23.62, 1.1, back],
    ['banner_patternA_red', 22.25, 23.62, 1.1, back],
    ['sword_shield', 23.65, 23.45, 1.72, back],
    ['barrel_small_stack', 15.98, 15.8, 0, quarter],
    ['barrel_large', 16.08, 13.93], ['shelf_small_candles', 15.51, 20.15, 1.4, quarter]
  ],
  m2: [
    ['crates_stacked', 4, 27], ['box_stacked', 3, 26], ['barrel_large', 2.25, 29],
    ['barrel_small_stack', 2.35, 31.25, 0, quarter], ['box_stacked', 4, 31.75],
    ['barrel_large', 8, 31.9], ['crates_stacked', 10.65, 31.8],
    ['rubble_half', 10.6, 25.45]
  ],
  lever: [
    ['barrel_large', 16.05, 32.12], ['crates_stacked', 23.87, 31.98],
    ['banner_patternA_red', 17.65, 32.62, 1.06, back],
    ['banner_patternA_yellow', 22.45, 32.62, 1.06, back],
    ['shelf_small_candles', 16.25, 32.48, 1.38, back],
    ['shelf_small_candles', 15.52, 28.55, 1.58, quarter],
    ['candle_triple', 15.71, 28.72, 1.63, quarter],
    ['table_medium_decorated_A', 16.45, 30.15],
    ['candle_triple', 16.72, 30.51, .75]
  ],
  chest: [
    ['barrel_large', 25.95, 22.1], ['crates_stacked', 31.92, 21.94],
    ['banner_patternA_yellow', 28.8, 22.62, 1.05, back],
    ['sword_shield', 30.7, 22.44, 1.73, back],
    ['shelf_small_candles', 27.2, 22.48, 1.35, back],
    ['trunk_medium_A', 32.22, 18.25, 0, -quarter],
    ['coin_stack_small', 32.18, 17.72], ['coin_stack_small', 32.22, 18.25, .29],
    ['barrel_small_stack', 32.22, 15.5, 0, -quarter]
  ],
  key: [
    ...KEY_BANNERS.map(([x, z]) => ['banner_patternA_brown', x, z - .55, .95, 0]),
    ...KEY_CANDLES.map(([x, z]) => ['candle_triple', x, z])
  ],
  boss: [
    ['barrel_large', BOSS[0] - 2.55, BOSS[1] - 9.7],
    ['barrel_large', BOSS[0] + 2.55, BOSS[1] - 9.7],
    ['rubble_half', BOSS[0] - 8, BOSS[1] + 6.15, 0, -.92],
    ['rubble_half', BOSS[0] + 8, BOSS[1] + 6.15, 0, .92],
    ['rubble_half', BOSS[0] - 8, BOSS[1] - 6.15, 0, .92],
    ['rubble_half', BOSS[0] + 8, BOSS[1] - 6.15, 0, -.92],
    ['banner_patternA_red', BOSS[0] - 6, BOSS[1] + 8.62, 1.35, back],
    ['banner_patternA_yellow', BOSS[0] + 6, BOSS[1] + 8.62, 1.35, back],
    ['sword_shield', BOSS[0] - 3.2, BOSS[1] + 9.5, 1.78, back],
    ['shelf_small_candles', BOSS[0] + 3.2, BOSS[1] + 9.5, 1.45, back]
  ]
};

export function loadDecor(room, pieces, stone){
  const world = room.game.world;
  for (const [id, entries] of Object.entries(placements)){
    for (const [piece, x, z, height = 0, yaw = 0] of entries){
      if (id === 'boss' && Math.hypot(x - BOSS[0], z - BOSS[1]) < BOSS_RADIUS) continue;
      const prop = new THREE.Group();
      prop.name = 'Dungeon decor';
      prop.userData.room = id;
      prop.position.set(world.wx(x), FLOOR + height, world.wx(z));
      prop.rotation.y = yaw;
      const model = pieces[piece].clone();
      model.scale.set(...(propScales[piece] ?? [SCALE, SCALE, SCALE]));
      if (piece === 'rubble_half') model.position.x = -2 * model.scale.x; // The export pivots at one end.
      tintProp(model, stone, false);
      prop.add(model);
      room.group.add(prop);
    }
  }
}
