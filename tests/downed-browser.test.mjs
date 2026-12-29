// BASE=http://127.0.0.1:8761/ node tests/downed-browser.test.mjs
import assert from 'node:assert/strict';
import { checkoutURL } from './checkout-server.mjs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const base = await checkoutURL(process.env.BASE || 'http://127.0.0.1:8761/');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const run = (page, code) => page.evaluate(new Function('return (async()=>{const g=window.__g,P=g.player,B=P.body,W=g.world,I=g.inv,N=g.net,D=g.recovery;' + code + '})()'));
async function open(p, fresh = false){
  await p.goto(base + 'game.html?debug&skin=c' + (fresh ? '&fresh' : ''), { waitUntil:'domcontentloaded' });
  await p.waitForFunction(() => window.__g?.player?.model, { timeout:60000 });
}
async function dry(test){
  const p = await b.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewport({width:844,height:390,deviceScaleFactor:1});
  try {
    await open(p, true);
    await run(p, `
      const {BLOCK}=await import('./engine/world/voxel.js');
      g.day.set(12); I.slots.fill(null); g.drops.clear();
      for (const m of g.mobs.list) m.angry=0;
      const clear=(x,z)=>W.topBlock(x,z)?.b===BLOCK.grass && !g.room.isWater?.(x,z)
        && !B.hits(W,W.wx(x),W.top(x,z)+.01,W.wx(z));
      const c=W.N>>1;
      for(let x=c-15;x<c+15;x++) for(let z=c-15;z<c+15;z++)
        if(clear(x,z)&&clear(x+5,z)){ P.spawn(W.wx(x),W.wx(z)); B.ground=true; return; }
      throw Error('No dry grass pair');`);
    await test(p); assert.deepEqual(errors, []);
  } finally { await p.close(); }
}

try {
  await dry(async function soloControls(p){
    await p.waitForFunction(()=>window.__g.player.model.userData.kay?.clips.Sit_Floor_Down);
    assert.deepEqual(await run(p,`
      document.querySelector('#lEn').click();
      const kay=P.model.userData.kay, play=kay.play;
      g.fallClips=[]; kay.play=function(name,...args){g.fallClips.push(name);return play.call(this,name,...args)};
      P.safe=0; P.hurt(99,'test'); g.downedUI.update(0);
      return ['#joy','#act','#bar','#downSelf','#downWait'].map(s=>!!document.querySelector(s)?.getClientRects().length)`),
      [false,false,true,false,false]);
    await p.waitForSelector('#downSelf',{visible:true});
    assert.deepEqual(await run(p,`
      return [document.querySelector('#downSelf').textContent.trim(),
        !!document.querySelector('#downWait').getClientRects().length,
        g.downedUI.stars.get(P).children.length,g.cam.push]`),
      ['Get up at the start',false,5,.08]);
    await p.waitForFunction(()=>window.__g.anim.kayKey==='Sit_Floor_Idle');
    assert.deepEqual(await run(p,'return g.fallClips.slice(-3)'),['Hit_B','Sit_Floor_Down','Sit_Floor_Idle']);
    await p.click('#downSelf');
    await p.waitForSelector('#joy',{visible:true});
    assert.equal(await run(p,'return !P.down && P.hp===P.maxHp && P.safe>0'),true);
  });
  await dry(async function waterFall(p){
    assert.deepEqual(await run(p,`
      const [x,,z]=W.cellOf(B.x,0,B.z), at=W.wx(x+5);
      g.room.isWater=(i,j)=>i!==x+5 || j!==z; g.room.wades=()=>false;
      g.room.waterHeight=()=>B.y+1; B.vx=B.vy=B.vz=0; P.lastSafe=[99,99]; B.ground=true;
      B.y=W.top(x,z); P.wetT=.71; P.hp=1; P.safe=0; P.update(.02,1);
      return [P.hp,!!P.down,B.x===at,B.kx,B.vy]`),[0,true,true,0,0]);
  });
  await dry(async function noBank(p){
    assert.deepEqual(await run(p,`
      g.room.isWater=()=>true; I.add('apple',2); P.hp=1; P.safe=0;
      P.hurt(1,'water'); return [!!P.down,P.hp,P.safe,P.shieldT,I.count('apple'),
        g.pouches.list.length,B.x===g.room.spawn[0] && B.z===g.room.spawn[1]]`),
      [false,10,3,3,0,1,true]);
  });
  await dry(async function bedReload(p){
    const bed=await run(p,'P.sleep(); return [B.x,B.z]');
    await p.waitForFunction(()=>!!window.__g.player.bed);
    await run(p,'g.save()'); await open(p);
    assert.deepEqual(await run(p,'return P.bed.at'),bed);
  });
  await dry(async function fallReload(p){
    const at=await run(p,`
      I.add('apple',2); P.safe=0; P.hurt(99,'test'); D.update(2); g.save();
      return [B.x,B.y,B.z,g.ownerKey]`);
    await open(p);
    assert.deepEqual(await run(p,`
      const before=[B.x,B.y,B.z,g.ownerKey,P.hp,P.down.left<=3,P.down.helper];
      D.chooseSelf(); return [...before,P.hp,I.count('apple'),g.pouches.list.length]`),
      [...at,0,true,null,10,0,1]);
    await open(p);
    assert.deepEqual(await run(p,`
      const r=g.pouches.list[0]; P.spawn(r.x,r.z); D.collect(); D.collect();
      return [I.count('apple'),g.pouches.list.length]`),[2,0]);
  });
  await dry(async function friendRevive(p){
    assert.deepEqual(await run(p,`
      const x=B.x,z=B.z; I.add('apple',2); P.safe=0; P.hurt(99,'test');
      D.finish('revived','friend'); D.finish('self');
      return [P.hp,P.safe,P.shieldT,I.count('apple'),g.pouches.list.length,B.x===x&&B.z===z]`),
      [5,3,3,2,0,true]);
  });
  await dry(async function ignoredAtNight(p){
    assert.deepEqual(await run(p,`
      g.day.set(22); const [x,,z]=W.cellOf(B.x,0,B.z);
      const h=g.mobs.makeHunter(x+1,z,{target:'me'}); h.riseT=0; h.swingT=.01;
      const m=g.mobs.list.find(v=>!v.hunter&&!v.dead&&!v.K.dummy);
      m.angry=4; m.chasing=true; const pos=[B.x,B.y,B.z], n=I.count('apple');
      P.safe=0; P.hurt(99,'test',m.body); P.jump(); P.mineDown(); P.use();
      g.input.keys.KeyW=true; g.drops.spawn('apple',B.x,B.y,B.z,{wait:0,pop:false});
      g.mobs.bite(m); g.mobs.hunt(0); g.mobs.update(.02); g.drops.update(.05,1);
      P.update(.05,1); return [g.mobs.players().length,h.target,!!m.chasing,
        P.hp,B.kx,B.kz,!!P.mining,I.count('apple')-n,[B.x,B.y,B.z].every((v,i)=>v===pos[i])]`),
      [0,null,false,0,0,0,false,0,true]);
  });
  console.log('downed browser checks passed');
} finally { await b.close(); }
