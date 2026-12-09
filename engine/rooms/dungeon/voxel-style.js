import { Color, InstancedMesh, MeshStandardMaterial } from 'three';
import { BLOCK } from '../../world/voxel.js';
import { dungeonTextures } from './voxel-textures.js';
import { DOORS, FLOOR, doorFootprint } from './layout.js';

export function mountVoxelStyle(world, walk, style){
  const doorColumns = new Set(DOORS.flatMap(door => doorFootprint(door).map(cell => cell.join(','))));
  const jambs = new Set(DOORS.flatMap(({ at: [x, z], axis }) =>
    [-2, 2].map(offset => (axis === 'z' ? [x + offset, z] : [x, z + offset]).join(','))));
  const isDoor = (x, z) => doorColumns.has(x + ',' + z);
  const isJamb = (x, z) => jambs.has(x + ',' + z);
  const wallTop = FLOOR + 2;
  world.renderBlock = (x, y, z) => {
    if (y < FLOOR - 1 || y > FLOOR + 4 || !world.get(x, y, z)) return BLOCK.air;
    if (y === FLOOR - 1) return style === 'voxel' && walk(x, z) ? BLOCK.stone : BLOCK.air;
    // The doorway lintels and closed gates follow the existing door cells.
    if (isDoor(x, z) || isJamb(x, z)) return BLOCK.stone;
    if (y > wallTop) return BLOCK.air;
    return BLOCK.stone;
  };

  const materials = Object.fromEntries(Object.entries(dungeonTextures()).map(([name, map]) =>
    [name, new MeshStandardMaterial({ map, vertexColors: true, roughness: .88 })]));
  const surfaces = style === 'voxel' ? Object.keys(materials) : ['wall', 'crack', 'moss', 'cap', 'frame'];
  for (const name of surfaces){
    const side = materials[name];
    const top = name === 'floor' || name === 'floorAlt' ? side : materials.cap;
    const batch = new InstancedMesh(world.geos.square, [side, side, top, side, side, side], world.N ** 2);
    batch.name = 'Dungeon stone ' + name;
    batch.count = 0;
    batch.castShadow = batch.receiveShadow = true;
    batch.frustumCulled = false;
    world.meshes['dungeon_' + name] = batch;
    world.scene.add(batch);
  }

  const white = new Color(0xffffff);
  world.renderTint = () => white;
  world.renderBatch = (x, y, z, hash) => {
    if (y < FLOOR) return hash & 1 ? 'dungeon_floorAlt' : 'dungeon_floor';
    if (isJamb(x, z) || (isDoor(x, z) && y === FLOOR + 4)) return 'dungeon_frame';
    if (y === wallTop && !isDoor(x, z)) return 'dungeon_cap';
    const variant = hash % 16;
    if (variant === 0) return 'dungeon_crack';
    if (variant === 1) return 'dungeon_moss';
    return 'dungeon_wall';
  };
  world.dirty = true;
}
