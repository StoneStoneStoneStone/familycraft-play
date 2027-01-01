// Keep each review finding independent so a freeze regression can't hide a broken crossing or save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const base = new URL(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh');
const b = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new',
  args:['--mute-audio','--use-angle=metal','--ignore-gpu-blocklist','--enable-gpu'] });
async function load(p,room,from,fresh = false){
  const url = new URL(base); url.searchParams.set('room',room);
  if (!fresh) url.searchParams.delete('fresh');
  if (from) await p.evaluate(from => sessionStorage.setItem('fc-arrive',from),from);
  await p.goto(url.href,{ timeout:90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'),{ timeout:90000 });
  await p.evaluate(async () => { await window.__g.room.ready; });
}
async function check(name,run){
  await test(name,async () => {
    const p = await b.newPage(), errs = [];
    p.on('pageerror',e => errs.push(String(e)));
    try {
      await p.setViewport({ width:844, height:390, deviceScaleFactor:1 });
      await load(p,'home',null,true);
      const H = await p.evaluate(async () => (await import('./engine/data/tuning.js')).TUNING.harbour);
      const admin = readFileSync('admin.html','utf8'), fields = admin.match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
      assert.match(admin,/\bharbour\s*:\s*['"]ท่าเรือผจญภัย['"]/); assert.ok(fields,'TUNE_TH.harbourFields');
      for (const [key,v] of Object.entries({ ...H,...H.camp })) if (typeof v === 'number')
        assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
      await run(p);
    } finally { await p.close(); assert.deepEqual(errs,[]); }
    console.log('PASS ' + name);
  });
}
try {
  await check('F1 boarding locally or remotely keeps the scene light count fixed',async p => {
    const r = await p.evaluate(() => {
      const g = window.__g, V = g.room.voyage, lights = () => {
        let n = 0; g.scene.traverse(o => { if (o.isLight) n++; }); return n;
      };
      const before = lights(), boarded = V.board(), aboard = lights(), left = V.ashore(), ashore = lights();
      const peer = g.net.peer('review');
      peer.set({ ...V.dock, mode:'boat', av:g.player.avatar.id, fa:0, sp:0, boost:0 });
      const remote = !!peer.tug?.parent && !!g.scene.getObjectById(peer.tug.id), visiting = lights();
      peer.remove(); g.net.remotes.delete(peer.id);
      return { boarded,left,remote,before,aboard,ashore,visiting,gone:lights() };
    });
    assert.ok(r.boarded && r.left && r.remote);
    assert.deepEqual([r.aboard,r.ashore,r.visiting,r.gone],Array(4).fill(r.before));
  });

  await check('F2 a solo arrival must clear the pool before sailing back',async p => {
    await p.evaluate(() => { const g = window.__g; g.room.boatBuilt = true; g.save(); });
    const trips = {};
    for (const [room,from] of [['skull','home'],['home','skull']]){
      await load(p,room,from);
      trips[room] = await p.evaluate(() => {
        const g = window.__g, V = g.room.voyage, P = g.player, B = P.body, gate = V.gate;
        const arrived = P.mode === 'boat' && V.inbound && !sessionStorage.getItem('fc-arrive') && !V.insideGate(B,P.mode);
        // Observe the ring's departure decision without letting the first touch unload this room.
        let starts = 0, frame = 0;
        V.gateRing.onGo = () => { starts++; };
        const drive = (sign,x) => {
          P.face = g.cam.yaw = sign * Math.PI / 2; Object.assign(g.input.move,{ x:0,y:-1 });
          for (let i = 0; i < 600 && sign * (x-B.x) > 0; i++){
            const t = ++frame / 60; V.drive(1/60,t); V.update(1/60,t);
          }
          return sign * (B.x-x) >= 0;
        };
        const edge = gate.position.x - gate.userData.radius;
        const touched = drive(1,edge) && V.insideGate(B,P.mode), immediate = starts;
        const clear = drive(-1,(edge + V.dock.x)/2) && !V.insideGate(B,P.mode), before = starts;
        const returned = drive(1,edge) && V.insideGate(B,P.mode);
        g.input.move.y = 0;
        return { arrived,touched,immediate,clear,before,returned,reentry:starts-before };
      });
    }
    const expected = { arrived:true,touched:true,immediate:0,clear:true,before:0,returned:true,reentry:1 };
    assert.deepEqual(trips,{ skull:expected,home:expected });
  });

  await check('F3 raising the shore after building the Phase 1 deck leaves the berth free on reload',async p => {
    const fixture = await p.evaluate(async () => {
      const g = window.__g, W = g.world, [cx,cz] = g.room.dock, y = W.top(cx-3,cz);
      const { boatCells } = await import('./engine/world/boat.js'), { BLOCK } = await import('./engine/world/voxel.js');
      const deck = boatCells(cx,cz), lock = W.lock, shore = [cx-3,y,cz];
      // Lay the old deck at its original height before the family builds one block higher on land.
      W.lock = null;
      for (const [x,z] of deck) for (let j = 0; j <= y; j++) W.set(x,j,z,BLOCK.planks);
      W.set(...shore,BLOCK.stone); W.lock = lock;
      g.room.boatBuilt = true; g.save(); g.save = () => {};
      const s = JSON.parse(localStorage.getItem('fc-save2-home')); delete s.deckRemoved;
      localStorage.setItem('fc-save2-home',JSON.stringify(s));
      return { deck,shore,raised:W.top(cx-3,cz) === y+1,complete:deck.every(([x,z]) => W.top(x,z) === y+1) };
    });
    assert.ok(fixture.raised && fixture.complete && fixture.deck.length === 10);
    await load(p,'home');
    const r = await p.evaluate(async ({ deck,shore }) => {
      const g = window.__g, W = g.world, V = g.room.voyage, { BLOCK } = await import('./engine/world/voxel.js');
      g.save();
      const s = JSON.parse(localStorage.getItem('fc-save2-home')), slot = V.freeBerth();
      return { remaining:deck.filter(([x,z]) => W.top(x,z) !== 0), shore:W.get(...shore) === BLOCK.stone,
        free:slot?.x === V.dock.x && slot?.z === V.dock.z, built:s.boat, removed:s.deckRemoved };
    },fixture);
    assert.deepEqual(r,{ remaining:[],shore:true,free:true,built:true,removed:true });
  });
} finally { await b.close(); }
