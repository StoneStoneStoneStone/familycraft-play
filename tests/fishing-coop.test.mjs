import { useLocalRelay } from './use-local-relay.mjs';
// Fishing co-op (Task 7): two pages (host + guest) like tests/together.test.mjs. Each player rolls locally; the net only shows cast, bobber, catch pop and a cheer for hard catches.
// Run: BASE=http://192.168.1.179:8790/ node tests/fishing-coop.test.mjs [shot.jpg]
import puppeteer from '/Users/familyjourney/.claude/skills/style-atlas/scripts/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const BASE = process.env.BASE || 'http://192.168.1.179:8790/', SHOT = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errs = [], W = ms => new Promise(r => setTimeout(r, ms));
async function open(url){ const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 900, height: 560, deviceScaleFactor: 1 });
  await useLocalRelay(p);
  p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() >= 400 && !/favicon|audio\/bgm|img\/items\/(rod|bait|fish)_/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
  await p.waitForFunction(() => window.__g && window.__g.room && window.__g.room.fishing && window.__g.player.model, { timeout: 60000 }); await W(2000); return p; }
const run = (p, code) => p.evaluate(new Function('return (async()=>{const g=window.__g, F=g.room.fishing, N=g.net, I=g.inv, B=g.player.body, Wd=g.world; const wait=ms=>new Promise(r=>setTimeout(r,ms)); ' + code + '})()'));
/* standing at spot i with a wood rod selected, time driven by hand, rolls fixed */
const SETUP = `window.T = window.T || { at(i){ const s=g.room.fishSpots[i], x=s.stand[0], z=s.stand[1]; B.x=Wd.wx(x); B.z=Wd.wx(z); B.y=Wd.top(x,z)+.01; B.vx=B.vz=B.vy=0; },
  rod(){ let k=I.slots.findIndex((s,i)=>i<8&&s&&s.id==='rod_wood'); if(k<0){ k=I.slots.findIndex((s,i)=>i<8&&!s); if(k<0)k=7; I.slots[k]={id:'rod_wood',n:1,d:36}; } I.select(k); },
  go(i,rnd){ F.reelIn(); F.reveal.clear(); F.manual=true; F.debugRnd=()=>rnd; this.at(i); this.rod(); g.player.use(); F.aimAt=[...F.spot.cast]; g.player.mineUp(); },
  bite(){ F.skip(.4); F.skip(F.wait-F.t+.05); return F.state; } };
window.evs = window.evs || []; if(!window.evsOn){ window.evsOn=1; for(const e of ['fish_cheer','fish_remote_cast','fish_remote_pop']) g.bus.on(e, d=>window.evs.push([e,d])); }`;
const A = await open(BASE + 'game.html?debug&fresh&skin=c'), Bp = await open(BASE + 'game.html?debug&fresh&skin=c');
const C = {};
await run(A, `g.mobs.list.forEach(m=>{ g.mobs.kill(m); m.wait=1e9; })`);
const code = await run(A, `await N.make(); return N.code`); await run(Bp, `await N.join('${code}')`); await W(2500);
C.bothConnected = (await run(A, `return N.status`)) === 'together' && (await run(Bp, `return N.status`)) === 'together';
await run(A, SETUP); await run(Bp, SETUP);
const hostId = await run(A, `return N.id`);
/* fix6 (final review 2, M1): each stop's plan comes from the layout and the ring only. Different live edits near every stop on each side (outside the ring, not sent over the net)
   leave host and guest with the same stops, the same plans (stored and worked out again now) and the same plan in use; the edits are taken back afterwards */
const planOf = seed => `const R=g.room, K=R.kradok, { stopPlans } = await import(new URL('engine/rooms/stop-ring.js', location.href).href), { BLOCK } = await import(new URL('engine/world/voxel.js', location.href).href);
  const lk=Wd.lock, made=[]; Wd.lock=null; for (const s of R.fishSpots) for (let dx=-5; dx<=5; dx++) for (let dz=-5; dz<=5; dz++){ const x=s.stand[0]+dx, z=s.stand[1]+dz;
    if (R.stopRing.has(x+','+z) || R.isWater(x,z) || R.fishBlocked(x,z) || (x+z)%${seed}) continue; const y=Wd.top(x,z); if (y>=Wd.H-1) continue; Wd.set(x,y,z,BLOCK.stone); made.push([x,y,z]); }
  const out = JSON.stringify({ stops: K.stops, plans: R.fishSpots.map(s => s.plans), now: R.fishSpots.map(s => s.i ? stopPlans(s, R.stopEnv) : null), use: R.fishSpots.map(s => K.plan(s.i)), ring: [...R.stopRing].sort() });
  for (const [x,y,z] of made) Wd.set(x,y,z,0); Wd.lock=lk; return made.length + '|' + out;`;
{ const [hn, h] = (await run(A, planOf(2))).split('|'), [gn, gp] = (await run(Bp, planOf(3))).split('|'), H = JSON.parse(h);
  C.coopPlansSame = +hn > 20 && +gn > 20 && h === gp && H.stops.length === 5 && JSON.stringify(H.now.slice(1)) === JSON.stringify(H.plans.slice(1)) && H.use.every((u, i) => JSON.stringify(u) === JSON.stringify(H.plans[i][0])); }

