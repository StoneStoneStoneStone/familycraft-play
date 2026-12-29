import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function glb(path){
  const bytes = readFileSync(new URL('../assets/free/' + path + '.glb', import.meta.url));
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20,end));
  function values(index){
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    assert.equal(a.componentType,5126);
    return new Float32Array(bytes.buffer,bytes.byteOffset + end + 8 + (view.byteOffset || 0) +
      (a.byteOffset || 0),a.count * ({SCALAR:1,VEC3:3,VEC4:4}[a.type]));
  }
  return {doc,values};
}

test('Bone Bud custom actions fit Rig_Medium and loop without a pose jump', () => {
  const {doc,values} = glb('anim/BoneBud_Custom');
  const model = glb('dungeon/bonebud').doc;
  const bones = model.skins[0].joints.map(i => model.nodes[i].name);
  const frames = {BB_SpinCoil:48,BB_ThrowAim:48,BB_Stomp:60,BB_Dazed:36};
  assert.ok(!doc.meshes?.length);
  assert.deepEqual(doc.animations.map(a => a.name).sort(),Object.keys(frames).sort());
  for (const action of doc.animations){
    const joints = new Set();
    for (const {target,sampler} of action.channels){
      const name = doc.nodes[target.node].name;
      assert.ok(bones.includes(name),name);
      assert.ok(target.path === 'rotation' || (target.path === 'translation' && name === 'hips'));
      if (target.path === 'rotation') joints.add(name);
      const {input,output} = action.samplers[sampler];
      const time = values(input), data = values(output);
      assert.ok(data.every(Number.isFinite));
      assert.equal(time[0],0);
      assert.ok(Math.abs(time.at(-1)*30 - frames[action.name]) < .0001);
      if (action.name === 'BB_Dazed'){
        const size = data.length/time.length;
        assert.ok(data.slice(0,size).every((v,i) => Math.abs(v-data.at(i-size)) < .00001),name);
      }
    }
    for (const bone of ['head','chest','upperarm.l','upperarm.r','upperleg.l','upperleg.r'])
      assert.ok(joints.has(bone),bone);
  }
});

test('final local rotations and hip displacement match stock contact poses', () => {
  const custom = glb('anim/BoneBud_Custom');
  function pose({doc,values},clip,time){
    const action = doc.animations.find(a => a.name === clip), result = {};
    for (const {target,sampler} of action.channels){
      const node = doc.nodes[target.node], rotation = target.path === 'rotation';
      if (!rotation && !(target.path === 'translation' && node.name === 'hips')) continue;
      const {input,output} = action.samplers[sampler];
      const times = values(input), data = values(output), stride = rotation ? 4 : 3;
      const j = times.findIndex(t => t >= time-1e-6);
      assert.ok(j >= 0);
      const i = Math.max(0,j-1), w = i === j ? 1 : (time-times[i])/(times[j]-times[i]);
      const v = Array.from(data.slice(i*stride,i*stride+stride),
        (x,k) => x + w*(data[j*stride+k]-x));
      result[rotation ? node.name : 'offset'] = rotation ? v.map(x=>x/Math.hypot(...v)) :
        v.map((x,k)=>x-node.translation[k]);
    }
    return result;
  }
  for (const [name,end,pack,clip,frame] of [
    ['BB_SpinCoil',48,'CombatMelee','Melee_2H_Attack_Spinning',6],
    ['BB_ThrowAim',48,'General','Throw',22],
    ['BB_Stomp',60,'Special','Skeletons_Idle',0]
  ]){
    const actual = pose(custom,name,end/30);
    const expected = pose(glb('anim/Rig_Medium_'+pack),clip,frame/30);
    for (const [bone,q] of Object.entries(expected)){
      if (bone === 'offset') assert.ok(q.every((x,i)=>Math.abs(x-actual.offset[i])<1e-5),name);
      else assert.ok(Math.abs(q.reduce((dot,x,i)=>dot+x*actual[bone][i],0))>.999999,name+' '+bone);
    }
  }
});
