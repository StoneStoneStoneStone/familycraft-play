import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function readGlb(path) {
  const file = readFileSync(path);
  assert.equal(file.toString('ascii', 0, 4), 'glTF');
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
}

test('Bone Bud is one grounded Rig_Medium skinned mesh with orange emissive eyes', () => {
  const model = readGlb('assets/free/dungeon/bonebud.glb');
  const limbBones = ['upperleg', 'lowerleg', 'foot', 'toes', 'upperarm', 'lowerarm', 'wrist', 'hand', 'handslot'];
  const rigBones = ['root', 'hips', 'spine', 'chest', 'head', ...limbBones.flatMap(bone => [`${bone}.l`, `${bone}.r`])];
  assert.equal(model.meshes.length, 1);
  assert.equal(model.skins.length, 1);
  assert.deepEqual(model.skins[0].joints.map(index => model.nodes[index].name).sort(), rigBones.sort());
  const meshNode = model.nodes.find(node => node.mesh === 0);
  assert.equal(meshNode.skin, 0);
  const root = model.nodes.find(node => node.name === 'root');
  assert.ok(root.translation.every(value => Math.abs(value) < 0.001));
  const positions = model.meshes[0].primitives.map(p => model.accessors[p.attributes.POSITION]);
  assert.ok(Math.abs(Math.min(...positions.map(p => p.min[1]))) < 0.001);
  assert.ok(Math.abs(Math.max(...positions.map(p => p.max[1])) - 1.6) < 0.02);
  const eyes = model.materials.find(material => material.name === 'Orange eyes');
  function linear(value) {
    return ((value / 255 + 0.055) / 1.055) ** 2.4;
  }
  eyes.emissiveFactor.forEach((channel, i) => {
    assert.ok(Math.abs(channel - linear([255, 154, 46][i])) < 0.00001);
  });
});

test('Bone Bud exports rigid charcoal joints, hip geometry and head-weighted teeth', () => {
  const path = 'assets/free/dungeon/bonebud.glb';
  const model = readGlb(path);
  const file = readFileSync(path);
  const binaryStart = 28 + file.readUInt32LE(12);
  const joints = model.skins[0].joints.map(index => model.nodes[index].name);

  function rigidBones(materialName) {
    const primitive = model.meshes[0].primitives.find(p => model.materials[p.material].name === materialName);
    assert.ok(primitive, `Missing ${materialName} geometry`);
    const jointAccessor = model.accessors[primitive.attributes.JOINTS_0];
    const weightAccessor = model.accessors[primitive.attributes.WEIGHTS_0];
    const jointView = model.bufferViews[jointAccessor.bufferView];
    const weightView = model.bufferViews[weightAccessor.bufferView];
    const jointSize = jointAccessor.componentType === 5121 ? 1 : 2;
    const bones = new Set();
    assert.equal(weightAccessor.componentType, 5126);
    for (let i = 0; i < jointAccessor.count; i++) {
      const j = binaryStart + (jointView.byteOffset ?? 0) + (jointAccessor.byteOffset ?? 0)
        + i * (jointView.byteStride ?? 4 * jointSize);
      const w = binaryStart + (weightView.byteOffset ?? 0) + (weightAccessor.byteOffset ?? 0)
        + i * (weightView.byteStride ?? 16);
      assert.deepEqual([0, 4, 8, 12].map(offset => file.readFloatLE(w + offset)), [1, 0, 0, 0]);
      bones.add(joints[jointSize === 1 ? file.readUInt8(j) : file.readUInt16LE(j)]);
    }
    return [...bones].sort();
  }

  assert.deepEqual(rigidBones('Charcoal joints'),
    ['head', 'chest', 'spine', 'upperarm.l', 'upperarm.r', 'lowerarm.l', 'lowerarm.r'].sort());
  assert.deepEqual(rigidBones('Dark grey rope'), ['hips']);
  assert.deepEqual(rigidBones('Cream pelvis'), ['hips']);
  assert.deepEqual(rigidBones('Rounded teeth'), ['head']);
});
