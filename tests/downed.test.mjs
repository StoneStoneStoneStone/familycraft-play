// Downed + revive rules. Run: node tests/downed.test.mjs
import assert from 'node:assert/strict';
import { fall, stepDown, canHelp, getUpSpot, nearestBank } from '../engine/entity/downed.js';

const T = { dazeSec:1.5, waitSec:45, soloSec:5, allDownSec:4,
  helpRange:2.5, holdSec:3, holdGrace:2, reviveHp:5, reviveShield:3,
  bankCells:5, starCount:5, starSpin:.5, camPush:.08, confetti:12,
  cheerSec:.8, thanksSec:2, pinPx:22 };
let pass = 0; const t = (name, f) => { f(); pass++; console.log('ok', name); };

const a = {id:'a',room:'home',x:0,z:0,down:false};
const b = {...a,id:'b',x:2.5,down:true}, c = {...a,id:'c'};
const tick = (s,dt,helpers=[],friends=[a,c],getUp=false) =>
  stepDown(s,dt,{friends,helpers,getUp},T);
const start = () => fall([a,c],T);

t('timers', () => {
  assert.equal(canHelp(a,b,T),true);
  for (const bad of [{down:true},{x:-.01},{room:'mine'},{id:'b'}])
    assert.equal(canHelp({...a,...bad},b,T),false);
  assert.equal(tick(start(),1,[],[a],true).phase,'daze');
  assert.equal(tick(start(),1.5).phase,'wait');
  assert.equal(tick(start(),1.5,[],[a],true).phase,'self');
  assert.equal(tick(fall([],T),5,[],[]).phase,'self');
  assert.equal(tick(start(),45).phase,'self');
  assert.equal(tick(start(),4,[],[b]).phase,'self'); });
t('graceBoundary', () => {
  const two = tick(start(),2,['a','c']);
  assert.equal(two.held,2); assert.equal(tick(two,0,[]).held,0);
  assert.equal(tick(two,0,['c']).held,0);
  const edge = tick(tick(start(),44),1,['a']);
  assert.equal(edge.phase,'grace'); assert.equal(tick(edge,2,['a']).phase,'revived');
  assert.equal(tick(edge,.1,[]).phase,'self');
  assert.equal(tick(tick(start(),44.1),3,['a']).phase,'self');
  assert.equal(tick(tick(start(),44),1,[]).phase,'self');
  assert.equal(tick(tick(start(),45),1,['a']).phase,'self'); });
t('spots', () => {
  const room = {id:'home',spawn:[0,1]}, p = {bed:{room:'home',at:[3,4]}};
  assert.deepEqual(getUpSpot(room,p),[3,4]);
  assert.deepEqual(getUpSpot(room,{}),[0,1]);
  assert.deepEqual(getUpSpot({...room,id:'mine'},p),[0,1]);
assert.deepEqual(getUpSpot({...room,warpSpawn:[7,8]},{}),[7,8]);
assert.deepEqual(getUpSpot({...room,warpSpawn:[7,8]},p),[3,4]);
assert.deepEqual(getUpSpot({...room,id:'mine',warpSpawn:[7,8]},{}),[0,1]);
  assert.deepEqual(nearestBank(10,10,(x,z)=>x===13 && z===14,T),[13,14]);
  assert.equal(nearestBank(10,10,x=>x===16,T),null); });
t("helperLeft", () => {
  const lost=tick(tick(start(),2,["a"]),0,[],[]);
  assert.equal(lost.held,0); assert.equal(lost.left,4);
  assert.equal(tick(lost,4,[],[]).phase,"self");
  assert.equal(tick(tick(start(),43),0,[],[]).left,2); });

import { Pouches } from '../engine/entity/pouches.js';
t('pouch messages', () => {
  const rows = new Pouches({apple:{food:true}});
  const put = {k:'pouchPut',owner:'child',uid:'first',x:0,y:1,z:2,items:[{id:'apple',n:3}]};
  assert.ok(rows.applyChange(put));
  assert.equal(rows.applyChange(put),false);
  assert.ok(rows.applyChange({k:'pouchTake',uid:'first',items:[{id:'apple',n:1}]}));
  assert.equal(rows.save()[0].items[0].n,1);
  assert.ok(rows.applyChange({k:'pouchTake',uid:'first',items:[]}));
  assert.deepEqual(rows.save(),[]);
});

// Run the actual adapter without loading the browser rendering/catalog graph.
import { registerHooks } from 'node:module';
const stubs = {
  '../rooms/dungeon/rewards.js':'export const HOME_SAVE="home"',
  '../core/core.js':'export const store={get:()=>"child"}',
  '../data/tuning.js':'export const TUNING={downed:'+JSON.stringify(T)+'}',
  '../items/items.js':'export const Inventory=null, ITEMS={}',
  '../world/voxel.js':'export const BLOCK={}',
  '../physics/body.js':'export const SEA=0',
};
const hooks=registerHooks({resolve(spec,ctx,next){
  return Object.hasOwn(stubs,spec) ? {url:'data:text/javascript,'+encodeURIComponent(stubs[spec]),shortCircuit:true} : next(spec,ctx);
}});
const {Recovery}=await import('../engine/entity/recovery.js');
hooks.deregister();
t('staleHelp and range loss',()=>{
  const r={id:'a',s:{rm:'home',x:1,z:0}}, player={body:{x:0,z:0},down:start()};
  const net={on:true,id:'b',remotes:new Map([['a',r]]),send(){}};
  const D=new Recovery({net,player,room:{id:'home'},rules:{damage:true}});
  D.epoch=1;
  const hold={k:'help',f:'a',to:'b',room:'home',epoch:1,on:true,seq:1};
  D.receive(hold); D.update(.5); assert.equal(player.down.held,.5);
  r.s.x=5; D.update(.1); r.s.x=1; D.receive(hold); D.update(.1);
  assert.equal(player.down.held,0);
  r.s.x=4; D.receive({...hold,seq:2,x:1,z:0}); D.update(.5); assert.equal(player.down.held,.5);
  net.remotes.clear(); D.left('a'); D.receive({...hold,seq:99});
  assert.equal(player.down.left,4); assert.equal(player.down.held,0);
});
t('helper locks one fall and only the owner ends it',()=>{
  const sent=[], player={body:{x:0,z:0},stand(){}};
  const net={on:true,id:'me',remotes:new Map(),send:m=>sent.push(m)};
  const D=new Recovery({net,player,room:{id:'home'},rules:{damage:true}});
  const row={k:'down',room:'home',epoch:1,seq:1,x:2,y:1,z:0,...start()};
  for (const id of ['c','a']){
    net.remotes.set(id,{id,s:{rm:'home'}});
    D.receive({...row,f:id,id});
  }
  assert.equal(D.press(),true);
  assert.equal(sent[0].to,'a');
  D.receive({...row,id:'c',f:'c',x:1,seq:2});
  assert.equal(D.target().id,'a');
  D.receive({...row,id:'a',f:'c',phase:'up',seq:3});
  assert.equal(D.target().id,'a');
  D.receive({...row,id:'a',f:'a',phase:'up',seq:3,helper:'me'});
  assert.equal(player.helping,null);
  assert.equal(sent.at(-1).on,false);
  D.receive({...row,id:'a',f:'a',seq:2});
  assert.equal(net.remotes.get('a').down,null);
  assert.equal(D.target().id,'c');
});
console.log(pass + ' passed');