/* old clients: an unknown k, and a malformed fish message, are ignored without a throw or a change */
C.oldClientIgnores = await run(Bp, `const n0=F.remoteCount(); N.recv({k:'zzz_future',f:'ZZZZ',e:'cast',x:1,z:1}); N.recv({k:'fish',f:'ZZZZ',e:'nonsense',x:'a',z:null}); N.recv({k:'fish',f:'ZZZZ',e:'cast',x:NaN,z:Infinity}); return F.remoteCount()===n0`);
/* senders: an unknown id makes no bobber; fake ids never pass the known-peer check; catch spam gives 1 cheer and at most 1 pop */
C.unknownSenderIgnored = await run(Bp, `for(let k=0;k<20;k++) F.recvRemote({k:'fish',f:'FAKE'+k,e:'cast',x:1,z:1}); return F.remoteCount()===0`);
C.catchSpamLimited = await run(Bp, `window.evs.length=0; const o=window.__g.net.remotes; for(let k=0;k<10;k++) F.recvRemote({k:'fish',f:'${hostId}',e:'catch',fi:'squid',x:1,z:1}); return window.evs.filter(e=>e[0]==='fish_cheer').length===1 && window.evs.filter(e=>e[0]==='fish_remote_pop').length===1 && F.pops.length<=1`);
await W(900);
C.bobberCapped = await run(Bp, `const real=N.remotes; for(let k=0;k<20;k++){ real.set('P'+k,{pos:{x:0,z:0}}); F.recvRemote({k:'fish',f:'P'+k,e:'cast',x:1+k,z:1}); } const n=F.remoteCount(); for(let k=0;k<20;k++){ real.delete('P'+k); F.dropRemote('P'+k);} return n<=8`);
/* a cast on the host shows as a bobber on the guest, at the host's bobber spot */
await run(Bp, `T.at(4)`); await W(400);
await run(A, `T.go(1,.99); return F.state`); await W(900);
C.remoteSeesCast = await run(Bp, `const r=F.remote('${hostId}'); const a=${JSON.stringify(await run(A, `return [F.to.x,F.to.z]`))}; return !!r && r.bob.visible && r.bob.parent===g.scene && Math.hypot(r.bob.position.x-a[0], r.bob.position.z-a[1])<.01`);
/* a bite rings on the guest too */
await run(A, `T.bite()`); await W(700);
C.remoteSeesBite = await run(Bp, `const r=F.remote('${hostId}'); return !!r && r.biting===true`);
/* the host taps in time: an easy fish. Guest sees the pop and the bobber goes; no cheer for an easy fish; guest bag and book stay untouched */
const g0 = await run(Bp, `return JSON.stringify([I.slots, F.book()])`);
/* the pop lives only 0.8 s: note what the guest has at the moment the pop event fires, then wait for that event (not a fixed time) */
await run(Bp, `window.evs.length=0; F.lastCatch.clear(); window.popSeen=null; if(!window.popHook){ window.popHook=1; g.bus.on('fish_remote_pop', ()=>{ window.popSeen=F.pops.some(p=>p.remote); }); }`); await run(A, `window.evs.length=0; F.tapCast()`);
C.remoteSeesPop = await run(Bp, `for(let k=0;k<60&&window.popSeen===null;k++) await wait(100); const r=F.remote('${hostId}'); return window.popSeen===true && window.evs.some(e=>e[0]==='fish_remote_pop') && !r`);
C.noCheerEasy = (await run(Bp, `return window.evs.filter(e=>e[0]==='fish_cheer').length`)) === 0 && (await run(A, `return window.evs.filter(e=>e[0]==='fish_cheer').length`)) === 0;
C.remoteCatchNoWrite = (await run(Bp, `return JSON.stringify([I.slots, F.book()])`)) === g0;
/* final3: the catcher gets the full-screen reveal; the friend only a small bubble over the catcher's head (128 x 56, 2 s), and keeps control */
C.friendBubbleOnly = (await run(A, `return F.reveal.active && document.getElementById('catchReveal').classList.contains('on')`)) && (await run(Bp, `const b=document.querySelector('.crBubble.on'); return !!b && !F.reveal.active && !document.getElementById('catchReveal').classList.contains('on') && /[\u0E00-\u0E7F]/.test(b.textContent) && /[A-Za-z]/.test(b.textContent) && b.offsetWidth===128 && b.offsetHeight===56`));
await Bp.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 }); await run(Bp, `const s=g.room.fishSpots[1], R=g.room, h=Wd.top(s.stand[0],s.stand[1]); g.player.safe=99; if(g.player.hp!==undefined) g.player.hp=Math.max(g.player.hp,5);
  for(const [dx,dz] of [[-3,0],[3,0],[0,-3],[0,3],[-3,-2],[3,2],[-2,3],[2,-3],[-4,0],[4,0]]){ const x=s.stand[0]+dx, z=s.stand[1]+dz; if(R.isWater(x,z)) continue; const t=Wd.top(x,z); if(Math.abs(t-h)>1) continue; B.x=Wd.wx(x); B.z=Wd.wx(z); B.y=t+.01; B.vx=B.vz=B.vy=0; break; } F.lastCatch.clear()`); await W(1200); await run(A, `T.go(1,0); T.bite(); F.tapCast()`); await W(250);
