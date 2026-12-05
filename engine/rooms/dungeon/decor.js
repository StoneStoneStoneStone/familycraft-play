import * as THREE from 'three';
import { FLOOR, BOSS, BOSS_RADIUS } from './layout.js';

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
    ['barrel_large', 16.08, 13.93], ['shelf_small_candles', 15.51, 18.3, 1.4, quarter]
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
    ['crates_stacked', 26.05, 31.94], ['barrel_large', 32.08, 32.1],
    ['banner_patternA_red', 28.3, 32.62, 1.05, back],
    ['banner_patternA_yellow', 30.1, 32.62, 1.05, back],
    ['shelf_small_candles', 26.45, 32.48, 1.35, back],
    ['keyring_hanging', 32.38, 29, 1.82, -quarter],
    ['sword_shield', 32.44, 30.65, 1.65, -quarter],
    ['trunk_medium_A', 32.26, 28.1], ['barrel_small_stack', 32.23, 26.65, 0, -quarter]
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

export function loadDecor(room, pieces){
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
      prop.add(model);
      room.group.add(prop);
    }
  }
}
