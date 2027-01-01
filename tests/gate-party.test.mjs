// The pool belongs to boats. Only the host can choose to take late drivers along.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const b = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:'new', args:['--mute-audio','--use-angle=metal'] });
const errs = [];
try {
  const p = await b.newPage(); await p.setViewport({ width:844, height:390, deviceScaleFactor:1 });
  p.on('pageerror',e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://127.0.0.1:8901/game.html?debug&fresh',{ timeout:90000 });
  await p.waitForFunction(() => window.__g?.player?.model && !document.querySelector('#load'),{ timeout:90000 });
  const r = await p.evaluate(async () => {
    const g = window.__g, R = g.room, P = g.player, N = g.net; await R.ready;
    const { TUNING } = await import('./engine/data/tuning.js'), { SEA } = await import('./engine/physics/body.js');
    const { partyRing } = await import('./engine/rooms/party-ring.js'), V = R.voyage, H = TUNING.harbour;
    const { x,z } = V.gate.position, radius = V.gate.userData.radius, sec = TUNING.dungeon.goFirstSec;
    const centre = { x,y:SEA,z }, boat = { ...centre,mode:'boat' }, outside = { ...boat,x:x+radius+1 };
    // Exercise the shared ring independently of navigation. The boat tests drive the mounted gates.
    const ring = partyRing(g,{ ...centre,radius,ring:false,eligible:(p,mode) => mode === 'boat' });
    const { first } = ring, out = { H }, goCounts = out.goCounts = {};
    let count;
    ring.onGo = () => { count++; N.leavingRoom = true; };
    const reset = (...poses) => {
      count = 0; Object.assign(N,{ tx:{},host:true,shared:true,hostId:'host',status:'together',traveling:false,leavingRoom:false,
        remotes:new Map(poses.map((s,i) => [i,{ s }])) });
      P.mode = 'boat'; Object.assign(P.body,outside); ring.update(0); Object.assign(P.body,centre);
    };
    const blocked = () => { ring.update(sec); first.click(); return count === 0 && first.hidden; };
    reset(); P.mode = 'walk'; out.walker = blocked();
    reset(); N.host = false; out.guestHidden = blocked(); goCounts.guest = count;
    N.recv({ k:'go',room:'skull',f:'peer' }); out.forged = !!(N.traveling || N.leavingRoom || sessionStorage.getItem('fc-arrive'));
    reset(outside); N.host = false; out.guestWaiting = blocked();
    reset(); N.status = 'connecting'; out.connecting = blocked();
    reset(); N.leavingRoom = true; out.leaving = blocked();
    reset(); N.traveling = true; out.traveling = blocked();
    out.unready = [undefined,{ ...boat,mode:'walk' },{ ...boat,y:SEA+2 },{ ...boat,x:NaN },{ ...boat,z:Infinity }].map(s => {
      reset(s); ring.update(sec/2); return count;
    });
    reset(outside); ring.update(sec/2); out.hiddenBefore = first.hidden; goCounts.beforeTimeout = count;
    ring.update(sec/2); out.visible = !first.hidden; goCounts.atTimeout = count;
    first.click(); ring.update(0); goCounts.afterClick = count;
    reset(outside); ring.update(sec); Object.assign(P.body,outside); ring.update(0);
    out.reset = first.hidden && ring.elapsed === 0 && !count;
    reset(outside); ring.update(sec); P.mode = 'walk'; first.click(); out.staleClick = count;
    reset(outside); ring.update(sec); N.leavingRoom = true; first.click(); out.doubleClick = count;
    reset(boat); ring.update(0); ring.update(0); out.all = count;
    reset(boat,undefined); ring.update(0); out.waiting = count; N.remotes.delete(1);
    ring.update(0); ring.update(0); out.disconnected = count;
    ring.dispose(); N.tx = null; N.remotes.clear(); N.host = N.shared = N.leavingRoom = false; P.mode = 'walk';
    return out;
  });
  const fields = readFileSync('admin.html','utf8').match(/\bharbourFields\s*:\s*\{([^}]*)\}/)?.[1];
  for (const [key,v] of Object.entries({ ...r.H, ...r.H.camp })) if (typeof v === 'number')
    assert.match(fields,new RegExp(`(?:^|,)\\s*['"]?${key}['"]?\\s*:\\s*['"][^'"]*[ก-๙]`),'Thai label for harbour.' + key);
  assert.deepEqual(errs,[]);
  assert.ok(r.walker,'a walker at the centre must never start a Sea Gate trip');
  assert.deepEqual(r.goCounts, {beforeTimeout:0,atTimeout:0,afterClick:1,guest:0});
  for (const k of ['guestHidden','guestWaiting','connecting','leaving','traveling','hiddenBefore','visible','reset']) assert.ok(r[k],k);
  assert.equal(r.forged,false); assert.deepEqual(r.unready,[0,0,0,0,0]); assert.equal(r.staleClick,0); assert.equal(r.doubleClick,0);
  assert.equal(r.all,1); assert.equal(r.waiting,0); assert.equal(r.disconnected,1);
  console.log('PASS boat-only gathering and host-led departures');
} finally { await b.close(); }