await run(Bp, `const r=g.net.remotes.get('${hostId}'); if(r){ g.cam.yaw=Math.atan2(r.pos.x-B.x, r.pos.z-B.z); g.cam.pitch=.38; g.cam.dist=6; g.cam.cur=6; }`); await W(350);
await Bp.screenshot({ path: new URL('./out/reveal-coop-bubble.jpg', import.meta.url).pathname, type: 'jpeg', quality: 88 }); await Bp.screenshot({ path: new URL('./out/premium-reveal-coop.jpg', import.meta.url).pathname, type: 'jpeg', quality: 90 });
/* premium A: the friend's bubble is the painted cream bubble (9-slice) with the painted tail and the clay icon */
C.bubblePremium = await run(Bp, `const b=document.querySelector('.crBubble.on'); if(!b) return false; const i=b.querySelector('img'), cs=getComputedStyle(b); return /fishing_bubble_9s\\.png/.test(cs.borderImageSource) && /fishing_bubble_tail\\.png/.test(getComputedStyle(b,'::after').backgroundImage) && /img\\/fishing\\/items\\/(fish|junk)_/.test(i.src) && i.naturalWidth>0`);
C.bubbleOverHead = await run(Bp, `const b=document.querySelector('.crBubble.on'); if(!b) return false; const r=b.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight`);
await Bp.setViewport({ width: 900, height: 560, deviceScaleFactor: 1 });
if (SHOT){ await run(Bp, `T.at(1); B.z-=1.5`); await W(500); await run(A, `T.go(1,0); T.bite(); window.evs.length=0; F.tapCast()`); await W(150); await run(Bp, `const q=F.pops[0]; if(q){ g.cam.yaw=Math.atan2(q.a.x-B.x, q.a.z-B.z); g.cam.pitch=.45; g.cam.dist=9; g.cam.cur=9; }`); await W(60); await Bp.screenshot({ path: SHOT, type: 'jpeg', quality: 85 }); await W(900); }
/* a hard catch (squid, difficulty 5) plays the cheer for the catcher and for a guest in range; a guest out of range does not hear it */
await run(A, `window.evs.length=0; T.go(0,0)`); await run(Bp, `window.evs.length=0; T.at(0)`); await W(500);   /* guest on the sea pier beside the host: in range */
await run(Bp, `F.lastCatch.clear()`);
const hard = await run(A, `T.bite(); const id=F.fish.id, d=F.fish.diff; F.tapCast(); return [id,d]`); await W(800);
C.hardIsHard = hard[1] >= 4;
C.cheerForHard = (await run(A, `return window.evs.filter(e=>e[0]==='fish_cheer').length`)) === 1 && (await run(Bp, `return window.evs.filter(e=>e[0]==='fish_cheer').length`)) === 1;
await run(Bp, `window.evs.length=0; T.at(4)`); await W(500);
await run(Bp, `F.lastCatch.clear()`); await run(A, `T.go(1,0); T.bite(); F.tapCast()`); await W(800);
C.farGuestNoCheer = (await run(Bp, `return window.evs.filter(e=>e[0]==='fish_cheer').length`)) === 0 && (await run(Bp, `return window.evs.filter(e=>e[0]==='fish_remote_pop').length`)) === 1;   /* still sees the pop, just no cheer */
/* a miss and a reel-in take the remote bobber away */
await run(A, `T.go(1,.99); `); await W(700); const seen1 = await run(Bp, `return !!F.remote('${hostId}')`);
await run(A, `F.reelIn()`); await W(700);
C.reelRemovesBobber = seen1 && (await run(Bp, `return !F.remote('${hostId}')`));
await run(A, `T.go(1,.99); T.bite(); F.skip(6)`); await W(700);   /* the reel bar's 5.8 s runs out: a miss */
C.missRemovesBobber = (await run(Bp, `return !F.remote('${hostId}')`)) && (await run(Bp, `return window.evs.filter(e=>e[0]==='fish_remote_pop').length`)) === 1;
/* the safety timeout: no update for 30 s drops it */
await run(A, `T.go(1,.99)`); await W(700);
C.timeoutRemoves = await run(Bp, `const r=F.remote('${hostId}'); if(!r) return false; r.seen=performance.now()-31000; F.update(.016,1); return !F.remote('${hostId}')`);
/* guests never write the host save: a guest catch changes nothing in the host's book or localStorage; the guest's own save call returns early */
await run(A, `F.reelIn(); g.save()`); await W(1500); const hs0 = await run(A, `return [localStorage.getItem('fc-save2-home'), JSON.stringify(F.book())]`);
await run(Bp, `T.go(1,0); T.bite(); F.tapCast()`); await W(900);
C.guestNoHostWrite = JSON.stringify(await run(A, `return [localStorage.getItem('fc-save2-home'), JSON.stringify(F.book())]`)) === JSON.stringify(hs0)
  && (await run(Bp, `const before=localStorage.getItem('fc-save2-home'); g.save(); return localStorage.getItem('fc-save2-home')===before && Object.keys(F.book()).length>0`));
