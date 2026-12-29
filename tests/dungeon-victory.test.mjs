import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Tuning reads world and entity tables at runtime. Reward logic needs only the defaults.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve){
    if (specifier === '../world/voxel.js')
      return { url: 'data:text/javascript,export const BLOCKS = []; export const BLOCK = {};', shortCircuit: true };
    if (specifier === '../entity/things.js')
      return { url: 'data:text/javascript,export const KINDS = {};', shortCircuit: true };
    return nextResolve(specifier, context);
  }
});
const { bossLoot } = await import('../engine/rooms/dungeon/rewards.js')
  .finally(() => hooks.deregister());

const { victoryBeats } = await import('../engine/rooms/dungeon/victory-logic.js');
const { bossMotion } = await import('../engine/rooms/dungeon/boss-motion.js');

test('victory cues relative to won, with a single opening and a midpoint reveal', () => {
  const sequence = (first, fresh) => victoryBeats(bossLoot(first), fresh).map(b => [b.name,b.at]);
  assert.deepEqual(sequence(true,true), [
    ['banner',1200],['chest',2600],['open',3020],['bone_bud_bone',3320],
    ['apple',3820],['coins',4320],['ore_lucky_kernel',4820],['back',5320],['flip',6220],['face',6520],['continue',6820]
  ]);   /* a first win also gives one lucky kernel ore (Uncle Buffy's forge, TUNING.upgrade.luckOre.bossFirstWin), one more 500 ms beat */
  assert.deepEqual(sequence(false,false), [
    ['banner',1200],['chest',2600],['open',3020],['bone_bud_bone',3320],['coins',3820],['continue',4320]
  ]);
  assert.equal(sequence(false,true).at(-1)[1],5820);
  assert.equal(sequence(true,false).at(-1)[1],5320);
});

test('motion follows the brain clock across attack boundaries', () => {
  const at = (state,phase,move) => bossMotion(state,phase,move,{});
  assert.equal(at('telegraph',.6,'spin').beat,'coil');
  assert.equal(at('telegraph',.95,'spin').beat,'spin');
  assert.equal(at('spin',1).time,at('dizzy',0).time);
  assert.deepEqual([.2,.5,.95].map(p=>at('dizzy',p).beat),['down','dizzy','up']);
  assert.equal(at('telegraph',1,'bone').time,at('bone',0).time);
  assert.equal(at('boneReturn',.5).beat,'reach');
  assert.equal(at('summon',.65).beat,'crouch');
  assert.equal(at('summon',.9).beat,'stomp');
  assert.equal(at('dead',1).beat,'fallen');
  assert.equal(bossMotion('summon',.5,null,{BB_Stomp:true}).beat,'customStomp');
});

test('a partial custom pack overrides only its own motion', () => {
  const pack = { BB_SpinCoil:true, BB_ThrowAim:true, BB_Dazed:true };
  assert.equal(bossMotion('telegraph',.4,'spin',pack).beat,'customCoil');
  assert.equal(bossMotion('telegraph',.4,'bone',pack).beat,'aim');
  assert.equal(bossMotion('telegraph',.95,'spin',pack).beat,'spin');
  assert.equal(bossMotion('summon',.4,null,pack).beat,'crouch');
  assert.equal(bossMotion('dizzy',.5,null,pack).beat,'dazed');
  assert.equal(bossMotion('sulk',.85,null,pack).time,1);
  assert.equal(bossMotion('dead',.5,null,pack).time,1);
});

test('custom aim hands off to the forward palm without repeating the wind-up', () => {
  const pack = { BB_ThrowAim:true };
  assert.deepEqual(bossMotion('bone',0,null,pack),{beat:'bone',time:22/30});
  assert.equal(bossMotion('boneReturn',.5,null,pack).beat,'reach');
});
