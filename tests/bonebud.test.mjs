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
  assert.ok((root.translation ?? [0, 0, 0]).every(value => Math.abs(value) < 0.001));
  const positions = model.meshes[0].primitives.map(p => model.accessors[p.attributes.POSITION]);
  assert.ok(Math.abs(Math.min(...positions.map(p => p.min[1]))) < 0.001);
  assert.ok(Math.abs(Math.max(...positions.map(p => p.max[1])) - 1.6) < 0.02);
  const eyes = model.materials.find(material => material.name === 'Orange eyes');
  function linear(value) {
    return ((value / 255 + 0.055) / 1.055) ** 2.4;
  }
  eyes.emissiveFactor.forEach((channel, i) => {
    assert.ok(Math.abs(channel - linear([255, 201, 77][i])) < 0.00001);
  });
});

test('Bone Bud B preserves the body texture and keeps both materials non-metallic', () => {
  const model = readGlb('assets/free/dungeon/bonebud.glb');
  assert.deepEqual(model.materials.map(m => m.name).sort(), ['Bone Bud B', 'Orange eyes']);
  for (const material of model.materials) assert.equal(material.pbrMetallicRoughness.metallicFactor, 0);
  const body = model.materials.find(m => m.name === 'Bone Bud B');
  assert.ok(model.textures[body.pbrMetallicRoughness.baseColorTexture.index]);
  assert.deepEqual(body.emissiveFactor ?? [0, 0, 0], [0, 0, 0]);
});

test('Bone Bud B keeps the legacy rest axes and rigid limb and eye weights', () => {
  const file = readFileSync('assets/free/dungeon/bonebud.glb');
  const model = readGlb('assets/free/dungeon/bonebud.glb');
  const previous = readGlb('assets/free/dungeon/bonebud-v1.glb');
  const joints = model.skins[0].joints.map(i => model.nodes[i]);
  for (const { name, rotation = [0, 0, 0, 1] } of joints) {
    const { rotation: original = [0, 0, 0, 1] } = previous.nodes.find(node => node.name === name);
    const dot = rotation.reduce((total, component, i) => total + component * original[i], 0);
    assert.ok(Math.abs(dot) > .99999, `${name} rest rotation changed`);
  }

  const binaryStart = 28 + file.readUInt32LE(12);
  for (const primitive of model.meshes[0].primitives) {
    const eyes = model.materials[primitive.material].name === 'Orange eyes';
    const bones = new Set();
    const jointAccessor = model.accessors[primitive.attributes.JOINTS_0];
    const weightAccessor = model.accessors[primitive.attributes.WEIGHTS_0];
    const jointView = model.bufferViews[jointAccessor.bufferView];
    const weightView = model.bufferViews[weightAccessor.bufferView];
    const jointSize = jointAccessor.componentType === 5121 ? 1 : 2;
    assert.equal(weightAccessor.componentType, 5126);
    for (let i = 0; i < jointAccessor.count; i++) {
      const j = binaryStart + (jointView.byteOffset ?? 0) + (jointAccessor.byteOffset ?? 0)
        + i * (jointView.byteStride ?? 4 * jointSize);
      const w = binaryStart + (weightView.byteOffset ?? 0) + (weightAccessor.byteOffset ?? 0)
        + i * (weightView.byteStride ?? 16);
      const influences = [];
      for (let k = 0; k < 4; k++) {
        const weight = file.readFloatLE(w + 4 * k);
        if (!weight) continue;
        const index = jointSize === 1 ? file.readUInt8(j + k) : file.readUInt16LE(j + 2 * k);
        const bone = joints[index].name;
        influences.push(bone);
        bones.add(bone);
      }
      if (influences.length > 1) {
        assert.ok(!eyes && influences.length === 2 && influences.includes('spine') &&
          influences.every(bone => ['hips', 'spine', 'chest'].includes(bone)));
      } else {
        assert.equal(influences.length, 1);
        assert.ok(Math.abs(file.readFloatLE(w) - 1) < 1e-6);
      }
    }
    if (eyes) assert.deepEqual([...bones], ['head']);
    else for (const name of ['head', 'hips', 'spine', 'chest', 'upperarm', 'lowerarm', 'hand',
      'upperleg', 'lowerleg', 'foot']) {
      if (['head', 'hips', 'spine', 'chest'].includes(name)) assert.ok(bones.has(name));
      else for (const side of ['l', 'r']) assert.ok(bones.has(`${name}.${side}`));
    }
  }
});

test('Bone Bud exports two smooth round eye cores with a gold emissive material', () => {
  const model = readGlb('assets/free/dungeon/bonebud.glb');
  const primitive = model.meshes[0].primitives.find(p => model.materials[p.material].name === 'Orange eyes');
  const file = readFileSync('assets/free/dungeon/bonebud.glb');
  const position = model.accessors[primitive.attributes.POSITION];
  const view = model.bufferViews[position.bufferView];
  const start = 28 + file.readUInt32LE(12) + (view.byteOffset ?? 0) + (position.byteOffset ?? 0);
  const points = Array.from({ length: position.count }, (_, i) => {
    const offset = start + i * (view.byteStride ?? 12);
    return [0, 4, 8].map(delta => file.readFloatLE(offset + delta));
  });
  for (const side of [-1, 1]) {
    const eye = points.filter(point => side * point[0] > 0);
    const extents = [0, 1, 2].map(axis => {
      const values = eye.map(point => point[axis]);
      return Math.max(...values) - Math.min(...values);
    });
    assert.ok(extents.every(diameter => diameter > .05 && diameter < .10));
    assert.ok(Math.max(...extents) - Math.min(...extents) < .002);
  }
  assert.equal(model.materials[primitive.material].pbrMetallicRoughness.baseColorTexture, undefined);
});