/* final review 2, I2: the guest's Fishy Cat follows the host's move (mv = 2 x day + half), not its own clock. The host's clock is frozen just before dawn
   (a hidden tab or a talk); the guest's clock runs past dawn and past the afternoon move with no new host day: he must stay. Then the host's dawn moves him
   forward, and a late message (or an older host with no mv) never sends him back. */
await run(A, `g.day.running = () => false; g.day.d = 7; g.day.h = 4.99; g.day.apply()`); await W(900);
C.coopDawnHold = await run(Bp, `for(let k=0;k<80&&!g.room.kradok;k++) await wait(100); const K=g.room.kradok, d=g.day; if(!K) return false; for(let k=0;k<30&&K.m!==15;k++) await wait(100);
  const ok0 = d.hostMv===15 && K.m===15, at = () => K.trip ? K.trip.to : K.pad;
  d.h = 5.2; K.update(.016); const a = K.m, ta = at(); d.h = 13.5; K.update(.016); return ok0 && a===15 && K.m===15 && ta===K.stopOf(15) && at()===K.stopOf(15)`);
await run(A, `g.day.d = 8; g.day.h = 5.01; g.day.apply()`); await W(900);
C.coopDawnForward = await run(Bp, `const K=g.room.kradok; for(let k=0;k<30&&K.m!==16;k++) await wait(100); return g.day.hostMv===16 && K.m===16 && (K.trip ? K.trip.to : K.pad)===K.stopOf(16)`);
C.coopNoBack = await run(Bp, `const K=g.room.kradok, d=g.day; N.recv({k:'st',f:'${hostId}',x:0,y:0,z:0,fa:0,sp:0,hr:13.5,dy:7,mv:15}); K.update(.016); const late = d.hostMv===16 && K.m===16;
  d.hostMv = undefined; d.d = 7; d.h = 13.5; K.update(.016); return late && K.m===16 && (K.trip ? K.trip.to : K.pad)===K.stopOf(16)`);   /* an older host sends no mv: one or two steps back are ignored */
await run(A, `delete g.day.running`);
/* a player who leaves takes the bobber with them */
await run(A, `T.go(1,.99)`); await W(700);
await run(A, `N.leave()`); await W(1200);
C.byeRemovesBobber = await run(Bp, `return F.remoteCount()===0`);
const failed = Object.keys(C).filter(k => !C[k]);
console.log(JSON.stringify(C, null, 1)); console.log('passed', Object.keys(C).length - failed.length, 'of', Object.keys(C).length, failed.length ? 'FAILED: ' + failed.join(', ') : ''); console.log('errors', errs);
await b.close(); process.exit(failed.length || errs.length ? 1 : 0);
