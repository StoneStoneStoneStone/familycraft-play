import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const b = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu']
});
const errs = [], C = {};
async function open(){
  const p = await b.newPage();
  await p.setViewport({ width: 1180, height: 620 });
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=dungeon&debug&fresh', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => !document.getElementById('load'));
  return p;
}
const run = (p, code) => p.evaluate(new Function(`return (async()=>{
  const g=window.__g,R=g.room,W=g.world,P=g.player.body,wait=ms=>new Promise(r=>setTimeout(r,ms));
  const d=id=>R.doors[id];
  const locked=id=>d(id).open===false && d(id).cells.length>0 && d(id).cells.every(c=>W.get(...c)!==0);
  const opened=id=>d(id).open===true && d(id).cells.length>0 && d(id).cells.every(c=>W.get(...c)===0);
  const stand=async ({x,z})=>{ Object.assign(P,{x,z,y:2.01,vy:0}); await wait(180); };
  ${code}
})()`));
try {
  const p = await open();
  C.loads = await run(p, "return R.id==='dungeon' && R.rooms.length===6");
  if (!C.loads) throw new Error('Dungeon room failed to load');
  await run(p, 'await R.ready');
  C.fog = await run(p, `const {TUNING}=await import("./engine/data/tuning.js");
    const f=g.scene.fog;
    return f.far <= TUNING.dungeonFx?.fogFar && f.near===TUNING.dungeonFx.fogNear &&
      f.color.getHexString()==='1e2a40';`);
  C.walkPuffs = await run(p, `await stand({x:W.wx(20),z:W.wx(7)});
    const active=()=>R.ambience?.puffs.filter(o=>o.visible).length || 0;
    const start=P.z;
    g.input.stick={x:0,y:-1};
    try { await wait(1000); } finally { g.input.stick={x:0,y:0}; }
    const walking=Math.abs(P.z-start)>1 && active()>2;
    await wait(1000);
    return walking && active()===0;`);
  C.torches = await run(p, `let flames=0, lights=0, shadows=0;
    g.scene.traverse(o=>{
      if(o.name==='Dungeon flame') flames++;
      if(o.isPointLight){ lights++; if(o.castShadow) shadows++; }
    });
    return flames>=10 && lights<=8 && shadows===0;`);
  await run(p, 'await stand({x:W.wx(20),z:W.wx(17)}); await wait(350)');
  if (C.fog && C.torches)
    await p.screenshot({ path: 'design/dungeon/shot-ambience.jpg', type: 'jpeg', quality: 88 });
  C.sealed = await run(p, `const {BLOCK}=await import("./engine/world/voxel.js");
    const c=[0,2,0], block=W.get(...c);
    g.player.target={x:c[0],y:c[1],z:c[2],b:block}; g.player.dig(10);
    return g.rules.build===false && block===BLOCK.bedrock && W.get(...c)===block && !g.player.mineT;`);
  C.m1Locked = await run(p, "return R.critters.some(m=>!m.dead) && locked('m1')");
  C.arrowsPoint = await run(p, `const a=R.arrows[0], door=d('m1'), target=a.userData.target;
    const yaw=Math.atan2(door.x-a.position.x,door.z-a.position.z);
    return target?.x===door.x && target?.z===door.z && Math.cos(yaw-a.rotation.y)>.999999;`);
  C.lastDoor = await run(p, `const route=d('mouth');
    Object.assign(P,{x:route.x,z:route.z+5,y:2.01,vy:0});
    await wait(550); const last=R.lastDoor(P); return last.x===route.x && last.z===route.z;`);
  await p.screenshot({ path: 'design/dungeon/shot-m1.jpg', type: 'jpeg', quality: 88 });
  C.m1Opens = await run(p, `for(const m of R.critters) g.mobs.hit(m,9999,P);
    const deadline=performance.now()+1000;
    while(performance.now()<deadline){
      if(opened('m1') && R.rooms.find(r=>r.id==='m1').cleared) return true;
      await wait(20);
    }
    return false;`);
  C.leverKeyDoor = await run(p, `if(!locked('key') || !locked('bigDoor')) return false;
    await stand(R.lever); if(!R.lever.on || !opened('key')) return false;
    const gate=d('bigDoor');
    const approach=async reached=>{
      await stand({x:gate.x,z:gate.z-3});
      g.input.stick={x:0,y:-1};
      try {
        for(let i=0;i<20;i++){
          if(reached()) return true;
          await wait(80);
        }
        return false;
      } finally { g.input.stick={x:0,y:0}; }
    };
    if(!await approach(()=>R.prompt==='dunLocked') || R.bigDoor.open || !locked('bigDoor') || R.key.carrier!==null) return false;
    await stand(R.key); if(R.key.carrier !== (g.net.on ? g.net.id : 'me')) return false;
    return approach(()=>R.bigDoor.open && opened('bigDoor'));`);
} catch (error) {
  errs.push(String(error));
} finally {
  C.noErrors = errs.length === 0;
  for (const [name, ok] of Object.entries(C)) console.log((ok ? 'PASS ' : 'FAIL ') + name);
  console.log('errs', errs);
  await b.close();
}
assert.ok(Object.values(C).every(Boolean), 'Dungeon checks pass');
