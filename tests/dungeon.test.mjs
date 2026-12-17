import assert from 'node:assert/strict';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const b = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu']
});
const errs = [], C = {};
async function open(room = "dungeon", query = ""){
  const p = await b.newPage();
  await p.setViewport({ width: 1180, height: 620 });
  p.on('pageerror', e => errs.push(String(e)));
  p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=' + room + '&debug&fresh' + query, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => !document.getElementById('load'), { polling: 200 });
  return p;
}
const run = (p, code) => p.evaluate(new Function(`return (async()=>{
  const g=window.__g,R=g.room,W=g.world,P=g.player.body,wait=ms=>new Promise(r=>setTimeout(r,ms));
  const d=id=>R.doors[id];
  const locked=id=>d(id).open===false && d(id).cells.length>0 && d(id).cells.every(c=>W.get(...c)!==0);
  const opened=id=>d(id).open===true && d(id).cells.length>0 && d(id).cells.every(c=>W.get(...c)===0);
  const stand=async ({x,z})=>{ Object.assign(P,{x,z,y:2.01,vy:0}); await wait(180); };
  const resetBalloonCheck=()=>{
    const player=g.player;
    player.balloon=false;
    player.hp=player.maxHp;
    player.safe=0;
  };
  const fakeRemote=async()=>{
    const THREE=await import('three');
    return {pos:new THREE.Vector3(P.x,0,P.z),balloon:false,update(){},remove(){}};
  };
  const until=async test=>{ for(let i=0;i<250;i++){ if(test()) return true; await wait(40); } return false; };
  const walk=async (x,z)=>{
    const tx=W.wx(x), tz=W.wx(z);
    try { return await until(()=>{
      const dx=tx-P.x, dz=tz-P.z, n=Math.hypot(dx,dz);
      if(n<.25) return true;
      const dir=Math.atan2(dx,dz)-g.cam.yaw;
      g.input.stick={x:-Math.sin(dir)*.8,y:-Math.cos(dir)*.8}; return false;
    }); } finally { g.input.stick={x:0,y:0}; }
  };
  ${code}
})()`));
try {
  const p = await open();
  C.loads = await run(p, "return R.id==='dungeon' && R.rooms.length===7");
  if (!C.loads) throw new Error('Dungeon room failed to load');
  await run(p, 'await R.ready');
  const dungeonHemi = await run(p, 'return g.hemi.intensity');
  const stylePage = await b.newPage();
  await stylePage.setViewport({ width: 1180, height: 620 });
  C.voxelDefault = C.kitAndHybridDebugOnly = true;
  for (const [query, expected, check] of [
    ['', [false, false, true, true], 'voxelDefault'],
    ['&style=kit', [false, false, true, true], 'kitAndHybridDebugOnly'],
    ['&style=hybrid', [false, false, true, true], 'kitAndHybridDebugOnly'],
    ['&debug&style=voxel', [false, false, true, true], 'voxelDefault'],
    ['&debug&style=hybrid', [true, false, false, true], 'kitAndHybridDebugOnly'],
    ['&debug&style=kit', [true, true, false, false], 'kitAndHybridDebugOnly']
  ]){
    await stylePage.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=dungeon' + query,
      { waitUntil: 'networkidle0', timeout: 90000 });
    await stylePage.waitForFunction(() => !document.getElementById('load'), { polling: 200 });
    const actual = await stylePage.evaluate(async () => {
      const { default: room } = await import('./engine/rooms/dungeon.js');
      await room.ready;
      const visible = name => !!room.group.getObjectByName(name)?.visible;
      const batch = name => room.game.world.meshes['dungeon_' + name];
      const active = name => batch(name)?.isInstancedMesh && batch(name).count > 0;
      return [visible('Dungeon tiled floor'), visible('Dungeon KayKit walls'),
        !!(active('floor') && active('floorAlt')), !!(active('wall') && active('cap') && active('frame'))];
    });
    C[check] &&= actual.every((value, i) => value === expected[i]);
  }
  await stylePage.close();
  const noBlue = `const THREE=await import('three');
    const colors=[g.scene.fog.color, g.scene.background, g.hemi.groundColor];
    g.scene.traverse(o=>{ if(o.isPointLight && o.intensity>0) colors.push(o.color); });
    return colors.every(color=>{
      const {r,g:gr,b}=color.getRGB(new THREE.Color(), THREE.SRGBColorSpace);
      return b<=Math.max(r,gr)+.02;
    });`;
  C.noBlueMood = await run(p, noBlue);
  C.voxelGridAndFloorHeight = await run(p, `
    const { FLOOR, SPAWN, BOSS, SIZE } = await import('./engine/rooms/dungeon/layout.js');
    const { BLOCK } = await import('./engine/world/voxel.js');
    const [x,z]=SPAWN;
    const floor=W.meshes.dungeon_floor, alt=W.meshes.dungeon_floorAlt;
    let tiles=0;
    for(let row=0;row<SIZE;row++) for(let col=0;col<SIZE;col++){
      if(!R.mapFloor(col,row)) continue;
      tiles++;
      if(!W.solid(col,FLOOR-1,row) || W.renderBlock?.(col,FLOOR-1,row)!==BLOCK.stone) return false;
    }
    return floor?.count+alt?.count===tiles &&
      W.cells[W.idx(x,FLOOR-1,z)]===W.get(x,FLOOR-1,z) &&
      W.top(x,z)===FLOOR &&
      W.top(...BOSS)===FLOOR && Math.abs(P.y-FLOOR)<.05;`);
  const greyFloor = `const floor=R.group.getObjectByName('Dungeon tiled floor');
    if (!floor?.material.map) return false;
    const {r,g:gr,b}=floor.material.color;
    return Math.max(r,gr,b)-Math.min(r,gr,b)<.12 &&
      floor.material.color.getHexString() === (location.search.includes('look=cool') ? 'a9aeb4' : 'b9b2aa');`;
  const cool = await open('dungeon', '&style=kit&look=cool');
  try {
    await run(cool, 'await R.ready');
    C.debugCoolGreyKayKitFloor = await run(cool, greyFloor);
    C.coolMood = await run(cool, noBlue) && await run(cool, `
      const {TUNING:{dungeonLight:L}}=await import('./engine/data/tuning.js');
      return g.scene.background.getHexString()==='1b1d20' &&
        g.scene.fog.color.getHexString()===L.fogColor.slice(1).toLowerCase() &&
        g.hemi.color.getHexString()===L.hemiSky.slice(1).toLowerCase();`);
  } finally { await cool.close(); }
  await p.bringToFront();
  C.softRenderKeepsDungeonLight = await run(p, `const look=g.look, renderer=g.renderer, style=look.style;
    look.setStyle('soft');
    const sky=g.hemi.color.getHex(), ground=g.hemi.groundColor.getHex(), intensity=g.hemi.intensity;
    const render=renderer.render, seen=[];
    renderer.render=function(scene, camera){
      if (scene===g.scene) seen.push(g.hemi.color.getHex()===sky && g.hemi.groundColor.getHex()===ground && g.hemi.intensity===intensity);
      return render.call(this, scene, camera);
    };
    try { look.render(g.clock.elapsedTime); }
    finally { renderer.render=render; look.setStyle(style); }
    return seen.length>0 && seen.every(Boolean);`);
  C.fallbackSword = await run(p, "return g.inv.count('sword')===1");
  const equippedContext = await b.createBrowserContext();
  const equipped = await equippedContext.newPage();
  await equipped.setViewport({ width: 1180, height: 620 });
  const seed = await equipped.evaluateOnNewDocument(() => {
    localStorage.setItem('fc-save2-home', JSON.stringify({ inv: [
      { id: 'sword_bone', n: 1, d: 23 }, { id: 'apple', n: 5 },
      { id: 'sword_bone', n: 1, d: 51 }, { id: 'sword_diamond', n: 1, d: 15 }
    ] }));
  });
  await equipped.goto((process.env.BASE || 'http://localhost:8787/') + 'game.html?room=dungeon&debug');
  await equipped.waitForFunction(() => !document.getElementById('load'), { timeout: 45000, polling: 200 });
  await equipped.removeScriptToEvaluateOnNewDocument(seed.identifier);
  C.swordsCarryInWithoutDuplicates = await run(equipped, `await R.ready;
    const swords=g.inv.save().filter(Boolean);
    g.inv.wear();
    R.open('chest');
    await stand(R.secretChest.position);
    R.secretChest.open();
    const save=JSON.parse(localStorage.getItem('fc-save2-home'));
    return JSON.stringify(swords)===JSON.stringify([
      {id:'sword_bone',n:1,d:23},{id:'sword_bone',n:1,d:51},{id:'sword_diamond',n:1,d:15}
    ]) && save.inv[0].d===23 && JSON.stringify(save.dungeonLoot)===JSON.stringify({sword_stone:1});`);
  await equippedContext.close();
  C.spikyNubsUseOak = await run(p, `const nubs=R.critters.filter(m=>m.kind==='spiky')
    .flatMap(m=>m.g.userData.inner.children.filter(o=>/nub$/i.test(o.userData.part || '')));
    return nubs.every(o=>o.material.color.getHexString()==='b57a4e');`);
  C.fog = await run(p, `const {TUNING}=await import("./engine/data/tuning.js");
    const f=g.scene.fog, L=TUNING.dungeonLight, hex=value=>value.slice(1).toLowerCase();
    return f.near<=3 && f.far<=16 && f.near===TUNING.dungeonFx.fogNear && f.far===TUNING.dungeonFx.fogFar &&
      f.color.getHexString()===hex(L.fogColor) && g.scene.background.getHexString()==='1e1b18' &&
      g.hemi.color.getHexString()===hex(L.hemiSky) && g.hemi.groundColor.getHexString()===hex(L.hemiGround);`);
  C.groundMist = await run(p, `const mist=g.scene.getObjectsByProperty('name','Dungeon ground mist');
    const opacity=mist.map(o=>o.material.opacity);
    const flat=mist.every(o=>{ if(o.isSprite) return false; o.geometry.computeBoundingBox(); const b=o.geometry.boundingBox; return b.max.y-b.min.y<.01; });
    return mist.length>=R.rooms.length*8 && flat && Math.min(...opacity)>=.03 && Math.max(...opacity)<=.15;`);
  C.walkPuffs = await run(p, `await stand({x:W.wx(20),z:W.wx(7)});
    const active=()=>R.ambience?.puffs.filter(o=>o.visible).length || 0;
    const start=P.z;
    g.input.stick={x:0,y:-1};
    try { await wait(1000); } finally { g.input.stick={x:0,y:0}; }
    const walking=Math.abs(P.z-start)>1 && active()>2;
    await wait(1000);
    return walking && active()===0;`);
  C.torches = await run(p, `const flames=g.scene.getObjectsByProperty('name','Dungeon flame');
    const embers=g.scene.getObjectsByProperty('name','Dungeon ember');
    return flames.length>=10 && flames.every(o=>o.children.filter(m=>m.isSprite).length===3) &&
      embers.length>=3*flames.length && embers.length<=5*flames.length &&
      embers.every(o=>o.isSprite);`);
  C.torchLightsOnFlames = await run(p, `const {Vector3}=await import('three'); const {TUNING:{dungeonFx:T,dungeonLight:L}}=await import('./engine/data/tuning.js');
    const sprites=g.scene.getObjectsByProperty('name','Dungeon flame').flatMap(o=>o.children)
      .filter(o=>o.isSprite && o.visible).map(o=>o.getWorldPosition(new Vector3()));
    const lights=g.scene.getObjectsByProperty('name','Dungeon flame light');
    const active=lights.filter(o=>o.visible && o.intensity>0);
    return lights.length<=8 && active.length>0 && lights.every(o=>!o.castShadow && o.color.getHexString()===L.torchColor.slice(1).toLowerCase() &&
        o.distance===L.torchDistance && o.decay===L.torchDecay) &&
      Math.max(...active.map(o=>o.intensity))<=L.torchIntensity*(1+L.torchFlicker) &&
      active.every(o=>sprites.some(p=>p.distanceTo(o.getWorldPosition(new Vector3()))<=.2+Math.hypot(T.fireLightOut,T.fireLightLift)));`);
  C.heroFillFollowsPlayer = await run(p, `const {Vector3}=await import('three');
    const {TUNING:{dungeonLight:L}}=await import('./engine/data/tuning.js');
    const fill=g.scene.getObjectByName('Dungeon hero fill');
    const follows=()=>{ return fill.getWorldPosition(new Vector3()).distanceTo(R.heroFillPoint(new Vector3()))<.05 && fill.position.distanceTo(g.player.eye())<L.heroFillToCamera+.05; };
    if (!fill?.isPointLight || fill.intensity!==L.heroFill || fill.distance!==L.heroFillDistance ||
        fill.color.getHexString()!==L.torchColor.slice(1).toLowerCase() || !follows()) return false;
    const start=g.player.eye();
    const z=start.z > W.wx(7) ? 6 : 8;
    try {
      await stand({x:W.wx(20),z:W.wx(z)});
      return start.distanceTo(g.player.eye())>.1 && follows();
    } finally { await stand(start); }`);
  C.noLumpFlames = await run(p, `const flames=g.scene.getObjectsByProperty('name','Dungeon flame');
    let lumps=0;
    for(const flame of flames) flame.traverse(o=>{
      if(o.isMesh && ['IcosahedronGeometry','OctahedronGeometry'].includes(o.geometry.type)) lumps++;
    });
    return flames.length>0 && !lumps;`);
  C.kaykitDecor = await run(p, `const {BOSS,BOSS_RADIUS,DOORS,doorFootprint,LEVER,KEY}=await import('./engine/rooms/dungeon/layout.js');
    const blocked=[...DOORS.flatMap(doorFootprint), LEVER, KEY, [30,19]]
      .map(([x,z])=>[W.wx(x),W.wx(z)]);
    blocked.push(...R.arrows.map(o=>[o.position.x,o.position.z]));
    const props=R.group.getObjectsByProperty('name','Dungeon decor');
    return R.rooms.every(r=>{
      const count=props.filter(o=>o.userData.room===r.id).length;
      return r.id==='key' ? count===4 : count>=8 && count<=12;
    }) && props.every(o=>{
      const {x,z}=o.position;
      return o.children.length && blocked.every(([bx,bz])=>Math.abs(x-bx)>=.5 || Math.abs(z-bz)>=.5) &&
        Math.hypot(x-W.wx(BOSS[0]),z-W.wx(BOSS[1]))>=BOSS_RADIUS;
    });`);
  await run(p, 'await stand({x:W.wx(20),z:W.wx(17)}); await wait(350)');
  if (C.fog && C.torches)
    await p.screenshot({ path: 'design/dungeon/shot-ambience.jpg', type: 'jpeg', quality: 88 });
  try {
    C.walkShot = await run(p, `g.input.stick={x:0,y:-1}; await wait(600);
      return R.ambience.puffs.some(o=>o.visible);`);
    if (C.walkShot)
      await p.screenshot({ path: 'design/dungeon/shot-walk.jpg', type: 'jpeg', quality: 88 });
  } finally {
    await run(p, 'g.input.stick={x:0,y:0}; await stand({x:W.wx(20),z:W.wx(17)});');
  }
  C.sealed = await run(p, `const {BLOCK}=await import("./engine/world/voxel.js");
    const c=[0,2,0], block=W.get(...c);
    g.player.target={x:c[0],y:c[1],z:c[2],b:block}; g.player.dig(10);
    return g.rules.build===false && block===BLOCK.bedrock && W.get(...c)===block && !g.player.mineT;`);
  C.m1Locked = await run(p, "return R.critters.some(m=>!m.dead) && locked('m1')");
  C.voxelGateAndMinimap = await run(p, `
    const door=d('m1'), [x,y,z]=door.cells[0];
    const pixel=()=>{
      g.minimap.paint();
      return [...g.minimap.land.getContext('2d').getImageData(x,z,1,1).data].join();
    };
    return locked('m1') && W.solid(x,y,z) && W.renderBlock(x,y,z)!==0 &&
      pixel()==='255,201,77,255';`);
  C.arrowsPoint = await run(p, `const a=R.arrows[1], door=d('m1'), target=a.userData.target;
    const yaw=Math.atan2(door.x-a.position.x,door.z-a.position.z);
    return target?.x===door.x && target?.z===door.z && Math.cos(yaw-a.rotation.y)>.999999;`);
  C.lastDoor = await run(p, `const route=d('mouth');
    resetBalloonCheck();
    await stand({x:route.x,z:route.z-2});
    if (!await walk(20,17)) return false; const last=R.lastDoor(P); return last.x===route.x && last.z===route.z;`);
  await p.screenshot({ path: 'design/dungeon/shot-m1.jpg', type: 'jpeg', quality: 88 });
  C.wavesAndRoute = await run(p, `const {contains}=await import('./engine/rooms/dungeon/layout.js');
    const alive=()=>R.critters.filter(m=>!m.dead);
    const kill=()=>alive().forEach(m=>g.mobs.hit(m,9999,P));
    if (!await until(()=>alive().some(m=>m.kind==='jelly'))) return false;
    kill();
    if (!locked('m1') || !await until(()=>alive().some(m=>m.kind==='spiky'))) return false;
    kill();
    if (!await until(()=>opened('m1'))) return false;
    const [x,y,z]=d('m1').cells[0];
    g.minimap.paint();
    const gatePixel=[...g.minimap.land.getContext('2d').getImageData(x,z,1,1).data].join();
    if(W.solid(x,y,z) || W.renderBlock(x,y,z)!==0 || gatePixel==='255,201,77,255') return false;
    if (!await walk(20,18) || !await walk(6,18) || !await walk(6,26)) return false;
    if (!await until(()=>alive().some(m=>m.kind==='beetle'))) return false;
    const red=alive().find(m=>m.kind==='beetle');
    const eye=[...red.g.userData.pupils,...red.g.userData.night].find(o=>
      o.visible && o.material?.emissive?.getHexString()==='ff2010' && o.material.emissiveIntensity===3);
    if(red.hp!==4 || !eye) return false;
    await stand({x:red.body.x,z:red.body.z});
    resetBalloonCheck();
    const hp=g.player.hp;
    if (!await until(()=>g.player.hp<hp) || g.player.hp!==hp-2) return false;
    if (!await walk(6,23)) return false;
    for(let i=0;i<30;i++){
      const [x,,z]=W.cellOf(red.body.x,2,red.body.z);
      if(!contains(R.roomById('m2'),x,z)) return false;
      await wait(100);
    }
    if (!await walk(6,27)) return false;
    kill();
    if (!locked('m2') || !await until(()=>alive().length===2)) return false;
    kill();
    if (!await until(()=>opened('m2'))) return false;
    return await walk(6,28) && await walk(17,28) && R.roomById('m2').cleared && W.get(20,2,24)!==0;`);
  C.leverKeyDoor = await run(p, `if(!locked('key') || !locked('bigDoor')) return false;
    await stand({x:R.lever.x-2.5,z:R.lever.z});
    const hand=document.querySelector('[data-target="lever"]');
    if(R.lever.on || !hand || getComputedStyle(hand).pointerEvents==='none') return false;
    const box=hand.getBoundingClientRect();
    if(box.height<56 || !hand.querySelector('img') || ['#joy','#bar','#act'].some(sel=>{
      const r=document.querySelector(sel).getBoundingClientRect();
      return box.left<r.right && box.right>r.left && box.top<r.bottom && box.bottom>r.top;
    })) return false;
    document.getElementById('bMine').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));
    if(!R.lever.on || !opened('key') || !await until(()=>document.querySelector('.journal[data-goal="plate"]'))) return false;
    if('keyLights' in R || 'path' in R.keySpot || !R.keyArrow.visible) return false;
    if(R.keyArrow.userData.target.x!==R.keySpot.plate.x || R.keyArrow.userData.target.z!==R.keySpot.plate.z) return false;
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
    if(!await approach(()=>R.prompt==='dunLocked') || !document.querySelector('[data-target="locked"]:disabled') || R.bigDoor.open || !locked('bigDoor') || R.key.carrier!==null) return false;
    if(!await walk(20,29) || !await walk(27,29) || !await until(()=>R.keySpot.state.ready)) return false;
    if(!await walk(29,29) || !await until(()=>R.key.carrier === (g.net.on ? g.net.id : 'me'))) return false;
    const badge=document.querySelector('#dungeon-key-slot'), map=document.querySelector('.mm-mini');
    if (!await until(()=>!badge.hidden) || !await until(()=>badge.getAnimations().length===0)) return false;
    const keyBox=badge.getBoundingClientRect(), mapBox=map.getBoundingClientRect();
    if (keyBox.width!==96 || keyBox.height!==48 || Math.abs(keyBox.top-mapBox.bottom-8)>1 ||
        Math.abs((keyBox.left+keyBox.right-mapBox.left-mapBox.right)/2)>1 || !badge.querySelector('svg')) return false;
    if(!await walk(20,29)) return false;
    return await approach(()=>R.bigDoor.open && opened('bigDoor')) && await walk(20,34) &&
      locked('chest') && R.explore.snapshot.found.length===0;`);
  C.balloonNotRespawn = await run(p, `const player=g.player, at={x:W.wx(20),z:W.wx(6)};
    resetBalloonCheck();
    await stand(at);
    const events=[]; const off=g.bus.on('balloon_down', e=>events.push(e.id));
    player.safe=0; player.hurt(player.hp, 'test'); off();
    g.input.stick={x:0,y:-1};
    try { player.jump(); player.mineDown(); await wait(180); }
    finally { g.input.stick={x:0,y:0}; player.mineUp(); }
    return player.balloon===true && player.hp===0 && P.x===at.x && P.z===at.z &&
      P.vy===0 && !player.action && events[0]==='me' &&
      (P.x!==R.spawn[0] || P.z!==R.spawn[1]);`);
  C.reviveByFriend = await run(p, `const {TUNING}=await import("./engine/data/tuning.js");
    const player=g.player;
    resetBalloonCheck();
    await stand({x:W.wx(20),z:W.wx(6)});
    player.hurt(player.hp, 'test');
    const friend=await fakeRemote();
    const events=[]; const off=g.bus.on('balloon_up', e=>events.push(e.how));
    g.net.remotes.set('friend', friend);
    try {
      await wait((TUNING.boss.reviveSec+.2)*1000);
      return player.hp===Math.ceil(player.maxHp/2) && player.balloon===false && events[0]==='revive';
    } finally { g.net.remotes.delete('friend'); off(); }`);
  C.soloReturn = await run(p, `const {TUNING}=await import("./engine/data/tuning.js");
    const player=g.player;
    resetBalloonCheck();
    await stand({x:W.wx(20),z:W.wx(14)});
    const door=R.lastDoor(P);
    if (P.x===door.x && P.z===door.z) return false;
    const events=[]; const off=g.bus.on('balloon_up', e=>events.push(e.how));
    try {
      player.safe=0; player.hurt(player.hp, 'test');
      await wait((TUNING.boss.soloReturnSec+.3)*1000);
      return player.balloon===false && player.hp===Math.ceil(player.maxHp/2) &&
        P.x===door.x && P.z===door.z && events[0]==='solo';
    } finally { off(); }`);
  C.allDownResets = await run(p, `const player=g.player, gate=d('bigDoor');
    resetBalloonCheck();
    const {BOSS}=await import('./engine/rooms/dungeon/layout.js');
    const realBoss=R.boss;
    R.boss={ hp:1, maxHp:40, inRoom:realBoss.inRoom.bind(realBoss),
      reset(){ this.didReset=true; this.hp=this.maxHp; } };
    R.fight='on';
    R.open('bigDoor');
    await stand({x:W.wx(BOSS[0]),z:W.wx(BOSS[1])});
    const friend=await fakeRemote();
    g.net.remotes.set('friend', friend);
    let resets=0; const off=g.bus.on('boss_reset', ()=>resets++);
    try {
      player.safe=0; player.hurt(player.hp, 'test');
      await wait(100);
      if (resets || R.allBalloons?.()) return false;
      friend.balloon=true;
      const card=()=>document.querySelector('.counter.ko');
      if(!await until(()=>resets && card()?.querySelector('[data-action="retry"]'))) return false;
      if(!player.balloon || !friend.balloon || !card().querySelector('[data-action="spawn"]')) return false;
      card().querySelector('[data-action="retry"]').click();
      if(!await until(()=>!player.balloon && !card())) return false;
      return resets===1 && R.boss.didReset && R.boss.hp===R.boss.maxHp && R.fight==='wait' &&
        player.hp===player.maxHp && P.x===gate.x && P.z===gate.z && friend.balloon;
    } finally { g.net.remotes.delete('friend'); off(); R.boss=realBoss; R.fight='wait'; }`);
  const fight = await open();
  C.bossScaleAndNames = await run(fight, `const THREE=await import('three');
    await R.ready;
    const B=R.boss;
    B.model.traverse(o=>{ if(o.isSkinnedMesh) o.skeleton.pose(); });   // measure the rest pose: a crouching idle frame can dip below 2x
    B.model.updateMatrixWorld(true);
    const height=new THREE.Box3().setFromObject(B.figure,true).getSize(new THREE.Vector3()).y;
    const playerH=new THREE.Box3().setFromObject(g.player.model,true).getSize(new THREE.Vector3()).y;
    const label=document.querySelector('#bossbar label');
    return height>=2*playerH && label.textContent.trim()==='Bone Bud' && !!label.querySelector('svg');`);
  C.vaultUiLayout = true;
  for (const [width, height] of [[1180, 620], [844, 390]]){
    await fight.setViewport({ width, height });
    C.vaultUiLayout &&= await run(fight, `const {i18n}=await import('./engine/core/i18n.js');
      const old=i18n.lang, card=document.querySelector('.journal'), hero=document.querySelector('#pcard');
      const footer=card.querySelector('.explore-hud'), goal=card.querySelector('.journal-goal');
      const {TUNING}=await import('./engine/data/tuning.js');
      try {
        for(const lang of ['th','en']){
          i18n.set(lang);
          await document.fonts.ready;
          await wait(100);
          const a=hero.getBoundingClientRect(), b=card.getBoundingClientRect();
          if (!a.width || b.width!==a.width || b.left!==a.left || b.top!==a.bottom+TUNING.dungeonUi.keyGap ||
              document.querySelector('#hint').getClientRects().length || document.querySelector('.vault-toast') ||
              goal.scrollWidth>goal.clientWidth || parseFloat(getComputedStyle(goal).fontSize)<20 ||
              footer.getBoundingClientRect().height<56 || footer.scrollWidth>footer.clientWidth ||
              footer.querySelectorAll('.vault-socket').length!==3) return false;
        }
        return true;
      } finally { i18n.set(old); }`);
  }
  await fight.setViewport({ width: 1180, height: 620 });
  const enter = `const {BOSS}=await import('./engine/rooms/dungeon/layout.js');
    R.open('bigDoor'); await stand({x:W.wx(BOSS[0]),z:W.wx(BOSS[1])});`;
  await run(fight, `(await import('./engine/core/i18n.js')).i18n.set('en');`);
  const ringIntro = run(fight, `const {TUNING}=await import('./engine/data/tuning.js');
    const seen=new Set(); const start=performance.now();
    const timer=setInterval(()=>seen.add(R.fight),5);
    try {
      ${enter}
      while(R.fight!=='on' && performance.now()-start < (TUNING.dungeon.ringSec+8)*1000) await wait(20);
      const bar=document.querySelector('#bossbar');
      const bounds=bar.getBoundingClientRect();
      const track=bar.querySelector('.vault-hp-track').getBoundingClientRect();
      const label=bar.querySelector('label'), titleStyle=getComputedStyle(label);
      return document.querySelector('.journal[data-goal="boss"] .journal-goal')?.textContent==='Beat Bone Bud' &&
        bounds.x===410 && bounds.y===20 && bounds.width===360 && bounds.height===64 &&
        track.x===430 && track.y===63 && track.width===320 && track.height===12 &&
        label.querySelector('svg').getBoundingClientRect().width===22 &&
        titleStyle.fontSize==='30px' && titleStyle.webkitTextStrokeWidth==='1px' &&
        titleStyle.textShadow==='none' && seen.has('ring') && seen.has('intro') && R.fight==='on' && !bar?.hidden &&
        bar?.querySelector('progress').value===R.boss.brain.maxHp &&
        bar.querySelector('.vault-hp-track').style.getPropertyValue('--vault-hp')==='100%' &&
        getComputedStyle(bar.querySelector('.vault-hp-track'), '::after').backgroundColor==='rgb(229, 72, 77)' &&
        titleStyle.color==='rgb(245, 230, 211)';
    } finally { clearInterval(timer); }`);
  const introShot = (async () => {
    await fight.waitForFunction(() => {
      const intro = document.querySelector('.bonebud-dialogue');
      const aura = window.__g.room.boss.aura;
      return intro?.querySelector('.who').textContent === 'Bone Bud' &&
        document.body.classList.contains('talking') && aura.root.visible &&
        aura.smoke.every(sprite => !sprite.visible) &&
        window.__g.room.boss.runeMaterials.every(material => !material.visible) &&
        aura.embers.some(sprite => sprite.visible);
    }, { timeout: 8000, polling: 200 });
    C.bossScaleAndNames &&= await run(fight, `const intro=document.querySelector('.bonebud-dialogue');
      return !document.querySelector('.journal').getClientRects().length &&
        intro.querySelector('.who').textContent==='Bone Bud' &&
        intro.querySelector('.bust img').getAttribute('src')==='img/npc/bonebud/brag.webp' &&
        ["I'm Bone Bud! I know everything… almost!", 'โบนบัดเอง! รู้ทุกอย่าง… เกือบทุกอย่าง!'].includes(g.npcs.full);`);   // the line in whichever language the page opened in
    await fight.screenshot({path:'design/dungeon/shot-intro.jpg',type:'jpeg',quality:90});
    await fight.waitForFunction(() => {
      document.querySelector('.bonebud-dialogue .next')?.click();
      return window.__g.room.fight === 'on';
    }, { polling: 300 });
  })();
  [C.ringIntro] = await Promise.all([ringIntro, introShot]);
  C.arenaPresentation = await run(fight, `const {TUNING}=await import("./engine/data/tuning.js"), B=R.boss;
    const shaft=R.group.getObjectByName('Bone Bud light shaft');
    const materials=[];
    B.model.traverse(o=>{ if(o.isSkinnedMesh) materials.push(...[o.material].flat()); });
    return shaft && shaft.material.color.getHexString() !== 'e5484d' &&
      B.runeMaterials.length===1 && !B.runeMaterials[0].visible &&
      B.runeMaterials[0].color.getHexString()===(TUNING.dungeonFx.floorWarn ? 'e5484d' : 'ffc94d') &&
      g.hemi.intensity===(TUNING.dungeonRoom.fillLight+TUNING.bossFx.arenaFill)*TUNING.dungeonLight.hemiScale &&
      materials.some(m=>m.name==='Bone Bud B' && !m.fog && m.map && m.color.getHex()===0xffffff && m.emissive.getHex()===0) &&
      g.camera.position.y>P.y && g.hemi.color.getHexString()===TUNING.dungeonLight.hemiSky.slice(1).toLowerCase() &&
      B.runeMaterials[0].emissive.getHexString()===TUNING.dungeonLight.runeColor.slice(1).toLowerCase() &&
      B.runeMaterials[0].emissiveIntensity===TUNING.dungeonLight.runeGlow;`);
  C.arenaCameraPitch = await run(fight, `const THREE=await import('three'), B=R.boss;
    await stand({x:B.x+1.35,z:B.z-1.7});
    const direction=g.camera.getWorldDirection(new THREE.Vector3());
    const pitch=THREE.MathUtils.radToDeg(Math.asin(-direction.y));
    const {BOSS_RADIUS}=await import('./engine/rooms/dungeon/layout.js');
    return pitch>=30 && pitch<=45 && Math.hypot(g.camera.position.x-B.center.x,
      g.camera.position.z-B.center.z)<BOSS_RADIUS;`);
  C.bossBodyContact = await run(fight, `const B=R.boss, player=g.player;
    player.safe=0; player.hp=player.maxHp;
    await stand({x:B.x,z:B.z});
    const separated=Math.hypot(P.x-B.x,P.z-B.z)>=B.hitRadius+P.r-1e-6;
    const unhurt=player.hp===player.maxHp && player.safe===0;
    player.hp=player.maxHp; player.safe=0; P.kx=P.kz=0;
    return separated && unhurt;`);
  const bothInFrame = `const THREE=await import('three'), B=R.boss;
    const bounds=new THREE.Box3().setFromObject(B.model,true);
    const points=[new THREE.Vector3(P.x,P.y,P.z), new THREE.Vector3(P.x,P.y+P.h,P.z),
      new THREE.Vector3(B.x,bounds.min.y,B.z), new THREE.Vector3(B.x,bounds.max.y,B.z)];
    return points.every(p=>{
      p.project(g.camera);
      return Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1;
    });`;
  const playerInView = `const THREE=await import('three');
    const B=R.boss, bounds=new THREE.Box3().setFromObject(B.model,true);
    function screen(x,y,z){
      const p=new THREE.Vector3(x,y,z).project(g.camera);
      return { x:(1+p.x)/2, y:(1-p.y)/2, depth:p.z };
    }
    const player=[screen(P.x,P.y,P.z),screen(P.x,P.y+P.h,P.z)];
    const boss=screen(B.x,bounds.max.y,B.z);
    const playerMidY=(player[0].y+player[1].y)/2;
    return playerMidY>=.6 && playerMidY<=.7 &&
      player.every(p=>p.x>=.1 && p.x<=.9 && p.y>=.15 && p.y<=.8 && Math.abs(p.depth)<1) &&
      boss.x>0 && boss.x<1 && boss.y>0 && boss.y<1 && Math.abs(boss.depth)<1;`;
  if (C.ringIntro){
    try {
      await run(fight, `const B=R.boss;
        B.reset();
        const step=B.brain.step;
        B.brain.step=function(...args){ return B.telegraph ? [] : step.apply(this,args); };
        await stand({x:B.x+1.35,z:B.z-1.7});`);
      await fight.waitForFunction(() => !!window.__g.room.boss.telegraph, { timeout: 3000, polling: 200 });
      await run(fight, 'await wait(500);');
      C.bossFrame = await run(fight, bothInFrame);
      C.playerInView = await run(fight, playerInView);
      await fight.screenshot({path:'design/dungeon/shot-boss.jpg',type:'jpeg',quality:90});
      await fight.setViewport({width:844,height:390});
      await fight.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      C.phoneBossFrame = await run(fight, bothInFrame);
      C.playerInView = (await run(fight, playerInView)) && C.playerInView;
      await fight.screenshot({path:'design/dungeon/shot-boss-phone.jpg',type:'jpeg',quality:90});
      C.phoneBossLabel = await fight.$eval('#bossbar label', label => label.scrollWidth <= label.clientWidth);
    } finally {
      await run(fight, `R.boss.reset();`);
    }
  }
  const skip = await open();
  await skip.setViewport({ width: 844, height: 390 });
  C.secretChest = await run(skip, `await R.ready;
    const query=selector=>document.querySelector(selector);
    const click=key=>query('.explore-dialog [data-focus="'+key+'"]')?.click();
    const press=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}));   // a real key starts at the page, so the dungeon's window-capture E handler wins over the bag key
    const button=()=>query(':is(.journal-task,.journal-bubble)[data-target]');
    const at=async (x,z)=>{ await stand({x:W.wx(x),z:W.wx(z)}); };
    const {i18n}=await import('./engine/core/i18n.js');
    i18n.set('th');
    const remembered=g.sound.on; g.sound.on=false;
    if(!locked('chest')) return false;
    await stand(R.secretChest.position);
    R.secretChest.open();
    if(R.secretChest.opened || !!document.querySelector('[data-target="secretChest"]')) return false;
    await at(23,23);
    if(button()?.dataset.target==='m1-crest') return false;
    await at(22,11);
    if(!await until(()=>button()?.dataset.target==='mouth-banner') || button().getBoundingClientRect().height<48) return false;
    button().click();
    if(!query('.explore-dialog[open]')?.textContent.includes('แตะที่มีประกายเพื่อสำรวจ')) return false;
    click('close');
    i18n.set('en');
    g.sound.on=true;
    R.receiveDoor('m1'); R.receiveDoor('m2');
    await at(24,18);
    if(!await until(()=>button()?.dataset.target==='chest')) return false;
    press();
    if(!query('[data-focus="submit"]')?.disabled) return false;
    click('map-0');
    if(getComputedStyle(query('.explore-map')).position!=='static') return false;
    click('close');
    for(const [id,x,z] of [['m1-crest',23,23],['m2-note',4,27],['lever-note',16,30]]){
      await at(x,z);
      if(!await until(()=>button()?.dataset.target===id)) return false;
      press();
      if(!query('.explore-dialog[open]')) return false;
      click('close');
    }
    if(R.lever.on || !query('.explore-hud').textContent.includes('Explored 4/5')) return false;
    // Follow the bend back from the candle table to the west side of the code door.
    for(const [x,z] of [[16,28],[6,28],[6,18],[20,18],[24,18]]) if(!await walk(x,z)) return false;
    press();
    const control=key=>query('.explore-dialog [data-focus="'+key+'"]');
    click('band-b');
    if(R.explore.door.band!=='b' || !R.explore.door.clues.every(Boolean)) return false;
    click('band-c');
    if(!query('.explore-dialog').textContent.includes('3 clues and 2 answer slots')) return false;
    click('band-a');
    query('.explore-dialog').style.filter='grayscale(1)';
    if(![...document.querySelectorAll('.explore-option')].every(b=>b.querySelector('.explore-shape') &&
        b.textContent.trim().length>1 && b.getBoundingClientRect().height>=48)) return false;
    const wrong=R.explore.door.options.find(o=>o.id!==R.explore.door.clues[0].id);
    for(let i=1;i<=3;i++){
      for(let slot=0;slot<3;slot++) click('opt-'+wrong.id);
      click('submit');
      if(R.explore.door.tries!==i || !!query('.explore-hint')!==(i>=2) || !!control('assist')!==(i>=3)) return false;
    }
    for(let slot=0;slot<3;slot++) click('assist');
    click('submit');
    if(!opened('chest') || !R.doors.chest.model || R.doors.chest.model.visible || query('.explore-dialog[open]')) return false;
    if(!await walk(27,18) || !await walk(30,19)) return false;
    const before=g.inv.count('sword_stone');
    press();   // one E opens the chest; a second E is the bag key
    if(!R.secretChest.opened || g.inv.count('sword_stone')!==before+1) return false;
    const save=JSON.parse(localStorage.getItem('fc-save2-home'));
    if(!save.dungeonLoot?.sword_stone) return false;
    await at(28,22);
    if(!await until(()=>button()?.dataset.target==='chest-banner')) return false;
    button().click();
    g.sound.on=remembered;
    return query('.explore-hud').textContent.includes('Explored 5/5') &&
      query('.explore-dialog[open]').textContent.includes('This is Bone Bud’s treasure nook.');
  `);
  await run(skip, `R.explore.close();`);
  await skip.setViewport({ width: 1180, height: 620 });
  C.introSkip = await run(skip, `
    const {i18n}=await import('./engine/core/i18n.js');
    i18n.set('th');
    ${enter}
    const next=()=>document.querySelector('.bonebud-dialogue .next');
    if(!await until(()=>R.fight==='intro' && next())) return false;
    if(document.querySelector('.bonebud-dialogue .who').textContent!=='Bone Bud' ||
       g.npcs.full!=='โบนบัดเอง! รู้ทุกอย่าง… เกือบทุกอย่าง!') return false;
    const now=performance.now();
    for(let i=0;i<6 && next();i++) next().click();
    await Promise.resolve();
    return R.fight==='on' && !next() && !g.talking && performance.now()-now<500;`);
  await skip.close();
  await fight.bringToFront();
  C.recipeHiddenWithoutCard = await run(fight, `localStorage.removeItem('fc-cards');
    g.hud.craft(true);
    return !document.querySelector('#craftList .out img[src$="/sword_bone.png"]');`);
  C.recipeShowsWithCard = await run(fight, `try {
      const {cards}=await import('./engine/data/cards.js');
      cards.own('bonebud');
      g.hud.drawCraft();
      return !!document.querySelector('#craftList .out img[src$="/sword_bone.png"]');
    } catch { return false; }`);
  C.craftBoneSword = await run(fight, `const B=R.boss, inv=g.inv, player=g.player;
    const icon=document.querySelector('#craftList .out img[src$="/sword_bone.png"]');
    g.hud.craft(false);
    if (!icon) return false;
    inv.remove('planks', inv.count('planks'));
    inv.add('bone_bud_bone', 6); inv.add('planks', 1);
    g.hud.craft(true);
    document.querySelector('#craftList .out img[src$="/sword_bone.png"]').closest('button').click();
    g.hud.craft(false);
    const slot=inv.slots.findIndex(s=>s?.id==='sword_bone');
    if (slot<0 || inv.count('bone_bud_bone') || inv.count('planks')) return false;
    inv.swap(slot, 0); inv.select(0);
    B.reset();
    const reach=B.hitRadius+.75;
    Object.assign(P,{x:B.x-reach*Math.sin(B.face), z:B.z-reach*Math.cos(B.face)});
    player.face=B.face; player.action=null;
    B.brain.state='dizzy';
    B.brain.remaining=B.T.dizzySec;
    const before=B.brain.hp;
    player.strikeMob();
    if (!player.action?.boss) return false;
    player.strike(player.action);
    player.action=null;
    return before-B.brain.hp===5.625 && inv.slots[0].d===139;`);
  const rewardBefore = async () => run(fight, `return {
    bones:g.inv.count('bone_bud_bone'), apples:g.inv.count('apple'), coins:g.coins.get()
  };`);
  // The recipe check above deliberately owned the card.
  await run(fight, "localStorage.removeItem('fc-cards')");
  const first = await rewardBefore();
  const combat = await run(fight, `if(!R.boss) return {};
    const {TUNING:{boss:T}}=await import('./engine/data/tuning.js'), B=R.boss;
    B.reset();
    const side=k=>({x:B.x+k*Math.sin(B.face),z:B.z+k*Math.cos(B.face)});
    const standingBack=B.hitFrom(999,side(-1),'me');
    B.brain.state='dizzy';
    B.brain.remaining=T.dizzySec;
    const back=B.hitFrom(3,side(-1),'me'), front=B.hitFrom(3,side(1),'me');
    const backHitOnlyWhileDizzy=standingBack.dmg===6 && !standingBack.back &&
      back.dmg===4.5 && back.back && front.dmg===3 && !front.back;
    const player=g.player;
    const damage=async (distance, amount)=>{
      B.reset(); await stand({x:B.x,z:B.z-distance});
      player.hp=player.maxHp; player.safe=0;
      const deadline=performance.now()+(T.telegraph+1)*1000;
      while(!B.telegraph && performance.now()<deadline) await wait(10);
      const shown=!!B.telegraph?.isMesh && player.hp===player.maxHp &&
        B.telegraph.visible && B.telegraph.material.opacity>0 &&   /* option B warning shader draws its own sweep at full material opacity (owner pick 2026-12-16) */
        B.telegraph.children.some(o=>o.isMesh);
      if(!amount) Object.assign(P,{x:B.x+T.spinRange+1,z:B.z});
      await wait((T.telegraph+.15)*1000);
      return [shown,player.hp===player.maxHp-amount];
    };
    const [telegraphShown,boneHit]=await damage((T.spinRange+T.boneRange)/2,T.boneDmg);
    const [,spinHit]=await damage(2,T.spinDmg);
    const [,outside]=await damage(2,0);
    B.reset();
    const strike=B.hitFrom.bind(B,999,side(1),'me');
    const hits=Math.ceil(B.brain.maxHp/T.hitDamageCap);
    for(let i=0;i<hits && B.brain.hp>B.brain.maxHp*T.phase2Hp;i++) strike();
    const delayed=B.minions.length===0;
    await wait((T.phase2PauseSec+.3)*1000);
    const minionsAtHalf=delayed && B.brain.state==='hold' &&
      B.minions.length===T.minions && B.minions.every(m=>m.kind==='bonelet');
    const events=[], old=g.track; g.track=(name,data)=>{ events.push(name); old.call(g,name,data); };
    try {
      for(let i=0;i<hits && B.brain.hp>0;i++) strike();
      if(B.talk.scene?.kind==='quiz'){
        const q=B.talk.scene;
        B.talk.answer(q.seq,B.talk.facts.get(q.fact).answer);
        for(let i=0;i<2;i++) document.querySelector('.bonebud-dialogue .next')?.click();
      }
      await until(()=>R.fight==='won');
      return {backHitOnlyWhileDizzy,telegraphShown,attackHurts:boneHit && spinHit && outside,minionsAtHalf,
        wins:R.fight==='won' && R.rewardClosed===false && !!document.querySelector('#victory[open]') && !R.boss.aura.root.visible && document.querySelector('#bossbar').hidden && events.includes('boss_win')};
    } finally { g.track=old; }`);
  for(const name of ['backHitOnlyWhileDizzy','telegraphShown','attackHurts','minionsAtHalf','wins']) C[name]=!!combat[name];
  await fight.setViewport({ width: 1180, height: 620 });
  C.rewardTaps = await run(fight, `const panel=document.querySelector('#victory[open]');
    if(!panel || !g.talking || !document.body.classList.contains('victorious') ||
        document.querySelector('.journal').getClientRects().length) return false;
    if(!await until(()=>panel.dataset.beat==='banner')) return false;
    if(g.player.action?.type!=='cheer') return false;
    const sequence=[];
    for(let i=0;i<10 && panel.dataset.beat!=='continue';i++){
      panel.click();
      sequence.push(panel.dataset.beat);
      if(panel.dataset.beat==='coins' && R.quizCoins>0 &&
        !panel.querySelector('.v-caption').textContent.includes('+'+R.quizCoins)) return false;
    }
    const seen=[...panel.querySelectorAll('[data-item]')].map(n=>n.dataset.item);
    return sequence.join()==='chest,open,bone_bud_bone,apple,coins,back,flip,face,continue' &&
      seen.join()==='bone_bud_bone,apple,coins' && panel.querySelector('.v-shine') &&
      JSON.parse(localStorage.getItem('fc-cards')).includes('bonebud');`);
  await run(fight, "await until(()=>document.querySelector('#victory[data-beat=continue]'))");
  await fight.screenshot({path:'design/dungeon/shot-reward.jpg',type:'jpeg',quality:90});
  const closed = await run(fight, `const panel=document.querySelector('#victory');
    if(!panel) return false;
    const next=panel.querySelector('button'), box=next.getBoundingClientRect();
    let calls=0;
    R.afterReward=()=>calls++;
    panel.click();
    if(!panel.open || R.rewardClosed) return false;
    next.click();
    return box.height>=56 && box.bottom<=innerHeight && !panel.open && calls===1 &&
      !g.talking && R.rewardClosed && !document.body.classList.contains('victorious');`);
  const after = await rewardBefore();
  C.rewardTaps &&= closed && after.bones-first.bones===3 && after.apples-first.apples===3 &&
    after.coins-first.coins===20 + await run(fight, 'return R.quizCoins;');
  const firstBest = await run(fight, "return JSON.parse(localStorage.getItem('fc-save2-home')).bonebud_best;");
  const repeat = await rewardBefore();
  C.firstVsRepeat = await run(fight, `R.fight='on'; R.boss.reset(); R.boss.startedAt=g.clock.elapsedTime-70;
    const B=R.boss, from={x:B.x,z:B.z+1};
    const hits=Math.ceil(B.brain.maxHp/B.T.hitDamageCap);
    for(let i=0;i<hits && B.brain.hp>0;i++) B.hitFrom(999,from,'me');
    if(B.talk.scene?.kind==='quiz'){
      const q=B.talk.scene;
      B.talk.answer(q.seq,B.talk.facts.get(q.fact).answer);
      for(let i=0;i<2;i++) document.querySelector('.bonebud-dialogue .next')?.click();
    }
    for(let t=0;t<80 && R.fight!=='won';t++) await wait(100);
    if(!await until(()=>document.querySelector('#victory[data-beat=continue]'))) return false;
    const panel=document.querySelector('#victory');
    const repeat=!panel.querySelector('.v-card') && panel.querySelectorAll('[data-item]').length===2 &&
      R.rewardFirst===false && B.beat==='fallen';
    panel.querySelector('button').click();
    return repeat && R.rewardClosed;
  `);
  const repeated = await rewardBefore();
  C.firstVsRepeat &&= [1,2].includes(repeated.bones-repeat.bones) && repeated.apples===repeat.apples &&
    repeated.coins-repeat.coins===15 + await run(fight, `return R.quizCoins;`);
  await p.bringToFront();
  C.secretChestRepeat = await run(p, `await R.ready;
    if(!R.secretChest || g.talking) return false;
    R.open('chest'); await stand(R.secretChest.position);
    if(!await until(()=>!!document.querySelector('[data-target="secretChest"]'))) return false;
    const {TUNING}=await import('./engine/data/tuning.js');
    const before=g.coins.get(), swords=g.inv.count('sword_stone');
    const press=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',bubbles:true}));
    press();   // one E opens the chest; a second E is the bag key
    return R.secretChest.opened && g.coins.get()===before+TUNING.dungeon.chestCoins &&
      g.inv.count('sword_stone')===swords;`);
  const skull = await open('skull');   /* the best-time sign stands by the dungeon arch on the skull island since 2026-12-05 */
  C.darkerMood = dungeonHemi < .7 * await run(skull, 'return g.hemi.intensity');
  C.bestTime = firstBest>0 && await run(skull, `const save=JSON.parse(localStorage.getItem('fc-save2-home'));
    const sign=g.scene.getObjectByName('Cave best time');
    const expected=[Math.floor(save?.bonebud_best/60),Math.floor(save?.bonebud_best)%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
    return save?.bonebud_won===true && save.bonebud_best>0 && save.bonebud_best<=${firstBest} && /^\\d{2}:\\d{2}$/.test(sign?.userData.time) &&
      sign.userData.time===expected;`);
  const home = await open('home');
  // owner 2026-12-10: red lava cubes live in the dungeon AND on the island volcano (v6 zone, with a mini-boss); never elsewhere on the island
  C.islandBeetlesOnVolcanoOnly = await run(home, "const b=g.mobs.list.filter(m=>m.kind==='beetle'); return b.length>0 && b.every(m=>m.zone==='lava')");
  C.islandUnchanged = await run(home, `const player=g.player;
    P.x+=3; player.safe=0; player.hurt(player.hp, 'test');
    return player.balloon===undefined && player.hp===player.maxHp &&
      P.x===R.spawn[0] && P.z===R.spawn[1];`);
} catch (error) {
  errs.push(String(error));
} finally {
  C.noErrors = errs.length === 0;
  for (const [name, ok] of Object.entries(C)) console.log((ok ? 'PASS ' : 'FAIL ') + name);
  console.log('errs', errs);
  await b.close();
}
assert.ok(Object.values(C).every(Boolean), 'Dungeon checks pass');
