// Both shores need a clear run all the way through the glow, even after a guest builds out to sea.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh'), errs = [];
const b = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new',
  args:['--mute-audio','--use-angle=metal','--ignore-gpu-blocklist','--enable-gpu'] });
try {
  const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const room of ['home','skull']){
    const p = await b.newPage(), url = new URL(base); url.searchParams.set('room',room);
    p.on('pageerror', e => errs.push(String(e)));
    await p.setViewport({ width:844, height:390, deviceScaleFactor:1 });
    await p.goto(url.href, { waitUntil:'networkidle0', timeout:90000 });
    await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'), { timeout:60000 });
    const r = await p.evaluate(async () => {
      const { buildSeaGate } = await import('/engine/world/sea-gate.js');
      const { Voyage } = await import('/engine/rooms/voyage.js'), { SEA } = await import('/engine/physics/body.js');
      const { LAYOUT } = await import('/engine/rooms/island-layout.js'), { SKULL } = await import('/engine/rooms/skull-layout.js');
      const { TUNING } = await import('/engine/data/tuning.js'), { BLOCK } = await import('/engine/world/voxel.js');
      const THREE = await import('three'), g = window.__g, R = g.room, P = g.player, H = TUNING.harbour, W = g.world;
      await R.ready;
      const home = R.id === 'home', [cx,cz] = home ? LAYOUT.yard.dockEnd : SKULL.boat;
      const dock = { x:W.wx(cx), y:SEA, z:W.wx(cz) + .5 };
      const V = R.voyage || new Voyage(g, { dock, target:home ? 'skull' : 'home' });
      const gate = V.gate, centre = gate.getWorldPosition(new THREE.Vector3()), { radius,boatOnly } = gate.userData;
      const find = (root,fn) => { const a = []; root.traverse(o => { if (fn(o)) a.push(o); }); return a; };
      const towers = find(gate,o => o.isGroup && /tower|lighthouse|islet/i.test(o.name));
      const buoys = find(gate,o => o.isGroup && /buoy/i.test(o.name));
      const beams = find(gate,o => o.geometry?.type === 'ConeGeometry' && o.material.alphaMap && o.material.transparent);
      const pool = find(gate,o => o.geometry?.type === 'CircleGeometry' && o.material.map && o.material.transparent)[0];
      const sides = [-1,1].map(s => {
        const row = buoys.filter(o => s * o.position.z > 0).sort((a,b) => b.position.x - a.position.x);
        return { sign:s, tower:s * towers.find(o => s * o.position.z > 0)?.position.z,
          row:row.map(o => [-o.position.x,s * o.position.z]) };
      });
      // The two cone axes must meet over the channel before either beam fades away.
      const crossings = beams.map(o => {
        const a = o.localToWorld(new THREE.Vector3()), end = o.localToWorld(new THREE.Vector3(0,-o.geometry.parameters.height,0));
        const t = (centre.z - a.z) / (end.z - a.z);
        const image = o.material.alphaMap.image, ctx = image.getContext('2d');
        const green = y => ctx.getImageData(0,y,1,1).data[1];
        return { side:Math.sign(a.z - centre.z), t, point:a.lerp(end,t).toArray(), fades:green(0) > green(image.height - 1) };
      });
      const at = d => ({ x:centre.x + d, y:SEA, z:centre.z });
      const trigger = ['boat','walk','rock'].map(mode => V.insideGate(centre,mode));
      trigger.push(V.insideGate(at(radius - .01),'boat'), V.insideGate(at(radius + .01),'boat'));
      const out = { room:R.id, H, api:typeof buildSeaGate === 'function' && gate.isGroup && !!g.scene.getObjectById(gate.id)
          && ['update','setNight'].every(k => typeof gate.userData[k] === 'function'),
        boatOnly, radius, centre:centre.toArray(), expected:[dock.x + H.gateDistance,SEA,dock.z],
        beyond:centre.x - radius > W.wx(W.N - 1) + .5, limit:Math.hypot(centre.x,centre.z) + radius <= H.seaLimit,
        pool:pool && [pool.getWorldPosition(new THREE.Vector3()).x,pool.getWorldPosition(new THREE.Vector3()).z,pool.geometry.parameters.radius],
        trigger, towers:towers.length, crossings, sides, buoysBySide:sides.map(s => s.row.length) };

      // A rejected edit must not strip a decoration or announce a placement to other systems.
      const net = g.net, { tx,host } = net, clear = g.deco.clear, emit = g.bus.emit;
      let clears = 0, events = 0;
      net.tx = { send(){} }; net.host = true;
      g.deco.clear = () => { clears++; };
      g.bus.emit = (k,...args) => { if (k === 'block_place' || k === 'block_break') events++; else emit.call(g.bus,k,...args); };
      const replay = (x,y,z,b) => net.recv({ k:'blk', f:'other', x,y,z,b });
      out.failures = [];
      try {
        const cells = [];
        for (let x = cx; x < W.N; x++) for (const z of [cz,cz+1,cz-2,cz+3]) cells.push([x,z]);
        // Inside the outer lanterns is still part of the funnel, well beyond the straight launch strip.
        for (const { sign,row } of sides) for (const [d,width] of row){
          const [x,,z] = W.cellOf(centre.x - d,SEA,centre.z + sign * (width - 2));
          if (W.inside(x,0,z)) cells.push([x,z]);
        }
        for (const [x,z] of cells){
          for (const y of [0,2,W.H-1]){
            const was = W.get(x,y,z), block = was === BLOCK.planks ? 0 : BLOCK.planks;
            const ok = W.inside(x,y,z) && V.gateLocked(x,z) === true && W.set(x,y,z,block) === false && W.get(x,y,z) === was;
            replay(x,y,z,block);
            if (!ok || W.get(x,y,z) !== was) out.failures.push([x,y,z]);
          }
        }
        out.sideEffects = [clears,events];
        if (home){
          const x = W.N - 1, z = cz - Math.ceil(H.gateHalfWidth + H.buoyOffset + H.buoyFlare * (H.buoyCount - 1)) - 2, y = W.H - 1;
          out.legal = !V.gateLocked(x,z) && W.set(x,y,z,BLOCK.planks) && W.get(x,y,z) === BLOCK.planks;
          replay(x,y,z,0); out.control = [W.get(x,y,z),clears,events];
          out.oldLock = W.set(LAYOUT.yard.frame[0],y,LAYOUT.yard.frame[1],BLOCK.planks) === false;
        } else out.build = R.rules.build;
      } finally { Object.assign(net,{ tx,host }); g.deco.clear = clear; g.bus.emit = emit; }

      out.board = V.board(); if (!out.board) return out;
      const glow = o => o.material?.emissive?.getHex() > 0;
      const sample = (night,on = true) => {
        Object.assign(g.day,{ night,on }); V.drive(0,1); V.update(0,1);
        return { windows:towers.flatMap(t => find(t,o => glow(o) && /Circle|Shape|Extrude/.test(o.geometry.type)).map(o => o.material.emissiveIntensity)),
          lanterns:buoys.map(q => Math.max(...find(q,glow).map(o => o.material.emissiveIntensity))),
          beams:beams.map(o => o.material.opacity), additive:beams.every(o => o.material.blending === THREE.AdditiveBlending),
          cabin:V.tug.userData.lamp.intensity, lights:find(g.scene,o => o.isLight).map(o => o.id),
          lamps:find(gate,o => o.isPointLight).map(o => o.intensity) };
      };
      out.cycle = [sample(0),sample(1),sample(0),sample(1,false)];
      P.face = g.cam.yaw = Math.PI / 2; Object.assign(g.input.move,{ x:0,y:-1 });
      const far = centre.x + radius;
      out.start = P.body.x;
      for (let i = 0; i < 900 && P.body.x < far; i++) V.drive(1/60,i/60);
      out.driven = P.body.x >= far - 1e-6 && Math.abs(P.body.z - centre.z) < .01 && P.body.y === SEA && Math.hypot(P.body.x,P.body.z) <= H.seaLimit + 1e-6;
      out.berth = dock.x; return out;
    });
    assert.equal(r.room,room); assert.ok(r.api); assert.equal(r.boatOnly,true);
    assert.deepEqual(r.centre,r.expected); assert.equal(r.radius,6.5 * .9);
    assert.deepEqual(r.pool,[r.centre[0],r.centre[2],r.radius]); assert.ok(r.beyond && r.limit);
    assert.deepEqual(r.trigger,[true,false,false,true,false]);
    assert.equal(r.towers,2); assert.deepEqual(r.buoysBySide, [6,6]);
    for (const { tower,row } of r.sides){
      assert.ok(tower > 0 && row[0][1] > tower);
      for (const [i,[d,z]] of row.entries()){
        assert.ok(d > 0);
        if (i){ assert.ok(Math.abs(d - row[i-1][0] - 2.6) < 1e-6); assert.ok(z > row[i-1][1]); }
      }
    }
    assert.equal(r.crossings.length,2);
    const [a,c] = r.crossings;
    assert.equal(a.side * c.side,-1);
    for (const q of r.crossings) assert.ok(q.fades && q.t > 0 && q.t < 1 && q.point[1] > r.centre[1]);
    assert.ok(a.point.every((v,i) => Math.abs(v - c.point[i]) < .001));
    assert.deepEqual(r.failures,[],room + ' launch channel'); assert.deepEqual(r.sideEffects,[0,0]);
    if (room === 'home'){ assert.ok(r.legal && r.oldLock); assert.deepEqual(r.control,[0,1,1]); }
    else assert.equal(r.build,false);
    assert.ok(r.board); assert.ok(Math.abs(r.start - r.berth) <= r.H.dockReach && r.driven,room + ' drive through far edge');
    const [noon,night,again,off] = r.cycle;
    assert.deepEqual(again,noon); assert.deepEqual(off,noon); assert.deepEqual(night.lights,noon.lights);
    assert.ok(night.additive && night.cabin > noon.cabin);
    assert.ok(night.windows.length >= 6 && night.lanterns.length === 12 && night.lamps.length);
    for (const k of ['windows','lanterns','beams','lamps']) assert.ok(night[k].every((n,i) => n > noon[k][i]),room + ' night ' + k);
    assert.match(admin,/\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields,'TUNE_TH.harbourFields');
    for (const [key,n] of Object.entries({ ...r.H,...r.H.camp })) if (typeof n === 'number')
      assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
    await p.close();
  }
  assert.deepEqual(errs,[]); console.log('PASS lit Sea Gates and protected approaches on both shores');
} finally { await b.close(); }
